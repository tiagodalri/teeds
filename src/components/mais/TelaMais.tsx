import { useEffect, useRef, type ReactNode } from 'react'
import { fecharMais } from '../../core/menuMais'
import { useVoltarFecha } from '../../core/telaDeApp'
import { RelogioTopo } from '../RelogioTopo'
import './tela-mais.css'

/**
 * A tela "Mais" do celular, como os Ajustes do iPhone (09/12/2026, mockup aprovado pelo Tiago).
 *
 * Só desenha: quem decide o que aparece (cliente, admin, parceiro, a ordem de cada marca) é o
 * WorkspaceNav, com as mesmas regras do menu lateral; a conta (você, preferências e Sair) vem do
 * UserMenu (ContaNoMais). Fica por cima da página e do topo, embaixo da barra de baixo, que continua
 * à mostra com o "Mais" aceso. Prefixo tmx-.
 */
export interface LinhaDoMais {
  id: string
  rotulo: string
  icone: ReactNode
  aoTocar: () => void
  selecionada?: boolean
  aoVivo?: boolean
}
export interface GrupoDoMais { id: string; titulo: string; linhas: LinhaDoMais[] }

const Seta = () => <svg className="tmx-seta" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>

/** Uma linha que leva a algum lugar (fecha a tela "Mais" antes). */
export function LinhaMais({ icone, rotulo, aoTocar, selecionada, aoVivo, perigo }: { icone?: ReactNode; rotulo: string; aoTocar: () => void; selecionada?: boolean; aoVivo?: boolean; perigo?: boolean }) {
  return (
    <button type="button" className={`tmx-linha${selecionada ? ' tmx-atual' : ''}${perigo ? ' tmx-perigo' : ''}`} aria-current={selecionada ? 'page' : undefined}
      onClick={() => { fecharMais(); aoTocar() }}>
      {icone && <span className="tmx-ic" aria-hidden="true">{icone}</span>}
      <span className="tmx-rot">{rotulo}</span>
      {aoVivo && <i className="tmx-vivo">Ao vivo</i>}
      <Seta />
    </button>
  )
}

/** Uma linha com a chave de ligar e desligar (não fecha a tela). */
export function ChaveMais({ icone, rotulo, ligada, aoMudar }: { icone?: ReactNode; rotulo: string; ligada: boolean; aoMudar: () => void }) {
  return (
    <button type="button" className="tmx-linha" role="switch" aria-checked={ligada} onClick={aoMudar}>
      {icone && <span className="tmx-ic" aria-hidden="true">{icone}</span>}
      <span className="tmx-rot">{rotulo}</span>
      <span className={`tmx-chave${ligada ? ' tmx-ligada' : ''}`} aria-hidden="true" />
    </button>
  )
}

export function GrupoMais({ titulo, children }: { titulo?: string; children: ReactNode }) {
  return (
    <section className="tmx-grupo">
      {titulo && <h2>{titulo}</h2>}
      <div className="tmx-lista">{children}</div>
    </section>
  )
}

export function TelaMais({ grupos, topo, fim }: { grupos: GrupoDoMais[]; topo?: ReactNode; fim?: ReactNode }) {
  // o Voltar do Android fecha a tela, como num app
  useVoltarFecha(fecharMais)
  // o foco entra na tela ao abrir (leitor de tela e teclado começam pelo título)
  const caixa = useRef<HTMLDivElement>(null)
  useEffect(() => { caixa.current?.focus({ preventScroll: true }) }, [])
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') fecharMais() }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [])
  return (
    <div className="tmx" ref={caixa} tabIndex={-1} role="region" aria-label="Mais">
      <h1 className="tmx-titulo">Mais</h1>
      {topo}
      {grupos.filter((g) => g.linhas.length > 0).map((g) => (
        <GrupoMais key={g.id} titulo={g.titulo}>
          {g.linhas.map((l) => <LinhaMais key={l.id} icone={l.icone} rotulo={l.rotulo} aoTocar={l.aoTocar} selecionada={l.selecionada} aoVivo={l.aoVivo} />)}
        </GrupoMais>
      ))}
      {fim}
      <RelogioTopo className="tmx-relogio" />
    </div>
  )
}
