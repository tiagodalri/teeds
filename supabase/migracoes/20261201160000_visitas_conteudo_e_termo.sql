-- 01/12/2026, regra do Tiago: "qualquer link precisa ser trackeado com UTM". A visita guardava só
-- utm_source/medium/campaign; utm_content (parceiro ou variação) e utm_term (código da pessoa nos
-- disparos por pessoa: 8 primeiros caracteres do user_id) chegavam e se perdiam.
alter table public.visitas add column if not exists conteudo text;
alter table public.visitas add column if not exists termo text;
comment on column public.visitas.conteudo is 'utm_content do link (parceiro ou variação do disparo)';
comment on column public.visitas.termo is 'utm_term do link; nos disparos por pessoa, os 8 primeiros caracteres do user_id de quem recebeu';
create index if not exists visitas_campanha_termo on public.visitas (marca, campanha, termo) where termo is not null;
