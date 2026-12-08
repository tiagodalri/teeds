-- Atendimento no WhatsApp (GlobalFly, funil do Victor)
--
-- O NicoChat pausa a automação por 30 minutos sempre que alguém da equipe
-- manda uma mensagem manual (pelo celular do número ou pelo Live Chat). Nesse
-- intervalo nenhum fluxo roda: o lead responde e fica sem retorno.
--
-- A ronda roda de minuto em minuto e chama a ponte (ação "ronda"). A ponte
-- procura lead do funil que está pausado, respondeu depois da nossa última
-- mensagem e ficou 2 minutos sem retorno da equipe: reativa a automação dele
-- e a I.A. continua a conversa de onde a equipe parou (ouvindo inclusive o
-- áudio que a equipe mandou). Quem está com a etiqueta "precisa-humano" não
-- é retomado: esse caso é da equipe.
--
-- Para desligar: select cron.unschedule('wpp-ronda-dos-pausados');

select cron.schedule(
  'wpp-ronda-dos-pausados',
  '* * * * *',
  $$select public.wpp_chamar_ponte('{"acao":"ronda"}'::jsonb)$$
);
