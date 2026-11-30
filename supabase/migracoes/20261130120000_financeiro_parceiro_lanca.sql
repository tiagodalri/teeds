/*
  Financeiro: o parceiro que vê só o projeto dele também lança (30/11/2026, Tiago: "não estou vendo a parte onde o
  Naor consegue lançar coisas que ele pagou... e precisa ter liberado também para preencher a prévia do revenue share
  da Deriv quando ele quiser atualizar").

  A credencial limitada (fin_credenciais.projetos com ids) agora pode ser leitor OU editor (nunca dono). Como editor:
    - lança só DESPESA de um projeto dele, paga por ele mesmo: pago_por = o parceiro do projeto, pago_fora, sem conta,
      sem sócio (o projeto devolve antes de dividir o lucro, como qualquer pago do bolso);
    - edita e apaga só o que ele mesmo lançou (o que a equipe lançou no projeto dele continua só para ler);
    - grava e apaga a prévia do Revenue Share só dos projetos dele;
    - comprovante: só apaga os dos lançamentos que enxerga.
  Continua sem ver contas, histórico, custo geral, sócios e outros projetos (as políticas de leitura não mudam).
*/

alter table public.fin_credenciais drop constraint if exists fin_credenciais_projetos_so_leitor;
alter table public.fin_credenciais add constraint fin_credenciais_projetos_so_leitor check (projetos is null or papel in ('leitor', 'editor'));

-- o lançamento que a credencial limitada pode gravar: despesa do projeto dela, paga pelo parceiro do projeto
create or replace function public.fin_lancamento_do_limitado(p_tipo text, p_projeto uuid, p_pago_por text, p_pago_fora boolean, p_conta uuid, p_socio uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select p_tipo = 'despesa' and p_projeto = any (public.fin_projetos_limite()) and p_pago_fora and p_conta is null and p_socio is null
     and exists (select 1 from public.fin_projetos p where p.id = p_projeto and p.parceiro is not null and p.parceiro = p_pago_por);
$$;
revoke all on function public.fin_lancamento_do_limitado(text, uuid, text, boolean, uuid, uuid) from public, anon;
grant execute on function public.fin_lancamento_do_limitado(text, uuid, text, boolean, uuid, uuid) to authenticated;

drop policy if exists fin_escrever on public.fin_lancamentos;
create policy fin_escrever on public.fin_lancamentos for all to authenticated
  using (array[marca, '*'] && (select public.fin_marcas('editor'))
    and ((select public.fin_projetos_limite()) is null
      or (criado_por = (select auth.uid()) and projeto_id = any ((select public.fin_projetos_limite())::uuid[]))))
  with check (array[marca, '*'] && (select public.fin_marcas('editor'))
    and ((select public.fin_projetos_limite()) is null
      or public.fin_lancamento_do_limitado(tipo, projeto_id, pago_por, pago_fora, conta_id, socio_id)));

drop policy if exists fin_escrever on public.fin_revshare;
create policy fin_escrever on public.fin_revshare for all to authenticated
  using (array[marca, '*'] && (select public.fin_marcas('editor'))
    and ((select public.fin_projetos_limite()) is null or projeto_id = any ((select public.fin_projetos_limite())::uuid[])))
  with check (array[marca, '*'] && (select public.fin_marcas('editor'))
    and ((select public.fin_projetos_limite()) is null or projeto_id = any ((select public.fin_projetos_limite())::uuid[]))
    and exists (select 1 from public.fin_projetos p where p.id = fin_revshare.projeto_id and p.marca = fin_revshare.marca));

-- comprovantes: o limitado só apaga o que enxerga (enviar continua: o arquivo sobe antes do lançamento existir)
drop policy if exists fin_comprovantes_apagar on storage.objects;
create policy fin_comprovantes_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'financeiro' and public.fin_usuario_liberado((storage.foldername(name))[1], 'editor')
         and public.fin_anexo_visivel((storage.foldername(name))[2]));

-- o dono escolhe "só alguns projetos" para leitor ou editor
create or replace function public.fin_limitar_projetos(p_email text, p_projetos uuid[])
returns json language plpgsql security definer set search_path to 'public' as $$
declare v_email text := lower(btrim(p_email)); v_minhas text[] := public.fin_marcas('dono'); c public.fin_credenciais;
begin
  if current_setting('transaction_read_only', true) = 'on' then raise exception 'Use POST.'; end if;
  if cardinality(v_minhas) = 0 then raise exception 'Só quem é dono do financeiro muda os acessos.'; end if;
  if v_email = public.fin_meu_email() then raise exception 'Você não pode mudar o seu próprio acesso.'; end if;
  select * into c from public.fin_credenciais where email = v_email for update;
  if c.email is null then raise exception 'Essa pessoa ainda não tem acesso ao financeiro.'; end if;
  if '*' = any (c.marcas) then raise exception 'O acesso do administrador geral não pode ser mudado por aqui.'; end if;
  if not ('*' = any (v_minhas)) and exists (select 1 from unnest(c.marcas) m where not (m = any (v_minhas))) then
    raise exception 'Essa pessoa também tem acesso a outra plataforma. Só o administrador geral muda esse acesso.';
  end if;
  if p_projetos is not null then
    if cardinality(p_projetos) = 0 then raise exception 'Escolha pelo menos um projeto.'; end if;
    if c.papel = 'dono' then raise exception 'Quem vê só alguns projetos entra como leitor ou editor.'; end if;
    if exists (select 1 from unnest(p_projetos) x where not exists (
      select 1 from public.fin_projetos p where p.id = x and p.marca = any (c.marcas))) then
      raise exception 'Projeto que não é das plataformas dessa pessoa.';
    end if;
  end if;
  update public.fin_credenciais set projetos = p_projetos, atualizado_em = now() where email = v_email;
  update public.fin_sessoes set encerrada_em = now() where email = v_email and encerrada_em is null;
  return json_build_object('ok', true);
end $$;
revoke all on function public.fin_limitar_projetos(text, uuid[]) from public, anon;
grant execute on function public.fin_limitar_projetos(text, uuid[]) to authenticated;
