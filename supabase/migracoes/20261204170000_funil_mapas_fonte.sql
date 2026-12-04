-- 04/12/2026 (Tiago: "um seletor pra eu trocar as fontes pelas quais cada funil é baseado… o funil do
-- insta, do tiktok, do google"): cada funil guarda a fonte de tráfego em que se baseia. O catálogo das
-- fontes (nome, logo, cor) fica no site (src/components/funil/fontes.ts); aqui só o código, para uma fonte
-- nova não precisar de migração. Os dois funis que já existiam rodam com anúncios da Meta no Instagram.
alter table public.funil_mapas add column if not exists fonte text not null default 'instagram';

do $$ begin
  alter table public.funil_mapas add constraint funil_mapas_fonte_ok check (fonte ~ '^[a-z0-9-]{2,24}$');
exception when duplicate_object then null; end $$;

comment on column public.funil_mapas.fonte is 'Fonte de tráfego do funil: instagram, facebook, tiktok, youtube, google, whatsapp, email (src/components/funil/fontes.ts).';
