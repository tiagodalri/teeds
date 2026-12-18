/*
  Financeiro › valores em dólar e mês de referência (17/12/2026, Tiago, no fechamento de novembro):
    - "o valor em evidência seja o valor em dólar e a conversão em reais numa fonte menor"; "aporte/retirada em usd também,
      sempre deve ter a opção" -> fin_lancamentos.valor_usd (o R$ continua em valor e entra em todas as contas);
    - "o resultado de novembro aparece negativo... markup, afiliado, Cakto: foram receitas inerentes a novembro, tem que
      entrar no fechamento de novembro" -> fin_lancamentos.competencia (1º dia do mês a que pertence). A tela usa
      competencia ?? pago_em para dizer de que mês é a receita/despesa; o que não caiu segue no a receber.
  Preenche os que existem: markup (US$ das observações e o mês do origem_id), afiliado da Deriv (idem), Cakto (mês da
  venda). A sincronização passa a gravar os dois no markup e o mês na Cakto.
*/
alter table public.fin_lancamentos add column if not exists valor_usd numeric(14, 2) check (valor_usd is null or valor_usd >= 0);
alter table public.fin_lancamentos add column if not exists competencia date check (competencia is null or extract(day from competencia) = 1);

update public.fin_lancamentos
   set competencia = to_date(split_part(origem_id, ':', 1) || '-01', 'YYYY-MM-DD'),
       valor_usd = coalesce(valor_usd, nullif(replace(replace(substring(observacoes from '^US\$ ([0-9.,]+)'), '.', ''), ',', '.'), '')::numeric)
 where origem = 'markup-deriv' and origem_id ~ '^[0-9]{4}-[0-9]{2}:';
update public.fin_lancamentos
   set competencia = to_date(substring(origem_id from '^afiliado-([0-9]{4}-[0-9]{2})') || '-01', 'YYYY-MM-DD'),
       valor_usd = coalesce(valor_usd, nullif(replace(replace(substring(observacoes from 'US\$ ([0-9.,]+)'), '.', ''), ',', '.'), '')::numeric)
 where origem = 'afiliado-deriv' and origem_id ~ '^afiliado-[0-9]{4}-[0-9]{2}:';
update public.fin_lancamentos l
   set competencia = date_trunc('month', coalesce((select min((c.recebido_em at time zone 'America/Sao_Paulo')::date) from public.compras_cakto c
                                                    where c.pedido = split_part(l.origem_id, ':', 1)), l.vencimento))::date
 where l.origem = 'cakto' and l.competencia is null;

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
                                      contraparte, forma, observacoes, origem, origem_id, anexos, pago_fora, competencia)
  -- cartão: a Cakto libera em D+2; até lá a venda fica a receber, com a data da liberação
  select p_marca, x.tipo, x.descricao, x.valor, x.pago, case when x.pago <= v_hoje then x.pago end,
         case when x.tipo = 'receita' then v_cat_vendas else v_cat_reemb end, x.conta, x.projeto,
         x.contraparte, 'Plataforma', x.obs, x.origem, x.origem_id, '[]'::jsonb, false,
         date_trunc('month', x.dia)::date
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
                                        contraparte, forma, observacoes, origem, origem_id, anexos, pago_fora, valor_usd, competencia)
    select p_marca, 'receita',
           'Markup Deriv · ' || to_char(m.mes, 'MM/YYYY') || ' — ' || coalesce(pa.nome, 'sem parceiro'),
           round(m.usd * v_cot, 2), (m.mes + interval '1 month' + interval '14 days')::date, null, v_cat_markup, v_conta_deriv,
           (select fp.id from public.fin_projetos fp where fp.marca = p_marca and fp.parceiro = m.parceiro and fp.ativo order by fp.ordem limit 1),
           'Deriv', 'Plataforma',
           'US$ ' || replace(round(m.usd, 2)::text, '.', ',') || ' (I.A. US$ ' || replace(round(m.ia, 2)::text, '.', ',')
             || ' + manual US$ ' || replace(round(m.manual, 2)::text, '.', ',') || ') × R$ ' || replace(round(v_cot, 4)::text, '.', ',')
             || ' — a mesma contagem do markup da plataforma (conta real). A Deriv paga no dia 15 do mês seguinte.',
           'markup-deriv', to_char(m.mes, 'YYYY-MM') || ':' || coalesce(m.parceiro, 'geral'), '[]'::jsonb, false,
           round(m.usd, 2), m.mes
      from mes m left join public.parceiros pa on pa.marca = p_marca and pa.codigo = m.parceiro
     where round(m.usd * v_cot, 2) > 0
    on conflict (marca, origem, origem_id) where origem is not null do update
       set valor = excluded.valor, vencimento = excluded.vencimento, observacoes = excluded.observacoes,
           valor_usd = excluded.valor_usd, competencia = excluded.competencia
     -- reconta só enquanto não houve baixa e até 5 dias depois de o mês fechar
     where fin_lancamentos.pago_em is null
       and (to_date(split_part(fin_lancamentos.origem_id, ':', 1) || '-01', 'YYYY-MM-DD') + interval '1 month' + interval '5 days')::date > v_hoje
       and (fin_lancamentos.valor, fin_lancamentos.vencimento) is distinct from (excluded.valor, excluded.vencimento);
    get diagnostics n = row_count;
    v_markup := n;
  end if;

  return json_build_object('cakto', v_cakto, 'markup', v_markup, 'cotacao', v_cot);
end $function$;
