-- 08/12/2026 (Tiago: "deixar o fluxo dos emails integrado naquela parte de funil por email… pra gente
-- acompanhar tudo, todos os emails que foram enviados… a partir de hoje, não precisa de infos passadas").
--
-- emails_enviados: um registro por e-mail enviado, gravado pelo motor quando o Resend avisa do envio
-- (servidor/src/eventos-resend.ts). Só o destinatário e o assunto: nunca o corpo, que pode ter senha.
-- Os eventos (entregue, aberto, clique, voltou) continuam em email_eventos_resend / email_eventos_resumo.
create table if not exists public.emails_enviados (
  email_id uuid primary key,
  marca text not null,
  para text not null,
  assunto text not null default '',
  etiqueta text,
  enviado_em timestamptz not null default now()
);
create index if not exists emails_enviados_marca_quando on public.emails_enviados (marca, enviado_em desc);
create index if not exists emails_enviados_para on public.emails_enviados (marca, para);
alter table public.emails_enviados enable row level security;
revoke all on public.emails_enviados from anon, authenticated;

-- O "tipo" do e-mail: a etiqueta do envio, quando houver; senão o assunto com o primeiro nome da pessoa
-- trocado por {nome} ("Seu primeiro acesso, Marcos" -> "Seu primeiro acesso, {nome}"), para os e-mails
-- iguais caírem no mesmo cartão. É a mesma forma que os cartões de e-mail do Funil usam no assunto.
create or replace function public.teeds_email_tipo(p_assunto text, p_nome text, p_etiqueta text default null)
returns text language sql immutable as $$
  select case
    when nullif(trim(p_etiqueta), '') is not null then trim(p_etiqueta)
    when length(split_part(trim(coalesce(p_nome, '')), ' ', 1)) >= 2 then
      regexp_replace(coalesce(p_assunto, ''),
        '\m' || regexp_replace(split_part(trim(p_nome), ' ', 1), '([.^$|()\[\]{}*+?\\])', '\\\1', 'g') || '\M',
        '{nome}', 'gi')
    else coalesce(p_assunto, '')
  end
$$;

-- Os envios do período com quem recebeu e o que aconteceu com cada um.
create or replace function public.teeds_emails_do_periodo(p_marca text, p_parceiro text, p_de date, p_ate date)
returns table (email_id uuid, para text, nome text, parceiro text, assunto text, tipo text, enviado_em timestamptz,
               entregue_em timestamptz, aberto_em timestamptz, clicado_em timestamptz, voltou boolean)
language sql stable security definer set search_path to 'public' as $$
  with e as (
    select ee.*, coalesce(c.nome, l.nome) nome, coalesce(c.parceiro, l.parceiro) parceiro
      from public.emails_enviados ee
      left join lateral (select x.nome, x.parceiro from public.clientes x where x.marca = ee.marca and lower(x.email) = ee.para limit 1) c on true
      left join lateral (select y.nome, y.parceiro from public.clientes_pendentes y where y.marca = ee.marca and lower(y.email) = ee.para order by y.criado_em desc limit 1) l on true
     where ee.marca = p_marca
       and ee.enviado_em >= (p_de::timestamp at time zone 'America/Sao_Paulo')
       and ee.enviado_em < ((p_ate + 1)::timestamp at time zone 'America/Sao_Paulo')
  )
  select e.email_id, e.para, e.nome, e.parceiro, e.assunto, public.teeds_email_tipo(e.assunto, e.nome, e.etiqueta), e.enviado_em,
         r.entregue_em, r.aberto_em, r.clicado_em,
         exists (select 1 from public.email_eventos_resend v where v.marca = e.marca and v.email_id = e.email_id
                  and v.tipo in ('bounced', 'complained', 'failed', 'suppressed'))
    from e
    left join public.email_eventos_resumo r on r.marca = e.marca and r.email_id = e.email_id
   where p_parceiro is null or e.parceiro = p_parceiro
$$;
revoke all on function public.teeds_emails_do_periodo(text, text, date, date) from anon, authenticated, public;

-- O funil dos e-mails: um item por tipo, com enviados, entregues, abertos, clicaram e voltaram.
create or replace function public.teeds_funil_emails(p_marca text, p_parceiro text, p_de date, p_ate date)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v jsonb;
begin
  if not public.teeds_admin_pleno_da(p_marca) then raise exception 'Só o administrador geral vê os e-mails do funil'; end if;
  p_parceiro := coalesce(public.teeds_parceiro_forcado(p_marca), p_parceiro);
  select jsonb_build_object(
    'desde', (select min(x.enviado_em) from public.emails_enviados x where x.marca = p_marca),
    'tipos', coalesce(jsonb_agg(t order by t.ultimo desc), '[]'::jsonb))
    into v
    from (
      select tipo, count(*) enviados,
             count(*) filter (where entregue_em is not null) entregues,
             count(*) filter (where aberto_em is not null) abertos,
             count(*) filter (where clicado_em is not null) clicaram,
             count(*) filter (where voltou) voltaram,
             min(enviado_em) primeiro, max(enviado_em) ultimo
        from public.teeds_emails_do_periodo(p_marca, p_parceiro, p_de, p_ate)
       group by tipo
    ) t;
  return v;
end $$;
grant execute on function public.teeds_funil_emails(text, text, date, date) to authenticated;

-- Quem recebeu um tipo de e-mail (até 300, os mais novos primeiro).
create or replace function public.teeds_funil_emails_pessoas(p_marca text, p_parceiro text, p_tipo text, p_de date, p_ate date)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v jsonb;
begin
  if not public.teeds_admin_pleno_da(p_marca) then raise exception 'Só o administrador geral vê os e-mails do funil'; end if;
  p_parceiro := coalesce(public.teeds_parceiro_forcado(p_marca), p_parceiro);
  select coalesce(jsonb_agg(jsonb_build_object('nome', p.nome, 'para', p.para, 'parceiro', p.parceiro, 'enviado_em', p.enviado_em,
           'entregue_em', p.entregue_em, 'aberto_em', p.aberto_em, 'clicado_em', p.clicado_em, 'voltou', p.voltou) order by p.enviado_em desc), '[]'::jsonb)
    into v
    from (select * from public.teeds_emails_do_periodo(p_marca, p_parceiro, p_de, p_ate) where tipo = p_tipo order by enviado_em desc limit 300) p;
  return v;
end $$;
grant execute on function public.teeds_funil_emails_pessoas(text, text, text, date, date) to authenticated;
