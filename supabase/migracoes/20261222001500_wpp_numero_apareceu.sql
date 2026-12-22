-- 22/12/2026. Complemento da 20261221230000: quando o número de quem estava só com o código aparece, a ponte passa a gravar o
-- atendimento com o número. Neste instante a troca já acontece (a verificação da nicochat-marcos só reolhava a cada 6 h quem ela
-- já tinha procurado), para o atendimento não perder o que o lead já mandou.
create or replace function public.wpp_numero_apareceu() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if new.user_ns is not null and new.telefone ~ '^[1-9][0-9]{9,14}$' then
    for r in select telefone from wpp_funil where user_ns = new.user_ns and telefone ~ '^000[0-9]{10,22}$'
             union select telefone from wpp_atendimento where user_ns = new.user_ns and telefone ~ '^000[0-9]{10,22}$' loop
      perform public.wpp_trocar_codigo_por_numero(r.telefone, new.telefone);
    end loop;
  end if;
  return null;
exception when others then
  return null;                                   -- nunca atrapalha a gravação do atendimento
end $$;
revoke all on function public.wpp_numero_apareceu() from public, anon, authenticated;
drop trigger if exists wpp_numero_apareceu on public.wpp_atendimento;
create trigger wpp_numero_apareceu after insert or update of user_ns on public.wpp_atendimento
  for each row execute function public.wpp_numero_apareceu();
