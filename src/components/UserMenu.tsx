import { useEffect, useRef, useState } from 'react'
import type { Usuario } from '../core/teeds/conta'
import { MARCA, FAMILIA_GF } from '../marca'
import { alternarSom, useSomLigado } from '../core/som'
import { alternarMenuAdmin, useMenuAdminOculto } from '../core/menuDeAdmin'
import { abrirFerramenta, IconeCifrao, IconeCalculadora } from './ferramentas/Ferramentas'
import { ligarModoSimulado, useModoSimulado, usePodeSimular } from '../core/teeds/modoSimulado'
import { abrirMais, fecharMais, usaTelaMais } from '../core/menuMais'
import { ChaveMais, GrupoMais, LinhaMais } from './mais/TelaMais'

interface Props {
  usuario: Usuario
  onSair: () => void
  onPerfil: () => void
  /** Foto do "Meu perfil" (GlobalFly); sem ela, as iniciais. */
  foto?: string | null
  /** Administrador: ganha o olhinho que esconde os itens de admin do menu lateral. */
  admin?: boolean
  /** Abre os termos de uso e as políticas (marcas com termos). */
  /** Celular em pé (25/11/2026): o botão do tema sai do topo e vira item deste menu. */
  tema?: 'claro' | 'escuro'
  aoAlternarTema?: () => void
}

/** Iniciais do nome — duas no máximo, que é o que cabe num círculo pequeno. */
function iniciais(nome: string, email: string): string {
  const partes = (nome || '').trim().split(/\s+/).filter(Boolean)
  if (partes.length >= 2) return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase()
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase()
  return (email[0] ?? '?').toUpperCase()
}

/** A conta da Teeds — a da plataforma, não a da corretora. */
export function UserMenu({ usuario, onSair, onPerfil, foto, admin = false, tema, aoAlternarTema }: Props) {
  const [aberto, setAberto] = useState(false)
  const caixa = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!aberto) return
    const fora = (e: MouseEvent) => {
      if (caixa.current && !caixa.current.contains(e.target as Node)) setAberto(false)
    }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberto(false) }
    document.addEventListener('mousedown', fora)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', fora)
      document.removeEventListener('keydown', esc)
    }
  }, [aberto])

  const primeiro = (usuario.nome || usuario.email).split(' ')[0]
  const som = useSomLigado()
  const adminOculto = useMenuAdminOculto()
  const podeSimular = usePodeSimular()
  const simulando = useModoSimulado()

  return (
    <div className="conta" ref={caixa} data-tour="usuario">
      <button className={`avatar-botao ${aberto ? 'aberto' : ''}`}
        // 09/12/2026: no celular com a barra de baixo, o avatar abre a tela "Mais" (você, preferências e Sair)
        onClick={() => { if (usaTelaMais()) abrirMais(); else setAberto((a) => !a) }}
        aria-expanded={aberto} aria-haspopup="menu"
        title={usuario.email}>
        <span className="avatar">{foto ? <img src={foto} alt="" /> : iniciais(usuario.nome ?? '', usuario.email)}</span>
        <svg className="conta-seta" viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
          <path d="M2.5 4.5 L6 8 L9.5 4.5" fill="none" stroke="currentColor"
            strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {aberto && (
        <div className="menu menu-curto" role="menu">
          {/* quem está logado: só o cabeçalho do menu (o "Meu perfil" logo abaixo é a ação) */}
          <div className="menu-eu">
            <span className="avatar grande">{foto ? <img src={foto} alt="" /> : iniciais(usuario.nome ?? '', usuario.email)}</span>
            <div>
              <b>{usuario.nome || primeiro}</b>
              <em>{usuario.email}</em>
            </div>
          </div>

          <div className="menu-linha" />

          <button className="menu-acao" role="menuitem"
            onClick={() => { setAberto(false); onPerfil() }}>
            <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"
              fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="8" cy="5.5" r="2.5" /><path d="M2.8 13.5a5.2 5.2 0 0 1 10.4 0" />
            </svg>
            {MARCA.inicio ? 'Meu perfil' : 'Minha conta'}
          </button>

          {/* celular (GlobalFly): o topo não tem espaço para os botões do conversor e da calculadora */}
          {FAMILIA_GF && <>
            <button className="menu-acao so-celular" role="menuitem" onClick={() => { setAberto(false); abrirFerramenta('cambio') }}>
              <IconeCifrao />Conversor de moedas
            </button>
            <button className="menu-acao so-celular" role="menuitem" onClick={() => { setAberto(false); abrirFerramenta('calculadora') }}>
              <IconeCalculadora />Calculadora
            </button>
          </>}

          {/* celular em pé (25/11/2026, Tiago: o topo cortava o título e ficava socado): o tema e o
              "Simular" do admin saem do topo e ficam aqui, como o conversor e a calculadora */}
          {aoAlternarTema && (
            <button className="menu-acao so-em-pe" role="menuitem" onClick={() => { setAberto(false); aoAlternarTema() }}>
              <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"
                fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                {tema === 'claro'
                  ? <path d="M13.5 8.9A5.6 5.6 0 1 1 7.1 2.5a4.4 4.4 0 0 0 6.4 6.4z" />
                  : <><circle cx="8" cy="8" r="2.6" /><path d="M8 1.5v1.3M8 13.2v1.3M1.5 8h1.3M13.2 8h1.3M3.4 3.4l.9.9M11.7 11.7l.9.9M3.4 12.6l.9-.9M11.7 4.3l.9-.9" /></>}
              </svg>
              {tema === 'claro' ? 'Modo escuro' : 'Modo claro'}
            </button>
          )}
          {podeSimular && !simulando && !adminOculto && (
            <button className="menu-acao so-em-pe" role="menuitem" onClick={() => {
              setAberto(false)
              ligarModoSimulado()
              // abre o painel do modo simulado (saldo, conta real/demo e sair), como o botão do topo
              window.setTimeout(() => window.dispatchEvent(new CustomEvent('modo-simulado:abrir')), 0)
            }}>
              <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"
                fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 2h4M6.7 2v3.7L3.2 12a1.3 1.3 0 0 0 1.2 2h7.2a1.3 1.3 0 0 0 1.2-2L9.3 5.7V2" /><path d="M5 9.4h6" />
              </svg>
              Simular
            </button>
          )}

          {/* os sons das operações (play, ganho e loss): liga e desliga neste aparelho */}
          <button className="menu-acao" role="menuitemcheckbox" aria-checked={som} onClick={alternarSom}>
            <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"
              fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2.5 6h2.2L8 3.3v9.4L4.7 10H2.5z" />
              {som ? <path d="M10.6 5.6a3.4 3.4 0 010 4.8M12.4 3.9a5.8 5.8 0 010 8.2" /> : <path d="M10.5 6l3.5 4M14 6l-3.5 4" />}
            </svg>
            Sons das operações: {som ? 'ligados' : 'desligados'}
          </button>

          {/* só admin: esconde do menu lateral Administração, Laboratório e Divulgação (para gravar a tela) */}
          {admin && (
            <button className="menu-acao menu-acao-discreta" role="menuitemcheckbox" aria-checked={!adminOculto}
              title={adminOculto ? 'Mostrar no menu os itens de administrador' : 'Ocultar do menu os itens de administrador'}
              onClick={alternarMenuAdmin}>
              <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"
                fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8z" />
                <circle cx="8" cy="8" r="2" />
                {adminOculto && <path d="M2.5 13.5l11-11" />}
              </svg>
              Itens de admin: {adminOculto ? 'ocultos' : 'visíveis'}
            </button>
          )}

          <button className="menu-acao perigo" role="menuitem" onClick={onSair}>
            <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"
              fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6.5 13.5h-3a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h3" />
              <path d="M10 11l3-3-3-3M13 8H6" />
            </svg>
            Sair da {MARCA.prosa}
          </button>
        </div>
      )}
    </div>
  )
}

/**
 * A conta na tela "Mais" do celular (09/12/2026): as mesmas ações deste menu, no jeito dos Ajustes do
 * iPhone. `parte="topo"`: você (toca e abre o perfil); `parte="fim"`: preferências, modo administrador e Sair.
 */
export function ContaNoMais({ parte, usuario, onSair, onPerfil, foto, admin = false, tema, aoAlternarTema, plano }: Props & { parte: 'topo' | 'fim'; plano?: string | null }) {
  const som = useSomLigado()
  const adminOculto = useMenuAdminOculto()
  const podeSimular = usePodeSimular()
  const simulando = useModoSimulado()
  const ic = (d: string) => <svg viewBox="0 0 24 24"><path d={d} /></svg>
  if (parte === 'topo') return (
    <button type="button" className="tmx-perfil" onClick={() => { fecharMais(); onPerfil() }} aria-label={`${usuario.nome || usuario.email}: abrir ${MARCA.inicio ? 'meu perfil' : 'minha conta'}`}>
      <span className="tmx-perfil-av">{foto ? <img src={foto} alt="" /> : iniciais(usuario.nome ?? '', usuario.email)}</span>
      <span className="tmx-perfil-txt">
        <b>{usuario.nome || usuario.email.split('@')[0]}</b>
        <small>{usuario.email}</small>
        {plano && <span className="tmx-plano">{plano}</span>}
      </span>
      <svg className="tmx-seta" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
    </button>
  )
  return <>
    <GrupoMais titulo="Preferências">
      {aoAlternarTema && <ChaveMais icone={ic('M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z')} rotulo="Modo escuro" ligada={tema !== 'claro'} aoMudar={aoAlternarTema} />}
      <ChaveMais icone={ic('M11 5L6 9H3v6h3l5 4zM15.5 8.5a5 5 0 010 7')} rotulo="Sons das operações" ligada={som} aoMudar={alternarSom} />
    </GrupoMais>
    {admin && (
      <GrupoMais titulo="Modo administrador">
        {podeSimular && !simulando && !adminOculto && (
          <LinhaMais icone={ic('M9 3h6M10 3v6l-5 9a2 2 0 002 3h10a2 2 0 002-3l-5-9V3M7.5 15h9')} rotulo="Simular" aoTocar={() => {
            ligarModoSimulado()
            // abre o painel do modo simulado (saldo, conta real/demo e sair), como o botão do topo
            window.setTimeout(() => window.dispatchEvent(new CustomEvent('modo-simulado:abrir')), 0)
          }} />
        )}
        {/* esconde da tela os itens de administrador (para gravar a tela como um cliente) */}
        <ChaveMais icone={ic('M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6z')} rotulo="Itens de admin visíveis" ligada={!adminOculto} aoMudar={alternarMenuAdmin} />
      </GrupoMais>
    )}
    <button type="button" className="tmx-sair" onClick={() => { fecharMais(); onSair() }}>Sair da {MARCA.prosa}</button>
  </>
}
