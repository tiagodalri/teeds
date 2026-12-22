/**
 * Administração > Funil (30/11/2026). Um quadro infinito no estilo Miro / n8n:
 *   - arrastar o fundo move o quadro; rolar (ou pinça) aproxima; "Enquadrar" mostra tudo;
 *   - arrastar o bloco muda o lugar; puxar a bolinha da direita até outro bloco liga os dois;
 *   - clicar num bloco abre o painel com o mockup (a página no celular, a conversa do
 *     WhatsApp, o e-mail...) e a edição de todo o conteúdo;
 *   - os números vêm da Meta e do banco no período escolhido; a seta mostra a conversão
 *     entre dois blocos que têm número.
 * Tudo salva sozinho e chega ao vivo para os outros administradores.
 */
import { RetencaoDaVsl } from './RetencaoDaVsl'
import { API_DO_BANCO } from '../../core/teeds/anuncios'
import type { SessaoTeeds } from '../../core/teeds/conta'
import { LogoDaRede, SeloDoBloco, nomeDoTipo } from './SeloDoBloco'
import { SeletorDeFontes } from './SeletorDeFontes'
import { EmailDoPainel, EmailNoCartao, VisaoEmails } from './VisaoEmails'
import { fonteDoMapa, nomeParaFonte, type FonteDoFunil } from './fontes'
import { REDES_DE_ANUNCIO } from './logosDasRedes'
import { Suspense, lazy, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject, type PointerEvent as PE, type ReactNode } from 'react'
import { naPagina } from '../../core/escala'
import { NOME_DA_FONTE, NOME_DA_SITUACAO, type Bloco, type FonteDaMetrica, type FunilApi, type Ligacao, type Mapa, type Metrica, type Numeros, type NovoBloco, type Situacao, type TipoBloco, type DetalhesDoFunil, type EmailsDoFunil, type TipoDeEmail, type CampanhaDoFunil, normalizarAssunto } from '../../core/teeds/funil'
import { modeloDoFunilPerpetuo } from '../../core/teeds/funilModelos'
import { Mockup, ParceiroDoFunil } from './Mockups'
import { BarraDaMeta, Conta } from './Vivo'
import { PixelDetalhado, PixelDoCartao, donoDosAnuncios, pixelDoBloco, type PixelDoBloco } from './Pixel'
import { lerEtapa, pct, reais, dolares } from './leitura'
import { ComprovantesDoFunil } from './Comprovantes'
import { MarkupDoFunilJanela } from './MarkupDoFunil'
import { PessoasDoFunil, PASSO_DA_FONTE } from './Pessoas'
import { TotaisDoFunil, VisaoFunil, VisaoPaginas, funilDeQuiz } from './Visoes'
import { TIPO, TIPOS, type Campo, enderecoParaAbrir, txt } from './tipos'
import { marcarEmUso } from '../../core/atualizacaoSegura'
import { AgoraNaEtapa, AgoraNoCartao, definirAgora, zonasDasEtapas } from './AgoraNoFunil'
import { Reais } from '../admin/EmReais'
import { SeletorDePeriodo, janelaDo, periodoGuardado, diaMenos, rotuloDaJanela, type IdDoPeriodo, type Janela } from './periodo'
import './editor-funil.css'

// a prévia da própria Meta (a mesma da aba Anúncios), carregada só quando o painel de um anúncio no ar abre
const VitrineDoCriativo = lazy(() => import('../anuncios/AdminAnuncios').then((m) => ({ default: m.VitrineDoCriativo })))

interface Vista { x: number; y: number; z: number }
type Selecao = { tipo: 'bloco' | 'ligacao'; id: string } | null
const LARG = 240
const ZMIN = 0.08, ZMAX = 2
const dentro = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const novoId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}`)
const ler = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
/** 09/12/2026: aparelho de toque (celular, tablet): o quadro desenha menos coisas para não travar. */
const TOQUE = typeof matchMedia !== 'undefined' && matchMedia('(hover: none), (pointer: coarse)').matches
const gravar = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* sem armazenamento */ } }
/** Blocos que mostram o mockup dentro do próprio cartão (quando o zoom deixa ver). */
const COM_VITRINE = new Set<TipoBloco>(['pagina', 'formulario', 'agenda', 'whatsapp', 'email', 'aula', 'oferta', 'anuncio'])
const largDe = (b: Bloco) => b.largura ?? (COM_VITRINE.has(b.tipo) ? 290 : TIPO[b.tipo]?.largura ?? LARG)
const altDaEtapa = (e: Bloco) => e.altura ?? 600
/* 04/12/2026 (Tiago: "muito bug de layout… a tag de quem saiu vai perdendo a posição… precisa ser fenomenal"):
   o quadro passa a se arrumar sozinho na hora de desenhar, sem gravar nada:
   - o cartão nunca fica por cima do cabeçalho da etapa (que muda de altura com os números e o texto);
   - dois cartões da mesma etapa nunca se cobrem: o de baixo desce (os cartões mudam de altura com o conteúdo);
   - a moldura da etapa cresce até caber tudo, com folga para a etiqueta "saíram aqui" presa na borda de baixo.
   O banco guarda onde a pessoa pôs; a tela mostra o arranjo sem sobreposição. `livre` = o cartão sendo arrastado. */
const VAO = 18, RODAPE = 46
const guardados = new WeakMap<Bloco, { k: number; o: Bloco }>()
const comY = (b: Bloco, y: number): Bloco => { if (y === b.y) return b; const g = guardados.get(b); if (g && g.k === y) return g.o; const o = { ...b, y }; guardados.set(b, { k: y, o }); return o }
const comAltura = (b: Bloco, altura: number): Bloco => { if (b.altura === altura) return b; const g = guardados.get(b); if (g && g.k === altura) return g.o; const o = { ...b, altura }; guardados.set(b, { k: altura, o }); return o }
function arrumar(blocos: Record<string, Bloco>, alturas: Record<string, number>, livre: string | null): Record<string, Bloco> {
  const saida: Record<string, Bloco> = {}
  const grupos = new Map<string, Bloco[]>()
  for (const b of Object.values(blocos)) {
    if (b.tipo === 'etapa') continue
    const dono = donoDoBloco(b, blocos) ?? ''
    const g = grupos.get(dono); if (g) g.push(b); else grupos.set(dono, [b])
  }
  for (const e of Object.values(blocos)) if (e.tipo === 'etapa' && !grupos.has(e.id)) grupos.set(e.id, [])
  for (const [dono, cartoes] of grupos) {
    const e = dono ? blocos[dono] : null
    const cab = e ? alturas[`cab:${e.id}`] ?? 0 : 0
    const piso = e && cab ? e.y + 18 + cab + 14 : -Infinity
    cartoes.sort((a, b) => a.y - b.y || a.x - b.x)
    const postos: Array<{ x1: number; x2: number; y1: number; y2: number }> = []
    let fundo = e ? piso : 0
    for (const c of cartoes) {
      const w = largDe(c), h = alturas[c.id] ?? (COM_VITRINE.has(c.tipo) ? 420 : 120)
      let y = c.y
      if (c.id !== livre) {
        if (y < piso) y = piso
        for (let volta = 0, mexeu = true; mexeu && volta < 40; volta++) {
          mexeu = false
          for (const p of postos) if (c.x < p.x2 - 12 && p.x1 < c.x + w - 12 && y < p.y2 + VAO && y + h > p.y1) { y = p.y2 + VAO; mexeu = true }
        }
        postos.push({ x1: c.x, x2: c.x + w, y1: y, y2: y + h })
      }
      if (y + h > fundo) fundo = y + h
      saida[c.id] = comY(c, Math.round(y))
    }
    if (e) saida[e.id] = comAltura(e, Math.round(Math.max(e.altura ?? 600, fundo - e.y + RODAPE)))
  }
  return saida
}
/** A área em que duas etapas se cobrem (com 8 px de folga, para encostar não contar). */
const areaComum = (a: Bloco, b: Bloco) => Math.max(0, Math.min(a.x + largDe(a), b.x + largDe(b)) - Math.max(a.x, b.x) - 8) * Math.max(0, Math.min(a.y + altDaEtapa(a), b.y + altDaEtapa(b)) - Math.max(a.y, b.y) - 8)
/** A etapa que passou a cobrir MAIS de outra do que cobria antes do gesto (afastar ou encolher uma que já se cobria pode). */
const cobriuMais = (antes: Bloco, depois: Bloco, todos: Record<string, Bloco>) =>
  Object.values(todos).find((o) => o.tipo === 'etapa' && o.id !== depois.id && areaComum(o, depois) > areaComum(o, antes) + 1) ?? null
/** A etapa de um cartão: a que contém o canto de cima do cartão (como sempre foi); se mais de uma
 *  (duas etapas uma sobre a outra), a que começa mais perto dele. */
function donoDoBloco(o: Bloco, todos: Record<string, Bloco>): string | null {
  let dono: Bloco | null = null
  for (const e of Object.values(todos)) {
    if (e.tipo !== 'etapa' || o.x < e.x || o.y < e.y || o.x >= e.x + largDe(e) || o.y >= e.y + altDaEtapa(e)) continue
    if (!dono || Math.abs(o.x - e.x) + Math.abs(o.y - e.y) < Math.abs(o.x - dono.x) + Math.abs(o.y - dono.y)) dono = e
  }
  return dono?.id ?? null
}
/** 09/12/2026: a barra do funil tem dois desenhos. No celular fica como estava; na tela larga vira duas linhas organizadas. */
const TELA_ESTREITA = '(max-width: 760px), (pointer: coarse) and (max-height: 520px)'
function useTelaLarga() {
  const [larga, setLarga] = useState(() => typeof window === 'undefined' || !window.matchMedia(TELA_ESTREITA).matches)
  useEffect(() => {
    const m = window.matchMedia(TELA_ESTREITA)
    const f = () => setLarga(!m.matches)
    f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f)
  }, [])
  return larga
}
const ILapis = () => <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4Z" /><path d="m13.5 6.5 4 4" /></svg>
const ILixo = () => <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" /></svg>
const ICheia = ({ sair }: { sair?: boolean }) => <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={sair ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'} /></svg>

const INTEIRO = (n: number) => Math.round(n).toLocaleString('pt-BR')
const FMT_REAIS = (n: number) => `R$ ${Math.round(n).toLocaleString('pt-BR')}`
const fmt = (n: number, fonte?: FonteDaMetrica) => fonte === 'meta_gasto' ? `R$ ${n.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}` : n.toLocaleString('pt-BR')

export interface ParceiroDoFunil { codigo: string; nome: string }

export function EditorDeFunil({ api, parceiros = [] }: { api: FunilApi; parceiros?: ParceiroDoFunil[] }) {
  const [mapas, setMapas] = useState<Mapa[]>([])
  const [mapaId, setMapaId] = useState<string | null>(null)
  const [blocos, setBlocos] = useState<Record<string, Bloco>>({})
  const [ligacoes, setLigacoes] = useState<Record<string, Ligacao>>({})
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  /** A vista mora numa ref e é pintada direto no DOM (30/11: "lento de movimentar, lento pra dar zoom");
   *  o React só fica sabendo do zoom quando o gesto para (zFixo), para trocar o nível de detalhe. */
  const vistaRef = useRef<Vista>({ x: 40, y: 40, z: 0.6 })
  const [zFixo, setZFixoBruto] = useState({ z: 0.6, longe: false })
  /* 01/12/2026 (Tiago: "dar ou tirar o zoom rápido dá uns bugs, trava um pouquinho"): o zoom parado muda
     o tamanho das letras de longe (--zf) e isso refaz o layout de todos os cartões. Agora --zf anda em
     degraus de 25% (só refaz quando passa de um degrau) e o nível (perto/longe) é decidido à parte. */
  /* 04/12/2026 (Tiago: "layout mudando completamente quando dá zoom… a tela fica se recalculando toda… tem
     que ser LISO"): acabou a "visão de longe". O desenho é o mesmo em qualquer zoom (só a escala muda, como
     no Miro): nada de classe .longe nem de --zf mudando, que refaziam o layout de todos os cartões. */
  const setZFixo = useCallback((_z: number) => {
    setZFixoBruto((a) => (a.z === 0.6 && !a.longe ? a : { z: 0.6, longe: false }))
  }, [])
  const [tocar, setTocar] = useState<string | null>(null)
  const [sel, setSel] = useState<Selecao>(null)
  const [aba, setAba] = useState<'previa' | 'editar'>('previa')
  const [ligando, setLigando] = useState<{ de: string; x: number; y: number } | null>(null)
  const ligandoRef = useRef(ligando); ligandoRef.current = ligando
  const [alturas, setAlturas] = useState<Record<string, number>>({})
  // 10/12/2026: o período virou janela de/até (Hoje, Ontem, 7/30/90 dias, Personalizado), pedido do Victor
  const [periodo, setPeriodo] = useState<IdDoPeriodo>(() => periodoGuardado(ler('funil-periodo')))
  const [escolha, setEscolha] = useState<Janela>(() => { try { const j = JSON.parse(ler('funil-datas') || 'null'); if (j?.de && j?.ate) return j } catch { /* sem datas guardadas */ } return { de: diaMenos(6), ate: diaMenos(0) } })
  const [parceiro, setParceiro] = useState<string>(() => ler('funil-parceiro') || parceiros[0]?.codigo || '')
  const [numeros, setNumeros] = useState<Numeros>({})
  const [detalhes, setDetalhes] = useState<DetalhesDoFunil | null>(null)
  // 04/12/2026: a fonte de tráfego do funil aberto. Fonte ainda sem números (TikTok, Google…) não busca
  // números nem pixels: o quadro é do parceiro, então mostraria os da Meta como se fossem dela.
  // 22/12/2026: cada parceiro vê os funis dele (e os gerais, sem parceiro); o admin geral recebe todos os parceiros e vê tudo
  const mapasDoAcesso = useMemo(() => (parceiros.length ? mapas.filter((m) => !m.parceiro || parceiros.some((p) => p.codigo === m.parceiro)) : mapas), [mapas, parceiros])
  useEffect(() => {
    if (mapaId && mapas.some((m) => m.id === mapaId) && !mapasDoAcesso.some((m) => m.id === mapaId)) setMapaId(mapasDoAcesso[0]?.id ?? null)
  }, [mapaId, mapas, mapasDoAcesso])
  const fonteDoFunil = fonteDoMapa(mapas.find((m) => m.id === mapaId) ?? null)
  const medida = fonteDoFunil.medida
  const [contagemDosMapas, setContagemDosMapas] = useState<Record<string, { etapas: number; cartoes: number }>>({})
  const [apagados, setApagados] = useState<string[]>([])
  const [aviso, setAviso] = useState<{ texto: string; desfazer?: () => void } | null>(null)
  const [paleta, setPaleta] = useState(false)
  const [renomeando, setRenomeando] = useState(false)
  const [confirmarApagarMapa, setConfirmarApagarMapa] = useState(false)
  const [salvando, setSalvando] = useState(0)
  // 10/12/2026 (Victor no celular): o Quadro é tela de computador; no celular o Funil abre em "Funil e números"
  // e lembra a escolha do celular à parte (antes, quem abriu o quadro no computador caía nele no celular também)
  const chaveDaVisao = useRef(typeof window !== 'undefined' && window.matchMedia(TELA_ESTREITA).matches ? 'funil-visao-celular' : 'funil-visao').current
  const [visao, setVisao] = useState<'quadro' | 'funil' | 'paginas' | 'vsl' | 'emails'>(() => (ler(chaveDaVisao) as 'quadro' | 'funil' | 'paginas' | 'vsl' | 'emails') || (chaveDaVisao === 'funil-visao' ? 'quadro' : 'funil'))
  const [roda, setRoda] = useState<'zoom' | 'mover'>(() => (ler('funil-roda') === 'mover' ? 'mover' : 'zoom'))
  const [cheia, setCheia] = useState(false)
  // 09/12/2026 (Tiago: "no mobile está travando… a tela atualiza sozinha"): no celular o movimento das setas
  // começa parado (a animação gastava 12% de um núcleo de computador o tempo todo; no iPhone, bem mais e
  // esquentando). Quem quiser liga no botão "Movimento", e a escolha fica guardada no aparelho.
  const [movimento, setMovimento] = useState(() => {
    const guardado = ler('funil-movimento'), mm = (q: string) => typeof matchMedia !== 'undefined' && matchMedia(q).matches
    if (guardado === 'parado' || mm('(prefers-reduced-motion: reduce)')) return false
    return guardado === 'vivo' && ler('funil-movimento-celular') === 'escolhido' ? true : !mm('(hover: none), (pointer: coarse)')
  })
  const [atualizado, setAtualizado] = useState<Date | null>(null)
  const [subiu, setSubiu] = useState<Record<string, number>>({})
  const anteriores = useRef<Numeros>({})
  const raiz = useRef<HTMLDivElement>(null)
  const mundo = useRef<HTMLDivElement>(null)
  const camadaRotulos = useRef<HTMLDivElement>(null)
  const fundo = useRef<HTMLDivElement>(null)
  /** as ligações do cartão sob o mouse: o FluxoAoVivo acende só elas */
  const realce = useRef<Set<string>>(new Set())
  const setasFoco = useRef<SVGSVGElement>(null)
  const grade = useRef<HTMLDivElement>(null)
  const rotuloZoom = useRef<HTMLSpanElement>(null)
  const janelaMini = useRef<HTMLElement>(null)
  const miniRef = useRef<{ minX: number; minY: number; k: number } | null>(null)
  const tamRef = useRef({ w: 1000, h: 700 })
  const mapaIdRef = useRef(mapaId); mapaIdRef.current = mapaId
  const tFim = useRef(0), quadro = useRef(0), tPesado = useRef(0)
  const escudo = useRef<HTMLDivElement>(null)
  /* 01/12/2026 (Tiago: "experiência mega fluida, sem travar, sem delay, nível Apple"):
     - a vista pode PERSEGUIR um alvo (zoom da rodinha, botões, enquadrar): a cada quadro anda uma fração
       do caminho, como no iPhone; nada de salto seco de 26% por clique da rodinha;
     - soltar o arrasto do fundo continua com inércia e para devagar;
     - quando o gesto para, o quadro é redesenhado UMA vez na escala nova (nítido), com tudo parado. */
  const alvo = useRef<{ v: Vista; tau: number } | null>(null)
  const persegue = useRef(0), inercia = useRef(0)
  const proxSuave = useRef(false)
  const zNitido = useRef(0.6)
  /** a próxima mudança de vista desliza até o lugar (botões, enquadrar, ir para a etapa) */
  const suavizar = () => { proxSuave.current = true }
  const ultimoAfiar = useRef(0)
  const afiar = (zAgora?: number) => {
    const z = zAgora ?? vistaRef.current.z
    if (Math.abs(Math.log(z / zNitido.current)) < 0.08) return
    zNitido.current = z
    const ms = [mundo.current, camadaRotulos.current].filter(Boolean) as HTMLElement[]
    ms.forEach((m) => m.classList.add('redesenha'))
    requestAnimationFrame(() => requestAnimationFrame(() => ms.forEach((m) => m.classList.remove('redesenha'))))
  }
  const pintar = () => {
    const v = vistaRef.current
    const tr = `translate(${v.x}px, ${v.y}px) scale(${v.z})`
    if (mundo.current) mundo.current.style.transform = tr
    if (camadaRotulos.current) camadaRotulos.current.style.transform = tr
    // o céu de pontos anda mais devagar que o quadro: dá a sensação de profundidade (só transform, nada repinta)
    if (fundo.current) fundo.current.style.transform = `translate3d(${((v.x * 0.3) % 640) - 640}px, ${((v.y * 0.3) % 640) - 640}px, 0)`
    // 09/12/2026 (celular travando): a grade de pontos repintava a área inteira a cada quadro do gesto; no
    // toque ela fica escondida e nem é atualizada. O texto do zoom só é reescrito quando muda (reescrever o
    // mesmo texto também repinta).
    if (grade.current && !TOQUE) { grade.current.style.backgroundSize = `${24 * v.z}px ${24 * v.z}px`; grade.current.style.backgroundPosition = `${v.x}px ${v.y}px` }
    const pctZoom = `${Math.round(v.z * 100)}%`
    if (rotuloZoom.current && rotuloZoom.current.textContent !== pctZoom) rotuloZoom.current.textContent = pctZoom
    const mi = miniRef.current, j = janelaMini.current, t = tamRef.current
    if (mi && j) { j.style.left = `${6 + (-v.x / v.z - mi.minX) * mi.k}px`; j.style.top = `${6 + (-v.y / v.z - mi.minY) * mi.k}px`; j.style.width = `${(t.w / v.z) * mi.k}px`; j.style.height = `${(t.h / v.z) * mi.k}px` }
  }
  /** põe a vista na tela (no próximo quadro) e marca o gesto; quando para, redesenha nítido e guarda */
  const aplicar = (v: Vista) => {
    vistaRef.current = v
    // afastando muito a partir de uma imagem feita de perto, o navegador teria de pintar o quadro
    // inteiro na resolução de perto (quadros de 100 a 350 ms): redesenha já na escala menor
    if (v.z < zNitido.current * 0.45 && performance.now() - ultimoAfiar.current > 260) { ultimoAfiar.current = performance.now(); afiar(v.z) }
    // 04/12/2026: o agendamento nunca fica preso (antes, um quadro de tela que não chegou a rodar deixava a
    // marca ligada e o desenho parava de acompanhar a câmera: a tela em 60% e o editor achando que estava em 8%)
    cancelAnimationFrame(quadro.current); quadro.current = requestAnimationFrame(() => { quadro.current = 0; pintar() })
    const ar = area.current
    if (ar && !ar.classList.contains('mexendo')) { ar.classList.add('mexendo'); if (escudo.current) escudo.current.style.display = 'block' }
    window.clearTimeout(tFim.current)
    tFim.current = window.setTimeout(() => {
      ar?.classList.remove('mexendo'); if (escudo.current) escudo.current.style.display = 'none'
      // o trabalho pesado (nível de detalhe, redesenho nítido) espera a mão sossegar de verdade: quem
      // para e volta a mexer logo em seguida não sente o tranco
      window.clearTimeout(tPesado.current)
      tPesado.current = window.setTimeout(() => {
        if (area.current?.classList.contains('mexendo')) return
        setZFixo(vistaRef.current.z)
        afiar()
      }, 120)
      if (mapaIdRef.current) gravar(`funil-vista-${mapaIdRef.current}`, JSON.stringify(vistaRef.current))
    }, 140)
  }
  const pararMovimento = () => { alvo.current = null; cancelAnimationFrame(persegue.current); persegue.current = 0; cancelAnimationFrame(inercia.current); inercia.current = 0 }
  const perseguir = () => {
    let antes = performance.now()
    const passo = (agora: number) => {
      const a = alvo.current; if (!a) { persegue.current = 0; return }
      const dt = Math.min(48, agora - antes); antes = agora
      const k = 1 - Math.exp(-dt / a.tau), v = vistaRef.current
      const lz = Math.log(v.z) + (Math.log(a.v.z) - Math.log(v.z)) * k
      const z = Math.exp(lz)
      // com zoom, o caminho gira em torno do ponto que fica parado na tela entre a vista de agora e a
      // do alvo (o mouse, na rodinha): nada escorrega para o lado. Sem zoom, só anda em linha reta.
      let x: number, y: number
      if (Math.abs(Math.log(v.z / a.v.z)) > 1e-4) {
        const wx = (a.v.x - v.x) / (v.z - a.v.z), wy = (a.v.y - v.y) / (v.z - a.v.z)
        x = v.x + wx * v.z - wx * z; y = v.y + wy * v.z - wy * z
      } else { x = v.x + (a.v.x - v.x) * k; y = v.y + (a.v.y - v.y) * k }
      const perto = Math.abs(a.v.x - x) < 0.3 && Math.abs(a.v.y - y) < 0.3 && Math.abs(Math.log(a.v.z / z)) < 0.001
      aplicar(perto ? a.v : { z, x, y })
      if (perto) { alvo.current = null; persegue.current = 0; return }
      persegue.current = requestAnimationFrame(passo)
    }
    if (!persegue.current) persegue.current = requestAnimationFrame(passo)
  }
  const definirVista = useCallback((nova: Vista | ((v: Vista) => Vista), como?: { tau?: number }) => {
    const suave = proxSuave.current || !!como?.tau; proxSuave.current = false
    cancelAnimationFrame(inercia.current); inercia.current = 0
    const base = suave && alvo.current ? alvo.current.v : vistaRef.current
    const v = typeof nova === 'function' ? nova(base) : nova
    if (suave) { alvo.current = { v, tau: como?.tau ?? 95 }; perseguir(); return }
    alvo.current = null; cancelAnimationFrame(persegue.current); persegue.current = 0
    aplicar(v)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const area = useRef<HTMLDivElement>(null)
  const arrasto = useRef<{ modo: 'pan' | 'bloco' | 'tamanho'; id?: string; px: number; py: number; ox: number; oy: number; mexeu: boolean; filhos?: Array<{ id: string; x: number; y: number }>; etapa?: string; toque?: { id: string; titulo: boolean } } | null>(null)
  /** o temporizador do "segurar para mover" no toque */
  const segurar = useRef(0)
  const toques = useRef(new Map<number, { x: number; y: number }>())
  const amostras = useRef<Array<{ t: number; x: number; y: number }>>([])
  const quadroArrasto = useRef(0), ultimoArrasto = useRef<{ dx: number; dy: number } | null>(null)
  const pinca = useRef<{ d: number; z: number; cx: number; cy: number; vx: number; vy: number } | null>(null)
  const sujos = useRef(new Set<string>())
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>())

  const avisar = useCallback((texto: string, desfazer?: () => void) => { setAviso({ texto, desfazer }); window.setTimeout(() => setAviso((a) => (a?.texto === texto ? null : a)), desfazer ? 7000 : 3500) }, [])
  const falhou = useCallback((e: unknown) => avisar(e instanceof Error ? e.message : 'Não consegui salvar agora. Tente de novo.'), [avisar])
  const comSalvar = useCallback(async <T,>(p: Promise<T>) => { setSalvando((n) => n + 1); try { return await p } finally { setSalvando((n) => n - 1) } }, [])

  // ---------------------------------------------------------------- carregar
  useEffect(() => {
    let vivo = true
    api.listarMapas().then((m) => {
      if (!vivo) return
      setMapas(m)
      const guardado = ler('funil-mapa')
      setMapaId(m.find((x) => x.id === guardado)?.id ?? m[0]?.id ?? null)
      if (!m.length) setCarregando(false)
    }).catch((e) => { if (vivo) { setErro(e instanceof Error ? e.message : 'Não consegui abrir os funis.'); setCarregando(false) } })
    return () => { vivo = false }
  }, [api])

  useEffect(() => {
    if (!mapaId) return
    let vivo = true
    setCarregando(true); setSel(null)
    gravar('funil-mapa', mapaId)
    { const m = mapas.find((x) => x.id === mapaId); if (m) gravar(`funil-mapa-${fonteDoMapa(m).id}`, mapaId) }
    const v = ler(`funil-vista-${mapaId}`)
    api.carregar(mapaId).then(({ blocos: b, ligacoes: l }) => {
      if (!vivo) return
      setBlocos(Object.fromEntries(b.map((x) => [x.id, x])))
      setLigacoes(Object.fromEntries(l.map((x) => [x.id, x])))
      setCarregando(false)
      if (v) { try { definirVista(JSON.parse(v)) } catch { /* vista padrão */ } } else {
        // 09/12/2026: no celular, o funil inteiro na tela ficava em 8% (cartões ilegíveis, impossível tocar):
        // a primeira vez abre na primeira etapa, num tamanho de ler e tocar; "Enquadrar" continua mostrando tudo
        const toque = typeof matchMedia !== 'undefined' && matchMedia('(hover: none), (pointer: coarse)').matches
        const primeira = toque ? [...b].filter((x) => x.tipo === 'etapa').sort((x, y) => x.x - y.x)[0] : undefined
        window.setTimeout(() => { if (primeira) irParaEtapa(primeira); else enquadrar(b) }, 30)
      }
    }).catch((e) => { if (vivo) { setErro(e instanceof Error ? e.message : 'Não consegui abrir o funil.'); setCarregando(false) } })
    const parar = api.ouvir(mapaId, (m) => {
      if (m.tipo === 'bloco') {
        if (m.acao === 'apagou') setBlocos((s) => { if (!s[m.id]) return s; const n = { ...s }; delete n[m.id]; return n })
        else if (!sujos.current.has(m.item.id) && arrasto.current?.id !== m.item.id) setBlocos((s) => ({ ...s, [m.item.id]: m.item }))
      } else if (m.tipo === 'ligacao') {
        if (m.acao === 'apagou') setLigacoes((s) => { if (!s[m.id]) return s; const n = { ...s }; delete n[m.id]; return n })
        else setLigacoes((s) => ({ ...s, [m.item.id]: m.item }))
      } else if (m.tipo === 'mapa') {
        if (m.acao === 'apagou') { setMapas((s) => s.filter((x) => x.id !== m.id)); if (m.id === mapaId) { setBlocos({}); setLigacoes({}); setMapaId(null); avisar('Este funil foi apagado por outra pessoa.') } }
        else setMapas((s) => (s.some((x) => x.id === m.item.id) ? s.map((x) => (x.id === m.item.id ? m.item : x)) : [...s, m.item]))
      }
    })
    return () => { vivo = false; parar() }
  }, [api, mapaId]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { gravar(chaveDaVisao, visao) }, [visao, chaveDaVisao])
  useEffect(() => { gravar('funil-roda', roda) }, [roda])
  useEffect(() => { const f = () => { if (document.fullscreenElement && document.fullscreenElement === raiz.current) setCheia(true); else if (!document.fullscreenElement) setCheia(false) }; document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f) }, [])

  // o parceiro dos números: quando a lista chega (ou o guardado não existe), o primeiro dela
  useEffect(() => { if (parceiros.length && !parceiros.some((p) => p.codigo === parceiro)) setParceiro(parceiros[0].codigo) }, [parceiros, parceiro])
  // 08/12/2026: funil de um parceiro abre com os números dele (o seletor lembrava o último do navegador e o
  // funil do Victor aparecia com os números do Naor); dá para trocar depois, e vale até mudar de funil
  const parceiroDoMapa = mapas.find((m) => m.id === mapaId)?.parceiro ?? null
  useEffect(() => { if (parceiroDoMapa && parceiros.some((p) => p.codigo === parceiroDoMapa)) setParceiro(parceiroDoMapa) }, [mapaId, parceiroDoMapa, parceiros])

  // 08/12/2026: o funil pode começar do zero num dia (metricasDesde): o período nunca volta antes dele
  const desdeDoMapa = mapas.find((m) => m.id === mapaId)?.metricasDesde ?? null
  // a janela muda à meia-noite sozinha: o dia entra na conta (o relógio de 30 s dos números recalcula)
  const [diaDeHoje, setDiaDeHoje] = useState(() => diaMenos(0))
  useEffect(() => { const t = window.setInterval(() => setDiaDeHoje((d) => (d === diaMenos(0) ? d : diaMenos(0))), 30000); return () => window.clearInterval(t) }, [])
  const janela = useMemo(() => { void diaDeHoje; return janelaDo(periodo, escolha) }, [periodo, escolha, diaDeHoje])
  const fim = janela.ate
  const inicio = desdeDoMapa && desdeDoMapa > janela.de ? (desdeDoMapa > fim ? fim : desdeDoMapa) : janela.de
  const janelaEfetiva = useMemo<Janela>(() => ({ de: inicio, ate: fim }), [inicio, fim])
  // 09/12/2026: a janela dos comprovantes de depósito (abre no número "em depósitos" da etapa) e o pedido de refazer os números depois de uma conferência
  const [comprovantes, setComprovantes] = useState(false)
  // 16/12/2026: a janela do markup por campanha (cartão Markup) e o filtro de campanha dos números
  const [janelaMarkup, setJanelaMarkup] = useState(false)
  const [campanha, setCampanha] = useState<string | null>(null)
  const [campanhas, setCampanhas] = useState<CampanhaDoFunil[]>([])
  const telaLarga = useTelaLarga()
  const [ajuda, setAjuda] = useState(false)
  const [refazNumeros, setRefazNumeros] = useState(0)
  // 09/12/2026: a janela das pessoas por trás de cada número (abre no clique de qualquer métrica do funil de quiz + WhatsApp)
  const [pessoasDa, setPessoasDa] = useState<string | null>(null)
  useEffect(() => {
    const f = () => setComprovantes(true)
    const g = (e: Event) => { const fonte = (e as CustomEvent<{ fonte?: string }>).detail?.fonte; if (fonte) setPessoasDa(fonte) }
    const h = () => setJanelaMarkup(true)
    window.addEventListener('funil:comprovantes', f); window.addEventListener('funil:pessoas', g); window.addEventListener('funil:markup', h)
    return () => { window.removeEventListener('funil:comprovantes', f); window.removeEventListener('funil:pessoas', g); window.removeEventListener('funil:markup', h) }
  }, [])
  // números do período, ao vivo: buscam de novo a cada 30 s; o que subiu acende por uns segundos
  useEffect(() => {
    gravar('funil-periodo', periodo); gravar('funil-datas', JSON.stringify(escolha)); if (parceiro) gravar('funil-parceiro', parceiro)
    if (!medida) { anteriores.current = {}; setNumeros({}); setAtualizado(null); return }
    let vivo = true
    const buscar = () => api.numeros(parceiro, inicio, fim, campanha).then((n) => {
      if (!vivo) return
      const antes = anteriores.current, agora = Date.now(), acendeu: Record<string, number> = {}
      for (const [k, v] of Object.entries(n)) if (typeof v === 'number' && typeof antes[k as keyof Numeros] === 'number' && v > (antes[k as keyof Numeros] as number)) acendeu[k] = agora
      anteriores.current = n
      setNumeros(n); setAtualizado(new Date())
      if (Object.keys(acendeu).length) setSubiu((s) => ({ ...s, ...acendeu }))
    }).catch(() => { /* mantém os últimos números */ })
    anteriores.current = {}
    void buscar()
    const t = window.setInterval(() => { if (document.visibilityState === 'visible') void buscar() }, 30000)
    return () => { vivo = false; window.clearInterval(t) }
  }, [api, inicio, fim, parceiro, medida, refazNumeros, campanha])
  // 16/12/2026: as campanhas da Meta do parceiro no período (as que gastaram ou estão ligadas), para o filtro
  useEffect(() => {
    if (!api.campanhas || !medida || !parceiro) { setCampanhas([]); return }
    let vivo = true
    void api.campanhas(parceiro, inicio, fim).then((l) => { if (vivo) setCampanhas(l.filter((c) => c.gasto > 0 || c.ligada).sort((a, b) => b.gasto - a.gasto)) }).catch(() => { if (vivo) setCampanhas([]) })
    return () => { vivo = false }
  }, [api, parceiro, inicio, fim, medida])
  // trocar de parceiro (ou de funil) volta para todas as campanhas
  useEffect(() => { setCampanha(null) }, [parceiro, mapaId])
  // 01/12/2026: os números detalhados de cada cartão (pixel das páginas, vídeo, anúncios), a cada 5 min
  useEffect(() => {
    if (!api.detalhes) return
    let vivo = true
    setDetalhes(null)
    if (!medida) return
    const buscar = () => api.detalhes!(parceiro, inicio, fim).then((d) => { if (vivo) setDetalhes(d) }).catch(() => { /* fica o último */ })
    void buscar()
    const t = window.setInterval(() => { if (document.visibilityState === 'visible') void buscar() }, 300000)
    return () => { vivo = false; window.clearInterval(t) }
  }, [api, inicio, fim, parceiro, medida])
  // 10/12/2026: o "agora" (quem está em cada página/etapa neste momento), a cada 10 s, só com o quadro na tela.
  // Vai para fora do React (AgoraNoFunil): só os selinhos redesenham, nunca o quadro.
  useEffect(() => {
    if (!api.agora || !medida || visao !== 'quadro') { definirAgora(null); return }
    let vivo = true
    const buscar = () => api.agora!(parceiro || null).then((a) => { if (vivo) definirAgora(a) }).catch(() => { /* fica o último */ })
    void buscar()
    const t = window.setInterval(() => { if (document.visibilityState === 'visible') void buscar() }, 10000)
    const voltou = () => { if (document.visibilityState === 'visible') void buscar() }
    document.addEventListener('visibilitychange', voltou)
    return () => { vivo = false; window.clearInterval(t); document.removeEventListener('visibilitychange', voltou); definirAgora(null) }
  }, [api, parceiro, medida, visao])
  // a retenção da VSL é da página do parceiro: só aparece nas fontes medidas
  useEffect(() => { if (!medida && visao === 'vsl') setVisao('quadro') }, [medida, visao])
  // 08/12/2026: os e-mails enviados de verdade (emails_enviados), para os cartões de e-mail do quadro
  const [emailsEnviados, setEmailsEnviados] = useState<EmailsDoFunil | null>(null)
  useEffect(() => {
    if (!api.emails || !parceiro) return
    let vivo = true
    const buscar = () => api.emails!(parceiro, janela.de, janela.ate).then((d) => { if (vivo) setEmailsEnviados(d) }).catch(() => { /* fica o último */ })
    void buscar()
    const t = window.setInterval(() => { if (document.visibilityState === 'visible') void buscar() }, 60000)
    return () => { vivo = false; window.clearInterval(t) }
  }, [api, parceiro, janela])
  const emailPorAssunto = useMemo(() => new Map((emailsEnviados?.tipos ?? []).map((t) => [normalizarAssunto(t.tipo), t])), [emailsEnviados])
  const emailDoBloco = (b: Bloco): TipoDeEmail | null => (b.tipo === 'email' && txt(b.conteudo, 'assunto') ? emailPorAssunto.get(normalizarAssunto(txt(b.conteudo, 'assunto'))) ?? null : null)
  // quantas etapas e cartões tem cada funil (o cartão do seletor de fontes)
  useEffect(() => {
    if (!api.contarBlocos) return
    let vivo = true
    api.contarBlocos().then((c) => { if (vivo) setContagemDosMapas(c) }).catch(() => { /* sem o resumo */ })
    return () => { vivo = false }
  }, [api, mapas.length, mapaId])
  useEffect(() => { gravar('funil-movimento', movimento ? 'vivo' : 'parado') }, [movimento])
  // o Funil aberto conta como "em uso": versão nova do site não recarrega a tela sozinha no meio da edição
  // (antes, 3 minutos olhando o quadro sem tocar bastavam); aparece o aviso "Nova versão" para tocar quando quiser
  useEffect(() => { marcarEmUso('funil', true); return () => marcarEmUso('funil', false) }, [])

  const valorDe = useCallback((m: Metrica | null): number | null => {
    if (!m) return null
    if (m.fonte === 'manual') return typeof m.valor === 'number' ? m.valor : null
    const v = numeros[m.fonte]
    return typeof v === 'number' ? v : null
  }, [numeros])

  // ---------------------------------------------------------------- vista
  // o que a tela desenha: os blocos arrumados (sem sobreposição, molduras do tamanho do conteúdo)
  const [solto, setSolto] = useState(0)
  const vistos = useMemo(() => arrumar(blocos, alturas, arrasto.current?.modo === 'bloco' && !arrasto.current.filhos ? arrasto.current.id ?? null : null), [blocos, alturas, solto]) // eslint-disable-line react-hooks/exhaustive-deps
  const vistosRef = useRef(vistos); vistosRef.current = vistos
  const lista = useMemo(() => Object.values(vistos), [vistos])
  // o funil aberto conta ao vivo; os outros, pelo resumo do banco
  const contagemViva = useMemo(() => (mapaId ? { ...contagemDosMapas, [mapaId]: { etapas: lista.filter((b) => b.tipo === 'etapa').length, cartoes: lista.filter((b) => b.tipo !== 'etapa' && b.tipo !== 'nota').length } } : contagemDosMapas), [contagemDosMapas, lista, mapaId])
  const etapas = useMemo(() => lista.filter((b) => b.tipo === 'etapa').sort((a, b) => a.x - b.x), [lista])
  // 10/12/2026: de onde sai o "agora" de cada etapa (texto curto: o memo das molduras compara barato)
  const zonasAgora = useMemo(() => zonasDasEtapas(etapas, lista.filter((b) => b.tipo !== 'etapa'), (b) => donoDoBloco(b, vistos)), [etapas, lista, vistos])
  const caixa = useCallback((b: Bloco) => ({ x: b.x, y: b.y, w: largDe(b), h: b.tipo === 'etapa' ? (b.altura ?? 600) : (alturas[b.id] ?? 120) }), [alturas])

  const enquadrar = useCallback((alvo?: Bloco[]) => {
    const l = alvo ?? Object.values(vistosRef.current)
    const el = area.current
    if (!el || !l.length) return
    const r = el.getBoundingClientRect(), W = naPagina(r.width), H = naPagina(r.height)
    const xs = l.map((b) => b.x), ys = l.map((b) => b.y)
    const x2 = l.map((b) => b.x + largDe(b)), y2 = l.map((b) => b.y + (b.tipo === 'etapa' ? (b.altura ?? 600) : (alturas[b.id] ?? 140)))
    const minX = Math.min(...xs), minY = Math.min(...ys), maxX = Math.max(...x2), maxY = Math.max(...y2)
    let z = dentro(Math.min((W - 80) / (maxX - minX || 1), (H - 80) / (maxY - minY || 1)), ZMIN, 1)
    // de longe as placas das etapas ficam acima das molduras: sobra espaço em cima para elas
    // e embaixo, para o "saíram aqui" de quem abandona
    const topo = 0, base = 0
    if (topo) z = dentro(Math.min((W - 80) / (maxX - minX || 1), (H - 80 - topo - base) / (maxY - minY || 1)), ZMIN, 1)
    // 04/12/2026 (celular): no zoom mínimo o funil inteiro pode não caber (o do Naor tem 11 mil px). Aí ele
    // começa pela primeira etapa, alinhado à esquerda e ao topo, em vez de centralizar e cortar as duas pontas.
    const sobraX = W - (maxX - minX) * z, sobraY = H - (maxY - minY) * z + topo - base
    const x = sobraX >= 0 ? sobraX / 2 - minX * z : 24 - minX * z
    const y = sobraY >= 0 ? sobraY / 2 - minY * z : 24 - minY * z
    suavizar(); definirVista({ z, x, y })
  }, [blocos, alturas])

  const irPara = (b: Bloco) => {
    const el = area.current; if (!el) return
    const r = el.getBoundingClientRect(), W = naPagina(r.width), H = naPagina(r.height)
    // no celular (tela estreita) a margem é de dedo, não de mouse: o cartão fica maior
    const m = W < 600 ? 24 : 80
    const c = caixa(b), z = dentro(Math.min((W - m) / c.w, (H - m) / c.h, 1), ZMIN, 1)
    suavizar(); definirVista({ z, x: W / 2 - (c.x + c.w / 2) * z, y: H / 2 - (c.y + c.h / 2) * z })
  }

  /** 01/12/2026 (etapa 3): a câmera voa até a etapa, um pouco mais devagar que o zoom comum, e para com
   *  a coluna inteira na largura da tela e o título dela no alto (dá para ler a placa e os primeiros cartões). */
  const irParaEtapa = (b: Bloco) => {
    const el = area.current; if (!el) return
    const r = el.getBoundingClientRect(), W = naPagina(r.width), H = naPagina(r.height)
    const w = largDe(b), h = b.altura ?? 600
    void h
    // 04/12/2026: no celular a etapa ocupa a largura da tela (com a margem do computador ela parava a 24%)
    const estreita = W < 600
    const z = dentro(Math.min((W - (estreita ? 20 : 160)) / w, 0.85), ZMIN, 1)
    definirVista({ z, x: W / 2 - (b.x + w / 2) * z, y: (estreita ? 12 : 70) - b.y * z }, { tau: 170 })
  }

  const ponto = (e: { clientX: number; clientY: number }) => {
    const r = area.current!.getBoundingClientRect()
    return { x: naPagina(e.clientX) - naPagina(r.left), y: naPagina(e.clientY) - naPagina(r.top) }
  }
  const noMundo = (p: { x: number; y: number }) => ({ x: (p.x - vistaRef.current.x) / vistaRef.current.z, y: (p.y - vistaRef.current.y) / vistaRef.current.z })

  const zoomEm = (fator: number, p?: { x: number; y: number }, tau?: number) => {
    const el = area.current; const r = el?.getBoundingClientRect()
    const c = p ?? { x: r ? naPagina(r.width) / 2 : 400, y: r ? naPagina(r.height) / 2 : 300 }
    definirVista((v) => {
      const z = dentro(v.z * fator, ZMIN, ZMAX), k = z / v.z
      return { z, x: c.x - (c.x - v.x) * k, y: c.y - (c.y - v.y) * k }
    }, tau ? { tau } : undefined)
  }

  useEffect(() => {
    const el = area.current; if (!el) return
    const aoRolar = (e: WheelEvent) => {
      e.preventDefault()
      // 30/11 (Tiago: "dar zoom com facilidade usando o rollover"): a rolagem aproxima e afasta onde está o mouse;
      // a pinça do trackpad também; em "Rolar move o quadro" a rolagem anda e o Ctrl/⌘ aproxima
      const passo = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY
      // rodinha de mouse (dentes de ~100): desliza até o zoom; trackpad (passos pequenos): segue o dedo
      const dente = e.deltaMode === 1 || Math.abs(passo) >= 40
      if (e.ctrlKey || e.metaKey) zoomEm(Math.exp(-passo * 0.01), ponto(e), dente ? 70 : undefined)
      else if (roda === 'zoom') zoomEm(Math.exp(-dentro(passo, -300, 300) * (dente ? 0.0024 : 0.003)), ponto(e), dente ? 70 : undefined)
      else definirVista((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }))
    }
    // o quadro nunca rola por dentro: foco ou "rolar até o elemento" do navegador deslocava tudo (visto no celular)
    const travar = () => { if (el.scrollTop || el.scrollLeft) { el.scrollTop = 0; el.scrollLeft = 0 } }
    el.addEventListener('wheel', aoRolar, { passive: false })
    el.addEventListener('scroll', travar)
    return () => { el.removeEventListener('wheel', aoRolar); el.removeEventListener('scroll', travar) }
  }, [roda, carregando, mapas.length, visao]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------------------------------------------------------- 3D e foco (30/11, Tiago: "mais 3D, cards animados, imersivo")
  // O cartão sob o mouse inclina na direção dele, ganha um reflexo e acende as ligações; o resto do
  // quadro fica em segundo plano. Tudo direto no DOM, só no cartão tocado: nada redesenha o quadro.
  useEffect(() => {
    const el = area.current; if (!el) return
    if (typeof matchMedia !== 'undefined' && (matchMedia('(prefers-reduced-motion: reduce)').matches || !matchMedia('(hover: hover)').matches)) return
    let atual: HTMLElement | null = null, quadroTilt = 0, ultimo: PointerEvent | null = null
    // 01/12: o foco espera o mouse assentar (60 ms) e não some no vão entre dois cartões (120 ms):
    // passar o mouse rápido por cima do quadro não fica piscando nem pesa
    let tEntra = 0, tSai = 0, candidato: HTMLElement | null = null
    const NS = 'http://www.w3.org/2000/svg'
    const limpar = () => {
      window.clearTimeout(tEntra); window.clearTimeout(tSai); candidato = null
      if (!atual) return
      atual.classList.remove('inclinado'); atual.style.removeProperty('--rx'); atual.style.removeProperty('--ry')
      el.classList.remove('foco'); camadaRotulos.current?.classList.remove('foco')
      el.querySelectorAll('.realce').forEach((n) => n.classList.remove('realce'))
      if (setasFoco.current) setasFoco.current.replaceChildren()
      realce.current = new Set(); atual = null
    }
    const focar = (c: HTMLElement) => {
      atual = c; c.classList.add('inclinado', 'realce')
      const id = c.dataset.bloco!, ids = new Set<string>(), novas: SVGPathElement[] = []
      el.querySelectorAll<SVGGElement>(`.fe-seta[data-de="${id}"], .fe-seta[data-para="${id}"]`).forEach((g) => {
        if (g.dataset.ligacao) ids.add(g.dataset.ligacao)
        const d = g.querySelector('.fe-seta-linha')?.getAttribute('d')
        if (d) for (const cls of ['brilho', '']) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); if (cls) p.setAttribute('class', cls); novas.push(p) }
        const outro = g.dataset.de === id ? g.dataset.para : g.dataset.de
        el.querySelector(`.fe-bloco[data-bloco="${outro}"]`)?.classList.add('realce')
      })
      setasFoco.current?.replaceChildren(...novas)
      el.querySelectorAll(`.fe-rotulo[data-de="${id}"], .fe-rotulo[data-para="${id}"]`).forEach((r) => r.classList.add('realce'))
      realce.current = ids
      el.classList.add('foco'); camadaRotulos.current?.classList.add('foco')
    }
    const inclinar = () => {
      quadroTilt = 0
      const e = ultimo; if (!e || !atual) return
      const r = atual.getBoundingClientRect(), px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height
      atual.style.setProperty('--rx', `${((0.5 - py) * 9).toFixed(2)}deg`); atual.style.setProperty('--ry', `${((px - 0.5) * 11).toFixed(2)}deg`)
      atual.style.setProperty('--gx', `${(px * 100).toFixed(1)}%`); atual.style.setProperty('--gy', `${(py * 100).toFixed(1)}%`)
    }
    const mover = (e: PointerEvent) => {
      if (e.buttons || el.classList.contains('mexendo') || arrasto.current?.mexeu || ligandoRef.current) { limpar(); return }
      const c = (e.target as HTMLElement).closest?.('.fe-bloco') as HTMLElement | null
      ultimo = e
      if (c && c === atual) { window.clearTimeout(tSai); if (!quadroTilt) quadroTilt = requestAnimationFrame(inclinar); return }
      if (c) {
        window.clearTimeout(tSai)
        if (atual) { const a = atual; limpar(); void a; focar(c); if (!quadroTilt) quadroTilt = requestAnimationFrame(inclinar); return }
        if (c !== candidato) { candidato = c; window.clearTimeout(tEntra); tEntra = window.setTimeout(() => { if (candidato === c && c.isConnected) { focar(c); if (!quadroTilt) quadroTilt = requestAnimationFrame(inclinar) } }, 60) }
        return
      }
      candidato = null; window.clearTimeout(tEntra)
      if (atual) { window.clearTimeout(tSai); tSai = window.setTimeout(limpar, 120) }
    }
    el.addEventListener('pointermove', mover, { passive: true })
    el.addEventListener('pointerleave', limpar)
    el.addEventListener('pointerdown', limpar)
    return () => { el.removeEventListener('pointermove', mover); el.removeEventListener('pointerleave', limpar); el.removeEventListener('pointerdown', limpar); cancelAnimationFrame(quadroTilt); window.clearTimeout(tEntra); window.clearTimeout(tSai) }
  }, [carregando, mapas.length, visao]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------------------------------------------------------- salvar
  /** Campos mudados de cada bloco, esperando o envio: só eles vão no PATCH (não apaga a edição de outra pessoa). */
  const pendentes = useRef(new Map<string, Set<keyof NovoBloco>>())
  const salvarDepois = useCallback((id: string, chaves: Array<keyof NovoBloco>, espera = 600) => {
    sujos.current.add(id)
    const p = pendentes.current.get(id) ?? new Set<keyof NovoBloco>(); for (const k of chaves) p.add(k); pendentes.current.set(id, p)
    const t = timers.current.get(id); if (t) clearTimeout(t)
    timers.current.set(id, setTimeout(() => {
      timers.current.delete(id)
      const atual = blocosRef.current[id]; const ks = pendentes.current.get(id); pendentes.current.delete(id)
      if (!atual || !ks?.size) { if (!timers.current.has(id)) sujos.current.delete(id); return }
      const campos: Partial<NovoBloco> = {}
      for (const k of ks) (campos as Record<string, unknown>)[k] = (atual as unknown as Record<string, unknown>)[k]
      void comSalvar(api.alterarBloco(id, campos)).catch(falhou)
        .finally(() => { window.setTimeout(() => { if (!timers.current.has(id) && !pendentes.current.has(id)) sujos.current.delete(id) }, 1500) })
    }, espera))
  }, [api, comSalvar, falhou])
  const blocosRef = useRef(blocos); blocosRef.current = blocos

  const mudarBloco = (id: string, campos: Partial<Bloco>) => {
    setBlocos((s) => (s[id] ? { ...s, [id]: { ...s[id], ...campos } } : s))
    salvarDepois(id, Object.keys(campos) as Array<keyof NovoBloco>)
  }

  // ---------------------------------------------------------------- arrastar
  const erguido = (id: string | null) => {
    area.current?.querySelectorAll('.erguido').forEach((n) => n.classList.remove('erguido'))
    if (id) area.current?.querySelector(`[data-bloco="${id}"]`)?.classList.add('erguido')
  }
  const aoApertarFundo = (e: PE<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return
    pararMovimento(); amostras.current = []
    toques.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) } catch { /* ponteiro já solto */ }
    if (toques.current.size === 2) {
      window.clearTimeout(segurar.current); erguido(null)
      const [a, b] = [...toques.current.values()]
      const p = ponto({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 })
      const v0 = vistaRef.current; pinca.current = { d: Math.hypot(a.x - b.x, a.y - b.y), z: v0.z, cx: p.x, cy: p.y, vx: v0.x, vy: v0.y }
      arrasto.current = null
      return
    }
    const alvo = (e.target as HTMLElement).closest('[data-bloco]') as HTMLElement | null
    const pegaTamanho = (e.target as HTMLElement).closest('[data-tamanho]')
    const b = alvo ? vistos[alvo.dataset.bloco!] : undefined
    // a moldura da etapa se arrasta pelo título (e leva os blocos de dentro); o meio dela move o quadro, como no Miro
    const noTitulo = !!(e.target as HTMLElement).closest('.fe-etapa-cab')
    const pelaMoldura = b?.tipo === 'etapa' && !pegaTamanho && !noTitulo
    /* 03/12/2026 (Tiago: "o título das etapas tá sem formato… não se mexem juntos, sobrepõem"): de longe o
       título é grande e fica onde a gente pega para arrastar o quadro; quem arrastava levava a etapa inteira
       junto sem querer (a 1 e a 5 do mapa do Naor saíram da linha). De longe o título só move o quadro e o
       clique continua voando até a etapa; mover a etapa fica para o zoom de perto. */
    const tituloDeLonge = false
    /* 04/12/2026 (celular): no toque o dedo em cima de um cartão ou do título da etapa ANDA pelo quadro (no
       celular os cartões ocupam quase toda a tela, e o arrasto movia o cartão e gravava a posição sem querer).
       Segurar parado ~0,45 s pega o cartão para mover, como no Miro. A alça de tamanho segue imediata. */
    if (b && !pelaMoldura && !tituloDeLonge && e.pointerType !== 'mouse' && !pegaTamanho) {
      const id = b.id, pid = e.pointerId
      arrasto.current = { modo: 'pan', px: e.clientX, py: e.clientY, ox: vistaRef.current.x, oy: vistaRef.current.y, mexeu: false, toque: { id, titulo: noTitulo } }
      window.clearTimeout(segurar.current)
      segurar.current = window.setTimeout(() => {
        const a = arrasto.current, t = toques.current.get(pid)
        if (!a || a.mexeu || a.toque?.id !== id || !t || toques.current.size !== 1) return
        const bv = vistosRef.current[id]; if (!bv) return
        const filhos = bv.tipo === 'etapa' ? Object.values(vistosRef.current).filter((o) => o.tipo !== 'etapa' && donoDoBloco(o, vistosRef.current) === id).map((o) => ({ id: o.id, x: o.x, y: o.y })) : undefined
        arrasto.current = { modo: 'bloco', id, px: t.x, py: t.y, ox: bv.x, oy: bv.y, mexeu: false, filhos }
        erguido(id)
        try { navigator.vibrate?.(12) } catch { /* sem vibração */ }
      }, 450)
      return
    }
    if (b && !pelaMoldura && !tituloDeLonge) {
      const id = b.id
      /* 04/12/2026 (Tiago: "quando mexo nos cards maiores os menores de dentro se perdem e se bagunçam"): a
         etapa arrastada por cima da vizinha levava, no arrasto seguinte, os cartões da vizinha junto (a 1 do
         mapa do Victor engoliu a "Página do quiz" e "As perguntas"). Agora cada cartão é de UMA etapa só:
         a que contém o centro dele e começa mais perto dele (donoDoBloco). */
      const filhos = b.tipo === 'etapa' && !pegaTamanho ? Object.values(vistos).filter((o) => o.tipo !== 'etapa' && donoDoBloco(o, vistos) === b.id).map((o) => ({ id: o.id, x: o.x, y: o.y })) : undefined
      arrasto.current = { modo: pegaTamanho ? 'tamanho' : 'bloco', id, px: e.clientX, py: e.clientY, ox: pegaTamanho ? largDe(b) : b.x, oy: pegaTamanho ? (b.altura ?? 600) : b.y, mexeu: false, filhos }
    } else {
      arrasto.current = { modo: 'pan', px: e.clientX, py: e.clientY, ox: vistaRef.current.x, oy: vistaRef.current.y, mexeu: false, etapa: tituloDeLonge ? b!.id : undefined }
    }
  }
  const aoMover = (e: PE<HTMLDivElement>) => {
    if (toques.current.has(e.pointerId)) toques.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pinca.current && toques.current.size === 2) {
      const [a, b] = [...toques.current.values()]
      const p = pinca.current, z = dentro(p.z * Math.hypot(a.x - b.x, a.y - b.y) / (p.d || 1), ZMIN, ZMAX), k = z / p.z
      definirVista({ z, x: p.cx - (p.cx - p.vx) * k, y: p.cy - (p.cy - p.vy) * k })
      return
    }
    if (ligando) { const m = noMundo(ponto(e)); setLigando({ ...ligando, x: m.x, y: m.y }); return }
    const a = arrasto.current; if (!a) return
    const dx = naPagina(e.clientX - a.px), dy = naPagina(e.clientY - a.py)
    // a etapa inteira só sai do lugar com um arrasto de verdade (um tremido no clique do título não a tira da linha)
    // no toque o dedo treme: 8 px antes de contar como arrasto (o mouse segue com 4)
    if (!a.mexeu && Math.hypot(dx, dy) < (a.modo === 'bloco' && a.filhos ? 12 : e.pointerType === 'mouse' ? 4 : 8)) return
    a.mexeu = true
    if (a.toque) window.clearTimeout(segurar.current)
    if (a.modo === 'pan') {
      const t = performance.now(); amostras.current.push({ t, x: dx, y: dy })
      while (amostras.current.length > 2 && t - amostras.current[0].t > 100) amostras.current.shift()
      definirVista((v) => ({ ...v, x: a.ox + dx, y: a.oy + dy }))
    } else if (a.id) {
      // o cartão segue o mouse, mas o quadro recalcula no máximo uma vez por quadro de tela
      ultimoArrasto.current = { dx, dy }
      if (!quadroArrasto.current) quadroArrasto.current = requestAnimationFrame(() => {
        quadroArrasto.current = 0
        const m = ultimoArrasto.current, at = arrasto.current; if (!m || !at?.id) return
        const z = vistaRef.current.z
        if (at.modo === 'bloco') setBlocos((s) => {
          if (!s[at.id!]) return s
          const n = { ...s, [at.id!]: { ...s[at.id!], x: at.ox + m.dx / z, y: at.oy + m.dy / z } }
          for (const f of at.filhos ?? []) if (n[f.id]) n[f.id] = { ...n[f.id], x: f.x + m.dx / z, y: f.y + m.dy / z }
          return n
        })
        else setBlocos((s) => (s[at.id!] ? { ...s, [at.id!]: { ...s[at.id!], largura: Math.max(320, at.ox + m.dx / z), altura: Math.max(220, at.oy + m.dy / z) } } : s))
      })
    }
  }
  const aoSoltar = (e: PE<HTMLDivElement>) => {
    window.clearTimeout(segurar.current); erguido(null)
    toques.current.delete(e.pointerId)
    if (toques.current.size < 2) pinca.current = null
    if (ligando) {
      const alvo = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest('[data-bloco]') as HTMLElement | null
      const para = alvo?.dataset.bloco
      const de = ligando.de
      setLigando(null)
      if (para && para !== de && blocos[para]?.tipo !== 'etapa' && mapaId) {
        if (Object.values(ligacoes).some((l) => l.de === de && l.para === para)) { avisar('Esses dois blocos já estão ligados.'); return }
        const rotulo = blocos[de]?.tipo === 'condicao' ? (Object.values(ligacoes).some((l) => l.de === de && l.rotulo === 'Sim') ? 'Não' : 'Sim') : ''
        void comSalvar(api.ligar(mapaId, de, para, rotulo)).then((l) => setLigacoes((s) => ({ ...s, [l.id]: l }))).catch(falhou)
      }
      return
    }
    const a = arrasto.current
    // a última posição do cartão entra antes de soltar (o quadro de tela pendente usa o arrasto)
    if (quadroArrasto.current && a?.id && ultimoArrasto.current) {
      cancelAnimationFrame(quadroArrasto.current); quadroArrasto.current = 0
      const m = ultimoArrasto.current, z = vistaRef.current.z
      if (a.modo === 'bloco') setBlocos((s) => {
        if (!s[a.id!]) return s
        const n = { ...s, [a.id!]: { ...s[a.id!], x: a.ox + m.dx / z, y: a.oy + m.dy / z } }
        for (const f of a.filhos ?? []) if (n[f.id]) n[f.id] = { ...n[f.id], x: f.x + m.dx / z, y: f.y + m.dy / z }
        return n
      })
      else setBlocos((s) => (s[a.id!] ? { ...s, [a.id!]: { ...s[a.id!], largura: Math.max(320, a.ox + m.dx / z), altura: Math.max(220, a.oy + m.dy / z) } } : s))
    }
    const ultimo = ultimoArrasto.current
    ultimoArrasto.current = null
    arrasto.current = null
    if (!a) return
    if (a.modo === 'bloco' && a.mexeu) setSolto((n) => n + 1)
    // soltou o fundo andando: o quadro continua e para devagar (como no iPhone)
    if (a.modo === 'pan' && a.mexeu) {
      const am = amostras.current, f = am[am.length - 1], i = am[0]
      const dt = f && i ? f.t - i.t : 0
      if (dt > 8 && performance.now() - f.t < 60) {
        let vx = (f.x - i.x) / dt, vy = (f.y - i.y) / dt
        if (Math.hypot(vx, vy) > 0.25) {
          let antes = performance.now()
          const deslizar = (agora: number) => {
            const d = Math.min(48, agora - antes); antes = agora
            const v = vistaRef.current; aplicar({ ...v, x: v.x + vx * d, y: v.y + vy * d })
            const atrito = Math.exp(-d / 325); vx *= atrito; vy *= atrito
            inercia.current = Math.hypot(vx, vy) > 0.02 ? requestAnimationFrame(deslizar) : 0
          }
          inercia.current = requestAnimationFrame(deslizar)
        }
      }
    }
    if (!a.mexeu) {
      // o toque rápido no cartão abre o painel; no título da etapa leva a câmera até ela
      if (a.modo === 'pan' && a.toque && vistos[a.toque.id]) {
        const b = vistos[a.toque.id]
        if (b.tipo === 'etapa' && a.toque.titulo) { setSel(null); irParaEtapa(b) }
        else { setSel({ tipo: 'bloco', id: b.id }); setPaleta(false); setTocar(null) }
        return
      }
      if (a.modo === 'pan' && a.etapa && vistos[a.etapa]) { setSel(null); irParaEtapa(vistos[a.etapa]) }
      else if (a.modo === 'pan') setSel(null)
      else if (a.id) {
        // um clique (sem arrastar) no título da etapa leva a câmera até ela (sem abrir o painel por cima);
        // o resto da moldura e os cartões continuam abrindo o painel
        const b = vistos[a.id], noTitulo = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest('.fe-etapa-cab')
        if (b?.tipo === 'etapa' && noTitulo) { setSel(null); irParaEtapa(b) }
        else { setSel({ tipo: 'bloco', id: a.id }); setPaleta(false); setTocar(null) }
      }
      return
    }
    // 04/12/2026: a etapa esticada por cima de outra volta ao tamanho de antes
    if (a.id && a.modo === 'tamanho' && blocosRef.current[a.id]?.tipo === 'etapa') {
      const z = vistaRef.current.z, b0 = blocosRef.current[a.id]
      const b = ultimo ? { ...b0, largura: Math.max(320, a.ox + ultimo.dx / z), altura: Math.max(220, a.oy + ultimo.dy / z) } : b0
      const outra = cobriuMais({ ...b0, largura: a.ox, altura: a.oy }, b, vistosRef.current)
      if (outra) {
        setBlocos((s) => (s[a.id!] ? { ...s, [a.id!]: { ...s[a.id!], largura: a.ox, altura: a.oy } } : s))
        avisar(`A etapa ficaria em cima de "${outra.titulo}". Voltei ao tamanho de antes.`)
        return
      }
    }
    // 04/12/2026: a etapa solta por cima de outra volta para onde estava (com os cartões dela)
    if (a.id && a.modo === 'bloco' && a.filhos) {
      const z = vistaRef.current.z, b0 = blocosRef.current[a.id]
      // a posição final (o último setBlocos ainda não desenhou)
      const b = b0 && (ultimo ? { ...b0, x: a.ox + ultimo.dx / z, y: a.oy + ultimo.dy / z } : b0)
      const outra = b && cobriuMais({ ...b0, x: a.ox, y: a.oy }, b, vistosRef.current)
      if (b && outra) {
        setBlocos((s) => {
          const n = { ...s }
          if (n[a.id!]) n[a.id!] = { ...n[a.id!], x: a.ox, y: a.oy }
          for (const f of a.filhos ?? []) if (n[f.id]) n[f.id] = { ...n[f.id], x: f.x, y: f.y }
          return n
        })
        avisar(`A etapa ficaria em cima de "${outra.titulo}". Voltei para o lugar: solte num espaço livre.`)
        return
      }
    }
    // a etapa solta perto da linha das outras encaixa nela (os títulos ficam todos na mesma altura)
    if (a.id && a.modo === 'bloco' && a.filhos) setBlocos((s) => {
      const b = s[a.id!]; if (!b) return s
      const linha = linhaDasEtapas(Object.values(s).filter((o) => o.tipo === 'etapa' && o.id !== b.id))
      const dy = linha == null ? 0 : linha - b.y
      if (!dy || Math.abs(dy) > ENCAIXE) return s
      const n = { ...s, [b.id]: { ...b, y: b.y + dy } }
      for (const f of a.filhos ?? []) if (n[f.id]) n[f.id] = { ...n[f.id], y: n[f.id].y + dy }
      return n
    })
    if (a.id) { salvarDepois(a.id, a.modo === 'tamanho' ? ['largura', 'altura'] : ['x', 'y'], 50); for (const f of a.filhos ?? []) salvarDepois(f.id, ['x', 'y'], 80) }
  }

  const comecarLigacao = (e: PE, de: string) => {
    e.stopPropagation()
    try { (area.current as HTMLElement).setPointerCapture?.(e.pointerId) } catch { /* ponteiro já solto */ }
    const m = noMundo(ponto(e)); setLigando({ de, x: m.x, y: m.y })
  }

  // ---------------------------------------------------------------- criar e apagar
  const criar = async (tipo: TipoBloco) => {
    if (!mapaId) return
    setPaleta(false)
    const el = area.current; const r = el?.getBoundingClientRect()
    const c = noMundo({ x: r ? naPagina(r.width) / 2 : 400, y: r ? naPagina(r.height) / 2 : 300 })
    const t = TIPO[tipo]
    const novo: NovoBloco = { id: novoId(), tipo, titulo: t.nome, subtitulo: '', situacao: 'construir', x: c.x - (t.largura ?? LARG) / 2, y: c.y - 60, largura: tipo === 'etapa' ? 900 : null, altura: tipo === 'etapa' ? 600 : null, conteudo: {}, metrica: null }
    try { const b = await comSalvar(api.criarBloco(mapaId, novo)); setBlocos((s) => ({ ...s, [b.id]: b })); setSel({ tipo: 'bloco', id: b.id }); setAba('editar') } catch (e) { falhou(e) }
  }
  const duplicar = async (id: string) => {
    const b = blocos[id]; if (!b || !mapaId) return
    const { id: _id, mapaId: _m, atualizadoEm: _a, ...resto } = b
    try { const n = await comSalvar(api.criarBloco(mapaId, { ...resto, id: novoId(), x: b.x + 40, y: b.y + 40, titulo: `${b.titulo} (cópia)` })); setBlocos((s) => ({ ...s, [n.id]: n })); setSel({ tipo: 'bloco', id: n.id }) } catch (e) { falhou(e) }
  }
  const apagarBloco = async (id: string) => {
    const b = blocos[id]; if (!b || !mapaId) return
    const ls = Object.values(ligacoes).filter((l) => l.de === id || l.para === id)
    setBlocos((s) => { const n = { ...s }; delete n[id]; return n })
    setLigacoes((s) => { const n = { ...s }; for (const l of ls) delete n[l.id]; return n })
    setSel(null); setApagados((a) => [...a, id])
    try {
      await comSalvar(api.apagarBloco(id))
      avisar(`"${b.titulo || TIPO[b.tipo].nome}" apagado.`, () => {
        const { mapaId: _m, atualizadoEm: _a, ...resto } = b
        void comSalvar(api.criarBloco(mapaId, resto)).then(async (nb) => {
          setApagados((a) => a.filter((x) => x !== nb.id))
          setBlocos((s) => ({ ...s, [nb.id]: nb }))
          const nl = (await Promise.all(ls.map((l) => api.ligar(mapaId, l.de, l.para, l.rotulo).catch(() => null)))).filter(Boolean) as Ligacao[]
          setLigacoes((s) => ({ ...s, ...Object.fromEntries(nl.map((x) => [x.id, x])) }))
          setAviso(null)
        }).catch(falhou)
      })
    } catch (e) { falhou(e) }
  }
  const apagarLigacao = async (id: string) => {
    setLigacoes((s) => { const n = { ...s }; delete n[id]; return n }); setSel(null)
    try { await comSalvar(api.desligar(id)) } catch (e) { falhou(e) }
  }

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const t = e.target instanceof HTMLElement ? e.target : document.body
      if (t.closest('input, textarea, select, [contenteditable="true"]')) return
      // tela cheia funciona mesmo com o foco num botão (o próprio botão de tela cheia, por exemplo)
      if (e.key === 'Escape' && cheia && !document.fullscreenElement) { setCheia(false); return }
      if ((e.key === 'f' || e.key === 'F') && !e.metaKey && !e.ctrlKey && !e.altKey && !t.closest('.fe-painel')) { e.preventDefault(); alternarCheia(); return }
      if (t.closest('button, .fe-painel')) return
      if ((e.key === 'Delete' || e.key === 'Backspace') && sel) { e.preventDefault(); if (sel.tipo === 'bloco') void apagarBloco(sel.id); else void apagarLigacao(sel.id) }
      else if (e.key === 'Escape') { setSel(null); setPaleta(false); setLigando(null) }
      else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd' && sel?.tipo === 'bloco') { e.preventDefault(); void duplicar(sel.id) }
      else if (e.key === '+' || e.key === '=') zoomEm(1.2)
      else if (e.key === '-') zoomEm(1 / 1.2)
      else if (e.key === '0') enquadrar()
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }) // eslint-disable-line react-hooks/exhaustive-deps

  /** Organiza cada etapa em até 2 colunas (pela posição atual) e alinha as etapas lado a lado. */
  const organizar = async () => {
    const atual = Object.values(blocosRef.current)
    const es = atual.filter((b) => b.tipo === 'etapa').sort((a, b) => a.x - b.x)
    if (!es.length) { avisar('Sem etapas para organizar: crie uma moldura de etapa primeiro.'); return }
    const muda: Record<string, Partial<Bloco>> = {}
    const usados = new Set<string>()
    let xE = es[0].x
    for (const e of es) {
      const meus = atual.filter((b) => b.tipo !== 'etapa' && !usados.has(b.id) && b.x >= e.x - 20 && b.x < e.x + largDe(e) && b.y >= e.y - 20 && b.y < e.y + (e.altura ?? 600))
      meus.forEach((b) => usados.add(b.id))
      const meio = e.x + largDe(e) / 2
      const cols = meus.some((b) => b.x + largDe(b) / 2 > meio) && meus.some((b) => b.x + largDe(b) / 2 <= meio) ? 2 : 1
      let alt = 0
      for (let c = 0; c < cols; c++) {
        let y = e.y + 270
        for (const b of meus.filter((m) => (cols === 1 ? true : c === 0 ? m.x + largDe(m) / 2 <= meio : m.x + largDe(m) / 2 > meio)).sort((a, z) => a.y - z.y)) {
          muda[b.id] = { x: xE + 40 + c * 330, y }
          // a altura do cartão de perto (com o mockup), mesmo se o zoom de agora mostra o cartão compacto
          y += Math.max(alturas[b.id] ?? 0, COM_VITRINE.has(b.tipo) ? 500 : 210) + 34
        }
        alt = Math.max(alt, y - e.y)
      }
      const larg = 40 + Math.max(2, cols) * 330 + 10
      muda[e.id] = { x: xE, largura: larg, altura: Math.max(320, alt + 20) }
      xE += larg + 160
    }
    suavizar()
    setBlocos((s) => { const n = { ...s }; for (const [id, c] of Object.entries(muda)) if (n[id]) n[id] = { ...n[id], ...c }; return n })
    for (const [id, c] of Object.entries(muda)) salvarDepois(id, Object.keys(c) as Array<keyof NovoBloco>, 120)
    window.setTimeout(() => enquadrar(), 450)
  }

  // ---------------------------------------------------------------- funis
  /** Os cartões de anúncio passam para a rede da fonte (o logo e o mockup do cartão seguem a rede). */
  const paraAFonte = (bs: NovoBloco[], f: FonteDoFunil) => (REDES_DE_ANUNCIO.includes(f.rede)
    ? bs.map((b) => (b.tipo === 'anuncio' ? { ...b, conteudo: { ...b.conteudo, rede: f.rede } } : b)) : bs)
  const abrirMapa = (m: Mapa) => { setMapas((s) => [...s.filter((x) => x.id !== m.id), m]); setMapaId(m.id) }
  const novoFunil = async (comModelo: boolean, f: FonteDoFunil = fonteDoFunil) => {
    try {
      const m = await comSalvar(api.criarMapa(comModelo ? 'Funil perpétuo do Naor · Webinário' : `Novo funil · ${f.nome}`, comModelo ? 'n' : (mapa?.parceiro ?? (parceiro || null)), f.id))
      if (comModelo) {
        const { blocos: bs0, ligacoes: ls } = modeloDoFunilPerpetuo(novoId)
        const bs = paraAFonte(bs0, f)
        await comSalvar(api.criarBlocos(m.id, bs))
        await comSalvar(api.criarLigacoes(m.id, ls))
      }
      setMapas((s) => [...s.filter((x) => x.id !== m.id), m]); setMapaId(m.id)
      gravar(`funil-vista-${m.id}`, '')
    } catch (e) { falhou(e) }
  }
  // ---------------------------------------------------------------- fontes (04/12/2026)
  /** Abre o funil da fonte: o último aberto nela, senão o do mesmo parceiro, senão o primeiro. */
  const escolherFonte = (f: FonteDoFunil) => {
    if (f.id === 'email' && api.emails && !mapas.some((m) => fonteDoMapa(m).id === 'email')) { setSel(null); setVisao('emails'); return }
    if (visao === 'emails') setVisao('quadro')
    const daFonte = mapasDoAcesso.filter((m) => fonteDoMapa(m).id === f.id)
    const ultimo = ler(`funil-mapa-${f.id}`)
    const m = daFonte.find((x) => x.id === ultimo) ?? daFonte.find((x) => x.parceiro === mapa?.parceiro) ?? daFonte[0]
    if (m) setMapaId(m.id)
  }
  /** Um funil novo para a fonte, copiando etapas, cartões e setas do funil aberto (o original não muda). */
  const copiarParaFonte = async (f: FonteDoFunil) => {
    if (!mapa) return
    try {
      const m = await comSalvar(api.criarMapa(nomeParaFonte(mapa.nome, f), mapa.parceiro, f.id))
      const ids = new Map<string, string>()
      const bs: NovoBloco[] = Object.values(blocos).map((b) => {
        const id = novoId(); ids.set(b.id, id)
        return { id, tipo: b.tipo, titulo: b.titulo, subtitulo: b.subtitulo, situacao: b.situacao, x: b.x, y: b.y, largura: b.largura, altura: b.altura, conteudo: structuredClone(b.conteudo), metrica: b.metrica ? { ...b.metrica } : null }
      })
      await comSalvar(api.criarBlocos(m.id, paraAFonte(bs, f)))
      await comSalvar(api.criarLigacoes(m.id, Object.values(ligacoes).filter((l) => ids.has(l.de) && ids.has(l.para)).map((l) => ({ de: ids.get(l.de)!, para: ids.get(l.para)!, rotulo: l.rotulo }))))
      const vista = ler(`funil-vista-${mapa.id}`); if (vista) gravar(`funil-vista-${m.id}`, vista)
      abrirMapa(m)
      avisar(`Pronto: o funil do ${f.nome} nasceu como cópia de "${mapa.nome}".`)
    } catch (e) { falhou(e) }
  }
  const moverParaFonte = async (f: FonteDoFunil) => {
    if (!mapa) return
    const antes = fonteDoMapa(mapa)
    try {
      const m = await comSalvar(api.mudarFonte(mapa.id, f.id))
      setMapas((s) => s.map((x) => (x.id === m.id ? m : x)))
      avisar(`"${m.nome}" agora é do ${f.nome}.`, () => { void api.mudarFonte(m.id, antes.id).then((v) => setMapas((s) => s.map((x) => (x.id === v.id ? v : x)))).catch(falhou) })
    } catch (e) { falhou(e) }
  }
  const mapa = mapas.find((m) => m.id === mapaId) ?? null

  // ---------------------------------------------------------------- desenho
  const selBloco = sel?.tipo === 'bloco' ? blocos[sel.id] ?? null : null
  const selLig = sel?.tipo === 'ligacao' ? ligacoes[sel.id] ?? null : null

  const medir = useCallback((id: string, h: number) => {
    setAlturas((s) => (Math.abs((s[id] ?? 0) - h) > 1 ? { ...s, [id]: h } : s))
  }, [])
  const alternarCheia = () => {
    if (cheia) { if (document.fullscreenElement) void document.exitFullscreen?.(); setCheia(false); return }
    // a tela cheia da página vale sempre (iPhone não tem a do sistema); a do sistema entra junto quando o navegador deixa
    setCheia(true)
    void raiz.current?.requestFullscreen?.().catch(() => { /* fica a tela cheia da página */ })
  }
  const acoesRef = useRef({ ligar: (_e: PE, _id: string) => {}, editar: (_id: string) => {}, tocar: (_id: string) => {} })
  // o mesmo objeto enquanto o cartão e os números não mudam: arrastar um cartão não redesenha os outros
  const cachePixel = useRef(new Map<string, { b: Bloco; d: DetalhesDoFunil | null; p: string; dn: string; v: PixelDoBloco | null }>())
  // 11/12/2026: de qual cartão é cada anúncio da Meta (um cartão só por anúncio); a chave muda só quando os donos mudam
  const donos = useMemo(() => donoDosAnuncios(lista, detalhes), [lista, detalhes])
  const chaveDosDonos = useMemo(() => [...donos].map(([a, b]) => `${a}:${b}`).join(','), [donos])
  const pixels = useMemo(() => {
    const r: Record<string, PixelDoBloco | null> = {}, c = cachePixel.current
    for (const b of lista) {
      if (b.tipo === 'etapa') continue
      const o = c.get(b.id)
      if (o && o.d === detalhes && o.p === parceiro && o.dn === chaveDosDonos && o.b.conteudo === b.conteudo && o.b.titulo === b.titulo && o.b.tipo === b.tipo) { r[b.id] = o.v; continue }
      const v = pixelDoBloco(b, detalhes, parceiro, donos); c.set(b.id, { b, d: detalhes, p: parceiro, dn: chaveDosDonos, v }); r[b.id] = v
    }
    return r
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `donos` muda junto com a chave
  }, [lista, detalhes, parceiro, chaveDosDonos])
  const acoes = useMemo(() => ({ ligar: (e: PE, id: string) => acoesRef.current.ligar(e, id), editar: (id: string) => acoesRef.current.editar(id), tocar: (id: string) => acoesRef.current.tocar(id), medir }), [medir])

  const setas = useMemo(() => Object.values(ligacoes).map((l) => {
    const a = vistos[l.de], b = vistos[l.para]
    if (!a || !b) return null
    const ca = caixa(a), cb = caixa(b)
    // 04/12/2026: a seta que volta (destino à esquerda da origem, como Campanha → anúncio) saía pela direita, dava
    // a volta e atravessava o cartão de destino por cima do título. Agora sai pela esquerda e entra pela direita.
    const voltando = cb.x + cb.w / 2 < ca.x
    const x1 = voltando ? ca.x : ca.x + ca.w, y1 = ca.y + Math.min(ca.h / 2, 60), x2 = voltando ? cb.x + cb.w : cb.x, y2 = cb.y + Math.min(cb.h / 2, 60)
    const meio = (voltando ? -1 : 1) * Math.max(voltando ? 24 : 60, Math.abs(x2 - x1) / 2)
    const d = `M${x1},${y1} C${x1 + meio},${y1} ${x2 - meio},${y2} ${x2},${y2}`
    const va = valorDe(a.metrica), vb = valorDe(b.metrica)
    const pct = va && vb != null && va > 0 && vb <= va && a.metrica?.fonte !== 'meta_gasto' ? `${((vb / va) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%` : ''
    const rot = [l.rotulo, pct].filter(Boolean).join(' · ')
    return { l, d, x1, y1, x2, y2, meio, mx: (x1 + x2) / 2, my: (y1 + y2) / 2, rot, ativa: sel?.id === l.id || sel?.id === a.id || sel?.id === b.id }
  }).filter(Boolean) as Array<{ l: Ligacao; d: string; x1: number; y1: number; x2: number; y2: number; meio: number; mx: number; my: number; rot: string; ativa: boolean }>, [ligacoes, vistos, caixa, valorDe, sel])

  // o fluxo de cada seta: o número do bloco de destino ou, sem ele, quem entra na etapa do destino
  const etapaDe = (b: Bloco) => etapas.find((e) => b.x >= e.x && b.y >= e.y && b.x < e.x + largDe(e) && b.y < e.y + (e.altura ?? 600))
  const fluxoDe = (l: Ligacao): number => {
    const b = blocos[l.para]; if (!b) return 0
    const v = valorDe(b.metrica); if (v != null) return v
    const e = etapaDe(b); const le = e ? lerEtapa(e, numeros) : null
    return le?.entrada ?? 0
  }
  const caminhos = useMemo(() => setas.map((s) => ({ id: s.l.id, x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2, m: s.meio, f: fluxoDe(s.l) })), [setas, numeros]) // eslint-disable-line react-hooks/exhaustive-deps
  // 01/12/2026: a seta engrossa onde passa mais gente (raiz quadrada: a diferença aparece, e a seta fina ainda se vê)
  const espessura = useMemo(() => {
    const maior = Math.max(1, ...caminhos.map((c) => c.f || 0))
    return caminhos.map((c) => { if (!(c.f > 0)) return null; const k = Math.sqrt(c.f / maior); return { w: +(1.8 + 8 * k).toFixed(2), o: +(0.6 + 0.4 * k).toFixed(2) } })
  }, [caminhos])
  const ralos = useMemo(() => etapas.map((e) => {
    const l = lerEtapa(e, numeros)
    if (!l || l.mesmaFonte || l.entrada == null || l.saida == null || l.saida >= l.entrada) return null
    const sairam = l.entrada - l.saida
    return { x: e.x + largDe(e) / 2, y: e.y + (e.altura ?? 600), k: Math.max(2, Math.min(9, Math.round(Math.log10(sairam + 1) * 2.4))) }
  }).filter(Boolean) as Array<{ x: number; y: number; k: number }>, [etapas, numeros])
  const ligandoDe = ligando ? blocos[ligando.de] : null
  const linhaTemp = ligando && ligandoDe ? (() => { const c = caixa(ligandoDe); const x1 = c.x + c.w, y1 = c.y + Math.min(c.h / 2, 60); return `M${x1},${y1} C${x1 + 80},${y1} ${ligando.x - 80},${ligando.y} ${ligando.x},${ligando.y}` })() : ''

  // minimapa
  const mini = useMemo(() => {
    if (!lista.length) return null
    const cs = lista.map(caixa)
    const minX = Math.min(...cs.map((c) => c.x)), minY = Math.min(...cs.map((c) => c.y))
    const maxX = Math.max(...cs.map((c) => c.x + c.w)), maxY = Math.max(...cs.map((c) => c.y + c.h))
    const k = Math.min(200 / (maxX - minX || 1), 120 / (maxY - minY || 1))
    return { minX, minY, k, w: (maxX - minX) * k, h: (maxY - minY) * k }
  }, [lista, caixa])
  miniRef.current = mini
  const [tamArea, setTamArea] = useState({ w: 1000, h: 700 })
  useEffect(() => {
    const el = area.current; if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => { const r = el.getBoundingClientRect(); const t = { w: naPagina(r.width), h: naPagina(r.height) }; tamRef.current = t; setTamArea(t); pintar() })
    ro.observe(el); return () => ro.disconnect()
  }, [carregando])

  const contagem = useMemo(() => {
    const c: Partial<Record<Situacao, number>> = {}
    for (const b of lista) if (b.tipo !== 'etapa' && b.tipo !== 'nota') c[b.situacao] = (c[b.situacao] ?? 0) + 1
    return c
  }, [lista])

  acoesRef.current = {
    ligar: comecarLigacao,
    editar: (id) => { setSel({ tipo: 'bloco', id }); setAba('editar'); setTocar(null) },
    tocar: (id) => { setSel({ tipo: 'bloco', id }); setAba('previa'); setPaleta(false); setTocar(id) },
  }
  const v = vistaRef.current

  if (erro) return <div className="fe-vazio"><h3>Não deu para abrir o editor</h3><p>{erro}</p></div>
  if (!carregando && !mapas.length) return <div className="fe-vazio">
    <h3>Nenhum funil desenhado ainda</h3>
    <p>Comece pelo modelo do funil perpétuo do Naor (anúncio, página, agenda, WhatsApp, e-mails, aula, oferta e ativação) ou por um quadro em branco.</p>
    <div className="fe-vazio-acoes"><button className="fe-btn ouro" onClick={() => void novoFunil(true)}>Criar o funil do Naor (modelo pronto)</button><button className="fe-btn" onClick={() => void novoFunil(false)}>Quadro em branco</button></div>
  </div>

  return <ParceiroDoFunil.Provider value={mapa?.parceiro ?? null}><div ref={raiz} className={`fe fe-v-${visao} ${sel && visao === 'quadro' ? 'com-painel' : ''} ${cheia ? 'cheia' : ''}`}>
    <div className={`fe-barra ${telaLarga ? 'fe-b2' : ''}`}>
      <SeletorDeFontes mapas={mapasDoAcesso} atual={mapa} contagem={contagemViva} aoEscolher={escolherFonte}
        ativaForcada={visao === 'emails' ? 'email' : null}
        automatica={api.emails ? { fonte: 'email', nome: 'E-mails enviados', detalhe: emailsEnviados ? `${emailsEnviados.tipos.reduce((a, t) => a + t.enviados, 0).toLocaleString('pt-BR')} enviados no período` : 'Ao vivo, desde 08/12' } : null}
        aoCopiar={(f) => void copiarParaFonte(f)} aoCriarEmBranco={(f) => void novoFunil(false, f)} aoMover={(f) => void moverParaFonte(f)} />
      <div className="fe-grupo fe-g-mapa">
        {renomeando && mapa
          ? <input className="fe-nome" autoFocus defaultValue={mapa.nome} onBlur={(e) => { setRenomeando(false); const v = e.target.value.trim(); if (v && v !== mapa.nome) void comSalvar(api.renomearMapa(mapa.id, v)).then((m) => setMapas((s) => s.map((x) => (x.id === m.id ? m : x)))).catch(falhou) }} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
          : <select className="fe-sel" value={mapaId ?? ''} onChange={(e) => { if (e.target.value === '__novo') void novoFunil(false); else if (e.target.value === '__modelo') void novoFunil(true); else setMapaId(e.target.value) }} aria-label="Funil">
            {mapasDoAcesso.filter((m) => fonteDoMapa(m).id === fonteDoFunil.id).map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
            <option value="__novo">+ Novo funil em branco ({fonteDoFunil.nome})</option>
            <option value="__modelo">+ Novo a partir do modelo do Naor</option>
          </select>}
        <button className="fe-btn icone" title="Renomear o funil" aria-label="Renomear o funil" onClick={() => setRenomeando(true)}><ILapis /></button>
        {confirmarApagarMapa && mapa
          ? <span className="fe-confirma">Apagar "{mapa.nome}" e todos os blocos? <button className="fe-btn perigo" onClick={() => { setConfirmarApagarMapa(false); void comSalvar(api.apagarMapa(mapa.id)).then(() => { const resto = mapas.filter((x) => x.id !== mapa.id); setMapas(resto); setMapaId(resto[0]?.id ?? null); setBlocos({}); setLigacoes({}) }).catch(falhou) }}>Apagar</button><button className="fe-btn" onClick={() => setConfirmarApagarMapa(false)}>Cancelar</button></span>
          : <button className="fe-btn icone" title="Apagar este funil" aria-label="Apagar este funil" onClick={() => setConfirmarApagarMapa(true)}><ILixo /></button>}
      </div>
      <div className="fe-visoes" role="tablist" aria-label="Visão">
        {([['quadro', 'Quadro'], ['funil', 'Funil e números'], ['paginas', 'Páginas e mensagens'], ...(api.retencao && medida ? [['vsl', 'Retenção da VSL']] as const : []), ...(api.emails ? [['emails', 'E-mails']] as const : [])] as const).map(([v, nome]) => <button key={v} role="tab" aria-selected={visao === v} className={visao === v ? 'on' : ''} onClick={() => setVisao(v)}>{nome}</button>)}
      </div>
      <div className="fe-grupo fe-g-blocos">
        <div className="fe-paleta-ancora">
          <button className="fe-btn ouro" onClick={() => setPaleta((p) => !p)}>+ Bloco</button>
          {paleta && <div className="fe-paleta" role="menu">{TIPOS.map((t) => <button key={t.id} role="menuitem" onClick={() => void criar(t.id)}><SeloDoBloco tipo={t.id} /><span><b>{t.nome}</b><small>{t.explica}</small></span></button>)}</div>}
        </div>
        <select className="fe-sel" value="" onChange={(e) => { const b = vistos[e.target.value]; if (b) irParaEtapa(b) }} aria-label="Ir para a etapa">
          <option value="">Ir para a etapa…</option>
          {etapas.map((b) => <option key={b.id} value={b.id}>{b.titulo}</option>)}
        </select>
      </div>
      {!telaLarga && <div className="fe-grupo fe-g-numeros">
        {parceiros.length > 1 && <select className="fe-sel" value={parceiro} onChange={(e) => setParceiro(e.target.value)} aria-label="Números de">{parceiros.map((p) => <option key={p.codigo} value={p.codigo}>{p.nome}</option>)}</select>}
        <SeletorDePeriodo periodo={periodo} escolha={escolha} aoMudar={setPeriodo} aoEscolher={setEscolha} />
        {campanhas.length > 0 && <SeletorDeCampanha campanhas={campanhas} valor={campanha} aoMudar={setCampanha} />}
        {desdeDoMapa && inicio === desdeDoMapa && <span className="fe-desde" title="Este funil começou do zero nesse dia: os números antigos não entram">Contando desde {desdeDoMapa.slice(8, 10)}/{desdeDoMapa.slice(5, 7)}</span>}
        <button className={`fe-btn ${cheia ? 'on' : ''}`} title="Tecla F" onClick={alternarCheia}>{cheia ? '⤡ Sair da tela cheia' : '⤢ Tela cheia'}</button>
        <span className={`fe-salvo ${salvando > 0 ? 'on' : ''}`}>{salvando > 0 ? 'Salvando…' : 'Tudo salvo'}</span>
      </div>}
    </div>

    {telaLarga
      // tela larga: uma faixa só, em três grupos com nome (números · blocos · quadro); as dicas viram o botão de ajuda
      ? <div className="fe-legenda fe-faixa">
        <div className="fe-fx-grupo">
          <small>Números</small>
          {parceiros.length > 1 && <select className="fe-sel" value={parceiro} onChange={(e) => setParceiro(e.target.value)} aria-label="Números de">{parceiros.map((p) => <option key={p.codigo} value={p.codigo}>{p.nome}</option>)}</select>}
          <SeletorDePeriodo periodo={periodo} escolha={escolha} aoMudar={setPeriodo} aoEscolher={setEscolha} />
        {campanhas.length > 0 && <SeletorDeCampanha campanhas={campanhas} valor={campanha} aoMudar={setCampanha} />}
          {desdeDoMapa && inicio === desdeDoMapa && <span className="fe-desde" title="Este funil começou do zero nesse dia: os números antigos não entram">Desde {desdeDoMapa.slice(8, 10)}/{desdeDoMapa.slice(5, 7)}</span>}
          {medida && <span className="fe-aovivo-sel" title="Os números buscam de novo a cada 30 segundos"><i />Ao vivo{atualizado ? ` · ${atualizado.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}` : ''}</span>}
        </div>
        <div className="fe-fx-grupo">
          <small>Blocos</small>
          {(Object.keys(NOME_DA_SITUACAO) as Situacao[]).filter((x) => (contagem[x] ?? 0) > 0).map((x) => <span key={x} className={`fe-sit ${x}`}>{NOME_DA_SITUACAO[x]} · {contagem[x]}</span>)}
          {(Object.keys(NOME_DA_SITUACAO) as Situacao[]).every((x) => !(contagem[x] ?? 0)) && <span className="fe-fx-vazio">Nenhum ainda</span>}
        </div>
        <div className="fe-fx-grupo fe-fx-fim">
          <small>Quadro</small>
          <div className="fe-seg fe-so-mouse" role="group" aria-label="O que a rolagem do mouse faz">
            <button type="button" className={roda === 'zoom' ? 'on' : ''} onClick={() => setRoda('zoom')} title="A rolagem aproxima e afasta">Rolar aproxima</button>
            <button type="button" className={roda === 'mover' ? 'on' : ''} onClick={() => setRoda('mover')} title="A rolagem anda pelo quadro">Rolar move</button>
          </div>
          <button className="fe-btn mini" onClick={() => void organizar()} title="Alinha os blocos de cada etapa">Organizar</button>
          <button className={`fe-btn mini fe-chave ${movimento ? 'on' : ''}`} aria-pressed={movimento} onClick={() => { gravar('funil-movimento-celular', 'escolhido'); setMovimento((m) => !m) }} title="Liga ou desliga a animação das pessoas andando pelo funil"><i />Movimento</button>
          <button className={`fe-btn mini ${cheia ? 'on' : ''}`} title="Tela cheia (tecla F)" onClick={alternarCheia}><ICheia sair={cheia} />{cheia ? 'Sair' : 'Tela cheia'}</button>
          <div className="fe-ajuda-ancora">
            <button className={`fe-btn mini icone ${ajuda ? 'on' : ''}`} aria-label="Atalhos do quadro" aria-expanded={ajuda} title="Atalhos do quadro" onClick={() => setAjuda((a) => !a)}>?</button>
            {ajuda && <div className="fe-ajuda" role="dialog" aria-label="Atalhos do quadro" onPointerDown={(e) => e.stopPropagation()}>
              <b>Atalhos do quadro</b>
              <ul>
                <li><kbd>Rolagem</kbd>{roda === 'zoom' ? 'aproxima e afasta' : 'anda pelo quadro (Ctrl/⌘ + rolagem aproxima)'}</li>
                <li><kbd>Arrastar o fundo</kbd>anda pelo quadro</li>
                <li><kbd>Clique no nome da etapa</kbd>vai até ela</li>
                <li><kbd>2 cliques</kbd>abre a edição</li>
                <li><kbd>Clique num número</kbd>mostra as pessoas</li>
                <li><kbd>F</kbd>tela cheia</li>
                <li><kbd>0</kbd>enquadra tudo</li>
              </ul>
            </div>}
          </div>
          <span className={`fe-salvo ${salvando > 0 ? 'on' : ''}`}><i />{salvando > 0 ? 'Salvando…' : 'Tudo salvo'}</span>
        </div>
      </div>
      : <div className="fe-legenda">
        {(Object.keys(NOME_DA_SITUACAO) as Situacao[]).map((s) => <span key={s} className={`fe-sit ${s}`}>{NOME_DA_SITUACAO[s]} · {contagem[s] ?? 0}</span>)}
        <span className="fe-dica">{roda === 'zoom' ? 'Role para aproximar · arraste o fundo para andar' : 'Role para andar · Ctrl/⌘ + rolar para aproximar'} · clique no nome da etapa para ir até ela (2 cliques edita) · F tela cheia · 0 enquadra</span>
        <button className="fe-btn mini fe-so-mouse" onClick={() => setRoda((r) => (r === 'zoom' ? 'mover' : 'zoom'))}>{roda === 'zoom' ? 'Rolar: aproxima' : 'Rolar: move'}</button>
        <button className="fe-btn mini" onClick={() => void organizar()}>Organizar</button>
        <button className={`fe-btn mini ${movimento ? 'on' : ''}`} onClick={() => { gravar('funil-movimento-celular', 'escolhido'); setMovimento((m) => !m) }}>{movimento ? 'Movimento: ligado' : 'Movimento: parado'}</button>
        {medida && <span className="fe-aovivo-sel" title="Os números buscam de novo a cada 30 segundos"><i />Ao vivo{atualizado ? ` · ${atualizado.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}` : ''}</span>}
      </div>}

    {visao === 'funil' && <VisaoFunil blocos={lista} numeros={numeros} pixels={detalhes ? pixels : undefined} detalhes={detalhes} aoAbrir={(b) => { setVisao('quadro'); setSel({ tipo: 'bloco', id: b.id }); window.setTimeout(() => irPara(b), 60) }} />}
    {visao === 'paginas' && <VisaoPaginas blocos={lista} aoAbrir={(b) => { setVisao('quadro'); setSel({ tipo: 'bloco', id: b.id }); setAba('editar'); window.setTimeout(() => irPara(b), 60) }} />}
    {visao === 'emails' && api.emails && <VisaoEmails api={api} parceiro={parceiro} nomeDoParceiro={(parceiros.find((p) => p.codigo === parceiro)?.nome ?? parceiro).split(' ')[0]} janela={janela} blocos={lista}
      aoAbrir={(b) => { setVisao('quadro'); setSel({ tipo: 'bloco', id: b.id }); setAba('previa'); window.setTimeout(() => irPara(b), 60) }} />}
    {visao === 'vsl' && api.retencao && <RetencaoDaVsl api={api} parceiro={parceiro} janela={janelaEfetiva} />}
    {visao === 'quadro' && <div className="fe-totais-barra">{medida
      ? <TotaisDoFunil numeros={numeros} blocos={lista} />
      : <div className="fe-sem-numeros" style={{ ['--fc' as string]: fonteDoFunil.cor }}>
        <LogoDaRede rede={fonteDoFunil.rede} className="fs-logo grande" />
        <div><b>Os números do {fonteDoFunil.nome} ainda não chegam a este quadro</b>
          <span>Aqui fica o planejamento, sem misturar os números do Instagram. Quando o tráfego do {fonteDoFunil.nome} rodar com os links marcados (<code>utm_source={fonteDoFunil.utm}</code>), dá para ligar os números deste funil, separados dos outros.</span></div>
      </div>}</div>}
    <div className="fe-corpo" hidden={visao !== 'quadro'}>
      <div ref={area} className={`fe-area ${ligando ? 'ligando' : ''} ${zFixo.longe ? 'longe' : ''}`} style={{ ['--zf' as string]: zFixo.z.toFixed(3) }} onDoubleClick={(e) => { const t = e.target as HTMLElement, cab = t.closest('.fe-etapa-cab'); if (cab) { const id = (cab.closest('[data-bloco]') as HTMLElement | null)?.dataset.bloco; if (id) { setSel({ tipo: 'bloco', id }); setPaleta(false) } return } if (!t.closest('[data-bloco]:not(.fe-etapa)')) { suavizar(); zoomEm(1.7, ponto(e)) } }} onPointerDown={aoApertarFundo} onPointerMove={aoMover} onPointerUp={aoSoltar} onPointerCancel={aoSoltar} onContextMenu={(e) => { if ((e.nativeEvent as PointerEvent).pointerType !== 'mouse') e.preventDefault() }}>
        <div className="fe-ceu" aria-hidden="true"><div ref={fundo} className="fe-ceu-pontos" /></div>
        <div ref={grade} className="fe-grade" style={{ backgroundSize: `${24 * v.z}px ${24 * v.z}px`, backgroundPosition: `${v.x}px ${v.y}px` }} />
        {carregando && <p className="fe-carregando">Abrindo o funil…</p>}
        <div ref={mundo} className="fe-mundo" style={{ transform: `translate(${v.x}px, ${v.y}px) scale(${v.z})` }}>
          {etapas.map((b) => <MolduraDaEtapa key={b.id} b={b} sel={sel?.id === b.id} numeros={numeros} subiu={subiu} medir={medir} zonas={zonasAgora[b.id] ?? ''} />)}
          <svg className="fe-setas" width="1" height="1">
            <defs><marker id="fe-ponta" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="16" markerHeight="16" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" /></marker></defs>
            {setas.map((s, i) => <g key={s.l.id} data-de={s.l.de} data-para={s.l.para} data-ligacao={s.l.id} className={`fe-seta ${s.ativa ? 'ativa' : ''} ${caminhos[i]?.f > 0 ? 'com-fluxo' : ''}`}>
              <path className="fe-seta-toque" d={s.d} onPointerDown={(e) => { e.stopPropagation(); setSel({ tipo: 'ligacao', id: s.l.id }) }} />
              <path className="fe-seta-linha" d={s.d} markerEnd="url(#fe-ponta)" style={espessura[i] ? { strokeWidth: espessura[i].w, strokeOpacity: espessura[i].o } : undefined} />
            </g>)}
            {linhaTemp && <path className="fe-seta-temp" d={linhaTemp} />}
          </svg>
          {lista.filter((b) => b.tipo !== 'etapa').map((b, i) => <CartaoDoBloco key={b.id} i={i} b={b} sel={sel?.id === b.id} saindo={apagados.includes(b.id)} valor={valorDe(b.metrica)} pixel={pixels[b.id] ?? null} email={emailDoBloco(b)} acoes={acoes} />)}
          <div className="fe-veu" aria-hidden="true" />
          <svg ref={setasFoco} className="fe-setas-foco" width="1" height="1" aria-hidden="true" />
        </div>
        <FluxoAoVivo caminhos={caminhos} ralos={ralos} vista={vistaRef} realce={realce} ligado={movimento && !carregando} />
        <div ref={escudo} className="fe-escudo" aria-hidden="true" />
        <div ref={camadaRotulos} className="fe-mundo fe-mundo-rotulos" style={{ transform: `translate(${v.x}px, ${v.y}px) scale(${v.z})` }}>
          {setas.filter((s) => s.rot).map((s) => <span key={`r${s.l.id}`} data-de={s.l.de} data-para={s.l.para} className={`fe-rotulo ${s.ativa ? 'ativa' : ''}`} style={{ left: s.mx, top: s.my }} onPointerDown={(e) => { e.stopPropagation(); setSel({ tipo: 'ligacao', id: s.l.id }) }}>{s.rot}</span>)}
        </div>

        <div className="fe-zoom" onPointerDown={(e) => e.stopPropagation()}>
          <button onClick={() => { suavizar(); zoomEm(1 / 1.25) }} aria-label="Afastar">−</button>
          <span ref={rotuloZoom}>{Math.round(v.z * 100)}%</span>
          <button onClick={() => { suavizar(); zoomEm(1.25) }} aria-label="Aproximar">+</button>
          <button onClick={() => enquadrar()} className="larga">Enquadrar</button>
          <button onClick={alternarCheia} className="larga" title="Tecla F" aria-label={cheia ? 'Sair da tela cheia' : 'Tela cheia'}>{cheia ? '⤡' : '⤢'}<span className="fe-zoom-rot">{cheia ? ' Sair' : ' Tela cheia'}</span></button>
        </div>
        {mini && <div className="fe-mini" style={{ width: mini.w + 12, height: mini.h + 12 }} onPointerDown={(e) => {
          e.stopPropagation()
          const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
          const mx = (naPagina(e.clientX - r.left) - 6) / mini.k + mini.minX, my = (naPagina(e.clientY - r.top) - 6) / mini.k + mini.minY
          definirVista((v) => ({ ...v, x: tamArea.w / 2 - mx * v.z, y: tamArea.h / 2 - my * v.z }))
        }}>
          {lista.map((b) => { const c = caixa(b); return <span key={b.id} className={b.tipo === 'etapa' ? 'e' : ''} style={{ left: 6 + (c.x - mini.minX) * mini.k, top: 6 + (c.y - mini.minY) * mini.k, width: Math.max(2, c.w * mini.k), height: Math.max(2, c.h * mini.k), background: b.tipo === 'etapa' ? undefined : TIPO[b.tipo].cor }} /> })}
          <i ref={janelaMini} style={{ left: 6 + (-v.x / v.z - mini.minX) * mini.k, top: 6 + (-v.y / v.z - mini.minY) * mini.k, width: (tamArea.w / v.z) * mini.k, height: (tamArea.h / v.z) * mini.k }} />
        </div>}
        {aviso && <div className="fe-aviso" role="status" onPointerDown={(e) => e.stopPropagation()}>{aviso.texto}{aviso.desfazer && <button onClick={aviso.desfazer}>Desfazer</button>}</div>}
      </div>

      {selBloco && <Painel pixel={pixels[selBloco.id] ?? null} pixelMeta={detalhes?.pixel ?? []} sessao={api.sessao} parceiro={parceiro} email={emailDoBloco(selBloco)} api={api} janela={janela} bloco={selBloco} aba={aba} setAba={setAba} valor={valorDe(selBloco.metrica)} parceiros={parceiros} tocar={tocar === selBloco.id}
        aoMudar={(c) => mudarBloco(selBloco.id, c)} aoFechar={() => { setSel(null); setTocar(null) }} aoApagar={() => void apagarBloco(selBloco.id)} aoDuplicar={() => void duplicar(selBloco.id)} aoCentralizar={() => irPara(selBloco)}
        ligacoes={Object.values(ligacoes).filter((l) => l.de === selBloco.id || l.para === selBloco.id)} blocos={blocos} />}
      {selLig && <div className="fe-painel estreito">
        <div className="fe-painel-cab"><div><small>Ligação</small><b>{blocos[selLig.de]?.titulo} → {blocos[selLig.para]?.titulo}</b></div><button className="fe-btn icone" onClick={() => setSel(null)} aria-label="Fechar">✕</button></div>
        <label className="fe-campo"><span>Rótulo da seta</span><input defaultValue={selLig.rotulo} placeholder="Ex.: Sim, Não, 10 min depois" onBlur={(e) => { const v = e.target.value; if (v !== selLig.rotulo) { setLigacoes((s) => ({ ...s, [selLig.id]: { ...selLig, rotulo: v } })); void comSalvar(api.alterarLigacao(selLig.id, v)).catch(falhou) } }} /></label>
        <button className="fe-btn perigo" onClick={() => void apagarLigacao(selLig.id)}>Apagar a ligação</button>
      </div>}
    </div>
    {pessoasDa && api.pessoas && <PessoasDoFunil api={api} parceiro={parceiro} de={inicio} ate={fim} fonte={pessoasDa} tipo={funilDeQuiz(lista) ? 'quiz' : 'cadastro'}
      periodo={rotuloDaJanela(janelaEfetiva)} aoFechar={() => setPessoasDa(null)} />}
    {janelaMarkup && api.markup && <MarkupDoFunilJanela api={api} parceiro={parceiro} de={inicio} ate={fim} periodo={rotuloDaJanela(janelaEfetiva)}
      campanhaAtual={campanha} aoFechar={() => setJanelaMarkup(false)} aoFiltrar={setCampanha} />}
    {comprovantes && api.comprovantes && <ComprovantesDoFunil api={api} parceiro={parceiro} de={inicio} ate={fim}
      periodo={rotuloDaJanela(janelaEfetiva)} aoFechar={() => setComprovantes(false)} aoMudar={() => setRefazNumeros((n) => n + 1)} />}
  </div></ParceiroDoFunil.Provider>
}

/** O pedacinho do mockup que aparece no próprio bloco. */
function Miniatura({ b }: { b: Bloco }) {
  const c = b.conteudo
  if (b.tipo === 'whatsapp') { const m = Array.isArray(c.mensagens) ? c.mensagens as Array<Record<string, unknown>> : []; const t = m.find((x) => x?.de !== 'cliente'); return t ? <p className="fe-mini-wa">{txt(t, 'texto').slice(0, 110)}{txt(t, 'texto').length > 110 ? '…' : ''}</p> : null }
  if (b.tipo === 'email') return txt(c, 'assunto') ? <p className="fe-mini-mail"><b>{txt(c, 'assunto')}</b>{txt(c, 'quando') && <small>{txt(c, 'quando')}</small>}</p> : null
  if (b.tipo === 'anuncio' && txt(c, 'capa')) return <img decoding="async" className="fe-mini-capa" src={txt(c, 'capa')} alt="" draggable={false} />
  if (b.tipo === 'pagina') { const s = Array.isArray(c.secoes) ? c.secoes as Array<Record<string, unknown>> : []; return s.length ? <ol className="fe-mini-secoes">{s.slice(0, 6).map((x, i) => <li key={i}>{txt(x, 'titulo')}</li>)}{s.length > 6 && <li>+ {s.length - 6}</li>}</ol> : null }
  if (b.tipo === 'nota') return <p className="fe-mini-nota">{txt(c, 'texto')}</p>
  if (b.tipo === 'condicao' && txt(c, 'pergunta')) return <p className="fe-mini-cond">{txt(c, 'pergunta')}</p>
  if ((b.tipo === 'espera') && txt(c, 'duracao')) return <p className="fe-mini-cond">{txt(c, 'duracao')}</p>
  return null
}

function Painel({ pixel, pixelMeta, sessao, parceiro, email, api, janela, bloco, aba, setAba, valor, parceiros, tocar, aoMudar, aoFechar, aoApagar, aoDuplicar, aoCentralizar, ligacoes, blocos }: {
  pixel: PixelDoBloco | null; pixelMeta: Array<{ nome: string; total: number }>; sessao?: SessaoTeeds; parceiro: string
  email: TipoDeEmail | null; api: FunilApi; janela: Janela
  bloco: Bloco; aba: 'previa' | 'editar'; setAba: (a: 'previa' | 'editar') => void; valor: number | null; parceiros: ParceiroDoFunil[]; tocar?: boolean
  aoMudar: (c: Partial<Bloco>) => void; aoFechar: () => void; aoApagar: () => void; aoDuplicar: () => void; aoCentralizar: () => void
  ligacoes: Ligacao[]; blocos: Record<string, Bloco>
}) {
  const t = TIPO[bloco.tipo]
  const mudarConteudo = (k: string, v: unknown) => aoMudar({ conteudo: { ...bloco.conteudo, [k]: v } })
  const semMockup = bloco.tipo === 'etapa' || bloco.tipo === 'nota'
  const abaAtual = semMockup ? 'editar' : aba
  return <aside className="fe-painel" onPointerDown={(e) => e.stopPropagation()}>
    <div className="fe-painel-cab">
      <div><small><SeloDoBloco tipo={bloco.tipo} conteudo={bloco.conteudo} /> {nomeDoTipo(bloco.tipo, bloco.conteudo)}</small>
        <input className="fe-titulo" value={bloco.titulo} onChange={(e) => aoMudar({ titulo: e.target.value })} placeholder={t.nome} aria-label="Título do bloco" /></div>
      <button className="fe-btn icone" onClick={aoFechar} aria-label="Fechar">✕</button>
    </div>
    {!semMockup && <div className="fe-abas" role="tablist"><button role="tab" aria-selected={abaAtual === 'previa'} className={abaAtual === 'previa' ? 'on' : ''} onClick={() => setAba('previa')}>Como a pessoa vê</button><button role="tab" aria-selected={abaAtual === 'editar'} className={abaAtual === 'editar' ? 'on' : ''} onClick={() => setAba('editar')}>Editar</button></div>}
    <div className="fe-painel-corpo">
      {abaAtual === 'previa' ? <div className="fe-previa">
        {/* 04/12/2026: o anúncio que está no ar na Meta aparece com a prévia da própria Meta, igual à aba Anúncios */}
        {bloco.tipo === 'anuncio' && pixel?.tipo === 'anuncio' && pixel.anuncio && sessao && <div className="fe-previa-meta">
          <small>No ar na Meta · {pixel.anuncio.nome}</small>
          <Suspense fallback={<p className="fe-previa-espera">Abrindo a prévia da Meta…</p>}><VitrineDoCriativo key={pixel.anuncio.id} a={pixel.anuncio} api={API_DO_BANCO} sessao={sessao} parceiro={parceiro} /></Suspense>
          <small>O arquivo do criativo</small>
        </div>}
        {bloco.tipo === 'email' && email && <EmailDoPainel t={email} api={api} parceiro={parceiro} janela={janela} />}
        <Mockup key={bloco.id} bloco={bloco} tocar={tocar} /></div> : <>
        <label className="fe-campo"><span>Frase curta (aparece no bloco)</span><input value={bloco.subtitulo} onChange={(e) => aoMudar({ subtitulo: e.target.value })} /></label>
        <div className="fe-campo"><span>Situação</span><div className="fe-segmento">{(Object.keys(NOME_DA_SITUACAO) as Situacao[]).map((s) => <button key={s} className={`fe-sit-btn ${s} ${bloco.situacao === s ? 'on' : ''}`} onClick={() => aoMudar({ situacao: s })}>{NOME_DA_SITUACAO[s]}</button>)}</div></div>
        {t.campos.map((c) => <CampoDoBloco key={c.chave} campo={c} valor={bloco.conteudo[c.chave]} aoMudar={(v) => mudarConteudo(c.chave, v)} />)}
        {bloco.tipo !== 'etapa' && bloco.tipo !== 'nota' && <fieldset className="fe-metrica-campo"><legend>Número do bloco</legend>
          <select value={bloco.metrica?.fonte ?? ''} onChange={(e) => aoMudar({ metrica: e.target.value ? { ...(bloco.metrica ?? {}), fonte: e.target.value as FonteDaMetrica } : null })}>
            <option value="">Sem número</option>
            {(Object.keys(NOME_DA_FONTE) as FonteDaMetrica[]).map((f) => <option key={f} value={f}>{NOME_DA_FONTE[f]}</option>)}
          </select>
          {bloco.metrica?.fonte === 'manual' && <input type="number" inputMode="numeric" value={bloco.metrica.valor ?? ''} onChange={(e) => aoMudar({ metrica: { ...bloco.metrica!, valor: e.target.value === '' ? undefined : Number(e.target.value) } })} placeholder="Valor" />}
          {bloco.metrica && <input value={bloco.metrica.rotulo ?? ''} onChange={(e) => aoMudar({ metrica: { ...bloco.metrica!, rotulo: e.target.value } })} placeholder={NOME_DA_FONTE[bloco.metrica.fonte]} />}
          {bloco.metrica && <p className="fe-nota">Agora: <b>{valor == null ? 'sem dado no período' : valor.toLocaleString('pt-BR')}</b>{parceiros.length > 1 ? ' (do parceiro escolhido no topo)' : ''}</p>}
        </fieldset>}
        {(bloco.tipo === 'whatsapp' || bloco.tipo === 'email') && <p className="fe-nota alerta">Por enquanto este bloco só desenha a mensagem: ele não envia nada. O disparo automático entra numa próxima fase, com aprovação.</p>}
      </>}
      {pixel && <PixelDetalhado d={pixel} pixelMeta={pixelMeta} />}
      {ligacoes.length > 0 && <div className="fe-ligados"><small>Ligado a</small>{ligacoes.map((l) => { const o = blocos[l.de === bloco.id ? l.para : l.de]; return o ? <span key={l.id}>{l.de === bloco.id ? '→' : '←'} {o.titulo}{l.rotulo ? ` (${l.rotulo})` : ''}</span> : null })}</div>}
    </div>
    <div className="fe-painel-pe">{enderecoParaAbrir(bloco) && <a className="fe-btn ouro" href={enderecoParaAbrir(bloco)} target="_blank" rel="noopener" title="Prévia: não conta visita">Abrir página ↗</a>}<button className="fe-btn fe-so-largo" onClick={aoCentralizar}>Centralizar</button><button className="fe-btn" onClick={aoDuplicar}>Duplicar</button><button className="fe-btn perigo" onClick={aoApagar}>Apagar</button></div>
  </aside>
}

function CampoDoBloco({ campo, valor, aoMudar }: { campo: Campo; valor: unknown; aoMudar: (v: unknown) => void }): ReactNode {
  if (campo.tipo === 'lista') {
    const itens = Array.isArray(valor) ? (valor as Array<Record<string, unknown>>) : []
    const trocar = (i: number, k: string, v: string) => aoMudar(itens.map((x, j) => (j === i ? { ...x, [k]: v } : x)))
    const mover = (i: number, d: number) => { const n = [...itens]; const [x] = n.splice(i, 1); n.splice(i + d, 0, x); aoMudar(n) }
    return <fieldset className="fe-lista"><legend>{campo.rotulo}</legend>
      {itens.map((it, i) => <div key={i} className="fe-item">
        <div className="fe-item-cab"><b>{campo.item} {i + 1}</b><span><button disabled={i === 0} onClick={() => mover(i, -1)} aria-label="Subir">↑</button><button disabled={i === itens.length - 1} onClick={() => mover(i, 1)} aria-label="Descer">↓</button><button onClick={() => aoMudar(itens.filter((_, j) => j !== i))} aria-label="Tirar">✕</button></span></div>
        {campo.itens!.map((s) => <label key={s.chave} className="fe-campo"><span>{s.rotulo}</span>{s.tipo === 'area'
          ? <textarea rows={4} value={txt(it, s.chave)} onChange={(e) => trocar(i, s.chave, e.target.value)} placeholder={s.dica} />
          : <input value={txt(it, s.chave)} onChange={(e) => trocar(i, s.chave, e.target.value)} placeholder={s.dica} />}</label>)}
      </div>)}
      <button className="fe-btn" onClick={() => aoMudar([...itens, Object.fromEntries(campo.itens!.map((s) => [s.chave, s.chave === 'de' ? 'gf' : '']))])}>+ {campo.item}</button>
    </fieldset>
  }
  const v = typeof valor === 'string' ? valor : valor == null ? '' : String(valor)
  if (campo.tipo === 'opcoes') return <label className="fe-campo"><span>{campo.rotulo}</span>
    <select className="fe-sel" value={v || campo.opcoes?.[0]?.[0] || ''} onChange={(e) => aoMudar(e.target.value)}>
      {(campo.opcoes ?? []).map(([val, nome]) => <option key={val} value={val}>{nome}</option>)}
    </select></label>
  return <label className="fe-campo"><span>{campo.rotulo}</span>{campo.tipo === 'area'
    ? <textarea rows={5} value={v} onChange={(e) => aoMudar(e.target.value)} placeholder={campo.dica} />
    : <input value={v} inputMode={campo.tipo === 'numero' ? 'numeric' : undefined} onChange={(e) => aoMudar(e.target.value)} placeholder={campo.dica} />}</label>
}

/** O topo da moldura da etapa: título, frase e, quando a etapa tem indicador, os números e a leitura. */
function EtapaCab({ b, numeros, subiu, zonas = '' }: { b: Bloco; numeros: Numeros; subiu: Record<string, number>; zonas?: string }) {
  const l = lerEtapa(b, numeros)
  const fonte = typeof b.conteudo.entrada === 'string' ? b.conteudo.entrada : ''
  const acesa = fonte && subiu[fonte] && Date.now() - subiu[fonte] < 6000
  const desc = typeof b.conteudo.descricao === 'string' ? b.conteudo.descricao : ''
  // 09/12/2026: o número abre a lista das pessoas daquele passo (só as fontes que têm gente por trás)
  const abre = (f: unknown) => (typeof f === 'string' && PASSO_DA_FONTE[f] ? {
    role: 'button', tabIndex: 0, title: 'Ver as pessoas deste número',
    onPointerDown: (e: { stopPropagation: () => void }) => e.stopPropagation(),
    onClick: (e: { stopPropagation: () => void }) => { e.stopPropagation(); window.dispatchEvent(new CustomEvent('funil:pessoas', { detail: { fonte: f } })) },
  } : {})
  const cls = (f: unknown) => (typeof f === 'string' && PASSO_DA_FONTE[f] ? 'fe-kpi-pessoas' : '')
  return <div className="fe-etapa-cab">
    {l && l.entrada != null && <span className={`fe-etapa-gente ${acesa ? 'acesa' : ''} ${cls(b.conteudo.entrada)}`} {...abre(b.conteudo.entrada)}><i /><Conta v={l.entrada} fmt={INTEIRO} /> <small>pessoas nesta etapa</small><AgoraNaEtapa zonas={zonas} /></span>}
    {!(l && l.entrada != null) && zonas && <span className="fe-etapa-gente so-agora"><AgoraNaEtapa zonas={zonas} /></span>}
    <b>{b.titulo}</b>{b.subtitulo && <small>{b.subtitulo}</small>}
    {l && <div className={`fe-etapa-kpis tom-${l.tom}`}>
      <span className={cls(b.conteudo.entrada)} {...abre(b.conteudo.entrada)}><em><Conta v={l.entrada} fmt={INTEIRO} /></em>{l.rotuloEntrada}</span>
      {!l.mesmaFonte && <span className={cls(b.conteudo.saida)} {...abre(b.conteudo.saida)}><em><Conta v={l.saida} fmt={INTEIRO} /></em>{l.rotuloSaida}</span>}
      {l.conversao != null && <span className="conv"><em><Conta v={l.conversao} fmt={pct} /></em>{l.meta != null ? `meta ${pct(l.meta)}` : 'conversão'}</span>}
      {l.acimaDaEntrada && <span className="outras"><em>+ outras origens</em>conversão não medível</span>}
      {l.custo != null && <span><em><Conta v={l.custo} fmt={reais} /></em>por {typeof b.conteudo.rotuloCusto === 'string' ? b.conteudo.rotuloCusto : 'resultado'}</span>}
      {l.valor != null && (b.conteudo.valor === 'wpp_depositos_usd'
        // 09/12/2026: o total de depósitos abre a janela com cada print/PDF para conferir
        ? <button type="button" className="fe-kpi-abre" title="Ver cada comprovante" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); window.dispatchEvent(new CustomEvent('funil:comprovantes')) }}>
          <em><Conta v={l.valor} fmt={dolares} /></em><i className="fe-kpi-brl"><Reais v={l.valor} animado /></i>{l.rotuloValor}<small>Ver os comprovantes ›</small></button>
        : <span className="fe-kpi-valor"><em><Conta v={l.valor} fmt={l.moedaDoValor === 'brl' ? reais : dolares} /></em>{l.rotuloValor}</span>)}
    </div>}
    {l && <BarraDaMeta l={l} />}
    {(l?.frase || desc) && <p className="fe-etapa-leitura">{l?.frase || desc}</p>}
    <EtiquetaDeLonge titulo={b.titulo} l={l} />
  </div>
}

/** A altura em que a maioria das etapas está (a linha dos títulos) e o quanto uma etapa solta perto dela encaixa. */
const ENCAIXE = 160
function linhaDasEtapas(etapas: Bloco[]): number | null {
  if (!etapas.length) return null
  const conta = new Map<number, number>()
  for (const e of etapas) conta.set(Math.round(e.y), (conta.get(Math.round(e.y)) ?? 0) + 1)
  return [...conta.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0]
}

/** A etapa vista de longe: número, nome e a linha de pessoas e conversão (o CSS só mostra no zoom baixo). */
function EtiquetaDeLonge({ titulo, l }: { titulo: string; l: ReturnType<typeof lerEtapa> }) {
  const m = /^\s*(\d+)\s*[·.\-–]\s*(.+)$/.exec(titulo)
  const num = m ? m[1].padStart(2, '0') : '', nome = m ? m[2] : titulo
  return <div className="fe-etapa-tag">
    <span className="n">{num ? `ETAPA ${num}` : 'ETAPA'}</span>
    <span className="t">{nome}</span>
    <span className="d">{l && l.entrada != null && <><i /><b><Conta v={l.entrada} fmt={INTEIRO} /></b>{l.conversao == null && ' pessoas'}</>}
      {l && l.conversao != null && <>{l.entrada != null && ' · '}<em className={`tom-${l.tom}`}><Conta v={l.conversao} fmt={pct} /></em></>}</span>
    {l && l.conversao != null ? <BarraDaMeta l={l} compacta /> : <div className="fe-meta compacta vazia" aria-hidden="true"><div className="fe-meta-trilho" /></div>}
  </div>
}

/** Quem não segue para a próxima etapa: as pessoas escorrem para fora pela base da moldura, com o total. */
function Abandono({ b, numeros }: { b: Bloco; numeros: Numeros }) {
  const l = lerEtapa(b, numeros)
  if (!l || l.mesmaFonte || l.entrada == null || l.saida == null || l.saida >= l.entrada) return null
  const sairam = l.entrada - l.saida, perc = (sairam / l.entrada) * 100
  // as bolinhas que caem são desenhadas pelo FluxoAoVivo (numa tela só, leve); aqui fica o espaço e o total
  return <div className="fe-abandono">
    <span className="fe-abandono-txt">−{sairam.toLocaleString('pt-BR')} saíram aqui <em>{pct(perc)}</em></span>
  </div>
}

/** A moldura de uma etapa. memo: só redesenha quando a própria etapa, a seleção ou os números mudam. */
const MolduraDaEtapa = memo(function MolduraDaEtapa({ b, sel, numeros, subiu, medir, zonas = '' }: { b: Bloco; sel: boolean; numeros: Numeros; subiu: Record<string, number>; medir: (id: string, h: number) => void; zonas?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const cab = ref.current?.querySelector('.fe-etapa-cab') as HTMLElement | null
    if (!cab) return
    const chave = `cab:${b.id}`
    medir(chave, cab.offsetHeight)
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => medir(chave, cab.offsetHeight)); ro.observe(cab)
    return () => ro.disconnect()
  }, [b.id, medir])
  // quando o número que entra na etapa sobe, a moldura acende uma vez (só a opacidade de uma camada anima)
  const fonte = typeof b.conteudo.entrada === 'string' ? b.conteudo.entrada : ''
  const pulso = fonte && subiu[fonte] && Date.now() - subiu[fonte] < 6000 ? subiu[fonte] : 0
  return <div ref={ref} data-bloco={b.id} className={`fe-etapa ${sel ? 'sel' : ''}`} style={{ left: b.x, top: b.y, width: largDe(b), height: b.altura ?? 600 }}>
    {pulso ? <span key={pulso} className="fe-etapa-pulso" aria-hidden="true" /> : null}
    <EtapaCab b={b} numeros={numeros} subiu={subiu} zonas={zonas} />
    <Abandono b={b} numeros={numeros} />
    <span className="fe-tamanho" data-tamanho title="Arraste para mudar o tamanho" />
  </div>
})

interface AcoesDoCartao { ligar: (e: PE, id: string) => void; editar: (id: string) => void; tocar: (id: string) => void; medir: (id: string, h: number) => void }
const temVideo = (b: Bloco) => (b.tipo === 'anuncio' && !!txt(b.conteudo, 'video')) || (b.tipo === 'pagina' && Array.isArray(b.conteudo.secoes) && (b.conteudo.secoes as Array<Record<string, unknown>>).some((x) => txt(x, 'video')))

/** O celular/e-mail/página em miniatura do cartão. Só redesenha quando o conteúdo muda (arrastar não). */
const Vitrine = memo(function Vitrine({ b }: { b: Bloco }) {
  // com o retrato da página real, o mouse em cima faz a página rolar sozinha (só neste cartão)
  // 11/12/2026: só com mouse. No toque, o "entrar" disparava ao tocar e nunca saía: a imagem da página inteira
  // (até 7.800 px) ficava animando para sempre e somava memória a cada cartão tocado, até o iPhone derrubar o app.
  const [perto, setPerto] = useState(false)
  const rola = !!txt(b.conteudo, 'retratoInteiro')
  return <div className="fe-vitrine" onPointerEnter={rola ? (e) => { if (e.pointerType === 'mouse') setPerto(true) } : undefined} onPointerLeave={rola ? () => setPerto(false) : undefined}><div className="fe-vitrine-escala"><Mockup bloco={b} mini rolar={perto} /></div></div>
}, (a, z) => a.b.conteudo === z.b.conteudo && a.b.tipo === z.b.tipo && a.b.titulo === z.b.titulo && a.b.subtitulo === z.b.subtitulo)

/** Um cartão do quadro. memo: arrastar um cartão ou mexer na vista não redesenha os outros 30. */
const CartaoDoBloco = memo(function CartaoDoBloco({ i = 0, b, sel, saindo, valor, pixel, email, acoes }: { i?: number; b: Bloco; sel: boolean; saindo: boolean; valor: number | null; pixel: PixelDoBloco | null; email: TipoDeEmail | null; acoes: AcoesDoCartao }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current; if (!el) return
    acoes.medir(b.id, el.offsetHeight)
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => acoes.medir(b.id, el.offsetHeight)); ro.observe(el)
    return () => ro.disconnect()
  }, [b.id, acoes])
  const t = TIPO[b.tipo]
  const video = temVideo(b)
  return <div ref={ref} data-bloco={b.id} className={`fe-bloco t-${b.tipo} ${sel ? 'sel' : ''} ${saindo ? 'saindo' : ''}`} style={{ left: b.x, top: b.y, width: largDe(b), ['--cor' as string]: t.cor, ['--i' as string]: `${(i % 24) * 28}ms` }}
    onDoubleClick={() => acoes.editar(b.id)}>
    <div className="fe-bloco-cab"><SeloDoBloco tipo={b.tipo} conteudo={b.conteudo} /><span className="fe-bloco-tipo">{nomeDoTipo(b.tipo, b.conteudo)}</span><span className={`fe-sit ${b.situacao}`} title={NOME_DA_SITUACAO[b.situacao]} /><button className="fe-lapis" title="Editar este bloco (URL, textos, número)" aria-label="Editar" onPointerDown={(e) => e.stopPropagation()} onClick={() => acoes.editar(b.id)}>✎</button></div>
    <b className="fe-bloco-tit">{b.titulo || t.nome}</b>
    {b.subtitulo && <p className="fe-bloco-sub">{b.subtitulo}</p>}
    <div className="fe-bloco-midia">
      {COM_VITRINE.has(b.tipo) ? <Vitrine b={b} /> : <Miniatura b={b} />}
      {video && <button className="fe-assistir" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()} onClick={() => acoes.tocar(b.id)}><span>▶</span>{b.tipo === 'pagina' ? 'Ver a VSL' : 'Assistir'}</button>}
    </div>
    {txt(b.conteudo, 'url') && <span className="fe-url-bloco">🔗 {txt(b.conteudo, 'url')}</span>}
    <AgoraNoCartao b={b} />
    {b.metrica && <div className="fe-metrica"><b><Conta v={valor} fmt={b.metrica.fonte === 'meta_gasto' ? FMT_REAIS : INTEIRO} /></b><small>{b.metrica.rotulo || NOME_DA_FONTE[b.metrica.fonte]}</small></div>}
    {pixel && <PixelDoCartao d={pixel} />}
    {email && <EmailNoCartao t={email} />}
    {enderecoParaAbrir(b) && <a className="fe-abrir" href={enderecoParaAbrir(b)} target="_blank" rel="noopener" title="Abre a página numa aba nova, em prévia: não conta visita" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>Abrir página <span aria-hidden="true">↗</span></a>}
    <span className="fe-porta entra" aria-hidden="true" />
    <span className="fe-porta sai" title="Puxe até outro bloco para ligar" onPointerDown={(e) => acoes.ligar(e, b.id)} />
  </div>
})

/**
 * As pessoas andando nas setas e as que abandonam caindo pela base da etapa, numa tela (canvas)
 * por cima do quadro. Antes eram ~180 bolinhas SVG com sombra dentro do quadro: o navegador
 * redesenhava o quadro inteiro a cada quadro de animação, e mover/aproximar travava.
 */
function FluxoAoVivo({ caminhos, ralos, vista, realce, ligado }: {
  realce: MutableRefObject<Set<string>>
  caminhos: Array<{ id: string; x1: number; y1: number; x2: number; y2: number; m: number; f: number }>
  ralos: Array<{ x: number; y: number; k: number }>
  vista: MutableRefObject<Vista>; ligado: boolean
}) {
  const tela = useRef<HTMLCanvasElement>(null)
  const dados = useRef({ caminhos, ralos }); dados.current = { caminhos, ralos }
  useEffect(() => {
    const c = tela.current; if (!c) return
    const ctx = c.getContext('2d'); if (!ctx) return
    if (!ligado) { ctx.clearRect(0, 0, c.width, c.height); return }
    /* 01/12/2026 (Tiago: "as bolinhas estão grotescas, atrapalham a visualização; mais suave e minimalista").
       Cada pessoa é um ponto pequeno, do mesmo tamanho na tela em qualquer zoom, com um rastro curto e fino
       que some. Aparece e some devagar nas pontas (não pisca em cima dos cartões), anda devagar e a
       quantidade segue quem passa na seta (1 a 3). Quem sai da etapa é uma gota vermelha discreta. */
    let id = 0
    const desenhar = (agora: number) => {
      id = requestAnimationFrame(desenhar)
      if (document.hidden) return
      const W = c.clientWidth, H = c.clientHeight
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr) }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H)
      const v = vista.current, s = agora / 1000
      if (v.z < 0.07) return
      const foco = realce.current
      const ponto = (p: { x1: number; y1: number; x2: number; y2: number; m: number }, u: number) => {
        // curva cúbica: (x1,y1) (x1+m,y1) (x2-m,y2) (x2,y2)
        const w = 1 - u
        return [(w * w * w * p.x1 + 3 * w * w * u * (p.x1 + p.m) + 3 * w * u * u * (p.x2 - p.m) + u * u * u * p.x2) * v.z + v.x,
          (w * w * w * p.y1 + 3 * w * w * u * p.y1 + 3 * w * u * u * p.y2 + u * u * u * p.y2) * v.z + v.y]
      }
      // o ponto tem o mesmo tamanho na tela; de muito longe fica um pouco menor
      const raio = Math.max(1.3, Math.min(2.4, 1.4 + v.z * 1.4))
      const maior = Math.max(1, ...dados.current.caminhos.map((p) => p.f || 0))
      ctx.lineCap = 'round'
      for (const p of dados.current.caminhos) {
        const aceso = foco.size > 0 && foco.has(p.id), apagado = foco.size > 0 && !aceso
        if (apagado) continue
        const comGente = p.f > 0 || aceso
        const k = comGente ? 1 + Math.round(2 * Math.sqrt((p.f || 0) / maior)) : 1
        const dur = (aceso ? 5 : 7) + (p.id.charCodeAt(0) % 5) * 0.4
        const cor = comGente ? '243,206,115' : '147,166,189'
        const forca = comGente ? (aceso ? 1 : 0.85) : 0.35
        // a seta fora da tela não desenha nada
        const [ax, ay] = ponto(p, 0), [bx, by] = ponto(p, 1)
        if (Math.max(ax, bx) < -20 || Math.min(ax, bx) > W + 20 || Math.max(ay, by) < -60 && Math.min(ay, by) < -60 || Math.min(ay, by) > H + 60 && Math.max(ay, by) > H + 60) continue
        for (let i = 0; i < k; i++) {
          const u = (s / dur + i / k + (p.id.charCodeAt(1) % 7) / 7) % 1
          const alfa = forca * Math.sin(Math.PI * u) ** 0.8
          if (alfa < 0.02) continue
          // o rastro: 5 pontos para trás, uma linha fina que vai sumindo
          let [x0, y0] = ponto(p, u)
          for (let t = 1; t <= 5; t++) {
            const ut = u - t * 0.012; if (ut < 0) break
            const [x1, y1] = ponto(p, ut)
            ctx.strokeStyle = `rgba(${cor},${(alfa * 0.5 * (1 - t / 6)).toFixed(3)})`
            ctx.lineWidth = raio * 1.5 * (1 - t / 7)
            ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke()
            x0 = x1; y0 = y1
          }
          const [x, y] = ponto(p, u)
          ctx.fillStyle = `rgba(${cor},${(alfa * 0.22).toFixed(3)})`
          ctx.beginPath(); ctx.arc(x, y, raio * 2.4, 0, Math.PI * 2); ctx.fill()
          ctx.fillStyle = `rgba(${cor},${alfa.toFixed(3)})`
          ctx.beginPath(); ctx.arc(x, y, raio, 0, Math.PI * 2); ctx.fill()
        }
      }
      for (const q of dados.current.ralos) {
        const n = Math.max(1, Math.min(3, Math.round(q.k / 3)))
        for (let i = 0; i < n; i++) {
          const u = (s / 3.4 + i / n) % 1
          const desvio = (((i * 37) % 100) / 100 - 0.5) * 120
          const sx = (q.x + desvio) * v.z + v.x, sy = (q.y + 110 * u * u) * v.z + v.y
          if (sx < -20 || sy < -20 || sx > W + 20 || sy > H + 20) continue
          const alfa = 0.6 * Math.sin(Math.PI * u)
          ctx.fillStyle = `rgba(255,107,116,${alfa.toFixed(3)})`
          ctx.beginPath(); ctx.arc(sx, sy, raio * 0.9, 0, Math.PI * 2); ctx.fill()
        }
      }
    }
    id = requestAnimationFrame(desenhar)
    return () => cancelAnimationFrame(id)
  }, [ligado, vista, realce])
  return <canvas ref={tela} className="fe-fluxo" aria-hidden="true" />
}

/**
 * 16/12/2026 (Tiago: "quero poder filtrar por campanha também"): todas as campanhas ou uma só. Com uma escolhida,
 * os números do quadro e da faixa (investido, cliques, quiz, WhatsApp, depósitos, markup) são só dela; o seletor
 * fica dourado para ninguém esquecer que o funil está filtrado.
 */
function SeletorDeCampanha({ campanhas, valor, aoMudar }: { campanhas: CampanhaDoFunil[]; valor: string | null; aoMudar: (c: string | null) => void }) {
  const fora = valor && !campanhas.some((c) => c.id === valor)
  return <select className={`fe-sel fe-sel-campanha ${valor ? 'on' : ''}`} value={valor ?? ''} onChange={(e) => aoMudar(e.target.value || null)} aria-label="Campanha"
    title={valor ? 'O funil está mostrando só esta campanha' : 'Filtrar os números do funil por campanha'}>
    <option value="">Todas as campanhas</option>
    {fora && <option value={valor!}>Campanha escolhida</option>}
    {campanhas.map((c) => <option key={c.id} value={c.id}>{c.nome}{c.gasto > 0 ? ` · R$ ${Math.round(c.gasto).toLocaleString('pt-BR')}` : ''}</option>)}
  </select>
}
