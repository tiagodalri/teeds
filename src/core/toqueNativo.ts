/**
 * O toque com resposta, como nos apps do iPhone (04/12/2026).
 *
 * No celular, tocar num botão não dava sinal nenhum até a tela mudar: parecia página da web. Agora o
 * botão escurece no instante em que o dedo encosta e volta suave quando ele sai.
 *
 * Por que não só o `:active` do CSS: no iPhone ele acende o cartão em que o dedo encostou para ROLAR
 * a tela (pisca tudo por onde o dedo passa), e acenderia também os fundos de janela que são botões
 * (o "toque fora para fechar"), que cobrem a tela inteira. Aqui:
 *  - acende só depois de 50 ms parado (quem rola já saiu do lugar) e apaga se o dedo andar 10 px;
 *  - fica de fora o que é maior que 70% da tela (fundos de janela) e o que está desligado.
 * Só em tela de toque; mouse e caneta seguem como estão. O visual mora em mobile-polish.css.
 * As classes têm o prefixo tn- de propósito: `.tocando` já é o vídeo tocando nas Aulas, no funil e no chat.
 */
const ALVO = 'button, a[href], [role="button"], [role="tab"], [role="menuitem"], summary, label:has(> input[type="checkbox"], > input[type="radio"])'
const ESPERA = 50
const ANDOU = 10

let ligado = false

export function ligarToqueNativo(): void {
  if (ligado || typeof window === 'undefined' || typeof matchMedia !== 'function') return
  if (!matchMedia('(hover: none) and (pointer: coarse)').matches) return
  ligado = true
  document.documentElement.classList.add('toque-nativo')

  let alvo: HTMLElement | null = null
  let x = 0
  let y = 0
  let espera = 0

  const soltar = (devagar: boolean) => {
    window.clearTimeout(espera)
    const el = alvo
    alvo = null
    if (!el || !el.classList.contains('tn-aceso')) return
    el.classList.remove('tn-aceso')
    if (!devagar) return
    el.classList.add('tn-soltando')
    window.setTimeout(() => el.classList.remove('tn-soltando'), 260)
  }

  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || !e.isPrimary) return
    soltar(false)
    let el: HTMLElement | null = null
    try { el = (e.target as Element | null)?.closest?.(ALVO) as HTMLElement | null } catch { return /* navegador sem :has() */ }
    if (!el || (el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') return
    const r = el.getBoundingClientRect()
    if (r.width * r.height > window.innerWidth * window.innerHeight * 0.7) return
    alvo = el
    x = e.clientX
    y = e.clientY
    espera = window.setTimeout(() => { if (alvo === el) el.classList.add('tn-aceso') }, ESPERA)
  }, { passive: true, capture: true })

  document.addEventListener('pointermove', (e) => {
    if (alvo && Math.hypot(e.clientX - x, e.clientY - y) > ANDOU) soltar(false)
  }, { passive: true, capture: true })
  // toque rápido (antes dos 50 ms): acende um instante e apaga, para o dedo sentir que pegou
  document.addEventListener('pointerup', () => {
    const el = alvo
    if (el && !el.classList.contains('tn-aceso')) {
      window.clearTimeout(espera)
      el.classList.add('tn-aceso')
      espera = window.setTimeout(() => { if (alvo === el) soltar(true) }, 70)
      return
    }
    soltar(true)
  }, { passive: true, capture: true })
  document.addEventListener('pointercancel', () => soltar(false), { passive: true, capture: true })
  window.addEventListener('scroll', () => soltar(false), { passive: true, capture: true })
}
