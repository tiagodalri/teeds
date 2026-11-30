-- Editor de funis (Administração > Funil), 30/11/2026.
--
-- Pedido do Tiago: "mapa mental editável... como se fosse um Miro / n8n": blocos
-- (anúncio, página, formulário, agenda, WhatsApp, e-mail, aula, oferta...) ligados
-- por setas, cada um com o mockup do que a pessoa vê e, quando houver, o número real.
-- Um funil = uma linha em funil_mapas; os blocos e as setas são linhas próprias para
-- que duas pessoas mexam ao mesmo tempo sem uma apagar a outra (Realtime por linha).
-- Só administradores da marca veem e mexem (mesma regra da Organização).

create table if not exists public.funil_mapas (
  id            uuid primary key default gen_random_uuid(),
  marca         text not null,
  parceiro      text,
  nome          text not null check (length(btrim(nome)) between 1 and 120),
  descricao     text,
  criado_por    uuid references auth.users(id) on delete set null default auth.uid(),
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists funil_mapas_marca_idx on public.funil_mapas (marca, criado_em);

create table if not exists public.funil_blocos (
  id            uuid primary key default gen_random_uuid(),
  mapa_id       uuid not null references public.funil_mapas(id) on delete cascade,
  marca         text not null,
  tipo          text not null check (tipo in ('etapa','anuncio','pagina','formulario','agenda','whatsapp','email','aula','oferta','checkout','espera','condicao','acao','nota')),
  titulo        text not null default '' check (length(titulo) <= 200),
  subtitulo     text not null default '' check (length(subtitulo) <= 300),
  situacao      text not null default 'construir' check (situacao in ('existe','parte','construir','decidir')),
  x             double precision not null default 0,
  y             double precision not null default 0,
  largura       double precision,
  altura        double precision,
  conteudo      jsonb not null default '{}'::jsonb,
  metrica       jsonb,
  atualizado_por uuid references auth.users(id) on delete set null default auth.uid(),
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists funil_blocos_mapa_idx on public.funil_blocos (mapa_id);

create table if not exists public.funil_ligacoes (
  id         uuid primary key default gen_random_uuid(),
  mapa_id    uuid not null references public.funil_mapas(id) on delete cascade,
  marca      text not null,
  de         uuid not null references public.funil_blocos(id) on delete cascade,
  para       uuid not null references public.funil_blocos(id) on delete cascade,
  rotulo     text not null default '' check (length(rotulo) <= 80),
  criado_em  timestamptz not null default now(),
  constraint funil_ligacoes_sem_laco check (de <> para),
  constraint funil_ligacoes_unica unique (de, para)
);
create index if not exists funil_ligacoes_mapa_idx on public.funil_ligacoes (mapa_id);

create or replace function public.funil_carimbar() returns trigger
language plpgsql set search_path to 'public' as $$
begin
  new.atualizado_em := now();
  if tg_table_name = 'funil_blocos' then new.atualizado_por := auth.uid(); end if;
  return new;
end $$;
drop trigger if exists funil_mapas_carimbo on public.funil_mapas;
create trigger funil_mapas_carimbo before update on public.funil_mapas for each row execute function public.funil_carimbar();
drop trigger if exists funil_blocos_carimbo on public.funil_blocos;
create trigger funil_blocos_carimbo before update on public.funil_blocos for each row execute function public.funil_carimbar();

-- o bloco e a seta sempre na mesma marca do funil (ninguém pendura bloco em funil de outra marca)
create or replace function public.funil_mesma_marca() returns trigger
language plpgsql set search_path to 'public' as $$
begin
  if not exists (select 1 from public.funil_mapas m where m.id = new.mapa_id and m.marca = new.marca) then
    raise exception 'funil de outra marca';
  end if;
  return new;
end $$;
drop trigger if exists funil_blocos_marca on public.funil_blocos;
create trigger funil_blocos_marca before insert or update on public.funil_blocos for each row execute function public.funil_mesma_marca();
drop trigger if exists funil_ligacoes_marca on public.funil_ligacoes;
create trigger funil_ligacoes_marca before insert or update on public.funil_ligacoes for each row execute function public.funil_mesma_marca();

alter table public.funil_mapas enable row level security;
alter table public.funil_blocos enable row level security;
alter table public.funil_ligacoes enable row level security;

drop policy if exists funil_mapas_admin on public.funil_mapas;
create policy funil_mapas_admin on public.funil_mapas for all to authenticated
  using (public.teeds_sou_admin_da(marca)) with check (public.teeds_sou_admin_da(marca));
drop policy if exists funil_blocos_admin on public.funil_blocos;
create policy funil_blocos_admin on public.funil_blocos for all to authenticated
  using (public.teeds_sou_admin_da(marca)) with check (public.teeds_sou_admin_da(marca));
drop policy if exists funil_ligacoes_admin on public.funil_ligacoes;
create policy funil_ligacoes_admin on public.funil_ligacoes for all to authenticated
  using (public.teeds_sou_admin_da(marca)) with check (public.teeds_sou_admin_da(marca));

revoke all on public.funil_mapas, public.funil_blocos, public.funil_ligacoes from anon;
grant select, insert, update, delete on public.funil_mapas, public.funil_blocos, public.funil_ligacoes to authenticated;

do $$ begin
  begin alter publication supabase_realtime add table public.funil_mapas; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.funil_blocos; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.funil_ligacoes; exception when duplicate_object then null; end;
end $$;

-- revisão 30/11: a seta só liga blocos do mesmo funil
create or replace function public.funil_ligacao_mesmo_funil() returns trigger
language plpgsql set search_path to 'public' as $$
begin
  if not exists (select 1 from public.funil_blocos b where b.id = new.de and b.mapa_id = new.mapa_id)
     or not exists (select 1 from public.funil_blocos b where b.id = new.para and b.mapa_id = new.mapa_id) then
    raise exception 'bloco de outro funil';
  end if;
  return new;
end $$;
drop trigger if exists funil_ligacoes_mesmo_funil on public.funil_ligacoes;
create trigger funil_ligacoes_mesmo_funil before insert or update on public.funil_ligacoes for each row execute function public.funil_ligacao_mesmo_funil();

-- 30/11 (Tiago: "pode aparecer para o Naor e para o Victor também"): o admin do parceiro também
-- vê e mexe nos funis da marca (a teeds_sou_admin_da exige parceiro nulo, a da equipe não)
create or replace function public.funil_sou_da_equipe(p_marca text) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.administradores a
    where a.user_id = (select auth.uid()) and (a.marca = p_marca or a.marca = 'teeds')
  );
$$;
revoke all on function public.funil_sou_da_equipe(text) from public, anon;
grant execute on function public.funil_sou_da_equipe(text) to authenticated;
drop policy if exists funil_mapas_admin on public.funil_mapas;
create policy funil_mapas_admin on public.funil_mapas for all to authenticated
  using (public.funil_sou_da_equipe(marca)) with check (public.funil_sou_da_equipe(marca));
drop policy if exists funil_blocos_admin on public.funil_blocos;
create policy funil_blocos_admin on public.funil_blocos for all to authenticated
  using (public.funil_sou_da_equipe(marca)) with check (public.funil_sou_da_equipe(marca));
drop policy if exists funil_ligacoes_admin on public.funil_ligacoes;
create policy funil_ligacoes_admin on public.funil_ligacoes for all to authenticated
  using (public.funil_sou_da_equipe(marca)) with check (public.funil_sou_da_equipe(marca));
