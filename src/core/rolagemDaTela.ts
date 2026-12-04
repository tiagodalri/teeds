import { useEffect, useRef } from 'react'

/**
 * Cada tela abre do topo, como as abas de um app nativo (04/12/2026).
 *
 * As telas moram na mesma página: trocar de tela não recarrega nada, então a rolagem da tela
 * anterior ficava. Do Início rolado até as Notícias, um toque em "I.A." abria a I.A. já no meio,
 * sem o título ("Escolha a sua I.A..."): o navegador só encolhia a rolagem até o fim da página nova.
 *
 * Fica de fora a primeira montagem (F5 e link direto: o navegador devolve a rolagem sozinho) e a
 * janela solta, que tem uma tela só. O perfil da Teeds/OMNI (verPerfil) é uma janela por cima da
 * tela: abrir e fechar não mexe na rolagem de trás.
 */
export function useTelaAbreNoTopo(tela: string): void {
  const primeira = useRef(true)
  useEffect(() => {
    if (primeira.current) { primeira.current = false; return }
    irAoTopo(false)
  }, [tela])
}

/** Sobe a página até o topo. `suave`: o toque na aba em que a pessoa já está (gesto do iPhone). */
export function irAoTopo(suave: boolean): void {
  if (typeof window === 'undefined') return
  const calmo = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: 0, left: 0, behavior: suave && !calmo ? 'smooth' : 'instant' })
}
