-- 08/12/2026: um funil pode começar do zero num dia (Tiago: "zerar as métricas antigas desse funil
-- e começar com as métricas a partir dessas novas campanhas"). O editor nunca busca números antes dele.
alter table public.funil_mapas add column if not exists metricas_desde date;
comment on column public.funil_mapas.metricas_desde is 'Os números do funil só contam a partir deste dia (null = sem limite).';
