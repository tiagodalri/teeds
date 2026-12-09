/**
 * O pixel do TikTok do parceiro (10/12/2026, Tiago: anúncios do Victor também no TikTok, "faça tudo isso você
 * mesmo"). Anda junto com o pixel da Meta (pixelDoParceiro.ts): os mesmos pontos da plataforma chamam os dois,
 * com o mesmo código de evento, para o TikTok juntar o envio do navegador com o do servidor (tiktok-eventos).
 * Vale só na vitrine de quem tem pixel do TikTok (hoje o /v, conta "NatLeva Viagens Ltda1209" no Business
 * Center GlobalFly) e nunca em teste local nem na prévia do admin.
 *
 * O TikTok tem nomes próprios para alguns eventos: o Lead da Meta vira SubmitForm e o Purchase vira
 * CompletePayment. Os marcos do funil (QuizAprovado, ClicouCadastrar…) vão como eventos próprios. Os de
 * comportamento miúdo (rolou, clicou, tempo na página) ficam só na Meta e na nossa central.
 */
import { MARCA } from '../../marca'
import { SUPABASE } from './config'
import { vitrine } from './parceiro'

const PIXELS: Partial<Record<string, Record<string, string>>> = {
  globalfly: { v: 'DCCSE6BC77UAPO29V36G' },
}
/** O código do pixel do TikTok do parceiro nesta plataforma, se ele tiver um. */
export const pixelTiktokDoParceiro = (marca: string, codigo: string): string | null => PIXELS[marca]?.[codigo] ?? null

/** Nome no TikTok de cada evento da Meta (o que não está aqui e não está em PROPRIOS não vai). */
const NOMES: Record<string, string> = {
  ViewContent: 'ViewContent', Lead: 'SubmitForm', CompleteRegistration: 'CompleteRegistration', Contact: 'Contact',
  Subscribe: 'Subscribe', InitiateCheckout: 'InitiateCheckout', AddToCart: 'AddToCart', AddPaymentInfo: 'AddPaymentInfo',
  Purchase: 'CompletePayment', Search: 'Search', AddToWishlist: 'AddToWishlist',
}
const PROPRIOS = new Set([
  'StartTrial', 'Schedule', 'CustomizeProduct', 'ClicouCadastrar', 'ComecouCadastro', 'ClicouEntrar', 'SimulouLucro', 'Entrou', 'AcessoLiberado',
  'AssistiuLive', 'AtivouNotificacoes', 'BaixouApp', 'EntrouNaPlataforma', 'RespondeuQuestionario',
  'QuizComecou', 'QuizAprovado', 'QuizConcluido', 'AssistiuVSL1_75', 'AssistiuVSL2_75', 'AssistiuVSL3_75',
])
/** O nome do evento no TikTok, ou null se ele não vai ao TikTok. */
export const nomeNoTiktok = (nome: string): string | null => NOMES[nome] ?? (PROPRIOS.has(nome) ? nome : null)

type Ttq = { page: () => void; track: (e: string, p?: Record<string, unknown>, o?: Record<string, unknown>) => void; identify: (d: Record<string, unknown>) => void; load: (id: string, o?: Record<string, unknown>) => void }
declare global { interface Window { ttq?: Ttq; TiktokAnalyticsObject?: string } }

const LOCAL = /^(localhost|127\.|\[::1\])/
let pronto = false
const jaContou = new Set<string>()

function lerJson<T>(chave: string): T | null { try { return JSON.parse(localStorage.getItem(chave) ?? 'null') as T } catch { return null } }
const cookie = (nome: string) => decodeURIComponent(document.cookie.match(new RegExp(`(?:^|; )${nome}=([^;]*)`))?.[1] ?? '')

/** O ttclid do anúncio: vem no endereço e fica guardado 7 dias, para o cadastro de depois ainda saber de onde veio. */
function ttclid(): string {
  try {
    const doEndereco = new URLSearchParams(location.search).get('ttclid')
    if (doEndereco && /^[\w.-]{8,500}$/.test(doEndereco)) { localStorage.setItem('gf.ttclid', JSON.stringify({ v: doEndereco, em: Date.now() })); return doEndereco }
    const g = lerJson<{ v?: string; em?: number }>('gf.ttclid')
    return g?.v && g.em && Date.now() - g.em < 7 * 864e5 ? g.v : ''
  } catch { return '' }
}

/** Quem está usando (o SDK do TikTok embaralha e-mail e telefone no aparelho antes de enviar). */
export interface QuemUsaTiktok { email?: string | null; telefone?: string | null }
let quem: QuemUsaTiktok = {}

function identificar(): void {
  const cap = lerJson<{ email?: string; tel?: string }>('gf-captacao') ?? {}
  const email = (quem.email || cap.email || '').trim().toLowerCase()
  const tel = String(quem.telefone || cap.tel || '').replace(/\D/g, '')
  const visitante = lerJson<string>('globalfly.visitante')
  const d: Record<string, string> = {}
  if (email) d.email = email
  if (tel.length === 10 || tel.length === 11) d.phone_number = `+55${tel}`
  if (visitante) d.external_id = visitante
  if (Object.keys(d).length) window.ttq?.identify(d)
}

function carregar(): boolean {
  if (pronto) return true
  if (typeof window === 'undefined' || LOCAL.test(location.hostname)) return false
  try { if (sessionStorage.getItem('gf.previa') === '1') return false } catch { /* segue */ }
  const id = PIXELS[MARCA.id]?.[vitrine()]
  if (!id) return false
  if (!window.ttq) {
    // o mesmo carregador que o TikTok entrega no Gerenciador de Eventos, sem o page() automático
    /* eslint-disable */
    ;(function (w: any, d: Document, t: string) {
      w.TiktokAnalyticsObject = t; const ttq = w[t] = w[t] || []
      ttq.methods = ['page', 'track', 'identify', 'instances', 'debug', 'on', 'off', 'once', 'ready', 'alias', 'group', 'enableCookie', 'disableCookie']
      ttq.setAndDefer = function (o: any, e: string) { o[e] = function () { o.push([e].concat(Array.prototype.slice.call(arguments, 0))) } }
      for (let i = 0; i < ttq.methods.length; i++) ttq.setAndDefer(ttq, ttq.methods[i])
      ttq.instance = function (n: string) { const e = ttq._i[n] || []; for (let k = 0; k < ttq.methods.length; k++) ttq.setAndDefer(e, ttq.methods[k]); return e }
      ttq.load = function (e: string, n?: Record<string, unknown>) {
        const u = 'https://analytics.tiktok.com/i18n/pixel/events.js'
        ttq._i = ttq._i || {}; ttq._i[e] = []; ttq._i[e]._u = u; ttq._t = ttq._t || {}; ttq._t[e] = +new Date(); ttq._o = ttq._o || {}; ttq._o[e] = n || {}
        const s = d.createElement('script'); s.type = 'text/javascript'; s.async = true; s.src = `${u}?sdkid=${e}&lib=${t}`
        const p = d.getElementsByTagName('script')[0]; p.parentNode!.insertBefore(s, p)
      }
    })(window, document, 'ttq')
    /* eslint-enable */
  }
  window.ttq!.load(id)
  ttclid() // guarda o ttclid do anúncio já na chegada
  identificar()
  window.ttq!.page()
  pronto = true
  return true
}

const codigoNovo = (nome: string) => `${nome}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`

/** O que vai ao servidor junto (o TikTok reconhece a pessoa pelo cookie _ttp e pelo ttclid do anúncio). */
function doNavegador(): Record<string, string> {
  return { ttp: cookie('_ttp'), ttclid: ttclid(), url: location.origin + location.pathname, visitante: lerJson<string>('globalfly.visitante') ?? '' }
}

/**
 * Manda um evento ao pixel do TikTok do parceiro. `codigo`: o mesmo da Meta, quando existe (cadastros levam o
 * código da pessoa). `email`: a conversão vai também pelo servidor (tiktok-eventos), que confere o cadastro.
 */
export function eventoDoTiktok(nome: string, dados?: Record<string, unknown>, umaVez = false, email?: string, codigo?: string): void {
  try {
    const noTiktok = nomeNoTiktok(nome)
    if (!noTiktok || !carregar() || !window.ttq) return
    const chave = `${nome}:${JSON.stringify(dados ?? {})}`
    if (umaVez && jaContou.has(chave)) return
    jaContou.add(chave)
    if (email) { quem = { ...quem, email }; identificar() }
    const eventId = codigo ?? codigoNovo(nome)
    window.ttq.track(noTiktok, dados ?? {}, { event_id: eventId })
    if (email) {
      void fetch(`${SUPABASE.url}/functions/v1/tiktok-eventos`, {
        method: 'POST', keepalive: true, headers: { 'content-type': 'application/json', apikey: SUPABASE.anonKey },
        body: JSON.stringify({ marca: MARCA.id, parceiro: vitrine(), evento: nome, event_id: eventId, email, ...doNavegador() }),
      }).catch(() => { /* o pixel do navegador já contou */ })
    }
  } catch { /* o pixel nunca atrapalha a plataforma */ }
}

/** Evento de quem ainda não deu e-mail (o fim do quiz da /trafego): navegador e servidor, com o mesmo código. */
export function eventoDoTiktokComServidor(nome: string, codigo: string, dados?: Record<string, unknown>): void {
  try {
    const noTiktok = nomeNoTiktok(nome)
    if (!noTiktok || !pixelTiktokDoParceiro(MARCA.id, vitrine()) || typeof window === 'undefined' || LOCAL.test(location.hostname)) return
    try { if (sessionStorage.getItem('gf.previa') === '1') return } catch { /* segue */ }
    if (carregar() && window.ttq) window.ttq.track(noTiktok, dados ?? {}, { event_id: codigo })
    void fetch(`${SUPABASE.url}/functions/v1/tiktok-eventos`, {
      method: 'POST', keepalive: true, headers: { 'content-type': 'application/json', apikey: SUPABASE.anonKey },
      body: JSON.stringify({ marca: MARCA.id, parceiro: vitrine(), evento: nome, event_id: codigo, dados: dados ?? {}, ...doNavegador() }),
    }).catch(() => { /* o pixel do navegador já contou */ })
  } catch { /* idem */ }
}

/** Abre o pixel (page) quando a plataforma sabe quem está usando (ou que ninguém está logado). */
export function iniciarPixelDoTiktok(usuario?: QuemUsaTiktok | null): void {
  try { if (usuario) quem = usuario; if (carregar()) identificar() } catch { /* idem */ }
}
