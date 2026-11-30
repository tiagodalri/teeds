-- 30/11/2026: cópia exata de teeds_painel_negocio antes da otimização, para voltar em segundos.
-- Ninguém do app chama esta cópia (execução só para postgres/service_role).
-- Para voltar: copiar o corpo de teeds_painel_negocio_anterior de volta para teeds_painel_negocio.
do $$
declare d text;
begin
  if (select md5(prosrc) from pg_proc where oid = 'public.teeds_painel_negocio'::regproc) <> '55f90a5c6224f8bcd114c5efce9effc3' then
    raise exception 'teeds_painel_negocio mudou desde a medição; nada feito';
  end if;
  d := pg_get_functiondef('public.teeds_painel_negocio'::regproc);
  d := replace(d, 'FUNCTION public.teeds_painel_negocio(', 'FUNCTION public.teeds_painel_negocio_anterior(');
  execute d;
end $$;
revoke all on function public.teeds_painel_negocio_anterior(text, timestamptz, timestamptz, text) from public, anon, authenticated;
