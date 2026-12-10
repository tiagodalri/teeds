-- O "agora" do Funil (10/12/2026, Tiago: "tem como eu saber em tempo real quantas pessoas estão naquele
-- momento em cada etapa? X pessoas assistindo a VSL agora, X pessoas online em tal página...").
--
-- Presença: cada página pública da GF manda um sinal pequeno a cada 20 s enquanto está aberta e visível
-- (src/core/teeds/presencaNoFunil.ts). Uma linha por navegador, com a página em que ele está agora;
-- ao esconder a aba ou fechar, o sinal apaga a linha. Quem não manda sinal há 50 s já não conta.
-- O vídeo não precisa de nada novo: a VSL já atualiza vsl_vistas a cada 5 s enquanto toca.

create table if not exists public.funil_presenca (
  marca text not null,
  visitante text not null,
  parceiro text,
  pagina text not null,
  visto_em timestamptz not null default now(),
  primary key (marca, visitante)
);
create index if not exists funil_presenca_marca_visto on public.funil_presenca (marca, visto_em desc);
alter table public.funil_presenca enable row level security;
revoke all on public.funil_presenca from anon, authenticated;

create index if not exists vsl_vistas_marca_atualizado on public.vsl_vistas (marca, atualizado_em desc);

-- O sinal da página. Só grava de novo se a página mudou ou se passaram 12 s (um sinal repetido não custa nada).
create or replace function public.gf_presenca(p_marca text, p_parceiro text, p_visitante text, p_pagina text, p_ativo boolean default true)
returns void language plpgsql volatile security definer set search_path to 'public' as $$
declare v_pagina text;
begin
  if p_marca is null or p_marca !~ '^[a-z0-9]{2,20}$' or p_visitante is null or p_visitante !~ '^[a-zA-Z0-9]{8,40}$' then return; end if;
  if p_parceiro is not null and p_parceiro !~ '^[a-z]{1,3}$' then p_parceiro := null; end if;
  if not coalesce(p_ativo, true) then
    delete from public.funil_presenca where marca = p_marca and visitante = p_visitante;
    return;
  end if;
  v_pagina := lower(regexp_replace(coalesce(p_pagina, '/'), '/+$', ''));
  if v_pagina = '' then v_pagina := '/'; end if;
  if v_pagina !~ '^/[a-z0-9/_-]{0,60}$' then v_pagina := '/'; end if;
  insert into public.funil_presenca as x (marca, visitante, parceiro, pagina, visto_em)
  values (p_marca, p_visitante, p_parceiro, v_pagina, now())
  on conflict (marca, visitante) do update
    set pagina = excluded.pagina, parceiro = excluded.parceiro, visto_em = now()
    where x.pagina is distinct from excluded.pagina or x.visto_em < now() - interval '12 seconds';
  -- a limpeza: de vez em quando, quem sumiu sem avisar (bateria, sem sinal) sai da tabela
  if random() < 0.02 then delete from public.funil_presenca where visto_em < now() - interval '1 hour'; end if;
end $$;
revoke all on function public.gf_presenca(text, text, text, text, boolean) from public;
grant execute on function public.gf_presenca(text, text, text, text, boolean) to anon, authenticated;

-- O que o Funil lê a cada 10 s. Leve: só olha o último minuto da presença, as VSLs das últimas 3 h,
-- as conversas dos últimos 5 min e quem está online na plataforma.
create or replace function public.teeds_funil_agora(p_marca text, p_parceiro text)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v jsonb;
begin
  if not public.teeds_admin_pleno_da(p_marca) then raise exception 'Só o administrador geral vê o funil'; end if;
  p_parceiro := coalesce(public.teeds_parceiro_forcado(p_marca), p_parceiro);
  with p as (
    select x.visitante, x.pagina from public.funil_presenca x
     where x.marca = p_marca and x.visto_em > now() - interval '50 seconds'
       and (p_parceiro is null or x.parceiro = p_parceiro)
       and not public.rastreio_robo(p_marca, x.visitante)
  ), v as (
    select distinct on (y.visitante) y.visitante, y.video, greatest(y.max_som, y.max_mudo) seg, y.duracao, y.atualizado_em
      from public.vsl_vistas y
     where y.marca = p_marca and y.atualizado_em > now() - interval '3 hours'
       and (p_parceiro is null or y.parceiro = p_parceiro)
     order by y.visitante, y.atualizado_em desc
  ), tocando as (
    select * from v where v.atualizado_em > now() - interval '20 seconds' and not public.rastreio_robo(p_marca, v.visitante)
  ), quiz as (
    -- quem está na página do quiz: antes da VSL (sem vídeo nas últimas 3 h) ou já na VSL
    select p.visitante, exists (select 1 from v where v.visitante = p.visitante) com_vsl
      from p where p.pagina ~ '^(/[a-z]{1,3})?/trafego$'
  ), w as (
    select f.etapa2_em, a.credenciais_em
      from public.wpp_funil f left join public.wpp_atendimento a on a.telefone = f.telefone
     where f.marca = p_marca and (p_parceiro is null or f.parceiro = p_parceiro)
       and greatest(f.ultima_msg_em, a.atualizado_em) > now() - interval '5 minutes'
       and not coalesce(a.teste_sem_conta, false)
  )
  select jsonb_build_object(
    'em', now(),
    'paginas', coalesce((select jsonb_object_agg(pagina, n) from (select pagina, count(*) n from p group by pagina) g), '{}'::jsonb),
    'quiz', (select count(*) from quiz where not com_vsl),
    -- na VSL: quem está na página com vídeo começado, mais quem está tocando sem o sinal (página antiga em cache)
    'vsl', (select count(*) from quiz where com_vsl) + (select count(*) from tocando t where not exists (select 1 from quiz q where q.visitante = t.visitante)),
    'vsl_tocando', (select count(*) from tocando),
    'vsl_pessoas', (select coalesce(jsonb_agg(jsonb_build_object('seg', round(t.seg), 'dur', round(t.duracao), 'video', t.video) order by t.seg desc), '[]'::jsonb)
                      from (select * from tocando order by seg desc limit 12) t),
    'wpp_conversa', (select count(*) from w where etapa2_em is null and credenciais_em is null),
    'wpp_ativacao', (select count(*) from w where etapa2_em is not null and credenciais_em is null),
    'wpp_liberado', (select count(*) from w where credenciais_em is not null),
    'plataforma', (select count(*) from public.clientes c
                    where c.marca = p_marca and c.visto_em > now() - interval '3 minutes'
                      and (p_parceiro is null or c.parceiro = p_parceiro)
                      and not exists (select 1 from public.administradores ad where ad.user_id = c.user_id))
  ) into v;
  return v;
end $$;
revoke all on function public.teeds_funil_agora(text, text) from public, anon;
grant execute on function public.teeds_funil_agora(text, text) to authenticated;
