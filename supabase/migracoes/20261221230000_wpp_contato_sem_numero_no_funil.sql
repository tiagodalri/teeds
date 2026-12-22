-- 21/12/2026. O WhatsApp parou de mostrar o número de alguns contatos (chegam ao NicoChat só com a identidade "...@lid"). A ponte
-- guarda essas pessoas com um código no lugar do telefone: 000 + os dígitos do @lid. Elas ficavam fora do funil e da Meta.
-- Tiago: "sim inclua mas inclua com o numero tbem alem do codigo pra ajudar tbem, quero ver os numeros tbem".
--
-- wpp_funil.telefone continua a chave (o número ou, sem ele, o código). Colunas novas:
--   codigo          o código de quem chegou sem número (fica guardado mesmo depois que o número aparece)
--   numero          o número confirmado de quem ainda está com o código na chave (a Z-API confirma que o número é daquele @lid)
--   numero_visto_em a última vez que procuramos o número
-- Quando o NicoChat passa a mostrar o número, wpp_trocar_codigo_por_numero troca o código pelo número em tudo o que é do lead,
-- inclusive no controle do que já foi à Meta (nada é enviado de novo).

alter table public.wpp_funil add column if not exists codigo text;
alter table public.wpp_funil add column if not exists numero text;
alter table public.wpp_funil add column if not exists numero_visto_em timestamptz;

create or replace function public.wpp_trocar_codigo_por_numero(p_codigo text, p_numero text)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_tem boolean; v_local text;
begin
  if p_codigo !~ '^000[0-9]{10,22}$' or p_numero !~ '^[1-9][0-9]{9,14}$' then return false; end if;
  select exists (select 1 from wpp_funil where telefone = p_codigo) or exists (select 1 from wpp_atendimento where telefone = p_codigo) into v_tem;
  if not v_tem then return false; end if;

  -- 1) o que já foi à Meta (primeiro, para nada sair de novo quando o resto mudar)
  update meta_conversoes c set event_id = left(c.event_id, length(c.event_id) - length(p_codigo)) || p_numero
   where c.marca = 'globalfly' and c.event_id in ('Lead-wpp-' || p_codigo, 'SubmitApplication-wpp-' || p_codigo, 'Purchase-wpp-' || p_codigo, 'Purchase-ftd-' || p_codigo)
     and not exists (select 1 from meta_conversoes d where d.marca = c.marca and d.parceiro = c.parceiro
                     and d.event_id = left(c.event_id, length(c.event_id) - length(p_codigo)) || p_numero);

  -- 2) o funil
  if exists (select 1 from wpp_funil where telefone = p_numero) then
    update wpp_funil n set codigo = p_codigo,
        primeira_msg = case when o.primeira_msg_em is not null and (n.primeira_msg_em is null or o.primeira_msg_em <= n.primeira_msg_em) then o.primeira_msg else n.primeira_msg end,
        primeira_msg_em = least(o.primeira_msg_em, n.primeira_msg_em),
        anuncio = coalesce(o.anuncio, n.anuncio), visitante = coalesce(o.visitante, n.visitante), variante = coalesce(o.variante, n.variante), origem = coalesce(o.origem, n.origem),
        etapa1_em = least(o.etapa1_em, n.etapa1_em), etapa2_em = least(o.etapa2_em, n.etapa2_em),
        lembrete_2h_em = least(o.lembrete_2h_em, n.lembrete_2h_em), lembrete_20h_em = least(o.lembrete_20h_em, n.lembrete_20h_em),
        criado_em = least(o.criado_em, n.criado_em)
      from wpp_funil o where n.telefone = p_numero and o.telefone = p_codigo;
    delete from wpp_funil where telefone = p_codigo;
  else
    update wpp_funil set telefone = p_numero, codigo = p_codigo, numero = null where telefone = p_codigo;
  end if;

  -- 3) nomes, comprovantes, avisos e histórico do atendimento
  update wpp_nomes set telefone = p_numero where telefone = p_codigo and not exists (select 1 from wpp_nomes where telefone = p_numero);
  update wpp_comprovantes c set telefone = p_numero where c.telefone = p_codigo
     and not exists (select 1 from wpp_comprovantes d where d.telefone = p_numero and d.mensagem_id = c.mensagem_id);
  update wpp_avisos_equipe a set telefone = p_numero where a.telefone = p_codigo
     and not exists (select 1 from wpp_avisos_equipe b where b.telefone = p_numero and b.tipo = a.tipo);
  update wpp_atendimento_log set telefone = p_numero where telefone = p_codigo;

  -- 4) a marcação (depósito) e o atendimento
  if exists (select 1 from wpp_marcacoes where telefone = p_numero) then
    update wpp_marcacoes n set deposito_em = o.deposito_em, deposito_tipo = o.deposito_tipo, deposito_valor = o.deposito_valor, deposito_moeda = o.deposito_moeda,
        deposito_cotacao = o.deposito_cotacao, deposito_usd = o.deposito_usd, deposito_conta = o.deposito_conta, deposito_comprovante = o.deposito_comprovante,
        deposito_nota = o.deposito_nota, deposito_lido_valor = o.deposito_lido_valor, deposito_lido_moeda = o.deposito_lido_moeda,
        deposito_revisado_por = o.deposito_revisado_por, deposito_revisado_em = o.deposito_revisado_em
      from wpp_marcacoes o where n.telefone = p_numero and o.telefone = p_codigo and n.deposito_em is null and o.deposito_em is not null;
    update wpp_marcacoes n set campanha_id = coalesce(n.campanha_id, o.campanha_id), campanha_nome = coalesce(n.campanha_nome, o.campanha_nome),
        conjunto_id = coalesce(n.conjunto_id, o.conjunto_id), conjunto_nome = coalesce(n.conjunto_nome, o.conjunto_nome),
        anuncio_id = coalesce(n.anuncio_id, o.anuncio_id), anuncio_nome = coalesce(n.anuncio_nome, o.anuncio_nome),
        user_id = coalesce(n.user_id, o.user_id), ativado_em = coalesce(n.ativado_em, o.ativado_em), conta_nova = coalesce(n.conta_nova, o.conta_nova)
      from wpp_marcacoes o where n.telefone = p_numero and o.telefone = p_codigo;
    delete from wpp_marcacoes where telefone = p_codigo;
  else
    update wpp_marcacoes set telefone = p_numero where telefone = p_codigo;
  end if;
  if exists (select 1 from wpp_atendimento where telefone = p_numero) then
    update wpp_atendimento n set user_id = coalesce(n.user_id, o.user_id), email = coalesce(n.email, o.email), credenciais_em = coalesce(n.credenciais_em, o.credenciais_em),
        print_em = coalesce(n.print_em, o.print_em), print_url = coalesce(n.print_url, o.print_url), print_veredito = coalesce(n.print_veredito, o.print_veredito),
        print_aprovado_em = coalesce(n.print_aprovado_em, o.print_aprovado_em), etapa3_em = coalesce(n.etapa3_em, o.etapa3_em),
        email_informado = coalesce(n.email_informado, o.email_informado), email_em = coalesce(n.email_em, o.email_em),
        nome_informado = coalesce(n.nome_informado, o.nome_informado), cadastro_pedido_em = coalesce(n.cadastro_pedido_em, o.cadastro_pedido_em)
      from wpp_atendimento o where n.telefone = p_numero and o.telefone = p_codigo;
    delete from wpp_atendimento where telefone = p_codigo;
  else
    update wpp_atendimento set telefone = p_numero where telefone = p_codigo;
  end if;

  -- 5) o cadastro na plataforma, se a ponte gravou o código no lugar do telefone (nunca derruba a troca). Lá o telefone é DDD + número
  v_local := case when p_numero ~ '^55[0-9]{10,11}$' then substr(p_numero, 3) else p_numero end;
  begin
    update clientes set telefone = v_local where marca = 'globalfly' and regexp_replace(coalesce(telefone, ''), '\D', '', 'g') = p_codigo;
  exception when others then null; end;
  begin
    update leads_capturados set telefone = v_local, telefone_normalizado = v_local
     where marca = 'globalfly' and p_codigo in (regexp_replace(coalesce(telefone, ''), '\D', '', 'g'), telefone_normalizado);
  exception when others then null; end;
  return true;
end $$;
revoke all on function public.wpp_trocar_codigo_por_numero(text, text) from public, anon, authenticated;
grant execute on function public.wpp_trocar_codigo_por_numero(text, text) to service_role;

-- a Compra na hora também para quem está com o código (a função nunca manda o código à Meta como telefone)
create or replace function public.wpp_ftd_na_hora() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.deposito_em is not null and (tg_op = 'INSERT' or old.deposito_em is null) and coalesce(new.teste, false) = false
     and new.telefone ~ '^\d{10,25}$' then
    perform public.wpp_chamar_marcos(jsonb_build_object('acao', 'ftd', 'telefone', new.telefone));
  end if;
  return null;
exception when others then
  return null;                                   -- nunca atrapalha a gravação da marcação
end $$;
revoke all on function public.wpp_ftd_na_hora() from public, anon, authenticated;

-- as telas do funil ganham o número de verdade (num) e o código (cod). Troca só os trechos, em cima da versão que está no ar.
do $$
declare
  v_def text; v_novo text; t record;
begin
  for t in select * from (values
    ('teeds_funil_pessoas', 'select f.telefone, f.user_ns, f.visitante,', 'select f.telefone, f.numero, f.codigo, f.user_ns, f.visitante,'),
    ('teeds_funil_pessoas', 'coalesce(vis.visitante, w.visitante) visitante, w.telefone,', 'coalesce(vis.visitante, w.visitante) visitante, w.telefone, w.numero, w.codigo,'),
    ('teeds_funil_pessoas', '''tel'', j.telefone,', '''tel'', j.telefone, ''num'', coalesce(j.numero, case when j.telefone !~ ''^000[0-9]{10,22}$'' then j.telefone end), ''cod'', case when j.telefone ~ ''^000[0-9]{10,22}$'' then j.telefone else j.codigo end,'),
    ('teeds_funil_comprovantes', '''id'', c.id, ''telefone'', c.telefone,', '''id'', c.id, ''telefone'', c.telefone, ''numero'', coalesce(w.numero, case when w.telefone !~ ''^000[0-9]{10,22}$'' then w.telefone end), ''codigo'', case when w.telefone ~ ''^000[0-9]{10,22}$'' then w.telefone else w.codigo end,'),
    ('teeds_funil_markup_clientes', '''telefone'', l.telefone,', '''telefone'', l.telefone, ''numero'', (select coalesce(w.numero, case when w.telefone !~ ''^000[0-9]{10,22}$'' then w.telefone end) from public.wpp_funil w where w.telefone = l.telefone), ''codigo'', (select case when w.telefone ~ ''^000[0-9]{10,22}$'' then w.telefone else w.codigo end from public.wpp_funil w where w.telefone = l.telefone),')
  ) x(funcao, de, para) loop
    select pg_get_functiondef(p.oid) into strict v_def from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = t.funcao;
    if position(t.para in v_def) > 0 then continue; end if;
    v_novo := replace(v_def, t.de, t.para);
    if v_novo = v_def then raise exception 'não achei o trecho em %: %', t.funcao, t.de; end if;
    execute v_novo;
  end loop;
end $$;
