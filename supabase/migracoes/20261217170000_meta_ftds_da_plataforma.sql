-- 17/12/2026, etapa 2 do FTD para a Meta (Naor). Tiago: "pode ter, sim, essa etapa 2... só tem que tomar cuidado para a gente
-- não se enganar nas métricas, porque eu preciso saber isoladamente o resultado que aquela campanha em específico gerou...
-- não passar esses dados de cadastros por fora para o Facebook, para ele não contabilizar como resultado daquelas campanhas".
--
-- Quem fez o 1º depósito real na plataforma nos últimos 7 dias (a Meta só aceita até 7 dias) e CHEGOU POR ANÚNCIO: o 1º toque
-- rastreado é anuncio-meta, ou o cadastro veio com utm_source=meta e utm_medium=pago. Quem veio do Instagram, Google, link,
-- direto ou sem rastro fica de fora. Também ficam de fora: quem já tem o FTD do WhatsApp (o print aprovado vai pelo outro
-- caminho), contas da equipe (administradores) e contas de teste. A nicochat-marcos lê esta lista e manda a Compra.
-- Só o servidor chama (service_role).

create or replace function public.meta_ftds_da_plataforma(p_parceiro text)
returns table (user_id uuid, email text, telefone text, nome text, deposito_em timestamptz, valor numeric, moeda text,
               canal text, campanha text, anuncio text, visitante text)
language sql stable security definer set search_path = public as $$
  with prim as (
    select m.user_id, min(m.ocorrida_em) as em,
           (array_agg(m.valor order by m.ocorrida_em))[1] as valor,
           (array_agg(m.moeda order by m.ocorrida_em))[1] as moeda
    from movimentacoes_deriv m
    where m.marca = 'globalfly' and coalesce(m.demo, false) = false and m.tipo = 'deposit' and m.valor > 0
    group by m.user_id
  )
  select c.user_id, lower(btrim(c.email)), c.telefone, c.nome, p.em, p.valor, p.moeda,
         case when v.p_canal = 'anuncio-meta' then 'anuncio-meta' else 'cadastro-pago' end,
         coalesce(nullif(v.p_campanha, ''), nullif(l.campanha, '')),
         coalesce(nullif(v.p_conteudo, ''), nullif(l.conteudo, '')),
         v.visitante
  from prim p
  join clientes c on c.user_id = p.user_id and c.marca = 'globalfly' and c.parceiro = p_parceiro
  left join lateral (
    select r.visitante, r.p_canal, r.p_campanha, r.p_conteudo from rastreio_visitantes r
    where r.marca = 'globalfly' and r.email_normalizado = lower(btrim(c.email))
    order by r.primeira_em asc nulls last limit 1
  ) v on true
  left join leads_capturados l on l.marca = 'globalfly' and l.email_normalizado = lower(btrim(c.email))
  where p.em > now() - interval '7 days'
    and (v.p_canal = 'anuncio-meta' or (v.p_canal is null and l.origem = 'meta' and l.meio = 'pago'))
    and not exists (select 1 from administradores a where a.user_id = c.user_id)
    and not exists (select 1 from wpp_atendimento a where a.user_id = c.user_id and (a.print_aprovado_em is not null or a.teste_sem_conta))
$$;

revoke all on function public.meta_ftds_da_plataforma(text) from public, anon, authenticated;
grant execute on function public.meta_ftds_da_plataforma(text) to service_role;
