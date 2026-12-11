-- 11/12/2026 (Tiago: "uma coluna a mais com a origem daquele cliente… campanha x, anúncio tal… filtrar uma lista de
-- cliente que veio de uma determinada campanha… filtros inteligentes, me surpreenda"). Mockup aprovado em 11/12.
--
-- A origem de cada cliente sai do que a plataforma já anota:
--   rastreio_visitantes  (1º e último toque do navegador que se cadastrou: canal, campanha, anúncio, link curto)
--   leads_capturados     (as marcações do formulário e a página: o=wpp-atendimento é o atendimento do WhatsApp)
--   meta_ponte_entidade  (o nome do anúncio da Meta pelo id que vem no utm_content)
--   rastreio_links       (o nome do link curto: sl-victor-stories...)
-- Nada é gravado: a origem é lida na hora, só por administrador.

create or replace function public.teeds_origem_dos_clientes(p_marcas text[])
returns table(user_id uuid, marca text, canal text, campanha text, anuncio_id text, anuncio_nome text, link_nome text, origem jsonb)
language plpgsql stable security definer set search_path to 'public'
as $function$
begin
  if not exists (select 1 from public.administradores a where a.user_id = auth.uid()) then return; end if;
  return query
  with c as (
    select c.user_id, c.marca, lower(btrim(c.email)) as em from public.clientes c where c.marca = any(p_marcas)
  ),
  x as (
    select c.user_id, c.marca, r.*, l.campanha as l_campanha, l.origem as l_origem, l.meio as l_meio, l.conteudo as l_conteudo,
      l.pagina as l_pagina,
      (coalesce(l.pagina, '') ~* '[?&]o=wpp-atendimento' or (l.origem = 'whatsapp' and l.meio = 'atendimento')) as wa_atendimento,
      case r.p_canal when 'bio-instagram' then 'instagram' when 'google' then 'busca' when 'facebook' then 'busca' else nullif(r.p_canal, '') end as rc
    from c
    left join lateral (
      select v.p_canal, v.p_origem, v.p_meio, v.p_campanha, v.p_conteudo, v.p_link, v.p_ref,
             v.u_canal, v.u_campanha, v.u_conteudo, v.u_link, v.primeira_em, v.ultima_em, v.dispositivo, v.navegador, v.visitas
      from public.rastreio_visitantes v
      where v.marca = c.marca and v.email_normalizado = c.em
      order by v.primeira_em asc nulls last limit 1
    ) r on true
    left join public.leads_capturados l on l.marca = c.marca and l.email_normalizado = c.em
  ),
  y as (
    select x.*,
      case
        when x.wa_atendimento then 'whatsapp'
        when x.rc = 'anuncio-meta' or x.l_meio = 'pago' or x.l_origem = 'meta' then 'anuncio-meta'
        when x.rc is not null and x.rc <> 'direto' then x.rc
        when x.l_origem in ('instagram', 'ig') then 'instagram'
        when x.l_origem in ('stories', 'whatsapp', 'email') then x.l_origem
        when x.l_origem in ('google', 'facebook') then 'busca'
        when x.l_origem = 'admin' then 'equipe'
        when x.rc = 'direto' then 'direto'
        else 'sem-rastro'
      end as o_canal,
      coalesce(nullif(x.p_campanha, ''), nullif(x.l_campanha, '')) as o_campanha,
      coalesce(nullif(x.p_link, ''), nullif(substring(coalesce(x.l_pagina, '') from '[?&]o=([^&#]+)'), '')) as o_link
    from x
  )
  select y.user_id, y.marca, y.o_canal, y.o_campanha,
    case when y.o_canal = 'anuncio-meta' then coalesce(nullif(y.p_conteudo, ''), nullif(y.l_conteudo, '')) end,
    ea.nome, rl.nome,
    jsonb_strip_nulls(jsonb_build_object(
      'canal', y.o_canal, 'campanha', y.o_campanha,
      'anuncio_id', case when y.o_canal = 'anuncio-meta' then coalesce(nullif(y.p_conteudo, ''), nullif(y.l_conteudo, '')) end,
      'anuncio_nome', ea.nome, 'link', y.o_link, 'link_nome', rl.nome,
      'origem', coalesce(nullif(y.p_origem, ''), y.l_origem), 'meio', coalesce(nullif(y.p_meio, ''), y.l_meio),
      'conteudo', case when y.o_canal <> 'anuncio-meta' then coalesce(nullif(y.p_conteudo, ''), y.l_conteudo) end,
      'ref', y.p_ref, 'primeira_em', y.primeira_em, 'ultima_em', y.ultima_em,
      'dispositivo', y.dispositivo, 'navegador', y.navegador, 'visitas', y.visitas,
      'pagina', y.l_pagina,
      'ultimo', case when y.u_canal is not null then jsonb_strip_nulls(jsonb_build_object(
        'canal', y.u_canal, 'campanha', y.u_campanha, 'link', y.u_link, 'anuncio_nome', eu.nome,
        'conteudo', case when y.u_canal <> 'anuncio-meta' then y.u_conteudo end)) end
    ))
  from y
  left join lateral (select e.dados->>'nome' as nome from public.meta_ponte_entidade e
    where e.marca = y.marca and e.tipo = 'anuncio' and e.id = case when y.o_canal = 'anuncio-meta' then coalesce(nullif(y.p_conteudo, ''), nullif(y.l_conteudo, '')) end limit 1) ea on true
  left join lateral (select e.dados->>'nome' as nome from public.meta_ponte_entidade e
    where e.marca = y.marca and e.tipo = 'anuncio' and y.u_canal = 'anuncio-meta' and e.id = y.u_conteudo limit 1) eu on true
  left join public.rastreio_links rl on rl.marca = y.marca and rl.codigo = y.o_link;
end $function$;

revoke all on function public.teeds_origem_dos_clientes(text[]) from public, anon;
grant execute on function public.teeds_origem_dos_clientes(text[]) to authenticated, service_role;

-- A tabela de clientes do painel ganha a origem e os filtros. Os parâmetros novos têm valor padrão: quem chama
-- com os 7 de antes (o app que ainda não atualizou) continua recebendo a mesma resposta, com campos a mais.
drop function if exists public.teeds_clientes_pagina(text, text, text, integer, integer, text, text);

create or replace function public.teeds_clientes_pagina(
  p_marca text default 'teeds', p_busca text default null, p_status text default 'todos', p_limite integer default 50,
  p_offset integer default 0, p_ordem text default 'cadastro', p_parceiro text default null,
  p_canal text default null, p_campanha text default null, p_anuncio text default null,
  p_inteligente text default null, p_dias integer default null)
returns jsonb
language sql stable set search_path to 'public'
as $function$
with marcas as (select public.teeds_marcas_em_foco(p_marca) as lista),
mk as materialized (select * from public.teeds_markup_dos_clientes((select lista from marcas))),
og as materialized (select * from public.teeds_origem_dos_clientes((select lista from marcas))),
base as materialized (
  select c.*,
    case when c.acesso_expira_em is not null and c.acesso_expira_em < now() and coalesce(c.status_acesso, 'ativo') = 'ativo'
      then 'expirado' else coalesce(c.status_acesso, 'ativo') end as situacao,
    (select sum(d.saldo) from public.contas_deriv d
      where d.user_id = c.user_id and coalesce(d.tipo, '') <> 'demo') as saldo_real,
    exists (select 1 from public.contas_deriv d where d.user_id = c.user_id) as deriv_conectada,
    mk.markup as markup_total, mk.markup_hoje, mk.operacoes as operacoes_reais,
    coalesce(og.canal, 'sem-rastro') as origem_canal, og.campanha as origem_campanha, og.anuncio_id as origem_anuncio,
    og.anuncio_nome as origem_anuncio_nome, og.link_nome as origem_link_nome, og.origem
  from public.clientes c
  cross join marcas m
  left join mk on mk.user_id = c.user_id and mk.marca = c.marca
  left join og on og.user_id = c.user_id and og.marca = c.marca
  where c.marca = any(m.lista)
    and (p_parceiro is null or btrim(p_parceiro) = ''
         or (p_parceiro = 'direto' and c.parceiro is null)
         or c.parceiro = p_parceiro)
),
totais as (
  select count(*) as total,
    count(*) filter (where situacao = 'ativo') as ativos,
    count(*) filter (where situacao = 'expirado') as expirados,
    count(*) filter (where acesso_expira_em is not null and acesso_expira_em >= now()
                       and acesso_expira_em <= now() + interval '7 days') as vencendo,
    count(*) filter (where coalesce(total_acessos, 0) > 0 and visto_em >= now() - interval '1 day') as ativos24h,
    count(*) filter (where coalesce(total_acessos, 0) > 0) as acessaram,
    count(*) filter (where deriv_conectada) as com_deriv
  from base
),
-- f0: status, busca e período (os cartões de canal contam daqui); f1: + canal; f2: + campanha; f3: + anúncio
f0 as (
  select * from base
  where (p_status = 'todos' or situacao = p_status)
    and (p_dias is null or p_dias <= 0 or criado_em >= now() - make_interval(days => p_dias))
    and (
      p_busca is null or btrim(p_busca) = ''
      or nome ilike '%' || btrim(p_busca) || '%'
      or email ilike '%' || btrim(p_busca) || '%'
      or telefone ilike '%' || btrim(p_busca) || '%'
      or cpf ilike '%' || btrim(p_busca) || '%'
      or origem_campanha ilike '%' || btrim(p_busca) || '%'
      or origem_anuncio_nome ilike '%' || btrim(p_busca) || '%'
      or origem_link_nome ilike '%' || btrim(p_busca) || '%'
    )
),
f1 as (select * from f0 where p_canal is null or btrim(p_canal) = '' or origem_canal = p_canal),
f2 as (select * from f1 where p_campanha is null or btrim(p_campanha) = '' or origem_campanha = p_campanha
                              or (p_campanha = '(sem campanha)' and origem_campanha is null)),
f3 as (select * from f2 where p_anuncio is null or btrim(p_anuncio) = '' or origem_anuncio = p_anuncio),
filtrados as (
  select * from f3
  where case coalesce(p_inteligente, '')
    when 'nunca-entrou' then coalesce(total_acessos, 0) = 0
    when 'sem-deriv' then coalesce(total_acessos, 0) > 0 and not deriv_conectada
    when 'sem-saldo' then saldo_real is not null and saldo_real < 1
    when 'com-saldo' then coalesce(saldo_real, 0) >= 1
    when 'esfriando' then coalesce(total_acessos, 0) > 0 and visto_em < now() - interval '7 days'
    when 'novos' then criado_em >= now() - interval '7 days'
    else true end
),
pagina as (
  select * from filtrados
  order by
    case
      when p_ordem in ('acesso', 'acesso-asc') and visto_em is null then 1
      when p_ordem in ('saldo', 'saldo-asc') and saldo_real is null then 1
      when p_ordem in ('markup', 'markup-asc') and markup_total is null then 1
      else 0
    end,
    case when p_ordem = 'acessos' and coalesce(total_acessos, 0) > 0 then 0 else 1 end,
    case when p_ordem = 'acessos' then visto_em end desc nulls last,
    case when p_ordem = 'acesso' then visto_em end desc,
    case when p_ordem = 'acesso-asc' then visto_em end asc,
    case when p_ordem = 'saldo' then saldo_real end desc,
    case when p_ordem = 'saldo-asc' then saldo_real end asc,
    case when p_ordem = 'markup' then markup_total end desc,
    case when p_ordem = 'markup-asc' then markup_total end asc,
    case when p_ordem = 'nome' then lower(coalesce(nullif(btrim(nome), ''), email)) end asc,
    case when p_ordem = 'nome-desc' then lower(coalesce(nullif(btrim(nome), ''), email)) end desc,
    case when p_ordem = 'status' then situacao end asc,
    case when p_ordem = 'status-desc' then situacao end desc,
    case when p_ordem = 'plano' then coalesce(plano_id, 'essencial') end asc,
    case when p_ordem = 'plano-desc' then coalesce(plano_id, 'essencial') end desc,
    case when p_ordem = 'origem' then origem_canal || '|' || coalesce(origem_campanha, '~') || '|' || coalesce(origem_anuncio_nome, origem_link_nome, '~') end asc,
    case when p_ordem = 'origem-desc' then origem_canal || '|' || coalesce(origem_campanha, '~') || '|' || coalesce(origem_anuncio_nome, origem_link_nome, '~') end desc,
    case when p_ordem = 'cadastro-asc' then criado_em end asc,
    criado_em desc, user_id desc
  limit greatest(1, least(coalesce(p_limite, 50), 500))
  offset greatest(0, coalesce(p_offset, 0))
),
por_plano as (
  select coalesce(plano_id, 'essencial') as plano, count(*) as total from base group by 1
),
por_marca as (
  select marca, count(*) as total,
         count(*) filter (where coalesce(total_acessos, 0) > 0 and visto_em >= now() - interval '1 day') as ativos24h
  from base group by 1
),
melhor as (
  select origem_anuncio as id, max(origem_anuncio_nome) as nome, count(*) as total, count(*) filter (where deriv_conectada) as deriv
  from filtrados where origem_anuncio is not null group by 1 having count(*) >= 10
  order by count(*) filter (where deriv_conectada)::numeric / count(*) desc, count(*) desc limit 1
)
select jsonb_build_object(
  'total', (select total from totais),
  'ativos', (select ativos from totais),
  'expirados', (select expirados from totais),
  'vencendo', (select vencendo from totais),
  'ativos24h', (select ativos24h from totais),
  'acessaram', (select acessaram from totais),
  'filtrados', (select count(*) from filtrados),
  'por_plano', (select coalesce(jsonb_object_agg(plano, total), '{}'::jsonb) from por_plano),
  'por_marca', (select coalesce(jsonb_agg(jsonb_build_object('marca', marca, 'total', total, 'ativos24h', ativos24h) order by total desc), '[]'::jsonb) from por_marca),
  'origens', jsonb_build_object(
    'canais', (select coalesce(jsonb_agg(jsonb_build_object('canal', canal, 'total', total, 'deriv', deriv) order by total desc), '[]'::jsonb)
               from (select origem_canal as canal, count(*) as total, count(*) filter (where deriv_conectada) as deriv from f0 group by 1) t),
    'campanhas', (select coalesce(jsonb_agg(jsonb_build_object('campanha', campanha, 'total', total, 'deriv', deriv) order by total desc), '[]'::jsonb)
               from (select coalesce(origem_campanha, '(sem campanha)') as campanha, count(*) as total, count(*) filter (where deriv_conectada) as deriv
                     from f1 group by 1 order by 2 desc limit 80) t),
    'anuncios', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nome', nome, 'campanha', campanha, 'total', total, 'deriv', deriv) order by total desc), '[]'::jsonb)
               from (select origem_anuncio as id, max(origem_anuncio_nome) as nome, max(origem_campanha) as campanha, count(*) as total,
                            count(*) filter (where deriv_conectada) as deriv
                     from f2 where origem_anuncio is not null group by 1 order by 4 desc limit 120) t),
    'inteligentes', (select jsonb_build_object(
        'nunca-entrou', count(*) filter (where coalesce(total_acessos, 0) = 0),
        'sem-deriv', count(*) filter (where coalesce(total_acessos, 0) > 0 and not deriv_conectada),
        'sem-saldo', count(*) filter (where saldo_real is not null and saldo_real < 1),
        'com-saldo', count(*) filter (where coalesce(saldo_real, 0) >= 1),
        'esfriando', count(*) filter (where coalesce(total_acessos, 0) > 0 and visto_em < now() - interval '7 days'),
        'novos', count(*) filter (where criado_em >= now() - interval '7 days')) from f3),
    'resumo', (select jsonb_build_object(
        'total', count(*), 'acessaram', count(*) filter (where coalesce(total_acessos, 0) > 0),
        'deriv', count(*) filter (where deriv_conectada), 'com_saldo', count(*) filter (where coalesce(saldo_real, 0) >= 1),
        'markup', coalesce(sum(markup_total), 0),
        'base_total', (select total from totais), 'base_deriv', (select com_deriv from totais)) from filtrados),
    'melhor_anuncio', (select to_jsonb(melhor) from melhor)
  ),
  'pagina', (select coalesce(jsonb_agg(to_jsonb(p) - 'deriv_conectada' - 'origem_anuncio_nome' - 'origem_link_nome'), '[]'::jsonb) from (select * from pagina) p)
);
$function$;

grant execute on function public.teeds_clientes_pagina(text, text, text, integer, integer, text, text, text, text, text, text, integer)
  to anon, authenticated, service_role;
