/**
 * O "agora" do Funil (10/12/2026, Tiago: "além desse número que contabiliza os passados, também queria
 * saber em tempo real: X pessoas assistindo a VSL agora, X pessoas online em tal página, em tal etapa").
 *
 * O editor busca teeds_funil_agora a cada 10 s e guarda aqui (fora do React). Só os selinhos "agora"
 * escutam esse guardado: quando o número muda, redesenham ELES, nunca o quadro, os cartões ou as
 * etapas. É isso que deixa o tempo real sem pesar.
 *
 * Zona = de onde sai o número: 'quiz', 'vsl', 'wpp_conversa', 'wpp_ativacao', 'plataforma' ou
 * 'p:/v/aula' (quem está com aquela página aberta agora).
 */
import { useSyncExternalStore } from 'react'
import type { AgoraDoFunil, Bloco } from '../../core/teeds/funil'
import { txt } from './tipos'

let atual: AgoraDoFunil | null = null
const ouvintes = new Set<() => void>()
export function definirAgora(a: AgoraDoFunil | null): void {
  // número igual = nada muda na tela
  if (a && atual && JSON.stringify({ ...a, em: '' }) === JSON.stringify({ ...atual, em: '' })) return
  atual = a
  ouvintes.forEach((f) => f())
}
const assinar = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f) } }
const useAgora = () => useSyncExternalStore(assinar, () => atual, () => null)

/** A etapa pela fonte do número que entra nela. */
const ZONA_DA_FONTE: Record<string, string> = {
  quiz_chegaram: 'quiz', vsl_assistiram: 'vsl', wpp_conversas: 'wpp_conversa', wpp_etapa2: 'wpp_ativacao',
  wpp_liberados: 'plataforma', liberados: 'plataforma',
}
export const zonaDaFonte = (f: unknown): string | null => (typeof f === 'string' && ZONA_DA_FONTE[f]) || null

/** Os tipos de cartão que são uma página aberta no navegador (o link do WhatsApp/e-mail é outra coisa). */
const DE_PAGINA = new Set(['pagina', 'formulario', 'agenda', 'aula', 'oferta', 'checkout'])
function caminhoDe(u: string): string | null {
  if (!u) return null
  try {
    const url = new URL(/^https?:\/\//i.test(u) ? u : `https://${u.replace(/^\/+/, '')}`)
    if (!/globalflytrade\.com$|legacypro/i.test(url.hostname)) return null
    const c = url.pathname.toLowerCase().replace(/\/+$/, '') || '/'
    return /^\/([a-z]{1,3})?$/.test(c) || /\/r\//.test(c) ? null : c
  } catch { return null }
}
const ehVsl = (b: Bloco) => /\bvsl\b/i.test(b.titulo) || (Array.isArray(b.conteudo.secoes) && (b.conteudo.secoes as Array<Record<string, unknown>>).some((x) => txt(x, 'video')))

/** De onde sai o "agora" de um cartão (ou nenhum). */
export function zonaDoCartao(b: Bloco): string | null {
  const z = zonaDaFonte(b.metrica?.fonte)
  if (z) return z
  if (!DE_PAGINA.has(b.tipo)) return null
  const c = caminhoDe(txt(b.conteudo, 'url'))
  if (c && /\/trafego$/.test(c)) return ehVsl(b) ? 'vsl' : 'quiz'
  // a VSL medida (vsl_vistas) é a do quiz; a página da aula com vídeo conta quem está na página
  if (c) return `p:${c}`
  return ehVsl(b) ? 'vsl' : null
}

/**
 * As zonas de cada etapa: a da fonte que entra nela e as dos cartões dentro da moldura. Cada zona conta
 * numa etapa só (a primeira da esquerda), para ninguém ser contado duas vezes.
 */
export function zonasDasEtapas(etapas: Bloco[], cartoes: Bloco[], dono: (b: Bloco) => string | null): Record<string, string> {
  const porEtapa = new Map<string, Set<string>>()
  for (const c of cartoes) {
    const zc = zonaDoCartao(c), d = zc ? dono(c) : null
    if (!zc || !d) continue
    if (!porEtapa.has(d)) porEtapa.set(d, new Set())
    porEtapa.get(d)!.add(zc)
  }
  // 1º a fonte que entra em cada etapa (ela diz de quem é a zona); depois os cartões, no que sobrou
  const ordem = [...etapas].sort((a, b) => a.x - b.x)
  const dona = new Map<string, string>()
  for (const e of ordem) { const z = zonaDaFonte(e.conteudo.entrada); if (z && !dona.has(z)) dona.set(z, e.id) }
  for (const e of ordem) for (const z of porEtapa.get(e.id) ?? []) if (!dona.has(z)) dona.set(z, e.id)
  const r: Record<string, string[]> = {}
  for (const [z, id] of dona) (r[id] ??= []).push(z)
  return Object.fromEntries(Object.entries(r).map(([id, l]) => [id, l.sort().join('|')]))
}

const valorDa = (a: AgoraDoFunil, z: string): number => {
  if (z.startsWith('p:')) return a.paginas[z.slice(2)] ?? 0
  const v = (a as unknown as Record<string, unknown>)[z]
  return typeof v === 'number' ? v : 0
}
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** O "● 3 agora" dentro do selo de pessoas da etapa. */
export function AgoraNaEtapa({ zonas }: { zonas: string }) {
  const a = useAgora()
  if (!a || !zonas) return null
  const lista = zonas.split('|')
  const n = lista.reduce((s, z) => s + valorDa(a, z), 0)
  const tocando = lista.includes('vsl') ? a.vsl_tocando : 0
  return <span className={`fe-agora-etapa ${n > 0 ? 'tem' : ''}`} title="Pessoas nesta etapa neste momento (atualiza a cada 10 s)">
    <i /><b>{n.toLocaleString('pt-BR')}</b> <small>agora</small>
    {tocando > 0 && <small className="toca">· ▶ {tocando} assistindo</small>}
  </span>
}

const FRASE: Record<string, string> = {
  quiz: 'no quiz agora', vsl: 'na VSL agora', wpp_conversa: 'conversando agora', wpp_ativacao: 'conversando agora', plataforma: 'na plataforma agora',
}

/** O selinho do cartão: só aparece quando tem gente ali agora. */
export function AgoraNoCartao({ b }: { b: Bloco }) {
  const a = useAgora()
  const z = zonaDoCartao(b)
  if (!a || !z) return null
  const n = valorDa(a, z)
  if (n <= 0) return null
  if (z === 'vsl') {
    const minutos = a.vsl_pessoas.slice(0, 4).map((p) => mmss(p.seg)).join(' · ')
    return <div className="fe-agora-cartao vsl" title="Quem está na VSL agora; o tempo é até onde cada um assistiu">
      <i /><b>{a.vsl_tocando > 0 ? `▶ ${a.vsl_tocando} assistindo agora` : `${n} na VSL agora`}</b>
      {a.vsl_tocando > 0 && n > a.vsl_tocando && <small>+{n - a.vsl_tocando} com o vídeo parado</small>}
      {minutos && <small className="min">{minutos}</small>}
    </div>
  }
  return <div className="fe-agora-cartao" title="Pessoas aqui neste momento (atualiza a cada 10 s)">
    <i /><b>{n.toLocaleString('pt-BR')}</b> <small>{z.startsWith('p:') ? 'nesta página agora' : FRASE[z] ?? 'agora'}</small>
  </div>
}
