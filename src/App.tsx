import { useTituloInteiro } from './core/tituloDoTopo'
import { useTelaAbreNoTopo } from './core/rolagemDaTela'
import { TituloDaTela } from './components/titulo/TituloDaTela'
import { emOperacao, marcarEmUso } from './core/atualizacaoSegura'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, lazy, Suspense } from 'react'
import { assinarTransmissao, transmissaoNoAr } from './core/teeds/transmissao'
import { useSimulador } from './hooks/useSimulador'
import { PriceChart, type ChartMode, type ContractMarker } from './components/PriceChart'
import { PositionCard } from './components/PositionCard'
import { BotaoTelaCheia } from './components/BotaoTelaCheia'
import { BotoesDeFerramentas } from './components/ferramentas/Ferramentas'
import { SeletorDeGrafico, graficoGuardado, guardarGrafico, type QualGrafico } from './components/grafico/SeletorDeGrafico'
import { DigitsPanel } from './components/DigitsPanel'
import { labDoBanco } from './core/laboratorio/dados'
import { BoletaAtivo, BotaoCompra, MostradorDuracao, MostradorValor, ResumoDaCompra } from './components/operar/Boleta'
import { UltimasEntradas } from './components/operar/UltimasEntradas'
import { meuParceiro, meusLinks, temVitrine, vincularParceiro, type MeusLinks } from './core/teeds/parceiro'
import { marcarPainel, useMeuPapel, useParceiroEmFoco } from './core/teeds/parceiroEmFoco'
import { TELAS_DE_ADMIN, useMenuAdminOculto } from './core/menuDeAdmin'
import { CatalogoProvider } from './core/teeds/catalogoRobos'
import { usePreferenciaColuna } from './core/teeds/preferenciaColuna'
import { useMarcaEmFoco } from './core/teeds/marcaEmFoco'
import { MonitoramentoBoundary } from './components/MonitoramentoBoundary'
// O monitoramento é só do admin e pesa: entra no pacote sob demanda, para o
// pacote que todo cliente baixa continuar do mesmo tamanho.
const MonitoramentoPanel = lazy(() => import('./components/MonitoramentoPanel').then((m) => ({ default: m.MonitoramentoPanel })))
import { RobotsPanel } from './components/RobotsPanel'
import { WorkspaceNav, PAGE_NAMES, type WorkspacePage } from './components/WorkspaceNav'
import { AccountSwitcher } from './components/AccountSwitcher'
import { UserMenu, ContaNoMais } from './components/UserMenu'
import { ProfilePanel } from './components/ProfilePanel'
import { DerivLogo, IconeElo } from './components/DerivMarca'
import { LoginScreen } from './components/LoginScreen'
import { paginaDeVenda } from './core/teeds/entradaInicial'
import { paginaComQuiz } from './core/teeds/quizDoTrafego'
import { Abrindo, Carregando } from './components/entrada/Carregando'
import { decolar, liberarPouso } from './core/decolagem'
import { definirDonoDoPlano } from './core/teeds/planoDoDia'
import { NovaSenha } from './components/NovaSenha'
import { CadastroEmAnalise } from './components/CadastroEmAnalise'
import { PreAcesso } from './components/PreAcesso'
import { emPreAcesso, estadoDaLive, guardarLiberacaoGeral, idDoYoutube, informarLiveDoApp, informarQuemVeAvisoDaLive, INICIO_DA_LIVE, liberacaoGeralGuardada, LIVE_POR_FORA, PLANO_AGUARDANDO, trancadoAteALive, type EstadoDaLive } from './core/teeds/lancamento'
import { TrancaDoLancamento } from './components/lancamento/TrancaDoLancamento'
import { ligarCorretoraDiscreta } from './marca/corretoraDiscreta'
import { eventoDoPixel, iniciarPixelDoParceiro } from './core/teeds/pixelDoParceiro'
import { LiveDoLancamento } from './components/lancamento/LiveDoLancamento'
import { AceiteDosTermos } from './components/termos/Termos'
import { confirmarInscricao } from './core/teeds/notificacoes'
import { aceiteDoLoginPendente, aceiteGuardado, jaAceitou, limparAceiteDoLogin, registrarAceite } from './core/teeds/termos'
import { startLogin } from './core/deriv/auth'
import { EscolherContaDeriv } from './components/deriv/EscolherContaDeriv'
import { MeuPlano } from './components/plano/MeuPlano'
import { abrirMeuPlano, carregarMeuSubplano, useMeuSubplano } from './core/teeds/subplanos'
import type { DigitContract } from './core/deriv/digits'
import { useCandleSeries, useConnection, useLimitesDuracao, useLiveTick, useProposal, useSymbols } from './hooks/useMarket'
import { pedeDeposito, traduzirErro } from './core/deriv/erros'
import { nomeDoAtivo } from './core/deriv/market'
import { ATIVO_DOS_ROBOS, DERIV, ehSintetico } from './core/deriv/config'
import { useAccount } from './hooks/useAccount'
import { liberadoAntesDaLive, meuPlano, minhaSituacao, registrarContaDeriv, registrarPresenca, souAdmin, type SituacaoDaFicha } from './core/teeds/clientes'
import { marcarPagina, marcarRegiao, ouvirCliques } from './core/teeds/rastro'
import { entregarAutorizacao } from './core/teeds/servidorRobos'
import { AssistentePanel } from './components/AssistentePanel'
import { AssistenteBetaGate } from './components/AssistenteBetaGate'
import { useTeedsAuth } from './hooks/useTeedsAuth'
import { aplicarTema, temaGuardado, type Tema } from './core/tema'
import { DerivDesconectada } from './components/DerivDesconectada'
import type { Granularity } from './core/deriv/types'
import { formatPrice } from './core/chart/scales'
import { atualizarLimites, buyFromProposal, cancelarContrato, cotarMultiplicador, ehMultiplicador, requestProposal, sellContract, type CotacaoMultiplicador } from './core/deriv/trading'
import { BoletaMultiplicador, type PedidoMultiplicador } from './components/operar/BoletaMultiplicador'
import { CartaoMultiplicador } from './components/operar/CartaoMultiplicador'
import { LIVES_AO_VIVO, MARCA, FAMILIA_GF, GF_MEMBRO } from './marca'
import { IconeFechar } from './components/IconeFechar'
import { RelogioTopo } from './components/RelogioTopo'
import { ModoSimuladoTopo, abrirPainelSimulado } from './components/modoSimulado/ModoSimuladoTopo'
import { permitirModoSimulado, useLivroSimulado, useModoSimulado } from './core/teeds/modoSimulado'
import { comprarSimulado, encerrarSimulado, limparContratosSimulados, useContratosSimulados } from './core/teeds/corretoraSimulada'
import { permitirRoteiroManual } from './core/teeds/roteiroManual'
import { abandonarPlanos } from './core/teeds/precoSimulado'
import { ControleDaManual } from './components/roteiroManual/ControleDaManual'
import { SeloCategoria, nomeDaCategoria, type Categoria } from './components/SeloCategoria'
import { LimiteDoSimulador } from './components/plano/LimiteDoSimulador'
import { TravaDaConta } from './components/plano/TravaDaConta'
import { AULAS_DA_ATIVACAO, abrirLiberarConta, telaLivre, useAtivacaoPendente, useContaTravada } from './core/teeds/liberacao'
import { VisorDaApostila } from './components/apostila/VisorDaApostila'
import { dinheiro, simboloMoeda } from './core/dinheiro'
import { usePeriodos } from './core/chart/periodos'
import { aulasTravadasParaGfMember, aulasVistas } from './core/teeds/aulas'
import { boasVindasNoBanco } from './core/teeds/insights'
import { conviteRecebido, liveNoAr, podeTreinar, treinoNoAr, treinoPedido, type Live, type TreinoNoAr } from './core/live/api'
import { IconeAtivo } from './components/IconeAtivo'
import { usePlayerAtivo, useTreinoAtivo } from './core/live/presenca'
import { assinarMudancas, type AssinaturaRealtime } from './core/teeds/realtime'
import { lerPerfil, marcarTourVisto } from './core/teeds/perfil'
import { TourGuiado, passosDoTour } from './components/tour/TourGuiado'
import { BarraInferior } from './components/barra/BarraInferior'
import { MiniCabine } from './components/minicabine/MiniCabine'
import { ehSessaoSimulada, pedirParadaDaSimulada } from './core/teeds/sessaoSimuladaAoVivo'
import { conferirVivasAgora, informarContasDaDeriv, pararNoServidor, type SessaoViva } from './core/teeds/servidorRobos'
import { sinalGFLiberado, tipoNaTela } from './core/deriv/accountAccess'
import { acompanharFimDasSessoes, contratoManual, entradaManual } from './core/som'
import { JANELA, TELA_DA_JANELA, irNaPlataforma, useIrPelasJanelas, voltarAPlataforma } from './core/janelaSolta'
import { AbasDaPlataforma, BotaoNovaAba, useContarTelaDaAba } from './components/abas/AbasDaPlataforma'
import { BotaoJanelaSolta } from './components/janela/BotaoJanelaSolta'
import { SeletorDeQuadros } from './components/operar/multitela/SeletorDeQuadros'
import { comAtivoNaFrente, useMultitela } from './components/operar/multitela/estado'
import type { ContaDaMultitela } from './components/operar/multitela/Quadro'
import { registrarOperacaoManual, registrarPrecosDaManual, manuaisEncerradasDoDia, inicioDoDiaBrasilia } from './core/teeds/clientes'
import { caminhoDaTela, telaDoCaminho, telaDoNome } from './core/rotas'
import { carregarRobosBloqueados } from './core/teeds/robosLiberados'
import { ehCelular } from './core/celular'

// Transmissão ao vivo (marcas com `aoVivo`): a biblioteca de vídeo só baixa
// quando a pessoa abre a página ou entra numa live.
const AoVivoPage = lazy(() => import('./components/aovivo/AoVivo').then((m) => ({ default: m.AoVivoPage })))
const MercadoPanel = lazy(() => import('./components/MercadoPanel').then((m) => ({ default: m.MercadoPanel })))
const BoasVindasEmVideo = lazy(() => import('./components/aulas/BoasVindasEmVideo').then((m) => ({ default: m.BoasVindasEmVideo })))
const EstreiaDoDia = lazy(() => import('./components/aulas/EstreiaDoDia').then((m) => ({ default: m.EstreiaDoDia })))
const DivulgacaoPanel = lazy(() => import('./components/DivulgacaoPanel').then((m) => ({ default: m.DivulgacaoPanel })))
const CarteiraDeriv = lazy(() => import('./components/CarteiraDeriv').then((m) => ({ default: m.CarteiraDeriv })))
const LaboratorioIA = lazy(() => import('./components/laboratorio/LaboratorioIA').then((m) => ({ default: m.LaboratorioIA })))
const AjudaPagina = lazy(() => import('./components/ajuda/AjudaPagina').then((m) => ({ default: m.AjudaPagina })))
const SuporteWidget = lazy(() => import('./components/suporte/SuporteWidget').then((m) => ({ default: m.SuporteWidget })))
// o chat da equipe (27/10/2026): só administradores; entra sob demanda
const ChatDaEquipe = lazy(() => import('./components/equipe/ChatDaEquipe').then((m) => ({ default: m.ChatDaEquipeDoBanco })))
const MeuPerfil = lazy(() => import('./components/perfil/MeuPerfil').then((m) => ({ default: m.MeuPerfil })))
// o Início é a primeira tela da GlobalFly: o download começa junto com o app, não depois do primeiro render
const carregarInicio = () => import('./components/inicio/InicioPagina')
if (MARCA.inicio) void carregarInicio().catch(() => undefined)
const InicioPagina = lazy(() => carregarInicio().then((m) => ({ default: m.InicioPagina })))
// Telas que ninguém vê ao entrar (administração, aulas, loja, gerenciamento) baixam só quando abertas:
// o app principal fica ~30% menor no celular
const AdminPanel = lazy(() => import('./components/AdminPanel').then((m) => ({ default: m.AdminPanel })))
const QuizDoTrafego = lazy(() => import('./components/entrada/QuizDoTrafego').then((m) => ({ default: m.QuizDoTrafego })))
const InsightsPanel = lazy(() => import('./components/InsightsPanel').then((m) => ({ default: m.InsightsPanel })))
const ManagementPanel = lazy(() => import('./components/ManagementPanel').then((m) => ({ default: m.ManagementPanel })))
const AulasPanel = lazy(() => import('./components/AulasPanel').then((m) => ({ default: m.AulasPanel })))
const MarketplacePanel = lazy(() => import('./components/MarketplacePanel').then((m) => ({ default: m.MarketplacePanel })))
const OperationalManagementPanel = lazy(() => import('./components/OperationalManagementPanel').then((m) => ({ default: m.OperationalManagementPanel })))
const RelatoriosPanel = lazy(() => import('./components/relatorios/RelatoriosPanel').then((m) => ({ default: m.RelatoriosPanel })))
const BotaoSimular = lazy(() => import('./components/relatorios/SimuladorDeRelatorio').then((m) => ({ default: m.BotaoSimular })))
/** "1.234,56", "2.000", "1234.56" ou "12,5" viram número: vírgula é o decimal; ponto com
    trios depois ("2.000") é milhar, senão é decimal ("12.5"). */
const lerValor = (t: string) => Number(t.includes(',') || /^[1-9]\d{0,2}(\.\d{3})+$/.test(t) ? t.replace(/\./g, '').replace(',', '.') : t)
const telaAbrindo = (texto: string) => <div className="ger"><div className="adm-vazio">{texto}</div></div>
const PlayerDoTreino = lazy(() => import('./components/aovivo/PlayerDoTreino'))
const PlayerAoVivo = lazy(() => import('./components/aovivo/AoVivo').then((m) => ({ default: m.PlayerGlobal })))
// Gráfico profissional (KLineChart): só baixa para quem vê (hoje, admin da GlobalFly).
const GraficoPro = lazy(() => import('./components/grafico/GraficoPro').then((m) => ({ default: m.GraficoPro })))
// O gráfico do TradingView (30/10/2026): só baixa para quem escolhe ele no seletor.
const PainelDeComando = lazy(() => import('./components/grafico/PainelDeComando').then((m) => ({ default: m.PainelDeComando })))
// Multitela (10/11/2026): a grade de 2, 4 ou 6 ativos, carregada só quando alguém usa
const Multitela = lazy(() => import('./components/operar/multitela/Multitela').then((m) => ({ default: m.Multitela })))
const GraficoTradingView = lazy(() => import('./components/grafico/GraficoTradingView').then((m) => ({ default: m.GraficoTradingView })))
// Quem chega pelo link da live sem conta (fase de testes, com o link público ligado).
const Convidado = lazy(() => import('./components/aovivo/Convidado').then((m) => ({ default: m.Convidado })))

const INDICADORES = [
  { id: 'sma', label: 'Média 20', titulo: 'Média móvel simples de 20 períodos' },
  { id: 'ema', label: 'EMA 50', titulo: 'Média móvel exponencial de 50 períodos' },
  { id: 'bollinger', label: 'Bollinger', titulo: 'Bandas de Bollinger de 20 períodos' },
  { id: 'rsi', label: 'RSI 14', titulo: 'Índice de força relativa de 14 períodos' },
  { id: 'macd', label: 'MACD', titulo: 'Convergência e divergência de médias móveis' },
  { id: 'fibonacci', label: 'Fibonacci', titulo: 'Retração de Fibonacci entre a mínima e a máxima visíveis' },
] as const

/** Títulos dos grupos no seletor de ativos do Manual. */
const NOME_DO_MERCADO: Record<string, string> = { synthetic_index: 'Sintéticos', forex: 'Forex', commodities: 'Metais' }

const TIMEFRAMES: { label: string; value: Granularity }[] = [
  { label: '1m', value: 60 }, { label: '5m', value: 300 }, { label: '15m', value: 900 },
  { label: '1h', value: 3600 }, { label: '4h', value: 14400 }, { label: '1d', value: 86400 },
]

const STATUS_LABEL: Record<string, string> = {
  // Na marca com transmissão, "Ao vivo" é a live: a conexão vira "Conectado".
  idle: 'Iniciando', connecting: 'Conectando', open: MARCA.aoVivo ? 'Conectado' : 'Ao vivo',
  reconnecting: 'Reconectando', closed: 'Desconectado',
}

/** Ids dos contratos comprados nesta tela, por conta — para separar do que os robos fazem. */
const chaveManuais = (contaId: string) => `${MARCA.id}.posicoes-manuais.${contaId}`
function lerManuais(contaId: string | null): number[] {
  try {
    if (!contaId) return []
    const lista = JSON.parse(sessionStorage.getItem(chaveManuais(contaId)) || '[]')
    return Array.isArray(lista) ? lista.filter((n) => Number.isFinite(n)) : []
  } catch { return [] }
}

function assistenteBetaJaLiberado() {
  try { return sessionStorage.getItem(`assistente-beta:${MARCA.id}`) === 'liberado' }
  catch { return false }
}

export default function App() {
  const connection = useConnection()
  const { symbols, loading: loadingSymbols, error: symbolsError } = useSymbols()
  const teeds = useTeedsAuth()
  // o token mais novo: a sessão renova sozinha a cada hora, e o que roda em intervalo (a live, a presença,
  // as I.A. bloqueadas) tem de usar sempre o atual, senão para com 401 depois de 1 hora (09/11/2026)
  const sessaoAtual = useRef(teeds.sessao)
  sessaoAtual.current = teeds.sessao
  // o Laboratório de IA fala com o banco com o login de quem é admin (26/10/2026).
  // Fica aqui em cima, com os outros hooks: abaixo dos `return` antecipados da tela
  // (carregando, login) ele mudava a ordem dos hooks e a página ficava em branco.
  const apiDoLaboratorio = useMemo(() => (teeds.sessao ? labDoBanco(teeds.sessao, teeds.usuario?.nome || teeds.sessao.usuario.email) : null), [teeds.sessao, teeds.usuario?.nome])
  // o plano do dia é de quem está logado (antes de qualquer tela ler)
  definirDonoDoPlano(teeds.sessao?.usuario.id)
  /*
    A ficha nasce 'pendente' quando veio da fila de cadastro (30/09/2026): a
    conta existe para a senha provisória poder ir por e-mail na hora, mas a
    plataforma só abre depois da aprovação. `null` = ainda lendo.
  */
  const [situacao, setSituacao] = useState<SituacaoDaFicha | null>(null)
  const [admin, setAdmin] = useState<boolean | null>(null)
  const [pedidoSimulacao, setPedidoSimulacao] = useState(0)
  const [relatorioSimulado, setRelatorioSimulado] = useState(false)
  /** A conferencia de administrador falhou (rede, token) — diferente de "nao e admin". */
  const [adminFalhou, setAdminFalhou] = useState(false)
  const [adminUserId, setAdminUserId] = useState<string | null>(null)
  const adminConfirmado = admin === true && !!teeds.sessao && adminUserId === teeds.sessao.usuario.id
  // o modo simulado só existe para o administrador confirmado desta conta (o aparelho guardar "ligado" não basta)
  useEffect(() => { permitirModoSimulado(adminConfirmado) }, [adminConfirmado])
  /* A tela RENASCE quando a plataforma muda.

     Trocar de marca trocava o filtro das consultas novas, mas o que já estava
     carregado da outra continuava na tela — e os caches em `ref` (clientes já
     pedidos, fotos já pedidas) sobreviviam. Resultado: com o seletor em OMNI
     apareciam sessões da Teeds (Tiago, 06/10/2026). É exatamente a lição que
     o painel de Administração já tinha registrado em 30/09, quando os
     depósitos da OMNI apareceram na Teeds: `key` resolve de uma vez, porque
     não sobra estado nenhum da marca anterior. */
  const [marcaEmFoco] = useMarcaEmFoco()
  const [mostrarColuna, alterarColuna] = usePreferenciaColuna(teeds.sessao?.usuario.id ?? null, adminConfirmado)
  const simulador = useSimulador(teeds.sessao)
  const conta = useAccount({ email: teeds.sessao?.usuario.email, simulador: adminConfirmado || simulador, tokenTeeds: teeds.sessao?.token })
  // Acesso somente-demo (demonstração): a conta virtual se apresenta como real nas telas
  // do próprio cliente. Só a tela muda: as operações continuam indo para a conta virtual.
  // Rótulos trocados (27/10/2026, exercícios internos): a virtual aparece como real e a real como demo, a "real" primeiro.
  const contasParaMostrar = conta.somenteDemo ? conta.accounts.map((c) => ({ ...c, type: 'real' }))
    : conta.rotulosTrocados ? conta.accounts.map((c) => ({ ...c, type: tipoNaTela(c.type, true) })).sort((a, b) => Number(a.type === 'demo') - Number(b.type === 'demo'))
    : conta.accounts
  /*
    Modo simulado geral (12/11/2026, só admin): saldo, conta real/demo, compras manuais e I.A. de
    mentira, com a tag "Simulado" no topo. `sim` é null para quem não é admin ou com o modo desligado.
  */
  const sim = useModoSimulado()
  const contratosSimulados = useContratosSimulados()
  const livroSimulado = useLivroSimulado()
  useEffect(() => { if (!sim) limparContratosSimulados() }, [!!sim]) // eslint-disable-line react-hooks/exhaustive-deps
  // se a conta escolhida aparece como demo na tela do próprio cliente
  const demoNaTela = sim ? sim.conta === 'demo' : conta.rotulosTrocados ? !conta.isDemo : conta.isDemo && !conta.somenteDemo
  /** A conta é real na tela (confirmação de dois toques, textos de "dinheiro real"). */
  const contaRealNaTela = sim ? sim.conta === 'real' : !conta.isDemo
  /** O saldo que as telas mostram: o simulado no modo simulado; senão o da Deriv. O banco recebe sempre o de verdade. */
  const saldoNaTela: number | null = sim ? sim.saldo : conta.balance ? conta.balance.amount : null
  const rotulosNaTela = sim ? false : conta.rotulosTrocados
  const abrirCarteira = () => (sim ? abrirPainelSimulado() : setVerCarteira(true))
  // sair é sair de tudo: a autorização da Deriv deste aparelho sai junto com a conta
  const sairDeTudo = () => {
    // quem entrar depois neste aparelho escolhe a conta da Deriv (não cai na desta pessoa)
    conta.desconectar()
    try { localStorage.removeItem(`${MARCA.id}.deriv.dono`) } catch { /* sem armazenamento */ }
    void teeds.sair()
  }
  const [verPerfil, setVerPerfil] = useState(false)
  // a carteira da Deriv (escopo `payment`, 26/10/2026)
  const [verCarteira, setVerCarteira] = useState(false)
  // "Meu perfil" (GlobalFly, 20/10/2026): a foto vai para o menu do usuário
  const [fotoPerfil, setFotoPerfil] = useState<string | null>(null)
  // Selo Silver/Gold no topo (GlobalFly): vem da ficha, junto com a foto
  const [categoria, setCategoria] = useState<Categoria | null>(null)
  // 05/11/2026: o subplano do GF Member (Gold, Black, Prestige) e a janela "Meu plano"
  const meuSubplano = useMeuSubplano()
  // 16/11/2026: Gold sem saldo na conta real da GF = só Início, Suporte, Perfil, depósitos e Marketplace
  const contaTravada = useContaTravada()
  const ativacaoPendente = useAtivacaoPendente()
  const [planoAberto, setPlanoAberto] = useState<{ foco: string | null } | null>(null)
  useEffect(() => {
    if (!MARCA.seloCategoria) return
    void carregarMeuSubplano(teeds.sessao)
    const abrir = (e: Event) => { void carregarMeuSubplano(teeds.sessao); setPlanoAberto({ foco: (e as CustomEvent<string | null>).detail ?? null }) }
    window.addEventListener('plataforma:meu-plano', abrir)
    // 10/11/2026: quem compra o Black/Prestige na Cakto volta para a aba da plataforma;
    // relê o plano ao voltar (no máximo a cada 30 s) para o selo trocar sem recarregar.
    let ultimaLeitura = Date.now()
    const aoVoltar = () => { if (document.visibilityState === 'visible' && Date.now() - ultimaLeitura > 30000) { ultimaLeitura = Date.now(); void carregarMeuSubplano(teeds.sessao) } }
    document.addEventListener('visibilitychange', aoVoltar)
    return () => { window.removeEventListener('plataforma:meu-plano', abrir); document.removeEventListener('visibilitychange', aoVoltar) }
  }, [teeds.sessao?.usuario.id]) // eslint-disable-line react-hooks/exhaustive-deps
  // suporte (20/10/2026): o botão flutuante do admin abre a caixa de entrada
  const [pedidoCaixa, setPedidoCaixa] = useState(0)
  // as sessões vivas que a tela de robôs busca: a home e a mini-cabine usam as mesmas (21/10/2026)
  const [vivasRobos, setVivasRobos] = useState<SessaoViva[]>([])
  // as I.A. vendidas à parte (GlobalFly): quais esta pessoa ainda não tem; e o "ir para" do cadeado
  useEffect(() => {
    void carregarRobosBloqueados(teeds.sessao)
    const recarregar = () => { if (document.visibilityState === 'visible') void carregarRobosBloqueados(sessaoAtual.current) }
    document.addEventListener('visibilitychange', recarregar)
    return () => document.removeEventListener('visibilitychange', recarregar)
  }, [teeds.sessao?.usuario.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const ir = (e: Event) => { const t = telaDoNome((e as CustomEvent<string>).detail); if (t) setTela(t) }
    window.addEventListener('plataforma:ir', ir)
    return () => window.removeEventListener('plataforma:ir', ir)
  }, [])
  // o som do fim da sessão (meta ou stop), de qualquer tela: som.ts
  useEffect(() => { acompanharFimDasSessoes(vivasRobos) }, [vivasRobos])
  const [tema, setTema] = useState<Tema>(temaGuardado)
  // GlobalFly | TradingView: a escolha fica neste aparelho
  const [qualGrafico, setQualGrafico] = useState<QualGrafico>(graficoGuardado)
  const trocarGrafico = (q: QualGrafico) => { setQualGrafico(q); guardarGrafico(q) }
  const alternarTema = () => {
    const novo = tema === 'claro' ? 'escuro' : 'claro'
    setTema(novo)
    aplicarTema(novo)
  }

  const [selected, setSelected] = useState<string | null>(null)
  const [granularity, setGranularity] = useState<Granularity>(60)
  const [mode, setMode] = useState<ChartMode>('candles')
  const [indicadores, setIndicadores] = useState<string[]>(['sma'])
  // O período das médias é escolhido no gráfico (clicando na linha); o botão acompanha.
  const periodos = usePeriodos()
  const [search, setSearch] = useState('')
  const [seletorAtivo, setSeletorAtivo] = useState(false)
  const [stake, setStake] = useState(10)
  const [stakeTexto, setStakeTexto] = useState<string | null>(null)
  const [duration, setDuration] = useState(5)
  const [unidade, setUnidade] = useState<'t' | 's' | 'm'>('m')
  const [comprando, setComprando] = useState<string | null>(null)
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null)
  // Em conta real o primeiro clique arma e o segundo compra; guarda o tipo armado.
  const [confirmar, setConfirmar] = useState<string | null>(null)
  const compraEmCurso = useRef(false)
  const [vendendo, setVendendo] = useState<number | null>(null)
  const [modo, setModo] = useState<'direcao' | 'digitos'>('direcao')
  // Multitela (10/11/2026, ideia do Victor Dias): na GlobalFly
  const [multitela, mudarMultitela] = useMultitela()
  // GlobalFly abre na home (20/10/2026); as outras marcas, no terminal manual
  // F5 / app voltando do segundo plano: continua na tela em que a pessoa estava (só as telas de cliente)
  const [tela, setTelaEscolhida] = useState<WorkspacePage>(() => {
    // a janela solta mostra só o painel dela (janelaSolta.ts)
    if (JANELA) return TELA_DA_JANELA[JANELA]
    const padrao: WorkspacePage = MARCA.inicio ? 'inicio' : 'operar'
    // o endereço manda (globalflytrade.com/ia abre a I.A.); sem endereço, a tela em que a pessoa estava
    const doEndereco = telaDoCaminho(location.pathname) ?? telaDoNome(new URLSearchParams(location.search).get('tela'))
    const antes = doEndereco ?? (history.state as { tela?: WorkspacePage } | null)?.tela
    const QUE_VOLTAM: WorkspacePage[] = ['inicio', 'operar', 'robos', 'aulas', 'gerenciamento', ...(MARCA.relatorios ? ['relatorios' as const] : []), 'marketplace', 'noticias', 'perfil', 'ajuda', ...(doEndereco ? ['aovivo', 'gestao', 'insights', 'monitoramento', 'multiplicadores'] as WorkspacePage[] : []),
      // o Assistente pede o código antes: pelo endereço, sem ter liberado, a página abria em branco (18/11/2026)
      ...(doEndereco && assistenteBetaJaLiberado() ? ['assistente' as const] : [])]
    return antes && QUE_VOLTAM.includes(antes) && (antes !== 'inicio' || MARCA.inicio) && (antes !== 'noticias' || MARCA.noticias) && (antes !== 'aovivo' || MARCA.aoVivo) ? antes : padrao
  })
  // Na janela solta a tela não muda: um link de outra tela abre na plataforma principal.
  const setTela = useCallback((t: WorkspacePage) => {
    if (JANELA) { if (t !== TELA_DA_JANELA[JANELA]) irNaPlataforma(t); return }
    setTelaEscolhida(t)
  }, [])
  useIrPelasJanelas(setTela)
  // 08/12/2026: com abas dentro da plataforma, cada aba conta à barra a tela em que está
  useContarTelaDaAba(tela)
  const telaAgora = useRef(tela)
  telaAgora.current = tela
  // saiu do Manual: na volta ele abre de novo com um ativo só (pedido do Tiago, 10/11/2026: "pra não dar confusão")
  useEffect(() => { if (tela !== 'operar' && multitela.n !== 1) mudarMultitela((e) => ({ ...e, n: 1 })) }, [tela]) // eslint-disable-line react-hooks/exhaustive-deps
  const [pedirCodigoAssistente, setPedirCodigoAssistente] = useState(false)
  const [assistenteLiberado, setAssistenteLiberado] = useState(assistenteBetaJaLiberado)
  const [payoutBase, setPayoutBase] = useState(19.55)

  const activeSymbol = useMemo(() => {
    if (selected) return symbols.find((s) => s.symbol === selected) ?? null
    // abre no índice da casa (75); se ele estiver fechado, no primeiro aberto da lista
    return symbols.find((s) => s.symbol === ATIVO_DOS_ROBOS && s.isOpen && !s.isSuspended)
      ?? symbols.find((s) => s.isOpen && !s.isSuspended) ?? symbols[0] ?? null
  }, [symbols, selected])

  const symbolCode = activeSymbol?.symbol ?? null
  const { candles, loading: loadingCandles } = useCandleSeries(symbolCode, granularity)
  const { tick, direction } = useLiveTick(symbolCode)
  const limites = useLimitesDuracao(symbolCode)
  const moeda = conta.account?.currency ?? 'USD'

  // A duracao obedece ao que a Deriv aceita neste ativo, na unidade escolhida.
  const faixa = unidade === 't' ? limites.ticks : unidade === 's' ? limites.segundos : limites.minutos
  const dentroDaFaixa = (d: number) =>
    faixa ? Math.min(faixa[1], Math.max(faixa[0], Math.round(d) || faixa[0])) : Math.max(1, Math.round(d) || 1)
  useEffect(() => { setDuration(dentroDaFaixa) }, [faixa]) // eslint-disable-line react-hooks/exhaustive-deps
  const trocarUnidade = (u: 't' | 's' | 'm') => {
    setUnidade(u)
    setDuration(u === 't' ? 5 : u === 's' ? 60 : 5)
  }
  // Forex e metais não têm ticks nem segundos: ao trocar para um deles, a
  // unidade pula sozinha para minutos (e a faixa leva ao mínimo de 15 ou 5).
  useEffect(() => {
    const atual = unidade === 't' ? limites.ticks : unidade === 's' ? limites.segundos : limites.minutos
    if (atual) return
    const outra = limites.minutos ? 'm' : limites.segundos ? 's' : limites.ticks ? 't' : null
    if (outra) trocarUnidade(outra)
  }, [limites]) // eslint-disable-line react-hooks/exhaustive-deps

  // Dígitos só existem nos índices sintéticos. Em forex/metais o modo some.
  const sintetico = ehSintetico(activeSymbol)
  useEffect(() => { if (!sintetico && modo === 'digitos') setModo('direcao') }, [sintetico, modo])
  // Forex fecha à noite e no fim de semana; a Deriv diz se está aberto.
  const mercadoAberto = !activeSymbol || (activeSymbol.isOpen && !activeSymbol.isSuspended)

  /*
    A confirmacao em conta real desarma sozinha: ao mudar valor, duracao,
    modo ou ativo, e depois de alguns segundos parada. Antes ficava armada
    para sempre — dava para trocar 10 por 1.000 e comprar sem confirmar de novo.
  */
  useEffect(() => { setConfirmar(null) }, [stake, duration, unidade, modo, symbolCode])
  useEffect(() => {
    if (!confirmar) return
    const t = setTimeout(() => setConfirmar(null), 8_000)
    return () => clearTimeout(t)
  }, [confirmar])

  // Boa noticia nao precisa ficar na tela; erro fica ate a proxima acao.
  useEffect(() => {
    if (!aviso || aviso.tipo !== 'ok') return
    const t = setTimeout(() => setAviso(null), 6_000)
    return () => clearTimeout(t)
  }, [aviso])

  const call = useProposal({
    symbol: symbolCode, contractType: 'CALL', amount: stake,
    duration, durationUnit: unidade, socket: conta.socket, currency: moeda,
  })
  const put = useProposal({
    symbol: symbolCode, contractType: 'PUT', amount: stake,
    duration, durationUnit: unidade, socket: conta.socket, currency: moeda,
  })

  const semMarkup = useProposal({
    symbol: symbolCode, contractType: 'CALL', amount: 10,
    duration: 5, durationUnit: 'm', enabled: tela === 'gestao',
  })
  useEffect(() => { if (semMarkup.payout) setPayoutBase(semMarkup.payout) }, [semMarkup.payout])

  // ------------------------------------------------------------------
  // Cadastro de clientes no Supabase: registra a presenca de quem abriu
  // a plataforma logado e cada conta Deriv que conectou. Falha em
  // silencio — o cadastro e util, nunca condicao para operar.
  // ------------------------------------------------------------------
  // Lê a situação da ficha a cada sessão nova. Enquanto não voltar, o App
  // segue mostrando "abrindo a plataforma…" — nunca a plataforma por engano.
  // 31/10/2026 (abrir mais rápido): quem já estava ativo neste aparelho entra
  // na hora e a conferência com o banco corre por trás. Só "ativo" fica
  // guardado: pendente, suspenso etc. continuam esperando a resposta.
  useEffect(() => {
    if (!teeds.sessao) { setSituacao(null); return }
    const chave = `${MARCA.id}.situacao.${teeds.sessao.usuario.id}`
    let guardada: string | null = null
    try { guardada = localStorage.getItem(chave) } catch { /* sem armazenamento */ }
    if (guardada === 'ativo') setSituacao('ativo')
    let vivo = true
    minhaSituacao(teeds.sessao).then((s) => {
      try { if (s === 'ativo') localStorage.setItem(chave, s); else localStorage.removeItem(chave) } catch { /* só agora */ }
      if (vivo) setSituacao(s)
    })
    return () => { vivo = false }
  }, [teeds.sessao?.usuario.id]) // eslint-disable-line react-hooks/exhaustive-deps

  /*
    Termos de uso (27/10/2026): obrigatório no primeiro acesso, e de novo a cada
    versão nova. A palavra final é do banco (termos_aceites); o atalho do
    aparelho só evita piscar a tela de aceite para quem já aceitou.
  */
  const [termosOk, setTermosOk] = useState<boolean | null>(null)
  useEffect(() => {
    if (!MARCA.termos || !teeds.sessao) { setTermosOk(null); return }
    const sessao = teeds.sessao
    const guardado = aceiteGuardado(sessao.usuario.id)
    setTermosOk(guardado ? true : null)
    let vivo = true
    jaAceitou(sessao).then((ok) => { if (vivo) setTermosOk(ok) }).catch(() => { if (vivo) setTermosOk(guardado) })
    // a caixinha marcada no login vira um registro no banco (com data, hora, IP e aparelho)
    if (aceiteDoLoginPendente()) registrarAceite(sessao, 'login').then(limparAceiteDoLogin).catch(() => undefined)
    return () => { vivo = false }
  }, [teeds.sessao?.usuario.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // notificações: o aparelho já autorizado fica inscrito na conta que entrou (27/10/2026)
  useEffect(() => {
    if (MARCA.notificacoes && teeds.sessao) void confirmarInscricao(teeds.sessao)
  }, [teeds.sessao?.usuario.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const usuarioTeedsId = teeds.sessao?.usuario.id ?? null
  useEffect(() => {
    if (!teeds.sessao) { setAdmin(false); return }
    let ativo = true
    setAdmin(null)
    setAdminUserId(null)
    setAdminFalhou(false)
    souAdmin(teeds.sessao, true).then((permitido) => {
      if (ativo) { setAdminUserId(usuarioTeedsId); setAdmin(permitido) }
    }).catch(() => {
      /*
        Falhou a conferencia (Supabase fora, token vencido): NAO e "nao e
        admin". `admin` fica null — e null e o que mantem um acesso restrito
        a demo fechado (fail closed). Gravar false aqui abria a conta real
        para o login somente-demo justamente quando a rede falha.
      */
      if (ativo) { setAdmin(null); setAdminFalhou(true) }
    })
    return () => { ativo = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usuarioTeedsId])

  /*
    04/11/2026 (Tiago: "pq às vezes as coisas de adm somem da minha tela?"). A conferência acima roda uma
    vez por conta. Se ela falhava (login vencido na hora de abrir, rede oscilando), o admin ficava sem os
    itens de administração até sair e entrar de novo. Agora a falha tenta de novo sozinha: em 1,5 s e
    depois com espera crescente (até 1 min), na hora em que a rede volta ou a aba ganha foco, e de novo
    quando o login renova o token.
  */
  const tokenTeeds = teeds.sessao?.token ?? null
  useEffect(() => {
    const sessao = teeds.sessao
    if (!adminFalhou || !sessao) return
    let ativo = true
    let n = 0
    let espera = 0
    const tentar = () => {
      if (!ativo) return
      souAdmin(sessao, true).then((permitido) => {
        if (ativo) { setAdminUserId(sessao.usuario.id); setAdmin(permitido); setAdminFalhou(false) }
      }).catch(() => { if (ativo) espera = window.setTimeout(tentar, Math.min(60_000, 3_000 * 2 ** n++)) })
    }
    espera = window.setTimeout(tentar, 1_500)
    const agora = () => { window.clearTimeout(espera); tentar() }
    window.addEventListener('online', agora)
    window.addEventListener('focus', agora)
    return () => { ativo = false; window.clearTimeout(espera); window.removeEventListener('online', agora); window.removeEventListener('focus', agora) }
  }, [adminFalhou, tokenTeeds]) // eslint-disable-line react-hooks/exhaustive-deps

  // Nunca mantém um cliente numa rota administrativa, nem após troca de conta
  // ou falha na conferência.
  // Sem sessão ainda (o login restaurando ao abrir o link /admin), não decide: só a tela de entrada aparece.
  useEffect(() => {
    if (!teeds.sessao) return
    // o "não é admin" vale só quando a resposta é DESTE login (o false de antes da sessão não conta)
    const naoEhAdmin = admin === false && adminUserId === teeds.sessao.usuario.id
    if ((naoEhAdmin || adminFalhou) && (tela === 'gestao' || tela === 'insights' || tela === 'monitoramento' || tela === 'multiplicadores')) setTela('operar')
  }, [admin, adminFalhou, adminUserId, tela, teeds.sessao])

  // App com cara de nativo (marcas com `appNativo`): o atalho do ícone abre a
  // tela pedida (?tela=robos) e o voltar do Android/gesto do iPhone volta à
  // tela anterior, em vez de fechar o app. Cada troca de tela vira um passo
  // no histórico; o endereço não muda.
  // "Tem live no ar?" a cada 30 s: acende o ponto vermelho do menu.
  const [liveAgora, setLiveAgora] = useState<Live | null>(null)
  const [avisoLive, setAvisoLive] = useState<Live | null>(null)
  // Sala de treino no ar (20/10/2026): o GF Member vê o selo do topo, o ponto
  // do menu e o aviso "Live iniciada" (fica até ele entrar ou fechar).
  const [treinoAgora, setTreinoAgora] = useState<TreinoNoAr | null>(null)
  const [avisoTreino, setAvisoTreino] = useState(false)
  // o aviso de "Live iniciada" também sai sozinho (cobria o topo no celular)
  useEffect(() => { if (!avisoTreino) return; const t = window.setTimeout(() => setAvisoTreino(false), 20000); return () => window.clearTimeout(t) }, [avisoTreino])
  // a transmissão ao vivo ligada pelos administradores (12/11/2026): o Ao vivo do menu pisca para todos
  const transmissaoAgora = useSyncExternalStore(assinarTransmissao, transmissaoNoAr)
  const aoVivoAgora = Boolean(liveAgora) || Boolean(treinoAgora) || transmissaoAgora
  // Convidado que prefere entrar na conta: a tela de login no lugar da porta do convite.
  const [querLogin, setQuerLogin] = useState(false)
  useEffect(() => { if (!avisoLive) return; const t = window.setTimeout(() => setAvisoLive(null), 20000); return () => window.clearTimeout(t) }, [avisoLive])
  const playerAoVivo = usePlayerAtivo()
  const treinoAtivo = useTreinoAtivo()
  useEffect(() => {
    if (!LIVES_AO_VIVO || !teeds.sessao) { setLiveAgora(null); return }
    const sessao = teeds.sessao
    let vivo = true
    const ver = () => {
      liveNoAr(sessao).then((l) => {
        if (!vivo) return
        setLiveAgora((antes) => (antes?.id === l?.id && antes?.titulo === l?.titulo ? antes : l))
        // "Começou agora": uma vez por live, para quem ainda não está nela.
        if (l) {
          const chave = `${MARCA.id}.aovivo.avisado`
          let visto: string | null = null
          try { visto = localStorage.getItem(chave) } catch { /* sem armazenamento */ }
          if (visto !== l.id) { setAvisoLive(l); try { localStorage.setItem(chave, l.id) } catch { /* idem */ } }
        }
      }).catch(() => undefined)
    }
    ver()
    const t = window.setInterval(ver, 30000)
    return () => { vivo = false; window.clearInterval(t) }
  }, [teeds.sessao?.usuario.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Com as lives desligadas, o "Ao vivo" é só a sala de treino: aparece para admin e GF Member
  const [membroTreino, setMembroTreino] = useState<boolean | null>(null)
  // O plano da ficha: o GF Member ('treino') vê as aulas com o aviso de liberação até a live (28/10/2026)
  const [plano, setPlano] = useState<string | null>(null)
  const canalDoTreino = useRef<AssinaturaRealtime | null>(null)
  useEffect(() => { if (teeds.sessao?.token) canalDoTreino.current?.atualizarToken(teeds.sessao.token) }, [teeds.sessao?.token])
  useEffect(() => {
    // 26/11/2026 (pedido do Tiago): o Ao vivo pisca também para a equipe quando a sala de treino está no ar,
    // como na transmissão pelo link do Meet; o aviso que aparece na tela continua só para quem assiste
    if (!MARCA.aoVivo || !teeds.sessao || admin === null) { setTreinoAgora(null); return }
    let vivo = true
    let t: number | undefined
    let pedido = 0
    const ver = () => {
      const s = sessaoAtual.current
      if (!s) return
      const este = ++pedido
      treinoNoAr(s).then((agora) => {
        if (!vivo || este !== pedido) return // vale só a resposta mais nova
        setTreinoAgora((antes) => (antes?.iniciadaEm === agora?.iniciadaEm ? antes : agora))
        if (!agora) { setAvisoTreino(false); return }
        if (admin) return
        // uma vez por sessão de treino
        const chave = `${MARCA.id}.treino.avisado`
        let visto: string | null = null
        try { visto = localStorage.getItem(chave) } catch { /* sem armazenamento */ }
        if (visto !== agora.iniciadaEm) { setAvisoTreino(true); try { localStorage.setItem(chave, agora.iniciadaEm) } catch { /* idem */ } }
      }).catch(() => undefined)
    }
    const aoVoltar = () => { if (document.visibilityState === 'visible') ver() }
    void podeTreinar(teeds.sessao).then((membro) => {
      if (!vivo || !membro) return
      // a sala de treino já fica baixada (clicar em "Entrar" abre na hora), mas
      // depois que a tela de entrada assentou: os 680 KB não disputam a rede com ela
      const baixarSala = () => void import('./components/aovivo/AoVivo').catch(() => undefined)
      const ocioso = (window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback
      if (ocioso) ocioso(baixarSala, { timeout: 6000 }); else window.setTimeout(baixarSala, 4000)
      ver()
      // Na hora (20/10/2026): o banco avisa quando o admin começa ou encerra, e a
      // plataforma pergunta de novo. A conferência de 15 s fica só de reserva.
      canalDoTreino.current = assinarMudancas({
        token: sessaoAtual.current?.token ?? '', canal: `treino-no-ar-${MARCA.id}`,
        tabelas: [{ tabela: 'treino_no_ar', filtro: `marca=eq.${MARCA.id}` }],
        aoMudar: () => ver(),
      })
      t = window.setInterval(ver, 15000)
      document.addEventListener('visibilitychange', aoVoltar)
    })
    return () => {
      vivo = false; window.clearInterval(t)
      document.removeEventListener('visibilitychange', aoVoltar)
      canalDoTreino.current?.fechar(); canalDoTreino.current = null
    }
  }, [teeds.sessao?.usuario.id, admin, plano]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (tela === 'aovivo') setAvisoTreino(false) }, [tela])
  // 06/11/2026: cliente liberado pelo administrador antes da live (só a Nathalia, por enquanto)
  const [liberadoAntes, setLiberadoAntes] = useState(false)
  const [planoLido, setPlanoLido] = useState(false)
  useEffect(() => {
    setPlanoLido(false)
    if (!teeds.sessao) { setPlano(null); setLiberadoAntes(false); return }
    let vivo = true
    void meuPlano(teeds.sessao).then((p) => { if (vivo) { setPlano(p); setPlanoLido(true) } })
    if (MARCA.id === 'globalfly') void liberadoAntesDaLive(teeds.sessao).then((l) => { if (vivo) setLiberadoAntes(l) })
    return () => { vivo = false }
  }, [teeds.sessao?.usuario.id]) // eslint-disable-line react-hooks/exhaustive-deps

  /*
    Funil da live de lançamento (GlobalFly, aprovado em 02/11/2026): quem se
    inscreveu entra na plataforma de verdade, trancada até a live de 09/11
    (TrancaDoLancamento). O administrador vê como o inscrito vê com ?ver=inscrito.
  */
  const previaInscrito = MARCA.id === 'globalfly' && admin === true && new URLSearchParams(location.search).get('ver') === 'inscrito'
  const [live, setLive] = useState<EstadoDaLive | null>(null)
  /*
    08/11/2026 (Tiago): ninguém é liberado sozinho às 20h30; vale o botão "Liberar acesso geral"
    (Administração › Clientes), que marca liberadoEm no banco. Enquanto o banco não responde, vale
    o que o aparelho já sabe; sem isso, na dúvida fica trancado (nunca abre sozinho pelo relógio).
  */
  const liberadoGeral = MARCA.id !== 'globalfly' || (live ? !!live.liberadoEm : liberacaoGeralGuardada())
  useEffect(() => { if (live) guardarLiberacaoGeral(live.liberadoEm) }, [live?.liberadoEm]) // eslint-disable-line react-hooks/exhaustive-deps
  // na liberação geral o plano de quem já era cliente muda no banco (ex.: Sem simulador → GF Member)
  useEffect(() => {
    const s = sessaoAtual.current
    if (MARCA.id !== 'globalfly' || !live?.liberadoEm || !s) return
    let vivo = true
    void meuPlano(s).then((p) => { if (vivo && p) setPlano(p) })
    return () => { vivo = false }
  }, [live?.liberadoEm]) // eslint-disable-line react-hooks/exhaustive-deps
  /*
    A tranca só abre para administrador confirmado (09/11/2026): enquanto a conferência de admin não
    responde (ou falha), o cliente que já era ativo fica trancado. Para o administrador não ver a tranca
    piscar a cada abertura, vale o que este aparelho já sabe dele (só para a tela; o banco confere tudo).
  */
  const chaveEraAdmin = usuarioTeedsId && FAMILIA_GF ? `${MARCA.id}.era-admin.${usuarioTeedsId}` : ''
  const eraAdminNoAparelho = useMemo(() => { try { return !!chaveEraAdmin && !!localStorage.getItem(chaveEraAdmin) } catch { return false } }, [chaveEraAdmin])
  useEffect(() => {
    if (!chaveEraAdmin || admin === null) return
    try { if (admin) localStorage.setItem(chaveEraAdmin, '1'); else localStorage.removeItem(chaveEraAdmin) } catch { /* só nesta visita */ }
  }, [admin, chaveEraAdmin])
  const adminParaTranca = admin ?? (eraAdminNoAparelho ? true : null)
  const trancado = previaInscrito || (!liberadoAntes && trancadoAteALive(situacao, plano, adminParaTranca, liberadoGeral))
  // o aviso da live por fora (AvisoDaLive, 09/11/2026): quem está na tela; administrador não vê
  useEffect(() => {
    if (MARCA.id !== 'globalfly') return
    informarQuemVeAvisoDaLive(teeds.status === 'deslogado' ? 'visitante'
      : teeds.status !== 'logado' ? 'carregando'
      : previaInscrito ? 'cliente'
      : adminParaTranca === true ? 'admin'
      : admin === false ? 'cliente' : 'carregando')
  }, [teeds.status, adminParaTranca, admin, previaInscrito])
  useEffect(() => { if (MARCA.id === 'globalfly') informarLiveDoApp(live) }, [live?.youtube, live?.terminouEm]) // eslint-disable-line react-hooks/exhaustive-deps
  // trancada até a live, a plataforma de trás também não diz o nome da corretora (03/11/2026)
  useEffect(() => (trancado ? ligarCorretoraDiscreta() : undefined), [trancado])
  const [assistindoLive, setAssistindoLive] = useState(false)
  useEffect(() => {
    const sessao = teeds.sessao
    if (MARCA.id !== 'globalfly' || !sessao || situacao === null) { setLive(null); return }
    let vivo = true
    let t = 0
    const ler = () => {
      window.clearTimeout(t)
      void estadoDaLive(sessaoAtual.current ?? sessao).then((e) => { if (vivo) setLive(e) }).catch(() => undefined).finally(() => {
        if (!vivo) return
        // perto e durante a live, de 20 em 20 s; no resto, de 2 em 2 min.
        // Aba escondida (09/11/2026): de 1 em 1 min — ninguém está olhando, e
        // ao voltar para a aba a leitura é na hora (abaixo).
        const perto = Math.abs(Date.now() - INICIO_DA_LIVE) < 5 * 36e5
        const escondida = document.visibilityState === 'hidden'
        t = window.setTimeout(ler, perto ? (escondida ? 60_000 : 20_000) : 120_000)
      })
    }
    const aoVoltar = () => { if (vivo && document.visibilityState === 'visible') ler() }
    ler()
    document.addEventListener('visibilitychange', aoVoltar)
    return () => { vivo = false; window.clearTimeout(t); document.removeEventListener('visibilitychange', aoVoltar) }
  }, [teeds.sessao?.usuario.id, situacao]) // eslint-disable-line react-hooks/exhaustive-deps
  // Pixel do parceiro (02/11/2026): abriu a plataforma, cada tela, entrou na conta
  // o pixel abre quando já se sabe quem está usando (correspondência avançada, 02/11/2026)
  useEffect(() => { if (teeds.status !== 'carregando') iniciarPixelDoParceiro(teeds.sessao?.usuario) }, [teeds.status]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (teeds.status === 'logado') eventoDoPixel('ViewContent', { content_name: tela }, true) }, [tela, teeds.status])
  useEffect(() => { if (teeds.status === 'logado') eventoDoPixel('Entrou', undefined, true) }, [teeds.status])
  // trancado, só o Início
  useEffect(() => { if (trancado && tela !== 'inicio' && MARCA.inicio) setTela('inicio') }, [trancado, tela]) // eslint-disable-line react-hooks/exhaustive-deps
  // abriu a tela das I.A.: confere na hora o que está no ar (sem robô, a consulta é espaçada)
  useEffect(() => { if (tela === 'robos' && !trancado) conferirVivasAgora() }, [tela, trancado])
  // conta travada (Gold sem saldo): qualquer tela fora das livres volta para o Início com o aviso
  useEffect(() => {
    if (contaTravada && !JANELA && !telaLivre(tela)) { setTela('inicio'); abrirLiberarConta() }
  }, [contaTravada, ativacaoPendente, tela]) // eslint-disable-line react-hooks/exhaustive-deps
  // liberado na live: a plataforma abre com um recado
  const estavaTrancado = useRef(false)
  useEffect(() => {
    if (estavaTrancado.current && !trancado && situacao === 'ativo') {
      setAviso({ tipo: 'ok', texto: `Acesso liberado. Bem-vindo à ${MARCA.prosa}, ${GF_MEMBRO}.` })
      eventoDoPixel('AcessoLiberado', undefined, true)
      // liberado com a live ainda no ar: a live continua aberta, agora por cima da plataforma
      if (live?.noAr && !LIVE_POR_FORA) setAssistindoLive(true)
    }
    // trancado só "na dúvida" (o banco ainda não respondeu) não conta: senão o recado sairia a cada abertura
    estavaTrancado.current = trancado && (situacao !== 'ativo' || live !== null || previaInscrito)
  }, [trancado, situacao, live === null]) // eslint-disable-line react-hooks/exhaustive-deps

  // "Meu perfil" e tour guiado (GlobalFly, 20/10/2026): a foto vai para o menu
  // do usuário, e quem nunca fez o tour faz agora (obrigatório na 1ª vez).
  // O "visto" fica na ficha (vale em qualquer aparelho) e neste aparelho.
  const [tour, setTour] = useState<null | 'obrigatorio' | 'rever'>(null)
  // 08/11/2026 (GlobalFly): no primeiro acesso abre sozinha a aula de introdução, antes do tour
  const chaveVideoInicio = teeds.sessao && FAMILIA_GF ? `globalfly.boasvindas.video.${teeds.sessao.usuario.id}` : ''
  const [videoInicioVisto, setVideoInicioVisto] = useState(true)
  // sem vídeo publicado (ou o banco não respondeu): some só nesta visita, sem marcar como visto
  const [videoInicioDispensado, setVideoInicioDispensado] = useState(false)
  // 26/11/2026 (Tiago: "somente no primeiro acesso, depois nunca mais; cuidado pra não mostrar pra
  // quem já viu"): além deste aparelho, vale o que o banco sabe (boasVindasNoBanco), em qualquer
  // aparelho. Viu até o fim: nunca mais. Abriu e não terminou: só volta num recarregar desta
  // mesma aba (o vídeo é obrigatório no primeiro acesso); outro dia ou outro aparelho, não.
  // Banco sem resposta: na dúvida, não abre nesta visita (e não marca, tenta de novo na próxima).
  const [videoInicioConferido, setVideoInicioConferido] = useState(false)
  const chaveAbaVideoInicio = chaveVideoInicio ? `${chaveVideoInicio}.nesta-aba` : ''
  useEffect(() => {
    setVideoInicioConferido(false)
    const sessao = teeds.sessao
    if (!chaveVideoInicio || !sessao) { setVideoInicioVisto(true); setVideoInicioConferido(true); return }
    let visto = false
    try { visto = !!localStorage.getItem(chaveVideoInicio) || aulasVistas().has('introducao') } catch { visto = false }
    if (visto) { setVideoInicioVisto(true); setVideoInicioConferido(true); return }
    let vivo = true
    boasVindasNoBanco(sessao).then(({ aberto, concluido }) => {
      if (!vivo) return
      let nestaAba = false
      try { nestaAba = !!sessionStorage.getItem(chaveAbaVideoInicio) } catch { /* sem armazenamento */ }
      const jaViu = concluido || (aberto && !nestaAba)
      if (jaViu) { try { localStorage.setItem(chaveVideoInicio, new Date().toISOString()) } catch { /* vale o banco */ } }
      setVideoInicioVisto(jaViu)
      setVideoInicioConferido(true)
    }).catch(() => { if (vivo) { setVideoInicioVisto(true); setVideoInicioConferido(true) } })
    return () => { vivo = false }
  }, [chaveVideoInicio]) // eslint-disable-line react-hooks/exhaustive-deps
  const fecharVideoInicio = useCallback((irParaAulas: boolean) => {
    try { if (chaveVideoInicio) localStorage.setItem(chaveVideoInicio, new Date().toISOString()) } catch { /* só nesta sessão */ }
    setVideoInicioVisto(true)
    if (irParaAulas) { setTour((t) => (t === 'obrigatorio' ? null : t)); setTela('aulas') }
  }, [chaveVideoInicio]) // eslint-disable-line react-hooks/exhaustive-deps
  const chaveTour = teeds.sessao ? `${MARCA.id}.tour.visto.${teeds.sessao.usuario.id}` : ''
  useEffect(() => {
    const sessao = teeds.sessao
    if (!MARCA.inicio || !sessao) { setFotoPerfil(null); setCategoria(null); return }
    let vivo = true
    lerPerfil(sessao).then((p) => {
      if (!vivo) return
      setFotoPerfil(p.fotoUrl)
      setCategoria(MARCA.seloCategoria ? p.categoria : null)
      let visto = !!p.tourVistoEm
      try { visto = visto || !!localStorage.getItem(chaveTour) } catch { /* só a ficha */ }
      if (!visto) setTour((t) => t ?? 'obrigatorio')
    }).catch(() => undefined)
    return () => { vivo = false }
  }, [teeds.sessao?.usuario.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const abrirCaixaDoSuporte = useCallback(() => { setTela('gestao'); setPedidoCaixa((n) => n + 1) }, [])
  const fimDoTour = (destino?: WorkspacePage) => {
    if (teeds.sessao) void marcarTourVisto(teeds.sessao).catch(() => undefined)
    try { localStorage.setItem(chaveTour, new Date().toISOString()) } catch { /* só a ficha */ }
    setTour(null)
    if (destino) setTela(destino)
  }
  useEffect(() => {
    if (!MARCA.aoVivo || LIVES_AO_VIVO || !teeds.sessao) { setMembroTreino(null); return }
    let vivo = true
    void podeTreinar(teeds.sessao).then((m) => { if (vivo) setMembroTreino(m) })
    return () => { vivo = false }
    // o plano muda na liberação da live: quem virou GF Member passa a ver a sala de treino sem recarregar
  }, [teeds.sessao?.usuario.id, plano]) // eslint-disable-line react-hooks/exhaustive-deps
  // com a transmissão no ar, o Ao vivo aparece no menu de todos (o clique abre o popup com o link)
  const mostrarAoVivo = LIVES_AO_VIVO || admin === true || membroTreino === true || transmissaoAgora
  // nunca por cima da live (na liberação de 09/11 a live abre sozinha para quem acabou de ser liberado)
  const mostrarVideoInicio = videoInicioConferido && !videoInicioVisto && !videoInicioDispensado && !JANELA && !!teeds.sessao && !trancado && planoLido && admin !== null
    && (liberadoAntes || !aulasTravadasParaGfMember(plano, admin, liberadoGeral)) && !assistindoLive && !live?.noAr
  // enquanto não se sabe se o vídeo vai abrir, o tour espera (senão ele abre e some no meio)
  const decidindoVideoInicio = (!!chaveVideoInicio && !videoInicioConferido) || (!videoInicioVisto && !videoInicioDispensado && (!planoLido || admin === null))
  // o pop-up abriu nesta aba: um recarregar no meio do primeiro acesso traz o vídeo de novo (ver acima)
  useEffect(() => {
    if (mostrarVideoInicio && chaveAbaVideoInicio) try { sessionStorage.setItem(chaveAbaVideoInicio, '1') } catch { /* sem armazenamento */ }
  }, [mostrarVideoInicio, chaveAbaVideoInicio])
  useEffect(() => {
    // quem abriu um link de transmissão de teste (31/10/2026) vê a sala mesmo sem ser GF Member
    let comTeste = false
    try { comTeste = !!sessionStorage.getItem(`${MARCA.id}.aovivo.teste`) } catch { /* sem armazenamento */ }
    if (!LIVES_AO_VIVO && tela === 'aovivo' && admin === false && membroTreino === false && !comTeste) setTela('operar')
  }, [tela, admin, membroTreino])

  const telaVeioDoVoltar = useRef(false)
  // voltar, F5 e link direto (?tela=) valem nas três marcas, no navegador e no app instalado
  useEffect(() => {
    const u = new URL(location.href)
    // Link de convite da live (?aovivo=<código>): abre o "Ao vivo", mesmo depois do login.
    const convite = LIVES_AO_VIVO ? u.searchParams.get('aovivo') : null
    if (convite) { try { sessionStorage.setItem(`${MARCA.id}.aovivo.convite`, convite.slice(0, 12)) } catch { /* sem armazenamento */ } }
    // Link da sala de treino (?treino=1): abre o "Ao vivo" já dentro da sala de treino.
    const treino = MARCA.aoVivo && u.searchParams.has('treino')
    if (treino) { try { sessionStorage.setItem(`${MARCA.id}.aovivo.treino`, '1') } catch { /* sem armazenamento */ } }
    // Link da transmissão de teste (?teste=<código>, 31/10/2026): só quem tem o link vê.
    const teste = MARCA.aoVivo ? u.searchParams.get('teste') : null
    if (teste && /^[0-9a-f]{12}$/.test(teste)) { try { sessionStorage.setItem(`${MARCA.id}.aovivo.teste`, teste) } catch { /* sem armazenamento */ } }
    const pedida = convite || treino ? 'aovivo' : telaDoNome(u.searchParams.get('tela'))
    // as do admin também abrem por link: a trava de admin (logo acima) tira quem não for
    const PUBLICAS: WorkspacePage[] = [...(MARCA.inicio ? ['inicio' as const] : []), 'operar', 'robos', 'aulas', 'gerenciamento', ...(MARCA.relatorios ? ['relatorios' as const] : []), 'marketplace', 'perfil', 'ajuda', 'assistente', 'gestao', 'insights', 'monitoramento', 'multiplicadores', ...(MARCA.aoVivo ? ['aovivo' as const] : []), ...(MARCA.noticias ? ['noticias' as const] : [])]
    if (pedida && (PUBLICAS as string[]).includes(pedida)) setTela(pedida as WorkspacePage)
    if (u.searchParams.has('tela') || u.searchParams.has('aovivo') || u.searchParams.has('treino') || u.searchParams.has('teste') || u.searchParams.get('origem') === 'app') {
      u.searchParams.delete('tela'); u.searchParams.delete('origem'); u.searchParams.delete('aovivo'); u.searchParams.delete('treino'); u.searchParams.delete('teste')
      history.replaceState(history.state, '', u.pathname + u.search + u.hash)
    }
    const voltar = (e: PopStateEvent) => {
      const t = (e.state as { tela?: WorkspacePage } | null)?.tela ?? telaDoCaminho(location.pathname) ?? (MARCA.inicio ? 'inicio' : 'operar')
      // a marca só fica se a tela muda de fato; senão travaria e o próximo passo não entraria no histórico
      if (t === telaAgora.current) return
      telaVeioDoVoltar.current = true
      setTela(t)
    }
    window.addEventListener('popstate', voltar)
    return () => window.removeEventListener('popstate', voltar)
  }, [])
  useEffect(() => {
    // o endereço acompanha a tela (rotas.ts); o que vem depois do caminho (?…, #…) fica
    const url = caminhoDaTela(tela) + location.search + location.hash
    if (telaVeioDoVoltar.current) { telaVeioDoVoltar.current = false; if (location.pathname !== caminhoDaTela(tela)) history.replaceState(history.state, '', url); return }
    const atual = (history.state as { tela?: WorkspacePage } | null)?.tela
    if (atual === tela) { if (location.pathname !== caminhoDaTela(tela)) history.replaceState(history.state, '', url); return }
    if (atual === undefined) history.replaceState({ ...(history.state ?? {}), tela }, '', url)
    // a entrada do chat da equipe (eq) não passa para a tela nova (18/11/2026); nem a marca de tela cheia
    // (telaDeApp.ts, 09/12/2026): copiada, quem a empilhou (o "Mais", um story) via a marca ainda no topo ao
    // fechar e dava um Voltar, e o Android caía de novo na tela de antes
    else { const { eq: _eq, telaCheia: _tc, ...resto } = (history.state ?? {}) as { eq?: number; telaCheia?: string }; history.pushState({ ...resto, tela }, '', url) }
  }, [tela])

  useEffect(() => {
    if (!teeds.sessao) return
    const inicio = Date.now()
    const marcar = () => { const s = sessaoAtual.current; if (s) void registrarPresenca(s, (Date.now() - inicio) / 1000) }
    marcar()
    // aba escondida não grava a cada minuto (04/11/2026); o tempo conta do início, e a saída grava
    const relogio = window.setInterval(() => { if (!document.hidden) marcar() }, 60_000)
    return () => { window.clearInterval(relogio); marcar() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usuarioTeedsId])

  /*
    O rastro de navegação: em que tela a pessoa ficou, por quanto tempo, e em
    que botões clicou. Dois efeitos separados de propósito — a escuta de
    cliques vive enquanto durar a sessão, e a marcação de página reage à troca
    de tela. Juntos num só, trocar de aba religaria o ouvinte a cada clique.
  */
  useEffect(() => ouvirCliques(teeds.sessao), [usuarioTeedsId]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => marcarRegiao(teeds.sessao), [usuarioTeedsId]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!teeds.sessao) return
    marcarPagina(teeds.sessao, tela)
    // Ao desmontar (logout ou troca de conta) fecha o tempo da última tela.
    return () => marcarPagina(teeds.sessao, null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usuarioTeedsId, tela])

  // Conta nova que veio por link de parceiro (/n, /v) e entrou por outro caminho: o banco liga a conta a
  // quem a trouxe. Para parceiro e admin geral, a página Divulgação com os links. O app da Deriv e o
  // endereço seguem a VITRINE (o /n ou /v em que a pessoa está), definida em main.tsx (27/10/2026).
  const [linksDeParceiro, setLinksDeParceiro] = useState<MeusLinks | null>(null)
  // admin geral x admin do parceiro (27/10/2026); o parceiro em foco refaz as telas do admin (o filtro vale no banco)
  const papelAdmin = useMeuPapel(teeds.sessao, MARCA.id)
  // as leituras das telas do admin vão marcadas: no painel, só o escopo (nunca as linhas próprias de quem também opera)
  marcarPainel(admin === true && (tela === 'gestao' || tela === 'monitoramento' || tela === 'insights'))
  // o olhinho do menu do avatar: ao ocultar os itens de admin, quem está numa tela de admin vai para a de cliente
  const menuAdminOculto = useMenuAdminOculto()
  /*
    O roteiro da manual no modo simulado (16/11/2026): com ele, o resultado de cada operação manual segue o
    roteiro e o preço da tela se ajusta para isso. O gráfico do TradingView mostra só o preço real da Deriv,
    então, com roteiro, a tela usa o gráfico GlobalFly (o mesmo preço da operação).
  */
  // por enquanto só no usuário do Tiago (16/11/2026); os outros admins seguem com o modo simulado de antes
  // todos os administradores no modo simulado (16/11/2026; antes só o Tiago)
  const podeRoteiro = !!sim
  // sem o roteiro (saiu do modo), as operações que ainda estão abertas seguem pelo mercado
  useEffect(() => { permitirRoteiroManual(podeRoteiro); if (!podeRoteiro) abandonarPlanos() }, [podeRoteiro])
  // no modo simulado, o gráfico é sempre o GlobalFly: o do TradingView mostra só o preço real e, com o roteiro ou
  // com o preço ainda voltando ao real depois de uma operação, não bateria com a operação (revisão 16/11/2026)
  const roteiroNaTela = podeRoteiro
  useEffect(() => {
    if (admin === true && menuAdminOculto && (TELAS_DE_ADMIN as readonly string[]).includes(tela)) setTela(MARCA.inicio ? 'inicio' : 'operar')
  }, [menuAdminOculto]) // eslint-disable-line react-hooks/exhaustive-deps
  const [parceiroEmFocoAdmin] = useParceiroEmFoco()
  useEffect(() => {
    setLinksDeParceiro(null)
    if (!teeds.sessao || !MARCA.parceiros?.length) return
    const sessao = teeds.sessao
    void meusLinks(sessao).then(setLinksDeParceiro).catch(() => setLinksDeParceiro(null))
    void vincularParceiro(sessao).catch(() => undefined).then(async () => {
      // Aparelho que nunca abriu um endereço de parceiro (o app recém-instalado no iPhone não vê o
      // que o Safari guardou): vale o parceiro que trouxe a conta, uma vez, e o endereço passa a
      // levar o código dele. Daí em diante, vale de novo o endereço.
      if (temVitrine()) return
      // no meio da volta da Deriv ou de um link de e-mail, não recarrega (o código se perderia)
      if (/[?&](code|state|confirmar|token_hash)=/.test(location.search)) return
      const daConta = await meuParceiro(sessao)
      if (daConta && MARCA.parceiros?.includes(daConta)) location.replace(`/?parceiro_rota=${encodeURIComponent(daConta)}`)
    })
  }, [usuarioTeedsId]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!teeds.sessao || !conta.account) return
    /*
      Se a conta da corretora já pertence a outro login, o cliente precisa
      saber AGORA — e não quando tentar ligar um robô e levar um "esta conta
      não é sua" sem explicação. Era assim até hoje: a recusa do banco caía
      num aviso de console que ninguém lê.
    */
    void registrarContaDeriv(teeds.sessao, conta.account).then((recado) => {
      if (recado) conta.setAviso(recado, 'erro')
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usuarioTeedsId, conta.account?.accountId])

  /*
    O saldo da ficha acompanha a conta (10/11/2026, Tiago: "por que mostra US$ 0,00 na conta real
    se ele está operando agora?"). Antes o saldo só era gravado ao entrar na conta e na leitura do
    servidor a cada 30 min: quem depositava e ligava a I.A. logo depois aparecia zerado no Admin.
    Agora toda mudança do saldo que a Deriv empurra vai para o banco, no máximo uma vez por minuto
    (a última mudança sempre chega, um minuto depois). Só o saldo da conta que está aberta.
  */
  const saldoGravado = useRef<{ conta: string; valor: number; em: number } | null>(null)
  useEffect(() => {
    const s = teeds.sessao, a = conta.account, b = conta.balance
    // o saldo volta a null quando a conta troca; o loginid, quando vem, tem de ser o da conta aberta
    if (!s || !a || !b || (b.loginId && b.loginId !== a.accountId) || !Number.isFinite(b.amount)) return
    const ultimo = saldoGravado.current
    if (ultimo && ultimo.conta === a.accountId && Math.abs(ultimo.valor - b.amount) < 0.005) return
    const gravar = () => {
      saldoGravado.current = { conta: a.accountId, valor: b.amount, em: Date.now() }
      void registrarContaDeriv(s, { ...a, balance: b.amount })
    }
    const espera = ultimo && ultimo.conta === a.accountId ? Math.max(0, 60_000 - (Date.now() - ultimo.em)) : 0
    if (!espera) { gravar(); return }
    const t = window.setTimeout(gravar, espera)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usuarioTeedsId, conta.account?.accountId, conta.balance?.amount, conta.balance?.loginId])

  /*
    A autorização da Deriv sobe para o servidor.

    Acontece quando os dois logins existem ao mesmo tempo — o da Teeds e o da
    Deriv — e de novo sempre que a autorização mudar, que é o caso de quem
    acabou de conectar e o de quem teve a antiga renovada. É uma entrega
    silenciosa: o cliente já autorizou na tela da Deriv, e não há nada de
    novo para ele decidir aqui.
  */
  useEffect(() => {
    if (!teeds.sessao || !conta.session?.accessToken) return
    // a autorização guardada neste aparelho tem dono: se quem entrou agora é
    // outra pessoa, ela é descartada e nunca sobe para o cofre de quem entrou
    const chaveDono = `${MARCA.id}.deriv.dono`
    let dono: string | null = null
    try { dono = localStorage.getItem(chaveDono) } catch { /* sem armazenamento */ }
    if (dono && dono !== teeds.sessao.usuario.id) { conta.logout(); try { localStorage.removeItem(chaveDono) } catch { /* idem */ } return }
    try { localStorage.setItem(chaveDono, teeds.sessao.usuario.id) } catch { /* idem */ }
    void entregarAutorizacao(teeds.sessao, {
      accessToken: conta.session.accessToken,
      refreshToken: conta.session.refreshToken,
      expiresAt: conta.session.expiresAt,
      // o app que emitiu (o do Naor no /n): o servidor guarda uma autorização por app
      appId: conta.session.appId,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usuarioTeedsId, conta.session?.accessToken])

  const groups = useMemo(() => {
    const term = search.trim().toLowerCase()
    const filtered = term
      ? symbols.filter((s) => s.name.toLowerCase().includes(term) || s.symbol.toLowerCase().includes(term))
      : symbols
    const map = new Map<string, typeof filtered>()
    for (const s of filtered) {
      const key = s.market || 'outros'
      if (!map.has(key)) map.set(key, [])
      map.get(key)!.push(s)
    }
    return [...map.entries()]
  }, [symbols, search])

  const pipSize = activeSymbol?.pipSize ?? tick?.pipSize ?? 2
  const price = tick?.quote ?? (candles.length ? candles[candles.length - 1].close : null)

  /*
    A lista de posicoes e das entradas feitas AQUI.

    A conta da Deriv e uma so, e os robos operam nela — o fluxo de contratos
    trazia as entradas deles (uma por segundo, de 0,35) para o painel manual:
    "posicao que eu nem abri", contagem pulando, cartoes piscando. Agora a
    tela guarda os ids do que ela mesma comprou (por conta, na sessao do
    navegador) e so lista esses. O resto NAO aparece aqui: a tela Operar e
    so da operacao manual; os robos vivem na aba Robos.
  */
  // as I.A. que aparecem aqui são só as das contas deste login da Deriv (ver informarContasDaDeriv)
  const contasDoLogin = conta.status === 'logado' ? conta.todasAsContas.map((a) => a.accountId).join(',') : ''
  useEffect(() => { informarContasDaDeriv(contasDoLogin ? contasDoLogin.split(',') : []); conferirVivasAgora() }, [contasDoLogin])
  const [manuais, setManuais] = useState<number[]>(() => lerManuais(conta.accountId))
  useEffect(() => { setManuais(lerManuais(conta.accountId)) }, [conta.accountId])
  const marcarManual = (id: number) => { contratoManual(id); marcarNaLista(id) }
  const marcarNaLista = (id: number) => setManuais((lista) => {
    const next = [...lista.filter((x) => x !== id), id].slice(-60)
    try { if (conta.accountId) sessionStorage.setItem(chaveManuais(conta.accountId), JSON.stringify(next)) } catch { /* sem armazenamento: vale ate recarregar */ }
    return next
  })
  /*
    Compra enviada cuja resposta se perdeu (tempo esgotado, linha caiu logo
    depois do envio): o contrato pode existir mesmo assim. Sem isto ele
    chegava pelo fluxo da conta mas nunca era marcado como seu — sumia da
    lista, e o aviso mandava "conferir em Posições": o cliente conferia,
    via vazio e comprava de novo, em dobro. Agora a tela fica de olho por
    90 s e adota a proxima compra com aquele valor.
  */
  /*
    10/11/2026 (Multitela): uma LISTA de compras pendentes, cada uma com o ativo. Com vários
    quadros comprando ao mesmo tempo, guardar só a última perdia a do outro quadro, e
    comparar só o valor podia adotar a compra de um quadro como a de outro. Agora a tela só
    adota quando o contrato já é conhecido e é do mesmo ativo (o fluxo da conta traz o ativo).
  */
  const [comprasPendentes, setComprasPendentes] = useState<Array<{ valor: number; desde: number; simbolo: string }>>([])
  const setCompraPendente = (p: { valor: number; desde: number; simbolo: string }) => setComprasPendentes((l) => [...l, p])
  useEffect(() => {
    if (!comprasPendentes.length) return
    const agora = Date.now()
    const vivas = comprasPendentes.filter((p) => agora - p.desde <= 90_000)
    const usados = new Set<number>()
    const restantes = vivas.filter((p) => {
      const achada = conta.comprasRecentes.find((c) => {
        if (usados.has(c.contractId) || manuais.includes(c.contractId)) return false
        if (c.quando < p.desde - 2_000 || Math.abs(c.valor - p.valor) >= 0.005) return false
        const simbolo = conta.contracts.find((x) => x.contractId === c.contractId)?.symbol
        return simbolo === p.simbolo
      })
      if (!achada) return true
      usados.add(achada.contractId)
      marcarManual(achada.contractId)
      setAviso({ tipo: 'ok', texto: `A entrada de ${dinheiro(achada.valor, moeda)} foi confirmada e está na lista de posições.` })
      return false
    })
    if (restantes.length !== comprasPendentes.length) setComprasPendentes(restantes)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conta.comprasRecentes, conta.contracts, comprasPendentes, manuais])
  const idsManuais = useMemo(() => new Set(manuais), [manuais])
  // no modo simulado as posições são só as simuladas (as de verdade seguem na Deriv e voltam quando o modo desliga)
  const minhasTodas = useMemo(
    () => (sim ? contratosSimulados : conta.contracts.filter((c) => idsManuais.has(c.contractId))),
    [sim, contratosSimulados, conta.contracts, idsManuais],
  )
  // Multiplicadores (30/10/2026): cada tela com as suas posições (o multiplicador não tem prazo nem relógio)
  const naTelaMult = tela === 'multiplicadores'
  const minhas = useMemo(() => minhasTodas.filter((c) => ehMultiplicador(c) === naTelaMult), [minhasTodas, naTelaMult])

  /*
    Atualização segura (23/11/2026): enquanto houver contrato aberto na conta da Deriv (manual, multitela,
    multiplicador ou de I.A.), compra esperando confirmação, posição manual na tela ou I.A. ligada, a
    versão nova só aparece como aviso; a tela nunca recarrega sozinha (ver core/atualizacaoSegura.ts).
  */
  const contratosAbertos = conta.contracts.some((c) => !['won', 'lost', 'sold', 'cancelled'].includes(c.status))
  const iaLigada = vivasRobos.some((v) => v.estado?.rodando || v.estado?.emOperacao)
  useEffect(() => { marcarEmUso('contratos', contratosAbertos) }, [contratosAbertos])
  useEffect(() => { marcarEmUso('compras', comprasPendentes.length > 0) }, [comprasPendentes.length])
  useEffect(() => { marcarEmUso('manuais', minhasTodas.length > 0) }, [minhasTodas.length])
  useEffect(() => { marcarEmUso('ia', iaLigada) }, [iaLigada])

  /*
    Operação manual encerrada fica no gráfico por 2 minutos, com o preço de
    saída e o último dígito (22/10/2026, Tiago: "ajuda o cliente ver qual foi
    o preço pra saber certinho qual foi o último dígito"). A lista de
    posições a tira em 7 s; aqui guardamos uma cópia.
  */
  const [encerradas, setEncerradas] = useState<Array<{ c: (typeof minhas)[number]; ate: number }>>([])
  const [ultimasManuais, setUltimasManuais] = useState<Array<(typeof minhas)[number]>>([])
  // o placar é da conta em uso: trocar de conta (demo ↔ real) começa outro, sem misturar resultados
  // trocar o modo simulado também começa outro placar (as simuladas não se misturam com as de verdade)
  useEffect(() => { setUltimasManuais([]); setEncerradas([]) }, [conta.accountId, !!sim]) // eslint-disable-line react-hooks/exhaustive-deps
  /*
    16/11/2026 (Victor Cordeiro: "sai da tela, quando voltei sumiu todo histórico. Precisa
    permanecer o dia"; Tiago: "só vai zerar quando virar meia-noite"): "Suas últimas entradas"
    mostra as manuais encerradas de HOJE (dia de Brasília) desta conta. Ao abrir a página ou
    trocar de conta, as do dia voltam do banco (operacoes_manuais); as novas entram como antes.
    À meia-noite a lista zera sozinha. O modo simulado não lê nada (as simuladas não vão ao banco).
  */
  const [inicioDoDia, setInicioDoDia] = useState(() => inicioDoDiaBrasilia().getTime())
  useEffect(() => {
    const t = window.setInterval(() => {
      const agora = inicioDoDiaBrasilia().getTime()
      setInicioDoDia((antes) => (antes === agora ? antes : agora))
    }, 30_000)
    return () => window.clearInterval(t)
  }, [])
  const temAtivos = symbols.length > 0
  const usuarioId = teeds.sessao?.usuario.id ?? null
  // nas telas do painel o banco esconde as linhas próprias do admin (x-teeds-painel): lê fora delas
  const telaDoPainel = admin === true && (tela === 'gestao' || tela === 'monitoramento' || tela === 'insights')
  useEffect(() => {
    if (sim || !teeds.sessao || !conta.accountId || !temAtivos || telaDoPainel) return
    let valendo = true
    const contaId = conta.accountId
    void manuaisEncerradasDoDia(teeds.sessao, contaId).then((linhas) => {
      if (!valendo || !linhas.length) return
      const casasDe = (simbolo: string, preco: number | null) => {
        const doAtivo = symbols.find((s) => s.symbol === simbolo)?.pipSize
        if (doAtivo != null) return doAtivo
        const txt = preco != null ? String(preco) : ''
        return Math.max(2, txt.includes('.') ? txt.split('.')[1].length : 2)
      }
      const situacao: Record<string, string> = { ganhou: 'won', perdeu: 'lost', vendida: 'sold', encerrada: 'sold' }
      const segundos = (iso: string | null) => (iso ? Math.floor(new Date(iso).getTime() / 1000) : 0)
      const doBanco = linhas.map((m) => {
        if (m.markup != null && Number.isFinite(m.markup)) markupGravado.current.set(m.contractId, m.markup)
        const inicio = segundos(m.compradaEm)
        return {
          contractId: m.contractId, symbol: m.ativo, contractType: m.tipoContrato,
          buyPrice: m.entrada, bidPrice: 0, payout: m.pagamento, profit: m.resultado,
          profitPercentage: m.entrada > 0 ? (m.resultado / m.entrada) * 100 : 0,
          status: situacao[m.situacao] ?? 'sold', isValidToSell: false, motivoSemVenda: null, isExpired: true,
          entrySpot: m.precoEntrada, currentSpot: null, exitSpot: m.precoSaida, barrier: m.barreira,
          longcode: '', shortcode: '', currency: m.moeda,
          purchaseTime: inicio, startTime: inicio, expiryTime: segundos(m.expiraEm ?? m.encerradaEm) || inicio,
          pipSize: casasDe(m.ativo, m.precoSaida), appMarkup: null,
        } as (typeof minhas)[number]
      })
      // as que já estão na tela (vivas desta página) valem mais do que a cópia do banco
      setUltimasManuais((antes) => {
        const ja = new Set(antes.map((u) => u.contractId))
        return [...antes, ...doBanco.filter((d) => !ja.has(d.contractId))].sort((a, b) => b.startTime - a.startTime).slice(0, 5000)
      })
    })
    return () => { valendo = false }
  }, [conta.accountId, !!sim, usuarioId, temAtivos, inicioDoDia, telaDoPainel]) // eslint-disable-line react-hooks/exhaustive-deps
  // só as de hoje: virou meia-noite, a lista zera
  const ultimasDeHoje = useMemo(() => ultimasManuais.filter((u) => u.startTime * 1000 >= inicioDoDia), [ultimasManuais, inicioDoDia])
  /*
    No modo simulado (só admin) as entradas nunca vão ao banco: o dia fica guardado neste
    aparelho, uma lista para a conta real simulada e outra para a demo (16/11/2026, a mesma
    regra: volta ao recarregar e zera à meia-noite de Brasília).
  */
  const contaSimulada = sim ? sim.conta : null
  const chaveSimulada = contaSimulada ? `${MARCA.id}.simulacao.ultimas.${contaSimulada}` : null
  // de qual lista guardada veio o que está na tela: só regrava a mesma (trocar real ↔ demo nunca copia uma na outra)
  const [listaSimuladaDe, setListaSimuladaDe] = useState<string | null>(null)
  useEffect(() => {
    if (!chaveSimulada) return
    let guardadas: Array<(typeof minhas)[number]> = []
    try {
      const v = JSON.parse(localStorage.getItem(chaveSimulada) ?? 'null')
      if (v && v.dia === inicioDoDia && Array.isArray(v.itens)) guardadas = v.itens.filter((c: any) => c && typeof c.contractId === 'number' && typeof c.startTime === 'number')
    } catch { /* sem armazenamento: a lista segue só com o que acontecer agora */ }
    setUltimasManuais(guardadas.sort((a, b) => b.startTime - a.startTime))
    setListaSimuladaDe(chaveSimulada)
    // conta.accountId: a troca de conta zera a lista (efeito acima); aqui ela volta logo em seguida
  }, [chaveSimulada, inicioDoDia, conta.accountId])
  useEffect(() => {
    if (!chaveSimulada || listaSimuladaDe !== chaveSimulada || !ultimasDeHoje.length) return
    try { localStorage.setItem(chaveSimulada, JSON.stringify({ dia: inicioDoDia, itens: ultimasDeHoje.slice(0, 300) })) } catch { /* cheio ou bloqueado */ }
  }, [chaveSimulada, listaSimuladaDe, ultimasDeHoje, inicioDoDia])
  /*
    O markup das operações manuais (23/10/2026, modo CEO): o oficial da Deriv
    quando a proposta informa; senão, 3% do pagamento potencial (a regra da
    Deriv para opções, conferida contra o total oficial do dia). Cada operação
    manual encerrada vai para operacoes_manuais, uma vez só.
  */
  const markupOficial = useRef(new Map<number, number>())
  const manuaisRegistradas = useRef(new Set<number>())
  // o markup que o banco guardou das entradas que voltaram ao abrir a página (16/11/2026)
  const markupGravado = useRef(new Map<number, number>())
  // (no modo simulado a cotação vem pela conta e traz o markup oficial no próprio contrato: appMarkup)
  const markupDaManual = (c: { contractId: number; payout: number; appMarkup?: number | null }) => markupOficial.current.get(c.contractId) ?? markupGravado.current.get(c.contractId) ?? (sim ? c.appMarkup : null) ?? Number((c.payout * 0.03).toFixed(4))
  /*
    Os preços de cada manual para a cabine ao vivo do Monitoramento (10/11/2026): a entrada e a
    barreira uma vez, assim que a Deriv informa; a saída uma vez, no fim. Dois envios por operação.
  */
  const precosEnviados = useRef(new Map<number, 'entrada' | 'fim'>())
  useEffect(() => {
    if (!teeds.sessao || sim) return
    for (const c of minhasTodas) {
      const fim = /^(won|lost|sold|cancelled)$/.test(c.status)
      const ja = precosEnviados.current.get(c.contractId)
      if (fim && ja !== 'fim' && c.exitSpot != null) {
        precosEnviados.current.set(c.contractId, 'fim')
        void registrarPrecosDaManual(teeds.sessao, { contractId: c.contractId, precoEntrada: c.entrySpot, precoSaida: c.exitSpot, barreira: c.barrier })
      } else if (!fim && !ja && c.entrySpot != null) {
        precosEnviados.current.set(c.contractId, 'entrada')
        void registrarPrecosDaManual(teeds.sessao, { contractId: c.contractId, precoEntrada: c.entrySpot, barreira: c.barrier })
      }
    }
  }, [minhasTodas]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // todas as manuais, das duas telas: a que fechou enquanto a pessoa estava na outra também é registrada
    const finais = minhasTodas.filter((c) => /^(won|lost|sold|cancelled)$/.test(c.status))
    if (!finais.length) return
    // simuladas nunca vão ao banco
    if (teeds.sessao && conta.accountId && !sim) {
      for (const c of finais) {
        if (manuaisRegistradas.current.has(c.contractId)) continue
        manuaisRegistradas.current.add(c.contractId)
        void registrarOperacaoManual(teeds.sessao, {
          contractId: c.contractId, contaId: conta.accountId, demo: conta.isDemo, ativo: c.symbol, tipoContrato: c.contractType, moeda: c.currency,
          entrada: c.buyPrice, pagamento: c.payout, resultado: c.profit, markup: markupDaManual(c), markupOficial: markupOficial.current.has(c.contractId),
          compradaEm: new Date((c.purchaseTime || c.startTime) * 1000).toISOString(), encerradaEm: new Date().toISOString(),
          situacao: c.status === 'won' ? 'ganhou' : c.status === 'lost' ? 'perdeu' : c.status === 'sold' ? 'vendida' : 'encerrada',
        })
      }
    }
    setEncerradas((antes) => {
      const outras = antes.filter((e) => !finais.some((f) => f.contractId === e.c.contractId))
      const novas = finais.map((c) => ({ c, ate: antes.find((e) => e.c.contractId === c.contractId)?.ate ?? Date.now() + 120_000 }))
      // 24 (antes 6): com a Multitela, vários ativos encerram ao mesmo tempo e cada marca fica os 2 minutos
      return [...novas, ...outras].slice(0, 24)
    })
    /*
      "Suas últimas entradas" da coluna do Operar: guarda a sessão inteira
      desta conta. 10/11/2026 (Victor Dias: "quando eu encerro antes a
      operação ela não computa"): a lista era cortada em 10 e o placar somava
      só essas — a 11ª entrava e a mais antiga saía, e o contador parecia
      parado. Agora o placar soma tudo e a tabela mostra as 10 mais recentes.
    */
    setUltimasManuais((antes) => {
      const outras = antes.filter((u) => !finais.some((f) => f.contractId === u.contractId))
      return [...finais, ...outras].sort((a, b) => b.startTime - a.startTime).slice(0, 5000)
    })
  }, [minhasTodas])
  // tira do gráfico as que passaram dos 2 minutos
  useEffect(() => {
    if (!encerradas.length) return
    const t = window.setInterval(() => setEncerradas((l) => { const v = l.filter((e) => e.ate > Date.now()); return v.length === l.length ? l : v }), 5_000)
    return () => window.clearInterval(t)
  }, [encerradas.length])

  const doAtivo = useMemo(() => {
    // multiplicador não vai para o gráfico como marca de entrada com vencimento (não tem prazo)
    const vivas = minhas.filter((c) => c.symbol === symbolCode && !ehMultiplicador(c))
    const guardadas = encerradas.map((e) => e.c).filter((c) => c.symbol === symbolCode && !ehMultiplicador(c) && !vivas.some((v) => v.contractId === c.contractId))
    return [...vivas, ...guardadas]
  }, [minhas, encerradas, symbolCode])
  // memorizado por assinatura: o grafico so redesenha quando algo muda de verdade
  const chaveMarcadores = doAtivo
    .map((c) => `${c.contractId}:${c.entrySpot}:${c.exitSpot}:${c.status}:${c.expiryTime}:${c.profit.toFixed(2)}`)
    .join('|')
  const marcadores: ContractMarker[] = useMemo(
    () =>
      doAtivo.map((c) => ({
        id: c.contractId, type: c.contractType, entryEpoch: c.startTime,
        entryPrice: c.entrySpot, expiryEpoch: c.expiryTime, profit: c.profit,
        // só o preço de saída da própria Deriv: o atual poderia mostrar um dígito que não decidiu nada
        status: c.status, exitPrice: c.exitSpot ?? null,
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chaveMarcadores],
  )
  const investido = minhas.reduce((t, c) => t + c.buyPrice, 0)
  const resultadoAberto = minhas.reduce((t, c) => t + c.profit, 0)

  /*
    So opera com a linha da conta ABERTA agora. Com ela reconectando, o botao
    ficava ativo e o pedido entrava numa fila para disparar sozinho depois.
  */
  const linhaAberta = conta.conexao === 'open'
  // liberada para todos da GlobalFly em 10/11/2026 ("revise… e libere!"); antes, só administradores
  const podeMultitela = FAMILIA_GF
  const multitelaAtiva = podeMultitela && tela === 'operar' && multitela.n > 1
  // 29/10/2026: valor acima do saldo também trava a compra (antes o botão seguia ativo e a Deriv recusava)
  const acimaDoSaldo = saldoNaTela !== null && stake > saldoNaTela
  const podeOperar = conta.status === 'logado' && !!conta.socket && !conta.connecting && linhaAberta && !!symbolCode && mercadoAberto && !acimaDoSaldo
  // Por que o botao esta travado — para o cliente nao ficar adivinhando.
  const motivoBloqueio = podeOperar ? null
    : conta.status !== 'logado' ? 'Conecte a Deriv para operar'
    : !symbolCode ? 'Escolha um ativo'
    : !mercadoAberto ? 'Mercado fechado agora'
    : conta.connecting ? 'Conectando à sua conta…'
    : !linhaAberta ? 'Reconectando à Deriv…'
    : acimaDoSaldo ? 'Saldo insuficiente'
    : 'Indisponível agora'

  // 13/11/2026 (pedido do Tiago): compra no 1º clique, também na conta real. O segundo clique fazia perder o tempo da entrada.
  async function comprarDigito(tipo: DigitContract, barreira: string | undefined, ticks: number) {
    setConfirmar(null)
    await executar(tipo, { duration: ticks, durationUnit: 't', barrier: barreira })
  }

  async function comprar(tipo: 'CALL' | 'PUT') {
    // o valor digitado ainda não virou número (ex.: "0," no meio da troca): nunca compra o valor antigo
    if (stakeTexto !== null && lerValor(stakeTexto) !== stake) {
      setAviso({ tipo: 'erro', texto: 'Digite um valor a partir de US$ 0,35.' })
      return
    }
    setConfirmar(null)
    await executar(tipo, { duration, durationUnit: unidade })
  }

  /*
    Atalhos da boleta (computador): Shift+↑ Comprar, Shift+↓ Vender
    (27/10/2026: Subir/Descer viraram Comprar/Vender, pedido do Tiago), + e − mudam o valor. Com Shift de propósito: uma seta solta rola a
    página, e compra por engano não pode acontecer. Compra no primeiro atalho,
    igual ao clique (13/11/2026). Nunca dispara digitando
    num campo nem com uma janela aberta por cima.
  */
  const atalhoRef = useRef<(e: KeyboardEvent) => void>(() => {})
  atalhoRef.current = (e: KeyboardEvent) => {
    // tecla segurada repete o evento: a repetição nunca conta (senão armava e confirmava a conta real num gesto só)
    if (e.repeat || tela !== 'operar' || modo !== 'direcao' || multitelaAtiva || e.ctrlKey || e.metaKey || e.altKey) return
    const alvo = e.target as HTMLElement | null
    if (alvo && (alvo.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName))) return
    if (document.querySelector('dialog[open], [role="dialog"][aria-modal="true"], .ativo-menu')) return
    // foco dentro de qualquer painel (suporte, indicadores, chat da sala): o atalho não é dele
    if (alvo?.closest('dialog, [role="dialog"], .ativo-menu')) return
    if (e.shiftKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault()
      if (!podeOperar || comprando) return
      void comprar(e.key === 'ArrowUp' ? 'CALL' : 'PUT')
    } else if (e.key === '+' || e.key === '=' || e.key === '-') {
      e.preventDefault()
      const sobe = e.key === '+' || e.key === '='
      const degraus = [0.35, 0.5, 1, 2, 3, 5, 10, 15, 20, 25, 50, 75, 100, 150, 200, 250, 500, 750, 1000, 2000, 5000]
      const v = sobe ? degraus.find((d) => d > stake + 1e-9) ?? stake : [...degraus].reverse().find((d) => d < stake - 1e-9) ?? 0.35
      setStake(v); setStakeTexto(null)
    }
  }
  useEffect(() => {
    const ouvir = (e: KeyboardEvent) => atalhoRef.current(e)
    window.addEventListener('keydown', ouvir)
    return () => window.removeEventListener('keydown', ouvir)
  }, [])

  /*
    A compra manual de verdade: cota de novo, compra, marca como manual (lista,
    som da entrada), guarda o markup e registra em operacoes_manuais. O ativo
    e o valor vêm de fora: a boleta de sempre e cada quadro da Multitela
    (10/11/2026) compram pelo mesmo caminho.
  */
  async function comprarNaDeriv(
    simbolo: string, tipo: string, valor: number,
    extra: { duration: number; durationUnit: string; barrier?: string },
  ) {
    // modo simulado: cotação e preço reais, dinheiro simulado; nada é comprado na Deriv nem vai ao banco
    // (cotada pela conexão da conta, como a boleta: com o markup da plataforma, o mesmo pagamento do aluno)
    if (sim) return comprarSimulado({ simbolo, tipo, valor, moeda: conta.socket ? moeda : 'USD', socket: conta.socket, ...extra })
    if (!conta.socket) throw new Error('[LinhaFechada] sem conexão da conta')
    const p = await requestProposal(conta.socket, {
      symbol: simbolo, contractType: tipo, amount: valor, currency: moeda, ...extra,
    })
    const r = await buyFromProposal(conta.socket, p.id, p.askPrice).catch((e: Error) => {
      // "[LinhaFechada]" e a unica recusa em que NADA foi enviado. Qualquer
      // outra falha depois do envio pode ter comprado: fica de olho.
      if (!/LinhaFechada/.test(e.message)) setCompraPendente({ valor, desde: Date.now(), simbolo })
      throw e
    })
    marcarManual(r.contractId)
    entradaManual()
    if (p.appMarkup !== null) markupOficial.current.set(r.contractId, p.appMarkup)
    // a operação aparece no Monitoramento ao vivo desde a compra (e é atualizada quando fecha)
    if (teeds.sessao && conta.accountId) void registrarOperacaoManual(teeds.sessao, {
      contractId: r.contractId, contaId: conta.accountId, demo: conta.isDemo, ativo: simbolo, tipoContrato: tipo, moeda,
      entrada: r.buyPrice, pagamento: r.payout, resultado: 0, markup: p.appMarkup ?? Number((r.payout * 0.03).toFixed(4)), markupOficial: p.appMarkup !== null,
      compradaEm: new Date().toISOString(), encerradaEm: null, situacao: 'aberta',
      expiraEm: new Date(Date.now() + (extra.durationUnit === 't' ? extra.duration * 2 : extra.durationUnit === 's' ? extra.duration : extra.durationUnit === 'm' ? extra.duration * 60 : extra.durationUnit === 'h' ? extra.duration * 3600 : extra.duration * 86400) * 1000).toISOString(),
    })
    return r
  }

  async function executar(
    tipo: string,
    extra: { duration: number; durationUnit: string; barrier?: string },
  ) {
    if (!conta.socket || !symbolCode) return
    // compra no 1º clique: um clique duplo sem querer não pode virar duas entradas
    if (compraEmCurso.current) return
    compraEmCurso.current = true
    setComprando(tipo)
    setAviso(null)
    try {
      const r = await comprarNaDeriv(symbolCode, tipo, stake, extra)
      setAviso({
        tipo: 'ok',
        texto: `Entrada feita: ${dinheiro(r.buyPrice, moeda)} · se ganhar, recebe ${dinheiro(r.payout, moeda)}.`,
      })
    } catch (e) {
      setAviso({ tipo: 'erro', texto: traduzirErro((e as Error).message) })
    } finally {
      compraEmCurso.current = false
      setComprando(null)
    }
  }

  /*
    Multiplicadores (30/10/2026, só administradores por enquanto). A compra
    cota de novo na hora (a cotação da tela pode ter vencido) e segue o mesmo
    caminho do Manual: entra na lista de manuais, registra no banco com o
    markup que a Deriv informou, e o som da entrada.
  */
  const podeOperarMult = conta.status === 'logado' && !!conta.socket && !conta.connecting && linhaAberta && !!symbolCode && mercadoAberto
  async function executarMultiplicador(pedido: PedidoMultiplicador, _cotacaoNaTela: CotacaoMultiplicador) {
    if (sim) { setAviso({ tipo: 'erro', texto: 'No modo simulado os multiplicadores ainda não operam. Use o Operar.' }); return }
    if (!conta.socket || !symbolCode) return
    setComprando(pedido.tipo)
    setAviso(null)
    try {
      const p = await cotarMultiplicador(conta.socket, {
        symbol: symbolCode, tipo: pedido.tipo, amount: pedido.stake, currency: moeda, multiplier: pedido.multiplicador,
        takeProfit: pedido.takeProfit, stopLoss: pedido.stopLoss, cancellation: pedido.cancelamento,
      })
      const r = await buyFromProposal(conta.socket, p.id, p.askPrice).catch((e: Error) => {
        if (!/LinhaFechada/.test(e.message)) setCompraPendente({ valor: p.askPrice, desde: Date.now(), simbolo: symbolCode })
        throw e
      })
      marcarManual(r.contractId)
      entradaManual()
      if (p.appMarkup !== null) markupOficial.current.set(r.contractId, p.appMarkup)
      if (teeds.sessao && conta.accountId) void registrarOperacaoManual(teeds.sessao, {
        contractId: r.contractId, contaId: conta.accountId, demo: conta.isDemo, ativo: symbolCode, tipoContrato: pedido.tipo, moeda,
        entrada: r.buyPrice, pagamento: 0, resultado: 0, markup: p.appMarkup ?? 0, markupOficial: p.appMarkup !== null,
        compradaEm: new Date().toISOString(), encerradaEm: null, situacao: 'aberta', expiraEm: null,
      })
      setAviso({
        tipo: 'ok',
        texto: `Multiplicador aberto: ${pedido.tipo === 'MULTUP' ? 'Sobe' : 'Desce'} x${pedido.multiplicador} com ${dinheiro(pedido.stake, moeda)}. A perda para em ${dinheiro(pedido.stake, moeda)}.`,
      })
    } catch (e) {
      setAviso({ tipo: 'erro', texto: traduzirErro((e as Error).message) })
    } finally {
      setComprando(null)
    }
  }
  async function mudarLimitesMult(contractId: number, limites: { takeProfit: number | null; stopLoss: number | null }) {
    if (!conta.socket) throw new Error('Conecte a Deriv para mudar os limites.')
    try {
      await atualizarLimites(conta.socket, contractId, limites)
      setAviso({ tipo: 'ok', texto: 'Limites atualizados.' })
    } catch (e) { throw new Error(traduzirErro((e as Error).message)) }
  }
  async function cancelarMult(contractId: number) {
    if (!conta.socket) throw new Error('Conecte a Deriv para cancelar.')
    try {
      const r = await cancelarContrato(conta.socket, contractId)
      setAviso({ tipo: 'ok', texto: `Operação cancelada: ${dinheiro(r.devolvido, moeda)} voltaram para a conta.` })
    } catch (e) { throw new Error(traduzirErro((e as Error).message)) }
  }

  /** Encerra uma posicao antes do fim (vende de volta para a Deriv, a mercado). */
  async function encerrar(contractId: number) {
    // modo simulado: encerra pelo valor de agora, como na Deriv (16/11/2026)
    if (sim) {
      try {
        const r = encerrarSimulado(contractId)
        setAviso({ tipo: 'ok', texto: `Posição encerrada por ${dinheiro(r.soldFor, moeda)}.` })
      } catch (e) { setAviso({ tipo: 'erro', texto: (e as Error).message }) }
      return
    }
    if (!conta.socket) return
    setVendendo(contractId)
    setAviso(null)
    try {
      const r = await sellContract(conta.socket, contractId, 0)
      setAviso({ tipo: 'ok', texto: `Posição encerrada por ${dinheiro(r.soldFor, moeda)}.` })
    } catch (e) {
      setAviso({ tipo: 'erro', texto: traduzirErro((e as Error).message) })
    } finally {
      setVendendo(null)
    }
  }

  // ------------------------------------------------------------------
  // São dois logins. Este é o primeiro: a conta da Teeds, que abre a
  // plataforma. Conectar a Deriv é o segundo, e só faz falta na hora de
  // operar de verdade.
  // ------------------------------------------------------------------
  /*
    `situacao === null` é "ainda lendo do banco". Sem esperar por ela, quem
    está em análise e ainda tem a senha provisória veria a tela de criar
    senha piscar antes da tela de espera — a ordem certa aparecendo errada
    por uma fração de segundo. Quem veio de um link de e-mail não espera:
    esse fluxo não depende da situação da ficha.
  */
  const lendoSituacao = teeds.status === 'logado' && situacao === null && !teeds.redefinindo
  const abrindo = teeds.status === 'carregando' || lendoSituacao
  // A decolagem: só quem acabou de entrar pelo login (deslogado → logado).
  // Quem reabre o app já logado vê só o carregando, sem voo.
  const statusAnterior = useRef(teeds.status)
  useEffect(() => {
    if (MARCA.decolagem && statusAnterior.current === 'deslogado' && teeds.status === 'logado') decolar(teeds.sessao?.usuario.nome ?? null)
    statusAnterior.current = teeds.status
  }, [teeds.status]) // eslint-disable-line react-hooks/exhaustive-deps
  // /n/trafego aberto por quem já está logado (16/11/2026, Tiago: "se acessar pelo /trafego cai no
  // quiz mesmo que esteja logado"). Deslogado, o quiz vem do LoginScreen; logado, vem daqui, sem
  // registrar na central nem no pixel, e o Garantir minha vaga entra na plataforma.
  const [quizLogado, setQuizLogado] = useState(() => (paginaDeVenda === 'trafego' ? paginaComQuiz() : null))
  useEffect(() => { if (!abrindo) liberarPouso() }, [abrindo])
  // 25/11/2026: todo gancho fica ANTES dos retornos abaixo (abrindo, quiz, senha…). Um gancho depois deles
  // muda a contagem quando o login termina de carregar e o React derruba a tela inteira (tela branca logado).
  const caixaDoTitulo = useRef<HTMLDivElement>(null)
  useTituloInteiro(caixaDoTitulo, tela)
  // 04/12/2026: trocar de tela abre a nova do topo (core/rolagemDaTela.ts)
  useTelaAbreNoTopo(tela)
  if (abrindo) {
    if (MARCA.decolagem) return <Carregando />
    return <Abrindo />
  }
  if (quizLogado && teeds.status === 'logado') {
    return (
      <Suspense fallback={MARCA.decolagem ? <Carregando /> : <Abrindo />}>
        <QuizDoTrafego pagina={quizLogado} semRegistro aoConcluir={() => { setQuizLogado(null); scrollTo(0, 0) }} />
      </Suspense>
    )
  }

  /*
    Veio de um link de e-mail para definir a senha. Vem antes de tudo, inclusive
    de quem espera aprovação: quem clicou no link de "esqueci a senha" precisa
    conseguir criar a senha, senão fica preso na tela de espera sem saída.
  */
  if (teeds.redefinindo) {
    return (
      <NovaSenha ocupado={teeds.ocupado} erro={teeds.erro} onDefinir={teeds.definirNovaSenha}
        obrigatoria={false} onSair={sairDeTudo} />
    )
  }

  /*
    Entrou, mas o cadastro ainda não foi aprovado. A conta existe desde o
    cadastro; a plataforma, só depois da liberação.

    Esta tela vem ANTES da troca de senha obrigatória (decisão do Tiago em
    30/09/2026): enquanto o cadastro está em análise não há o que fazer lá
    dentro, e obrigar a criar uma senha para em seguida mostrar "aguarde" é
    pedir trabalho sem entregar nada. A senha provisória só é trocada no
    primeiro acesso DEPOIS da aprovação, que é quando a plataforma abre.
  */
  if (teeds.status === 'logado' && teeds.sessao && situacao === 'pendente' && !trancado) {
    // Lançamento da GlobalFly (30/10/2026): até o fim da live de 09/11, a conta nova é Pré-acesso.
    // Desde 02/11/2026 o inscrito entra trancado (acima); esta tela fica para quem ainda não tem o plano lido.
    if (emPreAcesso()) {
      return (
        <PreAcesso
          sessao={teeds.sessao}
          nome={teeds.sessao.usuario.nome}
          aoConferir={async () => {
            const agora = await minhaSituacao(teeds.sessao!)
            setSituacao(agora)
            return agora !== 'pendente'
          }}
          aoSair={sairDeTudo}
        />
      )
    }
    return (
      <CadastroEmAnalise
        email={teeds.sessao.usuario.email}
        nome={teeds.sessao.usuario.nome}
        aoConferir={async () => {
          const agora = await minhaSituacao(teeds.sessao!)
          setSituacao(agora)
          return agora !== 'pendente'
        }}
        aoSair={sairDeTudo}
      />
    )
  }

  // Aprovado e ainda com a senha provisória: cria a própria antes de entrar.
  // (09/11/2026: liberado no meio da live, cria a senha depois; a troca não tira a pessoa da live)
  // Super Live (27/11/2026, Tiago: "no primeiro acesso dele você pede para trocar a senha"): o inscrito
  // que espera a live (plano "Aguardando live") troca a provisória já, antes de ver a plataforma trancada
  if (teeds.status === 'logado' && teeds.precisaTrocarSenha && (!trancado || (plano === PLANO_AGUARDANDO && !previaInscrito)) && !assistindoLive && !live?.noAr) {
    return (
      <NovaSenha ocupado={teeds.ocupado} erro={teeds.erro} onDefinir={teeds.definirNovaSenha}
        obrigatoria onSair={sairDeTudo} />
    )
  }

  // Termos de uso: ninguém entra sem aceitar (e, enquanto o banco responde, nada da plataforma aparece)
  if (MARCA.termos && teeds.status === 'logado' && teeds.sessao) {
    if (termosOk === null) return MARCA.decolagem ? <Carregando /> : <Abrindo />
    if (termosOk === false) return <AceiteDosTermos sessao={teeds.sessao} aoAceitar={() => setTermosOk(true)} aoSair={sairDeTudo} />
  }

  if (teeds.status === 'deslogado') {
    const convite = LIVES_AO_VIVO && !querLogin ? conviteRecebido() : null
    const treinoSemConta = MARCA.aoVivo && !querLogin && treinoPedido()
    if (convite || treinoSemConta) {
      return <Suspense fallback={null}><Convidado codigo={convite} treino={treinoSemConta} aoEntrarNaConta={() => setQuerLogin(true)} /></Suspense>
    }
    return (
      <LoginScreen
        ocupado={teeds.ocupado}
        erro={teeds.erro}
        limparErro={() => teeds.setErro(null)}
        onEntrar={teeds.entrar}
        onEntrarComBiometria={MARCA.biometria ? teeds.entrarComBiometria : undefined}
        onEntrarComGoogle={MARCA.googleClientId ? teeds.entrarComGoogle : undefined}
        onCadastrar={teeds.cadastrar}
        onEsqueci={teeds.esqueci}
      />
    )
  }

  const derivPronta = conta.status === 'logado'
  // Comprar e Vender: os MESMOS botões na boleta e no painel flutuante da tela cheia (30/10/2026)
  const botoesDeCompra = (
    <div className="bl-comprar">
      <BotaoCompra tipo="sobe" payout={call.payout} stake={stake} moeda={moeda}
        carregando={call.loading} erro={call.error ? traduzirErro(call.error) : null}
        podeOperar={podeOperar} motivoBloqueio={motivoBloqueio}
        comprando={comprando === 'CALL'} confirmando={confirmar === 'CALL'} semDizerReal={conta.rotulosTrocados}
        aoComprar={() => comprar('CALL')} />
      <BotaoCompra tipo="desce" payout={put.payout} stake={stake} moeda={moeda}
        carregando={put.loading} erro={put.error ? traduzirErro(put.error) : null}
        podeOperar={podeOperar} motivoBloqueio={motivoBloqueio}
        comprando={comprando === 'PUT'} confirmando={confirmar === 'PUT'} semDizerReal={conta.rotulosTrocados}
        aoComprar={() => comprar('PUT')} />
    </div>
  )
  const contaDaMultitela: ContaDaMultitela = {
    pronta: derivPronta, conectando: conta.status === 'entrando', aoConectar: conta.login,
    motivoDaConta: conta.status !== 'logado' ? 'Conecte a Deriv para operar'
      : conta.connecting ? 'Conectando à sua conta…'
      : !linhaAberta ? 'Reconectando à Deriv…'
      : !conta.socket ? 'Indisponível agora' : null,
    real: contaRealNaTela, semDizerReal: rotulosNaTela, tipoNaTela: derivPronta ? (demoNaTela ? 'demo' : 'real') : null,
    saldo: saldoNaTela, moeda, socket: conta.socket,
    contratos: minhasTodas.filter((c) => !ehMultiplicador(c)),
    encerradas: encerradas.map((e) => e.c).filter((c) => !ehMultiplicador(c)),
    comprar: async (simbolo, tipo, valor, duracao, unidade) => {
      try { return await comprarNaDeriv(simbolo, tipo, valor, { duration: duracao, durationUnit: unidade }) }
      catch (e) { throw new Error(traduzirErro((e as Error).message)) }
    },
    encerrar: (id) => { void encerrar(id) }, vendendo, aviso,
    ultimas: ultimasDeHoje.filter((c) => !ehMultiplicador(c)),
    markupDe: adminConfirmado && mostrarColuna && !menuAdminOculto ? markupDaManual : undefined,
  }
  // entrar na grade leva junto o ativo que está no gráfico (ele vira o quadro 1)
  const trocarQuadros = (n: 1 | 2 | 4 | 6) => mudarMultitela((e) => ({ ...(n > 1 && e.n === 1 && symbolCode ? comAtivoNaFrente(e, symbolCode) : e), n }))
  const resumoDaCompra = <ResumoDaCompra payouts={[call.payout, put.payout]} stake={stake} moeda={moeda} duracao={duration} unidade={unidade} />
  // gráfico profissional: na GlobalFly, por enquanto só para administradores
  const usarGraficoPro = MARCA.graficoPro === 'todos' || (MARCA.graficoPro === 'admin' && admin === true)
  // Sinal GF: só administradores; o gráfico remonta quando a conferência do banco volta
  const sinalGF = sinalGFLiberado(admin, MARCA.id)

  // GlobalFly (19/11/2026, Tiago: "só administradores"): o Assistente é da equipe, sem código; os outros
  // não o veem (o servidor também recusa). Teeds e OMNI seguem com o código de acesso.
  const assistenteAberto = FAMILIA_GF ? admin === true : assistenteLiberado
  function abrirAssistente() {
    if (assistenteAberto) { setTela('assistente'); return }
    if (FAMILIA_GF) return
    setPedirCodigoAssistente(true)
  }

  function liberarAssistente() {
    try { sessionStorage.setItem(`assistente-beta:${MARCA.id}`, 'liberado') } catch { /* acesso vale enquanto a tela ficar aberta */ }
    setAssistenteLiberado(true)
    setPedirCodigoAssistente(false)
    setTela('assistente')
  }

  return (
    <div className={`app workspace-app${JANELA ? ` em-janela-solta janela-${JANELA}` : ''}`}>
      {!JANELA && <AbasDaPlataforma telaPrincipal={tela} />}
      {!JANELA && <WorkspaceNav contaNoMais={teeds.usuario ? (() => {
        // a tela "Mais" do celular (09/12/2026): você no topo, preferências e Sair no fim (as ações do menu do avatar)
        const cat = MARCA.seloCategoria && (meuSubplano?.atual || categoria) ? (meuSubplano?.admin || adminParaTranca === true ? 'prestige' : meuSubplano?.atual ?? categoria) as Categoria : null
        const conta = { usuario: teeds.usuario, onSair: sairDeTudo, foto: fotoPerfil, admin: admin === true, onPerfil: () => (MARCA.inicio ? setTela('perfil') : setVerPerfil(true)), tema, aoAlternarTema: alternarTema, plano: cat ? `${GF_MEMBRO} ${nomeDaCategoria(cat)}` : null }
        return { topo: <ContaNoMais parte="topo" {...conta} />, fim: <ContaNoMais parte="fim" {...conta} /> }
      })() : undefined} page={tela} admin={admin === true} aoVivoAgora={aoVivoAgora} mostrarAoVivo={mostrarAoVivo} mostrarInicio={!!MARCA.inicio} mostrarDivulgacao={!!linksDeParceiro} mostrarAssistente={FAMILIA_GF ? admin === true : admin === true || assistenteLiberado} onNavigate={next => {
        setVerPerfil(false)
        if (next === 'assistente') abrirAssistente()
        else setTela(next)
      }} />}
      <header className="topbar">
        {/* 01/12/2026: faixa da hora no iPhone (ver o fim de workspace.css) */}
        <span className="faixa-da-hora" aria-hidden="true" />
        {/* 09/12/2026: no celular com a barra de baixo o topo começa com a marca (o ☰ saiu: o "Mais" faz esse papel) */}
        {!JANELA && <img className="tmx-logo-topo" aria-hidden="true" alt="" src={`${import.meta.env.BASE_URL}${MARCA.id === 'globalfly' ? 'globalfly-gf-escuro.png' : MARCA.emblema}`} />}
        {JANELA ? (
          <div className="workspace-heading"><strong>{PAGE_NAMES[tela]}</strong><span className="js-subtitulo">Janela solta · arraste para onde quiser</span></div>
        ) : <div className="workspace-heading" ref={caixaDoTitulo}><strong>{PAGE_NAMES[tela]}</strong><span>{tela === 'inicio' ? 'Sua mesa de operações' : tela === 'operar' ? 'Seu terminal de operação manual' : tela === 'multiplicadores' ? 'Sem prazo: fecha quando quiser, e a perda para na entrada' : tela === 'robos' ? 'Estratégias e acompanhamento' : tela === 'gestao' ? 'Controle da plataforma' : tela === 'relatorios' ? 'O seu resultado, com os números da corretora' : tela === 'insights' ? 'Inteligência da plataforma' : tela === 'laboratorio' ? 'Monte, entenda e teste um robô sem escrever código' : tela === 'divulgacao' ? 'Seus links para divulgar a plataforma' : tela === 'monitoramento' ? 'Cabines dos clientes, ao vivo e somente leitura' : tela === 'aovivo' ? (LIVES_AO_VIVO ? 'Transmissões com a equipe, em tempo real' : 'Sala de treino da equipe, em tempo real') : tela === 'noticias' ? 'Cotações e as principais notícias do mercado' : tela === 'perfil' ? 'Seus dados, seu plano e sua segurança' : tela === 'ajuda' ? 'Respostas rápidas e o suporte da equipe' : tela === 'aulas' ? 'O treinamento completo da plataforma' : tela === 'marketplace' ? 'Estratégias e pacotes para a sua conta' : tela === 'gerenciamento' ? 'Simule entradas, limites e objetivos' : 'Seu espaço de trabalho'}</span></div>}

        {/* 06/11/2026: relatório simulado para as aulas, só administradores da marca; fica visível mesmo com o olhinho (09/11, Tiago) */}
        {!JANELA && tela === 'relatorios' && MARCA.relatorios && admin === true && (
          <Suspense fallback={null}><BotaoSimular className="rsim-abrir-topo" ativo={relatorioSimulado} aoAbrir={() => setPedidoSimulacao((x) => x + 1)} /></Suspense>
        )}
        <div className="topbar-right">
          {/* modo simulado (só admin): "Simular" some com o olhinho; ligado, a tag "Simulado" fica sempre */}
          {!JANELA && <ModoSimuladoTopo ocultarBotao={menuAdminOculto} />}
          <RelogioTopo />
          {!derivPronta && (
            <button className="btn-deriv" onClick={conta.login}
              disabled={conta.status === 'entrando'}>
              <IconeElo />
              {conta.status === 'entrando' ? 'Abrindo…' : trancado ? 'Conectar corretora' : <>Conectar <DerivLogo altura={13} cor="#fff" /></>}
            </button>
          )}

          {conta.status === 'logado' && conta.accounts.length > 0 && (
            <AccountSwitcher
              admin={admin}
              email={teeds.sessao?.usuario.email}
              contas={conta.accounts}
              contasDemonstracao={conta.demonstrationAccounts}
              somenteDemo={conta.somenteDemo}
              rotulosTrocados={conta.rotulosTrocados}
              selecionada={conta.accountId}
              isDemo={conta.isDemo}
              saldo={conta.balance ? conta.balance.amount : null}
              moeda={conta.balance?.currency ?? conta.account?.currency ?? 'USD'}
              conectando={conta.connecting}
              onTrocar={conta.setAccountId}
              onRecarregar={() => conta.recarregarDemo()}
              onAbrir={() => void conta.atualizarContas()}
              onSair={conta.desconectar}
              onCarteira={abrirCarteira}
            />
          )}

          {MARCA.aoVivo && !JANELA && liveAgora && !playerAoVivo && tela !== 'aovivo' && (
            <button className="selo-tv" onClick={() => setTela('aovivo')} title={`Ao vivo agora: ${liveAgora.titulo}`}
              aria-label={`Transmissão ao vivo agora: ${liveAgora.titulo}. Assistir`}>
              <i aria-hidden="true" />Ao vivo
            </button>
          )}
          {MARCA.aoVivo && !JANELA && !liveAgora && treinoAgora && !treinoAtivo && tela !== 'aovivo' && (
            <button className="selo-tv" onClick={() => setTela('aovivo')} title="Sala de treino ao vivo agora"
              aria-label="Sala de treino ao vivo agora. Entrar na sala">
              <i aria-hidden="true" />Ao vivo
            </button>
          )}

          {!trancado && !JANELA && !LIVE_POR_FORA && live?.noAr && idDoYoutube(live.youtube) && (
            <button className="selo-tv" onClick={() => setAssistindoLive(true)} title="Live de lançamento ao vivo agora"
              aria-label="Live de lançamento ao vivo agora. Assistir">
              <i aria-hidden="true" />Ao vivo
            </button>
          )}

          {/* conversor de moedas e calculadora (06/11/2026, ideia do Victor): só na GlobalFly */}
          {!JANELA && FAMILIA_GF && <BotoesDeFerramentas />}

          {/* 08/12/2026: nova aba dentro da plataforma (computador; a barra aparece com 2 abas ou mais) */}
          {!JANELA && <BotaoNovaAba />}
          {!JANELA && <BotaoTelaCheia />}

          {!JANELA && <button className="tema-btn" onClick={alternarTema}
            title={tema === 'claro' ? 'Mudar para o modo escuro' : 'Mudar para o modo claro'}
            aria-label="Alternar tema">
            {tema === 'claro' ? <IconeLua /> : <IconeSol />}
          </button>}

          {/* Conectado, o que importa e a conexao da conta: e por ela que o
              saldo anda e os robos operam. */}
          {(() => {
            const alvo = derivPronta ? conta.conexao : connection
            // 26/10/2026 (Tiago): conectado, só a bolinha. Os outros estados seguem escritos, são aviso.
            const soBolinha = MARCA.aoVivo && alvo === 'open'
            const rotulo = STATUS_LABEL[alvo] ?? alvo
            return (
              <div className={`status status-${alvo}${soBolinha ? ' so-bolinha' : ''}`} role="status" aria-label={rotulo} title={
                `${rotulo}: ${derivPronta ? 'conexão da sua conta na Deriv' : 'conexão de mercado'}`
              }>
                <i /> {!soBolinha && rotulo}
              </div>
            )
          })()}

          {MARCA.seloCategoria && !JANELA && teeds.usuario && <LimiteDoSimulador sessao={teeds.sessao} vivas={vivasRobos} contaDemo={conta.status === 'logado' ? conta.isDemo : undefined} comprador={teeds.sessao?.usuario} />}
          {MARCA.seloCategoria && !JANELA && teeds.usuario && (meuSubplano?.atual || categoria) && <SeloCategoria categoria={(meuSubplano?.admin || adminParaTranca === true ? 'prestige' : meuSubplano?.atual ?? categoria) as Categoria} aoAbrir={meuSubplano?.subplanos.length ? () => abrirMeuPlano() : undefined} />}

          {JANELA && (
            <button type="button" className="js-voltar" onClick={voltarAPlataforma}
              title="Fecha esta janela e volta para a plataforma">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M10 14L4 20M4 14v6h6" /><path d="M14 4h4a2 2 0 012 2v12a2 2 0 01-2 2h-4" />
              </svg>
              Voltar à plataforma
            </button>
          )}

          {teeds.usuario && !JANELA && (
            <UserMenu usuario={teeds.usuario} onSair={sairDeTudo} foto={fotoPerfil} admin={admin === true}
              onPerfil={() => (MARCA.inicio ? setTela('perfil') : setVerPerfil(true))}
              tema={tema} aoAlternarTema={JANELA ? undefined : alternarTema} />
          )}
        </div>
      </header>

      {MARCA.inicio && !JANELA && teeds.sessao && tela !== 'robos' && !trancado && (
        <MiniCabine sessoes={vivasRobos} sessao={teeds.sessao} demo={conta.status === 'logado' ? conta.isDemo : undefined} demoComoReal={conta.somenteDemo} rotulosTrocados={conta.rotulosTrocados} aoAbrirCabine={() => setTela('robos')}
          aoParar={async (id) => { if (ehSessaoSimulada(id)) { pedirParadaDaSimulada(id); return } if (teeds.sessao) await pararNoServidor(teeds.sessao, id) }} />
      )}
      {MARCA.inicio && !JANELA && teeds.sessao && <BarraInferior tela={tela} aoVivoAgora={aoVivoAgora} irPara={(t) => { setVerPerfil(false); setTela(t) }} />}

      {MARCA.suporte && !JANELA && teeds.sessao && !trancado && (
        <Suspense fallback={null}>
          {/* com os itens de admin ocultos, o botão do suporte é o do cliente (sem "Caixa de suporte" nem a fila) */}
          <SuporteWidget key={menuAdminOculto ? 'cliente' : 'equipe'} sessao={teeds.sessao} nome={teeds.usuario?.nome || ''} telaAtual={tela} admin={adminConfirmado && !menuAdminOculto}
            escondido={tela === 'aovivo' || (adminConfirmado && tela === 'gestao')}
            irPara={(t) => setTela(t as WorkspacePage)} onAbrirCaixa={abrirCaixaDoSuporte} />
        </Suspense>
      )}

      {/* Gold sem saldo na conta real (GF, 16/11/2026): a janela "Libere a sua conta" e a trava dos cliques */}
      {FAMILIA_GF && !JANELA && teeds.sessao && !trancado && (
        <TravaDaConta sessao={teeds.sessao} marca={MARCA.id} tela={tela}
          contas={conta.status === 'logado' ? conta.todasAsContas : []} derivConectada={conta.status === 'logado'}
          vivas={vivasRobos} planos={meuSubplano?.subplanos ?? []} comprador={teeds.sessao.usuario}
          aoConectar={conta.login} aoAtualizarContas={conta.atualizarContas} aoAulas={() => setTela('aulas')} />
      )}

      {/* o olhinho dos itens de admin também tira o chat interno da equipe (Tiago, 27/10/2026) */}
      {adminConfirmado && !JANELA && teeds.sessao && !menuAdminOculto && (
        <Suspense fallback={null}>
          <ChatDaEquipe sessao={teeds.sessao} escondido={tela === 'aovivo'} />
        </Suspense>
      )}

      {trancado && !JANELA && teeds.sessao && (
        <TrancaDoLancamento sessao={teeds.sessao} nome={teeds.usuario?.nome} estado={live} previa={previaInscrito}
          assistindo={assistindoLive} aoAssistir={() => setAssistindoLive(true)}
          aoConferir={async () => {
            const sessao = sessaoAtual.current ?? teeds.sessao!
            const [s, p] = await Promise.all([minhaSituacao(sessao), meuPlano(sessao)])
            // minhaSituacao responde 'ativo' quando a leitura falha: só abre com o plano novo lido do banco
            const liberado = s === 'ativo' && !!p && p !== PLANO_AGUARDANDO
            if (!liberado) return false
            // quem já era cliente sai da tranca pelo liberadoEm da live: relê na hora (só para esses poucos)
            if (!live?.liberadoEm) void estadoDaLive(sessao).then((e) => setLive(e)).catch(() => undefined)
            setPlano(p)
            setSituacao(s)
            return true
          }} />
      )}
      {/* a live de lançamento, uma só para o inscrito e para quem já tem a plataforma: na liberação
          ela continua no mesmo lugar (sem recomeçar o vídeo nem zerar a presença) */}
      {assistindoLive && live && teeds.sessao && (
        <LiveDoLancamento sessao={teeds.sessao} estado={live} aoFechar={() => setAssistindoLive(false)} />
      )}

      {/* o vídeo de boas-vindas vem antes do tour; GF Member só depois da live (as aulas ainda estão travadas) */}
      {mostrarVideoInicio && teeds.sessao && !contaTravada && (
        <Suspense fallback={null}>
          <BoasVindasEmVideo sessao={teeds.sessao} nome={teeds.usuario?.nome || ''} plano={plano} admin={admin} aoFechar={fecharVideoInicio} aoSemVideo={() => setVideoInicioDispensado(true)} />
        </Suspense>
      )}

      {/* 27/11/2026: a estreia do dia da série (aulas às 19h), depois do vídeo de boas-vindas e do tour,
          nunca por cima da live nem com entrada aberta (I.A. ligada ou operação manual) */}
      {FAMILIA_GF && teeds.sessao && !JANELA && !trancado && !contaTravada && planoLido && admin !== null && !tour
        && (liberadoAntes || !aulasTravadasParaGfMember(plano, admin, liberadoGeral))
        && !mostrarVideoInicio && !decidindoVideoInicio && !assistindoLive && !live?.noAr && !iaLigada && !emOperacao() && (
        <Suspense fallback={null}>
          <EstreiaDoDia sessao={teeds.sessao} plano={plano} aoAssistir={() => setTela('aulas')} />
        </Suspense>
      )}

      {/* o tour nunca abre por cima da live (na liberação de 09/11 ela continua aberta): espera ela fechar */}
      {tour && !JANELA && teeds.sessao && !trancado && !contaTravada && !mostrarVideoInicio && !decidindoVideoInicio && !assistindoLive && !live?.noAr && (
        <TourGuiado passos={passosDoTour({ nome: teeds.usuario?.nome || '', treino: !!MARCA.aoVivo && (membroTreino === true || admin === true) })}
          obrigatorio={tour === 'obrigatorio'} telaAtual={tela} irPara={setTela}
          aoTerminar={(destino) => fimDoTour(destino)} aoFechar={() => (tour === 'obrigatorio' ? fimDoTour() : setTour(null))} />
      )}


      {verPerfil && teeds.sessao && (
        <ProfilePanel
          sessao={teeds.sessao}
          contas={contasParaMostrar}
          derivConectada={conta.status === 'logado'}
          onConectarDeriv={conta.login}
          onAtualizar={teeds.atualizarUsuario}
          onFechar={() => setVerPerfil(false)} />
      )}

      {pedirCodigoAssistente && (
        <AssistenteBetaGate onFechar={() => setPedirCodigoAssistente(false)} onLiberar={liberarAssistente} />
      )}

      {teeds.recado && (
        <div className="faixa faixa-ok">
          {teeds.recado}
          <button onClick={() => teeds.setRecado(null)}>Fechar</button>
        </div>
      )}

      {conta.aviso && (
        <div className={`faixa ${conta.avisoTipo === 'erro' ? 'faixa-erro' : 'faixa-ok'}`} role={conta.avisoTipo === 'erro' ? 'alert' : 'status'}>
          {conta.aviso}
          <button onClick={() => conta.setAviso(null)}>Fechar</button>
        </div>
      )}

      {conta.error && (
        <div className="faixa faixa-erro">
          {traduzirErro(conta.error)}
          <button onClick={() => conta.setError(null)}>Fechar</button>
        </div>
      )}

      {/* Os robôs vivem FORA da troca de telas: mudar de aba não pode
          desligar um motor no meio de uma recuperação de martingale.
          A tela apenas se esconde — o motor continua operando. */}
      {/* O assistente fica montado o tempo todo, escondido quando nao e a
          aba escolhida — como a tela de Robos ja fazia. Trocar de aba no meio
          de uma conversa e voltar nao pode apagar o que foi dito, e um robo
          ligado por aqui nao pode parar de ser acompanhado porque alguem foi
          olhar o grafico. */}
      {teeds.sessao && assistenteAberto && !JANELA && (
        <div className="tela-viva" hidden={tela !== 'assistente'}>
          <AssistentePanel
            sessao={teeds.sessao}
            socket={conta.socket}
            symbols={symbols}
            symbolPadrao={symbolCode}
            conexao={conta.conexao}
            rotulosTrocados={conta.rotulosTrocados}
            demoComoReal={conta.somenteDemo}
            administracao={admin === true}
            contaAtual={conta.account?.accountId}
          />
        </div>
      )}

      {/* a janela solta da manual não acompanha os robôs: quem acompanha é a principal ou a cabine solta */}
      {JANELA !== 'manual' && <div className="tela-viva" hidden={tela !== 'robos'}>
        <CatalogoProvider sessao={teeds.sessao}>
        <RobotsPanel
          socket={conta.socket}
          logado={conta.status === 'logado'}
          isDemo={conta.isDemo}
          demoComoReal={conta.somenteDemo}
          rotulosTrocados={conta.rotulosTrocados}
          moeda={conta.account?.currency ?? 'USD'}
          symbols={symbols}
          symbolPadrao={symbolCode}
          conexao={conta.conexao}
          entrandoNaDeriv={conta.status === 'entrando'}
          onConectarDeriv={conta.login}
          sessaoTeeds={teeds.sessao}
          contaId={conta.accountId}
          admin={adminConfirmado}
          mostrarMarkup={mostrarColuna && !menuAdminOculto}
          onSessoesVivas={setVivasRobos}
        />
        </CatalogoProvider>
      </div>}
      {MARCA.aoVivo && !JANELA && avisoLive && !playerAoVivo && tela !== 'aovivo' && (
        <div className="aviso-tv" role="status">
          <span className="aviso-tv-selo"><i aria-hidden="true" />Ao vivo agora</span>
          <b>{avisoLive.titulo}</b>
          <button className="aviso-tv-assistir" onClick={() => { setAvisoLive(null); setTela('aovivo') }}>Assistir</button>
          <button className="aviso-tv-fechar" onClick={() => setAvisoLive(null)} aria-label="Fechar aviso"><IconeFechar /></button>
        </div>
      )}
      {MARCA.aoVivo && !JANELA && treinoAgora && avisoTreino && !treinoAtivo && tela !== 'aovivo' && (
        <div className="aviso-tv aviso-treino" role="status">
          <span className="aviso-tv-selo"><i aria-hidden="true" />Ao vivo</span>
          <button className="aviso-treino-texto" onClick={() => { setAvisoTreino(false); setTela('aovivo') }}>
            <b>Live iniciada.</b> A sala está aberta.
          </button>
          <button className="aviso-tv-assistir" onClick={() => { setAvisoTreino(false); setTela('aovivo') }}>Entrar</button>
          <button className="aviso-tv-fechar" onClick={() => setAvisoTreino(false)} aria-label="Fechar aviso"><IconeFechar /></button>
        </div>
      )}
      {MARCA.aoVivo && !JANELA && treinoAtivo && <Suspense fallback={null}><PlayerDoTreino naPagina={tela === 'aovivo'} abrirPagina={() => setTela('aovivo')} /></Suspense>}
      {MARCA.apostila && !JANELA && <VisorDaApostila />}
      {planoAberto && meuSubplano && <MeuPlano dados={meuSubplano} foco={planoAberto.foco} aoFechar={() => setPlanoAberto(null)} comprador={teeds.sessao?.usuario} />}
      {/* 04/11/2026: depois de desconectar, o Conectar pergunta qual conta da Deriv (EscolherContaDeriv) */}
      {conta.escolhaDeConta && <EscolherContaDeriv aoContinuar={conta.continuarConectando} aoFechar={conta.fecharEscolhaDeConta} />}
      {verCarteira && (
        <Suspense fallback={null}>
          {/* reconectar: a sessão aberta ignora a volta de um login novo, então desconecta e entra de novo (os robôs rodam no servidor e seguem) */}
          <CarteiraDeriv session={conta.session} contas={conta.accounts} somenteDemo={conta.somenteDemo} rotulosTrocados={conta.rotulosTrocados} fechar={() => setVerCarteira(false)} reconectar={() => { setVerCarteira(false); conta.logout(); conta.login() }} />
        </Suspense>
      )}
      {MARCA.aoVivo && !JANELA && playerAoVivo && <Suspense fallback={null}><PlayerAoVivo naPagina={tela === 'aovivo'} abrirPagina={() => setTela('aovivo')} /></Suspense>}
      {tela === 'robos' || tela === 'assistente' ? null : tela === 'inicio' && MARCA.inicio ? (
        <Suspense fallback={<div className="ger"><div className="adm-vazio">Abrindo o início…</div></div>}>
          <InicioPagina sessao={teeds.sessao} nome={teeds.usuario?.nome || ''}
            conta={{ conectada: conta.status === 'logado', demo: demoNaTela, operaEmDemo: sim ? sim.conta === 'demo' : conta.account ? conta.isDemo : null, saldo: saldoNaTela, moeda: conta.account?.currency ?? 'USD' }}
            treino={membroTreino === true && admin !== true ? { noAr: !!treinoAgora, apresentador: treinoAgora?.apresentador ?? undefined } : null}
            aoIr={setTela} aoConectar={conta.login} aoAbrirCarteira={abrirCarteira} vivas={teeds.sessao ? vivasRobos : undefined} />
        </Suspense>
      ) : tela === 'perfil' && MARCA.inicio && teeds.sessao ? (
        <Suspense fallback={<div className="ger"><div className="adm-vazio">Abrindo seu perfil…</div></div>}>
          <MeuPerfil sessao={teeds.sessao} contas={contasParaMostrar} derivConectada={conta.status === 'logado'} onConectarDeriv={conta.login}
            onMudou={({ nome, fotoUrl }) => { setFotoPerfil(fotoUrl); if (teeds.usuario) teeds.atualizarUsuario({ ...teeds.usuario, nome }) }} />
        </Suspense>
      ) : tela === 'ajuda' && MARCA.suporte ? (
        <Suspense fallback={<div className="ger"><div className="adm-vazio">Abrindo a ajuda…</div></div>}>
          <AjudaPagina aoIr={(t) => setTela(t as WorkspacePage)} />
        </Suspense>
      ) : tela === 'aovivo' && MARCA.aoVivo ? (
        <Suspense fallback={<div className="ger"><div className="adm-vazio">Abrindo a transmissão…</div></div>}><AoVivoPage sessao={teeds.sessao} admin={admin === true} /></Suspense>
      ) : tela === 'noticias' && MARCA.noticias ? (
        <Suspense fallback={<div className="ger"><div className="adm-vazio">Abrindo as notícias…</div></div>}><MercadoPanel /></Suspense>
      ) : tela === 'aulas' ? (
        <Suspense fallback={telaAbrindo('Abrindo as aulas…')}><AulasPanel nome={teeds.usuario?.nome} sessao={teeds.sessao} aoReverTour={MARCA.inicio ? () => setTour('rever') : undefined}
          aoIr={(t) => setTela(t as WorkspacePage)} treino={MARCA.aoVivo && (membroTreino === true || admin === true) ? { noAr: !!treinoAgora } : null}
          travadas={!liberadoAntes && aulasTravadasParaGfMember(plano, admin, liberadoGeral)} plano={plano} admin={admin}
          soEstas={ativacaoPendente ? AULAS_DA_ATIVACAO : null} /></Suspense>
      ) : tela === 'marketplace' ? (
        <Suspense fallback={telaAbrindo('Abrindo o marketplace…')}><MarketplacePanel sessao={teeds.sessao} /></Suspense>
      ) : tela === 'gerenciamento' ? (
        <CatalogoProvider sessao={teeds.sessao}><Suspense fallback={telaAbrindo('Abrindo o gerenciamento…')}><OperationalManagementPanel /></Suspense></CatalogoProvider>
      ) : tela === 'relatorios' && MARCA.relatorios && teeds.sessao ? (
        <Suspense fallback={telaAbrindo('Abrindo os relatórios…')}>
          {/* o catálogo só para o admin: o relatório simulado usa as regras em vigor de cada I.A. (09/11/2026) */}
          <CatalogoProvider sessao={admin === true ? teeds.sessao : null}>
          <RelatoriosPanel sessao={teeds.sessao} socket={conta.socket} conectada={conta.status === 'logado'} contaDemo={conta.account ? conta.isDemo : null}
            rotulosTrocados={rotulosNaTela} saldo={saldoNaTela}
            moeda={conta.balance?.currency ?? conta.account?.currency ?? 'USD'} aoIr={(t) => setTela(t)}
            podeSimular={admin === true} pedidoSimulacao={pedidoSimulacao} aoMudarSimulacao={setRelatorioSimulado}
            simuladoGeral={sim ? { ops: livroSimulado, saldo: sim.saldo } : null} />
          </CatalogoProvider>
        </Suspense>
      ) : tela === 'divulgacao' && linksDeParceiro && teeds.sessao ? (
        <Suspense fallback={telaAbrindo('Abrindo os links…')}><DivulgacaoPanel sessao={teeds.sessao} inicial={linksDeParceiro} /></Suspense>
      ) : tela === 'laboratorio' && admin === true && MARCA.laboratorioIA ? (
        teeds.sessao ? <Suspense fallback={telaAbrindo('Abrindo o laboratório…')}><LaboratorioIA api={apiDoLaboratorio!} socket={conta.socket} /></Suspense> : null
      ) : tela === 'monitoramento' && admin === true ? (
          teeds.sessao ? <MonitoramentoBoundary><Suspense fallback={<div className="ger"><div className="adm-vazio">Abrindo o monitoramento…</div></div>}><MonitoramentoPanel key={`${marcaEmFoco}:${parceiroEmFocoAdmin}`} sessao={teeds.sessao} mostrarMarkup={mostrarColuna} onMostrarMarkup={alterarColuna} /></Suspense></MonitoramentoBoundary> : null
      ) : tela === 'insights' && admin === true && papelAdmin && !papelAdmin.geral && !papelAdmin.total ? (
        <div className="ger"><div className="adm-vazio">Os Insights mostram o site inteiro (visitas, origens e todos os alunos). Ficam só com o admin geral.</div></div>
      ) : tela === 'insights' && admin === true ? (
        teeds.sessao ? <Suspense fallback={telaAbrindo('Abrindo os insights…')}><InsightsPanel key={`${marcaEmFoco}:${parceiroEmFocoAdmin}`} sessao={teeds.sessao} mostrarMarkup={mostrarColuna} onMostrarMarkup={alterarColuna} /></Suspense> : null
      ) : tela === 'gestao' && admin === true ? (
        teeds.sessao && adminConfirmado ? <Suspense fallback={telaAbrindo('Abrindo a administração…')}><AdminPanel abrirSuporte={pedidoCaixa} nomeDaEquipe={teeds.usuario?.nome || ''} sessao={teeds.sessao} mostrarMarkup={mostrarColuna} onMostrarMarkup={alterarColuna} comissoes={<Suspense fallback={telaAbrindo('Abrindo as comissões…')}><ManagementPanel
          session={conta.session} sessaoTeeds={teeds.sessao} contaId={conta.accountId}
          socket={conta.socket} isDemo={conta.isDemo} onReautorizar={() => startLogin()}
          payoutBase={payoutBase} moeda={conta.account?.currency ?? 'USD'} pulso={conta.pulso}
          entrandoNaDeriv={conta.status === 'entrando'} onConectarDeriv={conta.login}
        /></Suspense>} onNavigate={setTela} /></Suspense> : null
      ) : multitelaAtiva ? (
        <div className="layout-multitela">
          {!derivPronta && (
            <div className="mtl-sem-deriv">
              <DerivDesconectada compacto acao="Para comprar, conecte a sua conta da Deriv." entrando={conta.status === 'entrando'} onConectar={conta.login} />
            </div>
          )}
          {podeRoteiro && !menuAdminOculto && <ControleDaManual compacto />}
          <Suspense fallback={telaAbrindo('Abrindo os quadros…')}>
            <Multitela conta={contaDaMultitela} ativos={symbols} sessao={teeds.sessao} ativoInicial={symbolCode}
              extraNaBarra={<BotaoJanelaSolta qual="manual" />} />
          </Suspense>
        </div>
      ) : (
      <div className="layout layout-operar">
        <main className="main">
          {/* 04/12/2026: no celular os Multiplicadores eram iguais ao Manual, sem nome (TituloDaTela) */}
          {naTelaMult && <TituloDaTela tela="multiplicadores" />}
          <div className="chart-head">
            <div className="chart-title">
              <div className="ativo-seletor-wrap">
                <button className="ativo-seletor" onClick={() => setSeletorAtivo((aberto) => !aberto)}
                  aria-expanded={seletorAtivo} aria-haspopup="dialog">
                  {MARCA.iconesDeAtivos && activeSymbol && <IconeAtivo simbolo={activeSymbol.symbol} tamanho={34} />}
                  <span className="manual-ativo-texto"><small>Ativo</small><strong>{activeSymbol?.name ?? 'Escolher ativo'}</strong></span><i aria-hidden>⌄</i>
                </button>
                {seletorAtivo && (
                  <div className="ativo-menu" role="dialog" aria-label="Escolher ativo">
                    <div className="ativo-menu-topo">
                      <b>Trocar ativo</b>
                      <button onClick={() => setSeletorAtivo(false)} aria-label="Fechar seletor"><IconeFechar /></button>
                    </div>
                    <input className="search" autoFocus placeholder="Buscar ativo…" value={search}
                      onChange={(e) => setSearch(e.target.value)} />
                    <div className="symbol-list">
                      {loadingSymbols && <p className="hint">Carregando ativos…</p>}
                      {symbolsError && <p className="hint error">{symbolsError}</p>}
                      {groups.map(([market, list]) => (
                        <section key={market}>
                          <h4>{NOME_DO_MERCADO[market] ?? market.replace(/_/g, ' ')}</h4>
                          {list.map((s) => (
                            <button key={s.symbol}
                              className={`symbol ${s.symbol === symbolCode ? 'is-active' : ''}`}
                              onClick={() => { setSelected(s.symbol); setSeletorAtivo(false); setSearch('') }}>
                              {MARCA.iconesDeAtivos && <IconeAtivo simbolo={s.symbol} />}
                              <span className="sym-name">{s.name}</span>
                              <span className={`dot ${s.isOpen && !s.isSuspended ? 'on' : 'off'}`} />
                            </button>
                          ))}
                        </section>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <div className="manual-cotacao"><small>Cotação</small><span className={`price ${direction ?? ''}`}>{price !== null ? formatPrice(price, pipSize) : '—'}</span></div>
            </div>
            <div className="controls">
              <div className="segmented">
                {TIMEFRAMES.map((tf) => (
                  <button key={tf.value} className={granularity === tf.value ? 'on' : ''}
                    onClick={() => setGranularity(tf.value)}>{tf.label}</button>
                ))}
              </div>
              <div className="segmented">
                {/* no celular só o desenho (a fileira dos tempos e esta viram uma só, 30/10/2026) */}
                <button className={mode === 'candles' ? 'on' : ''} onClick={() => setMode('candles')} aria-label="Velas" title="Velas">
                  <svg className="modo-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3v4M7 17v4M17 5v3M17 16v3" /><rect x="5" y="7" width="4" height="10" rx="1" /><rect x="15" y="8" width="4" height="8" rx="1" /></svg>
                  <span className="modo-txt">Velas</span>
                </button>
                <button className={mode === 'line' ? 'on' : ''} onClick={() => setMode('line')} aria-label="Linha" title="Linha">
                  <svg className="modo-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 17l5-6 4 3 8-9" /></svg>
                  <span className="modo-txt">Linha</span>
                </button>
              </div>
              {/* a operação manual numa janela própria, que a pessoa arrasta para onde quiser (29/10/2026) */}
              {podeMultitela && !naTelaMult && (
                <SeletorDeQuadros valor={1} aoTrocar={trocarQuadros} rotulo={false}
                  opcoes={typeof window !== 'undefined' && ehCelular() ? [1, 2, 4] : undefined} />
              )}
              <BotaoJanelaSolta qual="manual" />
            </div>
          </div>

          {!usarGraficoPro && <div className="indicadores" aria-label="Indicadores do gráfico">
            <span>Indicadores</span>
            <div>
              {INDICADORES.map((item) => {
                const ativo = indicadores.includes(item.id)
                const titulo = item.id === 'sma' ? `Média móvel simples de ${periodos.sma} períodos (clique na linha para mudar)`
                  : item.id === 'ema' ? `Média móvel exponencial de ${periodos.ema} períodos (clique na linha para mudar)` : item.titulo
                const rotulo = item.id === 'sma' ? `Média ${periodos.sma}` : item.id === 'ema' ? `EMA ${periodos.ema}` : item.label
                return <button key={item.id} className={ativo ? 'on' : ''} title={titulo}
                  aria-pressed={ativo} onClick={() => setIndicadores((atuais) =>
                    ativo ? atuais.filter((id) => id !== item.id) : [...atuais, item.id])}>
                  <i />{rotulo}
                </button>
              })}
            </div>
          </div>}

          {usarGraficoPro ? (
            <div className="chart">
              <Suspense fallback={<div className="gp-carregando-pagina">Abrindo o gráfico…</div>}>
                {/* GlobalFly | TradingView (30/10/2026): o nosso é o padrão; o do TradingView fica ao lado, por escolha */}
                {qualGrafico === 'tradingview' && !roteiroNaTela ? (
                  <GraficoTradingView symbol={symbolCode ?? ''} symbolName={activeSymbol?.name ?? ''} granularity={granularity} mode={mode}
                    barra={<SeletorDeGrafico valor={qualGrafico} aoTrocar={trocarGrafico} />}
                    painel={naTelaMult ? undefined : <PainelDeComando nome={activeSymbol ? nomeDoAtivo(activeSymbol.name) : ''}
                      preco={price !== null ? formatPrice(price, pipSize) : null} direcao={direction} aberto={mercadoAberto} moeda={moeda}
                      stake={stake} aoMudarStake={(v) => { setStake(v); setStakeTexto(null) }}
                      duracao={duration} unidade={unidade} faixa={faixa} disponiveis={{ t: !!limites.ticks, s: !!limites.segundos, m: !!limites.minutos }}
                      aoMudarDuracao={setDuration} aoTrocarUnidade={trocarUnidade}
                      botoes={botoesDeCompra} resumo={resumoDaCompra}
                      saldo={saldoNaTela} conta={derivPronta ? (demoNaTela ? 'Demo' : 'Real') : null}
                      aoConectar={conta.login} conectando={conta.status === 'entrando'}
                      posicoes={minhas} aoEncerrar={encerrar} encerrando={vendendo} real={contaRealNaTela} aviso={aviso} />} />
                ) : (
                  <GraficoPro candles={candles} mode={mode} pipSize={pipSize} symbol={symbolCode ?? ''} symbolName={activeSymbol?.name ?? ''}
                    granularity={granularity} loading={loadingCandles} markers={marcadores} sessao={teeds.sessao} moeda={moeda}
                    sinalLiberado={sinalGF} key={sinalGF ? 'com-sinal' : 'sem-sinal'}
                    barraExtra={roteiroNaTela ? undefined : <SeletorDeGrafico valor={qualGrafico} aoTrocar={trocarGrafico} />} />
                )}
              </Suspense>
            </div>
          ) : (
            <PriceChart candles={candles} mode={mode} pipSize={pipSize} symbol={symbolCode ?? undefined}
              symbolName={activeSymbol?.name ?? ''} loading={loadingCandles}
              markers={marcadores} indicators={indicadores} moeda={moeda} />
          )}
        </main>

        <aside className="trade">
          {!derivPronta && (
            <DerivDesconectada compacto
              acao="Para comprar, conecte a sua conta da Deriv."
              entrando={conta.status === 'entrando'}
              onConectar={conta.login} />
          )}

          {naTelaMult ? (
            <>
              <BoletaMultiplicador
                cabecalho={<BoletaAtivo nome={activeSymbol ? nomeDoAtivo(activeSymbol.name) : ''} preco={tick?.quote ?? null} pipSize={pipSize}
                  direcao={direction} sintetico={sintetico} aberto={mercadoAberto} />}
                socket={conta.socket} simbolo={symbolCode} pipSize={pipSize} moeda={moeda}
                saldo={saldoNaTela} conta={derivPronta ? (demoNaTela ? 'demo' : 'real') : null}
                contaReal={contaRealNaTela} semDizerReal={rotulosNaTela}
                podeOperar={podeOperarMult} motivoBloqueio={podeOperarMult ? null : motivoBloqueio} admin={adminConfirmado}
                comprando={comprando === 'MULTUP' || comprando === 'MULTDOWN' ? comprando : null} aoComprar={executarMultiplicador} />
              {aviso && (
                <p role="status" aria-live="polite" className={`aviso ${aviso.tipo === 'ok' ? 'aviso-ok' : 'aviso-erro'}`}>{aviso.texto}{pedeDeposito(aviso.texto) && <> <a href={DERIV.deposito} target="_blank" rel="noopener noreferrer">Depositar na Deriv</a></>}</p>
              )}
              <section className="bl-posicoes" aria-label="Multiplicadores abertos">
                {minhas.length > 1 && (
                  <div className="bl-posicoes-cab">
                    <span>{minhas.length} multiplicadores abertos<small>Investido {dinheiro(investido, moeda)}</small></span>
                    <b className={resultadoAberto >= 0 ? 'ganho' : 'perda'}>{resultadoAberto >= 0 ? '+' : '−'}{dinheiro(Math.abs(resultadoAberto), moeda)}</b>
                  </div>
                )}
                {derivPronta && minhas.length === 0 && (
                  <div className="mpos-vazio">Os multiplicadores que você abrir aparecem aqui, com o resultado ao vivo. Não têm prazo: você fecha quando quiser.</div>
                )}
                {minhas.map((c) => (
                  <CartaoMultiplicador key={c.contractId} c={c} real={contaRealNaTela}
                    nomeAtivo={nomeDoAtivo(symbols.find((s) => s.symbol === c.symbol)?.name ?? c.symbol)}
                    fechando={vendendo === c.contractId} aoFechar={encerrar} aoMudarLimites={mudarLimitesMult} aoCancelar={cancelarMult} />
                ))}
              </section>
            </>
          ) : (
          <>
          <section className="bl" aria-label="Boleta de operação">
            {podeRoteiro && !menuAdminOculto && <ControleDaManual aoDefinirEntrada={(v) => { setStake(v); setStakeTexto(null) }} />}
            <BoletaAtivo nome={activeSymbol ? nomeDoAtivo(activeSymbol.name) : ''} preco={tick?.quote ?? null} pipSize={pipSize}
              direcao={direction} sintetico={sintetico} aberto={mercadoAberto} />
            <div className="bl-abas" role="tablist" aria-label="Tipo de operação">
              <button type="button" role="tab" aria-selected={modo === 'direcao'} className={modo === 'direcao' ? 'on' : ''} onClick={() => setModo('direcao')}>Comprar / Vender</button>
              {sintetico && <button type="button" role="tab" aria-selected={modo === 'digitos'} className={modo === 'digitos' ? 'on' : ''} onClick={() => setModo('digitos')}>Dígitos</button>}
            </div>
            <div className="bl-corpo">
              {/* texto enquanto digita: dá para apagar e escrever; aceita vírgula ou ponto, e o mínimo da Deriv vale ao sair do campo */}
              <MostradorValor stake={stake} texto={stakeTexto} moeda={moeda} alerta={acimaDoSaldo} saldo={saldoNaTela} conta={derivPronta ? (demoNaTela ? 'demo' : 'real') : null}
                aoMudarTexto={(t) => { setStakeTexto(t); const n = lerValor(t); if (n >= 0.35) setStake(n) }}
                aoMudar={(v) => { setStake(v); setStakeTexto(null) }}
                aoSair={() => { const n = lerValor(stakeTexto ?? ''); if (stakeTexto !== null) setStake(Math.max(0.35, Number.isFinite(n) ? Math.round(n * 100) / 100 : 0.35)); setStakeTexto(null) }} />
              {acimaDoSaldo && saldoNaTela !== null && (
                <p className="bl-alerta">
                  Valor maior que o seu saldo ({dinheiro(saldoNaTela, moeda)}). Diminua o valor ou{' '}
                  <a href={DERIV.deposito} target="_blank" rel="noopener noreferrer">deposite na Deriv</a>.
                </p>
              )}
              <i className="bl-sep" aria-hidden="true" />
              {modo === 'direcao' ? (
                <>
                  <MostradorDuracao duracao={duration} unidade={unidade} faixa={faixa}
                    disponiveis={{ t: !!limites.ticks, s: !!limites.segundos, m: !!limites.minutos }}
                    aoMudar={setDuration} aoTrocarUnidade={trocarUnidade} aoSair={() => setDuration(dentroDaFaixa)} />
                  {botoesDeCompra}
                  {resumoDaCompra}
                  <p className="bl-atalho">Atalhos: <kbd>Shift</kbd> <kbd>↑</kbd> Comprar · <kbd>Shift</kbd> <kbd>↓</kbd> Vender · <kbd>+</kbd> <kbd>−</kbd> valor</p>
                </>
              ) : (
                <DigitsPanel
                  symbol={symbolCode}
                  pipSize={pipSize}
                  stake={stake}
                  moeda={moeda}
                  podeOperar={podeOperar}
                  logado={conta.status === 'logado'}
                  comprando={!!comprando && comprando.startsWith('DIGIT')}
                  socket={conta.socket}
                  onComprar={comprarDigito}
                  onConectarDeriv={conta.login}
                  semDizerReal={conta.rotulosTrocados}
                  confirmando={confirmar}
                  onDesarmar={() => setConfirmar(null)}
                  motivoBloqueio={motivoBloqueio}
                />
              )}
            </div>
          </section>

          {aviso && (
            <p role="status" aria-live="polite"
              className={`aviso ${aviso.tipo === 'ok' ? 'aviso-ok' : 'aviso-erro'}`}>{aviso.texto}{pedeDeposito(aviso.texto) && <> <a href={DERIV.deposito} target="_blank" rel="noopener noreferrer">Depositar na Deriv</a></>}</p>
          )}

          <section className="bl-posicoes" aria-label="Posições abertas">
            {minhas.length > 1 && (
              <div className="bl-posicoes-cab">
                <span>{minhas.length} posições abertas<small>Investido {dinheiro(investido, moeda)}</small></span>
                <b className={resultadoAberto >= 0 ? 'ganho' : 'perda'}>{resultadoAberto >= 0 ? '+' : '−'}{dinheiro(Math.abs(resultadoAberto), moeda)}</b>
              </div>
            )}
            {derivPronta && minhas.length === 0 && (
              <div className="bl-posicoes-vazio">As entradas que você fizer aqui aparecem nesta lista, com o resultado ao vivo.</div>
            )}
            {minhas.map((c) => (
              <PositionCard key={c.contractId} contrato={c}
                nomeAtivo={nomeDoAtivo(symbols.find((s) => s.symbol === c.symbol)?.name ?? c.symbol)}
                onEncerrar={encerrar} real={contaRealNaTela} encerrando={vendendo === c.contractId} markup={adminConfirmado && mostrarColuna && !menuAdminOculto ? markupDaManual(c) : undefined} />
            ))}
          </section>

          {ultimasDeHoje.length > 0 && (
            <UltimasEntradas operacoes={ultimasDeHoje} markupDe={adminConfirmado && mostrarColuna && !menuAdminOculto ? markupDaManual : undefined}
              nomeDoAtivo={(simbolo) => nomeDoAtivo(symbols.find((s) => s.symbol === simbolo)?.name ?? simbolo)} />
          )}
          </>
          )}
        </aside>
      </div>
      )}
    </div>
  )
}

function IconeLua() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
    </svg>
  )
}

function IconeSol() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  )
}
