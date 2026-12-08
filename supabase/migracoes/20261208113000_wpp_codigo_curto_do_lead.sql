-- 08/12/2026 (Tiago: "não pode ser tipo um código com 3 letras?"): código curto de cada lead do atendimento no WhatsApp.
-- O link fica globalflytrade.com/v/corretora?a7k. Formato letra-número-letra (não forma palavra), um por contato do
-- NicoChat, sem repetição: os 6.760 primeiros têm 3 caracteres; depois passam a 4 (letra-número-letra-número).
-- A ordem é embaralhada por uma multiplicação (4831 e 6760 não têm divisor comum), para não sair a0a, a0b, a0c...
create table if not exists public.wpp_codigos (
  numero bigint generated always as identity (start with 0 minvalue 0) primary key,
  user_ns text not null unique,
  codigo text unique,
  criado_em timestamptz not null default now()
);
alter table public.wpp_codigos enable row level security;

create or replace function public.wpp_codigo_de_numero(n bigint) returns text
language plpgsql immutable set search_path = public as $$
declare letras constant text := 'abcdefghijklmnopqrstuvwxyz'; m bigint;
begin
  if n < 6760 then
    m := (n * 4831) % 6760;
    return substr(letras, (m / 260)::int + 1, 1) || ((m / 26) % 10)::text || substr(letras, (m % 26)::int + 1, 1);
  end if;
  m := ((n - 6760) * 48311) % 67600;
  return substr(letras, (m / 2600)::int + 1, 1) || ((m / 260) % 10)::text || substr(letras, ((m / 10) % 26)::int + 1, 1) || (m % 10)::text;
end $$;

create or replace function public.wpp_codigo_do_lead(p_user_ns text) returns text
language plpgsql security definer set search_path = public as $$
declare c text; n bigint;
begin
  if coalesce(p_user_ns, '') !~ '^[a-z0-9]{6,40}$' then return ''; end if;
  select codigo into c from wpp_codigos where user_ns = p_user_ns;
  if c is not null then return c; end if;
  insert into wpp_codigos (user_ns) values (p_user_ns) on conflict (user_ns) do nothing returning numero into n;
  if n is not null then update wpp_codigos set codigo = wpp_codigo_de_numero(n) where numero = n; end if;
  select codigo into c from wpp_codigos where user_ns = p_user_ns;
  return coalesce(c, '');
end $$;

revoke all on function public.wpp_codigo_do_lead(text) from public, anon, authenticated;
grant execute on function public.wpp_codigo_do_lead(text) to service_role;

-- a visão dos cliques passa a reconhecer o código curto (e continua aceitando o número inteiro dos primeiros testes)
create or replace view public.wpp_cliques_do_atendimento
with (security_invoker = true) as
select v.criado_em,
       case v.conteudo
         when 'corretora' then 'Etapa 1: abrir a conta na corretora'
         when 'credenciais' then 'Login do primeiro acesso'
         when 'etapa-3' then 'Etapa 3: entrar na plataforma'
         when 'comunidade' then 'Etapa 3: comunidade'
         when 'assistente' then 'Link que a I.A. mandou'
         when 'conta-existente' then 'Lead que já tinha conta'
         else v.conteudo end as link,
       v.conteudo as codigo_do_link,
       v.campanha,
       nullif(v.termo, '') as codigo_do_lead,
       a.telefone, a.nome_informado, a.email_informado, a.parceiro,
       v.dispositivo, v.visitante
  from public.visitas v
  left join public.wpp_codigos c on c.codigo = nullif(v.termo, '')
  left join public.wpp_atendimento a on nullif(v.termo, '') is not null and (a.user_ns = c.user_ns or split_part(a.user_ns, 'u', 2) = v.termo)
 where v.marca = 'globalfly'
   and v.campanha like 'atendimento-%'
   and v.caminho ~ '^/[a-z0-9]+/(corretora|entrar|acesso|grupo|plataforma|conta)/?$';
revoke all on public.wpp_cliques_do_atendimento from anon, authenticated;
