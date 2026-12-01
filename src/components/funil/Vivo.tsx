import { memo, useLayoutEffect, useRef } from 'react'
import type { Leitura } from './leitura'

/*
  01/12/2026 — etapa 2 do quadro "imersivo" (Tiago: "números e textos FODA, movimentos, tudo rodando liso").
  Conta: o número sobe (ou desce) contando até o valor novo, em ~0,9 s com freio no fim. Escreve direto no
  texto do elemento a cada quadro (o React não redesenha nada durante a conta) e só anima quando o valor muda.
*/

const reduzido = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
const freio = (t: number) => 1 - Math.pow(1 - t, 3)

export const Conta = memo(function Conta({ v, fmt, dur = 900, className }: { v: number | null | undefined; fmt: (n: number) => string; dur?: number; className?: string }) {
  const el = useRef<HTMLSpanElement>(null)
  const atual = useRef<number | null>(null)
  const quadro = useRef(0)
  const fmtRef = useRef(fmt); fmtRef.current = fmt
  // o texto é só nosso (o React não põe filho no span): assim mexer nele a cada quadro não briga com o React
  useLayoutEffect(() => {
    const e = el.current; if (!e) return
    cancelAnimationFrame(quadro.current)
    if (v == null || !isFinite(v)) { e.textContent = '—'; atual.current = null; return }
    const de = atual.current ?? 0
    if (de === v || reduzido()) { e.textContent = fmtRef.current(v); atual.current = v; return }
    e.textContent = fmtRef.current(de)
    const t0 = performance.now(), alvo = v
    const passo = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / dur)), n = de + (alvo - de) * freio(k)
      // inteiros contam em inteiros; valores com casas (R$, %) contam com as casas do formato
      e.textContent = fmtRef.current(Number.isInteger(alvo) && Number.isInteger(de) ? Math.round(n) : n)
      atual.current = k < 1 ? n : alvo
      if (k < 1) quadro.current = requestAnimationFrame(passo)
    }
    quadro.current = requestAnimationFrame(passo)
    return () => cancelAnimationFrame(quadro.current)
  }, [v, dur])
  return <span ref={el} className={`fe-conta${className ? ` ${className}` : ''}`} />
})

/**
 * A barra da etapa: quanto da meta a conversão já chegou. Cheia = meta batida; a marca dourada é a meta.
 * A escala vai até 125% da meta (ou até a conversão, se passou disso), para dar para ver o quanto passou.
 */
export function BarraDaMeta({ l, compacta }: { l: Leitura; compacta?: boolean }) {
  if (l.conversao == null) return null
  const meta = l.meta
  const topo = Math.max(meta != null ? meta * 1.25 : l.conversao * 1.25, l.conversao, 0.0001)
  const w = Math.min(100, (l.conversao / topo) * 100)
  const m = meta != null ? (meta / topo) * 100 : null
  const falta = meta != null && l.conversao < meta ? meta - l.conversao : 0
  return <div className={`fe-meta tom-${l.tom} ${compacta ? 'compacta' : ''}`} role="img" aria-label={`Conversão ${l.conversao.toFixed(1)}%${meta != null ? `, meta ${meta}%` : ''}`}>
    <div className="fe-meta-trilho"><i style={{ ['--w' as string]: `${w}%` }} />{m != null && <b style={{ left: `${m}%` }} />}</div>
    {!compacta && <div className="fe-meta-legenda">
      <span><Conta v={l.conversao} fmt={(n) => `${n.toLocaleString('pt-BR', { maximumFractionDigits: n < 10 ? 1 : 0 })}%`} /> de conversão</span>
      {meta != null && <span>{falta > 0 ? `faltam ${falta.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} pontos para a meta de ${meta}%` : `meta de ${meta}% batida`}</span>}
    </div>}
  </div>
}
