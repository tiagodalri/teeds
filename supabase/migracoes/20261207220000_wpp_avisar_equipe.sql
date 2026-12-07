-- Atendimento do Victor no WhatsApp (07/12/2026, Tiago: "Sim, criar"): quando a I.A. passa um lead para a equipe,
-- a administração da GF recebe uma notificação no celular. Antes só existia a etiqueta dentro do NicoChat.
-- A ponte (nicochat-atendimento) já registra tudo em wpp_atendimento_log: o gatilho lê a linha nova, reconhece os
-- casos que pedem gente e chama a função notificacoes (ação atendimento), no máximo 1 vez a cada 15 min por lead e motivo.
create table if not exists public.wpp_avisos_equipe (
  telefone text not null,
  tipo text not null,
  em timestamptz not null default now(),
  primary key (telefone, tipo)
);
alter table public.wpp_avisos_equipe enable row level security;   -- sem política: só o sistema lê e escreve

create or replace function public.wpp_avisar_equipe()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare
  d jsonb := coalesce(new.detalhe, '{}'::jsonb);
  v_tel text := coalesce(new.telefone, '');
  v_tipo text; v_titulo text; v_corpo text;
  v_nome text; v_parceiro text; v_quem text; v_segredo text;
begin
  if new.acao = 'conversa' and d->>'intencao' = 'precisa_humano' and d->>'fim' = 'respondido' then
    v_tipo := 'humano'; v_titulo := '💬 WhatsApp · lead pede atendimento';
    v_corpo := 'A I.A. não resolveu e passou para a equipe. Responda pelo WhatsApp do atendimento.';
  elsif new.acao = 'conversa' and d->>'fim' like 'a I.A. falhou%' then
    v_tipo := 'ia-fora'; v_titulo := '⚠️ WhatsApp · I.A. sem responder';
    v_corpo := 'A I.A. falhou e o lead recebeu só "já te respondo". Responda pelo WhatsApp do atendimento.';
  elsif new.acao = 'print' and d->>'r' in ('equipe confere', 'conferência falhou: equipe confere') then
    v_tipo := 'print'; v_titulo := '🖼️ WhatsApp · print para conferir';
    v_corpo := 'A I.A. ficou em dúvida no print. Confira no NicoChat e envie o fluxo "Equipe · aprovar o print e criar o acesso".';
  elsif new.acao = 'print' and (d->>'recusas') ~ '^[0-9]+$' and (d->>'recusas')::int > 2 then
    v_tipo := 'print'; v_titulo := '🖼️ WhatsApp · print para conferir';
    v_corpo := 'O lead mandou 3 imagens que a I.A. não aprovou. Confira no NicoChat e ajude pelo WhatsApp do atendimento.';
  elsif new.acao = 'print' and d->>'r' = 'erro/verificação: equipe ajuda' then
    v_tipo := 'corretora'; v_titulo := '🧩 WhatsApp · lead travou na corretora';
    v_corpo := 'Mandou print de erro ou de verificação de documentos. Ajude pelo WhatsApp do atendimento.';
  elsif new.acao = 'cadastro-atrasado' then
    v_tipo := 'acesso'; v_titulo := '⏱️ WhatsApp · acesso atrasado';
    v_corpo := 'Print e e-mail conferidos há mais de 10 minutos e o login não saiu. Veja em Admin › Clientes.';
  elsif new.ok is false and d ? 'erro' and new.acao in ('print', 'aprovado', 'aprovar-print', 'conversa', 'etapa3') then
    v_tipo := 'erro'; v_titulo := '⚠️ WhatsApp · falha no atendimento';
    v_corpo := 'Uma etapa automática falhou (' || new.acao || '). Veja a conversa no NicoChat.';
  else
    return null;
  end if;

  -- no máximo um aviso a cada 15 min por lead e motivo
  insert into public.wpp_avisos_equipe (telefone, tipo, em) values (v_tel, v_tipo, now())
  on conflict (telefone, tipo) do update set em = now() where wpp_avisos_equipe.em < now() - interval '15 minutes';
  if not found then return null; end if;

  select nullif(trim(w.nome_informado), ''), w.parceiro into v_nome, v_parceiro from public.wpp_atendimento w where w.telefone = v_tel;
  v_quem := coalesce(v_nome || ' · ', '') || regexp_replace(v_tel, '^55(\d{2})(\d{4,5})(\d{4})$', '(\1) \2-\3');

  select valor into v_segredo from public.config_servicos where chave = 'PUSH_GATILHO';
  if v_segredo is null then return null; end if;
  perform net.http_post(
    url := 'https://wonxykovfvfnuhzpqsle.supabase.co/functions/v1/notificacoes',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-gatilho', v_segredo),
    body := jsonb_build_object('acao', 'atendimento', 'titulo', v_titulo, 'corpo', v_quem || E'\n' || v_corpo,
                               'parceiro', coalesce(v_parceiro, 'v'), 'tag', v_tipo || '-' || v_tel),
    timeout_milliseconds := 15000
  );
  return null;
exception when others then
  raise warning 'wpp_avisar_equipe: aviso não enviado (%)', sqlerrm;
  return null;
end $$;

drop trigger if exists wpp_avisar_equipe on public.wpp_atendimento_log;
create trigger wpp_avisar_equipe after insert on public.wpp_atendimento_log
  for each row execute function public.wpp_avisar_equipe();

-- Desligar: drop trigger wpp_avisar_equipe on public.wpp_atendimento_log;
