// Administração › Anúncios (02/11/2026): os números da conta de anúncios do parceiro,
// direto da API de Marketing da Meta.
//
// POST (com o token do admin geral) { acao: 'painel', marca, parceiro, de, ate, forcar? }
//   conta, total do período, dia a dia, campanhas, conjuntos, anúncios (com criativo e
//   rankings), idade/gênero, posicionamento, aparelho, estado e os eventos do pixel.
// POST { acao: 'resumo', marca, parceiro, de, ate }
//   só o total do período (o funil ao vivo pede a cada minuto, sem guardar).
// Sem a chave: monta tudo a partir da ponte (meta_ponte_*, gravada pela tarefa agendada do Claude
// que lê a conta pela integração Meta Ads). Só campanhas com o nome começando em "GF |".
// POST { acao: 'anuncio', marca, parceiro, id, de, ate }
//   um anúncio: dia a dia, idade/gênero e posicionamento.
// POST { acao: 'previa', marca, parceiro, id, formato }
//   o criativo de um anúncio: a prévia pronta da Meta num posicionamento (INSTAGRAM_STORY, INSTAGRAM_REELS...)
//   ou, com formato 'video', o arquivo do vídeo. Cada resposta fica 50 min em meta_ads_cache.
// POST { acao: 'descobrir', marca, parceiro }
//   as contas de anúncios (com os pixels) e as páginas que a chave guardada enxerga.
// POST { acao: 'escolher', marca, parceiro, conta, pixel, pagina? }
//   a conta que o parceiro usa passa a ser essa (META_CONTA_<MARCA>_<PARCEIRO> em config_servicos,
//   03/11/2026: o Victor anuncia por um login novo, com outra conta). Vale também no Estúdio e no
//   envio do pixel pelo servidor.
//
// A chave (META_ADS_<MARCA>_<PARCEIRO> em config_servicos) é colada na própria aba e nunca
// sai daqui. A resposta do painel fica 5 minutos em meta_ads_cache: abrir a aba de novo
// não gasta o limite de consultas da Meta.

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!

/**
 * Quem pede (05/11/2026): o admin geral (pleno, sem parceiro) ou o admin do parceiro com
 * acesso total (pleno, parceiro = o dele). Se a leitura falhar, nega: nunca vira geral por engano.
 */
// pedido: o parceiro que a tela pede; o banco só aceita se estiver na lista de quem pede (08/11/2026: Victor vê /v e /n)
async function acessoDoAdmin(apikey: string, token: string, marca: string, pedido = ''): Promise<{ pleno: boolean; parceiro: string | null }> {
  const h = { apikey, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
  const corpo = JSON.stringify({ p_marca: marca })
  const [a, b] = await Promise.all([
    fetch(`${SUPABASE_URL}/rest/v1/rpc/teeds_admin_pleno_da`, { method: 'POST', headers: h, body: corpo }),
    fetch(`${SUPABASE_URL}/rest/v1/rpc/teeds_parceiro_forcado`, { method: 'POST', headers: pedido ? { ...h, 'x-teeds-vitrine': pedido } : h, body: corpo }),
  ])
  if (!a.ok || !b.ok) return { pleno: false, parceiro: null }
  const pleno = (await a.json()) === true
  const parceiro = (await b.json()) as string | null
  return { pleno, parceiro: pleno && parceiro ? String(parceiro) : null }
}
const SERVICO = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const GRAPH = 'https://graph.facebook.com/v24.0'
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

// conta de anúncios e pixel de cada parceiro (o pixel é o mesmo de captura.js)
// 03/11/2026: a conta antiga do Victor (CA Victor Cordeiro Real) era de ações passadas; a nova vem de um
// login novo e é escolhida na tela (contaDe). Sem ela, o /v não mostra os números da ponte da conta antiga.
// 17/12/2026: resultado 'contato' = o resultado do parceiro é o Contato do pixel (o clique no botão do WhatsApp do /v),
// não o cadastro. A ponte já trocava; com a chave, sem isto o Funil do Victor mostrava 8 em vez de 250+.
const CONTAS: Record<string, Record<string, { conta: string; pixel: string; semPonte?: boolean; resultado?: 'contato' }>> = {
  // 08/11/2026: o /v novo era a GF Victor (portfólio Multichapas, login da Melissa).
  // 08/12/2026: o /v anuncia pela Conta 10 - BENNZ MOTORS (BM Victor Cordeiro) com o Pixel - Cordeiro VELOC;
  // sem chave, lê a ponte do conector "Meta ADS - Victor BM"
  globalfly: { n: { conta: '977357031377237', pixel: '1625935188283999' }, v: { conta: '1538069457020766', pixel: '1196194908529846', resultado: 'contato' } },
}

// A conta do Naor tem outras campanhas (o quiz da Universidade Trading): só entram as da GlobalFly
const PREFIXO = 'GF |'
const SO_GF = JSON.stringify([{ field: 'campaign.name', operator: 'CONTAIN', value: PREFIXO }])

const rest = (caminho: string, init: RequestInit = {}) => fetch(`${SUPABASE_URL}/rest/v1/${caminho}`, {
  ...init,
  headers: { apikey: SERVICO, Authorization: `Bearer ${SERVICO}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
})

type Conta = { conta: string; pixel: string; semPonte?: boolean; resultado?: 'contato'; contaNome?: string; pixelNome?: string; pagina?: string; paginaNome?: string; instagram?: string; usuario?: string }
/** A conta escolhida na tela (Administração › Anúncios) por cima da do código. */
async function contaDe(marca: string, parceiro: string): Promise<Conta | null> {
  const base = CONTAS[marca]?.[parceiro]
  if (!base) return null
  const r = await rest(`config_servicos?chave=eq.META_CONTA_${marca.toUpperCase()}_${parceiro.toUpperCase()}&select=valor`)
  const linha = r.ok ? (await r.json())[0] : null
  try { return linha?.valor ? { ...base, ...JSON.parse(linha.valor) } : base } catch { return base }
}

class ErroDaMeta extends Error { constructor(msg: string, public codigo: number, public sub = 0) { super(msg) } }

/** Uma consulta à Graph API, seguindo as páginas (até `paginas`). */
async function graph(chave: string, caminho: string, params: Record<string, string>, paginas = 10): Promise<any[]> {
  const q = new URLSearchParams({ ...params, access_token: chave })
  let url: string | null = `${GRAPH}/${caminho}?${q}`
  const tudo: any[] = []
  for (let i = 0; url && i < paginas; i++) {
    const r = await fetch(url)
    const d = await r.json().catch(() => ({}))
    if (!r.ok || d.error) throw new ErroDaMeta(d?.error?.error_user_msg || d?.error?.message || `HTTP ${r.status}`, d?.error?.code ?? r.status, d?.error?.error_subcode ?? 0)
    if (Array.isArray(d.data)) tudo.push(...d.data); else { tudo.push(d); break }
    url = d.paging?.next ?? null
  }
  return tudo
}

const n = (v: unknown) => Number(v ?? 0) || 0
const acao = (lista: any[] | undefined, ...tipos: string[]) => {
  for (const t of tipos) { const a = lista?.find((x) => x.action_type === t); if (a) return n(a.value) }
  return 0
}

// 04/11/2026, Tiago: "os números da plataforma precisam bater com os da Meta". O Gerenciador conta cada conjunto
// pela atribuição dele (hoje: clique de 7 dias; o NB1 Aberto também visualização de 1 dia). Sem isto a API usa a
// janela padrão da conta e o número pode sair diferente do Gerenciador.
const UNIFICADO = { use_unified_attribution_setting: 'true' }
// conversions: o Contato do site vem só aqui (contact_website), não em actions (17/12/2026)
const CAMPOS = 'spend,impressions,reach,frequency,clicks,inline_link_clicks,inline_link_click_ctr,ctr,cpc,cpm,cost_per_inline_link_click,actions,conversions,'
  + 'video_play_actions,video_thruplay_watched_actions,video_p25_watched_actions,video_p50_watched_actions,video_p75_watched_actions,video_p95_watched_actions,video_p100_watched_actions'

/** As métricas de uma linha da Meta, com nomes nossos. */
function metricas(r: any, contato = false) {
  const a = r.actions as any[] | undefined
  const gasto = n(r.spend), impressoes = n(r.impressions), cliquesLink = n(r.inline_link_clicks)
  return {
    gasto, impressoes, alcance: n(r.reach), frequencia: n(r.frequency), cliques: n(r.clicks), cliquesLink,
    ctrLink: n(r.inline_link_click_ctr), ctr: n(r.ctr), cpcLink: n(r.cost_per_inline_link_click), cpm: n(r.cpm),
    lpv: acao(a, 'landing_page_view', 'omni_landing_page_view'),
    viewContent: acao(a, 'offsite_conversion.fb_pixel_view_content', 'omni_view_content', 'view_content'),
    leads: acao(a, 'offsite_conversion.fb_pixel_lead', 'lead', 'onsite_web_lead'),
    cadastros: contato
      ? acao(r.conversions, 'contact_website', 'contact_total', 'contact') || acao(a, 'offsite_conversion.fb_pixel_contact', 'contact_website', 'contact_total', 'omni_contact')
      : acao(a, 'offsite_conversion.fb_pixel_complete_registration', 'omni_complete_registration', 'complete_registration'),
    // 22/12/2026: o 1º depósito (FTD) chega à Meta como Compra; é o resultado dos conjuntos que otimizam para Compra
    compras: acao(a, 'offsite_conversion.fb_pixel_purchase', 'omni_purchase', 'purchase'),
    eventosProprios: acao(a, 'offsite_conversion.fb_pixel_custom'),
    engajamento: acao(a, 'post_engagement'), reacoes: acao(a, 'post_reaction'), comentarios: acao(a, 'comment'),
    compartilhamentos: acao(a, 'post'), salvos: acao(a, 'onsite_conversion.post_save'),
    video3s: acao(a, 'video_view'), videoPlay: acao(r.video_play_actions, 'video_view'),
    thruplay: acao(r.video_thruplay_watched_actions, 'video_view'),
    p25: acao(r.video_p25_watched_actions, 'video_view'), p50: acao(r.video_p50_watched_actions, 'video_view'),
    p75: acao(r.video_p75_watched_actions, 'video_view'), p95: acao(r.video_p95_watched_actions, 'video_view'),
    p100: acao(r.video_p100_watched_actions, 'video_view'),
    _ok: gasto > 0 || impressoes > 0 || cliquesLink > 0,
  }
}
const limpar = ({ _ok, ...m }: ReturnType<typeof metricas>) => m

// 11/12/2026 (Tiago: "precisa mostrar todas as que estão ativas... em análise, em processamento... só não os
// INATIVOS; se estiver ativo mas parado porque foi reprovado, aparece com uma tag vermelha"). No ar = ligado
// na Meta, entregando ou não. O reprovado só conta quando o conjunto dele está ligado (a Meta diz DISAPPROVED
// mesmo com o conjunto pausado, e aí ele é inativo).
const VIVOS = new Set(['ACTIVE', 'PENDING_REVIEW', 'IN_PROCESS', 'WITH_ISSUES', 'PREAPPROVED', 'PENDING_BILLING_INFO'])
const noAr = (status: string, statusDoConjunto?: string) => VIVOS.has(status) || (status === 'DISAPPROVED' && VIVOS.has(statusDoConjunto ?? ''))

const RANKING: Record<string, string> = {
  ABOVE_AVERAGE: 'acima', AVERAGE: 'media', BELOW_AVERAGE_10: 'abaixo10', BELOW_AVERAGE_20: 'abaixo20', BELOW_AVERAGE_35: 'abaixo35', UNKNOWN: '',
}

function publico(t: any): string {
  if (!t) return ''
  const partes: string[] = []
  if (t.age_min || t.age_max) partes.push(`${t.age_min ?? 18}–${t.age_max ?? 65}${t.age_max === 65 ? '+' : ''} anos`)
  if (Array.isArray(t.genders) && t.genders.length === 1) partes.push(t.genders[0] === 1 ? 'homens' : 'mulheres')
  const g = t.geo_locations
  if (g?.countries?.length) partes.push(g.countries.join(', ') === 'BR' ? 'Brasil' : g.countries.join(', '))
  if (g?.regions?.length) partes.push(g.regions.map((r: any) => r.name).join(', '))
  if (g?.cities?.length) partes.push(`${g.cities.length} cidade${g.cities.length > 1 ? 's' : ''}`)
  const interesses = (t.flexible_spec ?? []).flatMap((f: any) => [...(f.interests ?? []), ...(f.behaviors ?? [])]).map((i: any) => i.name)
  if (interesses.length) partes.push(`interesses: ${interesses.slice(0, 4).join(', ')}${interesses.length > 4 ? '…' : ''}`)
  if (t.custom_audiences?.length) partes.push(`${t.custom_audiences.length} público${t.custom_audiences.length > 1 ? 's' : ''} personalizado${t.custom_audiences.length > 1 ? 's' : ''}`)
  if (t.targeting_automation?.advantage_audience === 1) partes.push('público Advantage+')
  return partes.join(' · ')
}

// 09/11/2026 (Tiago: "quero mais controles do público, tá muito vago, raso"): a segmentação de cada conjunto
// por inteiro, em partes, para a aba Público mostrar o que a Meta tem (não só a frase de resumo acima).
const TIPO_DE_LOCAL: Record<string, string> = { home: 'moram', recent: 'estiveram recentemente', travel_in: 'estão viajando', frequently_in: 'frequentam' }
function alvo(t: any) {
  if (!t) return null
  const g = t.geo_locations ?? {}
  const pais = (c: string) => (c === 'BR' ? 'Brasil' : c)
  const locais = [
    ...(g.countries ?? []).map(pais),
    ...(g.regions ?? []).map((r: any) => r.name),
    ...(g.cities ?? []).map((c: any) => `${c.name}${c.region ? ` (${c.region})` : ''}${c.radius ? ` + ${c.radius} ${c.distance_unit === 'kilometer' ? 'km' : 'mi'}` : ''}`),
    ...(g.zips ?? []).map((z: any) => `CEP ${z.name ?? z.key}`),
    ...(g.custom_locations ?? []).map((c: any) => c.name ?? `${c.radius} km de um ponto`),
  ]
  const ex = t.excluded_geo_locations ?? {}
  const nomes = (l: any[] | undefined) => (l ?? []).map((x: any) => (typeof x === 'string' ? x : String(x.name ?? x.id)))
  const flex = (t.flexible_spec ?? []) as any[]
  const interesses = flex.flatMap((f) => Object.entries(f).flatMap(([k, v]) => (Array.isArray(v) ? (v as any[]).map((x) => ({ tipo: k, nome: String(x.name ?? x.id) })) : [])))
  const exclusoes = Object.entries(t.exclusions ?? {}).flatMap(([k, v]) => (Array.isArray(v) ? (v as any[]).map((x) => ({ tipo: k, nome: String(x.name ?? x.id) })) : []))
  const posicoes = [
    ...(t.facebook_positions ?? []).map((x: string) => `facebook:${x}`), ...(t.instagram_positions ?? []).map((x: string) => `instagram:${x}`),
    ...(t.messenger_positions ?? []).map((x: string) => `messenger:${x}`), ...(t.audience_network_positions ?? []).map((x: string) => `audience_network:${x}`),
  ]
  return {
    locais, tiposDeLocal: ((g.location_types ?? []) as string[]).map((x) => TIPO_DE_LOCAL[x] ?? x),
    locaisFora: [...(ex.countries ?? []).map(pais), ...nomes(ex.regions), ...nomes(ex.cities)],
    idade: [n(t.age_min) || 18, n(t.age_max) || 65] as [number, number],
    sugestaoIdade: Array.isArray(t.age_range) && t.age_range.length === 2 ? [n(t.age_range[0]), n(t.age_range[1])] as [number, number] : null,
    generos: Array.isArray(t.genders) && t.genders.length === 1 ? (t.genders[0] === 1 ? 'homens' : 'mulheres') : 'todos',
    advantage: t.targeting_automation?.advantage_audience === 1,
    incluidos: (t.custom_audiences ?? []).map((a: any) => ({ id: String(a.id), nome: String(a.name ?? a.id) })),
    excluidos: (t.excluded_custom_audiences ?? []).map((a: any) => ({ id: String(a.id), nome: String(a.name ?? a.id) })),
    interesses, exclusoes,
    plataformas: (t.publisher_platforms ?? null) as string[] | null, posicoes,
    aparelhos: (t.device_platforms ?? []) as string[], sistemas: (t.user_os ?? []) as string[],
    modelos: nomes(t.user_device), idiomas: ((t.locales ?? []) as number[]).length, soWifi: (t.wireless_carrier ?? []).includes?.('Wifi') ?? false,
  }
}

async function painel(chave: string, cfg: Conta, de: string, ate: string) {
  const ct = cfg.resultado === 'contato'
  const act = `act_${cfg.conta}`
  const tr = JSON.stringify({ since: de, until: ate })
  const ins = (extra: Record<string, string>) => graph(chave, `${act}/insights`, { time_range: tr, fields: CAMPOS, limit: '500', filtering: SO_GF, ...UNIFICADO, ...extra })
  const avisos: string[] = []
  const talvez = async <T,>(nome: string, p: Promise<T>, padrao: T): Promise<T> => {
    try { return await p } catch (e) {
      if (e instanceof ErroDaMeta && e.codigo === 190) throw e
      avisos.push(`${nome}: ${(e as Error).message}`); return padrao
    }
  }

  // o pixel guarda no máximo 28 dias para trás
  const inicioPixel = Math.max(Date.parse(`${de}T03:00:00Z`), Date.now() - 27 * 864e5)
  const fimPixel = Math.min(Date.parse(`${ate}T03:00:00Z`) + 864e5, Date.now())

  const [conta, total, porDia, porCampanha, porConjunto, porAnuncio, campanhas, conjuntos, anuncios, idadeGenero, posicionamento, aparelho, regiao, pixel, idadeConj, posConj] = await Promise.all([
    graph(chave, act, { fields: 'name,currency,account_status,amount_spent,balance,spend_cap,timezone_name,disable_reason' }, 1).then((l) => l[0]),
    ins({ level: 'account' }),
    talvez('Dia a dia', ins({ level: 'account', time_increment: '1' }), []),
    talvez('Campanhas', ins({ level: 'campaign', fields: `${CAMPOS},campaign_id` }), []),
    talvez('Conjuntos', ins({ level: 'adset', fields: `${CAMPOS},adset_id` }), []),
    talvez('Anúncios', ins({ level: 'ad', fields: `${CAMPOS},ad_id,quality_ranking,engagement_rate_ranking,conversion_rate_ranking` }), []),
    talvez('Lista de campanhas', graph(chave, `${act}/campaigns`, { fields: 'id,name,status,effective_status,objective,daily_budget,lifetime_budget,start_time,stop_time,bid_strategy,created_time', limit: '200', filtering: JSON.stringify([{ field: 'name', operator: 'CONTAIN', value: PREFIXO }]) }, 3), []),
    // só os da GF: a conta do Naor tem centenas de anúncios de outros produtos, e pedir todos estoura o limite da Meta
    talvez('Lista de conjuntos', graph(chave, `${act}/adsets`, { fields: 'id,name,status,effective_status,campaign_id,daily_budget,lifetime_budget,optimization_goal,promoted_object,targeting,start_time,end_time', limit: '100', filtering: SO_GF }, 5), []),
    talvez('Lista de anúncios', graph(chave, `${act}/ads`, { fields: 'id,name,status,effective_status,adset_id,campaign_id,created_time,creative{id,thumbnail_url,image_url,title,body,object_type,call_to_action_type,video_id,url_tags}', thumbnail_width: '320', thumbnail_height: '320', limit: '50', filtering: SO_GF }, 8), []),
    talvez('Idade e gênero', ins({ level: 'account', breakdowns: 'age,gender' }), []),
    talvez('Posicionamentos', ins({ level: 'account', breakdowns: 'publisher_platform,platform_position' }), []),
    talvez('Aparelhos', ins({ level: 'account', breakdowns: 'device_platform' }), []),
    talvez('Estados', ins({ level: 'account', breakdowns: 'region' }), []),
    fimPixel > inicioPixel
      ? graph(chave, `${cfg.pixel}/stats`, { aggregation: 'event', start_time: String(Math.floor(inicioPixel / 1000)), end_time: String(Math.floor(fimPixel / 1000)) }, 20)
        .then((l) => ({ ok: true as const, l })).catch((e) => ({ ok: false as const, erro: (e as Error).message }))
      : Promise.resolve({ ok: true as const, l: [] as any[] }),
    // 09/11/2026: quem viu e quem se cadastrou em cada conjunto (a aba Público abre conjunto por conjunto)
    talvez('Idade e gênero por conjunto', ins({ level: 'adset', fields: 'adset_id,spend,impressions,inline_link_clicks,actions,conversions', breakdowns: 'age,gender' }), []),
    talvez('Posicionamentos por conjunto', ins({ level: 'adset', fields: 'adset_id,spend,impressions,inline_link_clicks,actions,conversions', breakdowns: 'publisher_platform,platform_position' }), []),
  ])

  const gf = new Set(campanhas.map((c: any) => c.id))
  const conjuntosGf = conjuntos.filter((c: any) => gf.has(c.campaign_id)), anunciosGf = anuncios.filter((a: any) => gf.has(a.campaign_id))
  const mapa = (l: any[], campo: string) => new Map(l.map((r) => [String(r[campo]), metricas(r, ct)]))
  const mCamp = mapa(porCampanha, 'campaign_id'), mConj = mapa(porConjunto, 'adset_id'), mAd = mapa(porAnuncio, 'ad_id')
  const rank = new Map(porAnuncio.map((r: any) => [String(r.ad_id), { qualidade: RANKING[r.quality_ranking] ?? '', engajamento: RANKING[r.engagement_rate_ranking] ?? '', conversao: RANKING[r.conversion_rate_ranking] ?? '' }]))
  const vazio = limpar(metricas({}, ct))
  // só entra na lista o que existiu no período: entregou, está no ar ou foi criado dentro dele
  const doPeriodo = (m: any, status: string, criado?: string) => m?._ok || VIVOS.has(status) || (criado && criado.slice(0, 10) >= de)
  const stConj = new Map<string, string>(conjuntosGf.map((c: any) => [String(c.id), String(c.effective_status ?? '')]))

  const eventos = new Map<string, number>(), eventosDia = new Map<string, Record<string, number>>()
  if (pixel.ok) for (const b of pixel.l) {
    const dia = new Date(Date.parse(b.start_time) - 3 * 3600e3).toISOString().slice(0, 10)
    for (const e of b.data ?? []) {
      eventos.set(e.value, (eventos.get(e.value) ?? 0) + n(e.count))
      const d = eventosDia.get(dia) ?? {}; d[e.value] = (d[e.value] ?? 0) + n(e.count); eventosDia.set(dia, d)
    }
  }

  // 22/12/2026 (Tiago: "mostrar depósitos na campanha de Compra"): o resultado de cada conjunto é o evento que ELE otimiza,
  // como no Gerenciador. 'compra' = depósito; sem nada = o resultado do parceiro (contato no /v, cadastro no /n);
  // 'misto' = campanha com conjuntos dos dois tipos (o Gerenciador também não soma).
  const deCompra = new Set<string>(conjuntosGf.filter((c: any) => c.promoted_object?.custom_event_type === 'PURCHASE').map((c: any) => String(c.id)))
  const daCampanha = (id: string) => {
    const s = conjuntosGf.filter((c: any) => String(c.campaign_id) === String(id)), k = s.filter((c: any) => deCompra.has(String(c.id))).length
    return !k ? undefined : k === s.length ? 'compra' : 'misto'
  }

  const quebra = (l: any[], chaves: string[]) => l.map((r) => ({ ...Object.fromEntries(chaves.map((k) => [k, String(r[k] ?? '')])), ...limpar(metricas(r, ct)) }))
    .sort((a, b) => b.gasto - a.gasto)

  return {
    conta: { id: cfg.conta, nome: conta?.name ?? '', moeda: conta?.currency ?? 'BRL', status: n(conta?.account_status), gastoTotal: n(conta?.amount_spent) / 100,
             saldo: n(conta?.balance) / 100, limite: n(conta?.spend_cap) / 100, fuso: conta?.timezone_name ?? '', motivo: n(conta?.disable_reason) },
    periodo: { de, ate },
    total: total[0] ? limpar(metricas(total[0], ct)) : vazio,
    porDia: porDia.map((r: any) => ({ dia: r.date_start, ...limpar(metricas(r, ct)) })),
    campanhas: campanhas.map((c: any) => ({ c, m: mCamp.get(c.id) })).filter(({ c, m }) => doPeriodo(m, c.effective_status, c.created_time)).map(({ c, m }) => ({
      id: c.id, nome: c.name, status: c.effective_status, ligado: c.status === 'ACTIVE', objetivo: c.objective, orcDia: n(c.daily_budget) / 100, orcTotal: n(c.lifetime_budget) / 100,
      inicio: c.start_time ?? null, fim: c.stop_time ?? null, lance: c.bid_strategy ?? null, resultado: daCampanha(c.id), m: m ? limpar(m) : vazio,
    })),
    conjuntos: conjuntosGf.map((c: any) => ({ c, m: mConj.get(c.id) })).filter(({ c, m }) => doPeriodo(m, c.effective_status, c.start_time)).map(({ c, m }) => ({
      id: c.id, nome: c.name, status: c.effective_status, ligado: c.status === 'ACTIVE', campanhaId: c.campaign_id, orcDia: n(c.daily_budget) / 100, orcTotal: n(c.lifetime_budget) / 100,
      // 05/11/2026: o começo e o fim, para o orçamento total virar "por dia" na tela (as cópias de escala)
      inicio: c.start_time ?? null, fim: c.end_time ?? null,
      otimizacao: c.optimization_goal ?? '', publico: publico(c.targeting), alvo: alvo(c.targeting), resultado: deCompra.has(String(c.id)) ? 'compra' : undefined, m: m ? limpar(m) : vazio,
    })),
    anuncios: anunciosGf.map((a: any) => ({ a, m: mAd.get(a.id) })).filter(({ a, m }) => doPeriodo(m, a.effective_status, a.created_time) || noAr(a.effective_status, stConj.get(String(a.adset_id)))).map(({ a, m }) => ({
      id: a.id, nome: a.name, status: a.effective_status, ligado: a.status === 'ACTIVE', noAr: noAr(a.effective_status, stConj.get(String(a.adset_id))), campanhaId: a.campaign_id, conjuntoId: a.adset_id, criadoEm: a.created_time, resultado: deCompra.has(String(a.adset_id)) ? 'compra' : undefined,
      criativo: { miniatura: a.creative?.thumbnail_url ?? null, imagem: a.creative?.image_url ?? null, titulo: a.creative?.title ?? '', texto: a.creative?.body ?? '',
                  tipo: a.creative?.video_id ? 'video' : a.creative?.object_type === 'SHARE' && !a.creative?.image_url ? 'carrossel' : 'imagem', cta: a.creative?.call_to_action_type ?? '',
                  marcacoes: a.creative?.url_tags ?? '' },
      ranking: rank.get(a.id) ?? { qualidade: '', engajamento: '', conversao: '' }, m: m ? limpar(m) : vazio,
    })),
    quebras: {
      idadeGenero: quebra(idadeGenero, ['age', 'gender']),
      posicionamento: quebra(posicionamento, ['publisher_platform', 'platform_position']),
      aparelho: quebra(aparelho, ['device_platform']),
      regiao: quebra(regiao, ['region']),
      // só o que a tela usa por conjunto, para a resposta não crescer demais
      porConjunto: [...(idadeConj as any[]).map((r) => ({ tipo: 'idade', conjunto: String(r.adset_id), chave: `${r.age}|${r.gender}`, r })),
        ...(posConj as any[]).map((r) => ({ tipo: 'posicao', conjunto: String(r.adset_id), chave: `${r.publisher_platform}|${r.platform_position}`, r }))]
        .map(({ tipo, conjunto, chave, r }) => { const m = metricas(r, ct); return { tipo, conjunto, chave, gasto: m.gasto, impressoes: m.impressoes, cliquesLink: m.cliquesLink, cadastros: deCompra.has(conjunto) ? m.compras : m.cadastros } })
        .filter((x) => x.gasto > 0 || x.cadastros > 0),
    },
    pixel: pixel.ok
      ? { id: cfg.pixel, eventos: [...eventos].map(([nome, total]) => ({ nome, total })).sort((a, b) => b.total - a.total),
          porDia: [...eventosDia].map(([dia, ev]) => ({ dia, ev })).sort((a, b) => a.dia.localeCompare(b.dia)), desde: new Date(inicioPixel).toISOString() }
      : { id: cfg.pixel, erro: pixel.erro },
    avisos,
    em: new Date().toISOString(),
  }
}

/* ------------------------------------------------------------------ a ponte (sem chave própria) */

const SOMAVEIS = ['gasto', 'impressoes', 'alcance', 'cliques', 'cliquesLink', 'lpv', 'viewContent', 'leads', 'cadastros', 'compras', 'eventosProprios', 'engajamento', 'reacoes',
  'comentarios', 'compartilhamentos', 'salvos', 'video3s', 'videoPlay', 'thruplay', 'p25', 'p50', 'p75', 'p95', 'p100']
/** Soma linhas de métricas e refaz as taxas a partir das somas (o alcance somado é aproximado). */
function somar(lista: any[]) {
  const t: Record<string, number> = Object.fromEntries(SOMAVEIS.map((k) => [k, 0]))
  for (const d of lista) for (const k of SOMAVEIS) t[k] += n(d?.[k])
  return {
    ...t, frequencia: t.alcance ? t.impressoes / t.alcance : 0, ctrLink: t.impressoes ? (t.cliquesLink / t.impressoes) * 100 : 0,
    ctr: t.impressoes ? (t.cliques / t.impressoes) * 100 : 0, cpcLink: t.cliquesLink ? t.gasto / t.cliquesLink : 0, cpm: t.impressoes ? (t.gasto / t.impressoes) * 1000 : 0,
  }
}
const agrupar = <T,>(l: T[], chave: (x: T) => string) => { const m = new Map<string, T[]>(); for (const x of l) { const k = chave(x); m.set(k, [...(m.get(k) ?? []), x]) } return m }

async function daPonte(marca: string, parceiro: string, de: string, ate: string, pixel: string) {
  const f = `marca=eq.${marca}&parceiro=eq.${parceiro}`
  const ler = async (t: string, extra = '') => { const r = await rest(`${t}?${f}${extra}`); return r.ok ? await r.json() : [] }
  const [estado] = await ler('meta_ponte_estado', '&select=conta,atualizado_em')
  if (!estado) return null
  const periodo = `&dia=gte.${de}&dia=lte.${ate}`
  const [dias, entidades, quebras, px] = await Promise.all([
    ler('meta_ponte_dia', `${periodo}&select=dia,id,dados&limit=20000`), ler('meta_ponte_entidade', '&select=tipo,id,dados&limit=5000'),
    ler('meta_ponte_quebra', `${periodo}&select=dia,tipo,chave,dados&limit=20000`), ler('meta_ponte_pixel', `${periodo}&select=dia,evento,total&limit=5000`),
  ])
  const porAd = agrupar(dias as any[], (d) => d.id)
  const m = (lista: any[] | undefined) => somar((lista ?? []).map((d) => d.dados))
  const ent = (tipo: string) => (entidades as any[]).filter((e) => e.tipo === tipo)
  const doPeriodo = (mm: any, status: string) => mm.gasto > 0 || mm.impressoes > 0 || VIVOS.has(status)
  const stConj = new Map<string, string>(ent('conjunto').map((e) => [String(e.id), String(e.dados?.status ?? '')]))
  const camp = agrupar(dias as any[], (d) => String(d.dados?.campanhaId ?? '')), conj = agrupar(dias as any[], (d) => String(d.dados?.conjuntoId ?? ''))
  const eventos = new Map<string, number>(), eventosDia = new Map<string, Record<string, number>>()
  for (const e of px as any[]) {
    eventos.set(e.evento, (eventos.get(e.evento) ?? 0) + n(e.total))
    const d = eventosDia.get(e.dia) ?? {}; d[e.evento] = (d[e.evento] ?? 0) + n(e.total); eventosDia.set(e.dia, d)
  }
  const quebra = (tipo: string, chaves: string[]) => [...agrupar((quebras as any[]).filter((q) => q.tipo === tipo), (q) => q.chave)]
    .map(([chave, l]) => ({ ...Object.fromEntries(chaves.map((k, i) => [k, chave.split('|')[i] ?? ''])), ...somar(l.map((q) => q.dados)) })).sort((a, b) => b.gasto - a.gasto)
  const c = estado.conta ?? {}
  return {
    conta: { id: String(c.id ?? ''), nome: c.nome ?? '', moeda: c.moeda ?? 'BRL', status: n(c.status) || 1, gastoTotal: n(c.gastoTotal), saldo: 0, limite: 0, fuso: c.fuso ?? 'America/Sao_Paulo', motivo: 0 },
    periodo: { de, ate },
    total: somar((dias as any[]).map((d) => d.dados)),
    porDia: [...agrupar(dias as any[], (d) => d.dia)].map(([dia, l]) => ({ dia, ...m(l) })).sort((a, b) => a.dia.localeCompare(b.dia)),
    campanhas: ent('campanha').map((e) => ({ id: e.id, nome: e.dados.nome ?? '', status: e.dados.status ?? '', objetivo: e.dados.objetivo ?? '', orcDia: n(e.dados.orcDia), orcTotal: n(e.dados.orcTotal), inicio: e.dados.inicio ?? null, fim: null, lance: null, m: m(camp.get(e.id)) }))
      .filter((x) => doPeriodo(x.m, x.status)),
    conjuntos: ent('conjunto').map((e) => ({ id: e.id, nome: e.dados.nome ?? '', status: e.dados.status ?? '', campanhaId: e.dados.campanhaId ?? '', orcDia: n(e.dados.orcDia), orcTotal: n(e.dados.orcTotal), otimizacao: e.dados.otimizacao ?? '', publico: e.dados.publico ?? '', m: m(conj.get(e.id)) }))
      .filter((x) => doPeriodo(x.m, x.status)),
    anuncios: ent('anuncio').map((e) => ({
      id: e.id, nome: e.dados.nome ?? '', status: e.dados.status ?? '', noAr: noAr(String(e.dados.status ?? ''), stConj.get(String(e.dados.conjuntoId ?? ''))),
      campanhaId: e.dados.campanhaId ?? '', conjuntoId: e.dados.conjuntoId ?? '', criadoEm: e.dados.criadoEm ?? '',
      criativo: { miniatura: e.dados.miniatura ?? null, imagem: e.dados.imagem ?? null, titulo: e.dados.titulo ?? '', texto: e.dados.texto ?? '', tipo: e.dados.tipo ?? 'imagem', cta: e.dados.cta ?? '', marcacoes: e.dados.marcacoes ?? '' },
      ranking: { qualidade: e.dados.qualidade ?? '', engajamento: e.dados.engajamento ?? '', conversao: e.dados.conversao ?? '' }, m: m(porAd.get(e.id)),
    })).filter((x) => doPeriodo(x.m, x.status) || x.noAr),
    quebras: {
      idadeGenero: quebra('idadeGenero', ['age', 'gender']), posicionamento: quebra('posicionamento', ['publisher_platform', 'platform_position']),
      aparelho: quebra('aparelho', ['device_platform']), regiao: quebra('regiao', ['region']),
    },
    pixel: { id: pixel, eventos: [...eventos].map(([nome, total]) => ({ nome, total })).sort((a, b) => b.total - a.total),
             porDia: [...eventosDia].map(([dia, ev]) => ({ dia, ev })).sort((a, b) => a.dia.localeCompare(b.dia)), desde: `${de}T03:00:00Z` },
    avisos: [], em: estado.atualizado_em, ponte: { em: estado.atualizado_em },
  }
}

async function anuncio(chave: string, cfg: Conta, id: string, de: string, ate: string) {
  const ct = cfg.resultado === 'contato'
  const tr = JSON.stringify({ since: de, until: ate })
  const filtro = JSON.stringify([{ field: 'ad.id', operator: 'EQUAL', value: id }])
  const ins = (extra: Record<string, string>) => graph(chave, `act_${cfg.conta}/insights`, { time_range: tr, fields: CAMPOS, level: 'ad', filtering: filtro, limit: '500', ...UNIFICADO, ...extra })
  const [porDia, idadeGenero, posicionamento] = await Promise.all([
    ins({ time_increment: '1' }), ins({ breakdowns: 'age,gender' }).catch(() => []), ins({ breakdowns: 'publisher_platform,platform_position' }).catch(() => []),
  ])
  return {
    porDia: porDia.map((r: any) => ({ dia: r.date_start, ...limpar(metricas(r, ct)) })),
    idadeGenero: idadeGenero.map((r: any) => ({ age: r.age, gender: r.gender, ...limpar(metricas(r, ct)) })),
    posicionamento: posicionamento.map((r: any) => ({ publisher_platform: r.publisher_platform, platform_position: r.platform_position, ...limpar(metricas(r, ct)) })),
  }
}

/**
 * Quando a Meta recusa a chave com um erro genérico ("API access blocked", permissão…), descobre
 * o motivo de verdade: o debug_token diz de qual app é a chave, as permissões e as contas que ela
 * alcança. A resposta vira um passo a passo para quem gerou a chave.
 */
async function diagnostico(chave: string, cfg: { conta: string }, e: ErroDaMeta): Promise<string> {
  const detalhe = `Resposta da Meta: ${e.message}${e.codigo ? ` (código ${e.codigo}${e.sub ? `/${e.sub}` : ''})` : ''}`
  let info: any = null
  try { info = (await graph(chave, 'debug_token', { input_token: chave }, 1))[0]?.data } catch { /* a própria consulta falhou */ }
  if (!info) return `A Meta não deixou nem conferir a chave. Gere uma nova no usuário do sistema e cole de novo.\n${detalhe}`
  const app = info.application ? `o app “${info.application}”` : 'o app da chave'
  const linkApp = info.app_id ? ` (developers.facebook.com/apps/${info.app_id})` : ''
  if (info.is_valid === false) return `A chave não vale mais. Gere uma nova, com validade Nunca, e cole de novo.\n${detalhe}`
  const escopos: string[] = info.scopes ?? []
  const faltam = ['ads_read', 'ads_management'].filter((x) => !escopos.includes(x))
  if (faltam.length === 2) return `A chave foi gerada sem as permissões de anúncio. Ao gerar o token, marque ads_read e ads_management (e business_management).\n${detalhe}`
  const alcance = (info.granular_scopes ?? []).filter((g: any) => g.scope === 'ads_read' || g.scope === 'ads_management').flatMap((g: any) => g.target_ids ?? [])
  if (alcance.length && !alcance.includes(cfg.conta) && !alcance.includes(`act_${cfg.conta}`)) {
    return `A chave não alcança a conta de anúncios ${cfg.conta}. Em Usuários do sistema › Atribuir ativos, adicione essa conta com controle total e gere o token de novo.\n${detalhe}`
  }
  if (e.codigo === 200 || /blocked/i.test(e.message)) {
    return `A Meta bloqueou ${app}${linkApp} para a API de anúncios. Acontece quando o app está restrito, em análise ou sem o produto Marketing API. Abra o app e veja o aviso no painel; se o app estiver restrito, gere a chave com outro app do mesmo negócio.\n${detalhe}`
  }
  return detalhe
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
  if (req.method !== 'POST') return json({ erro: 'Use POST' }, 405)
  let d: Record<string, unknown>
  try { d = await req.json() } catch { return json({ erro: 'Corpo inválido' }, 400) }
  const marca = String(d.marca ?? ''), parceiro = String(d.parceiro ?? '')
  if (!CONTAS[marca]?.[parceiro]) return json({ erro: 'Esse parceiro não tem conta de anúncios ligada.' }, 400)

  // o admin geral, ou o admin do parceiro com acesso total, e este só a conta do próprio parceiro (05/11/2026)
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  const acesso = await acessoDoAdmin(req.headers.get('apikey') ?? '', token, marca, parceiro)
  if (!acesso.pleno) return json({ erro: 'Só a administração vê os anúncios.' }, 403)
  if (acesso.parceiro && acesso.parceiro !== parceiro) return json({ erro: 'Esta conta de anúncios é de outro parceiro.' }, 403)

  const cfg = (await contaDe(marca, parceiro))!

  // trocar a conta: ver o que a chave enxerga e escolher (não depende do período)
  if (d.acao === 'descobrir' || d.acao === 'escolher') {
    const k = await rest(`config_servicos?chave=eq.META_ADS_${marca.toUpperCase()}_${parceiro.toUpperCase()}&select=valor`)
    const chaveP = k.ok ? (await k.json())[0]?.valor as string | undefined : undefined
    if (!chaveP) return json({ semChave: true })
    try {
      const [contas, paginas] = await Promise.all([
        graph(chaveP, 'me/adaccounts', { fields: 'account_id,name,account_status,currency,business{id,name}', limit: '100' }, 3),
        graph(chaveP, 'me/accounts', { fields: 'id,name,instagram_business_account{id,username}', limit: '100' }, 3).catch(() => []),
      ])
      const comPixels = await Promise.all(contas.slice(0, 30).map(async (c: any) => ({
        id: String(c.account_id), nome: c.name ?? '', status: Number(c.account_status ?? 0), moeda: c.currency ?? '', negocio: c.business?.name ?? '',
        pixels: (await graph(chaveP, `act_${c.account_id}/adspixels`, { fields: 'id,name', limit: '50' }, 1).catch(() => [])).map((x: any) => ({ id: String(x.id), nome: x.name ?? '' })),
      })))
      const pags = paginas.map((x: any) => ({ id: String(x.id), nome: x.name ?? '', instagram: x.instagram_business_account ? { id: String(x.instagram_business_account.id), usuario: x.instagram_business_account.username ?? '' } : null }))
      if (d.acao === 'descobrir') return json({ atual: { conta: cfg.conta, pixel: cfg.pixel, pagina: cfg.pagina ?? null }, contas: comPixels, paginas: pags })
      // escolher: só vale o que a própria chave alcança
      const c = comPixels.find((x) => x.id === String(d.conta ?? ''))
      if (!c) return json({ erro: 'Essa chave não alcança essa conta de anúncios.' }, 400)
      const px = c.pixels.find((x: any) => x.id === String(d.pixel ?? ''))
      if (!px) return json({ erro: 'Escolha um pixel dessa conta.' }, 400)
      const pg = d.pagina ? pags.find((x: any) => x.id === String(d.pagina)) : null
      if (d.pagina && !pg) return json({ erro: 'Essa chave não alcança essa página.' }, 400)
      const valor: Conta = { conta: c.id, contaNome: c.nome, pixel: px.id, pixelNome: px.nome,
        ...(pg ? { pagina: pg.id, paginaNome: pg.nome, instagram: pg.instagram?.id ?? '', usuario: pg.instagram?.usuario ?? '' } : {}) }
      const g = await rest('config_servicos?on_conflict=chave', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' },
        body: JSON.stringify({ chave: `META_CONTA_${marca.toUpperCase()}_${parceiro.toUpperCase()}`, valor: JSON.stringify(valor), atualizado_em: new Date().toISOString() }) })
      if (!g.ok) return json({ erro: 'Não consegui guardar a conta escolhida.' }, 500)
      await rest(`meta_ads_cache?chave=like.${encodeURIComponent(`${marca}:${parceiro}:`)}*`, { method: 'DELETE' })
      return json({ ok: true, conta: valor })
    } catch (e) {
      if (e instanceof ErroDaMeta && e.codigo === 190) return json({ chaveInvalida: true, erro: 'A Meta não aceitou a chave (venceu ou foi trocada). Cole uma nova.' })
      return json({ erro: e instanceof ErroDaMeta ? await diagnostico(chaveP, cfg, e) : (e as Error).message }, 502)
    }
  }

  // 08/11/2026, Tiago: "quando eu clicar nos anúncios, quero ver o criativo, assistir o vídeo, ver o mock-up de
  // como aparece no celular, nos stories...". A Meta devolve a prévia pronta de cada posicionamento (um iframe
  // assinado, que toca o vídeo). O arquivo do vídeo só sai para os vídeos subidos na conta de anúncios; o de um
  // post da página a chave não alcança, e aí o vídeo toca pela prévia.
  if (d.acao === 'previa') {
    const id = String(d.id ?? '')
    if (!/^\d{5,30}$/.test(id)) return json({ erro: 'Anúncio inválido.' }, 400)
    const k = await rest(`config_servicos?chave=eq.META_ADS_${marca.toUpperCase()}_${parceiro.toUpperCase()}&select=valor`)
    const chaveP = k.ok ? (await k.json())[0]?.valor as string | undefined : undefined
    if (!chaveP) return json({ semChave: true })
    const FORMATOS: Array<[string, string]> = [
      ['INSTAGRAM_STORY', 'Stories do Instagram'], ['INSTAGRAM_REELS', 'Reels do Instagram'], ['INSTAGRAM_STANDARD', 'Feed do Instagram'],
      ['MOBILE_FEED_STANDARD', 'Feed do Facebook'], ['FACEBOOK_STORY_MOBILE', 'Stories do Facebook'], ['FACEBOOK_REELS_MOBILE', 'Reels do Facebook'],
    ]
    // 08/11/2026 (Tiago: "experiência ruim, lento"): a tela pede um formato por vez (o primeiro aparece na hora e os
    // outros vêm por trás), em português, e cada resposta fica 50 min guardada (o endereço da Meta vale algumas horas)
    const umaPrevia = async (formato: string, nome: string) => {
      const l = await graph(chaveP, `${id}/previews`, { ad_format: formato, locale: 'pt_BR' }, 1).catch(() => [])
      const corpo = String(l[0]?.body ?? '')
      const src = (/src="([^"]+)"/.exec(corpo)?.[1] ?? '').replace(/&amp;/g, '&')
      // só o endereço de prévia da própria Meta vai para a tela
      if (!/^https:\/\/(business|www)\.facebook\.com\/ads\/api\/preview_iframe\.php\?/.test(src)) return null
      const largura = Number(/width="(\d+)"/.exec(corpo)?.[1] ?? 320), altura = Number(/height="(\d+)"/.exec(corpo)?.[1] ?? 568)
      return { formato, nome, src, largura, altura }
    }
    const doVideo = async () => {
      const [ad] = await graph(chaveP, id, { fields: 'creative{video_id,object_type}' }, 1)
      const vid = ad?.creative?.video_id ? String(ad.creative.video_id) : ''
      return vid
        ? await graph(chaveP, vid, { fields: 'source,picture,length' }, 1)
          .then((l) => (/^https:\/\/[a-z0-9.-]+\.fbcdn\.net\//.test(String(l[0]?.source ?? '')) ? { url: String(l[0].source), capa: l[0].picture ?? null, duracao: n(l[0].length) } : null))
          .catch(() => null)
        : null
    }
    const guardado = async <T,>(nome: string, fazer: () => Promise<T>): Promise<T> => {
      const g = await rest(`meta_ads_cache?chave=eq.${encodeURIComponent(nome)}&em=gte.${new Date(Date.now() - 50 * 60e3).toISOString()}&select=dados`)
      const linha = g.ok ? (await g.json())[0] : null
      if (linha) return linha.dados as T
      const dados = await fazer()
      // "sem prévia" pode ser só um tropeço da Meta: só guarda o que veio
      if (dados !== null) await rest('meta_ads_cache?on_conflict=chave', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ chave: nome, dados, em: new Date().toISOString() }) })
      return dados
    }
    try {
      if (d.formato === 'video') return json({ video: await guardado(`previa:${marca}:${parceiro}:${id}:video`, doVideo) })
      if (d.formato) {
        const f = FORMATOS.find(([x]) => x === d.formato)
        if (!f) return json({ erro: 'Formato inválido.' }, 400)
        return json({ previa: await guardado(`previa:${marca}:${parceiro}:${id}:${f[0]}`, () => umaPrevia(f[0], f[1])) })
      }
      // o pedido antigo (todos os formatos de uma vez)
      const [previas, video] = await Promise.all([Promise.all(FORMATOS.map(([f, nome]) => umaPrevia(f, nome))), doVideo().catch(() => null)])
      return json({ previas: previas.filter(Boolean), video })
    } catch (e) {
      if (e instanceof ErroDaMeta && e.codigo === 190) return json({ chaveInvalida: true, erro: 'A Meta não aceitou a chave (venceu ou foi trocada). Cole uma nova.' })
      return json({ erro: e instanceof ErroDaMeta ? `A Meta não mostrou a prévia: ${e.message}` : (e as Error).message }, 502)
    }
  }

  // 08/11/2026, Tiago: "a api da meta permite puxar os históricos de pagamento? saldo pendente pra pagar etc".
  // A GF Victor caiu em carência (cartão sem limite, 3 cobranças recusadas) e só vimos pelo selo da conta.
  // Cobrança: situação, o que ainda não foi cobrado, a forma de pagamento e as cobranças dos últimos 30 dias
  // (atividades da conta). Pagar continua só na Cobrança da Meta (o link vai junto).
  if (d.acao === 'cobranca') {
    const k = await rest(`config_servicos?chave=eq.META_ADS_${marca.toUpperCase()}_${parceiro.toUpperCase()}&select=valor`)
    const chaveP = k.ok ? (await k.json())[0]?.valor as string | undefined : undefined
    if (!chaveP) return json({ semChave: true })
    if (!cfg.conta) return json({ escolherConta: true })
    const act = `act_${cfg.conta}`
    const semTravar = <T,>(p: Promise<T>): Promise<T | null> => p.catch((e) => { if (e instanceof ErroDaMeta && e.codigo === 190) throw e; return null })
    try {
      const desde = String(Math.floor((Date.now() - 30 * 864e5) / 1000))
      const [conta, cartao, atividades] = await Promise.all([
        graph(chaveP, act, { fields: 'currency,account_status,disable_reason,balance,amount_spent,spend_cap,is_prepay_account' }, 1).then((l) => l[0]),
        // a forma de pagamento pede permissão de cobrança; sem ela, o resto aparece igual
        semTravar(graph(chaveP, act, { fields: 'funding_source_details' }, 1).then((l) => l[0]?.funding_source_details?.display_string as string | undefined)),
        semTravar(graph(chaveP, `${act}/activities`, { fields: 'event_type,event_time,extra_data', since: desde, limit: '200' }, 3)),
      ])
      const SITUACAO: Record<string, number> = { 'active': 1, 'disabled': 2, 'unsettled': 3, 'pending risk review': 7, 'pending settlement': 8, 'in grace period': 9, 'pending closure': 100, 'closed': 101 }
      const extra = (x: unknown) => { try { return typeof x === 'string' ? JSON.parse(x) : (x ?? {}) } catch { return {} } }
      const eventos = (atividades ?? []).flatMap((a: any) => {
        const t = String(a.event_type ?? ''), x = extra(a.extra_data), em = String(a.event_time ?? '')
        const valor = x?.type === 'payment_amount' && x.new_value != null ? n(x.new_value) / 100 : null
        const tipo = t === 'ad_account_billing_charge' ? 'cobrada'
          : t === 'ad_account_billing_charge_failed' || t === 'ad_account_billing_decline' ? 'recusada'
          : t === 'ad_account_billing_refund' ? 'estorno'
          : t.startsWith('ad_account_billing_chargeback') ? 'contestada'
          : t === 'ad_account_update_status' ? 'situacao' : null
        if (!tipo) return []
        if (tipo === 'situacao') {
          const para = SITUACAO[String(x?.new_value ?? '').toLowerCase()] ?? 0, antes = SITUACAO[String(x?.old_value ?? '').toLowerCase()] ?? 0
          return [{ tipo, em, valor: null, de: antes, para }]
        }
        return [{ tipo, em, valor, de: null, para: null }]
      }).sort((a: any, b: any) => b.em.localeCompare(a.em))
      return json({
        conta: { status: n(conta?.account_status), motivo: n(conta?.disable_reason), moeda: conta?.currency ?? 'BRL',
          naoCobrado: n(conta?.balance) / 100, gastoTotal: n(conta?.amount_spent) / 100, limite: n(conta?.spend_cap) / 100,
          prePago: !!conta?.is_prepay_account, cartao: cartao ?? null },
        eventos, historico: atividades !== null,
        link: `https://business.facebook.com/billing_hub/accounts/details?asset_id=${cfg.conta}`, em: new Date().toISOString(),
      })
    } catch (e) {
      if (e instanceof ErroDaMeta && e.codigo === 190) return json({ chaveInvalida: true, erro: 'A Meta não aceitou a chave (venceu ou foi trocada). Cole uma nova.' })
      return json({ erro: e instanceof ErroDaMeta ? `A Meta não mostrou a cobrança: ${e.message}` : (e as Error).message }, 502)
    }
  }

  const data = /^\d{4}-\d{2}-\d{2}$/
  const de = String(d.de ?? ''), ate = String(d.ate ?? '')
  if (!data.test(de) || !data.test(ate) || de > ate) return json({ erro: 'Período inválido.' }, 400)

  const c = await rest(`config_servicos?chave=eq.META_ADS_${marca.toUpperCase()}_${parceiro.toUpperCase()}&select=valor,atualizado_em`)
  const linha = c.ok ? (await c.json())[0] : null
  if (!linha?.valor) {
    // sem chave própria: os números que a tarefa do Claude trouxe pela integração (a ponte)
    const ponte = cfg.semPonte ? null : await daPonte(marca, parceiro, de, ate, cfg.pixel)
    if (!ponte) return json({ semChave: true })
    if (d.acao === 'resumo') return json({ total: ponte.total, em: ponte.em })
    if (d.acao === 'anuncio') {
      const id = String(d.id ?? '')
      return json({ porDia: ponte.porDia.length ? (await (async () => {
        const r = await rest(`meta_ponte_dia?marca=eq.${marca}&parceiro=eq.${parceiro}&id=eq.${encodeURIComponent(id)}&dia=gte.${de}&dia=lte.${ate}&select=dia,dados&order=dia`)
        return (r.ok ? await r.json() : []).map((x: any) => ({ dia: x.dia, ...somar([x.dados]) }))
      })()) : [], idadeGenero: [], posicionamento: [] })
    }
    return json(ponte)
  }
  const chave = linha.valor as string
  // chave guardada, conta ainda não escolhida (o /v novo): a tela abre a escolha
  if (!cfg.conta) return json({ escolherConta: true })

  try {
    // o funil ao vivo: só o total do período, uma consulta (a tela pede a cada minuto)
    if (d.acao === 'resumo') {
      const l = await graph(chave, `act_${cfg.conta}/insights`, { time_range: JSON.stringify({ since: de, until: ate }), fields: CAMPOS, level: 'account', filtering: SO_GF, ...UNIFICADO }, 1)
      const ct = cfg.resultado === 'contato'
      return json({ total: l[0] ? limpar(metricas(l[0], ct)) : limpar(metricas({}, ct)), em: new Date().toISOString() })
    }
    if (d.acao === 'anuncio') {
      const id = String(d.id ?? '')
      if (!/^\d{5,30}$/.test(id)) return json({ erro: 'Anúncio inválido.' }, 400)
      return json(await anuncio(chave, cfg, id, de, ate))
    }
    const nome = `${marca}:${parceiro}:${de}:${ate}`
    if (!d.forcar) {
      const cache = await rest(`meta_ads_cache?chave=eq.${encodeURIComponent(nome)}&em=gte.${new Date(Date.now() - 300e3).toISOString()}&select=dados`)
      const guardado = cache.ok ? (await cache.json())[0] : null
      if (guardado) return json({ ...guardado.dados, chaveEm: linha.atualizado_em, doCache: true })
    }
    const dados = await painel(chave, cfg, de, ate)
    await rest('meta_ads_cache?on_conflict=chave', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify({ chave: nome, dados, em: new Date().toISOString() }) })
    return json({ ...dados, chaveEm: linha.atualizado_em })
  } catch (e) {
    if (e instanceof ErroDaMeta && e.codigo === 190) return json({ chaveInvalida: true, erro: 'A Meta não aceitou a chave (venceu ou foi trocada). Cole uma nova.' })
    if (e instanceof ErroDaMeta && [4, 17, 32, 613, 80004].includes(e.codigo)) return json({ erro: 'A Meta pediu uma pausa nas consultas. Tente de novo em alguns minutos.' }, 429)
    if (e instanceof ErroDaMeta) return json({ erro: await diagnostico(chave, cfg, e) }, 502)
    return json({ erro: `A Meta respondeu: ${(e as Error).message}` }, 502)
  }
})
