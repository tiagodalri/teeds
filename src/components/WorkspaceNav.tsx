import { Fragment, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { abrirAvisoDaLive } from '../core/teeds/lancamento'
import { assinarTransmissao, transmissaoNoAr } from '../core/teeds/transmissao'
import { useMenuAdminOculto } from '../core/menuDeAdmin'
import { Brand } from './Brand'
import { MARCA, FAMILIA_GF } from '../marca'
import './workspace.css'
import { RelogioTopo } from './RelogioTopo'
import { abrirFerramenta, IconeCifrao, IconeCalculadora } from './ferramentas/Ferramentas'
import { abrirMais, fecharMais, useMaisAberto, usaTelaMais } from '../core/menuMais'
import { TelaMais, type GrupoDoMais } from './mais/TelaMais'

export type WorkspacePage = 'inicio' | 'operar' | 'multiplicadores' | 'robos' | 'assistente' | 'gestao' | 'insights' | 'monitoramento' | 'gerenciamento' | 'marketplace' | 'aulas' | 'aovivo' | 'noticias' | 'perfil' | 'ajuda' | 'laboratorio' | 'divulgacao' | 'relatorios'
export const PAGE_NAMES: Record<WorkspacePage, string> = { inicio: 'Início', operar: 'Manual', multiplicadores: 'Multiplicadores', robos: 'Robôs', assistente: 'Assistente', gestao: 'Administração', insights: 'Insights', monitoramento: 'Monitoramento ao vivo', gerenciamento: 'Gerenciamento', marketplace: 'Marketplace', aulas: 'Aulas', aovivo: 'Ao vivo', noticias: 'Notícias', perfil: 'Meu perfil', ajuda: 'Ajuda', laboratorio: 'Laboratório de I.A.', divulgacao: 'Divulgação', relatorios: 'Relatórios', ...(MARCA.menu?.nomes ?? {}) }
const paths: Record<string, string> = {
  relatorios: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  inicio: 'M3 11l9-7 9 7M5 9.5V20h5v-6h4v6h5V9.5',
  operar: 'M3 17l5-6 4 3 9-11M16 3h5v5',
  // multiplicadores (30/10/2026): o "x" do multiplicador com a seta do preço
  multiplicadores: 'M4 6l6 6M10 6l-6 6M13 19l3.5-4 2.5 2 3-5M19 12h3v3', robos: 'M5 7h14v13H5zM12 3v4M8 12h1m6 0h1M9 16h6',
  assistente: 'M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z',
  gerenciamento: 'M4 20V10m8 10V4m8 16v-7',
  marketplace: 'M4 8h16l-1 13H5zM8 8V6a4 4 0 018 0v2', aulas: 'M3 5h7l2 2 2-2h7v15h-7l-2 1-2-1H3zM12 7v14',
  gestao: 'M12 3l8 3v6c0 5-8 9-8 9s-8-4-8-9V6zM8 12l3 3 5-6',
  insights: 'M4 19h16M6 16V10m4 6V6m4 10v-4m4 4V8',
  monitoramento: 'M3 5h18v11H3zM8 20h8M12 16v4M6 13l3-3 2 2 4-5 3 3',
  // o frasco do Laboratório de IA (26/10/2026)
  laboratorio: 'M9 3h6M10 3v6l-5 9a2 2 0 002 3h10a2 2 0 002-3l-5-9V3M7.5 15h9',
  divulgacao: 'M3 10v4a1 1 0 001 1h3l6 4V5L7 9H4a1 1 0 00-1 1zM16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12',
  aovivo: 'M12 12h.01M8.5 15.5a5 5 0 010-7M15.5 8.5a5 5 0 010 7M5.6 18.4a9 9 0 010-12.8M18.4 5.6a9 9 0 010 12.8',
  // jornal dobrado com a linha do gráfico
  noticias: 'M4 5h13v14a1 1 0 001 1H6a2 2 0 01-2-2zM17 9h3v9a2 2 0 01-2 2M7 9h7M7 12.5h7M7 16h4',
  // a Central de ajuda (20/10/2026): o balão com o ponto de interrogação
  ajuda: 'M12 21a9 9 0 100-18 9 9 0 000 18zM9.6 9.3a2.5 2.5 0 014.8.9c0 1.7-2.4 2.2-2.4 3.6M12 17h.01',
  // a marca pode trocar o desenho de um item (ver `menu` em marcas.ts)
  ...(MARCA.menu?.icones ?? {}),
}
export function WorkspaceNav({ page, admin, onNavigate, aoVivoAgora = false, mostrarAoVivo = true, mostrarInicio = false, mostrarDivulgacao = false, mostrarAssistente = true, contaNoMais }: { page: WorkspacePage; /** Celular com a barra de baixo: você no topo e preferências/Sair no fim da tela "Mais" (UserMenu, ContaNoMais). */ contaNoMais?: { topo: ReactNode; fim: ReactNode }; admin: boolean; onNavigate: (page: WorkspacePage) => void; aoVivoAgora?: boolean; mostrarAoVivo?: boolean; mostrarInicio?: boolean; mostrarDivulgacao?: boolean; /** O Assistente só para quem pode usar (admin ou acesso já liberado): para os outros era uma porta trancada. */ mostrarAssistente?: boolean }) {
  const [compact, setCompact] = useState(false)
  const [open, setOpen] = useState(false)
  // o olhinho do menu do avatar: o admin esconde os itens dele para gravar a tela como um cliente
  const adminOculto = useMenuAdminOculto()
  const verAdmin = admin && !adminOculto
  const verDivulgacao = mostrarDivulgacao && !(admin && adminOculto)
  // transmissão ao vivo no ar (12/11/2026): o clique no Ao vivo reabre o popup com o link
  const transmissao = useSyncExternalStore(assinarTransmissao, transmissaoNoAr)
  // o "Mais" da barra inferior (celular) abre este mesmo menu; desde 09/12/2026, no celular com a barra,
  // ele vira a tela "Mais" (core/menuMais.ts), no lugar da gaveta lateral
  useEffect(() => { const abrir = () => { if (usaTelaMais()) abrirMais(); else setOpen(true) }; window.addEventListener('menu:abrir', abrir); return () => window.removeEventListener('menu:abrir', abrir) }, [])
  const maisAberto = useMaisAberto()
  // a tela "Mais" fecha quando a pessoa troca de tela por outro caminho (um link, a barra de baixo)
  useEffect(() => { fecharMais() }, [page])
  const navigate = (next: WorkspacePage) => { onNavigate(next); setOpen(false) }
  const estaSelecionado = (id: WorkspacePage) => page === id || (id === 'gestao' && (page === 'monitoramento' || page === 'insights'))
  const item = (id: WorkspacePage) => <button key={id} data-tour={`nav-${id}`} className={`workspace-link ${estaSelecionado(id) ? 'selected' : ''} ${id === 'aovivo' && aoVivoAgora ? 'no-ar' : ''}`} aria-current={estaSelecionado(id) ? 'page' : undefined} title={PAGE_NAMES[id]} onClick={() => { if (id === 'aovivo' && transmissao) { abrirAvisoDaLive(); setOpen(false) } else navigate(id) }}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[id]} /></svg>
    <span className="workspace-label">{PAGE_NAMES[id]}</span>{id === 'aovivo' && aoVivoAgora && <i className="workspace-aovivo" aria-label="Transmissão no ar agora" title="Transmissão no ar agora"><b className="workspace-label">ao vivo</b></i>}{id === 'assistente' && !FAMILIA_GF && <small className="workspace-lock workspace-label" aria-label="Acesso restrito" title="Acesso restrito"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 018 0v3"/></svg></small>}
  </button>
  /* As seções do menu (09/12/2026): a mesma lista desenha o menu lateral (igual a antes) e a tela "Mais"
     do celular. A ordem e quem vê cada item ficam só aqui. */
  type Entrada = WorkspacePage | 'cambio' | 'calculadora'
  const doCelular: Entrada[] = FAMILIA_GF ? ['cambio', 'calculadora'] : []
  const se = <T,>(condicao: unknown, itens: T[]): T[] => (condicao ? itens : [])
  const secoes: Array<{ id: string; titulo?: string; admin?: boolean; itens: Entrada[] }> = [
    // a home (20/10/2026): primeiro item, quando a marca liga
    { id: 'inicio', itens: se(mostrarInicio, ['inicio']) },
    /* Robôs primeiro, e o terminal manual depois (Tiago, 02/10/2026): quem entra na plataforma vem para
       ligar um robô; operar na mão é a exceção. O id da tela continua 'operar' de propósito.
       Multiplicadores (30/10/2026): por enquanto só administradores. */
    { id: 'operacoes', titulo: 'Operações', itens: ['robos', 'operar', ...se<Entrada>(verAdmin, ['multiplicadores'])] },
    /* 03/11/2026 (Tiago): para os clientes da GF, Ferramentas = Ao vivo, Aulas, Gerenciamento, Relatórios;
       Explorar = Notícias, Marketplace, Ajuda e o Assistente por último (com o cadeado: pede o código).
       O admin (com o olhinho aberto) continua com a ordem de sempre. */
    ...(MARCA.menu?.ordemDoCliente && !verAdmin ? [
      { id: 'ferramentas', titulo: 'Ferramentas', itens: [...se<Entrada>(MARCA.aoVivo && mostrarAoVivo, ['aovivo']), 'aulas', 'gerenciamento', ...se<Entrada>(MARCA.relatorios, ['relatorios']), ...doCelular] as Entrada[] },
      { id: 'explorar', titulo: 'Explorar', itens: [...se<Entrada>(MARCA.noticias, ['noticias']), 'marketplace', ...se<Entrada>(MARCA.suporte, ['ajuda']), 'assistente'] as Entrada[] },
    ] : [
      { id: 'ferramentas', titulo: 'Ferramentas', itens: [...se<Entrada>(MARCA.relatorios, ['relatorios']), 'gerenciamento', ...se<Entrada>(mostrarAssistente, ['assistente']), ...doCelular] as Entrada[] },
      { id: 'explorar', titulo: 'Explorar', itens: [...se<Entrada>(MARCA.aoVivo && mostrarAoVivo, ['aovivo']), ...se<Entrada>(MARCA.noticias, ['noticias']), 'marketplace', 'aulas', ...se<Entrada>(MARCA.suporte, ['ajuda'])] as Entrada[] },
    ]),
    // parceiros de divulgação (27/10/2026): só quem é parceiro, e o admin geral
    { id: 'parceiro', titulo: 'Parceiro', itens: se(verDivulgacao, ['divulgacao']) },
    { id: 'admin', titulo: 'Administração', admin: true, itens: se(verAdmin, [...se<Entrada>(MARCA.laboratorioIA, ['laboratorio']), 'gestao']) },
  ]
  const entrada = (e: Entrada) => e === 'cambio' || e === 'calculadora' ? ferramenta(e) : item(e)
  /* conversor e calculadora (11/11/2026): no computador ficam no topo; no celular em pé o topo não tem
     largura, então entram aqui, em Ferramentas (só aparecem no menu do celular: .so-celular) */
  const ferramenta = (e: 'cambio' | 'calculadora') => <button key={e} className="workspace-link so-celular" onClick={() => { setOpen(false); abrirFerramenta(e) }}><span className="workspace-ferr-icone">{e === 'cambio' ? <IconeCifrao /> : <IconeCalculadora />}</span><span className="workspace-label">{e === 'cambio' ? 'Conversor de moedas' : 'Calculadora'}</span></button>
  /* A tela "Mais" (celular com a barra de baixo): sem o que já está na barra (Início, I.A., Manual, Aulas) */
  const NA_BARRA: Entrada[] = ['inicio', 'robos', 'operar', 'aulas']
  const icone = (e: Entrada) => e === 'cambio' ? <IconeCifrao /> : e === 'calculadora' ? <IconeCalculadora /> : <svg viewBox="0 0 24 24" aria-hidden="true"><path d={paths[e]} /></svg>
  const gruposDoMais: GrupoDoMais[] = secoes.filter((g) => g.titulo).map((g) => ({
    id: g.id, titulo: g.titulo!,
    linhas: g.itens.filter((e) => !NA_BARRA.includes(e)).map((e) => ({
      id: e, icone: icone(e),
      rotulo: e === 'cambio' ? 'Conversor de moedas' : e === 'calculadora' ? 'Calculadora' : PAGE_NAMES[e],
      selecionada: e !== 'cambio' && e !== 'calculadora' && estaSelecionado(e),
      aoVivo: e === 'aovivo' && aoVivoAgora,
      aoTocar: () => {
        if (e === 'cambio' || e === 'calculadora') abrirFerramenta(e)
        else if (e === 'aovivo' && transmissao) abrirAvisoDaLive()
        else onNavigate(e)
      },
    })),
  }))
  return <>
    {maisAberto && <TelaMais grupos={gruposDoMais} topo={contaNoMais?.topo} fim={contaNoMais?.fim} />}
    <button className={`workspace-mobile-toggle ${aoVivoAgora && !open ? 'no-ar' : ''}`} aria-expanded={open} aria-controls="workspace-navigation" aria-label={open ? 'Fechar menu' : 'Abrir menu'} title={open ? 'Fechar menu' : 'Menu'} onClick={() => setOpen(!open)}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">{open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}</svg>
    </button>
    {open && <button className="workspace-shade" aria-label="Fechar menu" onClick={() => setOpen(false)} />}
    <aside className={`workspace-sidebar ${compact ? 'compact' : ''} ${open ? 'mobile-open' : ''}`} onKeyDown={e => { if (e.key === 'Escape') setOpen(false) }}>
      <button className="workspace-brand" aria-label="Página inicial" onClick={() => navigate(MARCA.inicio ? 'inicio' : 'operar')}><Brand assinatura /></button>
      <nav id="workspace-navigation" aria-label="Navegação principal">
        {secoes.map((g) => g.admin
          ? g.itens.length > 0 && <div key={g.id} className="workspace-admin">{g.itens.map(entrada)}</div>
          : <Fragment key={g.id}>{g.titulo && g.itens.length > 0 && <p className="workspace-label">{g.titulo}</p>}{g.itens.map(entrada)}</Fragment>)}
      </nav>
      {/* no celular o topo não tem espaço: a data e a hora ficam no pé do menu */}
      <RelogioTopo className="no-menu" />
      <button className="workspace-collapse" onClick={() => setCompact(!compact)} aria-label={compact ? 'Expandir menu' : 'Recolher menu'} aria-expanded={!compact}>{compact ? '»' : '«'}<span className="workspace-label"> Recolher menu</span></button>
    </aside>
  </>
}
