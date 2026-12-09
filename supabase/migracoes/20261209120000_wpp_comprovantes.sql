-- Atendimento no WhatsApp (GlobalFly): os comprovantes guardados e a revisão do depósito
--
-- Pedido do Tiago (09/12/2026): o total de depósitos do funil não batia (um print de teste, um extrato
-- antigo da Binary.com com US$ 2.711, tinha sido aprovado pela I.A.). Ele quer clicar no número e ver
-- cada anexo (print, PDF, comprovante), com o nome, o WhatsApp e o e-mail do lead, para conferir.
--
--   wpp_comprovantes       cada print/PDF que um lead mandou, com o que a I.A. leu. O arquivo fica no
--                          bucket privado wpp-comprovantes (o endereço do WhatsApp é temporário).
--   wpp_marcacoes          ganha a revisão humana do depósito: valer ou não, valor corrigido, quem e quando.
--   teeds_funil_comprovantes / teeds_funil_comprovante_revisar   a janela do Admin › Funil.

create table if not exists public.wpp_comprovantes (
  id             uuid primary key default gen_random_uuid(),
  telefone       text not null,
  marca          text not null default 'globalfly',
  parceiro       text,
  user_ns        text,
  nome_whatsapp  text,
  mensagem_id    text not null,
  origem_url     text,
  caminho        text,
  mime           text,
  bytes          integer,
  recebido_em    timestamptz not null default now(),
  veredito       jsonb,
  situacao       text,
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now(),
  unique (telefone, mensagem_id)
);
create index if not exists wpp_comprovantes_telefone on public.wpp_comprovantes (telefone, recebido_em desc);
alter table public.wpp_comprovantes enable row level security;
revoke all on public.wpp_comprovantes from anon, authenticated;
comment on table public.wpp_comprovantes is 'Cada print ou PDF que um lead mandou no atendimento do WhatsApp, com a leitura da I.A. O arquivo fica no bucket privado wpp-comprovantes.';

alter table public.wpp_marcacoes
  add column if not exists deposito_comprovante  uuid,
  add column if not exists deposito_conta        boolean not null default true,
  add column if not exists deposito_nota         text,
  add column if not exists deposito_lido_valor   numeric,
  add column if not exists deposito_lido_moeda   text,
  add column if not exists deposito_revisado_por uuid,
  add column if not exists deposito_revisado_em  timestamptz;

-- O arquivo: privado, só imagem e PDF, até 15 MB. Caminho: <marca>/<parceiro>/<telefone>/<arquivo>.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wpp-comprovantes', 'wpp-comprovantes', false, 15728640, array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'])
on conflict (id) do nothing;

drop policy if exists "wpp-comprovantes: administrador geral lê" on storage.objects;
create policy "wpp-comprovantes: administrador geral lê" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'wpp-comprovantes'
    and public.teeds_admin_pleno_da((storage.foldername(name))[1])
    and (public.teeds_parceiro_forcado((storage.foldername(name))[1]) is null
         or public.teeds_parceiro_forcado((storage.foldername(name))[1]) = (storage.foldername(name))[2])
  );

-- Liga o depósito marcado ao comprovante que o provou (o mais novo recebido até a aprovação;
-- prefere o aprovado pela I.A., depois o que ficou em dúvida e a equipe aprovou).
create or replace function public.wpp_ligar_comprovante(p_telefone text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  update public.wpp_marcacoes m
     set deposito_comprovante = (
           select c.id from public.wpp_comprovantes c
            where c.telefone = m.telefone and c.recebido_em <= coalesce(m.deposito_em, now()) + interval '10 minutes'
            order by (c.situacao = 'aprovado') desc, (c.situacao = 'duvida') desc, c.recebido_em desc limit 1),
         atualizado_em = now()
   where m.telefone = p_telefone and m.deposito_em is not null and m.deposito_comprovante is null
     and exists (select 1 from public.wpp_comprovantes c where c.telefone = m.telefone);
end $$;
revoke all on function public.wpp_ligar_comprovante(text) from public, anon, authenticated;

create or replace function public.wpp_comprovante_gatilho()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  begin
    perform public.wpp_ligar_comprovante(new.telefone);
  exception when others then
    null;
  end;
  return new;
end $$;
revoke all on function public.wpp_comprovante_gatilho() from public, anon, authenticated;

drop trigger if exists wpp_comprovante_ligar on public.wpp_comprovantes;
create trigger wpp_comprovante_ligar
  after insert or update of situacao, recebido_em on public.wpp_comprovantes
  for each row execute function public.wpp_comprovante_gatilho();

-- O gatilho do atendimento passa a ligar o comprovante também, e guarda o que a I.A. leu (para a
-- revisão humana não apagar o número original).
create or replace function public.wpp_marcar_lead_gatilho()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  begin
    perform public.wpp_marcar_lead(new.telefone);
    update public.wpp_marcacoes
       set deposito_lido_valor = deposito_valor, deposito_lido_moeda = deposito_moeda
     where telefone = new.telefone and deposito_em is not null and deposito_lido_valor is null and deposito_revisado_em is null;
    perform public.wpp_ligar_comprovante(new.telefone);
  exception when others then
    null;
  end;
  return new;
end $$;
revoke all on function public.wpp_marcar_lead_gatilho() from public, anon, authenticated;

update public.wpp_marcacoes set deposito_lido_valor = deposito_valor, deposito_lido_moeda = deposito_moeda
 where deposito_em is not null and deposito_lido_valor is null;

-- O total do cabeçalho só soma o depósito que vale.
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
    select m.*, case when m.deposito_conta then m.deposito_usd end as vale_usd
      from public.wpp_funil w
      join public.wpp_marcacoes m on m.telefone = w.telefone
     where w.marca = p_marca and w.parceiro = p_parceiro
       and coalesce(w.etapa1_em, w.primeira_msg_em) >= de and coalesce(w.etapa1_em, w.primeira_msg_em) < ate
       and not m.teste
  )
  select jsonb_build_object(
    'wpp_depositos_usd', (select coalesce(round(sum(vale_usd), 2), 0) from f),
    'wpp_depositantes',  (select count(vale_usd) from f),
    'wpp_ativados',      (select count(ativado_em) from f),
    'por_campanha', coalesce((
      select jsonb_agg(jsonb_build_object('campanha_id', x.campanha_id, 'campanha', x.campanha_nome, 'leads', x.leads,
                                          'depositantes', x.depositantes, 'depositos_usd', x.depositos_usd, 'ativados', x.ativados)
                       order by x.depositos_usd desc nulls last, x.leads desc)
        from (select campanha_id, max(campanha_nome) campanha_nome, count(*) leads, count(vale_usd) depositantes,
                     coalesce(round(sum(vale_usd), 2), 0) depositos_usd, count(ativado_em) ativados
                from f group by campanha_id) x), '[]'::jsonb)
  ) into v;
  return v;
end $$;

-- A janela dos comprovantes: um item por anexo recebido de quem começou a conversa no período.
create or replace function public.teeds_funil_comprovantes(p_marca text, p_parceiro text, p_de date, p_ate date)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare v jsonb; de timestamptz; ate timestamptz;
begin
  if not public.teeds_admin_pleno_da(p_marca) then raise exception 'Só o administrador geral vê os comprovantes do WhatsApp'; end if;
  p_parceiro := coalesce(public.teeds_parceiro_forcado(p_marca), p_parceiro);
  de := p_de::timestamp at time zone 'America/Sao_Paulo';
  ate := (p_ate + 1)::timestamp at time zone 'America/Sao_Paulo';
  select coalesce(jsonb_agg(x.item order by x.ordem desc), '[]'::jsonb) into v
    from (
      select c.recebido_em as ordem, jsonb_build_object(
        'id', c.id, 'telefone', c.telefone,
        'nome', coalesce(nullif(a.nome_informado, ''), nullif(cl.nome, ''), nullif(c.nome_whatsapp, '')),
        'nome_whatsapp', c.nome_whatsapp,
        'email', coalesce(nullif(a.email_informado, ''), nullif(a.email, ''), nullif(cl.email, '')),
        'user_id', m.user_id,
        'campanha', m.campanha_nome, 'conjunto', m.conjunto_nome, 'anuncio', m.anuncio_nome,
        'recebido_em', c.recebido_em, 'caminho', c.caminho, 'mime', c.mime, 'bytes', c.bytes,
        'situacao', c.situacao,
        'ia', jsonb_build_object('tipo', c.veredito->>'tipo', 'valor', c.veredito->'valor', 'moeda', c.veredito->>'moeda',
                                 'motivo', c.veredito->>'motivo', 'descricao', c.veredito->>'descricao',
                                 'conta_demo', c.veredito->'conta_demo', 'modelo', c.veredito->>'modelo'),
        'do_deposito', (m.deposito_comprovante = c.id),
        'ativado_em', m.ativado_em, 'conta_nova', m.conta_nova,
        'deposito', case when m.deposito_comprovante = c.id then jsonb_build_object(
            'conta', m.deposito_conta, 'valor', m.deposito_valor, 'moeda', m.deposito_moeda, 'usd', m.deposito_usd,
            'cotacao', m.deposito_cotacao, 'tipo', m.deposito_tipo, 'em', m.deposito_em, 'nota', m.deposito_nota,
            'lido_valor', m.deposito_lido_valor, 'lido_moeda', m.deposito_lido_moeda,
            'revisado_em', m.deposito_revisado_em,
            'revisado_por', (select coalesce(nullif(r.nome, ''), r.email) from public.clientes r where r.user_id = m.deposito_revisado_por order by (r.marca = p_marca) desc limit 1)) end
      ) as item
        from public.wpp_comprovantes c
        join public.wpp_funil w on w.telefone = c.telefone
        left join public.wpp_marcacoes m on m.telefone = c.telefone
        left join public.wpp_atendimento a on a.telefone = c.telefone
        left join lateral (select k.nome, k.email from public.clientes k where k.user_id = m.user_id order by (k.marca = p_marca) desc limit 1) cl on true
       where w.marca = p_marca and w.parceiro = p_parceiro
         and coalesce(w.etapa1_em, w.primeira_msg_em) >= de and coalesce(w.etapa1_em, w.primeira_msg_em) < ate
         and not coalesce(m.teste, false)
    ) x;
  return v;
end $$;
revoke all on function public.teeds_funil_comprovantes(text, text, date, date) from public, anon;
grant execute on function public.teeds_funil_comprovantes(text, text, date, date) to authenticated;

-- A revisão humana de um comprovante:
--   'desconsiderar'  o depósito deste lead sai da soma (print de teste, extrato antigo, não é depósito)
--   'contar'         volta a somar
--   'corrigir'       este comprovante passa a ser o depósito do lead, com o valor e a moeda informados
create or replace function public.teeds_funil_comprovante_revisar(p_id uuid, p_acao text, p_valor numeric default null, p_moeda text default null, p_nota text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare c public.wpp_comprovantes%rowtype; v_moeda text; v_cot numeric; v_usd numeric; forcado text;
begin
  select * into c from public.wpp_comprovantes where id = p_id;
  if not found then raise exception 'Comprovante não encontrado'; end if;
  if not public.teeds_admin_pleno_da(c.marca) then raise exception 'Só o administrador geral revisa os comprovantes'; end if;
  forcado := public.teeds_parceiro_forcado(c.marca);
  if forcado is not null and forcado is distinct from c.parceiro then raise exception 'Este comprovante é de outro parceiro'; end if;
  perform public.wpp_marcar_lead(c.telefone);

  if p_acao = 'desconsiderar' then
    update public.wpp_marcacoes set deposito_conta = false, deposito_nota = nullif(trim(coalesce(p_nota, '')), ''),
           deposito_revisado_por = auth.uid(), deposito_revisado_em = now(), atualizado_em = now()
     where telefone = c.telefone;
  elsif p_acao = 'contar' then
    update public.wpp_marcacoes set deposito_conta = true, deposito_nota = nullif(trim(coalesce(p_nota, '')), ''),
           deposito_revisado_por = auth.uid(), deposito_revisado_em = now(), atualizado_em = now()
     where telefone = c.telefone and deposito_em is not null;
  elsif p_acao = 'corrigir' then
    if p_valor is null or p_valor <= 0 or p_valor > 10000000 then raise exception 'Informe um valor maior que zero'; end if;
    v_moeda := upper(coalesce(nullif(trim(p_moeda), ''), 'USD'));
    if v_moeda not in ('USD', 'BRL') then raise exception 'A moeda é dólar (USD) ou real (BRL)'; end if;
    if v_moeda = 'USD' then
      v_usd := round(p_valor, 2);
    else
      select k.usd_brl into v_cot from public.fin_cotacoes k
       where k.dia <= (c.recebido_em at time zone 'America/Sao_Paulo')::date order by k.dia desc limit 1;
      if v_cot is null then select k.usd_brl into v_cot from public.fin_cotacoes k order by k.dia desc limit 1; end if;
      if v_cot is null or v_cot <= 0 then raise exception 'Sem cotação do dólar para converter'; end if;
      v_usd := round(p_valor / v_cot, 2);
    end if;
    update public.wpp_marcacoes set
           deposito_comprovante = c.id, deposito_conta = true,
           deposito_em = coalesce(deposito_em, c.recebido_em),
           deposito_tipo = coalesce(deposito_tipo, c.veredito->>'tipo'),
           deposito_valor = p_valor, deposito_moeda = v_moeda, deposito_cotacao = v_cot, deposito_usd = v_usd,
           deposito_nota = nullif(trim(coalesce(p_nota, '')), ''),
           deposito_revisado_por = auth.uid(), deposito_revisado_em = now(), atualizado_em = now()
     where telefone = c.telefone;
  else
    raise exception 'Ação desconhecida';
  end if;
  return (select jsonb_build_object('conta', m.deposito_conta, 'valor', m.deposito_valor, 'moeda', m.deposito_moeda, 'usd', m.deposito_usd, 'nota', m.deposito_nota)
            from public.wpp_marcacoes m where m.telefone = c.telefone);
end $$;
revoke all on function public.teeds_funil_comprovante_revisar(uuid, text, numeric, text, text) from public, anon;
grant execute on function public.teeds_funil_comprovante_revisar(uuid, text, numeric, text, text) to authenticated;

-- O resultado por campanha também só soma o depósito que vale.
create or replace view public.wpp_resultado_por_campanha
with (security_invoker = true) as
select m.marca, m.parceiro, m.campanha_id, max(m.campanha_nome) campanha,
       count(*) leads,
       count(m.deposito_usd) filter (where m.deposito_conta) depositantes,
       coalesce(round(sum(m.deposito_usd) filter (where m.deposito_conta), 2), 0) depositos_usd,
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
