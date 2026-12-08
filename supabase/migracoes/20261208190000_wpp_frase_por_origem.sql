-- 08/12/2026 (Tiago: "novas frases pra identificar quem veio de cada campanha... alinhado com o NicoChat").
-- Cada origem (rede + meio + campanha + anúncio) ganha a SUA frase de primeira mensagem no WhatsApp. Todas têm
-- "assisti o vídeo", que é o gatilho da Etapa 1 no NicoChat: nenhuma frase nova deixa o lead sem resposta.
--   Oi Victor, assisti o vídeo e quero fazer parte do projeto!      (a de sempre: quem chega sem origem)
--   Fala Victor, assisti o vídeo todo e quero participar do projeto!   (um anúncio)
--   Olá Victor, assisti o vídeo inteiro e tenho interesse no projeto!  (outro anúncio)
-- A página pede a frase do visitante (wpp_frase_de_origem); o atendimento descobre a origem pela frase e, entre os
-- visitantes daquela origem, acha quem clicou no botão do WhatsApp logo antes (wpp_origem_do_lead).

alter table public.wpp_atendimento
  add column if not exists origem jsonb,
  add column if not exists visitante text,
  add column if not exists origem_em timestamptz;

create table if not exists public.wpp_frases_de_origem (
  id bigint generated always as identity primary key,
  parceiro text not null,
  numero integer not null,                -- a posição da frase no baralho do parceiro (1, 2, 3...)
  origem text not null default '',
  meio text not null default '',
  campanha text not null default '',
  conteudo text not null default '',      -- nos anúncios da Meta é o id do anúncio
  frase text not null,
  frase_norm text not null,
  rotulo text,                            -- nome amigável (ex.: "IRL-4 · Público 4"), preenchido à mão
  criado_em timestamptz not null default now(),
  unique (parceiro, origem, meio, campanha, conteudo),
  unique (parceiro, numero),
  unique (parceiro, frase_norm)
);
alter table public.wpp_frases_de_origem enable row level security;

-- minúsculas, sem acento e sem pontuação: é assim que a frase recebida é comparada
create or replace function public.wpp_texto_norm(t text) returns text
language sql immutable set search_path = public as $$
  select trim(regexp_replace(regexp_replace(
    translate(lower(coalesce(t, '')), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'),
    '[^a-z0-9]+', ' ', 'g'), '\s+', ' ', 'g'))
$$;

-- a frase número n do parceiro (0 = a de sempre). 5 aberturas x 3 meios x 8 fechos = 120 frases.
create or replace function public.wpp_frase_numero(p_parceiro text, n integer) returns text
language plpgsql immutable set search_path = public as $$
declare
  nome text := case p_parceiro when 'n' then 'Naor' else 'Victor' end;
  aberturas text[] := array['Oi', 'Olá', 'Opa', 'Fala', 'E aí'];
  meios text[] := array['assisti o vídeo e', 'assisti o vídeo todo e', 'assisti o vídeo inteiro e'];
  fechos text[] := array['quero fazer parte do projeto', 'quero participar do projeto', 'quero entrar no projeto', 'tenho interesse no projeto',
                         'quero saber como participar', 'quero começar no projeto', 'quero fazer parte', 'quero participar'];
  i integer := ((n::bigint * 37) % 120)::integer;   -- embaralha: frases vizinhas não diferem só numa palavra
begin
  return aberturas[(i % 5) + 1] || ' ' || nome || ', ' || meios[((i / 5) % 3) + 1] || ' ' || fechos[((i / 15) % 8) + 1] || '!';
end $$;

-- a origem de um visitante da página: o último toque marcado; sem ele, o primeiro
create or replace function public.wpp_chave_do_visitante(p_visitante text, out origem text, out meio text, out campanha text, out conteudo text)
language sql stable security definer set search_path = public as $$
  select lower(trim(coalesce(nullif(v.u_origem, ''), v.p_origem, ''))),
         lower(trim(case when nullif(v.u_origem, '') is not null then coalesce(v.u_meio, '') else coalesce(v.p_meio, '') end)),
         lower(trim(case when nullif(v.u_origem, '') is not null then coalesce(v.u_campanha, '') else coalesce(v.p_campanha, '') end)),
         lower(trim(case when nullif(v.u_origem, '') is not null then coalesce(v.u_conteudo, '') else coalesce(v.p_conteudo, '') end))
    from rastreio_visitantes v where v.marca = 'globalfly' and v.visitante = p_visitante limit 1
$$;

-- a frase que a página põe no botão do WhatsApp para este visitante. Só cria frase para origem que o rastreio
-- gravou de verdade (não confia em texto vindo do navegador). Sem origem: devolve vazio e a página usa a de sempre.
create or replace function public.wpp_frase_de_origem(p_visitante text, p_parceiro text) returns text
language plpgsql security definer set search_path = public as $$
declare k record; f text; n integer;
begin
  if coalesce(p_visitante, '') !~ '^[A-Za-z0-9_-]{8,40}$' or p_parceiro not in ('v', 'n') then return ''; end if;
  select * into k from wpp_chave_do_visitante(p_visitante);
  if k.origem is null or k.origem = '' or k.campanha like 'atendimento-%' then return ''; end if;
  select frase into f from wpp_frases_de_origem
   where parceiro = p_parceiro and origem = k.origem and meio = k.meio and campanha = k.campanha and conteudo = k.conteudo;
  if f is not null then return f; end if;
  perform pg_advisory_xact_lock(hashtext('wpp_frases_' || p_parceiro));
  select frase into f from wpp_frases_de_origem
   where parceiro = p_parceiro and origem = k.origem and meio = k.meio and campanha = k.campanha and conteudo = k.conteudo;
  if f is not null then return f; end if;
  select coalesce(max(numero), 0) + 1 into n from wpp_frases_de_origem where parceiro = p_parceiro;
  if n > 119 then return ''; end if;      -- baralho acabou: a página usa a de sempre e a origem sai pelo horário
  f := wpp_frase_numero(p_parceiro, n);
  insert into wpp_frases_de_origem (parceiro, numero, origem, meio, campanha, conteudo, frase, frase_norm)
  values (p_parceiro, n, k.origem, k.meio, k.campanha, k.conteudo, f, wpp_texto_norm(f));
  return f;
end $$;
revoke all on function public.wpp_frase_de_origem(text, text) from public;
grant execute on function public.wpp_frase_de_origem(text, text) to anon, authenticated, service_role;
revoke all on function public.wpp_chave_do_visitante(text) from public, anon, authenticated;

-- de onde veio o lead que mandou esta primeira mensagem. Usa a frase (qual anúncio) e o horário (qual visitante:
-- quem clicou no botão do WhatsApp daquela origem até 20 min antes). Sem frase reconhecida, vale só o horário (3 min).
create or replace function public.wpp_origem_do_lead(p_texto text, p_ts timestamptz, p_parceiro text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare fr record; c record; padrao boolean; tn text := wpp_texto_norm(p_texto);
begin
  select * into fr from wpp_frases_de_origem f
   where f.parceiro = p_parceiro and (tn = f.frase_norm or tn like f.frase_norm || ' %' or tn like '% ' || f.frase_norm or tn like '% ' || f.frase_norm || ' %')
   order by length(f.frase_norm) desc limit 1;
  padrao := fr.id is null;
  select e.visitante, e.criado_em, k.origem, k.meio, k.campanha, k.conteudo into c
    from rastreio_eventos e
    cross join lateral wpp_chave_do_visitante(e.visitante) k
   where e.marca = 'globalfly' and e.parceiro = p_parceiro and e.evento = 'quiz-concluiu' and e.detalhe->>'destino' = 'whatsapp'
     and e.criado_em <= p_ts + interval '45 seconds'
     and e.criado_em >= p_ts - (case when padrao then interval '3 minutes' else interval '20 minutes' end)
     and not exists (select 1 from wpp_atendimento a where a.visitante = e.visitante)
     and (padrao or (coalesce(k.origem, '') = fr.origem and coalesce(k.meio, '') = fr.meio and coalesce(k.campanha, '') = fr.campanha and coalesce(k.conteudo, '') = fr.conteudo))
   order by abs(extract(epoch from (p_ts - e.criado_em))) limit 1;
  if padrao and c.visitante is null then return null; end if;
  return jsonb_strip_nulls(jsonb_build_object(
    'origem', coalesce(fr.origem, nullif(c.origem, '')), 'meio', coalesce(fr.meio, nullif(c.meio, '')),
    'campanha', coalesce(fr.campanha, nullif(c.campanha, '')), 'conteudo', coalesce(fr.conteudo, nullif(c.conteudo, '')),
    'rotulo', coalesce(fr.rotulo, (select f2.rotulo from wpp_frases_de_origem f2 where f2.parceiro = p_parceiro and f2.origem = coalesce(c.origem, '') and f2.meio = coalesce(c.meio, '') and f2.campanha = coalesce(c.campanha, '') and f2.conteudo = coalesce(c.conteudo, ''))),
    'frase', fr.frase, 'visitante', c.visitante,
    'segundos', case when c.criado_em is null then null else round(extract(epoch from (p_ts - c.criado_em))) end,
    'como', case when not padrao and c.visitante is not null then 'frase e horário' when not padrao then 'frase' else 'horário' end));
end $$;
revoke all on function public.wpp_origem_do_lead(text, timestamptz, text) from public, anon, authenticated;
grant execute on function public.wpp_origem_do_lead(text, timestamptz, text) to service_role;
