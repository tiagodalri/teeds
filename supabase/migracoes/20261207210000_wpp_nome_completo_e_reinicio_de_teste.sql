-- Atendimento do Victor no WhatsApp (07/12/2026): o lead manda o nome completo junto com o print e o e-mail,
-- e os números de teste (etiqueta "testador" no NicoChat) reiniciam o fluxo com #excluir.
alter table public.wpp_atendimento
  add column if not exists nome_informado text,
  add column if not exists reinicio_ts bigint;
comment on column public.wpp_atendimento.nome_informado is 'Nome completo que o lead escreveu na conversa (vai para o cadastro; sem ele vale o nome do WhatsApp)';
comment on column public.wpp_atendimento.reinicio_ts is 'Momento do último #excluir de um número de teste: a ponte ignora as mensagens anteriores a ele';
