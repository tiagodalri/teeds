-- Funil (Admin › Funil): as pessoas por trás de cada número
--
-- Pedido do Tiago (09/12/2026): "assim como transformamos a parte do depósito em clicável… fazer o mesmo
-- com todas essas outras métricas… clicar e ver a lista dos leads, quem chegou até qual etapa, nome,
-- e-mail, telefone, todos os dados pertinentes".
--
-- Uma linha por pessoa do funil de quiz + WhatsApp, com a hora em que passou por cada passo:
--   visitante   quem chegou na /<parceiro>/trafego (rastreio_eventos), sem robô: anônimo, com anúncio e aparelho
--   lead        quem começou a conversa no WhatsApp (wpp_funil + wpp_atendimento): telefone, nome, e-mail
-- As duas pontas se juntam pelo visitante que a 1ª mensagem do WhatsApp carrega. Quem viu ou clicou no
-- anúncio não aparece: a Meta não informa a identidade.
-- Mesmos recortes de teeds_funil_quiz e teeds_funil_whatsapp, para a lista bater com os números da tela.

-- O nome que o contato usa no WhatsApp (perfil), copiado do NicoChat pela ronda da ponte: serve de nome do
-- lead enquanto ele não informa o nome completo.
create table if not exists public.wpp_nomes (
  telefone      text primary key,
  user_ns       text,
  nome          text,
  atualizado_em timestamptz not null default now()
);
alter table public.wpp_nomes enable row level security;
revoke all on public.wpp_nomes from anon, authenticated;

create or replace function public.teeds_funil_pessoas(p_marca text, p_parceiro text, p_de date, p_ate date)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare v jsonb; de timestamptz; ate timestamptz;
begin
  if not public.teeds_admin_pleno_da(p_marca) then raise exception 'Só o administrador geral vê as pessoas do funil'; end if;
  p_parceiro := coalesce(public.teeds_parceiro_forcado(p_marca), p_parceiro);
  de := p_de::timestamp at time zone 'America/Sao_Paulo';
  ate := (p_ate + 1)::timestamp at time zone 'America/Sao_Paulo';
  with ev as (
    select e.visitante, e.evento, e.detalhe, e.conteudo, e.criado_em
      from public.rastreio_eventos e
     where e.marca = p_marca and e.parceiro = p_parceiro
       and e.pagina like '/' || p_parceiro || '/trafego%'
       and e.evento in ('entrada', 'quiz-comecou', 'quiz-aprovado', 'quiz-video-progresso', 'quiz-video-botao', 'quiz-concluiu')
       and e.criado_em >= de and e.criado_em < ate
  ), gente as (
    select q.visitante from (select distinct visitante from ev) q where not public.rastreio_robo(p_marca, q.visitante)
  ), vis as (
    select e.visitante,
           min(e.criado_em) filter (where e.evento = 'entrada') chegou_em,
           min(e.criado_em) filter (where e.evento = 'quiz-comecou') comecou_em,
           min(e.criado_em) filter (where e.evento = 'quiz-aprovado') aprovado_em,
           min(e.criado_em) filter (where e.evento = 'quiz-video-progresso' and e.detalhe->>'etapa' = '15') vsl_em,
           max(coalesce(nullif(e.detalhe->>'pct', '')::numeric, 0)) filter (where e.evento = 'quiz-video-progresso' and e.detalhe->>'etapa' = '15') vsl_pct,
           min(e.criado_em) filter (where e.evento = 'quiz-video-botao' and e.detalhe->>'etapa' = '15') botao_em,
           min(e.criado_em) filter (where e.evento = 'quiz-concluiu') clicou_em,
           (array_agg(e.conteudo order by e.criado_em) filter (where e.conteudo is not null))[1] anuncio,
           max(e.criado_em) ultimo_em
      from ev e join gente g on g.visitante = e.visitante
     group by e.visitante
  ), wpp as (
    select f.telefone, f.user_ns, f.visitante, f.anuncio, f.variante, f.primeira_msg, f.primeira_msg_em, f.etapa1_em, f.etapa2_em,
           f.lembrete_2h_em, f.lembrete_20h_em, f.msgs_recebidas, f.msgs_enviadas, f.msgs_equipe, f.ultima_msg_em,
           a.nome_informado, a.email_informado, a.email a_email, a.email_em, a.print_em, a.print_aprovado_em, a.credenciais_em, a.etapa3_em, a.user_id
      from public.wpp_funil f
      left join public.wpp_atendimento a on a.telefone = f.telefone
     where f.marca = p_marca and f.parceiro = p_parceiro
       and coalesce(f.etapa1_em, f.primeira_msg_em) >= de and coalesce(f.etapa1_em, f.primeira_msg_em) < ate
       and not exists (select 1 from public.wpp_atendimento t where t.telefone = f.telefone and t.teste_sem_conta)
  ), junto as (
    select coalesce(w.telefone, vis.visitante) chave, coalesce(vis.visitante, w.visitante) visitante, w.telefone,
           coalesce(nullif(w.nome_informado, ''), nullif(cl.nome, ''), nullif(cp.nome_whatsapp, ''), nullif(nm.nome, '')) nome, nm.nome nome_wpp,
           coalesce(nullif(w.email_informado, ''), nullif(w.a_email, ''), nullif(cl.email, '')) email,
           coalesce(w.user_id, m.user_id) user_id,
           coalesce(w.anuncio, vis.anuncio) anuncio,
           vis.chegou_em, vis.comecou_em, vis.aprovado_em, vis.vsl_em, vis.vsl_pct, vis.botao_em, vis.clicou_em,
           w.primeira_msg_em, w.etapa1_em, w.etapa2_em, w.print_em, w.print_aprovado_em, w.email_em, w.credenciais_em, w.etapa3_em,
           w.msgs_recebidas, w.msgs_enviadas, w.msgs_equipe,
           greatest(vis.ultimo_em, w.ultima_msg_em, w.etapa3_em, w.credenciais_em, w.print_em, w.etapa2_em, w.primeira_msg_em) ultimo_em,
           case when m.deposito_conta then m.deposito_usd end deposito_usd,
           m.campanha_nome, m.conjunto_nome, m.anuncio_nome
      from vis
      full join wpp w on w.visitante = vis.visitante
      left join public.wpp_marcacoes m on m.telefone = w.telefone
      left join public.wpp_nomes nm on nm.telefone = w.telefone
      left join lateral (select k.nome, k.email from public.clientes k where k.user_id = coalesce(w.user_id, m.user_id) order by (k.marca = p_marca) desc limit 1) cl on true
      left join lateral (select c.nome_whatsapp from public.wpp_comprovantes c where c.telefone = w.telefone and c.nome_whatsapp is not null order by c.recebido_em desc limit 1) cp on true
  )
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'k', j.chave, 'vis', j.visitante, 'tel', j.telefone, 'nome', j.nome, 'nome_wpp', j.nome_wpp, 'email', j.email, 'uid', j.user_id,
      'an', j.anuncio,
      'an_nome', coalesce(j.anuncio_nome, an.dados->>'nome'),
      'conj', coalesce(j.conjunto_nome, cj.dados->>'nome'),
      'camp', coalesce(j.campanha_nome, cp2.dados->>'nome'),
      'disp', rv.dispositivo, 'nav', rv.navegador, 'canal', rv.p_canal, 'visitas', rv.visitas,
      't', jsonb_strip_nulls(jsonb_build_object(
        'chegou', j.chegou_em, 'comecou', j.comecou_em, 'aprovado', j.aprovado_em, 'vsl', j.vsl_em, 'botao', j.botao_em, 'clicou', j.clicou_em,
        'conversa', coalesce(j.etapa1_em, j.primeira_msg_em), 'conta', j.etapa2_em, 'print', j.print_em, 'print_ok', j.print_aprovado_em,
        'email', j.email_em, 'acesso', j.credenciais_em, 'boasvindas', j.etapa3_em)),
      'vsl_pct', j.vsl_pct, 'dep', j.deposito_usd,
      'm_in', j.msgs_recebidas, 'm_out', j.msgs_enviadas, 'm_eq', j.msgs_equipe,
      'ult', j.ultimo_em)) order by j.ultimo_em desc nulls last), '[]'::jsonb)
    into v
    from junto j
    left join public.rastreio_visitantes rv on rv.marca = p_marca and rv.visitante = j.visitante
    left join lateral (select e.dados from public.meta_ponte_entidade e where e.tipo = 'anuncio' and e.id = j.anuncio limit 1) an on true
    left join lateral (select e.dados from public.meta_ponte_entidade e where e.tipo = 'conjunto' and e.id = an.dados->>'conjuntoId' limit 1) cj on true
    left join lateral (select e.dados from public.meta_ponte_entidade e where e.tipo = 'campanha' and e.id = an.dados->>'campanhaId' limit 1) cp2 on true;
  return v;
end $$;
revoke all on function public.teeds_funil_pessoas(text, text, date, date) from public, anon;
grant execute on function public.teeds_funil_pessoas(text, text, date, date) to authenticated;

-- O detalhe de UMA pessoa: as respostas do quiz, a 1ª mensagem no WhatsApp e os comprovantes que mandou.
create or replace function public.teeds_funil_pessoa(p_marca text, p_parceiro text, p_visitante text, p_telefone text)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare v jsonb;
begin
  if not public.teeds_admin_pleno_da(p_marca) then raise exception 'Só o administrador geral vê as pessoas do funil'; end if;
  p_parceiro := coalesce(public.teeds_parceiro_forcado(p_marca), p_parceiro);
  select jsonb_build_object(
    'respostas', coalesce((
      select jsonb_agg(jsonb_build_object('etapa', r.etapa, 'pergunta', r.pergunta, 'resposta', r.resposta) order by r.etapa)
        from (select distinct on ((e.detalhe->>'etapa')::int) (e.detalhe->>'etapa')::int etapa, e.detalhe->>'pergunta' pergunta, e.detalhe->>'resposta' resposta
                from public.rastreio_eventos e
               where p_visitante is not null and e.marca = p_marca and e.parceiro = p_parceiro and e.visitante = p_visitante
                 and e.evento = 'quiz-resposta' and (e.detalhe->>'etapa') ~ '^[0-9]+$'
               order by (e.detalhe->>'etapa')::int, e.criado_em desc) r), '[]'::jsonb),
    'visitante', (select jsonb_build_object('primeira_em', rv.primeira_em, 'ultima_em', rv.ultima_em, 'visitas', rv.visitas, 'dispositivo', rv.dispositivo,
                                           'navegador', rv.navegador, 'canal', rv.p_canal)
                    from public.rastreio_visitantes rv where p_visitante is not null and rv.marca = p_marca and rv.visitante = p_visitante),
    'primeira_msg', (select f.primeira_msg from public.wpp_funil f where p_telefone is not null and f.telefone = p_telefone and f.marca = p_marca and f.parceiro = p_parceiro),
    'lembretes', (select jsonb_build_object('h2', f.lembrete_2h_em, 'h20', f.lembrete_20h_em) from public.wpp_funil f
                   where p_telefone is not null and f.telefone = p_telefone and f.marca = p_marca and f.parceiro = p_parceiro),
    'comprovantes', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'caminho', c.caminho, 'mime', c.mime, 'situacao', c.situacao, 'recebido_em', c.recebido_em,
                                          'valor', c.veredito->'valor', 'moeda', c.veredito->>'moeda', 'motivo', c.veredito->>'motivo') order by c.recebido_em desc)
        from public.wpp_comprovantes c
       where p_telefone is not null and c.telefone = p_telefone and c.marca = p_marca and c.parceiro = p_parceiro), '[]'::jsonb)
  ) into v;
  return v;
end $$;
revoke all on function public.teeds_funil_pessoa(text, text, text, text) from public, anon;
grant execute on function public.teeds_funil_pessoa(text, text, text, text) to authenticated;
