/**
 * Abas dentro da plataforma (08/12/2026, Tiago: "às vezes eu estou no painel transmitindo uma live dentro
 * do aplicativo do computador e quero abrir uma aba para fazer operação… igual no Google Chrome").
 *
 * No computador, a plataforma ganha uma barra fina de abas no topo. A primeira aba é a própria janela
 * ("principal"); cada aba nova é a plataforma inteira aberta num quadro (`?aba=<id>`), com conta, corretora
 * e I.A. próprias, como uma aba do Chrome. Trocar de aba não para nada: as de trás continuam rodando.
 *
 * O PAINEL DO AO VIVO NUNCA VAI PARA A TRANSMISSÃO (pedido do Tiago: "jamais pode ser compartilhado por
 * engano… pode até criar um bloqueio"). A aba que mostra o painel se declara "protegida" (marcarProtegida).
 * Quando a tela compartilhada pela própria plataforma (botão Tela da live) pode estar mostrando esta janela
 * e uma aba protegida vai para a frente, o motor da live congela a imagem que sai para os alunos na última
 * imagem de antes (motor.ts, congelamento). A barra avisa o motor ANTES de mostrar o painel (indo), e só
 * solta a imagem um pouco depois de sair dele, para a captura nunca levar um quadro do painel.
 *
 * Conversa: a barra (no documento de cima) manda o estado das abas para cada quadro por postMessage; cada
 * aba conta para a barra a tela em que está, se é protegida e se está compartilhando a tela.
 */
import { MARCA } from '../marca'
import type { WorkspacePage } from '../components/WorkspaceNav'

const parametros = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams()
const noTopo = typeof window !== 'undefined' && window.top === window

/** O nome desta aba: "principal" na janela, ou o id do quadro. */
export const ID_DA_ABA: string = (() => {
  const a = parametros.get('aba')
  return !noTopo && a && /^[a-z0-9-]{4,40}$/.test(a) ? a : 'principal'
})()
/** Esta página é uma aba aberta dentro da barra (um quadro). */
export const EM_ABA = ID_DA_ABA !== 'principal'

/** A barra de abas aparece só na janela de cima, no computador de verdade (mouse e tela larga), fora da janela solta. */
export function podeTerAbas(): boolean {
  if (!noTopo || EM_ABA || parametros.get('janela') || typeof matchMedia !== 'function') return false
  return matchMedia('(min-width: 1024px) and (hover: hover) and (pointer: fine)').matches
}

/** O que a barra conta para todas as abas. */
export interface EstadoDasAbas {
  /** A aba na frente. */
  ativa: string
  /** A aba que está indo para a frente (a imagem já congela antes de ela aparecer). */
  indo: string | null
  /** Quantas abas a janela tem (1 = sem abas extras). */
  quantas: number
  /** A aba na frente (ou indo) é protegida (o painel do ao vivo). */
  frenteProtegida: boolean
  /** O id desta janela (a marca de captura dela é `${MARCA.id}:${janela}`). */
  janela: string
  /** Alguma aba desta janela está compartilhando a própria janela na live. */
  compartilhandoPropria: boolean
}

/** O id desta janela: o topo inventa; os quadros recebem da barra. */
const JANELA_DO_TOPO = noTopo ? Math.random().toString(36).slice(2, 10) : ''
let estado: EstadoDasAbas = { ativa: ID_DA_ABA, indo: null, quantas: 1, frenteProtegida: false, janela: JANELA_DO_TOPO, compartilhandoPropria: false }
const ouvintes = new Set<() => void>()
export const abasAgora = (): EstadoDasAbas => estado
export function aoMudarAbas(f: () => void): () => void { ouvintes.add(f); return () => { ouvintes.delete(f) } }
function receber(novo: Partial<EstadoDasAbas>) {
  estado = { ...estado, ...novo }
  ouvintes.forEach((f) => f())
}

/** A marca que a captura de tela enxerga nesta janela (Capture Handle do Chrome). */
export const marcaDaJanela = (): string => `${MARCA.id}:${estado.janela || JANELA_DO_TOPO}`

// a janela de cima se apresenta para quem capturar a tela dela (o motor da live reconhece "é esta janela")
if (noTopo && typeof navigator !== 'undefined') {
  try {
    const md = navigator.mediaDevices as MediaDevices & { setCaptureHandleConfig?: (c: { handle: string; exposeOrigin: boolean; permittedOrigins: string[] }) => void }
    md?.setCaptureHandleConfig?.({ handle: marcaDaJanela(), exposeOrigin: true, permittedOrigins: [location.origin] })
  } catch { /* navegador sem esse recurso: segue sem a marca */ }
}

// ------------------------------------------------------------ da barra para as abas
type DaBarra = { tipo: 'gf-abas' } & Partial<EstadoDasAbas>
type DaAba = { tipo: 'gf-aba'; aba: string } & Partial<InfoDaAba>

/** O que cada aba conta para a barra. */
export interface InfoDaAba {
  tela: WorkspacePage
  /** Mostra o painel do ao vivo (nunca vai para a transmissão). */
  protegida: boolean
  /** Está compartilhando a tela na live: 'propria' (esta janela), 'outra' (outra janela ou a tela inteira) ou null. */
  compartilhando: 'propria' | 'janela' | 'outra' | null
}

if (EM_ABA && typeof window !== 'undefined') {
  window.addEventListener('message', (e: MessageEvent<DaBarra>) => {
    if (e.source !== window.parent || e.origin !== location.origin || e.data?.tipo !== 'gf-abas') return
    const { tipo: _t, ...resto } = e.data
    receber(resto)
  })
}

/** A barra (no topo) atualiza o estado: vale para a janela de cima e é mandado para todos os quadros. */
export function anunciarAbas(novo: Partial<EstadoDasAbas>, quadros: Iterable<Window | null | undefined>): void {
  receber(novo)
  const m: DaBarra = { tipo: 'gf-abas', ...estado }
  for (const q of quadros) { try { q?.postMessage(m, location.origin) } catch { /* quadro fechando */ } }
}

// ------------------------------------------------------------ das abas para a barra
let ouvinteDaBarra: ((aba: string, info: Partial<InfoDaAba>) => void) | null = null
/** A barra escuta o que as abas contam (as de quadro por postMessage; a principal direto). */
export function ouvirAsAbas(f: ((aba: string, info: Partial<InfoDaAba>) => void) | null): () => void {
  ouvinteDaBarra = f
  if (!f || typeof window === 'undefined') return () => undefined
  const ouvir = (e: MessageEvent<DaAba>) => {
    if (e.origin !== location.origin || e.data?.tipo !== 'gf-aba' || typeof e.data.aba !== 'string') return
    const { tipo: _t, aba, ...info } = e.data
    f(aba, info)
  }
  window.addEventListener('message', ouvir)
  return () => { window.removeEventListener('message', ouvir); if (ouvinteDaBarra === f) ouvinteDaBarra = null }
}

const minhaInfo: Partial<InfoDaAba> = {}
/** Esta aba conta para a barra (a tela em que está, se é protegida, se compartilha a tela). */
export function relatarAba(info: Partial<InfoDaAba>): void {
  Object.assign(minhaInfo, info)
  if (EM_ABA) {
    try { window.parent.postMessage({ tipo: 'gf-aba', aba: ID_DA_ABA, ...info } satisfies DaAba, location.origin) } catch { /* sem barra */ }
  } else ouvinteDaBarra?.(ID_DA_ABA, info)
}
/** A aba recém-aberta (ou a barra que acabou de montar) pede tudo de novo. */
export const infoDestaAba = (): Partial<InfoDaAba> => ({ ...minhaInfo })

/**
 * O painel do ao vivo abriu (ou fechou) nesta aba. Abrir o painel numa aba que já está na frente, com
 * outra aba compartilhando esta janela, esconde a página por um instante: dá tempo de o motor da outra
 * aba congelar a imagem antes de o painel aparecer na captura.
 */
export function marcarProtegida(sim: boolean): void {
  if (sim && estado.compartilhandoPropria && (estado.indo ?? estado.ativa) === ID_DA_ABA && !minhaInfo.compartilhando) {
    const raiz = document.documentElement
    raiz.classList.add('abas-protegendo')
    window.setTimeout(() => raiz.classList.remove('abas-protegendo'), 320)
  }
  relatarAba({ protegida: sim })
  // o motor da live desta mesma página decide na hora (antes de o painel ser pintado)
  ouvintes.forEach((f) => f())
}
/** Esta página está mostrando o painel do ao vivo. */
export const estaAbaProtegida = (): boolean => !!minhaInfo.protegida

/** Ir para fora da plataforma (login da corretora): numa aba, quem vai é a janela inteira. */
export function irParaFora(url: string): void {
  if (EM_ABA) { try { window.top!.location.assign(url); return } catch { /* sem acesso ao topo */ } }
  window.location.assign(url)
}
