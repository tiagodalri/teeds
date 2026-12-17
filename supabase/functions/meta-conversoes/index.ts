// Pixel do parceiro pelo servidor: API de Conversões da Meta (02/11/2026).
//
// As páginas de cadastro (captura-globalfly/captura.js) mandam o evento ao pixel no
// navegador e chamam esta função com o MESMO event_id. Daqui o evento vai à Meta com
// e-mail, celular e nome embaralhados (SHA-256), IP e aparelho de quem se cadastrou.
// A Meta junta os dois envios e conta uma vez só.
//
// POST { marca, parceiro, evento, event_id, email, url, fbp?, fbc?, externo? }
//
// 17/11/2026, sem e-mail: o Contact do quiz do /trafego ("Garantir minha vaga", que abre o WhatsApp) e os
// marcos do funil (QuizComecou, QuizAprovado, QuizConcluido, AssistiuVSL<n>_75), que o pixel do Naor descarta
// no navegador por serem "eventos não verificados" e que por aqui chegam.
// POST { marca, parceiro, evento, event_id, visitante, url, fbp?, fbc?, dados? }. Vale só para o navegador que
// passou pela /trafego do parceiro nas últimas 2 h (Contact, aprovado e concluído: que chegou ao fim do quiz);
// a Meta reconhece a pessoa pelo id do navegador, fbp, fbc, IP e aparelho.
//
// Só manda o que é de um cadastro de verdade: o e-mail tem de estar em
// leads_capturados (últimas 48 h, pela página do parceiro). Cada event_id vai uma vez
// só (meta_conversoes). Sem a chave do parceiro em config_servicos
// (META_CAPI_<MARCA>_<PARCEIRO>, ou a da conta de anúncios META_ADS_<MARCA>_<PARCEIRO>),
// anota 'sem-chave' e não manda nada.

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICO = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const GRAPH = 'https://graph.facebook.com/v24.0'
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

// O mesmo mapa de captura.js e src/core/teeds/pixelDoParceiro.ts
const PIXELS: Record<string, Record<string, string>> = { globalfly: { n: '1625935188283999', v: '1104312792216322' } }
const SITES: Record<string, string> = { globalfly: 'https://globalflytrade.com/' }
// 19/11/2026: Subscribe = cadastro concluído no /n (a campanha de Vendas otimizada para Assinatura)
const EVENTOS = new Set(['Lead', 'CompleteRegistration', 'Subscribe'])
const EVENTOS_DO_QUIZ = new Set(['Contact', 'QuizComecou', 'QuizAprovado', 'QuizConcluido', 'AssistiuVSL1_75', 'AssistiuVSL2_75', 'AssistiuVSL3_75'])
// o que o navegador tem de ter registrado antes: o Contact e o concluído pedem o aprovado (que sai antes, ao chegar no fim); os outros, a visita à /trafego (o aprovado vai junto com o registro dele, então não pode esperar por ele)
const PRE_REQUISITO: Record<string, string> = { Contact: 'quiz-aprovado', QuizConcluido: 'quiz-aprovado' }
const ID_NAVEGADOR = /^[A-Za-z0-9]{8,40}$/
const ID_META = /^fb\.\d\.\d+\.[\w-]+$/

const rest = (caminho: string, init: RequestInit = {}) => fetch(`${SUPABASE_URL}/rest/v1/${caminho}`, {
  ...init,
  headers: { apikey: SERVICO, Authorization: `Bearer ${SERVICO}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
})

async function sha256(texto: string): Promise<string> {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto))
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')
}
// A Meta pede minúsculas, sem acento e sem espaço nas pontas
const limpo = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '')

async function anotar(id: number, situacao: string, detalhe: string | null) {
  await rest(`meta_conversoes?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify({ situacao, detalhe: detalhe?.slice(0, 300) ?? null }) })
}

// a chave só do pixel; sem ela, a da conta de anúncios (Administração › Anúncios), se tiver acesso ao pixel
async function chaveDoPixel(marca: string, parceiro: string, pixel: string): Promise<{ chave: string | null; pixel: string }> {
  const sufixo = `${marca.toUpperCase()}_${parceiro.toUpperCase()}`
  const cfg = await rest(`config_servicos?chave=in.(META_CAPI_${sufixo},META_ADS_${sufixo},META_CONTA_${sufixo})&select=chave,valor`)
  const chaves: Array<{ chave: string; valor: string }> = cfg.ok ? await cfg.json() : []
  const chave = (chaves.find((c) => c.chave.startsWith('META_CAPI_')) ?? chaves.find((c) => c.chave.startsWith('META_ADS_')))?.valor ?? null
  // o pixel da conta escolhida em Administração › Anúncios (03/11/2026), por cima do mapa
  try { const o = JSON.parse(chaves.find((c) => c.chave.startsWith('META_CONTA_'))?.valor ?? 'null'); if (o?.pixel) pixel = String(o.pixel) } catch { /* fica o do mapa */ }
  return { chave, pixel }
}

async function enviar(linha: number, pixel: string, chave: string, evento: Record<string, unknown>): Promise<Response> {
  try {
    const meta = await fetch(`${GRAPH}/${pixel}/events?access_token=${encodeURIComponent(chave)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: [evento] }),
    })
    const resposta = await meta.json().catch(() => ({}))
    if (!meta.ok) { await anotar(linha, 'erro', resposta?.error?.message ?? `HTTP ${meta.status}`); return json({ ok: false, motivo: 'erro-meta' }) }
    await anotar(linha, 'enviado', null)
    return json({ ok: true })
  } catch (e) {
    await anotar(linha, 'erro', (e as Error).message)
    return json({ ok: false, motivo: 'erro-rede' })
  }
}

// o fim do quiz do /trafego, sem e-mail (ver o topo)
async function contatoDoQuiz(req: Request, d: Record<string, unknown>, marca: string, parceiro: string, evento: string, eventId: string, pixelDoMapa: string): Promise<Response> {
  const visitante = String(d.visitante ?? '')
  if (!ID_NAVEGADOR.test(visitante)) return json({ ok: false }, 400)
  const desde = new Date(Date.now() - 2 * 3600_000).toISOString()
  const exigido = PRE_REQUISITO[evento]
  const r = await rest(`rastreio_eventos?select=id&marca=eq.${marca}&parceiro=eq.${parceiro}&visitante=eq.${visitante}${exigido ? `&evento=eq.${exigido}` : ''}&pagina=eq.${encodeURIComponent(`/${parceiro}/trafego`)}&criado_em=gte.${desde}&limit=1`)
  const chegou = r.ok ? (await r.json())[0] : null
  if (!chegou) return json({ ok: false, motivo: 'sem-quiz' })

  // 17/12/2026: guarda o navegador do visitante (aparelho, IP, fbp/fbc) para o FTD do WhatsApp ir à Meta como Compra do
  // site (nicochat-marcos lê de meta_visitantes). A cada evento do quiz, os dados mais novos; o que vier vazio não apaga.
  const navegador: Record<string, unknown> = { marca, parceiro, visitante, atualizado_em: new Date().toISOString() }
  const ipDoPedido = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim()
  if (ipDoPedido) navegador.ip = ipDoPedido.slice(0, 60)
  if (req.headers.get('user-agent')) navegador.ua = String(req.headers.get('user-agent')).slice(0, 400)
  if (ID_META.test(String(d.fbp ?? ''))) navegador.fbp = d.fbp
  if (ID_META.test(String(d.fbc ?? ''))) navegador.fbc = d.fbc
  if (String(d.url ?? '').startsWith(SITES[marca])) navegador.pagina = String(d.url).slice(0, 500)
  await rest('meta_visitantes?on_conflict=marca,parceiro,visitante', {
    method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(navegador),
  }).catch(() => null)

  // cada evento uma vez por navegador e por dia (o event_id do navegador vai junto para a Meta juntar os dois)
  const ins = await rest('meta_conversoes?select=id&on_conflict=marca,parceiro,event_id', {
    method: 'POST', headers: { Prefer: 'return=representation,resolution=ignore-duplicates' },
    body: JSON.stringify({ marca, parceiro, evento, event_id: `${evento}-${visitante}-${new Date().toISOString().slice(0, 10)}`, lead_id: null, detalhe: eventId }),
  })
  const linha = ins.ok ? (await ins.json())[0] : null
  if (!linha) return json({ ok: true, motivo: 'ja-enviado' })

  const { chave, pixel } = await chaveDoPixel(marca, parceiro, pixelDoMapa)
  if (!chave) { await anotar(linha.id, 'sem-chave', null); return json({ ok: true, motivo: 'sem-chave' }) }

  const url = String(d.url ?? '')
  const user_data: Record<string, unknown> = {
    external_id: [await sha256(visitante)],
    country: [await sha256('br')],
    client_ip_address: (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || undefined,
    client_user_agent: req.headers.get('user-agent') ?? undefined,
  }
  if (ID_META.test(String(d.fbp ?? ''))) user_data.fbp = d.fbp
  if (ID_META.test(String(d.fbc ?? ''))) user_data.fbc = d.fbc
  const extra = d.dados && typeof d.dados === 'object' ? d.dados as Record<string, unknown> : {}
  const custom_data: Record<string, string> = {}
  for (const [k, v] of Object.entries(extra).slice(0, 5)) if (/^[a-z_]{1,30}$/.test(k) && (typeof v === 'string' || typeof v === 'number')) custom_data[k] = String(v).slice(0, 60)
  return enviar(linha.id, pixel, chave, {
    event_name: evento, event_time: Math.floor(Date.now() / 1000), event_id: eventId, action_source: 'website',
    event_source_url: url.startsWith(SITES[marca]) ? url.slice(0, 500) : `${SITES[marca]}${parceiro}/trafego`, user_data, custom_data,
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
  if (req.method !== 'POST') return json({ erro: 'Use POST' }, 405)
  let d: Record<string, unknown>
  try { d = await req.json() } catch { return json({ erro: 'Corpo inválido' }, 400) }

  const marca = String(d.marca ?? ''), parceiro = String(d.parceiro ?? ''), evento = String(d.evento ?? '')
  const eventId = String(d.event_id ?? ''), email = String(d.email ?? '').trim().toLowerCase()
  const pixel = PIXELS[marca]?.[parceiro]
  if (pixel && EVENTOS_DO_QUIZ.has(evento) && /^[A-Za-z0-9-_]{8,80}$/.test(eventId)) return contatoDoQuiz(req, d, marca, parceiro, evento, eventId, pixel)
  if (!pixel || !EVENTOS.has(evento) || !/^[A-Za-z0-9-]{8,80}$/.test(eventId) || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json({ ok: false }, 400)
  const url = String(d.url ?? '')
  const pagina = url.startsWith(SITES[marca]) ? url.slice(0, 500) : `${SITES[marca]}${parceiro}/cadastro/`

  // só um cadastro de verdade, recente e que veio pela página do parceiro
  const desde = new Date(Date.now() - 48 * 3600_000).toISOString()
  const r = await rest(`leads_capturados?select=id,nome,telefone_normalizado,parceiro,pagina&marca=eq.${marca}&email_normalizado=eq.${encodeURIComponent(email)}&atualizado_em=gte.${desde}&order=atualizado_em.desc&limit=1`)
  const lead = r.ok ? (await r.json())[0] : null
  const doParceiro = lead && (lead.parceiro === parceiro || String(lead.pagina ?? '').includes(`/${parceiro}/`))
  if (!doParceiro) return json({ ok: false, motivo: 'sem-cadastro' })

  // cada event_id uma vez só (a linha única segura dois envios ao mesmo tempo)
  const ins = await rest('meta_conversoes?select=id&on_conflict=marca,parceiro,event_id', {
    method: 'POST', headers: { Prefer: 'return=representation,resolution=ignore-duplicates' },
    body: JSON.stringify({ marca, parceiro, evento, event_id: eventId, lead_id: lead.id }),
  })
  const linha = ins.ok ? (await ins.json())[0] : null
  if (!linha) return json({ ok: true, motivo: 'ja-enviado' })

  const { chave, pixel: pixelFinal } = await chaveDoPixel(marca, parceiro, pixel)
  if (!chave) { await anotar(linha.id, 'sem-chave', null); return json({ ok: true, motivo: 'sem-chave' }) }

  const partes = String(lead.nome ?? '').trim().split(/\s+/)
  let tel = String(lead.telefone_normalizado ?? '').replace(/\D/g, '')
  if (tel.length === 10 || tel.length === 11) tel = `55${tel}`
  const externo = String(d.externo ?? '')
  const user_data: Record<string, unknown> = {
    em: [await sha256(email)],
    country: [await sha256('br')],
    client_ip_address: (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || undefined,
    client_user_agent: req.headers.get('user-agent') ?? undefined,
  }
  if (tel.length >= 12) user_data.ph = [await sha256(tel)]
  if (limpo(partes[0] ?? '')) user_data.fn = [await sha256(limpo(partes[0]))]
  if (partes.length > 1 && limpo(partes.at(-1)!)) user_data.ln = [await sha256(limpo(partes.at(-1)!))]
  if (/^[A-Za-z0-9]{8,40}$/.test(externo)) user_data.external_id = [await sha256(externo)]
  if (/^fb\.\d\.\d+\.[\w-]+$/.test(String(d.fbp ?? ''))) user_data.fbp = d.fbp
  if (/^fb\.\d\.\d+\.[\w-]+$/.test(String(d.fbc ?? ''))) user_data.fbc = d.fbc

  return enviar(linha.id, pixelFinal, chave, { event_name: evento, event_time: Math.floor(Date.now() / 1000), event_id: eventId, action_source: 'website', event_source_url: pagina, user_data })
})
