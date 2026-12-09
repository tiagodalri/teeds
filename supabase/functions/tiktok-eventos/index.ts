// Pixel do TikTok do parceiro pelo servidor: Events API do TikTok (10/12/2026).
//
// O irmão de meta-conversoes. O navegador manda o evento ao pixel do TikTok e chama esta função com o MESMO
// event_id; daqui ele vai ao TikTok com e-mail, celular e id do navegador embaralhados (SHA-256), IP, aparelho,
// o cookie _ttp e o ttclid do anúncio. O TikTok junta os dois envios e conta uma vez só.
//
// POST { marca, parceiro, evento, event_id, email, url, ttp?, ttclid?, visitante? }   (cadastro: Lead, CompleteRegistration, Subscribe)
// POST { marca, parceiro, evento, event_id, visitante, url, ttp?, ttclid?, dados? }  (fim do quiz da /trafego, sem e-mail)
//
// As mesmas travas da meta-conversoes: o cadastro tem de estar em leads_capturados (48 h, página do parceiro);
// o evento do quiz tem de vir de um navegador que passou pela /trafego do parceiro (2 h). Cada event_id vai uma
// vez só (tiktok_eventos). Sem a chave TIKTOK_EVENTS_<MARCA>_<PARCEIRO> em config_servicos, anota 'sem-chave'.

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICO = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const API = 'https://business-api.tiktok.com/open_api/v1.3/event/track/'
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

// O mesmo mapa de src/core/teeds/pixelTiktok.ts e captura-globalfly/captura.js
const PIXELS: Record<string, Record<string, string>> = { globalfly: { v: 'DCCSE6BC77UAPO29V36G' } }
const SITES: Record<string, string> = { globalfly: 'https://globalflytrade.com/' }
// o nome no TikTok (o Lead da Meta é o SubmitForm do TikTok)
const NOMES: Record<string, string> = { Lead: 'SubmitForm', CompleteRegistration: 'CompleteRegistration', Subscribe: 'Subscribe', Contact: 'Contact' }
const EVENTOS = new Set(['Lead', 'CompleteRegistration', 'Subscribe'])
const EVENTOS_DO_QUIZ = new Set(['Contact', 'QuizComecou', 'QuizAprovado', 'QuizConcluido', 'AssistiuVSL1_75', 'AssistiuVSL2_75', 'AssistiuVSL3_75'])
const PRE_REQUISITO: Record<string, string> = { Contact: 'quiz-aprovado', QuizConcluido: 'quiz-aprovado' }
const ID_NAVEGADOR = /^[A-Za-z0-9]{8,40}$/
const TTP = /^[\w.-]{8,120}$/
const TTCLID = /^[\w.-]{8,500}$/

const rest = (caminho: string, init: RequestInit = {}) => fetch(`${SUPABASE_URL}/rest/v1/${caminho}`, {
  ...init,
  headers: { apikey: SERVICO, Authorization: `Bearer ${SERVICO}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
})

async function sha256(texto: string): Promise<string> {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto))
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')
}

// O código de um cadastro é da pessoa (o mesmo de pixelDoParceiro.ts e captura.js, idDaPessoa): <evento>-<hash do e-mail>.
// Exigir esse formato impede que alguém que saiba um e-mail recente mande vários "cadastros" trocando o código.
function idDaPessoa(email: string): string {
  const t = email.trim().toLowerCase()
  let a = 0x811c9dc5, b = 0x01000193
  for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 16777619) >>> 0; b = Math.imul(b ^ c, 2246822519) >>> 0 }
  return a.toString(36) + b.toString(36)
}

async function anotar(id: number, situacao: string, detalhe: string | null) {
  await rest(`tiktok_eventos?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify({ situacao, detalhe: detalhe?.slice(0, 300) ?? null }) })
}

async function chaveDoPixel(marca: string, parceiro: string): Promise<string | null> {
  const r = await rest(`config_servicos?chave=eq.TIKTOK_EVENTS_${marca.toUpperCase()}_${parceiro.toUpperCase()}&select=valor`)
  return r.ok ? ((await r.json())[0]?.valor ?? null) : null
}

/** Uma linha nova em tiktok_eventos; null se o event_id já foi. */
async function novaLinha(marca: string, parceiro: string, evento: string, eventId: string, leadId: string | null, detalhe: string | null): Promise<number | null> {
  const ins = await rest('tiktok_eventos?select=id&on_conflict=marca,parceiro,event_id', {
    method: 'POST', headers: { Prefer: 'return=representation,resolution=ignore-duplicates' },
    body: JSON.stringify({ marca, parceiro, evento, event_id: eventId, lead_id: leadId, detalhe }),
  })
  return ins.ok ? ((await ins.json())[0]?.id ?? null) : null
}

async function enviar(linha: number, pixel: string, chave: string, evento: Record<string, unknown>): Promise<Response> {
  try {
    const tt = await fetch(API, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'Access-Token': chave },
      body: JSON.stringify({ event_source: 'web', event_source_id: pixel, data: [evento] }),
    })
    const resposta = await tt.json().catch(() => ({}))
    if (!tt.ok || (resposta?.code ?? 0) !== 0) { await anotar(linha, 'erro', resposta?.message ?? `HTTP ${tt.status}`); return json({ ok: false, motivo: 'erro-tiktok' }) }
    await anotar(linha, 'enviado', null)
    return json({ ok: true })
  } catch (e) {
    await anotar(linha, 'erro', (e as Error).message)
    return json({ ok: false, motivo: 'erro-rede' })
  }
}

function doNavegador(req: Request, d: Record<string, unknown>): Record<string, unknown> {
  const u: Record<string, unknown> = {
    ip: (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || undefined,
    user_agent: req.headers.get('user-agent') ?? undefined,
  }
  if (TTP.test(String(d.ttp ?? ''))) u.ttp = d.ttp
  if (TTCLID.test(String(d.ttclid ?? ''))) u.ttclid = d.ttclid
  return u
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
  if (req.method !== 'POST') return json({ erro: 'Use POST' }, 405)
  let d: Record<string, unknown>
  try { d = await req.json() } catch { return json({ erro: 'Corpo inválido' }, 400) }

  const marca = String(d.marca ?? ''), parceiro = String(d.parceiro ?? ''), evento = String(d.evento ?? '')
  const eventId = String(d.event_id ?? ''), email = String(d.email ?? '').trim().toLowerCase()
  const pixel = PIXELS[marca]?.[parceiro]
  const url = String(d.url ?? '')
  if (!pixel) return json({ ok: false }, 400)

  // ---------------------------------------------------------------- fim do quiz da /trafego, sem e-mail
  if (EVENTOS_DO_QUIZ.has(evento) && !email) {
    const visitante = String(d.visitante ?? '')
    if (!/^[A-Za-z0-9-_]{8,80}$/.test(eventId) || !ID_NAVEGADOR.test(visitante)) return json({ ok: false }, 400)
    const desde = new Date(Date.now() - 2 * 3600_000).toISOString()
    const exigido = PRE_REQUISITO[evento]
    const r = await rest(`rastreio_eventos?select=id&marca=eq.${marca}&parceiro=eq.${parceiro}&visitante=eq.${visitante}${exigido ? `&evento=eq.${exigido}` : ''}&pagina=eq.${encodeURIComponent(`/${parceiro}/trafego`)}&criado_em=gte.${desde}&limit=1`)
    if (!(r.ok && (await r.json())[0])) return json({ ok: false, motivo: 'sem-quiz' })
    // cada evento uma vez por navegador e por dia
    const linha = await novaLinha(marca, parceiro, evento, `${evento}-${visitante}-${new Date().toISOString().slice(0, 10)}`, null, eventId)
    if (!linha) return json({ ok: true, motivo: 'ja-enviado' })
    const chave = await chaveDoPixel(marca, parceiro)
    if (!chave) { await anotar(linha, 'sem-chave', null); return json({ ok: true, motivo: 'sem-chave' }) }
    const extra = d.dados && typeof d.dados === 'object' ? d.dados as Record<string, unknown> : {}
    const properties: Record<string, string> = {}
    for (const [k, v] of Object.entries(extra).slice(0, 5)) if (/^[a-z_]{1,30}$/.test(k) && (typeof v === 'string' || typeof v === 'number')) properties[k] = String(v).slice(0, 60)
    return enviar(linha, pixel, chave, {
      event: NOMES[evento] ?? evento, event_time: Math.floor(Date.now() / 1000), event_id: eventId,
      user: { external_id: await sha256(visitante), ...doNavegador(req, d) },
      page: { url: url.startsWith(SITES[marca]) ? url.slice(0, 500) : `${SITES[marca]}${parceiro}/trafego` }, properties,
    })
  }

  // ---------------------------------------------------------------- cadastro (com e-mail)
  if (!EVENTOS.has(evento) || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || eventId !== `${evento}-${idDaPessoa(email)}`) return json({ ok: false }, 400)
  const desde = new Date(Date.now() - 48 * 3600_000).toISOString()
  const r = await rest(`leads_capturados?select=id,telefone_normalizado,parceiro,pagina&marca=eq.${marca}&email_normalizado=eq.${encodeURIComponent(email)}&atualizado_em=gte.${desde}&order=atualizado_em.desc&limit=1`)
  const lead = r.ok ? (await r.json())[0] : null
  const doParceiro = lead && (lead.parceiro === parceiro || String(lead.pagina ?? '').includes(`/${parceiro}/`))
  if (!doParceiro) return json({ ok: false, motivo: 'sem-cadastro' })

  const linha = await novaLinha(marca, parceiro, evento, eventId, lead.id, null)
  if (!linha) return json({ ok: true, motivo: 'ja-enviado' })
  const chave = await chaveDoPixel(marca, parceiro)
  if (!chave) { await anotar(linha, 'sem-chave', null); return json({ ok: true, motivo: 'sem-chave' }) }

  let tel = String(lead.telefone_normalizado ?? '').replace(/\D/g, '')
  if (tel.length === 10 || tel.length === 11) tel = `55${tel}`
  const visitante = String(d.visitante ?? '')
  const user: Record<string, unknown> = { email: await sha256(email), ...doNavegador(req, d) }
  if (tel.length >= 12) user.phone = await sha256(`+${tel}`)
  if (ID_NAVEGADOR.test(visitante)) user.external_id = await sha256(visitante)
  return enviar(linha, pixel, chave, {
    event: NOMES[evento] ?? evento, event_time: Math.floor(Date.now() / 1000), event_id: eventId, user,
    page: { url: url.startsWith(SITES[marca]) ? url.slice(0, 500) : `${SITES[marca]}${parceiro}/cadastro/` },
  })
})
