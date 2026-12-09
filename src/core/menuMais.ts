import { useSyncExternalStore } from 'react'
import { CONSULTA_CELULAR } from './celular'

/**
 * A tela "Mais" do celular, como a aba "Mais" de um app do iPhone (09/12/2026, Tiago: "organize menus
 * e tudo no mais no pwa... semelhante app nativo").
 *
 * No celular com a barra de baixo havia três menus para a mesma coisa: o ☰ do topo, o "Mais" da barra
 * (que abria o mesmo ☰) e o menu do avatar (que repetia Conversor e Calculadora). Agora é uma tela só,
 * aberta pelo "Mais" e pelo avatar. Este é o estado dela, que a barra (aba acesa), o avatar e o menu
 * leem juntos. No computador e nas marcas sem a barra nada muda: o menu lateral segue como estava.
 */
let aberta = false
const ouvintes = new Set<() => void>()
const avisar = () => ouvintes.forEach((f) => f())

function mudar(valor: boolean) {
  if (aberta === valor) return
  aberta = valor
  avisar()
}

// girar o tablet ou alargar a janela até virar computador: a tela "Mais" fecha (lá o menu é o lateral)
if (typeof window !== 'undefined' && typeof matchMedia === 'function') {
  matchMedia(CONSULTA_CELULAR).addEventListener?.('change', (e) => { if (!e.matches) mudar(false) })
}

export const abrirMais = () => mudar(true)
export const fecharMais = () => mudar(false)

export function useMaisAberto(): boolean {
  return useSyncExternalStore((f) => { ouvintes.add(f); return () => { ouvintes.delete(f) } }, () => aberta, () => false)
}

/** Celular com a barra de baixo na tela: aqui o menu é a tela "Mais" (e não a gaveta lateral). */
export function usaTelaMais(): boolean {
  if (typeof document === 'undefined' || typeof matchMedia !== 'function') return false
  return matchMedia(CONSULTA_CELULAR).matches && !!document.querySelector('.barra-inferior')
}
