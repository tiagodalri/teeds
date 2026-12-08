/**
 * O seletor de fontes do Funil (04/12/2026, Tiago: "lá em cima no canto superior esquerdo, um seletor pra eu
 * trocar as fontes pelas quais cada funil é baseado… clicando no nome e no logo o funil do insta, do tiktok,
 * do google… me surpreenda").
 * - Uma linha de botões com o logo e o nome de cada fonte; a escolhida acende na cor da marca.
 * - Com o mouse em cima, um cartão mostra os funis daquela fonte (etapas e cartões) e se os números já chegam.
 * - A fonte ainda sem funil fica apagada com um "+": um clique abre a janelinha para criar o funil dela,
 *   copiando a estrutura do funil aberto (os anúncios passam para a rede nova), em branco, ou mudar o
 *   funil aberto para essa fonte.
 */
import { useEffect, useRef, useState } from 'react'
import type { Mapa } from '../../core/teeds/funil'
import { FONTES, fonteDoMapa, type FonteDoFunil } from './fontes'
import { REDES_DE_ANUNCIO } from './logosDasRedes'
import { LogoDaRede } from './SeloDoBloco'

type Contagem = Record<string, { etapas: number; cartoes: number }>

export function SeletorDeFontes({ mapas, atual, contagem, aoEscolher, aoCopiar, aoCriarEmBranco, aoMover, ativaForcada, automatica }: {
  mapas: Mapa[]
  atual: Mapa | null
  /** 08/12/2026: a fonte acesa quando a tela não é um quadro (a aba E-mails acende o E-mail). */
  ativaForcada?: FonteDoFunil['id'] | null
  /** 08/12/2026: a fonte que tem uma tela própria mesmo sem funil desenhado (E-mail: os e-mails enviados). */
  automatica?: { fonte: FonteDoFunil['id']; nome: string; detalhe: string } | null
  contagem: Contagem
  aoEscolher: (f: FonteDoFunil) => void
  aoCopiar: (f: FonteDoFunil) => void
  aoCriarEmBranco: (f: FonteDoFunil) => void
  aoMover: (f: FonteDoFunil) => void
}) {
  const [aberta, setAberta] = useState<FonteDoFunil | null>(null)
  const [esquerda, setEsquerda] = useState(0)
  // o cartão do mouse fica fora do trilho (o trilho rola na horizontal e cortaria o cartão)
  const [perto, setPerto] = useState<{ f: FonteDoFunil; esq: number } | null>(null)
  const espera = useRef(0)
  const posicao = (item: HTMLElement, largura: number) => {
    const trilho = item.parentElement as HTMLElement, total = raiz.current?.clientWidth ?? 0
    return Math.max(0, Math.min(item.offsetLeft - trilho.scrollLeft, total - Math.min(largura, total)))
  }
  useEffect(() => () => window.clearTimeout(espera.current), [])
  const raiz = useRef<HTMLDivElement>(null)
  const daFonte = (f: FonteDoFunil) => mapas.filter((m) => fonteDoMapa(m).id === f.id)
  const ativa = ativaForcada ? FONTES.find((f) => f.id === ativaForcada)! : fonteDoMapa(atual)

  // a janelinha fecha com Esc ou com um clique fora
  useEffect(() => {
    if (!aberta) return
    const fora = (e: PointerEvent) => { if (!raiz.current?.contains(e.target as Node)) setAberta(null) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberta(null) }
    document.addEventListener('pointerdown', fora); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', fora); document.removeEventListener('keydown', esc) }
  }, [aberta])

  const fazer = (acao: (f: FonteDoFunil) => void) => { if (aberta) { const f = aberta; setAberta(null); acao(f) } }
  const anuncioMuda = aberta && REDES_DE_ANUNCIO.includes(aberta.rede)

  return <div ref={raiz} className={`fs ${aberta ? 'aberto' : ''}`}>
    <span className="fs-rot">Fonte do funil</span>
    <div className="fs-trilho" role="radiogroup" aria-label="Fonte do funil">
      {FONTES.map((f) => {
        const funis = daFonte(f), auto = automatica?.fonte === f.id, on = ativa.id === f.id && (!!atual || !!ativaForcada), tem = funis.length > 0 || auto
        return <div key={f.id} className="fs-item"
          onPointerEnter={(e) => { if (e.pointerType !== 'mouse') return; const item = e.currentTarget; window.clearTimeout(espera.current); espera.current = window.setTimeout(() => setPerto({ f, esq: posicao(item, 300) }), 320) }}
          onPointerLeave={() => { window.clearTimeout(espera.current); setPerto(null) }}>
          <button type="button" role="radio" aria-checked={on} className={`fs-fonte ${on ? 'on' : ''} ${tem ? '' : 'vazia'}`}
            style={{ ['--fc' as string]: f.cor }}
            aria-label={tem ? `Funil do ${f.nome}` : `Criar o funil do ${f.nome}`}
            onClick={(e) => {
              if (tem) { setAberta(null); if (!on) aoEscolher(f); return }
              // a janelinha abre embaixo do logo clicado, sem passar da borda direita
              // (offsetLeft, não getBoundingClientRect: o site roda com zoom de 90% no computador)
              setEsquerda(posicao(e.currentTarget.parentElement as HTMLElement, 400)); setPerto(null)
              setAberta((a) => (a?.id === f.id ? null : f))
            }}>
            <LogoDaRede rede={f.rede} className="fs-logo" />
            <span className="fs-nome">{f.nome}</span>
            {funis.length > 1 && <em className="fs-n">{funis.length}</em>}
            {!tem && <i className="fs-mais" aria-hidden="true">+</i>}
            {auto && !funis.length && <i className="fs-vivo" aria-hidden="true" />}
          </button>
        </div>
      })}
    </div>

    {perto && !aberta && (() => { const f = perto.f, funis = daFonte(f), auto = automatica?.fonte === f.id ? automatica : null; return (
          <div className="fs-cartao" role="tooltip" style={{ ['--esq' as string]: `${perto.esq}px` }}>
            <div className="fs-cartao-cab" style={{ ['--fc' as string]: f.cor }}><LogoDaRede rede={f.rede} className="fs-logo grande" /><div><b>{f.nome}</b><small>{f.dica}</small></div></div>
            {funis.length
              ? <ul>{funis.map((m) => { const c = contagem[m.id]; return <li key={m.id} className={m.id === atual?.id ? 'aqui' : ''}><span>{m.nome}</span>{c && <small>{c.etapas} etapas · {c.cartoes} cartões</small>}</li> })}</ul>
              : auto ? <ul><li className="aqui"><span>{auto.nome}</span><small>{auto.detalhe}</small></li></ul>
              : <p className="fs-vazio">Ainda sem funil. Clique para criar o funil do {f.nome}.</p>}
            <p className={`fs-medida ${f.medida || auto ? 'sim' : ''}`}><i />{auto ? 'Envios, aberturas e cliques ao vivo, pelo Resend' : f.medida ? 'Números ao vivo da Meta e do nosso rastreio' : `Números ainda não ligados (links com utm_source=${f.utm})`}</p>
          </div>
    ) })()}
    {aberta && <div className="fs-pop" role="dialog" aria-label={`Criar o funil do ${aberta.nome}`} style={{ ['--fc' as string]: aberta.cor, ['--esq' as string]: `${esquerda}px` }}>
      <div className="fs-pop-cab"><LogoDaRede rede={aberta.rede} className="fs-logo grande" /><div><b>Funil do {aberta.nome}</b><small>{aberta.dica}</small></div>
        <button type="button" className="fs-x" aria-label="Fechar" onClick={() => setAberta(null)}>✕</button></div>
      {atual && <button type="button" className="fs-acao principal" onClick={() => fazer(aoCopiar)}>
        <b>Copiar a estrutura de “{atual.nome}”</b>
        <small>Mesmas etapas, páginas e mensagens{anuncioMuda ? `; os anúncios passam para o ${aberta.nome}` : ''}. O original não muda.</small>
      </button>}
      <button type="button" className="fs-acao" onClick={() => fazer(aoCriarEmBranco)}><b>Começar em branco</b><small>Um quadro vazio para desenhar do zero.</small></button>
      {atual && <button type="button" className="fs-acao leve" onClick={() => fazer(aoMover)}><b>Mudar “{atual.nome}” para o {aberta.nome}</b><small>Sem copiar: só troca a fonte deste funil.</small></button>}
    </div>}
  </div>
}
