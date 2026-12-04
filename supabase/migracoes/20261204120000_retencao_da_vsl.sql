-- 04/12/2026 (Tiago: "no funil, as métricas certinho estilo vturb, bem completo, do Victor e do Naor").
-- Cada play de VSL da /<parceiro>/trafego vira UMA linha (vsl_vistas), atualizada pelo player a cada
-- poucos segundos com o ponto mais longe que a pessoa chegou, separado com som e no mudo. O player não
-- deixa pular para a frente, então "o mais longe" = assistiu até ali. Daí sai a curva segundo a segundo.
-- Escrita só pela função gf_vsl_progresso (visitante anônimo); leitura só pela teeds_vsl_retencao
-- (administrador geral), com origem e aparelho de rastreio_visitantes e sem robô (rastreio_robo).

create table if not exists public.vsl_vistas (
  id uuid primary key default gen_random_uuid(),
  marca text not null,
  parceiro text,
  visitante text not null,
  sessao text not null,
  video text not null,          -- a chave do vídeo: nome do arquivo (naor-1-v1) ou da pasta do HLS (victor-v2)
  pagina text,
  etapa int,                    -- a etapa do quiz em que o vídeo tocou (9, 12, 15 = aprovado)
  duracao numeric not null,
  max_som numeric not null default 0,
  max_mudo numeric not null default 0,
  assistido numeric not null default 0,   -- segundos de vídeo tocando (reassistir conta)
  botao boolean not null default false,   -- o botão apareceu
  clicou boolean not null default false,  -- clicou no botão do vídeo
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (marca, sessao)
);
create index if not exists vsl_vistas_periodo on public.vsl_vistas (marca, parceiro, criado_em);
create index if not exists vsl_vistas_visitante on public.vsl_vistas (marca, visitante, criado_em);
alter table public.vsl_vistas enable row level security;
revoke all on table public.vsl_vistas from anon, authenticated;

create or replace function public.gf_vsl_progresso(
  p_marca text, p_parceiro text, p_visitante text, p_sessao text, p_video text, p_pagina text, p_etapa int,
  p_duracao numeric, p_seg numeric, p_mudo boolean, p_assistido numeric, p_botao boolean default false, p_clicou boolean default false)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_par text; v_seg numeric; v_dur numeric; v_ult timestamptz;
begin
  if coalesce(p_marca, '') not in ('globalfly', 'legacypro') or p_visitante !~ '^[a-zA-Z0-9]{8,40}$'
     or p_sessao !~ '^[a-zA-Z0-9]{8,40}$' or p_video !~ '^[a-z0-9][a-z0-9._-]{0,79}$' then return; end if;
  v_dur := round(least(greatest(coalesce(p_duracao, 0), 1), 10800), 2);
  v_seg := round(least(greatest(coalesce(p_seg, 0), 0), v_dur), 2);
  select atualizado_em into v_ult from public.vsl_vistas where marca = p_marca and sessao = p_sessao and visitante = p_visitante;
  if found then
    if v_ult > now() - interval '1500 milliseconds' and not coalesce(p_botao, false) and not coalesce(p_clicou, false) then return; end if;
    update public.vsl_vistas set
        max_som = greatest(max_som, case when coalesce(p_mudo, false) then 0 else v_seg end),
        max_mudo = greatest(max_mudo, case when coalesce(p_mudo, false) then v_seg else 0 end),
        assistido = greatest(assistido, least(greatest(coalesce(p_assistido, 0), 0), v_dur * 20)),
        botao = botao or coalesce(p_botao, false),
        clicou = clicou or coalesce(p_clicou, false),
        atualizado_em = now()
      where marca = p_marca and sessao = p_sessao and visitante = p_visitante;
    return;
  end if;
  if (select count(*) from public.vsl_vistas where marca = p_marca and visitante = p_visitante and criado_em > now() - interval '10 minutes') >= 30 then return; end if;
  if (select count(*) from public.vsl_vistas where marca = p_marca and criado_em > now() - interval '1 minute') >= 3000 then return; end if;
  v_par := public.teeds_parceiro_valido(p_marca, p_parceiro);
  insert into public.vsl_vistas (marca, parceiro, visitante, sessao, video, pagina, etapa, duracao, max_som, max_mudo, assistido, botao, clicou)
  values (p_marca, v_par, p_visitante, p_sessao, p_video, left(p_pagina, 120), case when p_etapa between 0 and 99 then p_etapa end, v_dur,
          case when coalesce(p_mudo, false) then 0 else v_seg end, case when coalesce(p_mudo, false) then v_seg else 0 end,
          least(greatest(coalesce(p_assistido, 0), 0), v_dur * 20), coalesce(p_botao, false), coalesce(p_clicou, false))
  on conflict (marca, sessao) do nothing;
end $function$;
revoke all on function public.gf_vsl_progresso(text, text, text, text, text, text, int, numeric, numeric, boolean, numeric, boolean, boolean) from public;
grant execute on function public.gf_vsl_progresso(text, text, text, text, text, text, int, numeric, numeric, boolean, numeric, boolean, boolean) to anon, authenticated;

-- A leitura: por vídeo, a pessoa única é a unidade (o melhor play de cada visitante), como no vturb
-- "visualizações únicas". curva[s] = pessoas que chegaram ao segundo s; curva_som = só com som.
-- faixas = os marcos antigos (0/25/50/75/100% e botão) de rastreio_eventos, por etapa, para o período
-- anterior à curva fina.
create or replace function public.teeds_vsl_retencao(p_marca text, p_parceiro text, p_de date, p_ate date)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public'
as $function$
declare r_videos jsonb; r_faixas jsonb; r_ctx jsonb;
  v_ini timestamptz := (p_de::timestamp at time zone 'America/Sao_Paulo');
  v_fim timestamptz := ((p_ate + 1)::timestamp at time zone 'America/Sao_Paulo');
begin
  if not public.teeds_admin_pleno_da(p_marca) then raise exception 'Só o administrador geral vê a retenção da VSL'; end if;
  p_parceiro := coalesce(public.teeds_parceiro_forcado(p_marca), p_parceiro);
  with s as (
    select * from public.vsl_vistas
     where marca = p_marca and parceiro = p_parceiro and criado_em >= v_ini and criado_em < v_fim
  ), gente as (
    select q.visitante from (select distinct visitante from s) q where not public.rastreio_robo(p_marca, q.visitante)
  ), p as (  -- uma linha por pessoa e vídeo
    select s.video, s.visitante,
           max(greatest(s.max_som, s.max_mudo)) as g, max(s.max_som) as som, bool_or(s.botao) as botao, bool_or(s.clicou) as clicou,
           sum(s.assistido) as assistido, count(*) as plays, max(s.duracao) as duracao, min(s.etapa) as etapa, min(s.criado_em) as em,
           coalesce(nullif(rv.dispositivo, ''), 'outro') as disp, coalesce(nullif(rv.u_canal, ''), 'direto') as canal, coalesce(rv.u_conteudo, '') as conteudo
      from s join gente using (visitante)
      left join public.rastreio_visitantes rv on rv.marca = p_marca and rv.visitante = s.visitante
     group by s.video, s.visitante, rv.dispositivo, rv.u_canal, rv.u_conteudo
  ), vid as (
    select video, max(duracao) as duracao, min(etapa) as etapa, count(*) as pessoas, sum(plays) as plays,
           count(*) filter (where som > 0.5) as com_som, count(*) filter (where botao) as botao, count(*) filter (where clicou) as clicou,
           round(avg(g), 1) as media_seg, round(avg(assistido), 1) as media_tocado, min(em) as primeira, max(em) as ultima
      from p group by video
  ), seg as (
    select vid.video, x.s,
           (select count(*) from p where p.video = vid.video and p.g >= x.s) as todos,
           (select count(*) from p where p.video = vid.video and p.som >= x.s) as som,
           (select count(*) from p where p.video = vid.video and p.disp = 'celular' and p.g >= x.s) as cel,
           (select count(*) from p where p.video = vid.video and p.disp <> 'celular' and p.g >= x.s) as pc
      from vid cross join lateral generate_series(0, ceil(vid.duracao)::int) as x(s)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'video', vid.video, 'duracao', vid.duracao, 'etapa', vid.etapa, 'pessoas', vid.pessoas, 'plays', vid.plays,
      'com_som', vid.com_som, 'botao', vid.botao, 'clicou', vid.clicou, 'media_seg', vid.media_seg, 'media_tocado', vid.media_tocado,
      'primeira', vid.primeira, 'ultima', vid.ultima,
      'curva', (select jsonb_agg(todos order by s) from seg where seg.video = vid.video),
      'curva_som', (select jsonb_agg(som order by s) from seg where seg.video = vid.video),
      'curva_celular', (select jsonb_agg(cel order by s) from seg where seg.video = vid.video),
      'curva_computador', (select jsonb_agg(pc order by s) from seg where seg.video = vid.video),
      'por_aparelho', (select jsonb_agg(jsonb_build_object('nome', disp, 'pessoas', n, 'media_seg', m, 'botao', b, 'clicou', c) order by n desc)
                         from (select disp, count(*) n, round(avg(g), 1) m, count(*) filter (where botao) b, count(*) filter (where clicou) c
                                 from p where p.video = vid.video group by disp) a),
      'por_origem', (select jsonb_agg(jsonb_build_object('canal', canal, 'conteudo', conteudo, 'pessoas', n, 'media_seg', m, 'botao', b, 'clicou', c) order by n desc)
                       from (select canal, conteudo, count(*) n, round(avg(g), 1) m, count(*) filter (where botao) b, count(*) filter (where clicou) c
                               from p where p.video = vid.video group by canal, conteudo order by count(*) desc limit 20) o),
      'por_dia', (select jsonb_agg(jsonb_build_object('dia', dia, 'pessoas', n, 'media_seg', m) order by dia)
                    from (select (em at time zone 'America/Sao_Paulo')::date dia, count(*) n, round(avg(g), 1) m
                            from p where p.video = vid.video group by 1) d)
    ) order by vid.etapa nulls last, vid.video), '[]'::jsonb) into r_videos from vid;

  -- os marcos antigos, por etapa (pessoas únicas, sem robô)
  with e as (
    select visitante, evento, detalhe from public.rastreio_eventos
     where marca = p_marca and parceiro = p_parceiro and pagina like '/' || p_parceiro || '/trafego%'
       and evento in ('quiz-video-progresso', 'quiz-video-botao', 'quiz-concluiu', 'quiz-aprovado')
       and criado_em >= v_ini and criado_em < v_fim
  ), g as (
    select q.visitante from (select distinct visitante from e) q where not public.rastreio_robo(p_marca, q.visitante)
  ), x as (select e.* from e join g using (visitante))
  select coalesce(jsonb_object_agg(etapa, faixa), '{}'::jsonb) into r_faixas from (
    select detalhe->>'etapa' as etapa, jsonb_build_object(
        'p0', count(distinct visitante) filter (where evento = 'quiz-video-progresso' and (detalhe->>'pct') = '0'),
        'p25', count(distinct visitante) filter (where evento = 'quiz-video-progresso' and (detalhe->>'pct') = '25'),
        'p50', count(distinct visitante) filter (where evento = 'quiz-video-progresso' and (detalhe->>'pct') = '50'),
        'p75', count(distinct visitante) filter (where evento = 'quiz-video-progresso' and (detalhe->>'pct') = '75'),
        'p100', count(distinct visitante) filter (where evento = 'quiz-video-progresso' and (detalhe->>'pct') = '100'),
        'som', count(distinct visitante) filter (where evento = 'quiz-video-progresso' and (detalhe->>'pct') = '0' and coalesce(detalhe->>'mudo', 'false') <> 'true'),
        'botao', count(distinct visitante) filter (where evento = 'quiz-video-botao')) as faixa
      from x where detalhe ? 'etapa' and evento in ('quiz-video-progresso', 'quiz-video-botao')
     group by detalhe->>'etapa') t;

  -- o contexto: quantos chegaram na página, foram aprovados e clicaram no botão final
  with e as (
    select visitante, evento from public.rastreio_eventos
     where marca = p_marca and parceiro = p_parceiro and pagina like '/' || p_parceiro || '/trafego%'
       and evento in ('entrada', 'quiz-comecou', 'quiz-aprovado', 'quiz-concluiu') and criado_em >= v_ini and criado_em < v_fim
  ), g as (
    select q.visitante from (select distinct visitante from e) q where not public.rastreio_robo(p_marca, q.visitante)
  )
  select jsonb_build_object(
      'chegaram', count(distinct e.visitante) filter (where evento = 'entrada'),
      'comecaram', count(distinct e.visitante) filter (where evento = 'quiz-comecou'),
      'aprovados', count(distinct e.visitante) filter (where evento = 'quiz-aprovado'),
      'concluiram', count(distinct e.visitante) filter (where evento = 'quiz-concluiu')) into r_ctx
    from e join g using (visitante);

  return jsonb_build_object('videos', r_videos, 'faixas', r_faixas, 'contexto', r_ctx,
    'desde', (select min(criado_em) from public.vsl_vistas where marca = p_marca and parceiro = p_parceiro));
end $function$;
revoke all on function public.teeds_vsl_retencao(text, text, date, date) from public, anon;
grant execute on function public.teeds_vsl_retencao(text, text, date, date) to authenticated;
