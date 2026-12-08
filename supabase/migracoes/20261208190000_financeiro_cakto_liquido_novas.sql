/*
  Financeiro › vendas novas da Cakto já pelo líquido (08/12/2026, Tiago: "Sim, prepare" — continuação de
  20261208160000_financeiro_cakto_liquido).

  O servidor (cakto.ts, guardarLiquido) passa a guardar em compras_cakto o que entra para o produtor
  (comissão de produtor do aviso, ou preço do plano − taxa) e quando a Cakto libera (Pix na hora, cartão D+2).
  A sincronização lança a venda por esse valor: a receber até a liberação, recebida nesse dia. Sem o líquido no aviso, lança o
  valor do cliente com a anotação "esperando o líquido" e troca sozinha quando ele chegar; venda já lançada e
  corrigida à mão não é tocada. Reembolso devolve o líquido.
*/
alter table public.compras_cakto add column if not exists valor_liquido numeric(14, 2);
alter table public.compras_cakto add column if not exists liberado_em timestamptz;

-- a anotação da venda: o que o cliente pagou e o que entrou (sem o líquido: a anotação de espera, sempre igual)
create or replace function public.fin_obs_cakto(p_bruto numeric, p_liquido numeric) returns text
language sql immutable set search_path to 'public' as $$
  select case
    when p_liquido is null then 'Valor que o cliente pagou; esperando a Cakto informar o que entrou.'
    when p_bruto is null or p_bruto = p_liquido then 'Entrou R$ ' || translate(to_char(p_liquido, 'FM999,999,990.00'), ',.', '.,') || '.'
    else 'Cliente pagou R$ ' || translate(to_char(p_bruto, 'FM999,999,990.00'), ',.', '.,') || '; entrou R$ '
         || translate(to_char(p_liquido, 'FM999,999,990.00'), ',.', '.,') || ' (a taxa da Cakto e os juros do parcelamento ficam com a Cakto).'
  end;
$$;

create or replace function public.fin_sincronizar_receitas_agora(p_marca text, p_cotacao numeric default null)
returns json language plpgsql security definer set search_path to 'public' as $function$
declare
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_cot numeric;
  v_cat_vendas uuid; v_cat_markup uuid; v_cat_reemb uuid;
  v_conta_naor uuid; v_conta_victor uuid; v_conta_deriv uuid;
  v_cakto int := 0; v_markup int := 0; n int;
begin
  if p_cotacao is not null and p_cotacao between 1 and 50 then
    insert into public.fin_cotacoes (dia, usd_brl) values (v_hoje, p_cotacao)
    on conflict (dia) do update set usd_brl = excluded.usd_brl, atualizado_em = now();
  end if;
  select usd_brl into v_cot from public.fin_cotacoes order by dia desc limit 1;

  select id into v_cat_vendas from public.fin_categorias where marca = p_marca and tipo = 'entrada' and nome = 'Vendas de planos' limit 1;
  if v_cat_vendas is null then insert into public.fin_categorias (marca, tipo, nome, cor, ordem) values (p_marca, 'entrada', 'Vendas de planos', '#B78D39', 2) returning id into v_cat_vendas; end if;
  select id into v_cat_markup from public.fin_categorias where marca = p_marca and tipo = 'entrada' and nome = 'Markup da Deriv' limit 1;
  if v_cat_markup is null then insert into public.fin_categorias (marca, tipo, nome, cor, ordem) values (p_marca, 'entrada', 'Markup da Deriv', '#0B9E4A', 1) returning id into v_cat_markup; end if;
  select id into v_cat_reemb from public.fin_categorias where marca = p_marca and tipo = 'saida' and nome = 'Reembolsos de vendas' limit 1;
  if v_cat_reemb is null then insert into public.fin_categorias (marca, tipo, nome, cor, ordem) values (p_marca, 'saida', 'Reembolsos de vendas', '#E11D48', 10) returning id into v_cat_reemb; end if;

  select id into v_conta_naor from public.fin_contas where marca = p_marca and nome = 'Cakto Naor' limit 1;
  if v_conta_naor is null then insert into public.fin_contas (marca, nome, tipo, cor, ordem) values (p_marca, 'Cakto Naor', 'plataforma', '#0E8C9B', 3) returning id into v_conta_naor; end if;
  select id into v_conta_victor from public.fin_contas where marca = p_marca and nome = 'Cakto Victor' limit 1;
  if v_conta_victor is null then insert into public.fin_contas (marca, nome, tipo, cor, ordem) values (p_marca, 'Cakto Victor', 'plataforma', '#B78D39', 4) returning id into v_conta_victor; end if;
  select id into v_conta_deriv from public.fin_contas where marca = p_marca and nome = 'Deriv · markup' limit 1;
  if v_conta_deriv is null then insert into public.fin_contas (marca, nome, tipo, cor, ordem) values (p_marca, 'Deriv · markup', 'plataforma', '#DC1F2E', 5) returning id into v_conta_deriv; end if;

  create temp table if not exists _fin_cakto (origem text, origem_id text, tipo text, descricao text, valor numeric, dia date,
    conta uuid, projeto uuid, contraparte text, pago date, obs text) on commit drop;
  truncate _fin_cakto;

  with ev as (
    select cc.*, (cc.recebido_em at time zone 'America/Sao_Paulo')::date as dia
      from public.compras_cakto cc where cc.marca = p_marca
  ), ped as (
    select e.pedido,
           max(e.valor) as valor,
           -- 08/12/2026: o que entrou de verdade e quando a Cakto liberou (o servidor guarda do aviso)
           max(e.valor_liquido) filter (where e.evento in ('purchase_approved', 'paid', 'approved', 'subscription_created')) as liquido,
           min((e.liberado_em at time zone 'America/Sao_Paulo')::date) filter (where e.evento in ('purchase_approved', 'paid', 'approved', 'subscription_created')) as liberado,
           (array_agg(e.produto order by e.recebido_em))[1] as produto,
           (array_agg(e.user_id order by e.recebido_em) filter (where e.user_id is not null))[1] as user_id,
           (array_agg(e.email order by e.recebido_em))[1] as email,
           min(e.dia) filter (where e.evento in ('purchase_approved', 'paid', 'approved', 'subscription_created')) as aprovado,
           min(e.dia) filter (where e.evento in ('refund', 'refunded', 'chargeback', 'chargedback')) as reembolso,
           bool_or(e.evento in ('chargeback', 'chargedback')) as chargeback
      from ev e group by e.pedido
  ), base as (
    select p.*, c.nome as cliente, c.parceiro,
           coalesce(pr.nome, p.produto) as produto_nome,
           case when c.parceiro = 'n' then v_conta_naor else v_conta_victor end as conta,
           (select fp.id from public.fin_projetos fp where fp.marca = p_marca and fp.parceiro = c.parceiro and fp.ativo order by fp.ordem limit 1) as projeto
      from ped p
      left join public.clientes c on c.user_id = p.user_id and c.marca = p_marca
      left join public.produtos pr on pr.id = p.produto
  )
  insert into _fin_cakto
  select 'cakto', b.pedido, 'receita', 'Cakto · ' || b.produto_nome || ' — ' || coalesce(b.cliente, b.email, 'cliente'),
         coalesce(b.liquido, b.valor), b.aprovado, b.conta, b.projeto, coalesce(b.cliente, b.email), coalesce(b.liberado, b.aprovado),
         public.fin_obs_cakto(b.valor, b.liquido)
    from base b where b.aprovado is not null and coalesce(b.valor, 0) > 0
  union all
  select 'cakto', b.pedido || ':renovou:' || r.dia, 'receita', 'Cakto · renovação ' || b.produto_nome || ' — ' || coalesce(b.cliente, b.email, 'cliente'),
         coalesce(r.liquido, r.valor, b.valor), r.dia, b.conta, b.projeto, coalesce(b.cliente, b.email), coalesce(r.liberado, r.dia),
         public.fin_obs_cakto(coalesce(r.valor, b.valor), r.liquido)
    from base b join (select distinct on (pedido, dia) pedido, dia, valor, valor_liquido as liquido, (liberado_em at time zone 'America/Sao_Paulo')::date as liberado
                        from ev where evento = 'subscription_renewed' order by pedido, dia, recebido_em) r on r.pedido = b.pedido
   where r.dia > b.aprovado and coalesce(r.valor, b.valor, 0) > 0
  union all
  -- o reembolso devolve ao cliente o que entrou (o líquido, quando se sabe)
  select 'cakto-reembolso', b.pedido, 'despesa',
         case when b.chargeback then 'Chargeback Cakto · ' else 'Reembolso Cakto · ' end || b.produto_nome || ' — ' || coalesce(b.cliente, b.email, 'cliente'),
         coalesce(b.liquido, b.valor), b.reembolso, b.conta, b.projeto, coalesce(b.cliente, b.email), b.reembolso, null
    from base b where b.aprovado is not null and b.reembolso is not null and coalesce(b.valor, 0) > 0;

  insert into public.fin_lancamentos (marca, tipo, descricao, valor, vencimento, pago_em, categoria_id, conta_id, projeto_id,
                                      contraparte, forma, observacoes, origem, origem_id, anexos, pago_fora)
  -- cartão: a Cakto libera em D+2; até lá a venda fica a receber, com a data da liberação
  select p_marca, x.tipo, x.descricao, x.valor, x.pago, case when x.pago <= v_hoje then x.pago end,
         case when x.tipo = 'receita' then v_cat_vendas else v_cat_reemb end, x.conta, x.projeto,
         x.contraparte, 'Plataforma', x.obs, x.origem, x.origem_id, '[]'::jsonb, false
    from _fin_cakto x
  -- venda já lançada não é regravada (o valor pode ter sido corrigido à mão), a não ser a que entrou pelo valor do
  -- cliente esperando o líquido: quando o líquido chega, ela passa a ele (08/12/2026)
  on conflict (marca, origem, origem_id) where origem is not null do update
     set valor = excluded.valor, vencimento = excluded.vencimento, pago_em = excluded.pago_em, observacoes = excluded.observacoes
   where (fin_lancamentos.observacoes = public.fin_obs_cakto(null, null) and excluded.observacoes is distinct from fin_lancamentos.observacoes)
      -- e a que esperava a liberação, no dia em que ela chega (só se ninguém mexeu no valor)
      or (fin_lancamentos.pago_em is null and excluded.pago_em is not null and fin_lancamentos.valor = excluded.valor
          and fin_lancamentos.observacoes is not distinct from excluded.observacoes);
  get diagnostics n = row_count;
  v_cakto := n;

  if v_cot is not null then
    with par as (
      select pa.codigo from public.parceiros pa where pa.marca = p_marca
      union select 'direto'
    ), mes as (
      select date_trunc('month', x.dia)::date as mes, nullif(par.codigo, 'direto') as parceiro,
             sum(x.markup) as usd, sum(x.ia_markup) as ia, sum(x.manual_markup) as manual
        from par, lateral public.teeds_markup_dias(array[p_marca], par.codigo, date '2026-10-01', v_hoje) x
       group by 1, 2
    )
    -- a Deriv paga no dia 15 do mês seguinte: entra a receber, com essa data prevista
    insert into public.fin_lancamentos (marca, tipo, descricao, valor, vencimento, pago_em, categoria_id, conta_id, projeto_id,
                                        contraparte, forma, observacoes, origem, origem_id, anexos, pago_fora)
    select p_marca, 'receita',
           'Markup Deriv · ' || to_char(m.mes, 'MM/YYYY') || ' — ' || coalesce(pa.nome, 'sem parceiro'),
           round(m.usd * v_cot, 2), (m.mes + interval '1 month' + interval '14 days')::date, null, v_cat_markup, v_conta_deriv,
           (select fp.id from public.fin_projetos fp where fp.marca = p_marca and fp.parceiro = m.parceiro and fp.ativo order by fp.ordem limit 1),
           'Deriv', 'Plataforma',
           'US$ ' || replace(round(m.usd, 2)::text, '.', ',') || ' (I.A. US$ ' || replace(round(m.ia, 2)::text, '.', ',')
             || ' + manual US$ ' || replace(round(m.manual, 2)::text, '.', ',') || ') × R$ ' || replace(round(v_cot, 4)::text, '.', ',')
             || ' — a mesma contagem do markup da plataforma (conta real). A Deriv paga no dia 15 do mês seguinte.',
           'markup-deriv', to_char(m.mes, 'YYYY-MM') || ':' || coalesce(m.parceiro, 'geral'), '[]'::jsonb, false
      from mes m left join public.parceiros pa on pa.marca = p_marca and pa.codigo = m.parceiro
     where round(m.usd * v_cot, 2) > 0
    on conflict (marca, origem, origem_id) where origem is not null do update
       set valor = excluded.valor, vencimento = excluded.vencimento, observacoes = excluded.observacoes
     -- reconta só enquanto não houve baixa e até 5 dias depois de o mês fechar
     where fin_lancamentos.pago_em is null
       and (to_date(split_part(fin_lancamentos.origem_id, ':', 1) || '-01', 'YYYY-MM-DD') + interval '1 month' + interval '5 days')::date > v_hoje
       and (fin_lancamentos.valor, fin_lancamentos.vencimento) is distinct from (excluded.valor, excluded.vencimento);
    get diagnostics n = row_count;
    v_markup := n;
  end if;

  return json_build_object('cakto', v_cakto, 'markup', v_markup, 'cotacao', v_cot);
end $function$;
