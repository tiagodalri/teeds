/**
 * 08/12/2026 (Tiago: "o painel de controle do ao vivo sempre fica travando, meio lento"): os painéis
 * da live liam o estado inteiro da sala (useTreino/useSimulacao) e redesenhavam a cada mensagem do
 * chat, a cada pessoa que entra e a cada passo do público, até onde nada mudou (o monitor, as telas,
 * o placar). Com uma "parte", o componente só redesenha quando o pedaço que ele mostra muda.
 */
import { useRef, useSyncExternalStore } from 'react'

/** Igual por campo (um nível): para seletores que devolvem um objeto pequeno. */
export function igualRaso<T>(a: T, b: T): boolean {
  if (Object.is(a, b)) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false
  const ka = Object.keys(a as object), kb = Object.keys(b as object)
  if (ka.length !== kb.length) return false
  for (const k of ka) if (!Object.is((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k])) return false
  return true
}

/** Lê só uma parte de um estado que muda muito; o valor anterior volta enquanto a parte for igual. */
export function useParte<E, T>(assinar: (f: () => void) => () => void, ler: () => E, sel: (e: E) => T, igual: (a: T, b: T) => boolean = Object.is): T {
  const guardado = useRef<{ e: E; v: T } | null>(null)
  const seletor = useRef(sel); seletor.current = sel
  const tirar = () => {
    const e = ler(), g = guardado.current
    if (g && g.e === e) return g.v
    const v = seletor.current(e)
    if (g && igual(g.v, v)) { guardado.current = { e, v: g.v }; return g.v }
    guardado.current = { e, v }
    return v
  }
  return useSyncExternalStore(assinar, tirar, tirar)
}
