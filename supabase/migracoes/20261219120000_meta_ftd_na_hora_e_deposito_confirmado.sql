-- 19/12/2026, pedido do Naor (repassado pelo Tiago: "pode resolver o resto").
--
-- 1) Compra na hora: assim que o depósito do print é anotado em wpp_marcacoes (deposito_em, junto com o valor em US$), o banco
--    chama a nicochat-marcos { acao:'ftd', telefone }, que manda a Compra desse lead sem esperar a verificação de 15 min.
--    Gatilho depois de gravar (a chamada sai pelo pg_net, fora da transação, e não segura o atendimento).
--
-- 2) DepositoConfirmado: quem já teve a Compra do WhatsApp enviada e, depois, conectou a Deriv na GlobalFly e teve o 1º
--    depósito real lido pela plataforma (movimentacoes_deriv, nos últimos 7 dias, o prazo da Meta). A nicochat-marcos manda
--    um evento personalizado com o valor real; NÃO é outra Compra. Só o servidor chama (service_role).

create or replace function public.wpp_ftd_na_hora() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.deposito_em is not null and (tg_op = 'INSERT' or old.deposito_em is null) and coalesce(new.teste, false) = false
     and new.telefone ~ '^\d{10,15}$' then
    perform public.wpp_chamar_marcos(jsonb_build_object('acao', 'ftd', 'telefone', new.telefone));
  end if;
  return null;
exception when others then
  return null;                                   -- nunca atrapalha a gravação da marcação
end $$;

drop trigger if exists wpp_ftd_na_hora on public.wpp_marcacoes;
create trigger wpp_ftd_na_hora after insert or update of deposito_em on public.wpp_marcacoes
  for each row execute function public.wpp_ftd_na_hora();

create or replace function public.meta_depositos_confirmados(p_parceiro text)
returns table (user_id uuid, telefone text, email text, nome text, visitante text, deposito_em timestamptz, valor numeric, moeda text)
language sql stable security definer set search_path = public as $$
  with prim as (
    select m.user_id, min(m.ocorrida_em) as em,
           (array_agg(m.valor order by m.ocorrida_em))[1] as valor,
           (array_agg(m.moeda order by m.ocorrida_em))[1] as moeda
    from movimentacoes_deriv m
    where m.marca = 'globalfly' and coalesce(m.demo, false) = false and m.tipo = 'deposit' and m.valor > 0
    group by m.user_id
  )
  select a.user_id, a.telefone, lower(btrim(coalesce(nullif(c.email, ''), a.email, a.email_informado))), coalesce(c.nome, a.nome_informado),
         f.visitante, p.em, p.valor, p.moeda
  from wpp_atendimento a
  join prim p on p.user_id = a.user_id
  left join clientes c on c.user_id = a.user_id
  left join wpp_funil f on f.telefone = a.telefone
  where a.parceiro = p_parceiro and a.user_id is not null and a.print_aprovado_em is not null and coalesce(a.teste_sem_conta, false) = false
    and p.em > now() - interval '7 days'
    and exists (select 1 from meta_conversoes mc where mc.marca = 'globalfly' and mc.parceiro = p_parceiro
                and mc.event_id = 'Purchase-ftd-' || a.telefone and mc.situacao = 'enviado')
    and not exists (select 1 from meta_conversoes mc where mc.marca = 'globalfly' and mc.parceiro = p_parceiro
                and mc.event_id = 'DepositoConfirmado-u-' || a.user_id::text)
$$;

revoke all on function public.meta_depositos_confirmados(text) from public, anon, authenticated;
grant execute on function public.meta_depositos_confirmados(text) to service_role;
revoke all on function public.wpp_ftd_na_hora() from public, anon, authenticated;
