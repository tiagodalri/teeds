-- Funil (Admin › Funil): as pessoas por trás dos números do funil de CADASTRO (webinário do Naor)
--
-- Pedido do Tiago (09/12/2026): a mesma lista de pessoas que o funil do Victor ganhou, agora no do Naor.
-- Uma linha por lead que deixou os dados (leads_capturados), com a hora de cada passo: cadastro,
-- questionário, conta na plataforma, aula e acesso liberado. Mesmos recortes de teeds_meta_funil, para a
-- lista bater com os números da tela.

create or replace function public.teeds_funil_pessoas_cadastro(p_marca text, p_parceiro text, p_de date, p_ate date)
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
  with l0 as (
    select l.*, public.rastreio_anuncio_do_lead(p_marca, l.id, l.email_normalizado, coalesce(l.inscricao_recebida_em, l.convertido_em), l.origem, l.meio, l.pagina, l.conteudo) as anuncio
      from public.leads_capturados l
     where l.marca = p_marca
       and (l.parceiro = p_parceiro or l.pagina ilike '%/' || p_parceiro || '/%')
       and (l.inscricao_recebida_em at time zone 'America/Sao_Paulo')::date between p_de and p_ate
  ), x as (
    select l0.id, l0.nome, l0.email, l0.telefone, l0.telefone_normalizado, l0.origem, l0.meio, l0.campanha, l0.conteudo, l0.pagina,
           l0.temperatura, l0.pontuacao, l0.ex_cliente, l0.produtos_anteriores, l0.visitas, l0.tempo_na_pagina,
           l0.inscricao_recebida_em, l0.questionario_em, l0.anuncio,
           (l0.anuncio is not null and public.rastreio_anuncio_do_parceiro(p_marca, p_parceiro, l0.anuncio)) as de_anuncio,
           c.user_id, c.status_acesso, c.criado_em conta_em, c.acesso_inicio, c.plano_id, c.visto_em, c.total_acessos,
           exists (select 1 from public.lancamento_push p where p.marca = p_marca and lower(p.email) = l0.email_normalizado) as notif,
           (select min(pr.minuto) from public.lancamento_presencas pr where pr.marca = p_marca and pr.user_id = c.user_id) as aula_em
      from l0
      left join public.clientes c on c.marca = p_marca and lower(c.email) = l0.email_normalizado
  )
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'k', x.id,
      -- telefone sem o 55 (10 ou 11 dígitos) ganha o código do Brasil, para a tela formatar e o link do WhatsApp abrir
      'tel', (select case when length(t.tel_limpo) in (10, 11) then '55' || t.tel_limpo else nullif(t.tel_limpo, '') end
                from (select regexp_replace(coalesce(x.telefone_normalizado, x.telefone, ''), '\D', '', 'g') tel_limpo) t),
      'nome', nullif(x.nome, ''), 'email', nullif(x.email, ''), 'uid', x.user_id,
      'an', case when x.de_anuncio then x.anuncio end,
      'an_nome', case when x.de_anuncio then an.dados->>'nome' end,
      'conj', case when x.de_anuncio then cj.dados->>'nome' end,
      'camp', case when x.de_anuncio then coalesce(cp.dados->>'nome', x.campanha) else x.campanha end,
      'origem', nullif(lower(coalesce(x.origem, '')), ''), 'meio', nullif(lower(coalesce(x.meio, '')), ''), 'conteudo', x.conteudo,
      'pagina', nullif(split_part(regexp_replace(coalesce(x.pagina, ''), '^https?://[^/]+', ''), '?', 1), ''),
      'temp', x.temperatura, 'pontos', x.pontuacao, 'ex', x.ex_cliente, 'produtos', to_jsonb(x.produtos_anteriores),
      'visitas', x.visitas, 'plano', x.plano_id, 'visto', x.visto_em, 'acessos', x.total_acessos, 'notif', nullif(x.notif, false),
      't', jsonb_strip_nulls(jsonb_build_object(
        'cadastro', x.inscricao_recebida_em, 'questionario', x.questionario_em, 'contaGf', x.conta_em, 'aula', x.aula_em,
        'liberado', case when x.status_acesso = 'ativo' then coalesce(x.acesso_inicio, x.conta_em, x.inscricao_recebida_em) end)),
      'ult', greatest(x.inscricao_recebida_em, x.questionario_em, x.conta_em, x.aula_em, x.visto_em))) order by x.inscricao_recebida_em desc), '[]'::jsonb)
    into v
    from x
    left join lateral (select e.dados from public.meta_ponte_entidade e where e.tipo = 'anuncio' and e.id = x.anuncio limit 1) an on true
    left join lateral (select e.dados from public.meta_ponte_entidade e where e.tipo = 'conjunto' and e.id = an.dados->>'conjuntoId' limit 1) cj on true
    left join lateral (select e.dados from public.meta_ponte_entidade e where e.tipo = 'campanha' and e.id = an.dados->>'campanhaId' limit 1) cp on true;
  return v;
end $$;
revoke all on function public.teeds_funil_pessoas_cadastro(text, text, date, date) from public, anon;
grant execute on function public.teeds_funil_pessoas_cadastro(text, text, date, date) to authenticated;
