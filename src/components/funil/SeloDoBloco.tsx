/**
 * O selo do bloco no editor de funis (04/12/2026): o logotipo da rede (WhatsApp, e-mail e o anúncio da rede
 * escolhida) ou, nos blocos sem rede, a sigla colorida de antes. Usado no cartão, no menu "+ Bloco", no
 * painel e nas visões, para ser igual em todo lugar.
 */
import { memo, useId } from 'react'
import type { Bloco, TipoBloco } from '../../core/teeds/funil'
import { NOME_DA_REDE, REDES_DE_ANUNCIO, svgDaRede, type Rede } from './logosDasRedes'
import { TIPO } from './tipos'

/** A rede de um bloco (ou do tipo, no menu): WhatsApp, e-mail e o anúncio pela rede escolhida (Meta se nenhuma). */
export function redeDoBloco(tipo: TipoBloco, conteudo?: Record<string, unknown>): Rede | null {
  if (tipo === 'whatsapp') return 'whatsapp'
  if (tipo === 'email') return 'email'
  if (tipo === 'anuncio') {
    const r = String(conteudo?.rede ?? '') as Rede
    return REDES_DE_ANUNCIO.includes(r) ? r : 'meta'
  }
  return null
}

/** O nome do tipo com a rede, quando faz diferença ("Anúncio · TikTok"). */
export function nomeDoTipo(tipo: TipoBloco, conteudo?: Record<string, unknown>): string {
  const t = TIPO[tipo]
  if (tipo !== 'anuncio') return t.nome
  const r = redeDoBloco(tipo, conteudo)
  // 04/12/2026: o cartão do anúncio também desenha o vídeo orgânico e a live (funil do TikTok)
  const f = conteudo?.formato, nome = f === 'organico' ? 'Vídeo' : f === 'live' ? 'Live' : t.nome
  return r ? `${nome} · ${NOME_DA_REDE[r]}` : nome
}

export function LogoDaRede({ rede, className = '' }: { rede: Rede; className?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '')
  return <span className={`fe-logo ${className}`} title={NOME_DA_REDE[rede]} role="img" aria-label={NOME_DA_REDE[rede]}
    dangerouslySetInnerHTML={{ __html: svgDaRede(rede, `r${id}`) }} />
}

export const SeloDoBloco = memo(function SeloDoBloco({ tipo, conteudo, className = '' }: { tipo: TipoBloco; conteudo?: Bloco['conteudo']; className?: string }) {
  const rede = redeDoBloco(tipo, conteudo)
  if (rede) return <LogoDaRede rede={rede} className={className} />
  const t = TIPO[tipo]
  return <span className={`fe-sigla ${className}`} style={{ background: t.cor }}>{t.sigla}</span>
})
