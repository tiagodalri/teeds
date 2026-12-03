-- 03/12/2026 (Tiago: "quero mais filtros aqui, personalizados etc. datas etc"): Resultados por cliente
-- passa a aceitar um intervalo de datas (de/até), não só "últimos N dias".
--
-- São três funções NOVAS, com o sufixo _periodo. As antigas (p_dias) continuam como estão, para a tela
-- que já está no ar não quebrar. As contas são as mesmas das antigas; só a janela muda:
--   - p_de e p_ate são dias de Brasília, os dois inclusive (fora de ordem, são trocados);
--   - quando o fim é hoje ou depois, a janela fica aberta até agora, como nas antigas.
create or replace function public.teeds_relatorio_clientes_por_conta_periodo(p_de date default null, p_ate date default null, p_marca text default 'teeds')
returns table(user_id uuid, nome text, email text, contas_reais bigint, contas_demo bigint, operacoes_real bigint, operacoes_demo bigint, entradas_real numeric, entradas_demo numeric, pagamentos_real numeric, pagamentos_demo numeric, resultado_real numeric, resultado_demo numeric, comissao_real numeric, comissao_demo numeric, dias_com_dados bigint, dias_sem_resultado bigint, operacoes_robos_real bigint, operacoes_robos_demo bigint, resultado_robos_real numeric, resultado_robos_demo numeric, markup_robos_real numeric, markup_robos_demo numeric, ultimo_dia_real date, ultimo_dia_demo date, visto_em timestamptz)
language plpgsql stable set search_path to 'public' as $$
declare
  v_marcas text[] := public.teeds_marcas_em_foco(p_marca);
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_a date := coalesce(p_de, v_hoje - 29);
  v_b date := coalesce(p_ate, v_hoje);
  v_de date := greatest(least(v_a, v_b), v_hoje - 3650);
  v_ate date := greatest(v_a, v_b);
  v_aberto boolean := v_ate >= v_hoje;
  v_ini timestamptz := (v_de::timestamp at time zone 'America/Sao_Paulo');
  v_fim timestamptz := case when v_aberto then 'infinity'::timestamptz else ((v_ate + 1)::timestamp at time zone 'America/Sao_Paulo') end;
begin
  return query
  with diario as (
    select k.user_id,
           count(distinct k.conta_id) filter (where not k.demo) as contas_reais,
           count(distinct k.conta_id) filter (where k.demo)     as contas_demo,
           coalesce(sum(k.operacoes) filter (where not k.demo), 0) as operacoes_real,
           coalesce(sum(k.operacoes) filter (where k.demo), 0)     as operacoes_demo,
           coalesce(sum(k.entradas)  filter (where not k.demo), 0) as entradas_real,
           coalesce(sum(k.entradas)  filter (where k.demo), 0)     as entradas_demo,
           coalesce(sum(k.pagamentos) filter (where not k.demo), 0) as pagamentos_real,
           coalesce(sum(k.pagamentos) filter (where k.demo), 0)     as pagamentos_demo,
           coalesce(sum(k.resultado) filter (where not k.demo), 0) as resultado_real,
           coalesce(sum(k.resultado) filter (where k.demo), 0)     as resultado_demo,
           count(*) filter (where k.operacoes > 0) as dias_com_dados,
           count(*) filter (where k.operacoes > 0 and k.atualizado_em < timestamptz '2026-09-04 00:00:00+00') as dias_sem_resultado,
           max(k.dia) filter (where not k.demo and k.operacoes > 0) as ultimo_dia_real,
           max(k.dia) filter (where k.demo and k.operacoes > 0)     as ultimo_dia_demo
    from public.comissoes_diarias k
    where k.marca = any(v_marcas) and k.dia >= v_de and (v_aberto or k.dia <= v_ate)
    group by k.user_id
  ),
  robos as (
    select o.user_id,
           count(*) filter (where not o.demo) as operacoes_real,
           count(*) filter (where o.demo)     as operacoes_demo,
           coalesce(sum(o.resultado) filter (where not o.demo), 0) as resultado_real,
           coalesce(sum(o.resultado) filter (where o.demo), 0)     as resultado_demo,
           coalesce(sum(o.markup)    filter (where not o.demo), 0) as markup_real,
           coalesce(sum(o.markup)    filter (where o.demo), 0)     as markup_demo
    from public.operacoes_robos o
    where o.marca = any(v_marcas) and o.executada_em >= v_ini and o.executada_em < v_fim
    group by o.user_id
  ),
  -- a comissão é a da tela Comissões: operação por operação, I.A. + manuais, cada contrato uma vez só
  ops as (
    select distinct on (x.contract_id) x.* from (
      select 'ia'::text as origem, o.contract_id, o.user_id as uid, o.demo, coalesce(o.markup, 0) as mk
        from public.operacoes_robos o
       where o.marca = any(v_marcas) and o.executada_em >= v_ini and o.executada_em < v_fim
      union all
      select 'manual', m.contract_id, m.user_id, m.demo, coalesce(m.markup, 0)
        from public.operacoes_manuais m
       where m.marca = any(v_marcas) and m.comprada_em >= v_ini and m.comprada_em < v_fim and coalesce(m.pagamento, 0) > 0
    ) x
    order by x.contract_id, x.origem
  ),
  mk as (
    select ops.uid,
           coalesce(sum(ops.mk) filter (where not ops.demo), 0) as real,
           coalesce(sum(ops.mk) filter (where ops.demo), 0)     as demo,
           count(*) filter (where not ops.demo) as n_real,
           count(*) filter (where ops.demo)     as n_demo
    from ops group by ops.uid
  )
  select c.user_id, c.nome, c.email,
         coalesce(d.contas_reais, 0), coalesce(d.contas_demo, 0),
         greatest(coalesce(d.operacoes_real, 0), coalesce(k.n_real, 0))::bigint,
         greatest(coalesce(d.operacoes_demo, 0), coalesce(k.n_demo, 0))::bigint,
         coalesce(d.entradas_real, 0), coalesce(d.entradas_demo, 0),
         coalesce(d.pagamentos_real, 0), coalesce(d.pagamentos_demo, 0),
         coalesce(d.resultado_real, 0), coalesce(d.resultado_demo, 0),
         coalesce(k.real, 0), coalesce(k.demo, 0),
         coalesce(d.dias_com_dados, 0), coalesce(d.dias_sem_resultado, 0),
         coalesce(r.operacoes_real, 0), coalesce(r.operacoes_demo, 0),
         coalesce(r.resultado_real, 0), coalesce(r.resultado_demo, 0),
         coalesce(r.markup_real, 0), coalesce(r.markup_demo, 0),
         d.ultimo_dia_real, d.ultimo_dia_demo, c.visto_em
  from public.clientes c
  left join diario d on d.user_id = c.user_id
  left join robos  r on r.user_id = c.user_id
  left join mk     k on k.uid = c.user_id
  where c.marca = any(v_marcas)
    and not exists (select 1 from public.administradores a where a.user_id = c.user_id)
  order by coalesce(k.real, 0) desc,
           coalesce(d.operacoes_real, 0) desc,
           coalesce(k.demo, 0) desc,
           coalesce(d.operacoes_demo, 0) desc;
end $$;

create or replace function public.teeds_comissao_conferencia_periodo(p_de date default null, p_ate date default null, p_marca text default 'teeds', p_app_id text default null)
returns table(dia date, calculada numeric, oficial numeric, diferenca numeric, diferenca_pct numeric,
              operacoes bigint, contratos_deriv integer, clientes bigint, so_demo boolean)
language sql stable set search_path to 'public' as $$
  with marcas as (select public.teeds_marcas_em_foco(p_marca) as lista),
  hoje as (select (now() at time zone 'America/Sao_Paulo')::date as d),
  janela as (
    select least(coalesce(p_de, h.d - 29), coalesce(p_ate, h.d)) as de,
           greatest(coalesce(p_de, h.d - 29), coalesce(p_ate, h.d)) as ate,
           greatest(coalesce(p_de, h.d - 29), coalesce(p_ate, h.d)) >= h.d as aberto
    from hoje h
  ),
  nosso as (
    select k.dia, coalesce(sum(k.comissao), 0) as calculada,
           coalesce(sum(k.operacoes), 0) as operacoes,
           count(distinct k.user_id) as clientes
    from public.comissoes_diarias k, janela j, marcas m
    where k.marca = any(m.lista) and not k.demo and k.dia >= j.de and (j.aberto or k.dia <= j.ate)
    group by k.dia
  ),
  havia as (
    select k.dia, bool_and(k.demo) as so_demo
    from public.comissoes_diarias k, janela j, marcas m
    where k.marca = any(m.lista) and k.dia >= j.de and (j.aberto or k.dia <= j.ate)
    group by k.dia
  ),
  deriv as (
    select m.dia, sum(m.comissao) as comissao, sum(m.contratos)::integer as contratos
    from public.markup_oficial_diario m, janela j, marcas mk
    where m.dia >= j.de and (j.aberto or m.dia <= j.ate) and (p_app_id is null or m.app_id = p_app_id)
      and m.marca = any(mk.lista)
    group by m.dia
  )
  select coalesce(n.dia, d.dia, h.dia) as dia,
         coalesce(n.calculada, 0), coalesce(d.comissao, 0),
         coalesce(n.calculada, 0) - coalesce(d.comissao, 0),
         case when coalesce(d.comissao, 0) = 0 then null
              else round(((coalesce(n.calculada, 0) - d.comissao) / d.comissao * 100)::numeric, 2) end,
         coalesce(n.operacoes, 0), coalesce(d.contratos, 0)::integer, coalesce(n.clientes, 0),
         coalesce(h.so_demo, true)
  from nosso n
  full outer join deriv d on d.dia = n.dia
  full outer join havia h on h.dia = coalesce(n.dia, d.dia)
  order by 1 desc;
$$;

create or replace function public.teeds_operacoes_cliente_periodo(p_user_id uuid, p_de date default null, p_ate date default null, p_marca text default 'teeds')
returns table(contract_id bigint, conta_id text, demo boolean, robo_id text, robo_nome text,
              ativo text, tipo_contrato text, entrada numeric, pagamento numeric, resultado numeric,
              markup numeric, markup_deriv numeric, ganhou boolean, executada_em timestamptz)
language sql stable set search_path to 'public' as $$
  with hoje as (select (now() at time zone 'America/Sao_Paulo')::date as d),
  janela as (
    select (least(coalesce(p_de, h.d - 29), coalesce(p_ate, h.d))::timestamp at time zone 'America/Sao_Paulo') as ini,
           case when greatest(coalesce(p_de, h.d - 29), coalesce(p_ate, h.d)) >= h.d then 'infinity'::timestamptz
                else ((greatest(coalesce(p_de, h.d - 29), coalesce(p_ate, h.d)) + 1)::timestamp at time zone 'America/Sao_Paulo') end as fim
    from hoje h
  )
  select o.contract_id, o.conta_id, o.demo,
         o.robo_id, o.robo_nome, o.ativo, o.tipo_contrato,
         o.entrada, o.pagamento, o.resultado,
         o.markup, o.markup_deriv, o.ganhou, o.executada_em
  from public.operacoes_robos o, janela j
  where (o.marca = any(public.teeds_marcas_em_foco(p_marca)) or o.user_id = (select auth.uid()))
    and o.user_id = p_user_id
    and o.executada_em >= j.ini and o.executada_em < j.fim
  order by o.executada_em desc
  limit 5000;
$$;

-- só quem está logado chama (as tabelas por baixo continuam protegidas pelas regras de sempre)
revoke all on function public.teeds_relatorio_clientes_por_conta_periodo(date, date, text) from public, anon;
revoke all on function public.teeds_comissao_conferencia_periodo(date, date, text, text) from public, anon;
revoke all on function public.teeds_operacoes_cliente_periodo(uuid, date, date, text) from public, anon;
grant execute on function public.teeds_relatorio_clientes_por_conta_periodo(date, date, text) to authenticated;
grant execute on function public.teeds_comissao_conferencia_periodo(date, date, text, text) to authenticated;
grant execute on function public.teeds_operacoes_cliente_periodo(uuid, date, date, text) to authenticated;
