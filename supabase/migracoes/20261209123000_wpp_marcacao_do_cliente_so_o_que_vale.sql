-- A ficha do cliente (Admin › Clientes › Como entrou) não mostra o depósito que foi tirado da soma
-- na conferência dos comprovantes (print de teste, extrato antigo): só o que vale.
create or replace function public.teeds_marcacao_do_cliente(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare m public.wpp_marcacoes%rowtype; forcado text;
begin
  select * into m from public.wpp_marcacoes where user_id = p_user_id order by ativado_em desc nulls last limit 1;
  if not found then return null; end if;
  if not public.funil_sou_da_equipe(m.marca) then return null; end if;
  forcado := public.teeds_parceiro_forcado(m.marca);
  if forcado is not null and forcado is distinct from m.parceiro then return null; end if;
  return jsonb_build_object(
    'canal', m.canal, 'parceiro', m.parceiro,
    'campanha_id', m.campanha_id, 'campanha', m.campanha_nome,
    'conjunto', m.conjunto_nome, 'anuncio_id', m.anuncio_id, 'anuncio', m.anuncio_nome,
    'primeira_msg_em', m.primeira_msg_em, 'ativado_em', m.ativado_em, 'conta_nova', m.conta_nova,
    'deposito_usd', case when m.deposito_conta then m.deposito_usd end,
    'deposito_valor', case when m.deposito_conta then m.deposito_valor end,
    'deposito_moeda', case when m.deposito_conta then m.deposito_moeda end,
    'deposito_tipo', case when m.deposito_conta then m.deposito_tipo end,
    'deposito_em', case when m.deposito_conta then m.deposito_em end,
    'deposito_conta', m.deposito_conta, 'deposito_nota', m.deposito_nota);
end $$;
