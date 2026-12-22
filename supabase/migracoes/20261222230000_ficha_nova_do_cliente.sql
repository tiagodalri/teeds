-- 22/12/2026: a nova ficha do cliente (GlobalFly), desenho aprovado pelo Tiago (Mockups/ficha-do-cliente.html).
-- Só leitura. Resultado = I.A. + manual em conta REAL (demo sempre à parte). Regra aprovada: saque que volta em até
-- 60 min com o mesmo valor é "foi e voltou da carteira": não conta como saque nem como redepósito.
-- Saque em movimentacoes_deriv é POSITIVO com tipo = 'withdrawal'.
-- As funções *_dados não conferem permissão e por isso ninguém as chama de fora: só as duas de baixo, que conferem.

create or replace function public.teeds_ficha_nova_movs(p_marca text, p_user uuid default null)
returns table (user_id uuid, conta_id text, id bigint, tipo text, valor numeric, saldo_depois numeric, em timestamptz, volta_id bigint, volta_em timestamptz, papel text)
language sql stable security definer set search_path to 'public' as $$
  with mv as (
    select m.user_id, m.conta_id, m.transacao_id as id, m.tipo, abs(m.valor) as valor, m.saldo_depois, m.ocorrida_em as em
      from public.movimentacoes_deriv m
     where m.marca = p_marca and not m.demo and m.tipo in ('deposit', 'withdrawal') and (p_user is null or m.user_id = p_user)
  ),
  par as (
    select distinct on (p.conta_id, p.did) p.* from (
      select distinct on (s.conta_id, s.id) s.conta_id, s.id as sid, d.id as did, d.em as dem
        from mv s join mv d on d.user_id = s.user_id and d.conta_id = s.conta_id and s.tipo = 'withdrawal' and d.tipo = 'deposit'
         and d.em > s.em and d.em <= s.em + interval '60 minutes' and abs(d.valor - s.valor) <= greatest(0.02, s.valor * 0.01)
       order by s.conta_id, s.id, d.em
    ) p order by p.conta_id, p.did, p.sid desc
  )
  select mv.user_id, mv.conta_id, mv.id, mv.tipo, mv.valor, mv.saldo_depois, mv.em, ida.did, ida.dem,
         case when ida.sid is not null then 'foi' when volta.did is not null then 'voltou'
              when mv.tipo = 'deposit' then 'deposito' else 'saque' end
    from mv left join par ida on ida.conta_id = mv.conta_id and ida.sid = mv.id
            left join par volta on volta.conta_id = mv.conta_id and volta.did = mv.id
$$;

create or replace function public.teeds_ficha_nova_dados(p_marca text, p_user uuid, p_esc text default null)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
#variable_conflict use_column
declare c record; r jsonb; tz constant text := 'America/Sao_Paulo';
begin
  select * into c from public.clientes cl where cl.user_id = p_user and cl.marca = p_marca limit 1;
  if not found then return null; end if;

  with
  movs as (select * from public.teeds_ficha_nova_movs(p_marca, p_user)),
  dep as (
    select d.*, row_number() over (order by d.em, d.id) as k, lag(d.em) over (order by d.em, d.id) as ant_em,
           lead(d.em) over (order by d.em, d.id) as prox_em
      from movs d where d.papel = 'deposito'
  ),
  ops as (
    select 'ia'::text as fonte, o.contract_id, o.conta_id, coalesce(nullif(trim(o.robo_nome), ''), o.robo_id) as nome, o.robo_id, o.ativo, o.demo,
           coalesce(o.entrada, 0) as entrada, coalesce(o.resultado, 0) as resultado, coalesce(o.markup, 0) as markup, o.executada_em as em
      from public.operacoes_robos o
     where o.user_id = p_user and o.marca = p_marca and (p_esc is null or coalesce(o.parceiro, c.parceiro, '') = p_esc)
    union all
    select 'manual', m.contract_id, m.conta_id, 'Manual', null, m.ativo, m.demo,
           coalesce(m.entrada, 0), coalesce(m.resultado, 0), coalesce(m.markup, 0), m.comprada_em
      from public.operacoes_manuais m
     where m.user_id = p_user and m.marca = p_marca and m.situacao is distinct from 'aberta'
       and (p_esc is null or coalesce(m.parceiro, c.parceiro, '') = p_esc)
       and not exists (select 1 from public.operacoes_robos x where x.user_id = p_user and x.contract_id = m.contract_id)
  ),
  reais as (select * from ops where not demo),
  ses as (
    select s.*, coalesce(s.encerrada_em, s.atualizada_em, s.criada_em) as fim,
           case when s.motivo_da_parada ilike 'meta de lucro%' then 'meta' when s.motivo_da_parada ilike 'limite de perda%' then 'stop'
                when s.motivo_da_parada ilike '%Insufficient%' then 'saldo' else 'parou' end as final,
           lead(s.criada_em) over (partition by s.demo order by s.criada_em) as prox
      from public.sessoes_robos s
     where s.user_id = p_user and s.marca = p_marca and coalesce(s.operacoes, 0) > 0
       and (p_esc is null or coalesce(s.parceiro, c.parceiro, '') = p_esc)
  ),
  -- saldo corrido: parte do saldo que a Deriv informou em cada depósito/saque e soma as operações seguintes
  fluxo as (
    select conta_id, em, 0 as ord, id, saldo_depois as ancora, null::numeric as r, tipo from movs
    union all select conta_id, em, 1, contract_id, null, resultado, null from reais
  ),
  grupos as (select f.*, count(ancora) over (partition by conta_id order by em, ord, id) as g from fluxo f),
  corrido as (
    select g.*, max(ancora) over (partition by conta_id, g) + coalesce(sum(r) over (partition by conta_id, g order by em, ord, id), 0) as saldo
      from grupos g where g > 0
  ),
  -- zerou: o saldo caiu abaixo de US$ 1 operando e ficou assim até o próximo depósito (ou até agora)
  trecho as (
    select conta_id, g, (array_agg(saldo order by em desc, ord desc, id desc))[1] as final, max(saldo) as maior, max(em) as ultimo_em,
           max(em) filter (where saldo >= 1) as ultimo_acima
      from corrido group by 1, 2
  ),
  zerou as (
    select t.conta_id, (select min(x.em) from corrido x where x.conta_id = t.conta_id and x.g = t.g and x.ord = 1 and x.saldo < 1 and x.em >= t.ultimo_acima) as em,
           round(t.final, 2) as sobrou, false as fora
      from trecho t where t.final < 1 and t.maior >= 1
       and exists (select 1 from corrido x where x.conta_id = t.conta_id and x.g = t.g and x.ord = 1)
    union all
    -- o saldo sumiu sem operação nossa que explique: foi operado por fora. A data certa não existe, só o intervalo.
    select t.conta_id, t.ultimo_em, round(n.antes, 2), true
      from trecho t join lateral (
        select coalesce((select m.saldo_depois - m.valor from movs m where m.conta_id = t.conta_id and m.em > t.ultimo_em order by m.em, m.id limit 1),
                        (select d.saldo from public.contas_deriv d where d.user_id = p_user and d.conta_id = t.conta_id and d.tipo = 'real' limit 1)) as antes,
               coalesce((select m.tipo from movs m where m.conta_id = t.conta_id and m.em > t.ultimo_em order by m.em, m.id limit 1), 'deposit') as seguinte
      ) n on true
     where t.final >= 1 and n.antes < 1 and n.antes > -1 and n.seguinte = 'deposit'
  ),
  dias_saldo as (
    select conta_id, (em at time zone tz)::date as dia, (array_agg(saldo order by em desc, ord desc, id desc))[1] as saldo from corrido group by 1, 2
  ),
  tit as (
    select x ->> 'id' as id, coalesce(x ->> 'titulo', x ->> 'id') as titulo
      from public.aulas_grade g, jsonb_array_elements(coalesce(g.publicada -> 'modulos', '[]')) m,
           jsonb_array_elements(coalesce(m -> 'assuntos', '[]')) ss, jsonb_array_elements(coalesce(ss -> 'aulas', '[]')) x
     where g.marca = p_marca and x ? 'id'
  ),
  prog as (select p.* from public.aulas_progresso p where p.user_id = p_user and p.marca = p_marca),
  lives as (
    select t.iniciada_em as em, (select max((e ->> 'segundos')::numeric) from jsonb_array_elements(t.presencas) e where e ->> 'id' = p_user::text) as seg
      from public.transmissoes t
     where t.marca = p_marca and t.teste is not true and jsonb_typeof(t.presencas) = 'array'
       and t.presencas @> jsonb_build_array(jsonb_build_object('id', p_user::text))
  ),
  acd as (select * from public.acessos_diarios where user_id = p_user and marca = p_marca),
  blocos as (
    select y.demo, y.ilha, min(y.criada_em) as em, max(y.fim) as ate, count(*) as sessoes, sum(y.operacoes) as operacoes, sum(coalesce(y.resultado, 0)) as resultado,
           string_agg(distinct coalesce(nullif(trim(y.robo_nome), ''), y.robo_id), ', ') as nome,
           count(*) filter (where y.final = 'stop') as stops, count(*) filter (where y.final = 'meta') as metas,
           (array_agg(y.final order by y.criada_em desc))[1] as final
      from (select x.*, sum(x.novo) over (partition by x.demo order by x.criada_em, x.id) as ilha
              from (select s.*, case when s.criada_em <= lag(s.fim) over (partition by s.demo order by s.criada_em, s.id) + interval '5 minutes' then 0 else 1 end as novo from ses s) x) y
     group by 1, 2
  ),
  manuais as (
    select demo, (em at time zone tz)::date as dia, min(em) as em, count(*) as operacoes, count(*) filter (where resultado > 0) as ganhas, sum(resultado) as resultado
      from ops where fonte = 'manual' group by 1, 2
  ),
  linha as (
    select 'cadastro'::text as tipo, 'outros'::text as grupo, c.criado_em as em, '{}'::jsonb as d
    union all select 'conta', 'dinheiro', min(k.conectada_em), jsonb_build_object('real', bool_or(k.tipo = 'real')) from public.contas_deriv k where k.user_id = p_user and k.marca = p_marca having count(*) > 0
    union all select m.papel, 'dinheiro', m.em, jsonb_build_object('valor', m.valor, 'volta', m.volta_em) from movs m where m.papel <> 'voltou'
    union all select 'zerou', 'dinheiro', z.em, jsonb_build_object('sobrou', z.sobrou, 'fora', z.fora) from zerou z
    union all select 'primeira_op', 'operacao', min(em), jsonb_build_object('fonte', (array_agg(fonte order by em))[1]) from reais having count(*) > 0
    union all select 'ia', 'operacao', b.em, jsonb_build_object('demo', b.demo, 'ate', b.ate, 'sessoes', b.sessoes, 'operacoes', b.operacoes, 'resultado', round(b.resultado, 2), 'nome', b.nome, 'stops', b.stops, 'metas', b.metas, 'final', b.final) from blocos b
    union all select 'manual', 'operacao', b.em, jsonb_build_object('demo', b.demo, 'operacoes', b.operacoes, 'ganhas', b.ganhas, 'resultado', round(b.resultado, 2)) from manuais b
    union all select 'aulas', 'estudo', min(p.primeira_vez), jsonb_build_object('quantas', count(*), 'titulo', (array_agg(coalesce(t.titulo, initcap(replace(p.aula_id, '-', ' '))) order by p.primeira_vez))[1])
      from prog p left join tit t on t.id = p.aula_id where p.primeira_vez is not null group by (p.primeira_vez at time zone tz)::date
    union all select 'live', 'estudo', l.em, jsonb_build_object('segundos', l.seg) from lives l
    union all select 'suporte', 'outros', s.criada_em, '{}'::jsonb from public.suporte_conversas s where s.user_id = p_user and s.marca = p_marca
    union all select 'compra', 'dinheiro', k.recebido_em, jsonb_build_object('produto', coalesce(pr.nome, k.produto), 'valor', k.valor)
      from public.compras_cakto k left join public.produtos pr on pr.id = k.produto where k.user_id = p_user and k.marca = p_marca and k.acao = 'liberou'
  )
  select jsonb_build_object(
    'cliente', jsonb_build_object('nome', c.nome, 'foto', c.foto_url, 'categoria', c.categoria, 'parceiro', c.parceiro,
        'parceiroNome', (select p.nome from public.parceiros p where p.marca = p_marca and p.codigo = c.parceiro limit 1),
        'telefone', c.telefone, 'criadoEm', c.criado_em, 'vistoEm', c.visto_em, 'acessos', coalesce(c.total_acessos, 0), 'segundos', coalesce(c.tempo_total_segundos, 0)),
    'conta', (select jsonb_build_object('conectadaEm', min(k.conectada_em) filter (where k.tipo = 'real'), 'saldo', sum(k.saldo) filter (where k.tipo = 'real'),
        'saldoDemo', sum(k.saldo) filter (where k.tipo <> 'real'), 'lidoEm', max(k.vista_em) filter (where k.tipo = 'real'), 'reais', count(*) filter (where k.tipo = 'real'))
        from public.contas_deriv k where k.user_id = p_user and k.marca = p_marca),
    'depositos', coalesce((select jsonb_agg(jsonb_build_object('k', d.k, 'em', d.em, 'valor', d.valor, 'saldoAntes', d.saldo_depois - d.valor,
        'operacoes', o.n, 'resultado', round(o.r, 2), 'markup', round(o.mk, 2), 'volume', round(o.vol, 2), 'primeiraOp', o.pri,
        'stopEm', (select max(s.fim) from ses s where not s.demo and s.final = 'stop' and s.fim <= d.em and s.fim >= d.em - interval '24 hours' and s.fim > coalesce(d.ant_em, '-infinity')),
        'zerouEm', (select max(z.em) from zerou z where not z.fora and z.em <= d.em and z.em > coalesce(d.ant_em, '-infinity')),
        'acabouEm', (select min(z.em) from zerou z where not z.fora and z.em >= d.em and z.em < coalesce(d.prox_em, 'infinity'))) order by d.k)
        from dep d, lateral (select count(*) as n, coalesce(sum(x.resultado), 0) as r, coalesce(sum(x.markup), 0) as mk, coalesce(sum(x.entrada), 0) as vol, min(x.em) as pri
                               from reais x where x.em >= d.em and x.em < coalesce(d.prox_em, 'infinity')) o), '[]'),
    'saques', coalesce((select jsonb_agg(jsonb_build_object('em', em, 'valor', valor) order by em) from movs where papel = 'saque'), '[]'),
    'idasVoltas', coalesce((select jsonb_agg(jsonb_build_object('em', em, 'valor', valor, 'volta', volta_em) order by em desc) from movs where papel = 'foi'), '[]'),
    'zerou', coalesce((select jsonb_agg(jsonb_build_object('em', em, 'sobrou', sobrou, 'fora', fora) order by em) from zerou), '[]'),
    'saldoPorDia', coalesce((select jsonb_agg(jsonb_build_object('conta', conta_id, 'dia', dia, 'saldo', round(saldo, 2)) order by dia) from dias_saldo), '[]'),
    'real', (select jsonb_build_object('operacoes', count(*), 'ganhas', count(*) filter (where resultado > 0), 'volume', round(coalesce(sum(entrada), 0), 2), 'resultado', round(coalesce(sum(resultado), 0), 2),
        'markup', round(coalesce(sum(markup), 0), 2), 'primeira', min(em), 'ultima', max(em),
        'maiorGanho', max(resultado), 'maiorPerda', min(resultado), 'entradaMedia', round(avg(entrada), 2),
        'ia', round(coalesce(sum(resultado) filter (where fonte = 'ia'), 0), 2), 'manual', round(coalesce(sum(resultado) filter (where fonte = 'manual'), 0), 2),
        'opsIa', count(*) filter (where fonte = 'ia'), 'opsManual', count(*) filter (where fonte = 'manual')) from reais),
    'demo', (select jsonb_build_object('operacoes', count(*), 'resultado', round(coalesce(sum(resultado), 0), 2), 'sessoes', (select count(*) from ses where demo)) from ops where demo),
    'porNome', coalesce((select jsonb_agg(x order by x.operacoes desc) from (select nome, max(robo_id) as robo, fonte, count(*) as operacoes, count(*) filter (where resultado > 0) as ganhas, round(sum(resultado), 2) as resultado, round(sum(markup), 2) as markup from reais group by nome, fonte) x), '[]'),
    'porAtivo', coalesce((select jsonb_agg(x order by x.operacoes desc) from (select ativo, count(*) as operacoes, count(*) filter (where resultado > 0) as ganhas, round(sum(resultado), 2) as resultado from reais group by ativo order by 2 desc limit 12) x), '[]'),
    'porDia', coalesce((select jsonb_agg(x order by x.dia) from (select (em at time zone tz)::date as dia, count(*) as operacoes, round(sum(resultado), 2) as resultado, round(sum(markup), 2) as markup from reais group by 1) x), '[]'),
    'porHora', coalesce((select jsonb_agg(x order by x.hora) from (select extract(hour from em at time zone tz)::int as hora, count(*) as operacoes, round(sum(resultado), 2) as resultado from reais group by 1) x), '[]'),
    'finais', coalesce((select jsonb_agg(x) from (select final, count(*) as vezes, round(avg(resultado), 2) as media, round(sum(resultado), 2) as total,
        count(*) filter (where prox >= fim and prox < fim + interval '3 minutes') as religou from ses where not demo group by final) x), '[]'),
    'limites', (select jsonb_build_object('metaMin', percentile_disc(0.1) within group (order by take_profit) filter (where take_profit > 0), 'metaMax', percentile_disc(0.9) within group (order by take_profit) filter (where take_profit > 0),
        'metaComum', mode() within group (order by take_profit) filter (where take_profit > 0),
        'stopMin', percentile_disc(0.1) within group (order by stop_loss) filter (where stop_loss > 0), 'stopMax', percentile_disc(0.9) within group (order by stop_loss) filter (where stop_loss > 0)) from ses where not demo),
    'rodando', exists (select 1 from public.sessoes_robos s where s.user_id = p_user and s.marca = p_marca and not s.demo and s.situacao = 'rodando' and s.atualizada_em > now() - interval '10 minutes'),
    'aulas', jsonb_build_object('total', (select count(*) from tit), 'concluidas', (select count(*) from prog p join tit t on t.id = p.aula_id where p.concluida),
        'segundos', coalesce((select sum(segundos) from prog), 0), 'primeira', (select min(primeira_vez) from prog), 'ultima', (select max(ultima_vez) from prog),
        'faltam', coalesce((select jsonb_agg(t.titulo) from tit t where not exists (select 1 from prog p where p.aula_id = t.id and p.concluida)), '[]')),
    'lives', (select jsonb_build_object('quantas', count(*), 'segundos', coalesce(sum(seg), 0), 'ultima', max(em)) from lives),
    'uso', jsonb_build_object('dias', (select count(*) from acd), 'primeiro', (select min(dia) from acd),
        'aparelhos', coalesce((select jsonb_agg(x.d order by x.n desc) from (select dispositivo as d, sum(acessos) as n from acd where dispositivo is not null group by 1) x), '[]'),
        'telas', coalesce((select jsonb_agg(x order by x.segundos desc) from (select pagina, sum(segundos) as segundos from public.eventos_cliente where user_id = p_user and marca = p_marca and alvo = '' group by 1 having sum(segundos) >= 60 order by 2 desc limit 8) x), '[]')),
    'contato', jsonb_build_object('suporte', (select count(*) from public.suporte_conversas where user_id = p_user and marca = p_marca), 'suporteUltima', (select max(criada_em) from public.suporte_conversas where user_id = p_user and marca = p_marca),
        'suporteAberto', (select count(*) from public.suporte_conversas where user_id = p_user and marca = p_marca and status not in ('resolvida', 'fechada', 'arquivada')),
        'whatsapp', (select min(criado_em) from public.wpp_atendimento where user_id = p_user and marca = p_marca),
        'assessor', (select confirmado_em from public.assessor_whatsapp_vinculos where user_id = p_user and marca = p_marca limit 1),
        'notificacoes', (select count(*) from public.push_assinaturas where user_id = p_user and marca = p_marca)),
    'compras', coalesce((select jsonb_agg(jsonb_build_object('produto', coalesce(pr.nome, k.produto), 'valor', k.valor, 'em', k.recebido_em) order by k.recebido_em)
        from public.compras_cakto k left join public.produtos pr on pr.id = k.produto where k.user_id = p_user and k.marca = p_marca and k.acao = 'liberou'), '[]'),
    'linha', coalesce((select jsonb_agg(jsonb_build_object('tipo', l.tipo, 'grupo', l.grupo, 'em', l.em, 'd', l.d) order by l.em desc) from (select * from linha where em is not null order by em desc limit 800) l), '[]')
  ) into r;
  return r;
end $$;

create or replace function public.teeds_ficha_nova_medias_dados(p_marca text, p_esc text default null)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  with cl as (
    select c.user_id from public.clientes c
     where c.marca = p_marca and (p_esc is null or coalesce(c.parceiro, '') = p_esc)
       and not exists (select 1 from public.administradores a where a.user_id = c.user_id)
  ),
  dep as (
    select m.user_id, m.valor, row_number() over (partition by m.user_id order by m.em, m.id) as k
      from public.teeds_ficha_nova_movs(p_marca) m join cl using (user_id) where m.papel = 'deposito'
  ),
  por as (select user_id, count(*) as n, sum(valor) as total from dep group by 1),
  mk as (
    select user_id, sum(markup) as v from (
      select o.user_id, o.markup from public.operacoes_robos o join cl using (user_id) where o.marca = p_marca and not o.demo
      union all
      select m.user_id, m.markup from public.operacoes_manuais m join cl using (user_id) where m.marca = p_marca and not m.demo and m.situacao is distinct from 'aberta'
         and not exists (select 1 from public.operacoes_robos x where x.user_id = m.user_id and x.contract_id = m.contract_id)
    ) z group by 1
  )
  select jsonb_build_object('depositantes', (select count(*) from por), 'redepositaram', (select count(*) from por where n > 1),
    'redepositoMedio', (select round(avg(valor), 2) from dep where k > 1), 'primeiroMedio', (select round(avg(valor), 2) from dep where k = 1),
    'depositouTipico', (select round((percentile_cont(0.5) within group (order by total))::numeric, 2) from por),
    'markupTipico', (select round((percentile_cont(0.5) within group (order by v))::numeric, 2) from mk))
$$;

create or replace function public.teeds_ficha_nova(p_marca text, p_user uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public.teeds_sou_equipe_da(p_marca) or not public.teeds_ve_cliente(p_marca, p_user) then return null; end if;
  return public.teeds_ficha_nova_dados(p_marca, p_user, public.teeds_escopo_de(p_marca));
end $$;

create or replace function public.teeds_ficha_nova_medias(p_marca text)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public.teeds_sou_equipe_da(p_marca) then return null; end if;
  -- quem não é admin da marca e não tem parceiro definido não recebe número nenhum
  if public.teeds_escopo_de(p_marca) is null and not public.teeds_sou_admin_da(p_marca) then return null; end if;
  return public.teeds_ficha_nova_medias_dados(p_marca, public.teeds_escopo_de(p_marca));
end $$;

revoke all on function public.teeds_ficha_nova_movs(text, uuid) from public, anon, authenticated;
revoke all on function public.teeds_ficha_nova_dados(text, uuid, text) from public, anon, authenticated;
revoke all on function public.teeds_ficha_nova_medias_dados(text, text) from public, anon, authenticated;
revoke all on function public.teeds_ficha_nova(text, uuid) from public, anon;
revoke all on function public.teeds_ficha_nova_medias(text) from public, anon;
grant execute on function public.teeds_ficha_nova(text, uuid) to authenticated;
grant execute on function public.teeds_ficha_nova_medias(text) to authenticated;
