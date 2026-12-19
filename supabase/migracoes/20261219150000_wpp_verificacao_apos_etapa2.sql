-- 19/12/2026. Atendimento no WhatsApp: verificação de conta só para quem a Deriv pediu documento (orientação do Victor).
--
-- A palavra-chave "abri a conta" do NicoChat dispara a Etapa 2 direto, sem passar pela I.A. Se a mesma mensagem dizia
-- que a Deriv pediu documento ("abri a conta, mas tá pedindo documento"), ninguém lia essa parte.
-- Quando a Etapa 2 termina de sair, a função nicochat-envios anota uma linha "envio" em wpp_atendimento_log. Este gatilho
-- avisa a ponte (nicochat-atendimento, ação verificacao-apos-etapa), que olha o que o lead escreveu nos últimos 20 minutos
-- e, só se alguma mensagem fala de documento ou verificação, pede à I.A. para decidir. Pedido de documento: saem o áudio
-- do Victor e o vídeo da verificação. Qualquer outra coisa: não sai nada.
-- Nunca atrapalha a gravação do registro: qualquer erro vira aviso.

create or replace function public.wpp_verificacao_apos_etapa2()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if new.acao = 'envio' and new.detalhe->>'etapa' = 'etapa2' and coalesce(new.detalhe->>'user_ns', '') <> '' then
    perform public.wpp_chamar_ponte(jsonb_build_object('acao', 'verificacao-apos-etapa', 'user_ns', new.detalhe->>'user_ns'));
  end if;
  return null;
exception when others then
  raise warning 'wpp_verificacao_apos_etapa2: aviso não enviado (%)', sqlerrm;
  return null;
end $$;

revoke all on function public.wpp_verificacao_apos_etapa2() from public, anon, authenticated;

drop trigger if exists wpp_verificacao_apos_etapa2 on public.wpp_atendimento_log;
create trigger wpp_verificacao_apos_etapa2
  after insert on public.wpp_atendimento_log
  for each row when (new.acao = 'envio')
  execute function public.wpp_verificacao_apos_etapa2();
