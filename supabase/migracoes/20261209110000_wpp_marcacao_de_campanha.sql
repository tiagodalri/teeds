-- Atendimento no WhatsApp (GlobalFly): a marcação de cada lead
--
-- Pedido do Tiago (09/12/2026): saber quanto entrou em depósito (em dólar) no funil do WhatsApp e
-- marcar cada cadastro criado pelo fluxo com a campanha de onde ele veio e a data de ativação, para
-- depois cruzar com markup, depósitos e o que mais vier, campanha por campanha.
--
-- De onde vem cada dado (nada aqui é digitado à mão):
--   campanha, conjunto e anúncio  wpp_funil.anuncio (o anúncio que trouxe a 1ª mensagem) + os nomes
--                                 que a ponte da Meta guarda em meta_ponte_entidade
--   depósito                      o valor que a I.A. leu no print/comprovante APROVADO
--                                 (wpp_atendimento.print_veredito), convertido para dólar pela
--                                 cotação do dia (fin_cotacoes) quando veio em reais
--   ativação                      quando o login foi enviado (ou as boas-vindas, para quem já tinha conta)
--
-- A marcação é CONGELADA: campanha e depósito ficam com o primeiro valor que chegou. O print pode ser
-- reenviado e o anúncio pode sumir da Meta; a marca do lead não muda.
--
-- O depósito é o que APARECE no print (saldo da conta real ou comprovante do Pix). Não é confirmado
-- pela Deriv: é o número declarado na ativação.

create table if not exists public.wpp_marcacoes (
  telefone          text primary key,
  marca             text not null default 'globalfly',
  parceiro          text,
  user_ns           text,
  user_id           uuid,
  canal             text not null default 'whatsapp',
  campanha_id       text,
  campanha_nome     text,
  conjunto_id       text,
  conjunto_nome     text,
  anuncio_id        text,
  anuncio_nome      text,
  variante          integer,
  primeira_msg_em   timestamptz,
  deposito_em       timestamptz,
  deposito_tipo     text,
  deposito_valor    numeric,
  deposito_moeda    text,
  deposito_cotacao  numeric,
  deposito_usd      numeric,
  conta_nova        boolean,
  ativado_em        timestamptz,
  teste             boolean not null default false,
  criado_em         timestamptz not null default now(),
  atualizado_em     timestamptz not null default now()
);
create index if not exists wpp_marcacoes_user_id on public.wpp_marcacoes (user_id);
create index if not exists wpp_marcacoes_campanha on public.wpp_marcacoes (marca, parceiro, campanha_id);

alter table public.wpp_marcacoes enable row level security;
revoke all on public.wpp_marcacoes from anon, authenticated;

comment on table public.wpp_marcacoes is 'Marcação de cada lead do atendimento no WhatsApp: campanha/conjunto/anúncio de origem, depósito declarado no print (em dólar) e data de ativação. Congelada no primeiro valor.';

-- Monta (ou completa) a marcação de um lead. Nunca troca o que já estava marcado.
create or replace function public.wpp_marcar_lead(p_telefone text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  a public.wpp_atendimento%rowtype;
  f public.wpp_funil%rowtype;
  an jsonb;
  v_conjunto text; v_campanha text; v_conjunto_nome text; v_campanha_nome text;
  v_valor numeric; v_moeda text; v_tipo text; v_cot numeric; v_usd numeric; v_dep_em timestamptz;
begin
  select * into a from public.wpp_atendimento where telefone = p_telefone;
  if not found then return; end if;

  select * into f from public.wpp_funil
   where telefone = p_telefone or (a.user_ns is not null and user_ns = a.user_ns)
   order by (telefone = p_telefone) desc limit 1;

  if f.anuncio is not null then
    select e.dados into an from public.meta_ponte_entidade e
     where e.tipo = 'anuncio' and e.id = f.anuncio order by (e.marca = a.marca) desc limit 1;
    v_conjunto := an->>'conjuntoId';
    v_campanha := an->>'campanhaId';
    if v_conjunto is not null then
      select e.dados->>'nome' into v_conjunto_nome from public.meta_ponte_entidade e where e.tipo = 'conjunto' and e.id = v_conjunto limit 1;
    end if;
    if v_campanha is not null then
      select e.dados->>'nome' into v_campanha_nome from public.meta_ponte_entidade e where e.tipo = 'campanha' and e.id = v_campanha limit 1;
    end if;
  end if;

  -- o depósito só conta com o print aprovado e um valor que a I.A. conseguiu ler
  if a.print_aprovado_em is not null and (a.print_veredito->>'valor') ~ '^[0-9]+(\.[0-9]+)?$'
     and (a.print_veredito->>'valor')::numeric > 0 then
    v_valor := (a.print_veredito->>'valor')::numeric;
    v_moeda := upper(coalesce(nullif(trim(a.print_veredito->>'moeda'), ''), 'USD'));
    v_tipo := a.print_veredito->>'tipo';
    v_dep_em := a.print_aprovado_em;
    if v_moeda = 'USD' then
      v_usd := v_valor;
    elsif v_moeda in ('BRL', 'R$') then
      v_moeda := 'BRL';
      select c.usd_brl into v_cot from public.fin_cotacoes c
       where c.dia <= (v_dep_em at time zone 'America/Sao_Paulo')::date order by c.dia desc limit 1;
      if v_cot is null then select c.usd_brl into v_cot from public.fin_cotacoes c order by c.dia desc limit 1; end if;
      if v_cot > 0 then v_usd := round(v_valor / v_cot, 2); end if;
    end if;
  end if;

  insert into public.wpp_marcacoes as m (
    telefone, marca, parceiro, user_ns, user_id,
    campanha_id, campanha_nome, conjunto_id, conjunto_nome, anuncio_id, anuncio_nome, variante, primeira_msg_em,
    deposito_em, deposito_tipo, deposito_valor, deposito_moeda, deposito_cotacao, deposito_usd,
    conta_nova, ativado_em, teste
  ) values (
    a.telefone, coalesce(a.marca, f.marca, 'globalfly'), coalesce(f.parceiro, a.parceiro), coalesce(a.user_ns, f.user_ns), a.user_id,
    v_campanha, v_campanha_nome, v_conjunto, v_conjunto_nome, f.anuncio, an->>'nome', f.variante, f.primeira_msg_em,
    v_dep_em, v_tipo, v_valor, v_moeda, v_cot, v_usd,
    case when a.credenciais_em is not null then true when a.etapa3_em is not null then false end,
    coalesce(a.credenciais_em, a.etapa3_em), coalesce(a.teste_sem_conta, false)
  )
  on conflict (telefone) do update set
    parceiro        = coalesce(m.parceiro, excluded.parceiro),
    user_ns         = coalesce(excluded.user_ns, m.user_ns),
    user_id         = coalesce(excluded.user_id, m.user_id),
    campanha_id     = coalesce(m.campanha_id, excluded.campanha_id),
    campanha_nome   = coalesce(m.campanha_nome, excluded.campanha_nome),
    conjunto_id     = coalesce(m.conjunto_id, excluded.conjunto_id),
    conjunto_nome   = coalesce(m.conjunto_nome, excluded.conjunto_nome),
    anuncio_id      = coalesce(m.anuncio_id, excluded.anuncio_id),
    anuncio_nome    = coalesce(m.anuncio_nome, excluded.anuncio_nome),
    variante        = coalesce(m.variante, excluded.variante),
    primeira_msg_em = coalesce(m.primeira_msg_em, excluded.primeira_msg_em),
    deposito_em      = case when m.deposito_em is null then excluded.deposito_em      else m.deposito_em      end,
    deposito_tipo    = case when m.deposito_em is null then excluded.deposito_tipo    else m.deposito_tipo    end,
    deposito_valor   = case when m.deposito_em is null then excluded.deposito_valor   else m.deposito_valor   end,
    deposito_moeda   = case when m.deposito_em is null then excluded.deposito_moeda   else m.deposito_moeda   end,
    deposito_cotacao = case when m.deposito_em is null then excluded.deposito_cotacao else m.deposito_cotacao end,
    deposito_usd     = case when m.deposito_em is null then excluded.deposito_usd     else m.deposito_usd     end,
    conta_nova      = coalesce(m.conta_nova, excluded.conta_nova),
    ativado_em      = coalesce(m.ativado_em, excluded.ativado_em),
    teste           = excluded.teste,
    atualizado_em   = now();
end $$;
revoke all on function public.wpp_marcar_lead(text) from public, anon, authenticated;

-- O gatilho nunca atrapalha a gravação do atendimento: se a marcação falhar, o atendimento segue.
create or replace function public.wpp_marcar_lead_gatilho()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  begin
    perform public.wpp_marcar_lead(new.telefone);
  exception when others then
    null;
  end;
  return new;
end $$;
revoke all on function public.wpp_marcar_lead_gatilho() from public, anon, authenticated;

drop trigger if exists wpp_marcar_lead on public.wpp_atendimento;
create trigger wpp_marcar_lead
  after insert or update of user_id, user_ns, print_aprovado_em, credenciais_em, etapa3_em, teste_sem_conta
  on public.wpp_atendimento
  for each row execute function public.wpp_marcar_lead_gatilho();

-- Os números para o cabeçalho das etapas do funil (Admin › Funil). Mesmo recorte de período e de
-- parceiro de teeds_funil_whatsapp: quem começou a conversa no período, sem os números de teste.
create or replace function public.teeds_funil_depositos(p_marca text, p_parceiro text, p_de date, p_ate date)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare v jsonb; de timestamptz; ate timestamptz;
begin
  if not public.teeds_admin_pleno_da(p_marca) then raise exception 'Só o administrador geral vê os depósitos do WhatsApp'; end if;
  p_parceiro := coalesce(public.teeds_parceiro_forcado(p_marca), p_parceiro);
  de := p_de::timestamp at time zone 'America/Sao_Paulo';
  ate := (p_ate + 1)::timestamp at time zone 'America/Sao_Paulo';
  with f as (
    select m.*
      from public.wpp_funil w
      join public.wpp_marcacoes m on m.telefone = w.telefone
     where w.marca = p_marca and w.parceiro = p_parceiro
       and coalesce(w.etapa1_em, w.primeira_msg_em) >= de and coalesce(w.etapa1_em, w.primeira_msg_em) < ate
       and not m.teste
  )
  select jsonb_build_object(
    'wpp_depositos_usd', (select coalesce(round(sum(deposito_usd), 2), 0) from f),
    'wpp_depositantes',  (select count(deposito_usd) from f),
    'wpp_ativados',      (select count(ativado_em) from f),
    'por_campanha', coalesce((
      select jsonb_agg(jsonb_build_object('campanha_id', x.campanha_id, 'campanha', x.campanha_nome, 'leads', x.leads,
                                          'depositantes', x.depositantes, 'depositos_usd', x.depositos_usd, 'ativados', x.ativados)
                       order by x.depositos_usd desc nulls last, x.leads desc)
        from (select campanha_id, max(campanha_nome) campanha_nome, count(*) leads, count(deposito_usd) depositantes,
                     coalesce(round(sum(deposito_usd), 2), 0) depositos_usd, count(ativado_em) ativados
                from f group by campanha_id) x), '[]'::jsonb)
  ) into v;
  return v;
end $$;
revoke all on function public.teeds_funil_depositos(text, text, date, date) from public, anon;
grant execute on function public.teeds_funil_depositos(text, text, date, date) to authenticated;

-- A marcação de um cliente, para a ficha dele no admin (só quem administra a marca; o admin do
-- parceiro só vê os leads do próprio parceiro).
create or replace function public.teeds_marcacao_do_cliente(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare m public.wpp_marcacoes%rowtype; forcado text;
begin
  select * into m from public.wpp_marcacoes where user_id = p_user_id order by ativado_em desc nulls last limit 1;
  if not found then return null; end if;
  if not public.funil_sou_da_equipe(m.marca) then return null; end if;
  forcado := public.teeds_parceiro_forcado(m.marca);
  if forcado is not null and forcado is distinct from m.parceiro then return null; end if;
  return jsonb_build_object(
    'canal', m.canal, 'parceiro', m.parceiro,
    'campanha_id', m.campanha_id, 'campanha', m.campanha_nome,
    'conjunto', m.conjunto_nome, 'anuncio_id', m.anuncio_id, 'anuncio', m.anuncio_nome,
    'primeira_msg_em', m.primeira_msg_em, 'ativado_em', m.ativado_em, 'conta_nova', m.conta_nova,
    'deposito_usd', m.deposito_usd, 'deposito_valor', m.deposito_valor, 'deposito_moeda', m.deposito_moeda,
    'deposito_tipo', m.deposito_tipo, 'deposito_em', m.deposito_em);
end $$;
revoke all on function public.teeds_marcacao_do_cliente(uuid) from public, anon;
grant execute on function public.teeds_marcacao_do_cliente(uuid) to authenticated;

-- Resultado por campanha: leads, depósitos declarados, contas ativadas e o markup que esses clientes
-- geraram em conta real desde a ativação. Só para consulta interna (sem acesso pelo navegador).
create or replace view public.wpp_resultado_por_campanha
with (security_invoker = true) as
select m.marca, m.parceiro, m.campanha_id, max(m.campanha_nome) campanha,
       count(*) leads,
       count(m.deposito_usd) depositantes,
       coalesce(round(sum(m.deposito_usd), 2), 0) depositos_usd,
       count(m.ativado_em) ativados,
       min(m.ativado_em) primeira_ativacao,
       max(m.ativado_em) ultima_ativacao,
       coalesce(round(sum(k.markup), 2), 0) markup_usd,
       coalesce(sum(k.operacoes), 0) operacoes_reais
  from public.wpp_marcacoes m
  left join lateral (
    select sum(c.comissao) markup, sum(c.operacoes) operacoes
      from public.comissoes_diarias c
     where c.user_id = m.user_id and coalesce(c.demo, false) = false
       and c.dia >= (coalesce(m.ativado_em, m.primeira_msg_em) at time zone 'America/Sao_Paulo')::date
  ) k on m.user_id is not null
 where not m.teste
 group by m.marca, m.parceiro, m.campanha_id;
revoke all on public.wpp_resultado_por_campanha from anon, authenticated;

-- Marca quem já passou pelo atendimento até aqui.
select public.wpp_marcar_lead(a.telefone) from public.wpp_atendimento a;
