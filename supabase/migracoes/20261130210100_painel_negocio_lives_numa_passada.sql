-- 30/11/2026 (Tiago: "Failed to fetch" / números do negócio sem ler no 30 dias): teeds_painel_negocio
-- refazia, para cada live do período, a busca de quem entrou (eventos_cliente) e a soma das operações (det).
-- Agora separa uma vez só: eventos do intervalo das lives (ent), operações por hora de live (lvh/dl/sl).
-- Mesma entrada, mesma saída (conferido igual em 11 cenários contra teeds_painel_negocio_anterior);
-- 30 dias Todos de ~4,0 s para ~1,5 s. Volta: teeds_painel_negocio_anterior guarda a versão de antes.
do $$
declare s text; a text; b text;
begin
  if (select md5(prosrc) from pg_proc where oid = 'public.teeds_painel_negocio'::regproc) <> '55f90a5c6224f8bcd114c5efce9effc3' then
    raise exception 'teeds_painel_negocio mudou desde a medição; nada feito';
  end if;
  s := pg_get_functiondef('public.teeds_painel_negocio'::regproc);
  a := 'lv as materialized ( select x.inicio, least(x.fim, now()) as fim, x.origem, x.estimada from (';
  b := 'lv as materialized ( select row_number() over () as id, x.inicio, least(x.fim, now()) as fim, x.origem, x.estimada from (';
  if position(a in s) = 0 then raise exception 'trecho 1'; end if; s := replace(s, a, b);
  a := 'and least(x.fim, now()) - x.inicio >= interval ''10 minutes'' ), ph as (';
  b := 'and least(x.fim, now()) - x.inicio >= interval ''10 minutes'' ), '
    || 'lvh as materialized ( select l.id, l.inicio, l.fim, g as h from lv l cross join lateral generate_series(date_trunc(''hour'', l.inicio), l.fim, interval ''1 hour'') g ), '
    || 'dl as materialized ( select h.id, o.user_id, o.markup, o.entrada, o.resultado, o.origem from det o join lvh h on h.h = date_trunc(''hour'', o.quando) and o.quando >= h.inicio and o.quando < h.fim ), '
    || 'sl as ( select id, sum(markup) as markup, count(*) as operacoes, count(distinct user_id) as pessoas, sum(entrada) as volume, sum(markup) filter (where origem = ''ia'') as markup_ia, sum(markup) filter (where origem = ''manual'') as markup_manual, sum(resultado) as resultado from dl group by id ), '
    || 'ent as materialized ( select e.user_id, e.primeira_em from public.eventos_cliente e join cli on cli.user_id = e.user_id where e.marca = p_marca and e.alvo in (''Clique aqui para entrar'', ''Entrar na live ao vivo'', ''Ao vivoao vivo'') and e.primeira_em >= (select min(inicio) from lv) - interval ''10 minutes'' and e.primeira_em < (select max(fim) from lv) ), '
    || 'ph as (';
  if position(a in s) = 0 then raise exception 'trecho 2'; end if; s := replace(s, a, b);
  a := 'select l.inicio, l.fim, l.origem, l.estimada, s.markup, s.operacoes, s.pessoas, s.volume, s.markup_ia, s.markup_manual, s.resultado,';
  b := 'select l.inicio, l.fim, l.origem, l.estimada, coalesce(s.markup, 0) as markup, coalesce(s.operacoes, 0) as operacoes, coalesce(s.pessoas, 0) as pessoas, coalesce(s.volume, 0) as volume, coalesce(s.markup_ia, 0) as markup_ia, coalesce(s.markup_manual, 0) as markup_manual, coalesce(s.resultado, 0) as resultado,';
  if position(a in s) = 0 then raise exception 'trecho 3'; end if; s := replace(s, a, b);
  a := '(select count(distinct e.user_id) from public.eventos_cliente e join cli on cli.user_id = e.user_id where e.marca = p_marca and e.alvo in (''Clique aqui para entrar'', ''Entrar na live ao vivo'', ''Ao vivoao vivo'') and e.primeira_em >= l.inicio - interval ''10 minutes'' and e.primeira_em < l.fim) as entraram';
  b := '(select count(distinct en.user_id) from ent en where en.primeira_em >= l.inicio - interval ''10 minutes'' and en.primeira_em < l.fim) as entraram';
  if position(a in s) = 0 then raise exception 'trecho 4'; end if; s := replace(s, a, b);
  a := 'from lv l cross join lateral ( select coalesce(sum(o.markup), 0) as markup, count(*) as operacoes, count(distinct o.user_id) as pessoas, coalesce(sum(o.entrada), 0) as volume, coalesce(sum(o.markup) filter (where o.origem = ''ia''), 0) as markup_ia, coalesce(sum(o.markup) filter (where o.origem = ''manual''), 0) as markup_manual, coalesce(sum(o.resultado), 0) as resultado from det o where o.quando >= l.inicio and o.quando < l.fim ) s';
  b := 'from lv l left join sl s on s.id = l.id';
  if position(a in s) = 0 then raise exception 'trecho 5'; end if; s := replace(s, a, b);
  a := '''markup_live'', (select coalesce(sum(o.markup), 0) from det o where exists (select 1 from lv l where o.quando >= l.inicio and o.quando < l.fim))';
  b := '''markup_live'', (select coalesce(sum(o.markup), 0) from det o where exists (select 1 from lvh l where l.h = date_trunc(''hour'', o.quando) and o.quando >= l.inicio and o.quando < l.fim))';
  if position(a in s) = 0 then raise exception 'trecho 6'; end if; s := replace(s, a, b);
  execute s;
end $$;
