-- 23/12/2026 (Tiago: "nessas fichas também alguns dados a mais: resultado do cara desde que entrou, quanto já
-- depositou, quanto já sacou, qual resultado dele NA LIVE"). A ficha de cada membro na live ganha:
--   resultado_total / resultado_live: soma do resultado das operações em conta real (I.A. + manual), cada contrato
--     uma vez; a manual só conta quando já tem resultado (fechada);
--   depositado / sacado: movimentacoes_deriv em conta real (a coleta do servidor, de 6 em 6 h).
create or replace function public.teeds_fichas_da_live(p_marca text, p_ids uuid[], p_desde timestamp with time zone)
returns jsonb language plpgsql stable security definer set search_path to 'public'
as $function$
declare r jsonb;
begin
  if not public.teeds_sou_equipe_da(p_marca) then return '[]'::jsonb; end if;
  with ids as (
    select distinct u from unnest(coalesce(p_ids, '{}'::uuid[])) u limit 300
  ),
  cli as (
    select c.user_id, c.nome, c.foto_url, c.criado_em, c.acesso_inicio, c.plano_id, c.categoria, c.cidade, c.end_uf, c.regiao
      from public.clientes c join ids on ids.u = c.user_id
     where c.marca = p_marca and public.teeds_ve_cliente(p_marca, c.user_id)
       and not exists (select 1 from public.administradores a where a.user_id = c.user_id)
  ),
  ops as (
    select distinct on (x.user_id, x.contract_id) x.* from (
      select o.user_id, 'ia'::text as origem, o.contract_id, o.executada_em as quando, coalesce(o.markup, 0) as mk, o.resultado as res, true as conta_mk
        from public.operacoes_robos o join cli on cli.user_id = o.user_id
       where o.marca = p_marca and not o.demo
      union all
      select m.user_id, 'manual', m.contract_id, m.comprada_em, coalesce(m.markup, 0), m.resultado, coalesce(m.pagamento, 0) > 0
        from public.operacoes_manuais m join cli on cli.user_id = m.user_id
       where m.marca = p_marca and not m.demo
    ) x
    order by x.user_id, x.contract_id, x.origem
  ),
  soma as (
    select user_id,
           coalesce(sum(mk) filter (where conta_mk), 0) as total,
           coalesce(sum(mk) filter (where conta_mk and quando >= p_desde), 0) as na_live,
           count(*) filter (where conta_mk and quando >= p_desde) as ops_na_live,
           max(quando) filter (where conta_mk) as ultima,
           coalesce(sum(res), 0) as resultado_total,
           coalesce(sum(res) filter (where quando >= p_desde), 0) as resultado_live,
           count(*) filter (where res is not null) as ops_total
      from ops group by user_id
  ),
  saldo as (
    select d.user_id, sum(d.saldo) as saldo, max(d.moeda) as moeda
      from public.contas_deriv d join cli on cli.user_id = d.user_id
     where d.tipo = 'real' and (d.marca is null or d.marca = p_marca)
     group by d.user_id
  ),
  mov as (
    select v.user_id,
           coalesce(sum(v.valor) filter (where v.tipo = 'deposit'), 0) as depositado,
           coalesce(sum(abs(v.valor)) filter (where v.tipo = 'withdrawal'), 0) as sacado,
           count(*) filter (where v.tipo = 'deposit') as depositos
      from public.movimentacoes_deriv v join cli on cli.user_id = v.user_id
     where not coalesce(v.demo, false) and (v.marca is null or v.marca = p_marca)
     group by v.user_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', cli.user_id, 'nome', cli.nome, 'foto', cli.foto_url,
    'desde', coalesce(cli.acesso_inicio, cli.criado_em), 'plano', coalesce(cli.categoria, cli.plano_id),
    'cidade', coalesce(cli.cidade, ''), 'uf', coalesce(cli.end_uf, cli.regiao, ''),
    'saldo', saldo.saldo, 'moeda', coalesce(saldo.moeda, 'USD'),
    'markup_total', coalesce(soma.total, 0), 'markup_live', coalesce(soma.na_live, 0),
    'ops_live', coalesce(soma.ops_na_live, 0), 'ultima_op', soma.ultima,
    'resultado_total', coalesce(soma.resultado_total, 0), 'resultado_live', coalesce(soma.resultado_live, 0),
    'ops_total', coalesce(soma.ops_total, 0),
    'depositado', coalesce(mov.depositado, 0), 'sacado', coalesce(mov.sacado, 0), 'depositos', coalesce(mov.depositos, 0)
  )), '[]'::jsonb) into r
  from cli left join soma on soma.user_id = cli.user_id left join saldo on saldo.user_id = cli.user_id left join mov on mov.user_id = cli.user_id;
  return r;
end $function$;

-- 23/12/2026, depois (Tiago: "acrescente também redepósitos"): o CTE mov passou a numerar os depósitos de cada
-- pessoa (row_number por user_id e tipo, pela data) e a devolver 'redepositos' (depósitos depois do 1º) e
-- 'redepositado' (a soma deles). Aplicado no banco como migração fichas_da_live_redepositos.
