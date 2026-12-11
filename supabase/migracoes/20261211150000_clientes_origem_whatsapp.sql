-- 11/12/2026 (Tiago: "esses clientes estão marcados WhatsApp Victor, ok, mas vieram de alguma campanha, não vieram?
-- use toda sua inteligência de trackeamento"). Quem chega pelo anúncio de conversa (Contato) da Meta tem a campanha, o
-- conjunto e o anúncio em wpp_marcacoes (a ponte do atendimento grava o referral do WhatsApp). A origem do cliente
-- passa a ler essa marcação pela conta (user_id) ou pelo telefone (DDD + 8 últimos dígitos: com ou sem o 9).
-- Com anúncio: canal 'anuncio-meta', via 'whatsapp'. Um anúncio anotado no site, ou outro canal que veio ANTES da conversa,
-- continua valendo (o primeiro toque manda).

create or replace function public.teeds_origem_dos_clientes(p_marcas text[])
returns table(user_id uuid, marca text, canal text, campanha text, anuncio_id text, anuncio_nome text, link_nome text, origem jsonb)
language plpgsql stable security definer set search_path to 'public'
as $function$
begin
  if not exists (select 1 from public.administradores a where a.user_id = auth.uid()) then return; end if;
  return query
  with c as (
    select c.user_id, c.marca, lower(btrim(c.email)) as em,
      case when length(regexp_replace(coalesce(c.telefone, ''), '\D', '', 'g')) >= 12 and regexp_replace(c.telefone, '\D', '', 'g') like '55%'
        then substr(regexp_replace(c.telefone, '\D', '', 'g'), 3, 2) || right(regexp_replace(c.telefone, '\D', '', 'g'), 8) end as fone
    from public.clientes c where c.marca = any(p_marcas)
  ),
  wm as (
    select m.marca, m.user_id, m.campanha_id, m.campanha_nome, m.conjunto_nome, m.anuncio_id, m.anuncio_nome, m.primeira_msg_em,
      case when regexp_replace(m.telefone, '\D', '', 'g') like '55%' then substr(regexp_replace(m.telefone, '\D', '', 'g'), 3, 2) || right(regexp_replace(m.telefone, '\D', '', 'g'), 8) end as fone
    from public.wpp_marcacoes m
    where m.marca = any(p_marcas) and m.anuncio_id is not null and coalesce(m.teste, false) = false
  ),
  x as (
    select c.user_id, c.marca, r.*, l.campanha as l_campanha, l.origem as l_origem, l.meio as l_meio, l.conteudo as l_conteudo,
      l.pagina as l_pagina, w.campanha_nome as w_campanha, w.conjunto_nome as w_conjunto, w.anuncio_id as w_anuncio, w.anuncio_nome as w_anuncio_nome,
      w.primeira_msg_em as w_em,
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
    left join lateral (
      select wm.* from wm
      where wm.marca = c.marca and (wm.user_id = c.user_id or (c.fone is not null and wm.fone = c.fone))
      order by (wm.user_id = c.user_id) desc nulls last, wm.primeira_msg_em asc limit 1
    ) w on true
  ),
  y as (
    select x.*,
      -- o anúncio de conversa vale quando o site não tem um anúncio anotado antes
      (x.w_anuncio is not null and coalesce(x.rc, '') <> 'anuncio-meta' and coalesce(x.l_meio, '') <> 'pago'
        and (x.wa_atendimento or coalesce(x.rc, 'direto') = 'direto' or x.primeira_em is null or x.w_em <= x.primeira_em)) as via_wpp,
      case
        when x.w_anuncio is not null and coalesce(x.rc, '') <> 'anuncio-meta' and coalesce(x.l_meio, '') <> 'pago'
          and (x.wa_atendimento or coalesce(x.rc, 'direto') = 'direto' or x.primeira_em is null or x.w_em <= x.primeira_em) then 'anuncio-meta'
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
      coalesce(nullif(x.p_link, ''), nullif(substring(coalesce(x.l_pagina, '') from '[?&]o=([^&#]+)'), '')) as o_link
    from x
  ),
  z as (
    select y.*,
      case when y.via_wpp then y.w_campanha else coalesce(nullif(y.p_campanha, ''), nullif(y.l_campanha, '')) end as o_campanha,
      case when y.via_wpp then y.w_anuncio
           when y.o_canal = 'anuncio-meta' then coalesce(nullif(y.p_conteudo, ''), nullif(y.l_conteudo, '')) end as o_anuncio
    from y
  )
  select z.user_id, z.marca, z.o_canal, z.o_campanha, z.o_anuncio,
    coalesce(case when z.via_wpp then z.w_anuncio_nome end, ea.nome), rl.nome,
    jsonb_strip_nulls(jsonb_build_object(
      'canal', z.o_canal, 'campanha', z.o_campanha, 'anuncio_id', z.o_anuncio,
      'anuncio_nome', coalesce(case when z.via_wpp then z.w_anuncio_nome end, ea.nome),
      'conjunto', case when z.via_wpp then z.w_conjunto end,
      'via', case when z.via_wpp then 'whatsapp' end,
      'conversa_em', case when z.via_wpp then z.w_em end,
      'link', z.o_link, 'link_nome', rl.nome,
      'origem', coalesce(nullif(z.p_origem, ''), z.l_origem), 'meio', coalesce(nullif(z.p_meio, ''), z.l_meio),
      'conteudo', case when z.o_canal <> 'anuncio-meta' then coalesce(nullif(z.p_conteudo, ''), z.l_conteudo) end,
      'ref', z.p_ref, 'primeira_em', coalesce(case when z.via_wpp then z.w_em end, z.primeira_em), 'ultima_em', z.ultima_em,
      'dispositivo', z.dispositivo, 'navegador', z.navegador, 'visitas', z.visitas,
      'pagina', z.l_pagina,
      'ultimo', case when z.u_canal is not null then jsonb_strip_nulls(jsonb_build_object(
        'canal', z.u_canal, 'campanha', z.u_campanha, 'link', z.u_link, 'anuncio_nome', eu.nome,
        'conteudo', case when z.u_canal <> 'anuncio-meta' then z.u_conteudo end)) end
    ))
  from z
  left join lateral (select e.dados->>'nome' as nome from public.meta_ponte_entidade e
    where e.marca = z.marca and e.tipo = 'anuncio' and not z.via_wpp and e.id = z.o_anuncio limit 1) ea on true
  left join lateral (select e.dados->>'nome' as nome from public.meta_ponte_entidade e
    where e.marca = z.marca and e.tipo = 'anuncio' and z.u_canal = 'anuncio-meta' and e.id = z.u_conteudo limit 1) eu on true
  left join public.rastreio_links rl on rl.marca = z.marca and rl.codigo = z.o_link;
end $function$;

revoke all on function public.teeds_origem_dos_clientes(text[]) from public, anon;
grant execute on function public.teeds_origem_dos_clientes(text[]) to authenticated, service_role;
