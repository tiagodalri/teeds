import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { observarTabelas } from '../core/rotulosDeTabela'
import { ChaveModoCeo } from './ChaveModoCeo'
import './admin-celular.css'
import { AdminSubplanos } from './plano/AdminSubplanos'
import './plano/meu-plano.css'

/* Revisão de 04/11/2026: o filtro de parceiro só aparece onde muda alguma coisa (as configurações
   valem para a plataforma inteira), e a chave do Modo CEO só onde há markup ou dinheiro na tela. */
const ABAS_SEM_PARCEIRO = ['funil', 'aulas', 'robos', 'planos', 'produtos', 'whatsapp', 'assessor', 'financeiro']
const ABAS_COM_MODO_CEO = ['visao', 'inteligencia', 'resultados', 'comissoes', 'estudo', 'movimentacoes', 'clientes', 'leads', 'parceiros']
import type { ReactNode } from 'react'
import type { SessaoTeeds } from '../core/teeds/conta'
import {
  atualizarAcessoCliente, clientesPorId, criarAcessoCliente, definirProdutoCliente, idsDoParceiro, listarClientesPagina, listarComissoes, listarContasDeriv, listarMetricasRobos,
  type OrdemClientes,
  listarPlanos, listarProdutos, listarProdutosClientes, salvarProduto,
  definirMarcaAdmin, ehMaster, marcaAdmin, REDE,
  type ClienteProdutoRegistro, type ClienteRegistro, type ComissaoDia, type ContaDerivRegistro, type MetricaRoboRegistro, type PaginaClientes, type PlanoRegistro, type ProdutoRegistro,
} from '../core/teeds/clientes'
import { RelatorioClientes } from './RelatorioClientes'
import { AdminEmails } from './AdminEmails'
import { AdminLeads } from './AdminLeads'
import { AdminPendentes } from './AdminPendentes'
import { AdminPlanos } from './AdminPlanos'
import { Movimentacoes } from './Movimentacoes'
import { AcessosAoVivo } from './admin/AcessosAoVivo'
import { Vendas } from './admin/Vendas'
import { CelulaDaOrigem, FiltrosDaBase, SEM_FILTRO_DE_ORIGEM, type FiltroDeOrigem } from './admin/OrigemDosClientes'
import { ContasTravadas } from './admin/ContasTravadas'
import { CompartilhamentoDeReceita } from './admin/CompartilhamentoDeReceita'
import { AdminAcessos } from './AdminAcessos'
import { AdminAulas } from './AdminAulas'
import { AdminRobos } from './AdminRobos'
import { AdminCentroDeEstudo } from './AdminCentroDeEstudo'
import { SeletorDePlataforma, opcoesDePlataforma } from './SeletorDePlataforma'
import { useMarcaEmFoco } from '../core/teeds/marcaEmFoco'
import { MARCAS } from '../marca/marcas'
import { MARCA, ehFamiliaGF, nomeCurtoDaIA } from '../marca'
import { IconeFechar } from './IconeFechar'
import { ExcluirCadastro } from './ExcluirCadastro'
import { Icone, type NomeIcone } from './Icone'
import { MenuDoAdmin, type GrupoDoMenu, type ItemDoMenu } from './MenuDoAdmin'
import { AdminParceiros } from './AdminParceiros'
import { souAdminGeral } from '../core/teeds/parceiro'
import { parceiroDoAdmin, rotuloDoParceiro, SO_DO_ADMIN_GERAL, useMeuPapel, useParceiroEmFoco, useParceirosDaMarca } from '../core/teeds/parceiroEmFoco'
import { PerfilCliente, haQuantoTempo } from './FichaCliente'
import { horasLegiveis } from '../core/teeds/insights'
import { AdminSuporte } from './suporte/AdminSuporte'
import { aguardandoEquipe } from '../core/teeds/suporte'
import { pedirCentral } from '../core/live/treino'
import { hojeISO, orgDoBanco } from '../core/teeds/organizacao'
import { funilDoBanco } from '../core/teeds/funil'
import { SERVIDOR, SUPABASE } from '../core/teeds/config'
import { NomeDoRobo } from './NomeDoRobo'
import { abaPedida } from '../core/teeds/stories'
import { finDoBanco } from '../core/teeds/financeiro'
import './admin-base-clientes.css'
import './admin-topo.css'
import { assessorNoAdm } from '../core/teeds/assessorWhatsapp'
const FichaNova = lazy(() => import('./fichaNova/FichaNova').then((m) => ({ default: m.FichaNova })))
const AdminNotificacoes = lazy(() => import('./notificacoes/AdminNotificacoes').then((m) => ({ default: m.AdminNotificacoes })))
const AdminAssessor = lazy(() => import('./assessor/AdminAssessor').then((m) => ({ default: m.AdminAssessor })))
const CentralWhatsApp = lazy(() => import('./whatsapp/CentralWhatsApp').then((m) => ({ default: m.CentralWhatsApp })))
const SuporteNaCentral = lazy(() => import('./suporte/SuporteNaCentral').then((m) => ({ default: m.SuporteNaCentral })))
const AdminAnuncios = lazy(() => import('./anuncios/AdminAnuncios').then((m) => ({ default: m.AdminAnuncios })))
const PsicologiaDoAluno = lazy(() => import('./admin/psicologia/PsicologiaDoAluno').then((m) => ({ default: m.PsicologiaDoAluno })))
const VisaoGeralPainel = lazy(() => import('./admin/VisaoGeralPainel').then((m) => ({ default: m.VisaoGeralPainel })))
const AdminLancamento = lazy(() => import('./lancamento/AdminLancamento').then((m) => ({ default: m.AdminLancamento })))
const AdminTransmissao = lazy(() => import('./lancamento/AdminTransmissao').then((m) => ({ default: m.AdminTransmissao })))
/** A tela Live de lançamento (Admin › Lançamento e contato). Inativa desde 18/11/2026, a pedido do Tiago; o código continua. */
const LIVE_DE_LANCAMENTO_ATIVA = false
const LiberarAcessoGeral = lazy(() => import('./lancamento/LiberarAcessoGeral').then((m) => ({ default: m.LiberarAcessoGeral })))
const Organizacao = lazy(() => import('./organizacao/Organizacao').then((m) => ({ default: m.Organizacao })))
// 30/11/2026: o editor de funis (Miro/n8n da casa), Administração > Funil
const EditorDeFunil = lazy(() => import('./funil/EditorDeFunil').then((m) => ({ default: m.EditorDeFunil })))
const FinanceiroPainel = lazy(() => import('./financeiro/FinanceiroPainel').then((m) => ({ default: m.FinanceiroPainel })))
const AdminStories = lazy(() => import('./stories/AdminStories').then((m) => ({ default: m.AdminStories })))

type Aba = 'funil' | 'psicologia' | 'assessor' | 'financeiro' | 'vendas' | 'travadas' | 'receita' | 'online' | 'anuncios' | 'notificacoes' | 'stories' | 'whatsapp' | 'lancamento' | 'transmissao' | 'organizacao' | 'suporte' | 'emails' | 'estudo' | 'visao' | 'inteligencia' | 'leads' | 'clientes' | 'resultados' | 'movimentacoes' | 'acessos' | 'aulas' | 'planos' | 'produtos' | 'comissoes' | 'robos' | 'parceiros'
const slug = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
const data = (iso?: string | null) => iso ? new Date(iso).toLocaleDateString('pt-BR') : 'Sem vencimento'
/* Na lista, "02/10/2026" responde pouco: o atendimento quer saber a que
   HORAS a pessoa esteve aqui, para cruzar com o que ela está relatando. */
const dataHora = (iso?: string | null) => iso
  ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  : '—'
const dataInput = (iso?: string | null) => iso ? iso.slice(0, 10) : ''
const expirou = (c: ClienteRegistro) => !!c.acessoExpiraEm && Date.parse(c.acessoExpiraEm) < Date.now()
const status = (c: ClienteRegistro) => expirou(c) && c.statusAcesso === 'ativo' ? 'expirado' : c.statusAcesso
/** Quantos clientes cabem numa página da aba Clientes. */
const POR_PAGINA = 50
/**
 * Abas que só existem dentro de uma plataforma.
 *
 * Criar acesso, trocar o vídeo de uma aula, ligar um robô, mexer em plano ou
 * produto: tudo isso acontece em UMA marca, com o e-mail, o catálogo e os
 * robôs dela. Na visão da rede não há a quem aplicar — então a aba pede a
 * plataforma em vez de fingir que soma.
 */
const PRECISA_DE_UMA: Aba[] = ['financeiro', 'acessos', 'aulas', 'robos', 'planos', 'produtos', 'emails', 'leads', 'parceiros']
/** O que a tela mostra enquanto a primeira página não chegou. */
const PAGINA_VAZIA: PaginaClientes = { total: 0, ativos: 0, expirados: 0, vencendo: 0, ativos24h: 0, acessaram: 0, filtrados: 0, porPlano: {}, pagina: [] }
/*
  A categoria é gravada como chave ("robo", "sala") e a tela a mostrava crua,
  com um `text-transform: capitalize` por cima: "Robo", sem acento. Os nomes
  aqui são os mesmos do seletor do editor de produto.
*/
const CATEGORIAS: Record<string, string> = { robo: 'Robô', mentoria: 'Mentoria', ferramenta: 'Ferramenta', indicador: 'Indicador', sala: 'Sala de sinais' }
const categoriaLegivel = (c: string) => CATEGORIAS[c] ?? (c.charAt(0).toUpperCase() + c.slice(1))
/** Número no formato brasileiro (vírgula decimal): "12,50", nunca "12.50". */
const dec = (v: number, casas = 2) => v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })
const moeda = (centavos: number | null) => centavos == null ? 'Grátis' : (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
/** "agora", "há 3 min", "há 2 h" — para dizer de quando é uma leitura. */
const haQuanto = (ms: number) => { const m = Math.round((Date.now() - ms) / 60000); return m < 1 ? 'agora' : m < 60 ? `há ${m} min` : m < 1440 ? `há ${Math.round(m / 60)} h` : `há ${Math.round(m / 1440)} d` }

export function AdminPanel({ sessao, comissoes, onNavigate, mostrarMarkup = false, onMostrarMarkup, abrirSuporte = 0, nomeDaEquipe = '' }: { sessao: SessaoTeeds; comissoes?: ReactNode; onNavigate: (pagina: 'monitoramento' | 'insights' | 'aovivo') => void; mostrarMarkup?: boolean; onMostrarMarkup?: (valor: boolean) => void; abrirSuporte?: number; nomeDaEquipe?: string }) {
  // a bolinha Publicar e o "Ver métricas" dos Stories pedem a aba deles (core/teeds/stories.ts)
  const [aba, setAba] = useState<Aba>(() => (MARCA.stories && abaPedida() === 'stories' ? 'stories' : abrirSuporte && MARCA.suporte ? 'suporte' : 'visao'))
  // Organização: a central da equipe; o contador do menu mostra as minhas tarefas atrasadas ou para hoje
  const orgApi = useMemo(() => orgDoBanco(sessao), [sessao.token]) // eslint-disable-line react-hooks/exhaustive-deps
  const funilApi = useMemo(() => funilDoBanco(sessao), [sessao.token]) // eslint-disable-line react-hooks/exhaustive-deps
  const [minhasPendentes, setMinhasPendentes] = useState(0)
  // Parceiros de divulgação e excluir cadastro: só do admin geral (o banco confere de novo)
  const [souGeral, setSouGeral] = useState(false)
  useEffect(() => { void souAdminGeral(sessao).then(setSouGeral) }, [sessao.token]) // eslint-disable-line react-hooks/exhaustive-deps
  /* Financeiro (11/11/2026): o item aparece para o admin geral e para quem recebeu a senha do financeiro;
     o resto da trava (senha individual, token, políticas) mora no banco e em FinanceiroPainel. */
  const [veFinanceiro, setVeFinanceiro] = useState(false)
  useEffect(() => { void finDoBanco(sessao, MARCA.id).meuAcesso().then((a) => setVeFinanceiro(!!a.geral || (!!a.tem && a.ativo !== false))).catch(() => undefined) }, [sessao.token]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let vivo = true
    const contar = () => fetch(`${SUPABASE.url}/rest/v1/org_tarefas?marca=eq.${MARCA.id}&responsaveis=cs.%7B${sessao.usuario.id}%7D&status=neq.feito&prazo=lte.${hojeISO()}&select=id`, {
      headers: { apikey: SUPABASE.anonKey, Authorization: `Bearer ${sessao.token}` },
    }).then((r) => (r.ok ? r.json() : [])).then((l: unknown[]) => { if (vivo) setMinhasPendentes(Array.isArray(l) ? l.length : 0) }).catch(() => undefined)
    void contar()
    const t = window.setInterval(contar, 120_000)
    return () => { vivo = false; window.clearInterval(t) }
  }, [sessao.token, sessao.usuario.id, aba])
  // o botão flutuante do suporte pede a caixa de entrada (20/10/2026)
  useEffect(() => { if (abrirSuporte && MARCA.suporte) setAba('suporte') }, [abrirSuporte])
  /* No celular, a Administração como app nativo (10/12/2026, Tiago: "o menu de adm tá meio confuso... os
     botões pra clicar e ir arrastando pro lado"): abre na lista de opções em grupos, cada opção abre em tela
     cheia com "‹ Administração" para voltar. `naLista` só vale no celular (admin-celular.css); no computador
     o menu lateral e a aba ficam juntos, como sempre. Quem chega por um atalho (suporte, stories, uma
     conversa do WhatsApp) cai direto na aba pedida. */
  const [naLista, setNaLista] = useState(() => !(MARCA.stories && abaPedida() === 'stories') && !(abrirSuporte && MARCA.suporte))
  // trocar de aba por outro caminho (um atalho dentro de outra aba) abre a aba (a comparação aguenta o efeito rodar duas vezes)
  const abaAnterior = useRef(aba)
  useEffect(() => { if (abaAnterior.current !== aba) { abaAnterior.current = aba; setNaLista(false) } }, [aba])
  useEffect(() => { if (abrirSuporte && MARCA.suporte) setNaLista(false) }, [abrirSuporte])
  const irParaLista = () => { setNaLista(true); window.scrollTo({ top: 0, behavior: 'instant' }) }
  /*
    A ABA ATIVA SEMPRE À VISTA (09/10/2026). No celular a barra de abas vira
    uma fila horizontal que rola, e quem estava em "Clientes" via "Visão geral"
    e "Centro de estudo" na barra, sem saber onde estava. Ao trocar de aba, a
    fila rola até a aba ativa. Só age quando a barra de fato rola de lado:
    no computador ela é a coluna lateral, e isto não faz nada.
  */
  const navAbas = useRef<HTMLElement | null>(null)
  // As tabelas viram cartões no celular; o rótulo de cada campo vem do
  // cabeçalho da própria tabela (ver core/rotulosDeTabela.ts).
  const mainAdmin = useRef<HTMLElement | null>(null)
  useEffect(() => (mainAdmin.current ? observarTabelas(mainAdmin.current) : undefined), [])
  useEffect(() => {
    const nav = navAbas.current
    if (!nav || nav.scrollWidth <= nav.clientWidth + 1) return
    const ativa = nav.querySelector<HTMLElement>('button.on')
    if (!ativa) return
    const alvo = ativa.offsetLeft - (nav.clientWidth - ativa.offsetWidth) / 2
    nav.scrollTo({ left: Math.max(0, alvo), behavior: 'smooth' })
  }, [aba])
  // Qual plataforma este painel está administrando (só a master troca).
  /*
    A plataforma que este painel administra (só a master troca).

    Cada tela de dentro busca os próprios dados quando monta. Sem trocar a
    chave delas, mudar a plataforma no topo trocava o filtro das consultas
    novas mas deixava na tela o que já tinha sido carregado da outra — foi
    assim que os depósitos da OMNI apareceram no painel da Teeds
    (30/09/2026). Com `key={marcaFoco}` cada uma renasce e busca de novo.
  */
  const [marcaFoco, trocarMarcaFoco] = useMarcaEmFoco()
  /** A plataforma onde as ações acontecem: a do seletor; na visão da rede, a do site. */
  const marcaDeTrabalho = marcaFoco === REDE ? MARCA.id : marcaFoco
  // a conexão do financeiro com a plataforma em foco (uma por plataforma: os efeitos do painel dependem dela)
  const finApi = useMemo(() => finDoBanco(sessao, marcaDeTrabalho), [sessao.token, marcaDeTrabalho]) // eslint-disable-line react-hooks/exhaustive-deps
  // parceiro de divulgação em foco (27/10/2026): só o admin geral recebe a lista; filtra a aba Clientes
  const parceirosDoFoco = useParceirosDaMarca(sessao, marcaFoco)
  const [parceiroFoco, trocarParceiroFoco] = useParceiroEmFoco()
  /* Admin do parceiro (27/10/2026): Naor só vê o /n, Victor só o /v. O banco
     já devolve só o que é dele; aqui somem as abas que mexem na plataforma
     inteira (e-mails, aulas, I.A., planos, produtos, comissões, estudo). */
  const papel = useMeuPapel(sessao, MARCA.id)
  const doParceiro = !!papel && !papel.geral && !!papel.parceiro
  /* Acesso total (05/11/2026, Tiago: "ele precisa ter acesso completo ao painel de administrador assim
     como eu... só não vai ver as informações do Victor"): o admin do parceiro marcado no banco
     (administradores.acesso_total) usa todas as abas; o banco força o parceiro dele em cada leitura. */
  const restrito = doParceiro && !papel?.total
  const pleno = souGeral || (doParceiro && !!papel?.total)
  /* 22/12/2026 (Tiago: "tudo que for pertinente ao Naor... funil, tudo, ele precisa ter acesso pelo perfil dele"): quem cuida de
     um parceiro só recebe a lista vazia de useParceirosDaMarca; sem ela o Funil não sabia que era o /n (números, e-mails, campanhas)
     e mostrava os funis de todos. Aqui ele recebe o próprio parceiro. */
  const parceirosDoFunil = useMemo(() => (parceirosDoFoco.length || !doParceiro || !papel?.parceiro ? parceirosDoFoco
    : [{ codigo: papel.parceiro, nome: papel.nomeDoParceiro || papel.parceiro }]), [parceirosDoFoco, doParceiro, papel?.parceiro, papel?.nomeDoParceiro])
  /*
    17/11/2026 (Tiago: "o Victor precisa ver a somatória também, além de ver individual por projeto"):
    o admin do parceiro que vê mais de um ganha o "Todos" na Visão geral, e ela abre nele. As outras abas
    continuam por parceiro: ao sair da Visão geral com "Todos", o foco volta para o parceiro dele.
  */
  const veVarios = doParceiro && (papel?.ve.length ?? 0) > 1
  const abaDoTodos = useRef<string | null>(null)
  useEffect(() => {
    if (!veVarios || !papel) return
    if (aba === 'visao' && abaDoTodos.current !== 'visao') trocarParceiroFoco('todos')
    else if (aba !== 'visao' && parceiroFoco === 'todos') trocarParceiroFoco(papel.ve[0])
    abaDoTodos.current = aba
  }, [aba, veVarios, papel, parceiroFoco]) // eslint-disable-line react-hooks/exhaustive-deps
  // trocar o parceiro em foco refaz as leituras (o filtro vale no banco)
  const chaveDoFoco = `${marcaFoco}:${parceiroFoco}`
  const focoAnterior = useRef(parceiroFoco)
  // (a lista de clientes já segue o parceiro no efeito dela: aqui só o resto, sem pedir a lista duas vezes)
  useEffect(() => { if (focoAnterior.current !== parceiroFoco) { focoAnterior.current = parceiroFoco; void carregar() } }, [parceiroFoco]) // eslint-disable-line react-hooks/exhaustive-deps
  /* A aba Anúncios escolhe a conta pelo mesmo filtro Parceiro do topo (04/11/2026): ela avisa qual conta
     está aberta e quais parceiros têm conta; o topo mostra só esses, marcando a aberta. */
  const [contaAnuncio, setContaAnuncio] = useState<{ conta: string; codigos: string[] } | null>(null)
  const aoTrocarContaAnuncio = useCallback((conta: string, codigos: string[]) => setContaAnuncio({ conta, codigos }), [])
  // o "Atualizar" do topo é o mesmo em toda aba; em Anúncios ele atualiza os anúncios (04/11/2026)
  const [pedidoAnuncios, setPedidoAnuncios] = useState(0)
  // o Atualizar do topo também relê Acessos ao vivo (10/11/2026: um botão só na tela)
  const [pedidoAcessos, setPedidoAcessos] = useState(0)
  const [carregandoAnuncios, setCarregandoAnuncios] = useState(false)
  useEffect(() => { if (restrito && (SO_DO_ADMIN_GERAL as readonly string[]).includes(aba)) setAba('visao') }, [restrito, aba])
  // a Psicologia do aluno só existe na GlobalFly: trocar de plataforma com ela aberta volta para a Visão geral
  useEffect(() => { if (aba === 'psicologia' && marcaFoco !== 'globalfly') setAba('visao') }, [aba, marcaFoco])
  const [lista, setLista] = useState<PaginaClientes>(PAGINA_VAZIA)
  const [recentes, setRecentes] = useState<ClienteRegistro[]>([])
  const [topo, setTopo] = useState<Array<{ cliente: ClienteRegistro; comissao: number; operacoes: number }>>([])
  const [buscando, setBuscando] = useState(true)
  const [versao, setVersao] = useState(0)
  const [planos, setPlanos] = useState<PlanoRegistro[]>([])
  const [produtos, setProdutos] = useState<ProdutoRegistro[]>([])
  const [liberacoes, setLiberacoes] = useState<ClienteProdutoRegistro[]>([])
  const [contas, setContas] = useState<ContaDerivRegistro[]>([])
  const [movimento, setMovimento] = useState<ComissaoDia[]>([])
  const [metricasRobos, setMetricasRobos] = useState<MetricaRoboRegistro[]>([])
  const [busca, setBusca] = useState('')
  const [filtro, setFiltro] = useState('todos')
  const [pagina, setPagina] = useState(0)
  const [ordem, setOrdem] = useState<OrdemClientes>('cadastro')
  // 11/12/2026: de onde vieram os clientes (canal, campanha, anúncio, filtro inteligente e período do cadastro)
  const [origemFiltro, setOrigemFiltro] = useState<FiltroDeOrigem>(SEM_FILTRO_DE_ORIGEM)
  const mudarOrigem = (f: Partial<FiltroDeOrigem>) => { setOrigemFiltro((a) => ({ ...a, ...f })); setPagina(0) }
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [sucesso, setSucesso] = useState<string | null>(null)
  const [cliente, setCliente] = useState<ClienteRegistro | null>(null)
  const [excluindo, setExcluindo] = useState(false)
  const [clienteForm, setClienteForm] = useState<{ planoId: string; status: string; expira: string; observacoes: string; categoria: 'silver' | 'gold' | 'black' | 'prestige' }>({ planoId: 'essencial', status: 'ativo', expira: '', observacoes: '', categoria: 'gold' })
  const [extras, setExtras] = useState<Set<string>>(new Set())
  const [novo, setNovo] = useState({ nome: '', email: '', telefone: '', cpf: '', senha: '', planoId: 'essencial', expira: '', stark: false })
  const [produtoForm, setProdutoForm] = useState<ProdutoRegistro | null>(null)
  const [salvando, setSalvando] = useState(false)

  // Parceiro em foco (/n, /v, direto): as somas da conta (markup, operações, saldos) ficam só com
  // os clientes do parceiro, como a contagem de clientes (28/10/2026, Tiago: "as infos não estão
  // sendo atualizadas"). Sem isto, o markup do próprio admin aparecia em qualquer filtro.
  const parceiroAtivo = parceirosDoFoco.length ? parceiroFoco : ''
  const idsDoFoco = useRef<Set<string> | null>(null)
  const soDoFoco = <T extends { userId: string }>(l: T[]) => idsDoFoco.current ? l.filter((x) => idsDoFoco.current!.has(x.userId)) : l
  /* 04/11/2026 (Tiago: "esse filtro não está respondendo"): cada leitura tem número. Trocar Todos → Naor →
     Victor rápido não deixa a resposta do Naor, que chega depois, pintar a tela do Victor. E o desempenho
     por robô (operacoes_robos de 90 dias, até 6 s) vem à parte: o botão não fica preso em "Atualizando…". */
  const leitura = useRef(0)
  const carregar = async () => {
    const n = ++leitura.current
    setCarregando(true); setErro(null)
    try {
      const [p, pr, l, co, m, rec, ids] = await Promise.all([listarPlanos(sessao), listarProdutos(sessao), listarProdutosClientes(sessao), listarContasDeriv(sessao), listarComissoes(sessao, 90), listarClientesPagina(sessao, { limite: 5, parceiro: parceiroAtivo }), parceiroAtivo ? idsDoParceiro(sessao, parceiroAtivo) : Promise.resolve(null)])
      if (leitura.current !== n) return
      idsDoFoco.current = ids
      setPlanos(p); setProdutos(pr); setLiberacoes(l); setContas(soDoFoco(co)); setMovimento(soDoFoco(m)); setRecentes(rec.pagina)
    } catch (e) { if (leitura.current === n) setErro((e as Error).message) } finally { if (leitura.current === n) setCarregando(false) }
  }
  /* O desempenho por robô (operacoes_robos de 90 dias, 3 s em média) só aparece na aba Inteligência.
     04/11/2026: ele rodava a cada abertura do painel e a cada troca de parceiro, mesmo sem ninguém olhar,
     e junto com o resto lotou as conexões do banco (o login travou de 10:50 às 11:11). Agora só lê com a
     aba aberta, uma vez por plataforma e parceiro (e de novo no "Atualizar"). */
  const robosLidos = useRef('')
  useEffect(() => {
    if (aba !== 'inteligencia') return
    const chave = `${chaveDoFoco}:${versao}`
    if (robosLidos.current === chave) return
    robosLidos.current = chave
    listarMetricasRobos(sessao, 90).then((mr) => { if (robosLidos.current === chave) setMetricasRobos(mr) }).catch(() => { robosLidos.current = '' })
  }, [aba, chaveDoFoco, versao]) // eslint-disable-line react-hooks/exhaustive-deps
  /** Recarrega tudo, inclusive a página de clientes — depois de salvar algo. */
  const recarregar = async () => { setVersao((v) => v + 1); await carregar() }
  useEffect(() => { void carregar() }, [sessao.usuario.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // A lista de clientes vem do banco já buscada, filtrada e paginada: 50 fichas
  // por vez em vez das 11 mil da base. Digitar espera 300 ms para não disparar
  // uma consulta por letra.
  useEffect(() => {
    let vivo = true
    const espera = setTimeout(() => {
      setBuscando(true)
      listarClientesPagina(sessao, { busca, status: filtro, ordem, limite: POR_PAGINA, deslocamento: pagina * POR_PAGINA, parceiro: parceirosDoFoco.length ? parceiroFoco : '', ...origemFiltro })
        .then((r) => { if (vivo) setLista(r) })
        .catch((e) => { if (vivo) setErro((e as Error).message) })
        .finally(() => { if (vivo) setBuscando(false) })
    }, busca ? 300 : 0)
    return () => { vivo = false; clearTimeout(espera) }
  }, [sessao.usuario.id, busca, filtro, ordem, pagina, versao, parceiroFoco, parceirosDoFoco.length, origemFiltro]) // eslint-disable-line react-hooks/exhaustive-deps
  /** A lista inteira do filtro atual (todas as páginas, 500 por vez), para a planilha e os telefones. */
  const listaDoFiltro = async () => {
    const todos: typeof lista.pagina = []
    for (let i = 0; i < 40; i++) {
      const r = await listarClientesPagina(sessao, { busca, status: filtro, ordem, limite: 500, deslocamento: i * 500, parceiro: parceirosDoFoco.length ? parceiroFoco : '', ...origemFiltro })
      todos.push(...r.pagina)
      if (r.pagina.length < 500 || todos.length >= r.filtrados) break
    }
    return todos
  }

  // O ranking soma o movimento dos 90 dias e pede ao banco só as fichas dos
  // sete primeiros — nome e e-mail de sete pessoas, não da base inteira.
  useEffect(() => {
    const soma = new Map<string, { comissao: number; operacoes: number }>()
    for (const m of movimento) {
      const x = soma.get(m.userId) ?? { comissao: 0, operacoes: 0 }
      if (!m.demo) x.comissao += m.comissao
      x.operacoes += m.operacoes
      soma.set(m.userId, x)
    }
    const sete = [...soma.entries()].sort((a, b) => b[1].comissao - a[1].comissao).slice(0, 7)
    if (!sete.length) { setTopo([]); return }
    let vivo = true
    clientesPorId(sessao, sete.map(([id]) => id)).then((fichas) => {
      if (!vivo) return
      const porId = new Map(fichas.map((f) => [f.userId, f]))
      setTopo(sete.flatMap(([id, x]) => { const c = porId.get(id); return c ? [{ cliente: c, comissao: x.comissao, operacoes: x.operacoes }] : [] }))
    }).catch(() => {})
    return () => { vivo = false }
  }, [movimento]) // eslint-disable-line react-hooks/exhaustive-deps
  // O servidor refresca o saldo das contas reais a cada poucos minutos; a tela acompanha sem precisar de F5.
  useEffect(() => {
    const id = setInterval(() => { if (!document.hidden) listarContasDeriv(sessao).then((c) => setContas(soDoFoco(c))).catch(() => {}) }, 60_000)
    return () => clearInterval(id)
  }, [sessao.usuario.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Os números do topo precisam olhar a base inteira, então quem os calcula é
  // o banco. "Ativos em 24h" conta só quem já entrou de verdade: a ficha nasce
  // com "visto agora", e sem esse corte cada conta criada (as 11 mil
  // importadas em 11/09, por exemplo) apareceria como ativa no dia do cadastro.
  const { total: totalClientes, ativos, expirados, vencendo, ativos24h } = lista
  // A mesma conta Deriv pode estar ligada a dois cadastros: conta uma vez só, pela leitura mais recente.
  const contasReais = useMemo(() => {
    const m = new Map<string, ContaDerivRegistro>()
    for (const c of contas) {
      if (c.tipo === 'demo') continue
      const j = m.get(c.contaId)
      if (!j || Date.parse(c.vistaEm) > Date.parse(j.vistaEm)) m.set(c.contaId, c)
    }
    return [...m.values()]
  }, [contas])
  const saldoReal = contasReais.reduce((s,c)=>s+(c.saldo??0),0)
  const saldoVistoEm = contasReais.reduce((t,c)=>Math.max(t, Date.parse(c.vistaEm) || 0), 0)
  const markup90 = movimento.filter(m=>!m.demo).reduce((s,m)=>s+m.comissao,0)
  const operacoes90 = movimento.reduce((s,m)=>s+m.operacoes,0)
  const clienteInfo = (id:string) => ({ contas: contas.filter(c=>c.userId===id), movimento: movimento.filter(m=>m.userId===id), extras: liberacoes.filter(x=>x.userId===id&&x.ativo) })
  const planosDist = planos.map(p=>({nome:p.nome,total:lista.porPlano[p.id] ?? 0})).filter(p=>p.total)
  const maxPlano = Math.max(1,...planosDist.map(p=>p.total))
  const porRobo = metricasRobos.map((r) => ({ id:r.roboId, nome:r.roboNome, ...r }))
  // Busca ou filtro novo volta para a primeira página: ficar na 40 de um
  // resultado que agora tem 2 páginas mostraria uma tela vazia.
  /* A ordem NÃO entra aqui: `ordenarPor` já zera a página no mesmo clique.
     Quando entrava, trocar a ordem estando na página 3 disparava DUAS
     consultas — primeiro a página 3 na ordem nova, depois a página 1 — e a
     primeira era jogada fora. O clique custava o dobro do tempo. */
  useEffect(() => { setPagina(0) }, [busca, filtro])

  /*
    Um clique no cabeçalho ordena por aquela coluna; o clique seguinte na
    MESMA coluna inverte. Datas e saldo começam do maior, que é o que se
    quer ver primeiro em "último acesso" e "maior saldo"; nome, status e
    plano começam de A, que é como se lê uma lista de palavras.
  */
  const COMECA_DESC = new Set(['cadastro', 'acesso', 'saldo', 'markup'])
  const ordenarPor = (coluna: string) => {
    const primeira = coluna as OrdemClientes
    const invertida = `${coluna}${COMECA_DESC.has(coluna) ? '-asc' : '-desc'}` as OrdemClientes
    setOrdem(ordem === primeira ? invertida : primeira)
    setPagina(0)
  }
  /** A setinha do cabeçalho: cheia na coluna ativa, apagada nas outras. */
  const seta = (coluna: string) => {
    if (ordem === coluna) return COMECA_DESC.has(coluna) ? '↓' : '↑'
    if (ordem === `${coluna}-asc`) return '↑'
    if (ordem === `${coluna}-desc`) return '↓'
    return ''
  }
  const colunaAtiva = (coluna: string) => ordem === coluna || ordem.startsWith(`${coluna}-`)
  const naPagina = lista.pagina
  const totalPaginas = Math.max(1, Math.ceil(lista.filtrados / POR_PAGINA))
  const inteiro = (n: number) => n.toLocaleString('pt-BR')
  const paginacao = lista.filtrados > POR_PAGINA && <div className="adm-paginas"><span>{inteiro(pagina * POR_PAGINA + 1)}–{inteiro(Math.min(lista.filtrados, pagina * POR_PAGINA + naPagina.length))} de {inteiro(lista.filtrados)} clientes</span><div><button onClick={() => setPagina(0)} disabled={pagina === 0}>« Primeira</button><button onClick={() => setPagina(pagina - 1)} disabled={pagina === 0}>‹ Anterior</button><b>Página {inteiro(pagina + 1)} de {inteiro(totalPaginas)}</b><button onClick={() => setPagina(pagina + 1)} disabled={pagina >= totalPaginas - 1}>Próxima ›</button><button onClick={() => setPagina(totalPaginas - 1)} disabled={pagina >= totalPaginas - 1}>Última »</button></div></div>

  // O que o painel está olhando agora, em uma palavra — e o que fazer quando muda.
  const naRede = marcaFoco === REDE
  const [filaSuporte, setFilaSuporte] = useState(0)
  useEffect(() => {
    if (!MARCA.suporte || naRede) { setFilaSuporte(0); return }
    let vivo = true
    const ver = () => aguardandoEquipe(sessao, marcaFoco).then((n) => vivo && setFilaSuporte(n)).catch(() => undefined)
    ver()
    // aba escondida não pergunta (04/11/2026, o banco lotou com as perguntas repetidas)
    const t = window.setInterval(() => { if (!document.hidden) ver() }, 30_000)
    return () => { vivo = false; window.clearInterval(t) }
  }, [marcaFoco, naRede]) // eslint-disable-line react-hooks/exhaustive-deps
  // "Conversar no WhatsApp" na ficha do cliente (05/11/2026): fecha a ficha e abre a conversa
  const [pedidoWpp, setPedidoWpp] = useState<{ numero: string; nome: string; vez: number } | null>(null)
  const [vistaAssessor, setVistaAssessor] = useState<'conversas' | 'conexao'>('conexao')
  useEffect(() => {
    const f = (e: Event) => {
      const d = (e as CustomEvent<{ numero: string; nome: string }>).detail
      if (!d?.numero) return
      setCliente(null); setAba('whatsapp'); setPedidoWpp({ numero: d.numero, nome: d.nome, vez: Date.now() })
    }
    window.addEventListener('whatsapp:conversar', f); return () => window.removeEventListener('whatsapp:conversar', f)
  }, [])
  // conversas do WhatsApp esperando resposta (05/11/2026): o selo verde no menu, como no aplicativo
  // 25/11/2026: conversas do Assessor com mensagem não lida (o número no menu, como o do WhatsApp)
  const [filaAssessor, setFilaAssessor] = useState(0)
  useEffect(() => {
    if (marcaFoco !== 'globalfly' || naRede || !assessorNoAdm(sessao.usuario.email)) { setFilaAssessor(0); return }
    let vivo = true
    const ver = () => fetch(`${SERVIDOR.url}/api/admin/assessor/conversas`, { headers: { Authorization: `Bearer ${sessao.token}` } })
      .then((r) => (r.ok ? r.json() : { conversas: [] })).then((d) => vivo && setFilaAssessor((d?.conversas ?? []).filter((c: { naoLidas: number; situacao: string }) => c.naoLidas > 0 && c.situacao === 'aberta').length)).catch(() => undefined)
    ver()
    const t = window.setInterval(() => { if (!document.hidden) ver() }, 45_000)
    return () => { vivo = false; window.clearInterval(t) }
  }, [marcaFoco, naRede]) // eslint-disable-line react-hooks/exhaustive-deps
  const [filaWhatsApp, setFilaWhatsApp] = useState(0)
  useEffect(() => {
    if (marcaFoco !== 'globalfly' || naRede) { setFilaWhatsApp(0); return }
    let vivo = true
    const ver = () => fetch(`${SUPABASE.url}/rest/v1/whatsapp_contatos?marca=eq.globalfly&nao_lidas=gt.0&situacao=eq.aberta&select=id&limit=99`, { headers: { apikey: SUPABASE.anonKey, Authorization: `Bearer ${sessao.token}` } })
      .then((r) => (r.ok ? r.json() : [])).then((l) => vivo && setFilaWhatsApp(Array.isArray(l) ? l.length : 0)).catch(() => undefined)
    ver()
    const t = window.setInterval(() => { if (!document.hidden) ver() }, 45_000)
    return () => { vivo = false; window.clearInterval(t) }
  }, [marcaFoco, naRede]) // eslint-disable-line react-hooks/exhaustive-deps
  const nomeDoFoco = naRede ? 'Rede' : (MARCAS[marcaFoco]?.prosa ?? marcaFoco)
  const opcoes = opcoesDePlataforma(ehMaster(), MARCA.id)
  const trocarPlataforma = (id: string) => {
    trocarMarcaFoco(id)
    setPagina(0)
    // Nas abas que só existem dentro de uma plataforma, a rede não tem o que
    // mostrar: volta para a visão geral em vez de deixar a tela pedindo.
    if (id === REDE && PRECISA_DE_UMA.includes(aba)) setAba('visao')
    void recarregar()
  }
  const pedirPlataforma = (
    <section className="admin-card adm-pede-marca">
      <div>
        <span className="rot">Escolha uma plataforma</span>
        <h3>Isto acontece dentro de uma marca</h3>
        <p>
          Criar acesso, trocar o vídeo de uma aula, ligar um robô ou mexer no catálogo tem um dono:
          o cliente entra por um endereço, recebe o e-mail de uma marca e opera pelos robôs dela.
          A visão da rede soma o que já aconteceu; para <b>mexer</b>, escolha onde.
        </p>
      </div>
      <div className="adm-pede-marca-botoes">
        {opcoes.filter((o) => o.id !== REDE).map((o) => (
          <button key={o.id} type="button" onClick={() => trocarPlataforma(o.id)}>
            <b>{o.nome}</b><small>{o.papel}</small>
          </button>
        ))}
      </div>
    </section>
  )

  const abrirCliente = (c: ClienteRegistro) => {
    setCliente(c); setExcluindo(false); setClienteForm({ planoId: c.planoId, status: status(c), expira: dataInput(c.acessoExpiraEm), observacoes: c.observacoes ?? '', categoria: c.categoria ?? 'gold' })
    setExtras(new Set(liberacoes.filter((x) => x.userId === c.userId && x.ativo).map((x) => x.produtoId)))
  }
  const salvarCliente = async () => {
    if (!cliente) return
    setSalvando(true); setErro(null)
    try {
      await atualizarAcessoCliente(sessao, cliente.userId, { planoId: clienteForm.planoId, statusAcesso: clienteForm.status as ClienteRegistro['statusAcesso'], acessoExpiraEm: clienteForm.expira ? new Date(`${clienteForm.expira}T23:59:59`).toISOString() : null, observacoes: clienteForm.observacoes || null, ...(MARCA.seloCategoria ? { categoria: clienteForm.categoria } : {}) })
      await Promise.all(produtos.filter(p=>p.id!=='simulador-treino').map((p) => definirProdutoCliente(sessao, cliente.userId, p.id, extras.has(p.id))))
      setCliente(null); setSucesso('Acesso atualizado com sucesso.'); await recarregar()
    } catch (e) { setErro((e as Error).message) } finally { setSalvando(false) }
  }
  // 22/12/2026: a ficha nova é só da GlobalFly; as outras marcas seguem com a de sempre
  const fichaNovaDaGF = MARCA.id === 'globalfly' && marcaFoco === 'globalfly'
  /* O formulário da ficha (plano, status, validade, extras, observações): o mesmo na ficha de sempre e na nova da GF. */
  const edicaoDoCliente = cliente ? <><div className="adm-form"><label><span>Plano</span><select value={clienteForm.planoId} onChange={e=>setClienteForm({...clienteForm,planoId:e.target.value})}>{planos.map(p=><option key={p.id} value={p.id}>{p.nome}</option>)}</select></label><label><span>Status</span><select value={clienteForm.status} onChange={e=>setClienteForm({...clienteForm,status:e.target.value})}><option value="ativo">Ativo</option><option value="suspenso">Suspenso</option><option value="expirado">Expirado</option><option value="cancelado">Cancelado</option></select></label><label><span>Expira em</span><input type="date" value={clienteForm.expira} onChange={e=>setClienteForm({...clienteForm,expira:e.target.value})}/></label>{MARCA.seloCategoria&&<label><span>Categoria</span><select value={clienteForm.categoria} onChange={e=>setClienteForm({...clienteForm,categoria:e.target.value as 'silver'|'gold'|'black'|'prestige'})}><option value="gold">Gold</option><option value="black">Black</option><option value="prestige">Prestige</option>{clienteForm.categoria==='silver'&&<option value="silver">Silver</option>}</select></label>}</div><div className="adm-extras"><span className="rot">Produtos e extras liberados</span>{produtos.filter(p=>p.id!=='simulador-treino').map(p=><label key={p.id}><input type="checkbox" checked={extras.has(p.id)} onChange={()=>setExtras(x=>{const n=new Set(x);n.has(p.id)?n.delete(p.id):n.add(p.id);return n})}/><span><b>{p.nome}</b><small>{categoriaLegivel(p.categoria)}</small></span></label>)}</div><label className="adm-notas"><span>Observações internas</span><textarea value={clienteForm.observacoes} onChange={e=>setClienteForm({...clienteForm,observacoes:e.target.value})}/></label><footer><div className="adm-ficha-perigo"><button className="adm-cancelar" title="Muda o status para Cancelado; vale ao salvar" onClick={()=>setClienteForm({...clienteForm,status:'cancelado'})}>Marcar como cancelado</button>{souGeral&&<button className="adm-cancelar adm-excluir" onClick={()=>setExcluindo(true)}>Excluir cadastro</button>}</div><span>Cadastrado em {data(cliente.criadoEm)}</span><button onClick={()=>void salvarCliente()} disabled={salvando}>{salvando?'Salvando…':'Salvar alterações'}</button></footer></> : null
  const criar = async () => {
    if (!novo.nome.trim() || !novo.email.trim() || novo.senha.length < 6) { setErro('Preencha nome, e-mail e uma senha provisória com pelo menos 6 caracteres.'); return }
    setSalvando(true); setErro(null); setSucesso(null)
    try {
      // A conta nasce na plataforma em foco (o seletor do master), não na do site aberto.
      const r = await criarAcessoCliente(sessao, novo, marcaDeTrabalho)
      // GlobalFly: cliente da antiga Stark já pagou pelas 5 I.A. (o Gulf e o Phenom vêm liberados)
      if (r.userId && marcaDeTrabalho === 'globalfly' && novo.stark) await definirProdutoCliente(sessao, r.userId, 'gf-base-stark', true, marcaDeTrabalho)
      if (r.userId) await atualizarAcessoCliente(sessao, r.userId, { planoId: novo.planoId, statusAcesso: 'ativo', acessoExpiraEm: novo.expira ? new Date(`${novo.expira}T23:59:59`).toISOString() : null, observacoes: null }, marcaDeTrabalho)
      setNovo({ nome: '', email: '', telefone: '', cpf: '', senha: '', planoId: 'essencial', expira: '', stark: false })
      // A senha provisória não vai por e-mail: quem criou o acesso precisa passá-la ao cliente.
      setSucesso(r.precisaConfirmar
        ? 'Acesso criado. Passe ao cliente o e-mail e a senha provisória: ela não vai por e-mail. Antes de entrar, ele confirma o endereço pelo e-mail que recebeu.'
        : 'Acesso criado e liberado. Passe ao cliente o e-mail e a senha provisória: ela não vai por e-mail.')
      await recarregar(); setAba('clientes')
    } catch (e) { setErro((e as Error).message) } finally { setSalvando(false) }
  }
  const gravarProduto = async () => { if (!produtoForm?.nome.trim()) return; setSalvando(true); try { await salvarProduto(sessao, { ...produtoForm, id: produtoForm.id || slug(produtoForm.nome) }); setProdutoForm(null); setSucesso('Produto salvo.'); await recarregar() } catch(e){setErro((e as Error).message)} finally{setSalvando(false)} }

  const tabelaClientes = <><FiltrosDaBase busca={busca} setBusca={(v) => { setBusca(v); setPagina(0) }} status={filtro} setStatus={(v) => { setFiltro(v); setPagina(0) }} ordem={ordem} setOrdem={(v) => { setOrdem(v as OrdemClientes); setPagina(0) }} total={lista.total} filtrados={lista.filtrados} ativos={lista.ativos} expirados={lista.expirados} origens={lista.origens} filtro={origemFiltro} mudar={mudarOrigem} exportar={listaDoFiltro} carregando={buscando} /><div className={`adm-tabela ${buscando ? 'carregando' : ''}`} aria-busy={buscando}><div className="adm-linha cab adm-cab-ordem">{([["nome","Cliente"],["origem","Origem"],["plano","Plano"],["status","Status"],["acesso","Último acesso"],["saldo","Saldo real Deriv"],["markup","Markup gerado"],["cadastro","Cadastro"]] as [string,string][]).map(([col,rotulo]) => <span key={col}><button type="button" className={`${colunaAtiva(col) ? "on" : ""} ${colunaAtiva(col) && buscando ? "ordenando" : ""}`} onClick={() => ordenarPor(col)} title={`Ordenar por ${rotulo.toLowerCase()}`} aria-label={`Ordenar por ${rotulo.toLowerCase()}`}>{rotulo}<i aria-hidden>{seta(col) || "↕"}</i></button></span>)}<span /></div>{naPagina.map((c) => { const info=clienteInfo(c.userId); const reais=info.contas.filter(x=>x.tipo!=='demo'); const saldo=reais.reduce((s,x)=>s+(x.saldo??0),0); const demos=info.contas.filter(x=>x.tipo==='demo'); const saldoDemo=demos.reduce((s,x)=>s+(x.saldo??0),0); const st = status(c); return <button className="adm-linha" key={c.userId} onClick={() => abrirCliente(c)}><span className="adm-pessoa"><i>{(c.nome || c.email || '?')[0].toUpperCase()}</i><b>{c.nome || 'Sem nome'}<small>{c.email}</small></b></span><span className="adm-origem"><CelulaDaOrigem cliente={c} filtrar={mudarOrigem} /></span><span>{planos.find((p) => p.id === c.planoId)?.nome ?? c.planoId}</span><span><em className={`adm-status ${st}`}>{st}</em></span><span className="adm-acesso">{c.totalAcessos > 0 ? <><b>{dataHora(c.vistoEm)}</b><small>{haQuantoTempo(c.vistoEm)} · {c.totalAcessos} acesso{c.totalAcessos === 1 ? '' : 's'} · {horasLegiveis(c.tempoTotalSegundos ?? 0)}</small></> : <em className="adm-nunca">Nunca acessou</em>}</span><span>{reais.length
              ? `${reais[0]?.moeda||'USD'} ${saldo.toLocaleString('pt-BR',{minimumFractionDigits:2})}`
              /* Três estados, não dois. Quem conectou SÓ a demo caía no mesmo
                 balde de quem nunca conectou nada, e a tela dizia "Não
                 conectada" para alguém que estava operando na nossa frente
                 (Tiago, 06/10/2026). São 7 clientes assim na Teeds hoje. */
              : demos.length
                ? <em className="adm-so-demo">Só demo<small>{demos[0]?.moeda||'USD'} {saldoDemo.toLocaleString('pt-BR',{minimumFractionDigits:2})}</small></em>
                : <em className="adm-nunca">Não conectada</em>}</span><span className="adm-markup">{c.markupTotal != null && c.markupTotal > 0
              ? <><b>US$ {c.markupTotal.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})}</b>{c.markupHoje ? <small>hoje +US$ {c.markupHoje.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})}</small> : null}</>
              : <em className="adm-nunca">—</em>}</span><span>{data(c.criadoEm)}</span><span className="adm-seta">›</span></button>})}{buscando && !naPagina.length && <div className="adm-vazio">Buscando…</div>}{!buscando && !naPagina.length && <div className="adm-vazio">Nenhum cliente encontrado.</div>}</div>{paginacao}</>

  // no suporte o painel vira um app de atendimento: menu só com ícones e a conversa na altura da tela
  /* O menu em grupos (04/11/2026, Tiago: "estou achando confuso o menu dividido dessa forma").
     "Criar acesso" saiu do menu: é o botão "Novo cliente" dentro de Clientes (o menu marca Clientes). */
  const soGeral = (id: string) => !restrito || !(SO_DO_ADMIN_GERAL as readonly string[]).includes(id)
  const item = (id: Aba, nome: string, icone: NomeIcone, selo?: ItemDoMenu['selo']): ItemDoMenu => ({ id, nome, icone, selo, onClick: () => { setAba(id); setNaLista(false); window.scrollTo({ top: 0, behavior: 'instant' }) } })
  const naGf = pleno && ehFamiliaGF(marcaFoco)
  /** Só a GlobalFly: o que usa contas dela (anúncios da Meta, transmissão, live de lançamento). */
  const naGfPropria = pleno && marcaFoco === 'globalfly'
  const gruposDoMenu: GrupoDoMenu[] = ([
    { id: 'topo', titulo: null, itens: [
      item('visao', 'Visão geral', 'inicio'),
      ...(MARCA.suporte ? [item('suporte', 'Suporte', 'suporte', { n: filaSuporte, urgente: true, dica: 'Conversas esperando a equipe' })] : []),
      item('organizacao', 'Organização', 'organizacao', { n: minhasPendentes, urgente: true, dica: 'Suas tarefas atrasadas ou para hoje' }),
      // 30/11/2026 (Tiago): o funil desenhado em blocos ligados, com os mockups e os números
      item('funil', 'Funil', 'funil'),
    ] },
    { id: 'captacao', titulo: 'Captação', itens: [
      ...(naGfPropria ? [item('anuncios', 'Anúncios', 'megafone')] : []),
      item('leads', 'Leads', 'leads'),
      ...(pleno && MARCA.parceiros?.length ? [item('parceiros', 'Parceiros', 'parceiros')] : []),
    ] },
    { id: 'contato', titulo: 'Lançamento e contato', itens: [
      // 12/11/2026: o link da transmissão ao vivo, colado pelos próprios administradores (popup + Ao vivo piscando)
      ...(naGfPropria ? [item('transmissao', 'Transmissão ao vivo', 'aovivo')] : []),
      // 18/11/2026 (Tiago): a tela da live de lançamento fica inativa por enquanto — volta trocando LIVE_DE_LANCAMENTO_ATIVA para true
      ...(naGfPropria && LIVE_DE_LANCAMENTO_ATIVA ? [item('lancamento', 'Live de lançamento', 'aovivo')] : []),
      ...(MARCA.aoVivo ? [{ id: 'central-ao-vivo', nome: 'Central ao vivo', icone: 'aovivo' as NomeIcone, sai: true, onClick: () => { pedirCentral(); onNavigate('aovivo') } }] : []),
      ...(naGf ? [item('notificacoes', 'Notificações', 'sino')] : []),
      // os Stories (08/11/2026): toda a equipe publica; o admin do parceiro, só para os clientes dele
      ...(MARCA.stories && marcaFoco === MARCA.id && !naRede ? [item('stories', 'Stories', 'stories')] : []),
      // o WhatsApp oficial do Naor (05/11/2026): o admin geral e os admins do parceiro dono do número
      ...(marcaFoco === 'globalfly' && !naRede ? [item('whatsapp', 'Wpp Comercial', 'whatsapp', { n: filaWhatsApp, urgente: true, dica: 'Conversas do WhatsApp esperando resposta' })] : []),
      // 19/11/2026: o Assessor GF no WhatsApp pela Z-API, por enquanto só para o Tiago
      ...(marcaFoco === 'globalfly' && !naRede && assessorNoAdm(sessao.usuario.email) ? [item('assessor', 'Wpp Assessor', 'whatsapp', { n: filaAssessor, urgente: true, dica: 'Conversas do Assessor com mensagem não lida' })] : []),
      item('emails', 'E-mails', 'emails'),
    ] },
    { id: 'clientes', titulo: 'Clientes', itens: [
      item('clientes', 'Clientes', 'clientes', { n: totalClientes }),
      // 10/11/2026: quem está online, quantos entraram nos últimos minutos e cada visita
      ...(pleno && !naRede ? [item('online', 'Acessos ao vivo', 'radar')] : []),
      item('movimentacoes', 'Depósitos e saques', 'movimentacoes'),
      item('resultados', 'Resultados', 'resultados'),
    ] },
    { id: 'numeros', titulo: 'Números', itens: [
      // 11/11/2026: custos, receitas e a divisão entre os sócios, com senha individual
      ...(veFinanceiro ? [item('financeiro', 'Financeiro', 'financeiro')] : []),
      // 10/11/2026: as vendas da Cakto (Black, Prestige), por conta do Victor e do Naor
      ...(pleno && !naRede && ehFamiliaGF(marcaFoco) ? [item('vendas', 'Vendas', 'comissoes')] : []),
      // 16/11/2026: Gold sem saldo na conta real, o que fez na janela "Libere a sua conta" e quem liberou
      ...(pleno && !naRede && ehFamiliaGF(marcaFoco) ? [item('travadas', 'Contas travadas', 'cadeado')] : []),
      // 11/11/2026: o compartilhamento de receita (Gold 10%, Black 5%, Prestige isento) e as faturas do mês
      ...(pleno && !naRede && ehFamiliaGF(marcaFoco) ? [item('receita', 'Compartilhamento de receita', 'fatura')] : []),
      item('inteligencia', 'Inteligência', 'inteligencia'),
      ...(pleno && marcaFoco === 'globalfly' ? [item('psicologia', 'Psicologia', 'psicologia')] : []),
      item('estudo', 'Centro de estudo', 'estudo'),
      item('comissoes', 'Comissões', 'comissoes'),
      ...(!restrito ? [{ id: 'insights', nome: 'Insights', icone: 'insights' as NomeIcone, sai: true, onClick: () => onNavigate('insights') }] : []),
      { id: 'monitoramento', nome: 'Monitoramento ao vivo', icone: 'monitoramento' as NomeIcone, sai: true, onClick: () => onNavigate('monitoramento') },
    ] },
    { id: 'config', titulo: 'Configurações da plataforma', itens: [
      item('aulas', 'Aulas', 'aulas'),
      item('robos', 'Robôs', 'robos'),
      item('planos', 'Planos', 'planos'),
      item('produtos', 'Produtos', 'produtos'),
    ] },
  ] as GrupoDoMenu[]).map((g) => ({ ...g, itens: g.itens.filter((i) => soGeral(i.id)) }))
  return <div className={`admin-shell ${naLista ? 'adm-na-lista' : 'adm-na-secao'} ${(aba === 'suporte' || aba === 'whatsapp' || (aba === 'assessor' && vistaAssessor === 'conversas')) && !naRede ? 'modo-suporte' : ''} ${aba === 'assessor' && vistaAssessor === 'conversas' && !naRede ? 'sem-topo' : ''}`}>
    <aside className="admin-sidebar"><div><span className="rot">Painel de controle</span><h2>Administração</h2><p>{doParceiro ? `Os clientes e as operações do ${rotuloDoParceiro(papel!.nomeDoParceiro, papel!.parceiro!)}` : `Gestão completa da ${MARCA.prosa}`}</p></div><MenuDoAdmin navRef={navAbas} ativa={aba === 'acessos' ? 'clientes' : aba} grupos={gruposDoMenu} /><small>Somente administradores podem visualizar e alterar estes dados.</small></aside>
    {/* só no celular (admin-celular.css): volta para a lista da Administração */}
    <button type="button" className="adm-voltar" onClick={irParaLista}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>Administração</button>
    <main className="admin-main" ref={mainAdmin}><header className="admin-top"><div><span className="rot">{naRede ? `Rede ${MARCA.prosa}` : doParceiro ? `${nomeDoFoco} · Admin do parceiro ${rotuloDoParceiro(papel!.nomeDoParceiro, papel!.parceiro!)}` : `${nomeDoFoco} Admin`}</span><h1>{aba === 'psicologia' ? 'Psicologia' : aba === 'assessor' ? 'Wpp Assessor' : aba === 'financeiro' ? 'Financeiro' : aba === 'anuncios' ? 'Anúncios e rastreio' : aba === 'notificacoes' ? 'Notificações no celular' : aba === 'stories' ? 'Stories' : aba === 'whatsapp' ? 'Wpp Comercial' : aba === 'lancamento' ? 'Live de lançamento' : aba === 'transmissao' ? 'Transmissão ao vivo' : aba === 'organizacao' ? 'Organização' : aba === 'funil' ? 'Funil' : aba === 'suporte' ? 'Suporte ao cliente' : aba === 'leads' ? 'Leads e interessados' : aba === 'parceiros' ? 'Parceiros de divulgação' : aba === 'emails' ? 'Central de e-mails' : aba === 'estudo' ? 'Centro de estudo' : aba === 'robos' ? 'Robôs da plataforma' : aba === 'visao' ? 'Visão geral' : aba === 'inteligencia' ? 'Inteligência do negócio' : aba === 'clientes' ? 'Gestão de clientes' : aba === 'resultados' ? 'Resultados por cliente' : aba === 'movimentacoes' ? 'Depósitos e saques' : aba === 'online' ? 'Acessos ao vivo' : aba === 'vendas' ? 'Vendas dos planos' : aba === 'travadas' ? 'Contas travadas' : aba === 'receita' ? 'Compartilhamento de receita' : aba === 'acessos' ? 'Criar novo acesso' : aba === 'aulas' ? 'Aulas e vídeos' : aba === 'planos' ? 'Planos e assinaturas' : aba === 'produtos' ? 'Catálogo de produtos' : 'Comissões e resultados'}</h1><p>{aba === 'psicologia' ? 'O que o aluno faz antes e depois de cada aula, depósito, perda e ganho: sacadas de comportamento tiradas dos dados de cada um.' : aba === 'assessor' ? 'As conversas do Assessor GF com os clientes, ao vivo: leia, assuma e responda. Em Conexão, o número e a Z-API.' : aba === 'financeiro' ? 'Custos, receitas, contas a pagar e a receber e a divisão do resultado entre os sócios. Protegido por senha individual.' : aba === 'anuncios' ? 'Do anúncio ao dinheiro: de onde vem cada pessoa, cada passo dela, o que cada anúncio e cada divulgação trazem, até o depósito e o markup.' : aba === 'notificacoes' ? 'Escreva, veja como chega no celular, escolha para quem e envie.' : aba === 'stories' ? 'Vídeos verticais nas bolinhas do topo da Início, no formato do Instagram: publique, escolha quem vê e acompanhe cada visualização.' : aba === 'whatsapp' ? 'As conversas do número oficial, ao vivo: responda, anote e acompanhe cada cliente.' : aba === 'transmissao' ? 'Cole o link (Google Meet, YouTube, Zoom) e inicie: aparece um aviso para todos na plataforma e o Ao vivo do menu pisca.' : aba === 'lancamento' ? 'A live de 09/11: o link do YouTube, começar e encerrar. A liberação é o botão Liberar acesso geral, em Clientes.' : aba === 'organizacao' ? 'Tarefas, responsáveis, prazos e o calendário do lançamento. O que um muda aparece na hora para os outros.' : aba === 'funil' ? 'O funil desenhado em blocos ligados: clique num bloco para ver a página, a mensagem ou o e-mail como a pessoa vê, edite e acompanhe os números.' : aba === 'suporte' ? 'As conversas dos clientes, em tempo real: o mais urgente primeiro.' : aba === 'leads' ? 'Quem se cadastrou, de onde veio e quão quente está.' : aba === 'parceiros' ? 'Quem trouxe cada cliente e quanto de markup cada parceiro gerou. Só você vê esta aba.' : aba === 'emails' ? 'Consulte os disparos e acompanhe os status de envio.' : aba === 'estudo' ? (naRede ? 'A rede somada: as plataformas lado a lado e o histórico de todas juntas.' : `Markup, volume e desempenho dos robôs da ${nomeDoFoco} no período.`) : aba === 'robos' ? 'Ligue, desligue e ajuste as regras de cada robô desta plataforma.' : aba === 'visao' ? (naRede ? 'Todas as plataformas somadas, em um só lugar.' : `Tudo da ${nomeDoFoco} que precisa de atenção, em um só lugar.`) : aba === 'inteligencia' ? 'Comportamento, carteira, atividade e receita organizados para decidir melhor.' : aba === 'clientes' ? 'Consulte, filtre e edite acessos existentes.' : aba === 'resultados' ? 'Quanto cada cliente operou, ganhou ou perdeu, e gerou de comissão — e o nosso número contra o da Deriv.' : aba === 'movimentacoes' ? 'Quanto entrou e quanto saiu das contas reais dos clientes na Deriv, dia a dia.' : aba === 'online' ? 'Quem está na plataforma agora, quantos entraram nos últimos minutos e cada visita, ao vivo.' : aba === 'vendas' ? 'Cada venda do Black e do Prestige: quem comprou, em qual Cakto entrou o dinheiro e se o acesso está ativo.' : aba === 'travadas' ? 'Gold sem saldo na conta real: quem viu a janela "Libere a sua conta", em qual botão tocou, quem recebeu a notificação e quem já liberou.' : aba === 'receita' ? 'Quanto cada cliente lucrou no mês em conta real, quanto paga pelo plano (Gold 10%, Black 5%, Prestige isento) e as faturas em reais.' : aba === 'acessos' ? 'Cadastre uma pessoa e defina sua liberação inicial.' : aba === 'aulas' ? 'Monte módulos, assuntos e aulas e publique. Na Central de dados, veja quem assistiu cada aula e quanto.' : aba === 'planos' ? 'Configure as opções comerciais da plataforma.' : aba === 'produtos' ? 'Gerencie os itens e extras do Marketplace.' : 'Acompanhe volume, operações e comissões da sua conta.'}</p></div><div className="admin-top-acoes">{aba === 'anuncios' && contaAnuncio
            ? <SeletorDePlataforma valor={marcaFoco} opcoes={opcoes} onTrocar={trocarPlataforma} parceiros={parceirosDoFoco.filter((p) => contaAnuncio.codigos.includes(p.codigo))} parceiro={contaAnuncio.conta} onParceiro={(c) => { trocarParceiroFoco(c); setPagina(0) }} soParceiros />
            : <SeletorDePlataforma valor={marcaFoco} opcoes={opcoes} onTrocar={trocarPlataforma} parceiros={ABAS_SEM_PARCEIRO.includes(aba) ? [] : parceirosDoFoco} parceiro={parceiroFoco} onParceiro={(c) => { trocarParceiroFoco(c); setPagina(0) }} soParceiros={doParceiro} todosDoParceiro={veVarios && aba === 'visao'} />}<button className="admin-refresh" onClick={() => { if (aba === 'anuncios') setPedidoAnuncios((n) => n + 1); else { if (aba === 'psicologia' || aba === 'online' || aba === 'vendas' || aba === 'travadas' || aba === 'financeiro' || aba === 'receita') setPedidoAcessos((n) => n + 1); void recarregar() } }} disabled={aba === 'anuncios' ? carregandoAnuncios : carregando}><Icone nome="atualizar" />{(aba === 'anuncios' ? carregandoAnuncios : carregando) ? 'Atualizando…' : 'Atualizar'}</button></div></header>
      {naRede && PRECISA_DE_UMA.includes(aba) && pedirPlataforma}
      {/* 02/12/2026: na GlobalFly o suporte abre na tela do WhatsApp do Assessor, com a ficha completa do cliente ao lado */}
      {aba === 'suporte' && !naRede && marcaFoco === 'globalfly' && <Suspense fallback={<p className="og-carregando">Abrindo o suporte…</p>}><SuporteNaCentral key={chaveDoFoco} sessao={sessao} marca={marcaFoco} nomeDaEquipe={nomeDaEquipe}
        onAbrirCliente={(id) => { void clientesPorId(sessao, [id], marcaFoco).then((l) => { if (l[0]) abrirCliente(l[0]) }) }} /></Suspense>}
      {aba === 'suporte' && !naRede && marcaFoco !== 'globalfly' && <AdminSuporte key={chaveDoFoco} sessao={sessao} marca={marcaFoco} nomeDaEquipe={nomeDaEquipe} />}
      {aba === 'suporte' && naRede && <section className="admin-card adm-pede-marca"><div><span className="rot">Suporte</span><h3>Escolha uma plataforma</h3><p>Cada plataforma tem a sua caixa de entrada. Troque a plataforma no topo para ver as conversas dela.</p></div></section>}
      {aba === 'emails' && !naRede && <AdminEmails key={chaveDoFoco} sessao={sessao} marca={marcaFoco} />}
      {aba === 'estudo' && <AdminCentroDeEstudo key={chaveDoFoco} sessao={sessao} marcaFoco={marcaFoco} onAbrirMarca={(id) => { trocarMarcaFoco(id); setPagina(0); void recarregar() }} />}
      {aba === 'robos' && !naRede && <AdminRobos key={chaveDoFoco} sessao={sessao} marca={marcaFoco} />}
      {aba === 'organizacao' && <Suspense fallback={<p className="og-carregando">Carregando a central…</p>}><Organizacao api={orgApi} semTitulo /></Suspense>}
      {aba === 'funil' && <Suspense fallback={<p className="og-carregando">Abrindo o editor de funis…</p>}><EditorDeFunil api={funilApi} parceiros={parceirosDoFunil} /></Suspense>}
      {onMostrarMarkup && ABAS_COM_MODO_CEO.includes(aba) && <ChaveModoCeo ligado={mostrarMarkup} onTrocar={onMostrarMarkup}
        texto="Markup em cada operação e em cada robô, e o Centro de estudo com o histórico da plataforma. Fica só no seu acesso, neste navegador: nenhum cliente vê." />}
      {erro && <div className="ger-erro">{erro}<button onClick={() => setErro(null)}><IconeFechar /></button></div>}{sucesso && <div className="admin-sucesso"><span><Icone nome="certo" />{sucesso}</span><button onClick={() => setSucesso(null)}><IconeFechar /></button></div>}
      {aba === 'visao' && <>{!naRede && pleno ? <Suspense fallback={null}><VisaoGeralPainel sessao={sessao} marca={marcaFoco} parceiro={parceiroAtivo}
        aoIr={(d) => (d === 'monitoramento' ? onNavigate('monitoramento') : setAba(d))} /></Suspense> : <div className="adm-kpis admin-kpis-click"><button onClick={()=>setAba('clientes')}><span>Clientes cadastrados</span><strong>{totalClientes}</strong><small>Ver base completa →</small></button><button className="ok" onClick={()=>setAba('inteligencia')}><span>Ativos nas últimas 24h</span><strong>{ativos24h}</strong><small>{ativos} acessos liberados</small></button><button className="alerta" onClick={()=>setAba('comissoes')}><span>Markup real · 90 dias</span><strong>US$ {dec(markup90)}</strong><small>{operacoes90.toLocaleString('pt-BR')} operações</small></button><button className="perigo" onClick={()=>{setFiltro('expirado');setAba('clientes')}}><span>Expirados</span><strong>{expirados}</strong><small>{vencendo} vencem em 7 dias</small></button></div>}<div className="admin-grid"><section className="admin-card"><header><div><span className="rot">Clientes recentes</span><h3>Últimos cadastros</h3></div><button onClick={() => setAba('clientes')}>Ver todos →</button></header>{recentes.map(c=><button className="admin-mini" key={c.userId} onClick={()=>abrirCliente(c)}><span className="adm-pessoa"><i>{(c.nome||c.email||'?')[0].toUpperCase()}</i><b>{c.nome||'Sem nome'}<small>{c.email}</small></b></span><span className="admin-last">Último acesso<b>{data(c.vistoEm)}</b></span><em className={`adm-status ${status(c)}`}>{status(c)}</em></button>)}</section><section className="admin-card"><header><div><span className="rot">Atalhos</span><h3>Ações rápidas</h3></div></header><button className="admin-quick primary" onClick={()=>setAba('acessos')}><i><Icone nome="acesso" /></i><span><b>Criar novo acesso</b><small>Cadastrar e liberar um cliente</small></span></button><button className="admin-quick" onClick={()=>setAba('inteligencia')}><i><Icone nome="inteligencia" /></i><span><b>Analisar a base</b><small>Atividade, carteira e distribuição</small></span></button><button className="admin-quick" onClick={()=>setAba('comissoes')}><i><Icone nome="comissoes" /></i><span><b>Ver comissões</b><small>Markup, volume e evolução</small></span></button></section></div></>}
      {aba === 'inteligencia' && <><div className="adm-kpis"><article><span>Saldo real conectado</span><strong>US$ {saldoReal.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})}</strong><small>{contasReais.length} conta{contasReais.length === 1 ? '' : 's'} rea{contasReais.length === 1 ? 'l' : 'is'} · {saldoVistoEm ? `lido ${haQuanto(saldoVistoEm)}` : 'sem leitura ainda'}</small></article><article className="ok"><span>Taxa de atividade · 24h</span><strong>{totalClientes?Math.round(ativos24h/totalClientes*100):0}%</strong><small>{ativos24h} de {totalClientes} clientes</small></article><article className="alerta"><span>Operações · 90 dias</span><strong>{operacoes90.toLocaleString('pt-BR')}</strong><small>Reais e demonstração</small></article><article><span>Produtos liberados</span><strong>{liberacoes.filter(x=>x.ativo).length}</strong><small>Em todas as contas</small></article></div><div className="admin-analytics"><section className="admin-card"><header><div><span className="rot">Distribuição</span><h3>Clientes por plano</h3></div></header><div className="admin-bars">{planosDist.map(p=><div key={p.nome}><span>{p.nome}<b>{p.total}</b></span><i><em style={{width:`${p.total/maxPlano*100}%`}}/></i></div>)}</div></section><section className="admin-card"><header><div><span className="rot">Ranking real · 90 dias</span><h3>Markup por cliente</h3></div></header><div className="admin-ranking">{topo.map((r,i)=><button key={r.cliente.userId} onClick={()=>abrirCliente(r.cliente)}><i>{i+1}</i><span><b>{r.cliente.nome||r.cliente.email}</b><small>{r.operacoes.toLocaleString('pt-BR')} operações</small></span><strong>US$ {dec(r.comissao)}</strong></button>)}</div></section></div><section className="admin-card admin-data-note"><header><div><span className="rot">Qualidade dos dados</span><h3>Rastreabilidade dos indicadores</h3></div></header><div className="admin-data-grid"><div className="ok"><i><Icone nome="certo" /></i><span><b>Clientes e receita</b><small>Cadastro, último acesso, plano, validade, produtos, contas Deriv, saldo, operações e markup por cliente.</small></span></div><div className="ok"><i><Icone nome="certo" /></i><span><b>Desempenho por robô</b><small>Operações, acerto, clientes, volume, resultado e markup, agregados com segurança no banco.</small></span></div><div><i><Icone nome="info" /></i><span><b>Localização</b><small>Só a aproximada, pelo fuso horário e pelo idioma do navegador. Cidade exata dependeria de consentimento e política de privacidade.</small></span></div></div></section></>}
      {aba === 'inteligencia' && <section className="admin-card admin-robot-metrics"><header><div><span className="rot">Telemetria real · 90 dias</span><h3>Desempenho e markup por robô</h3></div><small>Resumo calculado no Supabase</small></header>{porRobo.length?<div className="admin-robo-table"><div className="cab"><span>Robô</span><span>Operações</span><span>Acerto</span><span>Clientes</span><span>Volume</span><span>Resultado</span><span>Markup real</span></div>{porRobo.map(r=><div key={r.id}><span><b><NomeDoRobo nome={r.nome} id={r.id} /></b><small>{r.id}</small></span><span>{r.operacoes.toLocaleString('pt-BR')}</span><span>{r.operacoes?dec(r.vitorias/r.operacoes*100,1):'0'}%</span><span>{r.clientes}</span><span>US$ {dec(r.volume)}</span><span className={r.resultado>=0?'positivo':'negativo'}>{r.resultado>=0?'+':''}{dec(r.resultado)}</span><strong>US$ {dec(r.markup)}</strong></div>)}</div>:<div className="adm-vazio">A coleta por robô está pronta. Os indicadores serão preenchidos conforme novos contratos forem concluídos.</div>}</section>}
      {aba === 'inteligencia' && <AdminAcessos key={chaveDoFoco} sessao={sessao} />}
      {aba === 'psicologia' && pleno && marcaFoco === 'globalfly' && !naRede && <Suspense fallback={<p className="og-carregando">Carregando…</p>}><PsicologiaDoAluno key={chaveDoFoco} sessao={sessao} marca={marcaFoco} parceiro={parceiroAtivo} pedido={pedidoAcessos} /></Suspense>}
      {aba === 'leads' && !naRede && <AdminLeads key={chaveDoFoco} sessao={sessao} marca={marcaFoco} />}
      {/* Aprovar é um ato de UMA marca: a conta nasce nela e o e-mail sai com a
          cara dela. Em "Rede" não há marca para aprovar, então o cartão sai do
          ar em vez de mostrar a lista de alguma marca por acaso. A lista de
          clientes abaixo continua, porque consultar a rede inteira faz sentido. */}
      {/* 08/11/2026: a liberação do lançamento é este botão, não mais às 20h30 sozinha */}
      {aba === 'clientes' && !naRede && naGfPropria && <Suspense fallback={null}><LiberarAcessoGeral sessao={sessao} geral={souGeral} /></Suspense>}
      {aba === 'clientes' && !naRede && <AdminPendentes key={chaveDoFoco} sessao={sessao} marca={marcaFoco} versao={versao} planos={planos} parceiros={souGeral ? parceirosDoFoco : []} onAprovado={()=>void recarregar()} />}
      {aba === 'clientes' && naRede && <section className="admin-card adm-pede-marca"><div><span className="rot">Aprovação de clientes</span><h3>Escolha uma plataforma para aprovar</h3><p>A conta nasce dentro de uma marca e o e-mail sai com a identidade dela. Na visão de Rede não há a quem aprovar — troque para {Object.values(MARCAS).map(m=>m.prosa).join(', ').replace(/, ([^,]*)$/, ' ou $1')} no topo.</p></div></section>}
      {aba === 'clientes' && <section className="admin-card full adm-base-clientes"><header><div><span className="rot">Base completa</span><h3>{totalClientes.toLocaleString('pt-BR')} clientes cadastrados</h3></div><button className="admin-primary" onClick={()=>setAba('acessos')}><Icone nome="mais" />Novo cliente</button></header>{tabelaClientes}</section>}
      {aba === 'acessos' && !naRede && <section className="admin-form-page"><div className="admin-form-intro"><span>01</span><h3>Dados do cliente</h3><p>O e-mail será usado para entrar na plataforma.</p></div><div className="admin-form-grid"><label><span>Nome completo *</span><input value={novo.nome} onChange={e=>setNovo({...novo,nome:e.target.value})} placeholder="Nome e sobrenome" /></label><label><span>E-mail de acesso *</span><input type="email" value={novo.email} onChange={e=>setNovo({...novo,email:e.target.value})} placeholder="cliente@email.com" /></label><label><span>Telefone</span><input value={novo.telefone} onChange={e=>setNovo({...novo,telefone:e.target.value})} placeholder="(00) 00000-0000" /></label><label><span>CPF</span><input value={novo.cpf} onChange={e=>setNovo({...novo,cpf:e.target.value})} placeholder="000.000.000-00" /></label><label><span>Senha provisória *</span><input type="password" value={novo.senha} onChange={e=>setNovo({...novo,senha:e.target.value})} placeholder="Mínimo de 6 caracteres" /></label><label><span>Plano inicial</span><select value={novo.planoId} onChange={e=>setNovo({...novo,planoId:e.target.value})}>{planos.filter(p=>p.ativo).map(p=><option key={p.id} value={p.id}>{p.nome}</option>)}</select></label><label><span>Validade do acesso</span><input type="date" value={novo.expira} onChange={e=>setNovo({...novo,expira:e.target.value})} /></label>{marcaDeTrabalho === 'globalfly' && <label className="admin-check admin-stark"><input type="checkbox" checked={novo.stark} onChange={e=>setNovo({...novo,stark:e.target.checked})} /><span><b>Cliente da antiga Stark</b><small>Já pagou: libera as 5 I.A., com {nomeCurtoDaIA('superior5')} e {nomeCurtoDaIA('ag2')}. Sem marcar, ficam Raptor, Falcon e Legacy.</small></span></label>}</div><footer><p>No primeiro acesso o cliente é obrigado a trocar a senha provisória pela própria.</p><button className="admin-primary" onClick={()=>void criar()} disabled={salvando}>{salvando?'Criando…':'Criar e liberar acesso'}</button></footer></section>}
      {aba === 'planos' && !naRede && ehFamiliaGF(marcaFoco) && <AdminSubplanos key={`sub-${chaveDoFoco}`} sessao={sessao} marca={marcaFoco} />}
      {aba === 'planos' && !naRede && <AdminPlanos key={chaveDoFoco} sessao={sessao} onMudou={() => void recarregar()} />}
      {aba === 'produtos' && !naRede && <section className="admin-catalogo"><header><button className="admin-primary" onClick={()=>setProdutoForm({id:'',nome:'',categoria:'robo',precoCentavos:19700,ativo:true})}><Icone nome="mais" />Criar produto</button></header><div>{produtos.map(p=><article key={p.id}><span className="admin-icon"><Icone nome="produtos" /></span><div><h3>{p.nome}</h3><p>{categoriaLegivel(p.categoria)} · {moeda(p.precoCentavos)}</p></div><em className={`adm-status ${p.ativo?'ativo':'cancelado'}`}>{p.ativo?'Ativo':'Inativo'}</em><button onClick={()=>setProdutoForm(p)}>Editar</button></article>)}</div></section>}
      {aba === 'aulas' && !naRede && <AdminAulas key={chaveDoFoco} sessao={sessao} marca={marcaFoco} />}
      {aba === 'resultados' && <RelatorioClientes key={chaveDoFoco} sessao={sessao} />}
      {aba === 'vendas' && pleno && !naRede && ehFamiliaGF(marcaFoco) && <Vendas key={`${chaveDoFoco}-${parceiroDoAdmin(papel, parceiroFoco) ?? parceiroFoco}`} sessao={sessao} marca={marcaFoco} parceiro={parceiroDoAdmin(papel, parceiroFoco) ?? (parceiroFoco || null)} pedido={pedidoAcessos}
        onAbrirCliente={(id) => { void clientesPorId(sessao, [id], marcaFoco).then((l) => { if (l[0]) abrirCliente(l[0]) }) }} />}
      {aba === 'travadas' && pleno && !naRede && ehFamiliaGF(marcaFoco) && <ContasTravadas key={`${chaveDoFoco}-${parceiroDoAdmin(papel, parceiroFoco) ?? parceiroFoco}`} sessao={sessao} marca={marcaFoco} parceiro={parceiroDoAdmin(papel, parceiroFoco) ?? (parceiroFoco || null)} pedido={pedidoAcessos}
        onAbrirCliente={(id) => { void clientesPorId(sessao, [id], marcaFoco).then((l) => { if (l[0]) abrirCliente(l[0]) }) }} />}
      {aba === 'financeiro' && veFinanceiro && !naRede && <Suspense fallback={<p className="og-carregando">Carregando…</p>}><FinanceiroPainel key={marcaFoco} api={finApi} pedido={pedidoAcessos} nomeDaPlataforma={MARCAS[marcaFoco]?.prosa ?? marcaFoco} /></Suspense>}
      {aba === 'receita' && pleno && !naRede && ehFamiliaGF(marcaFoco) && <CompartilhamentoDeReceita key={`${chaveDoFoco}-${parceiroDoAdmin(papel, parceiroFoco) ?? parceiroFoco}`} sessao={sessao} marca={marcaFoco} parceiro={parceiroDoAdmin(papel, parceiroFoco) ?? (parceiroFoco || null)} parceiroProprio={papel && !papel.geral ? papel.parceiro : null} nomeDoParceiroProprio={papel?.nomeDoParceiro ?? null} pedido={pedidoAcessos}
        onAbrirCliente={(id) => { void clientesPorId(sessao, [id], marcaFoco).then((l) => { if (l[0]) abrirCliente(l[0]) }) }} />}
      {aba === 'online' && pleno && !naRede && <AcessosAoVivo key={`${chaveDoFoco}-${parceiroDoAdmin(papel, parceiroFoco) ?? parceiroFoco}`} sessao={sessao} marca={marcaFoco} parceiro={parceiroDoAdmin(papel, parceiroFoco) ?? (parceiroFoco || null)} pedido={pedidoAcessos}
        onAbrirCliente={(id) => { void clientesPorId(sessao, [id], marcaFoco).then((l) => { if (l[0]) abrirCliente(l[0]) }) }} />}
      {aba === 'movimentacoes' && <Movimentacoes key={chaveDoFoco} sessao={sessao}
        onAbrirCliente={(id) => { void clientesPorId(sessao, [id], marcaFoco).then((l) => { if (l[0]) abrirCliente(l[0]) }) }} />}
      {aba === 'anuncios' && pleno && marcaFoco === 'globalfly' && <Suspense fallback={<p className="og-carregando">Carregando…</p>}><AdminAnuncios sessao={sessao} parceiroDoTopo={parceiroFoco} soDoParceiro={doParceiro ? papel!.ve : undefined} aoTrocarConta={aoTrocarContaAnuncio} seletorNoTopo={parceirosDoFoco.some((p) => contaAnuncio?.codigos.includes(p.codigo))} atualizarPedido={pedidoAnuncios} aoMudarCarregando={setCarregandoAnuncios} /></Suspense>}
      {aba === 'assessor' && marcaFoco === 'globalfly' && !naRede && <Suspense fallback={<p className="og-carregando">Carregando…</p>}><AdminAssessor sessao={sessao} onVista={setVistaAssessor}
        onAbrirCliente={(id) => { void clientesPorId(sessao, [id], marcaFoco).then((l) => { if (l[0]) abrirCliente(l[0]) }) }} /></Suspense>}
      {aba === 'whatsapp' && marcaFoco === 'globalfly' && !naRede && <Suspense fallback={<p className="og-carregando">Carregando…</p>}><CentralWhatsApp key={chaveDoFoco} sessao={sessao} marca={marcaFoco} pedido={pedidoWpp}
        onAbrirCliente={(id) => { void clientesPorId(sessao, [id], marcaFoco).then((l) => { if (l[0]) abrirCliente(l[0]) }) }} /></Suspense>}
      {aba === 'notificacoes' && pleno && ehFamiliaGF(marcaFoco) && <Suspense fallback={<p className="og-carregando">Carregando…</p>}><AdminNotificacoes key={parceiroDoAdmin(papel, parceiroFoco) ?? ''} sessao={sessao} soDoParceiro={parceiroDoAdmin(papel, parceiroFoco)} /></Suspense>}
      {aba === 'stories' && MARCA.stories && !naRede && <Suspense fallback={<p className="og-carregando">Carregando…</p>}><AdminStories sessao={sessao} papel={papel} /></Suspense>}
      {aba === 'lancamento' && LIVE_DE_LANCAMENTO_ATIVA && pleno && marcaFoco === 'globalfly' && <Suspense fallback={<p className="og-carregando">Carregando…</p>}><AdminLancamento sessao={sessao} /></Suspense>}
      {aba === 'transmissao' && pleno && marcaFoco === 'globalfly' && <Suspense fallback={<p className="og-carregando">Carregando…</p>}><AdminTransmissao sessao={sessao} /></Suspense>}
      {aba === 'parceiros' && !naRede && pleno && <AdminParceiros key={chaveDoFoco} sessao={sessao} marca={marcaFoco} podeTrocar={souGeral} />}
      {aba === 'comissoes' && <section className="admin-commission" key={chaveDoFoco}>{comissoes}</section>}
    </main>
    {cliente && fichaNovaDaGF && <Suspense fallback={null}><FichaNova key={cliente.userId} sessao={sessao} cliente={cliente} fechar={()=>setCliente(null)} edicao={edicaoDoCliente} travada={excluindo} abrirSuporte={MARCA.suporte ? ()=>{ setCliente(null); setAba('suporte') } : undefined} /></Suspense>}
    {cliente && !fichaNovaDaGF && <div className="adm-modal-fundo" onMouseDown={()=>setCliente(null)}><section className="adm-modal adm-modal-ficha" onMouseDown={e=>e.stopPropagation()}><header><div className="adm-pessoa"><i>{(cliente.nome||cliente.email||'?')[0].toUpperCase()}</i><b>{cliente.nome||'Sem nome'}<small>{cliente.email}</small></b></div><button onClick={()=>setCliente(null)}><IconeFechar /></button></header><PerfilCliente sessao={sessao} userId={cliente.userId} /><div className="adm-detail-kpis adm-detail-antigo"><div><span>Último acesso</span><b>{data(cliente.vistoEm)}</b></div><div><span>Desde o cadastro</span><b>{Math.max(0,Math.floor((Date.now()-Date.parse(cliente.criadoEm))/864e5))} dias</b></div><div><span>Operações · 90d</span><b>{clienteInfo(cliente.userId).movimento.reduce((s,m)=>s+m.operacoes,0).toLocaleString('pt-BR')}</b></div><div><span>Markup real · 90d</span><b>US$ {dec(clienteInfo(cliente.userId).movimento.filter(m=>!m.demo).reduce((s,m)=>s+m.comissao,0))}</b></div></div><div className="adm-contas"><span className="rot">Contas conectadas na corretora</span>{clienteInfo(cliente.userId).contas.length?clienteInfo(cliente.userId).contas.map(c=><div key={c.contaId}><span><b>{c.contaId}</b><small>{c.tipo==='demo'?'Demonstração':'Conta real'} · vista em {data(c.vistaEm)}</small></span><strong>{c.moeda||'USD'} {(c.saldo??0).toLocaleString('pt-BR',{minimumFractionDigits:2})}</strong></div>):<p>Nenhuma conta Deriv conectada.</p>}</div>{edicaoDoCliente}</section></div>}
    {cliente && excluindo && <ExcluirCadastro sessao={sessao} marca={marcaFoco} cliente={cliente} fechar={()=>setExcluindo(false)} excluido={(aviso)=>{setExcluindo(false);setCliente(null);setErro(null);setSucesso(aviso);void recarregar()}} />}
    {produtoForm && <Editor titulo={produtoForm.id?'Editar produto':'Novo produto'} fechar={()=>setProdutoForm(null)} salvar={gravarProduto} salvando={salvando}><label><span>Nome</span><input value={produtoForm.nome} onChange={e=>setProdutoForm({...produtoForm,nome:e.target.value})}/></label><label><span>Categoria</span><select value={produtoForm.categoria} onChange={e=>setProdutoForm({...produtoForm,categoria:e.target.value})}><option value="robo">Robô</option><option value="mentoria">Mentoria</option><option value="ferramenta">Ferramenta</option><option value="indicador">Indicador</option><option value="sala">Sala de sinais</option></select></label><label><span>Preço (R$)</span><input type="number" min="0" step="0.01" value={(produtoForm.precoCentavos??0)/100} onChange={e=>setProdutoForm({...produtoForm,precoCentavos:Math.round(Number(e.target.value)*100)})}/></label><label className="admin-check"><input type="checkbox" checked={produtoForm.ativo} onChange={e=>setProdutoForm({...produtoForm,ativo:e.target.checked})}/> Produto disponível</label></Editor>}
  </div>
}

function Editor({titulo,fechar,salvar,salvando,children}:{titulo:string;fechar:()=>void;salvar:()=>void;salvando:boolean;children:ReactNode}) { return <div className="adm-modal-fundo" onMouseDown={fechar}><section className="adm-modal admin-editor" onMouseDown={e=>e.stopPropagation()}><header><h3>{titulo}</h3><button onClick={fechar}><IconeFechar /></button></header><div className="admin-editor-form">{children}</div><footer><span>As alterações entram em vigor imediatamente.</span><button onClick={salvar} disabled={salvando}>{salvando?'Salvando…':'Salvar'}</button></footer></section></div> }

