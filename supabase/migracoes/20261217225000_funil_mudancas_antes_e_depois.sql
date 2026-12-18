-- Diário das mudanças do funil, para medir o antes e o depois
--
-- Pedido do Tiago (17/12/2026), ao trocar o 1º áudio da Etapa 2 do Victor (mínimo de US$ 10 -> US$ 20):
-- "quero que você salve essa informação, que você fez essa troca, para a gente ter uma métrica, se mudou
-- alguma coisa depois… os resultados até agora e depois os resultados".
--
--   funil_mudancas            cada mudança, com a hora exata e a fotografia dos resultados até ali
--   wpp_resultado_da_etapa2   os resultados de quem recebeu a Etapa 2 num intervalo (comprovante, acesso, depósitos)
--   funil_mudanca_comparar    a fotografia da hora, o mesmo grupo medido hoje e quem recebeu depois
--
-- Como comparar:  select public.funil_mudanca_comparar('<id da mudança>');
-- Comparação justa: usar "pct_maduros_mandaram_em_48h" (só quem recebeu a etapa há mais de 48 h).

create table if not exists public.funil_mudancas (
  id         uuid primary key default gen_random_uuid(),
  marca      text not null default 'globalfly',
  parceiro   text,
  canal      text not null default 'whatsapp',
  etapa      text,
  em         timestamptz not null,
  titulo     text not null,
  detalhe    text,
  antes      jsonb,
  criado_em  timestamptz not null default now()
);
alter table public.funil_mudancas enable row level security;
revoke all on public.funil_mudancas from anon, authenticated;

create or replace function public.wpp_resultado_da_etapa2(p_marca text, p_parceiro text, p_de timestamptz, p_ate timestamptz)
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $$
  with base as (
    select f.telefone, f.etapa2_em, a.print_aprovado_em, a.credenciais_em, a.etapa3_em,
           coalesce((select min(c.recebido_em) from public.wpp_comprovantes c
                      where c.telefone = f.telefone and c.recebido_em >= f.etapa2_em - interval '1 hour'), a.print_em) as print_em,
           case when m.deposito_conta then m.deposito_usd end as deposito_usd,
           (f.etapa2_em <= now() - interval '48 hours') as maduro
      from public.wpp_funil f
      left join public.wpp_atendimento a on a.telefone = f.telefone
      left join public.wpp_marcacoes m on m.telefone = f.telefone
     where f.marca = p_marca and f.parceiro = p_parceiro
       and f.etapa2_em >= p_de and f.etapa2_em < p_ate
       and not coalesce(a.teste_sem_conta, false)
  )
  select jsonb_build_object(
    'de', p_de, 'ate', p_ate, 'medido_em', now(),
    'receberam_a_etapa2', count(*),
    'mandaram_comprovante', count(print_em),
    'pct_mandaram_comprovante', case when count(*) > 0 then round(100.0 * count(print_em) / count(*), 1) end,
    'comprovante_aprovado', count(print_aprovado_em),
    'pct_comprovante_aprovado', case when count(*) > 0 then round(100.0 * count(print_aprovado_em) / count(*), 1) end,
    'acesso_criado', count(coalesce(credenciais_em, etapa3_em)),
    'pct_acesso_criado', case when count(*) > 0 then round(100.0 * count(coalesce(credenciais_em, etapa3_em)) / count(*), 1) end,
    'maduros_48h', count(*) filter (where maduro),
    'maduros_mandaram_em_48h', count(*) filter (where maduro and print_em <= etapa2_em + interval '48 hours'),
    'pct_maduros_mandaram_em_48h', case when count(*) filter (where maduro) > 0
        then round(100.0 * count(*) filter (where maduro and print_em <= etapa2_em + interval '48 hours') / count(*) filter (where maduro), 1) end,
    'minutos_medianos_ate_o_comprovante', round((percentile_cont(0.5) within group (order by extract(epoch from (print_em - etapa2_em)) / 60.0) filter (where print_em >= etapa2_em))::numeric, 0),
    'depositos', count(deposito_usd),
    'depositos_usd', coalesce(round(sum(deposito_usd), 2), 0),
    'deposito_medio_usd', round(avg(deposito_usd), 2),
    'deposito_mediano_usd', round((percentile_cont(0.5) within group (order by deposito_usd))::numeric, 2),
    'depositos_abaixo_de_20', count(*) filter (where deposito_usd < 20),
    'depositos_de_20_ou_mais', count(*) filter (where deposito_usd >= 20),
    'depositos_de_200_ou_mais', count(*) filter (where deposito_usd >= 200))
  from base
$$;
revoke all on function public.wpp_resultado_da_etapa2(text, text, timestamptz, timestamptz) from public, anon, authenticated;

create or replace function public.funil_mudanca_comparar(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $$
  select jsonb_build_object(
    'mudanca', jsonb_build_object('titulo', m.titulo, 'em', m.em, 'detalhe', m.detalhe),
    'antes_na_hora', m.antes,
    'antes_hoje', public.wpp_resultado_da_etapa2(m.marca, m.parceiro, (m.antes->>'de')::timestamptz, m.em),
    'depois', public.wpp_resultado_da_etapa2(m.marca, m.parceiro, m.em, now()))
  from public.funil_mudancas m where m.id = p_id
$$;
revoke all on function public.funil_mudanca_comparar(uuid) from public, anon, authenticated;

-- 1ª mudança registrada (17/12/2026, 22:50): id c2d53b22-39f2-4728-ba5c-fe985120be94, áudio novo na Etapa 2 do Victor.
