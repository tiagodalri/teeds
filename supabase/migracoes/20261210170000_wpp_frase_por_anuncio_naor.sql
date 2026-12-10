-- 10/12/2026 (Tiago: "Sim, ligue"): frase por anúncio também no WhatsApp do Naor (/n).
-- Igual ao Victor: cada anúncio ganha uma versão da mensagem pronta e a 1ª mensagem do lead diz de que anúncio ele veio
-- (nicochat-marcos -> wpp_funil.anuncio -> wpp_marcacoes). Toda frase do Naor tem "próxima live", que é a palavra-chave
-- f319203k555999 do NicoChat do Naor (abre a Etapa 1). A 0 é a de sempre do quiz (MENSAGEM_DO_WHATSAPP).
-- 180 frases distintas mesmo depois de wpp_normalizar (que tira pontuação): saudação x verbo x "ao vivo" x final.

create or replace function public.wpp_texto_variante(p_parceiro text, p_indice integer)
 returns text
 language sql
 immutable
as $function$
  select case
    when p_indice is null or p_indice < 0 or p_indice > 179 then null
    when p_parceiro = 'v' then
      (array['Oi Victor,', 'Olá Victor,', 'Opa Victor,', 'E aí Victor,', 'Fala Victor,'])[p_indice % 5 + 1]
      || ' assisti o vídeo'
      || (array['', ' todo', ' agora', ' inteiro'])[(p_indice / 5) % 4 + 1]
      || (array[' e quero', ' e queria', ' e gostaria de'])[(p_indice / 20) % 3 + 1]
      || (array[' fazer parte do projeto!', ' participar do projeto!', ' entrar no projeto!'])[(p_indice / 60) % 3 + 1]
    when p_parceiro = 'n' and p_indice = 0 then 'Quero fazer parte da próxima live ao vivo Naor'
    when p_parceiro = 'n' then
      (array['Oi Naor,', 'Olá Naor,', 'Opa Naor,', 'E aí Naor,', 'Fala Naor,'])[p_indice % 5 + 1]
      || (array[' quero fazer parte da', ' quero participar da', ' quero entrar na', ' quero estar na'])[(p_indice / 5) % 4 + 1]
      || ' próxima live'
      || (array[' ao vivo', '', ' com você'])[(p_indice / 20) % 3 + 1]
      || (array['!', ', pode me ajudar?', ', como faço?'])[(p_indice / 60) % 3 + 1]
    else null
  end
$function$;

create or replace function public.teeds_wpp_mensagem(p_marca text, p_parceiro text, p_anuncio text)
 returns text
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare i int; n int;
begin
  if p_parceiro is null or p_parceiro not in ('v', 'n') then return null; end if;
  if coalesce(p_anuncio, '') !~ '^[0-9]{10,25}$' then return wpp_texto_variante(p_parceiro, 0); end if;
  select indice into i from wpp_variantes_anuncio where marca = p_marca and parceiro = p_parceiro and anuncio = p_anuncio;
  if i is null then
    perform pg_advisory_xact_lock(hashtext('wpp_variantes_' || p_parceiro));
    select indice into i from wpp_variantes_anuncio where marca = p_marca and parceiro = p_parceiro and anuncio = p_anuncio;
  end if;
  if i is null then
    select count(*) into n from wpp_variantes_anuncio where marca = p_marca and parceiro = p_parceiro;
    if n >= 179 then return wpp_texto_variante(p_parceiro, 0); end if;
    insert into wpp_variantes_anuncio (marca, parceiro, anuncio, indice)
      values (p_marca, p_parceiro, p_anuncio, wpp_proxima_variante(n))
      on conflict do nothing;
    select indice into i from wpp_variantes_anuncio where marca = p_marca and parceiro = p_parceiro and anuncio = p_anuncio;
  end if;
  return wpp_texto_variante(p_parceiro, coalesce(i, 0));
end $function$;
