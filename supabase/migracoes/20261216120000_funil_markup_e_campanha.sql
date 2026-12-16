-- O markup gerado pelo funil e o filtro por campanha (16/12/2026, Tiago: "mais um cardzinho depois do de
-- depósito, com o valor de markup gerado por esse funil... a somatória do markup gerado pelos clientes que
-- se cadastraram através das campanhas... quero poder filtrar por campanha também, tudo certinho").
--
-- Turma: os leads do WhatsApp que ENTRARAM no período (a mesma régua de teeds_funil_whatsapp/depositos:
-- coalesce(etapa1_em, primeira_msg_em)). Markup: a mesma contagem da Visão geral e da ficha do cliente
-- (teeds_markup_do_cliente): cada contrato real uma vez, I.A. + manual com pagamento, coluna markup;
-- aqui só o que o cliente gerou DEPOIS de chegar pelo WhatsApp (quem já era cliente não traz o histórico).
-- Equipe (administradores) fica de fora, como no markup interno.
-- Campanha do lead: a marcação congelada (wpp_marcacoes.campanha_id) ou, sem ela, a do anúncio
-- (meta_ponte_entidade, tipo anuncio, dados.campanhaId).

-- A campanha de um anúncio (interna)
create or replace function public.teeds_campanha_do_anuncio(p_marca text, p_anuncio text)
returns text language sql stable security definer set search_path to 'public' as $$
  select a.dados->>'campanhaId' from public.meta_ponte_entidade a
   where a.marca = p_marca and a.tipo = 'anuncio' and a.id = p_anuncio limit 1
$$;
revoke all on function public.teeds_campanha_do_anuncio(text, text) from public, anon, authenticated;

-- Os leads do WhatsApp que entraram no período, com campanha, depósito que vale e o markup gerado depois de chegar (interna)
create or replace function public.teeds_funil_leads_markup(p_marca text, p_parceiro text, p_de date, p_ate date)
returns table (telefone text, user_id uuid, entrou_em timestamptz, campanha_id text, campanha text, conjunto text, anuncio text,
               ativado_em timestamptz, deposito_usd numeric, markup_usd numeric, operacoes bigint, ultima_operacao timestamptz)
language sql stable security definer set search_path to 'public' as $$
  with l as (
    select w.telefone, m.user_id, coalesce(w.etapa1_em, w.primeira_msg_em) entrou_em,
           coalesce(m.campanha_id, public.teeds_campanha_do_anuncio(p_marca, w.anuncio)) campanha_id,
           m.campanha_nome, m.conjunto_nome, coalesce(m.anuncio_nome, w.anuncio) anuncio, m.ativado_em,
           case when m.deposito_conta then m.deposito_usd end deposito_usd
      from public.wpp_funil w
      left join public.wpp_marcacoes m on m.telefone = w.telefone
     where w.marca = p_marca and (p_parceiro is null or w.parceiro = p_parceiro)
       and coalesce(w.etapa1_em, w.primeira_msg_em) >= (p_de::timestamp at time zone 'America/Sao_Paulo')
       and coalesce(w.etapa1_em, w.primeira_msg_em) < ((p_ate + 1)::timestamp at time zone 'America/Sao_Paulo')
       and not coalesce(m.teste, false)
       and not exists (select 1 from public.wpp_atendimento t where t.telefone = w.telefone and t.teste_sem_conta)
  )
  select l.telefone, l.user_id, l.entrou_em, l.campanha_id,
         coalesce(l.campanha_nome, (select c.dados->>'nome' from public.meta_ponte_entidade c where c.marca = p_marca and c.tipo = 'campanha' and c.id = l.campanha_id limit 1)),
         l.conjunto_nome, l.anuncio, l.ativado_em, l.deposito_usd,
         coalesce(k.mk, 0), coalesce(k.ops, 0), k.ultima
    from l
    left join lateral (
      select round(sum(o.mk), 2) mk, count(*) ops, max(o.quando) ultima from (
        select distinct on (x.contract_id) x.* from (
          select 'ia'::text origem, r.contract_id, r.executada_em quando, coalesce(r.markup, 0) mk
            from public.operacoes_robos r
           where r.user_id = l.user_id and r.marca = p_marca and not r.demo and r.executada_em >= l.entrou_em
          union all
          select 'manual', o.contract_id, o.comprada_em, coalesce(o.markup, 0)
            from public.operacoes_manuais o
           where o.user_id = l.user_id and o.marca = p_marca and not o.demo and coalesce(o.pagamento, 0) > 0 and o.comprada_em >= l.entrou_em
        ) x order by x.contract_id, x.origem
      ) o
    ) k on l.user_id is not null and not exists (select 1 from public.administradores ad where ad.user_id = l.user_id)
$$;
revoke all on function public.teeds_funil_leads_markup(text, text, date, date) from public, anon, authenticated;

-- O cartão Markup e o resultado por campanha. p_campanha: null = todas; '-' = sem campanha.
create or replace function public.teeds_funil_markup(p_marca text, p_parceiro text, p_de date, p_ate date, p_campanha text default null)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v jsonb;
begin
  if not public.teeds_admin_pleno_da(p_marca) then raise exception 'Só o administrador geral vê o markup do funil'; end if;
  p_parceiro := coalesce(public.teeds_parceiro_forcado(p_marca), p_parceiro);
  with l as (
    select * from public.teeds_funil_leads_markup(p_marca, p_parceiro, p_de, p_ate) x
     where p_campanha is null or (p_campanha = '-' and x.campanha_id is null) or x.campanha_id = p_campanha
  )
  select jsonb_build_object(
    'wpp_markup_usd', (select coalesce(round(sum(markup_usd), 2), 0) from l),
    'wpp_markup_clientes', (select count(*) from l where markup_usd > 0),
    'wpp_markup_operacoes', (select coalesce(sum(operacoes), 0) from l),
    'por_campanha', coalesce((
      select jsonb_agg(jsonb_build_object('campanha_id', g.campanha_id, 'campanha', g.campanha, 'leads', g.leads, 'contas', g.contas,
                                          'ativados', g.ativados, 'depositos_usd', g.depositos_usd, 'markup_usd', g.markup_usd,
                                          'clientes', g.clientes, 'operacoes', g.operacoes)
                       order by g.markup_usd desc, g.leads desc)
        from (select campanha_id, max(campanha) campanha, count(*) leads, count(user_id) contas, count(ativado_em) ativados,
                     coalesce(round(sum(deposito_usd), 2), 0) depositos_usd, coalesce(round(sum(markup_usd), 2), 0) markup_usd,
                     count(*) filter (where markup_usd > 0) clientes, coalesce(sum(operacoes), 0) operacoes
                from l group by campanha_id) g), '[]'::jsonb)
  ) into v;
  return v;
end $$;
revoke all on function public.teeds_funil_markup(text, text, date, date, text) from public, anon;
grant execute on function public.teeds_funil_markup(text, text, date, date, text) to authenticated;

-- Os clientes por trás do markup (até 500, quem gerou mais primeiro).
create or replace function public.teeds_funil_markup_clientes(p_marca text, p_parceiro text, p_de date, p_ate date, p_campanha text default null)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v jsonb;
begin
  if not public.teeds_admin_pleno_da(p_marca) then raise exception 'Só o administrador geral vê o markup do funil'; end if;
  p_parceiro := coalesce(public.teeds_parceiro_forcado(p_marca), p_parceiro);
  select coalesce(jsonb_agg(jsonb_build_object(
           'nome', coalesce(c.nome, n.nome), 'email', c.email, 'telefone', l.telefone, 'campanha', l.campanha, 'conjunto', l.conjunto,
           'anuncio', l.anuncio, 'entrou_em', l.entrou_em, 'ativado_em', l.ativado_em, 'deposito_usd', l.deposito_usd,
           'markup_usd', l.markup_usd, 'operacoes', l.operacoes, 'ultima_operacao', l.ultima_operacao)
         order by l.markup_usd desc, l.ativado_em desc nulls last), '[]'::jsonb)
    into v
    from (select * from public.teeds_funil_leads_markup(p_marca, p_parceiro, p_de, p_ate) x
           where x.user_id is not null
             and (p_campanha is null or (p_campanha = '-' and x.campanha_id is null) or x.campanha_id = p_campanha)
           order by x.markup_usd desc limit 500) l
    left join public.clientes c on c.user_id = l.user_id and c.marca = p_marca
    left join public.wpp_nomes n on n.telefone = l.telefone;
  return v;
end $$;
revoke all on function public.teeds_funil_markup_clientes(text, text, date, date, text) from public, anon;
grant execute on function public.teeds_funil_markup_clientes(text, text, date, date, text) to authenticated;

-- Os números do funil de quiz + WhatsApp só de uma campanha (o filtro "Campanha" do topo do Funil).
-- Quiz: os visitantes cuja entrada na /<parceiro>/trafego veio de um anúncio da campanha (utm_content = id do anúncio).
-- WhatsApp e depósitos: os leads marcados com a campanha (ou o anúncio dela). Mesmas regras das funções de todas.
create or replace function public.teeds_funil_campanha(p_marca text, p_parceiro text, p_de date, p_ate date, p_campanha text)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v jsonb; q jsonb; de timestamptz; ate timestamptz;
begin
  if not public.teeds_admin_pleno_da(p_marca) then raise exception 'Só o administrador geral vê os números do funil'; end if;
  p_parceiro := coalesce(public.teeds_parceiro_forcado(p_marca), p_parceiro);
  de := p_de::timestamp at time zone 'America/Sao_Paulo';
  ate := (p_ate + 1)::timestamp at time zone 'America/Sao_Paulo';
  with e as (
    select r.visitante, r.evento, r.detalhe, r.conteudo
      from public.rastreio_eventos r
     where r.marca = p_marca and r.parceiro = p_parceiro
       and r.pagina like '/' || p_parceiro || '/trafego%'
       and r.evento in ('entrada', 'quiz-comecou', 'quiz-aprovado', 'quiz-video-progresso', 'quiz-video-botao', 'quiz-concluiu')
       and r.criado_em >= de and r.criado_em < ate
  ), gente as (
    select distinct e.visitante from e
      join public.meta_ponte_entidade a on a.marca = p_marca and a.tipo = 'anuncio' and a.id = e.conteudo and a.dados->>'campanhaId' = p_campanha
     where e.evento = 'entrada' and not public.rastreio_robo(p_marca, e.visitante)
  ), x as (select e.* from e join gente g on g.visitante = e.visitante)
  select jsonb_build_object(
    'quiz_chegaram',   count(distinct visitante) filter (where evento = 'entrada'),
    'quiz_comecaram',  count(distinct visitante) filter (where evento = 'quiz-comecou'),
    'quiz_aprovados',  count(distinct visitante) filter (where evento = 'quiz-aprovado'),
    'vsl_assistiram',  count(distinct visitante) filter (where evento = 'quiz-video-progresso' and detalhe->>'etapa' = '15'),
    'vsl_metade',      count(distinct visitante) filter (where evento = 'quiz-video-progresso' and detalhe->>'etapa' = '15'
                                                          and coalesce(nullif(detalhe->>'pct', '')::numeric, 0) >= 50),
    'vsl_botao',       count(distinct visitante) filter (where evento = 'quiz-video-botao' and detalhe->>'etapa' = '15'),
    'quiz_concluiram', count(distinct visitante) filter (where evento = 'quiz-concluiu'))
    into q from x;
  with f as (
    select f.*, a.print_em, a.print_aprovado_em, a.credenciais_em, a.etapa3_em, a.email_informado,
           m.ativado_em, case when m.deposito_conta then m.deposito_usd end vale_usd
      from public.wpp_funil f
      left join public.wpp_atendimento a on a.telefone = f.telefone
      left join public.wpp_marcacoes m on m.telefone = f.telefone
     where f.marca = p_marca and f.parceiro = p_parceiro
       and coalesce(f.etapa1_em, f.primeira_msg_em) >= de and coalesce(f.etapa1_em, f.primeira_msg_em) < ate
       and not coalesce(a.teste_sem_conta, false) and not coalesce(m.teste, false)
       and coalesce(m.campanha_id, public.teeds_campanha_do_anuncio(p_marca, f.anuncio)) = p_campanha
  )
  select q || jsonb_build_object(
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
    'wpp_depositos_usd',  (select coalesce(round(sum(vale_usd), 2), 0) from f),
    'wpp_depositantes',   (select count(vale_usd) from f),
    'wpp_ativados',       (select count(ativado_em) from f)
  ) into v;
  return v;
end $$;
revoke all on function public.teeds_funil_campanha(text, text, date, date, text) from public, anon;
grant execute on function public.teeds_funil_campanha(text, text, date, date, text) to authenticated;
