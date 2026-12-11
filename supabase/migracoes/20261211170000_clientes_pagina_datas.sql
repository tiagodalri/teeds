-- 11/12/2026 (Tiago: "precisa ter o filtro também de datas personalizadas"): teeds_clientes_pagina ganha p_de e p_ate
-- (dia de Brasília, inclusive), com padrão null (quem chama sem eles segue igual). A função foi recriada a partir da
-- definição em uso (20261211130000), trocando só a assinatura e o filtro do período:
do $$
declare d text;
begin
  select pg_get_functiondef('public.teeds_clientes_pagina(text,text,text,integer,integer,text,text,text,text,text,text,integer)'::regprocedure) into d;
  d := replace(d, 'p_dias integer DEFAULT NULL::integer)', 'p_dias integer DEFAULT NULL::integer, p_de date DEFAULT NULL::date, p_ate date DEFAULT NULL::date)');
  d := replace(d, 'and (p_dias is null or p_dias <= 0 or criado_em >= now() - make_interval(days => p_dias))',
    'and (p_dias is null or p_dias <= 0 or criado_em >= now() - make_interval(days => p_dias))
    and (p_de is null or criado_em >= (p_de::timestamp at time zone ''America/Sao_Paulo''))
    and (p_ate is null or criado_em < ((p_ate + 1)::timestamp at time zone ''America/Sao_Paulo''))');
  d := replace(d, 'FUNCTION public.teeds_clientes_pagina(', 'FUNCTION public.teeds_clientes_pagina_nova(');
  execute d;
end $$;
drop function if exists public.teeds_clientes_pagina(text, text, text, integer, integer, text, text, text, text, text, text, integer);
alter function public.teeds_clientes_pagina_nova(text, text, text, integer, integer, text, text, text, text, text, text, integer, date, date) rename to teeds_clientes_pagina;
grant execute on function public.teeds_clientes_pagina(text, text, text, integer, integer, text, text, text, text, text, text, integer, date, date) to anon, authenticated, service_role;
