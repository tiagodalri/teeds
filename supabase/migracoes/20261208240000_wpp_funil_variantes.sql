-- 08/12/2026: o WhatsApp do Victor medido no funil e ligado ao anúncio.
-- Tiago: "em vez de usar um código feio na mensagem do cliente, por que não cria diferentes mensagens? ...
-- inverte as palavras etc., pra ser uma identificação nossa, sutil". Cada anúncio ganha uma versão da
-- mensagem pronta do botão verde; a 1ª mensagem do lead diz de que anúncio ele veio.
--
--  wpp_texto_variante(i)            a mensagem de número i (0 = a de sempre, para quem não veio de anúncio)
--  teeds_wpp_mensagem(...)          a página pede a mensagem do anúncio da visita (anônimo; dá um número novo
--                                   para anúncio novo, na ordem embaralhada de wpp_proxima_variante)
--  wpp_variante_do_texto(texto)     o contrário: de que número é esta mensagem (null = o lead mudou o texto)
--  wpp_funil                        um telefone por lead: quando passou em cada etapa, a 1ª mensagem, o anúncio,
--                                   o visitante do quiz e quantas mensagens foram e vieram (função nicochat-marcos)
--  teeds_funil_whatsapp(...)        os números do funil (só administrador pleno), no total e por anúncio

create table if not exists public.wpp_variantes_anuncio (
  marca text not null,
  parceiro text not null,
  anuncio text not null,
  indice int not null,
  criado_em timestamptz not null default now(),
  primary key (marca, parceiro, anuncio),
  unique (marca, parceiro, indice)
);
alter table public.wpp_variantes_anuncio enable row level security;

create table if not exists public.wpp_funil (
  telefone text primary key,
  marca text not null default 'globalfly',
  parceiro text not null default 'v',
  user_ns text,
  primeira_msg text,
  primeira_msg_em timestamptz,
  variante int,
  origem jsonb,                 -- não usado (sobrou da versão de frases da sessão do atendimento, desfeita em 08/12)
  anuncio text,
  visitante text,
  etapa1_em timestamptz,
  etapa2_em timestamptz,
  lembrete_2h_em timestamptz,
  lembrete_20h_em timestamptz,
  msgs_recebidas int not null default 0,
  msgs_enviadas int not null default 0,
  msgs_equipe int not null default 0,
  msgs_contadas_em timestamptz,
  ultima_msg_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
alter table public.wpp_funil enable row level security;
create index if not exists wpp_funil_etapa1 on public.wpp_funil (marca, parceiro, etapa1_em);

-- as 180 mensagens: 5 saudações x 4 jeitos de dizer que viu x 3 vontades x 3 finais
create or replace function public.wpp_texto_variante(p_parceiro text, p_indice int)
returns text language sql immutable as $$
  select case when p_parceiro <> 'v' or p_indice is null or p_indice < 0 or p_indice > 179 then null else
    (array['Oi Victor,', 'Olá Victor,', 'Opa Victor,', 'E aí Victor,', 'Fala Victor,'])[p_indice % 5 + 1]
    || ' assisti o vídeo'
    || (array['', ' todo', ' agora', ' inteiro'])[(p_indice / 5) % 4 + 1]
    || (array[' e quero', ' e queria', ' e gostaria de'])[(p_indice / 20) % 3 + 1]
    || (array[' fazer parte do projeto!', ' participar do projeto!', ' entrar no projeto!'])[(p_indice / 60) % 3 + 1]
  end
$$;

create or replace function public.wpp_normalizar(p text)
returns text language sql immutable as $$
  select btrim(regexp_replace(regexp_replace(
    translate(lower(coalesce(p, '')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc'),
    '[^a-z0-9 ]', ' ', 'g'), '\s+', ' ', 'g'))
$$;

create or replace function public.wpp_variante_do_texto(p_parceiro text, p_texto text)
returns int language sql stable as $$
  select i from generate_series(0, 179) i
   where public.wpp_normalizar(public.wpp_texto_variante(p_parceiro, i)) = public.wpp_normalizar(p_texto)
   limit 1
$$;

-- a ordem em que os anúncios recebem as mensagens: embaralhada (37 e 179 são primos entre si), para dois
-- anúncios seguidos não ficarem com textos quase iguais
create or replace function public.wpp_proxima_variante(p_n int)
returns int language sql immutable as $$ select ((p_n * 37) % 179) + 1 $$;

create or replace function public.teeds_wpp_mensagem(p_marca text, p_parceiro text, p_anuncio text)
returns text language plpgsql security definer set search_path = public as $$
declare i int; n int;
begin
  if p_parceiro is distinct from 'v' then return null; end if;
  -- só id de anúncio da Meta (números); qualquer outra coisa recebe a mensagem de sempre
  if coalesce(p_anuncio, '') !~ '^[0-9]{10,25}$' then return wpp_texto_variante(p_parceiro, 0); end if;
  select indice into i from wpp_variantes_anuncio where marca = p_marca and parceiro = p_parceiro and anuncio = p_anuncio;
  if i is null then
    perform pg_advisory_xact_lock(hashtext('wpp_variantes_' || p_parceiro));
    select indice into i from wpp_variantes_anuncio where marca = p_marca and parceiro = p_parceiro and anuncio = p_anuncio;
  end if;
  if i is null then
    select count(*) into n from wpp_variantes_anuncio where marca = p_marca and parceiro = p_parceiro;
    if n >= 179 then return wpp_texto_variante(p_parceiro, 0); end if;
    insert into wpp_variantes_anuncio (marca, parceiro, anuncio, indice)
      values (p_marca, p_parceiro, p_anuncio, wpp_proxima_variante(n))
      on conflict do nothing;
    select indice into i from wpp_variantes_anuncio where marca = p_marca and parceiro = p_parceiro and anuncio = p_anuncio;
  end if;
  return wpp_texto_variante(p_parceiro, coalesce(i, 0));
end $$;
revoke all on function public.teeds_wpp_mensagem(text, text, text) from public;
grant execute on function public.teeds_wpp_mensagem(text, text, text) to anon, authenticated;

-- os números do WhatsApp para o funil: total e por anúncio (o anúncio vem da mensagem; sem ela, do visitante)
create or replace function public.teeds_funil_whatsapp(p_marca text, p_parceiro text, p_de date, p_ate date)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb; de timestamptz; ate timestamptz;
begin
  if not public.teeds_admin_pleno_da(p_marca) then raise exception 'Só o administrador geral vê os números do WhatsApp'; end if;
  p_parceiro := coalesce(public.teeds_parceiro_forcado(p_marca), p_parceiro);
  de := p_de::timestamp at time zone 'America/Sao_Paulo';
  ate := (p_ate + 1)::timestamp at time zone 'America/Sao_Paulo';
  with f as (
    select f.*, a.print_em, a.print_aprovado_em, a.credenciais_em, a.etapa3_em, a.email_informado
      from wpp_funil f
      left join wpp_atendimento a on a.telefone = f.telefone
     where f.marca = p_marca and f.parceiro = p_parceiro
       and coalesce(f.etapa1_em, f.primeira_msg_em) >= de and coalesce(f.etapa1_em, f.primeira_msg_em) < ate
       and not exists (select 1 from wpp_atendimento t where t.telefone = f.telefone and t.teste_sem_conta)
  ), botao as (
    select e.conteudo as anuncio, count(distinct e.visitante) n
      from rastreio_eventos e
     where e.marca = p_marca and e.parceiro = p_parceiro and e.evento = 'quiz-concluiu'
       and e.criado_em >= de and e.criado_em < ate
       and e.detalhe->>'destino' = 'whatsapp'
       and not public.rastreio_robo(p_marca, e.visitante)
     group by 1
  ), por as (
    select coalesce(f.anuncio, '') anuncio,
           count(*) conversas, count(f.etapa2_em) etapa2, count(f.print_em) prints, count(f.print_aprovado_em) prints_ok,
           count(f.credenciais_em) liberados, sum(f.msgs_recebidas) recebidas
      from f group by 1
  )
  select jsonb_build_object(
    'wpp_conversas',      (select count(*) from f),
    'wpp_etapa1',         (select count(etapa1_em) from f),
    'wpp_etapa2',         (select count(etapa2_em) from f),
    'wpp_lembrete_2h',    (select count(lembrete_2h_em) from f),
    'wpp_lembrete_20h',   (select count(lembrete_20h_em) from f),
    'wpp_prints',         (select count(print_em) from f),
    'wpp_prints_ok',      (select count(print_aprovado_em) from f),
    'wpp_email',          (select count(email_informado) from f),
    'wpp_liberados',      (select count(credenciais_em) from f),
    'wpp_etapa3',         (select count(etapa3_em) from f),
    'wpp_msgs_recebidas', (select coalesce(sum(msgs_recebidas), 0) from f),
    'wpp_msgs_enviadas',  (select coalesce(sum(msgs_enviadas), 0) from f),
    'wpp_msgs_equipe',    (select coalesce(sum(msgs_equipe), 0) from f),
    'wpp_com_anuncio',    (select count(anuncio) from f),
    'por_anuncio', coalesce((
      select jsonb_agg(jsonb_build_object('anuncio', x.anuncio, 'botao', coalesce(b.n, 0), 'conversas', coalesce(p.conversas, 0),
                                          'etapa2', coalesce(p.etapa2, 0), 'prints', coalesce(p.prints, 0),
                                          'prints_ok', coalesce(p.prints_ok, 0), 'liberados', coalesce(p.liberados, 0),
                                          'recebidas', coalesce(p.recebidas, 0)))
        from (select anuncio from por union select anuncio from botao) x
        left join por p on p.anuncio = x.anuncio
        left join botao b on b.anuncio = x.anuncio), '[]'::jsonb)
  ) into v;
  return v;
end $$;
revoke all on function public.teeds_funil_whatsapp(text, text, date, date) from public;
grant execute on function public.teeds_funil_whatsapp(text, text, date, date) to authenticated;

-- a cada 15 min a função nicochat-marcos reconta as mensagens dos leads que falaram nos últimos 3 dias
create or replace function public.wpp_chamar_marcos(p_corpo jsonb)
returns void language sql security definer set search_path = public as $$
  select net.http_post(
    url := 'https://wonxykovfvfnuhzpqsle.supabase.co/functions/v1/nicochat-marcos',
    body := p_corpo,
    headers := jsonb_build_object('Content-Type', 'application/json')
  ) $$;

-- a recontagem das mensagens (aplicado à parte pelo SQL do Supabase, 08/12/2026 ~18h30)
-- select cron.schedule('wpp-contar-mensagens', '*/15 * * * *', $$select public.wpp_chamar_marcos('{"acao":"contar"}'::jsonb)$$);

-- 08/12/2026 ~19h: as duas sessões (anúncios e atendimento) fizeram frases por anúncio ao mesmo tempo; ficou esta.
-- Os 6 anúncios da campanha Benz receberam a frase de uma vez:
-- select teeds_wpp_mensagem('globalfly','v',a) from unnest(array['120251184191740083','120251184375860083',
--   '120251184589030083','120251184694700083','120251184849400083','120251184965030083']) a;
