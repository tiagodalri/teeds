-- 04/12/2026 (Tiago: "revise e garanta que esteja tudo perfeito, dados coerentes"): revisão da retenção da VSL.
-- Gravação (gf_vsl_progresso):
--  - aceita p_som e p_mudo_seg juntos (o player novo manda os dois em todo envio; o antigo, p_seg + p_mudo);
--  - só grava visitante que existe em rastreio_visitantes (a página registra a entrada antes do play);
--  - o progresso não passa do tempo real desde o play (+5 s): ninguém cria uma vista "inteira" numa chamada;
--  - duração até 1 h; sem a trava de 1,5 s (que descartava o último ponto): a linha só muda quando algo cresce;
--  - índice (marca, criado_em) para o limite geral.
-- Leitura (teeds_vsl_retencao):
--  - duração = mediana das linhas do vídeo (uma chamada com duração falsa não estica o eixo) e g limitado a ela;
--  - curva por histograma (contagem por segundo + soma acumulada), até floor(duração): sem o tombo a 0% no fim;
--  - curva_som só conta quem ouviu (som >= 0,5 s): sem o tombo falso no segundo 0;
--  - computador = só 'computador' (tablet e outro ficam fora da linha, como na tabela);
--  - 'chegaram' por etapa (quiz-video da 9 e da 12, quiz-aprovado da 15) contado só desde o 1º play gravado,
--    para a taxa de play comparar o mesmo período.

create index if not exists vsl_vistas_marca_criado on public.vsl_vistas (marca, criado_em);

drop function if exists public.gf_vsl_progresso(text, text, text, text, text, text, int, numeric, numeric, boolean, numeric, boolean, boolean);
create or replace function public.gf_vsl_progresso(
  p_marca text, p_parceiro text, p_visitante text, p_sessao text, p_video text, p_pagina text, p_etapa int,
  p_duracao numeric, p_seg numeric default null, p_mudo boolean default false, p_assistido numeric default 0,
  p_botao boolean default false, p_clicou boolean default false, p_som numeric default null, p_mudo_seg numeric default null)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_par text; v_dur numeric; v_som numeric; v_mud numeric; v_ass numeric; v_ini timestamptz; v_teto numeric;
begin
  if coalesce(p_marca, '') not in ('globalfly', 'legacypro') or p_visitante !~ '^[a-zA-Z0-9]{8,40}$'
     or p_sessao !~ '^[a-zA-Z0-9]{8,40}$' or p_video !~ '^[a-z0-9][a-z0-9._-]{0,79}$' then return; end if;
  v_dur := round(least(greatest(coalesce(p_duracao, 0), 1), 3600), 2);
  -- o player novo manda os dois; o antigo manda um valor e diz se é do mudo
  v_som := coalesce(p_som, case when coalesce(p_mudo, false) then 0 else p_seg end, 0);
  v_mud := coalesce(p_mudo_seg, case when coalesce(p_mudo, false) then p_seg else 0 end, 0);
  v_ass := greatest(coalesce(p_assistido, 0), 0);
  select criado_em into v_ini from public.vsl_vistas where marca = p_marca and sessao = p_sessao and visitante = p_visitante;
  if found then
    v_teto := extract(epoch from (now() - v_ini)) + 5;
    update public.vsl_vistas set
        max_som = greatest(max_som, round(least(greatest(v_som, 0), v_dur, v_teto), 2)),
        max_mudo = greatest(max_mudo, round(least(greatest(v_mud, 0), v_dur, v_teto), 2)),
        assistido = greatest(assistido, least(v_ass, v_teto, v_dur * 20)),
        botao = botao or coalesce(p_botao, false),
        clicou = clicou or coalesce(p_clicou, false),
        atualizado_em = now()
      where marca = p_marca and sessao = p_sessao and visitante = p_visitante
        and (max_som < round(least(greatest(v_som, 0), v_dur, v_teto), 2) or max_mudo < round(least(greatest(v_mud, 0), v_dur, v_teto), 2)
             or assistido < least(v_ass, v_teto, v_dur * 20) or (coalesce(p_botao, false) and not botao) or (coalesce(p_clicou, false) and not clicou));
    return;
  end if;
  if not exists (select 1 from public.rastreio_visitantes r where r.marca = p_marca and r.visitante = p_visitante) then return; end if;
  if (select count(*) from public.vsl_vistas where marca = p_marca and visitante = p_visitante and criado_em > now() - interval '10 minutes') >= 30 then return; end if;
  if (select count(*) from public.vsl_vistas where marca = p_marca and criado_em > now() - interval '1 minute') >= 3000 then return; end if;
  v_par := public.teeds_parceiro_valido(p_marca, p_parceiro);
  -- o 1º envio sai logo depois do play: nada passa de 5 s
  insert into public.vsl_vistas (marca, parceiro, visitante, sessao, video, pagina, etapa, duracao, max_som, max_mudo, assistido, botao, clicou)
  values (p_marca, v_par, p_visitante, p_sessao, p_video, left(p_pagina, 120), case when p_etapa between 0 and 99 then p_etapa end, v_dur,
          round(least(greatest(v_som, 0), v_dur, 5), 2), round(least(greatest(v_mud, 0), v_dur, 5), 2), least(v_ass, 5), false, false)
  on conflict (marca, sessao) do nothing;
end $function$;
revoke all on function public.gf_vsl_progresso(text, text, text, text, text, text, int, numeric, numeric, boolean, numeric, boolean, boolean, numeric, numeric) from public;
grant execute on function public.gf_vsl_progresso(text, text, text, text, text, text, int, numeric, numeric, boolean, numeric, boolean, boolean, numeric, numeric) to anon, authenticated;

create or replace function public.teeds_vsl_retencao(p_marca text, p_parceiro text, p_de date, p_ate date)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public'
as $function$
declare r_videos jsonb; r_faixas jsonb; r_ctx jsonb; r_desde timestamptz;
  v_ini timestamptz := (p_de::timestamp at time zone 'America/Sao_Paulo');
  v_fim timestamptz := ((p_ate + 1)::timestamp at time zone 'America/Sao_Paulo');
  v_ini_fino timestamptz;
begin
  if not public.teeds_admin_pleno_da(p_marca) then raise exception 'Só o administrador geral vê a retenção da VSL'; end if;
  p_parceiro := coalesce(public.teeds_parceiro_forcado(p_marca), p_parceiro);
  select min(criado_em) into r_desde from public.vsl_vistas where marca = p_marca and parceiro = p_parceiro;
  v_ini_fino := greatest(v_ini, coalesce(r_desde, v_fim));

  with s as (
    select * from public.vsl_vistas
     where marca = p_marca and parceiro = p_parceiro and criado_em >= v_ini and criado_em < v_fim
  ), gente as (
    select q.visitante from (select distinct visitante from s) q where not public.rastreio_robo(p_marca, q.visitante)
  ), dur as (  -- a duração de cada vídeo: a mediana das linhas (uma linha falsa não muda nada)
    select video, percentile_disc(0.5) within group (order by duracao) as duracao from s group by video
  ), p as (  -- uma linha por pessoa e vídeo, o melhor play dela
    select s.video, s.visitante,
           least(max(greatest(s.max_som, s.max_mudo)), max(dur.duracao)) as g, least(max(s.max_som), max(dur.duracao)) as som,
           bool_or(s.botao) as botao, bool_or(s.clicou) as clicou,
           sum(s.assistido) as assistido, count(*) as plays, max(dur.duracao) as duracao, min(s.etapa) as etapa, min(s.criado_em) as em,
           coalesce(nullif(rv.dispositivo, ''), 'outro') as disp, coalesce(nullif(rv.u_canal, ''), 'direto') as canal, coalesce(rv.u_conteudo, '') as conteudo
      from s join gente using (visitante) join dur using (video)
      left join public.rastreio_visitantes rv on rv.marca = p_marca and rv.visitante = s.visitante
     group by s.video, s.visitante, rv.dispositivo, rv.u_canal, rv.u_conteudo
  ), vid as (
    select video, max(duracao) as duracao, min(etapa) as etapa, count(*) as pessoas, sum(plays) as plays,
           count(*) filter (where som >= 0.5) as com_som, count(*) filter (where botao) as botao, count(*) filter (where clicou) as clicou,
           round(avg(g), 1) as media_seg, round(avg(assistido), 1) as media_tocado, min(em) as primeira, max(em) as ultima
      from p group by video
  ), hist as (  -- quantas pessoas pararam em cada segundo (floor), por série
    select video, floor(g)::int as s,
           count(*) as todos,
           count(*) filter (where disp = 'celular') as cel,
           count(*) filter (where disp = 'computador') as pc
      from p group by video, floor(g)::int
  ), hist_som as (
    select video, floor(som)::int as s, count(*) as som from p where som >= 0.5 group by video, floor(som)::int
  ), seg as (  -- curva[s] = pessoas com g >= s = soma do histograma de s até o fim
    select vid.video, x.s,
           sum(coalesce(h.todos, 0)) over w as todos, sum(coalesce(hs.som, 0)) over w as som,
           sum(coalesce(h.cel, 0)) over w as cel, sum(coalesce(h.pc, 0)) over w as pc
      from vid cross join lateral generate_series(0, floor(vid.duracao)::int) as x(s)
      left join hist h on h.video = vid.video and h.s = x.s
      left join hist_som hs on hs.video = vid.video and hs.s = x.s
    window w as (partition by vid.video order by x.s desc rows between unbounded preceding and current row)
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

  -- os marcos antigos, por etapa (pessoas únicas, sem robô), no período todo
  with e as (
    select visitante, evento, detalhe from public.rastreio_eventos
     where marca = p_marca and parceiro = p_parceiro and pagina like '/' || p_parceiro || '/trafego%'
       and evento in ('quiz-video-progresso', 'quiz-video-botao')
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
      from x where detalhe ? 'etapa'
     group by detalhe->>'etapa') t;

  -- quantos chegaram a cada vídeo, só no trecho do período que já tem curva fina (a taxa de play compara o mesmo tempo)
  with e as (
    select visitante, evento, detalhe from public.rastreio_eventos
     where marca = p_marca and parceiro = p_parceiro and pagina like '/' || p_parceiro || '/trafego%'
       and evento in ('quiz-video', 'quiz-aprovado') and criado_em >= v_ini_fino and criado_em < v_fim
  ), g as (
    select q.visitante from (select distinct visitante from e) q where not public.rastreio_robo(p_marca, q.visitante)
  ), x as (select e.* from e join g using (visitante))
  select jsonb_build_object(
      '9', count(distinct visitante) filter (where evento = 'quiz-video' and detalhe->>'etapa' = '9'),
      '12', count(distinct visitante) filter (where evento = 'quiz-video' and detalhe->>'etapa' = '12'),
      '15', count(distinct visitante) filter (where evento = 'quiz-aprovado')) into r_ctx from x;

  return jsonb_build_object('videos', r_videos, 'faixas', r_faixas, 'chegaram', r_ctx, 'desde', r_desde);
end $function$;
revoke all on function public.teeds_vsl_retencao(text, text, date, date) from public, anon;
grant execute on function public.teeds_vsl_retencao(text, text, date, date) to authenticated;
