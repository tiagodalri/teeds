-- 08/12/2026 (Tiago: "tudo trackeado, em todas as etapas do funil"): quem clicou em cada link do atendimento no WhatsApp.
-- Os links curtos (globalflytrade.com/v/corretora?<código do lead>) anotam o clique em `visitas` com
-- campanha atendimento-<parceiro>, conteudo = a mensagem e termo = o código do lead (os números do user_ns do NicoChat).
-- Esta visão junta o clique com a conversa. Lê com a permissão de quem consulta (security_invoker) e não é
-- liberada para anon nem authenticated: `visitas` e `wpp_atendimento` não têm política de leitura para eles.
create or replace view public.wpp_cliques_do_atendimento
with (security_invoker = true) as
select v.criado_em,
       case v.conteudo
         when 'corretora' then 'Etapa 1: abrir a conta na corretora'
         when 'credenciais' then 'Login do primeiro acesso'
         when 'etapa-3' then 'Etapa 3: entrar na plataforma'
         when 'comunidade' then 'Etapa 3: comunidade'
         when 'assistente' then 'Link que a I.A. mandou'
         when 'conta-existente' then 'Lead que já tinha conta'
         else v.conteudo end as link,
       v.conteudo as codigo_do_link,
       v.campanha,
       nullif(v.termo, '') as codigo_do_lead,
       a.telefone, a.nome_informado, a.email_informado, a.parceiro,
       v.dispositivo, v.visitante
  from public.visitas v
  left join public.wpp_atendimento a on nullif(v.termo, '') is not null and split_part(a.user_ns, 'u', 2) = v.termo
 where v.marca = 'globalfly'
   and v.campanha like 'atendimento-%'
   and v.caminho ~ '^/[a-z0-9]+/(corretora|entrar|acesso|grupo|plataforma|conta)/?$';

revoke all on public.wpp_cliques_do_atendimento from anon, authenticated;
comment on view public.wpp_cliques_do_atendimento is 'Cliques nos links curtos do atendimento no WhatsApp, com o lead (quando o link levou o código dele).';
