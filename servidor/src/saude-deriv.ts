import { appendFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

/**
 * O diário das quedas da Deriv (30/11/2026).
 *
 * POR QUE EXISTE. Em 30/11 a faixa "A Deriv não respondeu a tempo" voltou e o
 * Tiago perguntou, com razão, se a culpa era nossa. Para responder foi preciso
 * testar na hora, de três lugares, e garimpar o journal. Agora o servidor
 * confere a Deriv sozinho, uma vez por minuto, e anota cada queda com começo,
 * fim e duração: da próxima vez a resposta já está escrita.
 *
 * COMO CONFERE. Duas portas, as mesmas que a plataforma usa, sem login:
 *   - REST: GET /trading/v1/options/accounts. Sem token a resposta certa é 401,
 *     em menos de 1 s. 5xx (503, 504, 520…) ou silêncio de 10 s = fora.
 *   - WebSocket público: abre e pede a hora ({time: 1}). Qualquer resposta em
 *     10 s = de pé.
 * São 2 pedidos por minuto, sem conta de ninguém: nada que pese na Deriv.
 *
 * O QUE É QUEDA. Uma leitura ruim sozinha é engasgo (só vai para o log). Duas
 * seguidas (≥ 1 min) viram queda: abre no horário da 1ª falha e fecha na 1ª
 * leitura boa. Cada abertura e fechamento vira uma linha em
 * QUEDAS_DERIV_ARQUIVO (padrão /var/lib/teeds/quedas-deriv.jsonl).
 */

export const LEITURAS_PARA_QUEDA = 2
export const INTERVALO_MS = 60_000
export const TEMPO_MAXIMO_MS = 10_000

const REST = 'https://api.derivws.com/trading/v1/options/accounts'
const WS_PUBLICO = 'wss://api.derivws.com/trading/v1/options/ws/public'

export interface Leitura { em: number; ok: boolean; motivo: string }
export interface Queda { inicio: number; fim: number; duracaoS: number; motivo: string }
export type Evento =
  | { tipo: 'caiu'; inicio: number; motivo: string }
  | { tipo: 'voltou'; queda: Queda }
  | { tipo: 'engasgo'; em: number; motivo: string }
  | null

export interface Vigia { falhasSeguidas: number; primeiraFalha: Leitura | null; quedaAberta: { inicio: number; motivo: string } | null }

export const novoVigia = (): Vigia => ({ falhasSeguidas: 0, primeiraFalha: null, quedaAberta: null })

/** Junta uma leitura ao vigia e diz se algo mudou (caiu, voltou ou só engasgou). */
export function registrar(v: Vigia, l: Leitura): Evento {
  if (l.ok) {
    const engasgou = v.falhasSeguidas > 0 && !v.quedaAberta ? v.primeiraFalha : null
    const aberta = v.quedaAberta
    v.falhasSeguidas = 0
    v.primeiraFalha = null
    v.quedaAberta = null
    if (aberta) return { tipo: 'voltou', queda: { inicio: aberta.inicio, fim: l.em, duracaoS: Math.round((l.em - aberta.inicio) / 1000), motivo: aberta.motivo } }
    if (engasgou) return { tipo: 'engasgo', em: engasgou.em, motivo: engasgou.motivo }
    return null
  }
  v.falhasSeguidas++
  if (!v.primeiraFalha) v.primeiraFalha = l
  if (!v.quedaAberta && v.falhasSeguidas >= LEITURAS_PARA_QUEDA) {
    v.quedaAberta = { inicio: v.primeiraFalha.em, motivo: v.primeiraFalha.motivo }
    return { tipo: 'caiu', inicio: v.quedaAberta.inicio, motivo: v.quedaAberta.motivo }
  }
  return null
}

/** "12h15" no horário de Brasília. */
export const horaDeBrasilia = (ms: number): string =>
  new Date(ms).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }).replace(':', 'h')

export function duracaoLegivel(s: number): string {
  if (s < 90) return `${s} s`
  const min = Math.round(s / 60)
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`
}

async function conferirRest(): Promise<string | null> {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), TEMPO_MAXIMO_MS)
  try {
    const r = await fetch(REST, { signal: ctrl.signal })
    await r.arrayBuffer().catch(() => undefined)
    return r.status >= 500 ? `REST ${r.status}` : null
  } catch {
    return 'REST sem resposta'
  } finally {
    clearTimeout(t)
  }
}

function conferirWs(): Promise<string | null> {
  return new Promise((resolve) => {
    let ws: WebSocket
    const fim = (motivo: string | null) => { clearTimeout(t); try { ws.close() } catch { /* já fechou */ } resolve(motivo) }
    const t = setTimeout(() => fim('WebSocket sem resposta'), TEMPO_MAXIMO_MS)
    try { ws = new WebSocket(WS_PUBLICO) } catch { clearTimeout(t); resolve('WebSocket não abriu'); return }
    ws.onopen = () => { try { ws.send(JSON.stringify({ time: 1 })) } catch { fim('WebSocket não abriu') } }
    ws.onmessage = () => fim(null)
    ws.onerror = () => fim('WebSocket não abriu')
  })
}

/** Uma leitura das duas portas. */
export async function lerADeriv(agora = Date.now()): Promise<Leitura> {
  const [rest, ws] = await Promise.all([conferirRest(), conferirWs()])
  const motivos = [rest, ws].filter(Boolean)
  return { em: agora, ok: motivos.length === 0, motivo: motivos.join(' + ') }
}

function anotar(arquivo: string, linha: Record<string, unknown>) {
  try {
    mkdirSync(dirname(arquivo), { recursive: true })
    appendFileSync(arquivo, JSON.stringify(linha) + '\n')
  } catch (e) {
    console.warn(`[saude-deriv] não consegui anotar em ${arquivo}: ${(e as Error).message}`)
  }
}

/** Liga o vigia: uma leitura por minuto, para sempre. */
export function ligarVigiaDaDeriv(arquivo = process.env.QUEDAS_DERIV_ARQUIVO || '/var/lib/teeds/quedas-deriv.jsonl') {
  const v = novoVigia()
  let lendo = false
  const passo = async () => {
    if (lendo) return
    lendo = true
    try {
      const ev = registrar(v, await lerADeriv())
      if (!ev) return
      if (ev.tipo === 'engasgo') {
        console.warn(`[saude-deriv] engasgo de 1 leitura às ${horaDeBrasilia(ev.em)} (${ev.motivo}); a seguinte já respondeu`)
      } else if (ev.tipo === 'caiu') {
        console.warn(`[saude-deriv] Deriv FORA desde ${horaDeBrasilia(ev.inicio)} (Brasília): ${ev.motivo}`)
        anotar(arquivo, { evento: 'caiu', inicio: new Date(ev.inicio).toISOString(), motivo: ev.motivo })
      } else {
        const q = ev.queda
        console.warn(`[saude-deriv] Deriv VOLTOU: ficou fora ${duracaoLegivel(q.duracaoS)} (${horaDeBrasilia(q.inicio)}–${horaDeBrasilia(q.fim)}, Brasília; ${q.motivo})`)
        anotar(arquivo, { evento: 'voltou', inicio: new Date(q.inicio).toISOString(), fim: new Date(q.fim).toISOString(), duracao_s: q.duracaoS, motivo: q.motivo })
      }
    } catch (e) {
      console.warn(`[saude-deriv] leitura falhou do nosso lado: ${(e as Error).message}`)
    } finally {
      lendo = false
    }
  }
  setInterval(() => { void passo() }, INTERVALO_MS).unref()
  void passo()
}
