-- 03/12/2026 (Tiago: "Sim, ligue"): o editor de funis passa a ler os números reais do quiz da
-- /<parceiro>/trafego, que o QuizDoTrafego.tsx já grava em rastreio_eventos. Pessoas únicas por passo,
-- no período, sem robô (rastreio_robo). A VSL é o vídeo da etapa 15 (aprovado): no /v é a VSL única,
-- no /n é o 3º vídeo.
--   quiz_chegaram   entrada na /<p>/trafego
--   quiz_comecaram  quiz-comecou
--   quiz_aprovados  quiz-aprovado
--   vsl_assistiram  quiz-video-progresso da etapa 15 (o 0% é gravado quando o vídeo começa)
--   vsl_metade      quiz-video-progresso da etapa 15 com pct >= 50
--   vsl_botao       quiz-video-botao da etapa 15 (o botão verde apareceu)
--   quiz_concluiram quiz-concluiu (clicou no botão verde: WhatsApp no /v, planos onde não há WhatsApp)
create or replace function public.teeds_funil_quiz(p_marca text, p_parceiro text, p_de date, p_ate date)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public'
as $function$
declare v jsonb;
begin
  if not public.teeds_admin_pleno_da(p_marca) then raise exception 'Só o administrador geral vê os números do quiz'; end if;
  p_parceiro := coalesce(public.teeds_parceiro_forcado(p_marca), p_parceiro);
  with e as (
    select visitante, evento, detalhe
      from public.rastreio_eventos
     where marca = p_marca and parceiro = p_parceiro
       and pagina like '/' || p_parceiro || '/trafego%'
       and evento in ('entrada', 'quiz-comecou', 'quiz-aprovado', 'quiz-video-progresso', 'quiz-video-botao', 'quiz-concluiu')
       and criado_em >= (p_de::timestamp at time zone 'America/Sao_Paulo')
       and criado_em < ((p_ate + 1)::timestamp at time zone 'America/Sao_Paulo')
  ), gente as (
    select q.visitante from (select distinct visitante from e) q where not public.rastreio_robo(p_marca, q.visitante)
  ), x as (
    select e.* from e join gente g on g.visitante = e.visitante
  )
  select jsonb_build_object(
    'quiz_chegaram',   count(distinct visitante) filter (where evento = 'entrada'),
    'quiz_comecaram',  count(distinct visitante) filter (where evento = 'quiz-comecou'),
    'quiz_aprovados',  count(distinct visitante) filter (where evento = 'quiz-aprovado'),
    'vsl_assistiram',  count(distinct visitante) filter (where evento = 'quiz-video-progresso' and detalhe->>'etapa' = '15'),
    'vsl_metade',      count(distinct visitante) filter (where evento = 'quiz-video-progresso' and detalhe->>'etapa' = '15'
                                                          and coalesce(nullif(detalhe->>'pct', '')::numeric, 0) >= 50),
    'vsl_botao',       count(distinct visitante) filter (where evento = 'quiz-video-botao' and detalhe->>'etapa' = '15'),
    'quiz_concluiram', count(distinct visitante) filter (where evento = 'quiz-concluiu'))
    into v from x;
  return v;
end $function$;

revoke all on function public.teeds_funil_quiz(text, text, date, date) from public, anon;
grant execute on function public.teeds_funil_quiz(text, text, date, date) to authenticated;
