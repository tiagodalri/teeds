-- Pixel do TikTok pelo servidor (10/12/2026): Events API, igual à API de Conversões da Meta (meta_conversoes).
-- A função tiktok-eventos manda cada event_id uma vez só e anota aqui o resultado. A chave (token de acesso
-- que o Gerenciador de Eventos do TikTok gera) fica em config_servicos como TIKTOK_EVENTS_<MARCA>_<PARCEIRO>;
-- quem cola é o administrador geral, em Administração › Parceiros, e ela nunca é lida de volta.

create table if not exists public.tiktok_eventos (
  id bigserial primary key,
  marca text not null,
  parceiro text not null,
  evento text not null,
  event_id text not null,
  lead_id uuid,
  situacao text not null default 'pendente',
  detalhe text,
  criado_em timestamptz not null default now(),
  unique (marca, parceiro, event_id)
);
alter table public.tiktok_eventos enable row level security;
revoke all on public.tiktok_eventos from anon, authenticated;
alter table public.tiktok_eventos add constraint tiktok_eventos_situacao check (situacao in ('pendente', 'enviado', 'sem-chave', 'erro'));
create index if not exists tiktok_eventos_marca_criado on public.tiktok_eventos (marca, parceiro, criado_em desc);

create or replace function public.teeds_tiktok_chave_salvar(p_marca text, p_parceiro text, p_chave text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_nome text; v_chave text := btrim(coalesce(p_chave, ''));
begin
  if not public.teeds_admin_pleno_da(p_marca) then raise exception 'Só o administrador geral configura o pixel'; end if;
  p_parceiro := coalesce(public.teeds_parceiro_forcado(p_marca), p_parceiro);
  if p_parceiro !~ '^[a-z0-9]{1,12}$' then raise exception 'Parceiro inválido'; end if;
  v_nome := 'TIKTOK_EVENTS_' || upper(p_marca) || '_' || upper(p_parceiro);
  if v_chave = '' then delete from public.config_servicos where chave = v_nome; return; end if;
  if v_chave !~ '^[A-Za-z0-9]{30,120}$' then
    raise exception 'Essa não parece a chave do TikTok. Copie de novo o token de acesso no Gerenciador de Eventos (só letras e números, sem espaço).';
  end if;
  insert into public.config_servicos (chave, valor, atualizado_em) values (v_nome, v_chave, now())
  on conflict (chave) do update set valor = excluded.valor, atualizado_em = now();
end $$;

create or replace function public.teeds_tiktok_situacao(p_marca text, p_parceiro text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_nome text; v_em timestamptz; v jsonb;
begin
  if not public.teeds_admin_pleno_da(p_marca) then raise exception 'Só o administrador geral vê o pixel'; end if;
  p_parceiro := coalesce(public.teeds_parceiro_forcado(p_marca), p_parceiro);
  v_nome := 'TIKTOK_EVENTS_' || upper(p_marca) || '_' || upper(p_parceiro);
  select atualizado_em into v_em from public.config_servicos where chave = v_nome;
  select jsonb_build_object(
    'temChave', v_em is not null,
    'chaveEm', v_em,
    'enviados', count(*) filter (where situacao = 'enviado'),
    'semChave', count(*) filter (where situacao = 'sem-chave'),
    'ultimoEnvio', (select max(e.criado_em) from public.tiktok_eventos e where e.marca = p_marca and e.parceiro = p_parceiro and e.situacao = 'enviado'),
    'ultimoErro', (select jsonb_build_object('em', e.criado_em, 'detalhe', e.detalhe) from public.tiktok_eventos e
                   where e.marca = p_marca and e.parceiro = p_parceiro and e.situacao = 'erro' order by e.criado_em desc limit 1)
  ) into v
  from public.tiktok_eventos t where t.marca = p_marca and t.parceiro = p_parceiro and t.criado_em > now() - interval '7 days';
  return v;
end $$;

revoke all on function public.teeds_tiktok_chave_salvar(text, text, text) from public, anon;
revoke all on function public.teeds_tiktok_situacao(text, text) from public, anon;
grant execute on function public.teeds_tiktok_chave_salvar(text, text, text) to authenticated;
grant execute on function public.teeds_tiktok_situacao(text, text) to authenticated;
