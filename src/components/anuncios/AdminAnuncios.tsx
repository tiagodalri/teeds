/**
 * Administração › Anúncios (02/11/2026, Tiago: "um dash mega completo dessa integração do Meta
 * Ads... acompanhar os números, cada detalhe, a performance de cada anúncio em detalhes...
 * inclusive os rastreios dos eventos do pixel").
 *
 * No topo, o funil 3D ao vivo (Funil3D). Embaixo: os números do período, o dia a dia, cada
 * anúncio (com criativo, rankings e o que ele trouxe de verdade para a plataforma), campanhas
 * e conjuntos, quem viu (idade, gênero, posicionamento, aparelho, estado) e o pixel.
 * A Meta vem da função meta-ads; o que aconteceu depois do clique vem do nosso banco
 * (teeds_meta_funil), que a Meta não enxerga. O cadastro de cada anúncio é ligado a ele pela
 * marcação utm_content={{ad.id}} no link do anúncio.
 */
import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import type { SessaoTeeds } from '../../core/teeds/conta'
import { MARCA } from '../../marca'
import { API_DO_BANCO, CONTAS_DE_ANUNCIO, type ApiAnuncios, type Descoberta, type Anuncio, type Campanha, type Conjunto, type DetalheDoAnuncio, type PreviaDoFormato, type VideoDoAnuncio, type FunilDoBanco, type Horarios as DadosDeHorario, type Metricas, type PainelDaMeta, type Quebra, type RespostaDaMeta } from '../../core/teeds/anuncios'
import { Alertas, Custos, Filtros, Horarios, METRICA, Relatorio, alertas, aplicar, contexto, formatar, somarLinhas, useColunas, type Base, type Linha, type Regra } from './Indicadores'
import { Funil3D, type EtapaDoFunil } from './Funil3D'
import { EstudioDeAnuncios } from './estudio/Estudio'
import { DoAnuncioAoDinheiro, TabelaDaJornada, useJornada } from './JornadaCompleta'
import { AoVivo, Criativos as CriativosDaCentral, Ficha, Links, Origens, Pessoas as VisitantesDaCentral } from '../central/CentralRastreio'
import { API_DA_CENTRAL, jornadaCompleta, type ApiCentral, type LinkDeRastreio, type ResumoDaCentral } from '../../core/teeds/central'
import { API_DO_ESTUDIO, type ApiEstudio } from '../../core/teeds/estudio'
import { API_DO_INSTAGRAM, type ApiInstagram } from '../../core/teeds/instagram'
import { InstagramDoParceiro } from './Instagram'
import { API_DA_ANALISE, type ApiAnalise } from '../../core/teeds/analise'
import { AnaliseIA } from './AnaliseIA'
import './admin-anuncios.css'
import { AvisoDePagamento, CobrancaDaConta, DE_PAGAMENTO, useCobranca } from './Cobranca'
import { Financeiro, ResumoFinanceiro } from './Financeiro'
import { NumerosDoPeriodo } from './NumerosDoPeriodo'
import { AvisoDoInterruptor, estaLigado, Interruptor, useLigaDesliga, type TipoDoItem } from './Interruptor'
import { PublicoDosConjuntos } from './PublicoDosConjuntos'
import { resultadoDe, termoDe, termoDoResultado, unidadeDe, type TermoDoResultado } from './termoDoResultado'

const brl = (v: number, casas = 2) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: casas, maximumFractionDigits: casas })
const int = (v: number) => Math.round(v).toLocaleString('pt-BR')
const dec = (v: number, c = 2) => v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c })
const pc = (v: number, c = 2) => `${dec(v, c)}%`
const razao = (a: number, b: number) => (b > 0 ? a / b : 0)
const custo = (gasto: number, n: number) => (n > 0 ? brl(gasto / n) : '—')
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const diasAtras = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d) }
const ddmm = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`
const hora = (s: string) => new Date(s).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

const PERIODOS = [
  { id: 'hoje', nome: 'Hoje', de: () => iso(new Date()), ate: () => iso(new Date()) },
  { id: 'ontem', nome: 'Ontem', de: () => diasAtras(1), ate: () => diasAtras(1) },
  // 05/11/2026, noite (prints do Gerenciador do Naor: "29 de out a 5 de nov"): os últimos dias mais hoje, como lá
  { id: '7', nome: 'Últimos 7 dias', de: () => diasAtras(7), ate: () => iso(new Date()) },
  { id: '14', nome: 'Últimos 14 dias', de: () => diasAtras(14), ate: () => iso(new Date()) },
  { id: '30', nome: 'Últimos 30 dias', de: () => diasAtras(30), ate: () => iso(new Date()) },
  { id: 'lancamento', nome: 'Lançamento', de: () => '2026-11-02', ate: () => iso(new Date()) },
  { id: 'personalizado', nome: 'Escolher datas', de: () => diasAtras(6), ate: () => iso(new Date()) },
] as const
/** O período anterior, do mesmo tamanho, logo antes (para as comparações). */
const anteriorA = (de: string, ate: string) => {
  const d0 = new Date(`${de}T12:00:00`), d1 = new Date(`${ate}T12:00:00`), dias = Math.round((+d1 - +d0) / 864e5) + 1
  const fim = new Date(d0); fim.setDate(fim.getDate() - 1)
  const ini = new Date(fim); ini.setDate(ini.getDate() - (dias - 1))
  return { de: iso(ini), ate: iso(fim) }
}
const dataBr = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`
type IdPeriodo = (typeof PERIODOS)[number]['id']

// 03/11/2026 (Tiago: "precisa ser mais intuitiva"): a página virou abas; a escolhida fica lembrada neste aparelho
// 04/11/2026 (Tiago: "não quero que a central de rastreio seja algo separado... tudo precisa andar em conjunto"):
// a Central de rastreio vive aqui dentro. A home é a jornada do anúncio ao dinheiro.
const ABAS = [
  { id: 'geral', nome: 'Visão geral' }, { id: 'aovivo', nome: 'Ao vivo' }, { id: 'pessoas', nome: 'Pessoas' }, { id: 'origens', nome: 'Origens e links' }, { id: 'instagram', nome: 'Instagram' },
  { id: 'criativos', nome: 'Criativos' }, { id: 'anuncios', nome: 'Anúncios' }, { id: 'custos', nome: 'Custos' },
  // 09/11/2026 (Tiago: "não vi a parte do financeiro"): a cobrança da conta ganhou aba própria
  { id: 'financeiro', nome: 'Financeiro' }, { id: 'publico', nome: 'Público' },
  { id: 'rastreio', nome: 'Pixel' }, { id: 'estudio', nome: 'Estúdio' },
] as const
type IdAba = (typeof ABAS)[number]['id']
const abaGuardada = (): IdAba => { try { const v = localStorage.getItem('aa-aba'); return ABAS.some((a) => a.id === v) ? v as IdAba : 'geral' } catch { return 'geral' } }

const STATUS: Record<string, [string, string]> = {
  ACTIVE: ['No ar', 'ok'], PAUSED: ['Pausado', 'pausa'], CAMPAIGN_PAUSED: ['Campanha pausada', 'pausa'], ADSET_PAUSED: ['Conjunto pausado', 'pausa'],
  IN_PROCESS: ['Processando', 'aviso'], PENDING_REVIEW: ['Em análise', 'aviso'], DISAPPROVED: ['Reprovado', 'erro'], WITH_ISSUES: ['Com problema', 'erro'],
  PREAPPROVED: ['Pré-aprovado', 'aviso'], PENDING_BILLING_INFO: ['Falta pagamento', 'erro'], ARCHIVED: ['Arquivado', 'pausa'], DELETED: ['Apagado', 'pausa'],
}
const Status = ({ s }: { s: string }) => { const [nome, tipo] = STATUS[s] ?? [s.toLowerCase().replace(/_/g, ' '), 'pausa']; return <span className={`aa-status ${tipo}`}>{nome}</span> }
/*
  A situação de cada anúncio (05/11/2026, Tiago: "não consigo filtrar por ativos, pausados, reprovados").
  Os mesmos estados do Gerenciador, agrupados como ele mostra. "Todos" fica sempre à esquerda.
*/
const SITUACOES = [
  { id: 'todos', nome: 'Todos', passa: () => true },
  { id: 'ativos', nome: 'No ar', passa: (s: string) => s === 'ACTIVE' },
  { id: 'analise', nome: 'Em análise', passa: (s: string) => /^(IN_PROCESS|PENDING_REVIEW|PREAPPROVED)$/.test(s) },
  { id: 'pausados', nome: 'Pausados', passa: (s: string) => /PAUSED$|^(ARCHIVED|DELETED)$/.test(s) },
  { id: 'problema', nome: 'Reprovados ou com problema', passa: (s: string) => /^(DISAPPROVED|WITH_ISSUES|PENDING_BILLING_INFO)$/.test(s) },
] as const
type IdSituacao = (typeof SITUACOES)[number]['id']
const situacaoGuardada = (): IdSituacao => { try { const v = localStorage.getItem('aa-situacao'); return SITUACOES.some((x) => x.id === v) ? v as IdSituacao : 'todos' } catch { return 'todos' } }

/*
  "Atualizado há X s" com o relógio só dele (05/11/2026, Tiago: "lentidão"): antes o relógio de 1 s vivia na
  página e redesenhava tudo, tabelas e gráficos, a cada segundo. Agora só este rótulo conta os segundos.
*/
function Atualizado({ desde }: { desde: string | null }) {
  const [, tique] = useState(0)
  useEffect(() => { const t = setInterval(() => { if (!document.hidden) tique((n) => n + 1) }, 1000); return () => clearInterval(t) }, [])
  const s = desde ? Math.max(0, Math.round((Date.now() - Date.parse(desde)) / 1000)) : null
  return <span className="aa-vivo"><i />{s == null ? 'Conectando…' : s < 5 ? 'Atualizado agora' : `Atualizado há ${s} s`}</span>
}

const RANK: Record<string, [string, string]> = { acima: ['Acima da média', 'ok'], media: ['Na média', 'media'], abaixo35: ['Abaixo (35% piores)', 'aviso'], abaixo20: ['Abaixo (20% piores)', 'erro'], abaixo10: ['Abaixo (10% piores)', 'erro'] }
const OTIMIZA: Record<string, string> = { OFFSITE_CONVERSIONS: 'Conversões no site', LANDING_PAGE_VIEWS: 'Visualizações da página', LINK_CLICKS: 'Cliques no link', REACH: 'Alcance', IMPRESSIONS: 'Impressões', THRUPLAY: 'Visualizações de vídeo', LEAD_GENERATION: 'Cadastros no Facebook', VALUE: 'Valor' }
const OBJETIVO: Record<string, string> = { OUTCOME_LEADS: 'Cadastros', OUTCOME_SALES: 'Vendas', OUTCOME_TRAFFIC: 'Tráfego', OUTCOME_ENGAGEMENT: 'Engajamento', OUTCOME_AWARENESS: 'Reconhecimento', OUTCOME_APP_PROMOTION: 'App' }
const PLATAFORMA: Record<string, string> = { facebook: 'Facebook', instagram: 'Instagram', audience_network: 'Audience Network', messenger: 'Messenger', threads: 'Threads' }
const POSICAO: Record<string, string> = { feed: 'Feed', story: 'Stories', facebook_reels: 'Reels', instagram_reels: 'Reels', instagram_stories: 'Stories', facebook_stories: 'Stories', instagram_explore: 'Explorar', instagram_explore_grid_home: 'Explorar (início)', video_feeds: 'Vídeos', marketplace: 'Marketplace', search: 'Busca', right_hand_column: 'Coluna direita', instream_video: 'No meio do vídeo', an_classic: 'Apps e sites', rewarded_video: 'Vídeo premiado', facebook_reels_overlay: 'Reels (sobreposto)', profile_feed: 'Feed do perfil', instagram_profile_feed: 'Feed do perfil', notification: 'Notificações' }
const BOTAO: Record<string, string> = { SIGN_UP: 'Cadastre-se', LEARN_MORE: 'Saiba mais', SUBSCRIBE: 'Assinar', APPLY_NOW: 'Inscreva-se', REGISTER_NOW: 'Inscreva-se', WATCH_MORE: 'Assistir', GET_OFFER: 'Ver oferta', CONTACT_US: 'Fale conosco', SEND_WHATSAPP_MESSAGE: 'Enviar mensagem', DOWNLOAD: 'Baixar', BOOK_TRAVEL: 'Reservar', SHOP_NOW: 'Comprar', NO_BUTTON: 'Sem botão' }
const APARELHO: Record<string, string> = { mobile_app: 'Celular (app)', mobile_web: 'Celular (navegador)', desktop: 'Computador' }

// os eventos do nosso funil, com o nome que a gente usa (o pixel também recebe os do quiz da Universidade Trading)
const EVENTOS: Record<string, string> = {
  PageView: 'Visitas às páginas', ViewContent: 'Viu o formulário ou uma tela', ClicouCadastrar: 'Clicou em cadastrar', ComecouCadastro: 'Começou a preencher',
  Lead: 'Cadastro enviado', CompleteRegistration: 'Inscrição concluída', RespondeuQuestionario: 'Respondeu o questionário', Contact: 'Entrou na comunidade',
  Schedule: 'Pôs a live na agenda', AtivouNotificacoes: 'Ativou as notificações', BaixouApp: 'Baixou o app', EntrouNaPlataforma: 'Entrou na plataforma',
  Entrou: 'Entrou logado', AssistiuLive: 'Assistiu à live', AcessoLiberado: 'Acesso liberado',
}

const gancho = (m: Metricas) => razao(m.video3s, m.impressoes) * 100
const retencao = (m: Metricas) => razao(m.thruplay, m.video3s) * 100

/** O gráfico do dia a dia: barras do investimento, linhas dos cadastros. */
function GraficoDoDia({ dias, origem, soMeta = false, termo = termoDoResultado('n') }: { dias: Array<{ dia: string; gasto: number; meta: number; nosso: number }>; origem: 'todos' | 'anuncios'; soMeta?: boolean; termo?: TermoDoResultado }) {
  const [foco, setFoco] = useState<number | null>(null)
  // o desenho tem a largura real da caixa: o texto dos eixos fica sempre do mesmo tamanho
  const caixa = useRef<HTMLDivElement>(null)
  const [W, setW] = useState(720)
  useEffect(() => {
    const el = caixa.current; if (!el) return
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))))
    ro.observe(el); return () => ro.disconnect()
  }, [])
  if (!dias.length) return <p className="aa-vazio">Sem números neste período.</p>
  const H = W < 500 ? 200 : 240, esq = 64, dir = 40, cima = 14, baixo = 26
  const largura = W - esq - dir, altura = H - cima - baixo
  const maxG = Math.max(1, ...dias.map((d) => d.gasto)), maxC = Math.max(1, ...dias.map((d) => Math.max(d.meta, d.nosso)))
  const passo = largura / dias.length, barra = Math.max(4, Math.min(34, passo * 0.56))
  const xg = (i: number) => esq + passo * i + passo / 2
  const yg = (v: number) => cima + altura - (v / maxG) * altura
  const yc = (v: number) => cima + altura - (v / maxC) * altura
  const linha = (k: 'meta' | 'nosso') => dias.map((d, i) => `${i ? 'L' : 'M'}${xg(i).toFixed(1)},${yc(d[k]).toFixed(1)}`).join('')
  const marcas = [0, 0.5, 1]
  const cadaQuantos = Math.ceil(dias.length / 10)
  const f = foco != null ? dias[foco] : null
  return (
    <div className="aa-grafico" ref={caixa}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={`Investimento e ${termo.varios} por dia`} onMouseLeave={() => setFoco(null)}>
        {marcas.map((k) => (
          <g key={k}>
            <line x1={esq} x2={W - dir} y1={cima + altura * (1 - k)} y2={cima + altura * (1 - k)} className="aa-g-grade" />
            <text x={esq - 8} y={cima + altura * (1 - k) + 4} textAnchor="end" className="aa-g-eixo">{brl(maxG * k, 0)}</text>
            <text x={W - dir + 8} y={cima + altura * (1 - k) + 4} className="aa-g-eixo">{int(maxC * k)}</text>
          </g>
        ))}
        {dias.map((d, i) => (
          <g key={d.dia} onMouseEnter={() => setFoco(i)} onClick={() => setFoco(i)}>
            <rect x={esq + passo * i} y={cima} width={passo} height={altura} fill="transparent" />
            <rect x={xg(i) - barra / 2} y={yg(d.gasto)} width={barra} height={Math.max(0, cima + altura - yg(d.gasto))} rx={3} className={`aa-g-barra ${foco === i ? 'on' : ''}`} />
            {i % cadaQuantos === 0 && <text x={xg(i)} y={H - 8} textAnchor="middle" className="aa-g-eixo">{ddmm(d.dia)}</text>}
          </g>
        ))}
        <path d={linha('meta')} className="aa-g-linha meta" />
        {!soMeta && <path d={linha('nosso')} className="aa-g-linha nosso" />}
        {/* 04/11/2026: o ponto (e o custo do dia) é o cadastro da Meta, o mesmo do Gerenciador */}
        {dias.map((d, i) => <circle key={d.dia} cx={xg(i)} cy={yc(d.meta)} r={foco === i ? 4.5 : 3} className="aa-g-ponto" />)}
      </svg>
      <div className="aa-g-legenda">
        <span><i className="barra" />Investido</span><span><i className="meta" />{termo.Varios} (como no Gerenciador)</span>{!soMeta && <span><i className="nosso" />{origem === 'anuncios' ? 'Acompanhados pessoa a pessoa' : 'Todos os cadastros do /n'}</span>}
        {f && <b>{ddmm(f.dia)}: {brl(f.gasto)} · {int(f.meta)} {f.meta === 1 ? termo.um : termo.varios} · {custo(f.gasto, f.meta)} cada{soMeta ? '' : ` · ${int(f.nosso)} ${origem === 'anuncios' ? 'acompanhados' : 'no /n'}`}</b>}
      </div>
    </div>
  )
}

/** Barras horizontais de uma quebra (idade, posicionamento, aparelho, estado). */
function Barras({ titulo, linhas, nome, termo = termoDoResultado('n') }: { titulo: string; linhas: Quebra[]; nome: (q: Quebra) => string; termo?: TermoDoResultado }) {
  const juntas = new Map<string, { gasto: number; impressoes: number; cliquesLink: number; cadastros: number }>()
  for (const q of linhas) {
    const k = nome(q), j = juntas.get(k) ?? { gasto: 0, impressoes: 0, cliquesLink: 0, cadastros: 0 }
    j.gasto += q.gasto; j.impressoes += q.impressoes; j.cliquesLink += q.cliquesLink; j.cadastros += q.cadastros; juntas.set(k, j)
  }
  const lista = [...juntas].sort((a, b) => b[1].gasto - a[1].gasto).slice(0, 8)
  const max = Math.max(1, ...lista.map(([, v]) => v.gasto))
  return (
    <section className="aa-quebra">
      <h4>{titulo}</h4>
      {!lista.length ? <p className="aa-vazio">Sem dados.</p> : (
        <ul>
          {lista.map(([k, v]) => (
            <li key={k}>
              <div><b>{k}</b><span>{brl(v.gasto)} · CTR {pc(razao(v.cliquesLink, v.impressoes) * 100)}{v.cadastros ? ` · ${int(v.cadastros)} ${termo.abrev}` : ''}</span></div>
              <i style={{ width: `${(v.gasto / max) * 100}%` }} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

const naMoedaDaConta = (v: number, moeda: string) => v.toLocaleString('pt-BR', { style: 'currency', currency: moeda || 'BRL', minimumFractionDigits: 0, maximumFractionDigits: 2 })

/*
  O orçamento por dia de um conjunto (05/11/2026, Tiago: "os anúncios ativos estão totalizando R$ 172 por dia, é isso?"):
  o diário, ou o orçamento total dividido pelos dias entre o começo e o fim (as cópias de escala nascem com total
  até a live). É uma média: a Meta reparte o total pelos horários programados, e um dia pode sair um pouco diferente.
*/
const diasDoConjunto = (c: Conjunto): number | null => {
  if (!c.inicio || !c.fim) return null
  const d = (Date.parse(c.fim) - Date.parse(c.inicio)) / 864e5
  return Number.isFinite(d) && d > 0 ? Math.max(1, d) : null
}
const porDiaDoTotal = (c: Conjunto): number => { const d = diasDoConjunto(c); return !c.orcDia && c.orcTotal && d ? Math.round(c.orcTotal / d) : 0 }

/** A célula do orçamento por dia, com o lápis para mudar (no conjunto, pela função meta-estudio). */
function OrcamentoDoConjunto({ conjunto, campanha, anuncios, valorNovo, moeda, salvar }: {
  conjunto: Conjunto | null; campanha: Campanha | null; anuncios: number; valorNovo?: number; moeda: string; salvar: (v: number) => Promise<void>
}) {
  const [editando, setEditando] = useState(false)
  const [texto, setTexto] = useState('')
  const [estado, setEstado] = useState<{ indo?: boolean; erro?: string }>({})
  if (!conjunto) return <small className="aa-mudo">—</small>
  // orçamento na campanha (CBO): mostra o da campanha e não edita aqui
  if (!conjunto.orcDia) {
    return campanha?.orcDia ? <span title="Orçamento da campanha (dividido entre os conjuntos): mude no Gerenciador">{naMoedaDaConta(campanha.orcDia, moeda)}<small className="aa-orc-dia">/dia · campanha</small></span>
      : !conjunto.orcTotal ? <small className="aa-mudo">—</small>
        : porDiaDoTotal(conjunto) ? (
          <span className="aa-orc" title={`Orçamento total de ${naMoedaDaConta(conjunto.orcTotal, moeda)} até ${conjunto.fim ? new Date(conjunto.fim).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : 'o fim'}; em média, ${naMoedaDaConta(porDiaDoTotal(conjunto), moeda)} por dia`}>
            <b>≈ {naMoedaDaConta(porDiaDoTotal(conjunto), moeda)}</b><small className="aa-orc-dia">/dia</small>
            <small className="aa-orc-div">{naMoedaDaConta(conjunto.orcTotal, moeda)} total</small>
          </span>
        ) : <small className="aa-mudo" title="Orçamento total, não por dia">{naMoedaDaConta(conjunto.orcTotal, moeda)} total</small>
  }
  const atual = valorNovo ?? conjunto.orcDia
  const dica = anuncios > 1 ? `Orçamento do conjunto ${conjunto.nome}: vale para os ${anuncios} anúncios dele` : `Orçamento do conjunto ${conjunto.nome}`
  const abrir = () => { setTexto(String(atual).replace('.', ',')); setEstado({}); setEditando(true) }
  const confirmar = async () => {
    const v = Number(texto.replace(/\./g, '').replace(',', '.'))
    if (!(v >= 6 && v <= 5000)) { setEstado({ erro: 'Entre R$ 6 e R$ 5.000' }); return }
    if (v === atual) { setEditando(false); return }
    setEstado({ indo: true })
    try { await salvar(v); setEditando(false); setEstado({}) } catch (e) { setEstado({ erro: (e as Error).message || 'A Meta não aceitou agora' }) }
  }
  if (!editando) {
    return (
      <span className="aa-orc" title={dica}>
        <b>{naMoedaDaConta(atual, moeda)}</b><small className="aa-orc-dia">/dia</small>
        <button type="button" className="aa-orc-lapis" onClick={abrir} aria-label={`Mudar o orçamento por dia de ${conjunto.nome}`} title="Mudar o orçamento por dia">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" /></svg>
        </button>
        {anuncios > 1 && <small className="aa-orc-div">{anuncios} anúncios</small>}
      </span>
    )
  }
  return (
    <form className="aa-orc-form" onSubmit={(e) => { e.preventDefault(); void confirmar() }}>
      <label><span>R$</span><input autoFocus inputMode="decimal" value={texto} onChange={(e) => setTexto(e.target.value)} disabled={estado.indo}
        onKeyDown={(e) => { if (e.key === 'Escape') setEditando(false) }} aria-label="Novo orçamento por dia" /></label>
      <button type="submit" disabled={estado.indo}>{estado.indo ? 'Salvando…' : 'Salvar'}</button>
      <button type="button" className="aa-orc-cancelar" onClick={() => setEditando(false)} disabled={estado.indo} aria-label="Cancelar">×</button>
      {estado.erro && <small className="aa-orc-erro" role="alert">{estado.erro}</small>}
      {anuncios > 1 && !estado.erro && <small className="aa-orc-div">Vale para os {anuncios} anúncios do conjunto</small>}
    </form>
  )
}

/*
  Uma linha da tabela (05/11/2026, "lentidão"): só redesenha quando os números dela mudam. Antes, cada tecla na
  busca, cada abrir de painel e cada leitura do banco redesenhavam as 22 linhas com as 15 colunas.
*/
const LinhaDoAnuncio = memo(function LinhaDoAnuncio({ l, termo, colunas, ordemCol, conjunto, campanha, anuncios, valorNovo, moeda, abrir, salvar, ligado, mudando, alternar }: {
  l: Linha; termo: TermoDoResultado; colunas: string[]; ordemCol: string; conjunto: Conjunto | null; campanha: Campanha | null; anuncios: number; valorNovo?: number; moeda: string
  abrir: (a: Anuncio) => void; salvar: (conjuntoId: string, v: number) => Promise<void>
  /** 09/11/2026: o Off/On do Gerenciador, aqui na frente da miniatura */
  ligado: boolean; mudando?: boolean; alternar: (tipo: TipoDoItem, id: string, nome: string, ligar: boolean) => void
}) {
  return (
    <tr onClick={() => abrir(l.a)} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') abrir(l.a) }}>
      <td className="aa-ad">
        <Interruptor ligado={ligado} indo={mudando} tipo="anuncio" nome={l.a.nome} aoMudar={(v) => alternar('anuncio', l.a.id, l.a.nome, v)} />
        {l.a.criativo.miniatura ? <img src={l.a.criativo.miniatura} alt="" loading="lazy" decoding="async" width={48} height={48} /> : <span className="aa-sem-img" />}
        <div><b>{l.a.nome}</b><small>{campanha?.nome ?? ''}</small><Status s={l.a.status} /></div>
      </td>
      <td className="num aa-orc-cel" data-rotulo="Orçamento/dia" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
        <OrcamentoDoConjunto conjunto={conjunto} campanha={campanha} anuncios={anuncios} valorNovo={valorNovo} moeda={moeda} salvar={(v) => salvar(l.a.conjuntoId, v)} />
      </td>
      {colunas.map((id) => { const m = METRICA.get(id)!; return <td key={id} data-rotulo={m.curto} className={`num ${ordemCol === id ? 'aa-ordem' : ''}`}>{formatar(m.formato, m.valor(l))}{id === 'cadMeta' && <small className="aa-unidade">{unidadeDe(l.a, termo)}</small>}</td> })}
      <td data-rotulo="Qualidade">{l.a.ranking.qualidade ? <span className={`aa-rank ${RANK[l.a.ranking.qualidade]?.[1]}`}>{RANK[l.a.ranking.qualidade]?.[0]}</span> : <small className="aa-mudo">Poucos dados</small>}</td>
    </tr>
  )
})

/** `intervalo`: de quanto em quanto tempo o nosso banco é lido (o laboratório acelera). */
/**
 * `parceiroDoTopo` / `aoTrocarConta` (04/11/2026, Tiago: "esse filtro não está respondendo"): no painel a conta
 * é escolhida no filtro Parceiro do topo, o mesmo das outras abas. A tela segue o topo quando ele aponta um
 * parceiro com conta e avisa qual conta está mostrando (o topo marca essa). `seletorNoTopo`: o topo já mostra
 * as contas, então os botões Naor/Victor daqui somem (no laboratório, sem topo, eles ficam).
 */
export function AdminAnuncios({ sessao, api = API_DO_BANCO, apiEstudio = API_DO_ESTUDIO, intervalo = 10_000, apiCentral = API_DA_CENTRAL, buscarJornada, parceiroDoTopo, soDoParceiro, aoTrocarConta, seletorNoTopo = false, atualizarPedido = 0, aoMudarCarregando, apiInstagram = API_DO_INSTAGRAM, apiAnalise = API_DA_ANALISE }: { sessao: SessaoTeeds; api?: ApiAnuncios; apiEstudio?: ApiEstudio; intervalo?: number; apiCentral?: ApiCentral; buscarJornada?: typeof jornadaCompleta; parceiroDoTopo?: string; soDoParceiro?: string | string[]; aoTrocarConta?: (codigo: string, codigos: string[]) => void; seletorNoTopo?: boolean
  /** O "Atualizar" do topo do painel (cada clique soma 1) e o aviso de quando está lendo: no painel, o botão daqui some. */
  atualizarPedido?: number; aoMudarCarregando?: (indo: boolean) => void; apiInstagram?: ApiInstagram; apiAnalise?: ApiAnalise }) {
  // o admin do parceiro com acesso total (05/11/2026) só vê a conta de anúncios do parceiro dele
  // o admin do parceiro: só a conta dele; quem vê mais de um parceiro (Victor: /v e /n, 08/11/2026), as da lista
  const contas = (CONTAS_DE_ANUNCIO[MARCA.id] ?? []).filter((c) => !soDoParceiro || ([] as string[]).concat(soDoParceiro).includes(c.codigo))
  // a conta escolhida (Naor ou Victor) fica lembrada neste aparelho
  const [parceiro, setParceiroAgora] = useState(() => {
    if (parceiroDoTopo && contas.some((c) => c.codigo === parceiroDoTopo)) return parceiroDoTopo
    try { const v = localStorage.getItem('aa-parceiro'); return contas.some((c) => c.codigo === v) ? v! : contas[0]?.codigo ?? '' } catch { return contas[0]?.codigo ?? '' }
  })
  const setParceiro = (c: string) => { setParceiroAgora(c); setAbrirConectar(false); setSalvando({}); setContasDaChave(null); setEscolhendo({}); try { localStorage.setItem('aa-parceiro', c) } catch { /* sem memória neste aparelho */ } }
  // o topo escolheu um parceiro com conta: a tela vai para ela; e o topo sempre sabe qual conta está aberta
  useEffect(() => { if (parceiroDoTopo && parceiroDoTopo !== parceiro && contas.some((c) => c.codigo === parceiroDoTopo)) setParceiro(parceiroDoTopo) }, [parceiroDoTopo]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { aoTrocarConta?.(parceiro, contas.map((c) => c.codigo)) }, [parceiro]) // eslint-disable-line react-hooks/exhaustive-deps
  // 17/12/2026: o resultado da Meta tem o nome do parceiro (no /v, contatos)
  const termo = termoDoResultado(parceiro)
  const [periodo, setPeriodo] = useState<IdPeriodo>('lancamento')
  const [meta, setMeta] = useState<RespostaDaMeta | null>(null)
  // 09/11/2026: a cobrança da conta é lida uma vez e vai para o selo, o resumo do topo e a aba Financeiro
  const cobranca = useCobranca(sessao, parceiro, api, meta)
  const [funil, setFunil] = useState<FunilDoBanco | null>(null)
  const [aoVivo, setAoVivo] = useState<{ total: Metricas; em: string } | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(false)
  // 04/11/2026: começa em "Só os de anúncio", que é o que se compara com o Gerenciador (o aparelho lembra a escolha)
  const [origem, setOrigemAgora] = useState<'todos' | 'anuncios'>(() => { try { return localStorage.getItem('aa-origem') === 'todos' ? 'todos' : 'anuncios' } catch { return 'anuncios' } })
  const setOrigem = (o: 'todos' | 'anuncios') => { setOrigemAgora(o); try { localStorage.setItem('aa-origem', o) } catch { /* só não lembra */ } }
  const [campanha, setCampanha] = useState('')
  const [ordem, setOrdem] = useState<{ col: string; desc: boolean }>({ col: 'gasto', desc: true })
  const [conjunto, setConjunto] = useState('')
  const [busca, setBusca] = useState('')
  // a busca filtra a tabela um instante depois da tecla: digitar não trava
  const buscaAdiada = useDeferredValue(busca)
  const [situacao, setSituacaoAgora] = useState<IdSituacao>(situacaoGuardada)
  const setSituacao = (v: IdSituacao) => { setSituacaoAgora(v); try { localStorage.setItem('aa-situacao', v) } catch { /* só não lembra */ } }
  const [atalhos, setAtalhos] = useState<string[]>([])
  const [regras, setRegras] = useState<Regra[]>([])
  const [colunas, setColunas] = useColunas()
  const [relatorio, setRelatorio] = useState(false)
  const [escolha, setEscolha] = useState({ de: diasAtras(6), ate: iso(new Date()) })
  const [anterior, setAnterior] = useState<Base | null>(null)
  const [abrirConectar, setAbrirConectar] = useState(false)
  const [horarios, setHorarios] = useState<DadosDeHorario | null>(null)
  const [aberto, setAberto] = useState<Anuncio | null>(null)
  const [chave, setChave] = useState('')
  const [salvando, setSalvando] = useState<{ ok?: string; erro?: string; indo?: boolean }>({})
  // a Meta recusou a chave guardada (bloqueio, permissão): o campo para trocar aparece sozinho
  const [falhaMeta, setFalhaMeta] = useState<string | null>(null)
  // escolher a conta que a chave enxerga (03/11/2026: o Victor anuncia por um login novo)
  const [contasDaChave, setContasDaChave] = useState<Descoberta | null>(null)
  const [pick, setPick] = useState<{ conta: string; pixel: string; pagina: string }>({ conta: '', pixel: '', pagina: '' })
  const [escolhendo, setEscolhendo] = useState<{ indo?: boolean; erro?: string }>({})
  const [banco, setBanco] = useState<string | null>(null)
  const [aba, setAbaAgora] = useState<IdAba>(abaGuardada)
  const [pedidoEstudio, setPedidoEstudio] = useState<{ tipo: 'novo' | 'teste'; n: number } | null>(null)
  const setAba = (a: IdAba) => { setAbaAgora(a); try { localStorage.setItem('aa-aba', a) } catch { /* sem memória neste aparelho */ } }
  const p = PERIODOS.find((x) => x.id === periodo)!
  const de = periodo === 'personalizado' ? escolha.de : p.de(), ate = periodo === 'personalizado' ? escolha.ate : p.ate()
  const nomeDoPeriodo = de === ate ? dataBr(de) : `${dataBr(de)} a ${dataBr(ate)}`

  // a conta e o período em vigor: resposta que chega depois de trocar (Naor ↔ Victor) é descartada
  const vigente = useRef(''); vigente.current = `${parceiro}|${de}|${ate}`
  /** Devolve o erro da Meta (ou null). `calado`: quem chamou mostra o erro no lugar dele. */
  const carregar = async (forcar = false, calado = false): Promise<string | null> => {
    if (!parceiro) return null
    const pedido = `${parceiro}|${de}|${ate}`
    setCarregando(true); setErro(null)
    const [m, f] = await Promise.allSettled([api.painel(sessao, parceiro, de, ate, forcar), api.funil(sessao, parceiro, de, ate)])
    if (vigente.current !== pedido) return null
    const recusou = m.status === 'fulfilled' && m.value && 'chaveInvalida' in m.value ? ((m.value as { erro?: string }).erro ?? 'A Meta não aceitou a chave.') : null
    const falhaDaMeta = m.status === 'fulfilled' ? recusou : (m.reason?.message ?? 'Não consegui falar com a Meta agora.') as string
    setFalhaMeta(m.status === 'fulfilled' ? null : falhaDaMeta)
    if (m.status === 'fulfilled') { setMeta(m.value); setAoVivo(null) } else if (!calado) setErro(falhaDaMeta)
    if (f.status === 'fulfilled') { setFunil(f.value); setBanco(new Date().toISOString()) } else setErro((e) => e ?? f.reason?.message)
    setCarregando(false)
    carregouOutras(pedido, de, ate)
    return falhaDaMeta
  }
  // o período anterior e os horários vêm depois, sem segurar a tela
  const carregouOutras = (pedido: string, de: string, ate: string) => {
    const ant = anteriorA(de, ate)
    void Promise.allSettled([api.resumo(sessao, parceiro, ant.de, ant.ate), api.funil(sessao, parceiro, ant.de, ant.ate), api.horarios(sessao, parceiro, de, ate)]).then(([r, fa, h]) => {
      if (vigente.current !== pedido) return
      const fun = fa.status === 'fulfilled' ? fa.value : null
      setAnterior({ meta: r.status === 'fulfilled' && 'total' in r.value ? r.value.total : null, banco: fun ? (origemRef.current === 'anuncios' ? fun.anuncio : fun.total) : null, comecou: fun ? (origemRef.current === 'anuncios' ? fun.passosAnuncio?.comecou ?? null : fun.passos?.comecou ?? null) : null })
      anteriorBruto.current = fun
      if (h.status === 'fulfilled') setHorarios(h.value)
    })
  }
  const origemRef = useRef(origem); origemRef.current = origem
  const anteriorBruto = useRef<FunilDoBanco | null>(null)
  useEffect(() => { setAnterior((a) => (a && anteriorBruto.current ? { ...a, banco: origem === 'anuncios' ? anteriorBruto.current.anuncio : anteriorBruto.current.total, comecou: origem === 'anuncios' ? anteriorBruto.current.passosAnuncio?.comecou ?? null : anteriorBruto.current.passos?.comecou ?? null } : a)) }, [origem])
  useEffect(() => { setMeta(null); setFunil(null); setAnterior(null); setHorarios(null); setFalhaMeta(null); void carregar() }, [parceiro, periodo, de, ate, sessao.token]) // eslint-disable-line react-hooks/exhaustive-deps
  // o "Atualizar" do topo do painel
  useEffect(() => { if (atualizarPedido > 0) void carregar(true) }, [atualizarPedido]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { aoMudarCarregando?.(carregando) }, [carregando]) // eslint-disable-line react-hooks/exhaustive-deps

  // ao vivo: o nosso banco a cada 10 s; a Meta (só o total) a cada 60 s
  const vivo = useRef({ de, ate, parceiro }); vivo.current = { de, ate, parceiro }
  useEffect(() => {
    const t1 = setInterval(() => {
      if (document.hidden) return
      const v = vivo.current
      const pedido = `${v.parceiro}|${v.de}|${v.ate}`
      api.funil(sessao, v.parceiro, v.de, v.ate).then((f) => { if (vigente.current !== pedido) return; setFunil(f); setBanco(new Date().toISOString()) }).catch(() => { /* tenta de novo */ })
    }, intervalo)
    const t2 = setInterval(() => {
      if (document.hidden) return
      const v = vivo.current
      const pedido = `${v.parceiro}|${v.de}|${v.ate}`
      api.resumo(sessao, v.parceiro, v.de, v.ate).then((r) => { if (vigente.current === pedido && 'total' in r) setAoVivo(r) }).catch(() => { /* idem */ })
    }, 60_000)
    return () => { clearInterval(t1); clearInterval(t2) }
  }, [sessao.token]) // eslint-disable-line react-hooks/exhaustive-deps

  const painel = meta && 'total' in meta ? meta as PainelDaMeta : null
  const total = aoVivo?.total ?? painel?.total ?? null
  const etapasDoBanco = funil ? (origem === 'anuncios' ? funil.anuncio : funil.total) : null
  // a jornada completa de cada cadastro (home e Pessoas) e as partes da Central de rastreio
  // a jornada (3 mil linhas) só carrega nas abas que a mostram
  const jornada = useJornada(sessao, parceiro, de, ate, buscarJornada, aba === 'geral' || aba === 'pessoas')
  const [resumoCentral, setResumoCentral] = useState<ResumoDaCentral | null>(null)
  const [linksCentral, setLinksCentral] = useState<LinkDeRastreio[]>([])
  const [ficha, setFicha] = useState<string | null>(null)
  const [filtroPessoas, setFiltroPessoas] = useState<string | null>(null)
  const [quemNasPessoas, setQuemNasPessoas] = useState<'cadastros' | 'visitantes'>('cadastros')
  const precisaCentral = aba === 'origens' || aba === 'criativos'
  const [falhaCentral, setFalhaCentral] = useState<string | null>(null)
  // os nomes dos links valem para todas as abas (Ao vivo, Pessoas, a ficha)
  useEffect(() => { void apiCentral.links(sessao).then(setLinksCentral).catch(() => { /* sem nome: aparece o código */ }) }, [sessao.token]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!precisaCentral) return
    let vivo = true
    // outro parceiro ou período: os números antigos saem da tela na hora
    setResumoCentral(null); setFalhaCentral(null)
    const puxar = () => apiCentral.resumo(sessao, parceiro, de, ate).then((r) => { if (vivo) { setResumoCentral(r); setFalhaCentral(null) } }).catch((e) => vivo && setFalhaCentral((e as Error).message))
    void puxar()
    const t = setInterval(() => { if (document.visibilityState === 'visible') void puxar() }, 30000)
    return () => { vivo = false; clearInterval(t) }
  }, [precisaCentral, parceiro, de, ate, sessao.token]) // eslint-disable-line react-hooks/exhaustive-deps
  const nomeDoAnuncio = useMemo(() => new Map((painel?.anuncios ?? []).map((a) => [a.id, a])), [painel])
  const fecharFicha = useCallback(() => setFicha(null), [])
  const irParaPessoas = useCallback((f: string) => { setFiltroPessoas(f); setQuemNasPessoas('cadastros'); setAbaAgora('pessoas'); try { localStorage.setItem('aa-aba', 'pessoas') } catch { /* só não lembra */ } window.scrollTo({ top: 0, behavior: 'smooth' }) }, [])
  const anunciosDoPainel = useMemo(() => painel?.anuncios ?? [], [painel])
  const nomeDoLink = useMemo(() => new Map(linksCentral.map((l) => [l.codigo, l.nome])), [linksCentral])
  const pixelEv = painel && 'eventos' in painel.pixel ? new Map(painel.pixel.eventos.map((e) => [e.nome, e.total])) : null
  const gasto = total?.gasto ?? 0
  const comCusto = origem === 'anuncios' && gasto > 0
  // "começaram o cadastro" no mesmo grupo das outras etapas: só anúncio, ou todo o /n (aí sem % a partir das etapas da Meta)
  // só anúncio: a contagem existe desde 04/11/2026 (Central de rastreio). Período que começa antes fica sem taxa e sem custo,
  // senão "começaram" (desde 04/11) contra "cadastrados" (desde o início do período) passaria de 100%
  const parcial = origem === 'anuncios' && de < '2026-11-04'
  const comecouBruto = funil ? (origem === 'anuncios' ? funil.passosAnuncio?.comecou ?? null : funil.passos?.comecou ?? null) : null
  const comecou = parcial ? null : comecouBruto

  const cadMeta = total?.cadastros ?? 0
  const etapas: EtapaDoFunil[] = [
    // 04/11/2026: "viram" são PESSOAS (o Alcance do Gerenciador); as impressões são as vezes que o anúncio apareceu
    { id: 'imp', dica: total?.alcance ? `Pessoas diferentes (alcance) · apareceu ${int(total.impressoes)} vezes` : 'Impressões do anúncio', nome: 'Viram o anúncio', valor: total?.alcance || total?.impressoes || 0, fonte: 'Meta', custo: total?.alcance ? gasto / total.alcance : null },
    { id: 'cli', dica: 'Cliques no link do anúncio', nome: 'Clicaram no anúncio', valor: total?.cliquesLink ?? 0, fonte: 'Meta', custo: total?.cliquesLink ? gasto / total.cliquesLink : null },
    { id: 'lpv', dica: 'A página abriu depois do clique', nome: 'Chegaram na página', valor: total?.lpv ?? 0, fonte: 'Meta', custo: total?.lpv ? gasto / total.lpv : null },
    { id: 'com', dica: origem !== 'anuncios' ? 'Todo o /n: mexeram no formulário' : parcial ? 'Vindos de anúncio, contados desde 04/11' : 'Vindos de anúncio, mexeram no formulário', nome: 'Começaram o cadastro', valor: comecouBruto ?? (origem === 'anuncios' ? 0 : pixelEv?.get('ComecouCadastro') ?? 0), fonte: 'Plataforma', custo: comecou ? gasto / comecou : null, semTaxa: origem !== 'anuncios' || parcial },
    // só anúncio: o cadastro é o da Meta (o mesmo do Gerenciador). As etapas seguintes são de quem a plataforma
    // acompanha pessoa a pessoa, então o questionário não leva % sobre os da Meta (seria outra base)
    origem === 'anuncios'
      ? { id: 'cad', dica: `Como no Gerenciador · ${total?.lpv ? `${pc(razao(cadMeta, total.lpv) * 100, 1)} de quem chegou na página` : `${termo.varios} da Meta`}`, nome: termo.fizeram, valor: cadMeta, fonte: 'Meta', custo: cadMeta ? gasto / cadMeta : null, semTaxa: true }
      : { id: 'cad', dica: 'Cadastro enviado', nome: 'Cadastrados', valor: etapasDoBanco?.cadastros ?? 0, fonte: 'Plataforma', custo: etapasDoBanco?.cadastros ? gasto / etapasDoBanco.cadastros : null, semTaxa: parcial },
    { id: 'que', dica: 'Inscrição completa',
      nome: 'Questionário respondido', valor: etapasDoBanco?.questionario ?? 0, fonte: 'Plataforma', custo: etapasDoBanco?.questionario ? gasto / etapasDoBanco.questionario : null, semTaxa: origem === 'anuncios' },
    { id: 'not', dica: 'Avisos da live ligados no celular', nome: 'Notificações ativadas', valor: etapasDoBanco?.notificacoes ?? 0, fonte: 'Plataforma', custo: etapasDoBanco?.notificacoes ? gasto / etapasDoBanco.notificacoes : null },
    { id: 'liv', dica: 'Presença na live de 09/11', nome: 'Assistiram à live', valor: etapasDoBanco?.live ?? 0, fonte: 'Plataforma', custo: etapasDoBanco?.live ? gasto / etapasDoBanco.live : null },
    { id: 'gfm', dica: 'Acesso liberado depois da live', nome: 'GF Member', valor: etapasDoBanco?.liberados ?? 0, fonte: 'Plataforma', custo: etapasDoBanco?.liberados ? gasto / etapasDoBanco.liberados : null },
  ]

  const nossoPorAnuncio = useMemo(() => new Map((funil?.porAnuncio ?? []).map((a) => [a.id, a])), [funil])
  const linhas: Linha[] = useMemo(() => (painel?.anuncios ?? [])
    .filter((a) => (!campanha || a.campanhaId === campanha) && (!conjunto || a.conjuntoId === conjunto))
    .map((a) => ({ a: { ...a, inicioConjunto: painel?.conjuntos.find((c) => c.id === a.conjuntoId)?.inicio ?? null }, real: nossoPorAnuncio.get(a.id) })), [painel, campanha, conjunto, nossoPorAnuncio])
  // as médias dos atalhos são as de todos os anúncios; a situação só escolhe quais aparecem
  const ctxDosAtalhos = useMemo(() => contexto(linhas), [linhas])
  const contagemDaSituacao = useMemo(() => new Map(SITUACOES.map((x) => [x.id, linhas.filter((l) => x.passa(l.a.status)).length])), [linhas])
  const regraDaSituacao = SITUACOES.find((x) => x.id === situacao) ?? SITUACOES[0]
  const linhasNaSituacao = useMemo(() => linhas.filter((l) => regraDaSituacao.passa(l.a.status)), [linhas, regraDaSituacao])
  const filtradas = useMemo(() => {
    const m = METRICA.get(ordem.col)
    const v = (l: Linha) => { const x = m?.valor(l); return x == null || !Number.isFinite(x) ? (ordem.desc ? -Infinity : Infinity) : x }
    return aplicar(linhasNaSituacao, buscaAdiada, atalhos, regras, ctxDosAtalhos).sort((x, y) => (ordem.desc ? v(y) - v(x) : v(x) - v(y)))
  }, [linhasNaSituacao, buscaAdiada, atalhos, regras, ordem, ctxDosAtalhos])
  const conjuntoPorId = useMemo(() => new Map((painel?.conjuntos ?? []).map((c) => [c.id, c])), [painel])
  const campanhaPorId = useMemo(() => new Map((painel?.campanhas ?? []).map((c) => [c.id, c])), [painel])
  const abrirAnuncio = useCallback((a: Anuncio) => setAberto(a), [])
  const salvarOrcamento = useCallback(async (conjuntoId: string, v: number) => {
    await apiEstudio.orcamento(sessao, parceiro, conjuntoId, v)
    setOrcNovo((o) => ({ ...o, [conjuntoId]: v }))
  }, [apiEstudio, sessao, parceiro])

  // o orçamento por dia (04/11/2026, Tiago: "uma coluna mostrando quanto tá o investimento diário de cada anúncio, com o lápis"):
  // é do conjunto (os anúncios do mesmo conjunto dividem); o que acabou de ser salvo aparece na hora, antes da Meta reler
  const [orcNovo, setOrcNovo] = useState<Record<string, number>>({})
  useEffect(() => { setOrcNovo({}) }, [parceiro, meta])
  // 09/11/2026: o Off/On do Gerenciador (anúncio, conjunto e campanha); depois de mudar, lê a Meta de novo sem o guardado
  const liga = useLigaDesliga(apiEstudio, sessao, parceiro, () => void carregar(true, true))
  const alternarItem = useCallback((tipo: TipoDoItem, id: string, nome: string, ligar: boolean) => { void liga.alternar(tipo, id, nome, ligar) }, [liga.alternar])
  const conferirLiga = liga.conferir
  useEffect(() => {
    if (!painel) return
    const m = new Map<string, boolean>()
    for (const x of [...painel.campanhas, ...painel.conjuntos, ...painel.anuncios]) m.set(x.id, estaLigado(x.ligado, x.status))
    conferirLiga(m)
  }, [painel, conferirLiga])
  const qtdPorConjunto = useMemo(() => {
    const m = new Map<string, number>()
    for (const a of painel?.anuncios ?? []) m.set(a.conjuntoId, (m.get(a.conjuntoId) ?? 0) + 1)
    return m
  }, [painel])
  // o diário e a média por dia dos conjuntos com orçamento total, separados para o rodapé explicar a conta
  const orcamentoDosFiltrados = useMemo(() => {
    const vistos = new Set<string>(); let diario = 0, doTotal = 0
    for (const l of filtradas) {
      const c = conjuntoPorId.get(l.a.conjuntoId)
      if (!c || vistos.has(c.id) || !/ACTIVE|IN_PROCESS|PENDING|WITH_ISSUES/.test(c.status)) continue
      vistos.add(c.id); diario += orcNovo[c.id] ?? c.orcDia; doTotal += porDiaDoTotal(c)
    }
    return { diario, doTotal, soma: diario + doTotal }
  }, [filtradas, conjuntoPorId, orcNovo])
  const somaFiltrada = useMemo(() => (filtradas.length > 1 ? somarLinhas(filtradas) : null), [filtradas])
  // 05/11/2026, noite (espelho do Gerenciador): quando a tabela mostra a conta, uma campanha ou um conjunto inteiro,
  // o rodapé usa o total que a Meta dá para ele (com alcance e frequência de pessoas, que não se somam por anúncio)
  const totalDaMeta = useMemo(() => {
    if (situacao !== 'todos' || buscaAdiada.trim() || atalhos.length || regras.length) return null
    return conjunto ? conjuntoPorId.get(conjunto)?.m ?? null : campanha ? campanhaPorId.get(campanha)?.m ?? null : total
  }, [situacao, buscaAdiada, atalhos, regras, conjunto, campanha, conjuntoPorId, campanhaPorId, total])
  const totalDiaDaConta = useMemo(() => {
    const ligado = (s: string) => /ACTIVE|IN_PROCESS|PENDING|WITH_ISSUES/.test(s)
    return (painel?.conjuntos ?? []).filter((c) => ligado(c.status)).reduce((s, c) => s + (orcNovo[c.id] ?? c.orcDia) + porDiaDoTotal(c), 0)
      + (painel?.campanhas ?? []).filter((c) => ligado(c.status)).reduce((s, c) => s + c.orcDia, 0)
  }, [painel, orcNovo])
  // o custo comparado com o período anterior usa só os cadastros que vieram de anúncio, qualquer que seja a escolha da tela
  const listaDeAlertas = useMemo(() => alertas(linhas, total, etapasDoBanco, anterior, total ? { agora: total.cadastros, antes: anterior?.meta?.cadastros ?? null } : null, termo), [linhas, total, etapasDoBanco, anterior, termo])
  const dias = useMemo(() => {
    const mapa = new Map<string, { dia: string; gasto: number; meta: number; nosso: number }>()
    for (let d = new Date(`${de}T12:00:00`); iso(d) <= ate; d.setDate(d.getDate() + 1)) mapa.set(iso(d), { dia: iso(d), gasto: 0, meta: 0, nosso: 0 })
    for (const d of painel?.porDia ?? []) { const x = mapa.get(d.dia); if (x) { x.gasto = d.gasto; x.meta = d.cadastros } }
    for (const d of funil?.porDia ?? []) { const x = mapa.get(d.dia); if (x) x.nosso = origem === 'anuncios' ? d.deAnuncio : d.cadastros }
    return [...mapa.values()]
  }, [painel, funil, de, ate, origem])

  const salvarChave = async (valor: string) => {
    setSalvando({ indo: true })
    try { await api.salvarChave(sessao, parceiro, valor) }
    catch (e) { setSalvando({ erro: (e as Error).message }); return }
    setChave('')
    if (!valor) { setSalvando({ ok: 'Chave removida.' }); void carregar(true); return }
    // só diz "conectada" depois que a Meta aceitou a chave de verdade
    setSalvando({ indo: true, ok: 'Chave guardada. Procurando as contas que ela alcança…' })
    if (await abrirEscolha(true)) { setSalvando({ ok: 'Chave guardada. Agora escolha a conta de anúncios.' }); return }
    setSalvando({ indo: true, ok: 'Chave guardada. Testando com a Meta…' })
    const falha = await carregar(true, true)
    setSalvando(falha ? { erro: falha } : { ok: 'Conta conectada. Os números já estão na tela.' })
  }

  /** Lê as contas que a chave alcança. `soSePreciso`: só abre se a conta de agora não estiver entre elas. Devolve se abriu. */
  const abrirEscolha = async (soSePreciso = false): Promise<boolean> => {
    setEscolhendo({ indo: true })
    try {
      const r = await api.descobrir(sessao, parceiro)
      if (!('contas' in r)) { setEscolhendo({ erro: 'erro' in r ? r.erro : 'Cole a chave primeiro.' }); return !soSePreciso }
      const alcanca = r.contas.some((c) => c.id === r.atual.conta)
      if (soSePreciso && alcanca && contaAtual?.contaNome) { setEscolhendo({}); return false }
      const inicial = r.contas.find((c) => c.id === r.atual.conta) ?? (r.contas.length === 1 ? r.contas[0] : null)
      setPick({ conta: inicial?.id ?? '', pixel: inicial?.pixels.find((x) => x.id === r.atual.pixel)?.id ?? (inicial?.pixels.length === 1 ? inicial.pixels[0].id : ''),
        pagina: r.paginas.find((x) => x.id === r.atual.pagina)?.id ?? (r.paginas.length === 1 ? r.paginas[0].id : '') })
      setContasDaChave(r); setEscolhendo({})
      return true
    } catch (e) { setEscolhendo({ erro: (e as Error).message }); return !soSePreciso }
  }
  const usarConta = async () => {
    setEscolhendo({ indo: true })
    try {
      await api.escolher(sessao, parceiro, pick.conta, pick.pixel, pick.pagina || null)
      setContasDaChave(null); setEscolhendo({}); setSalvando({ indo: true, ok: 'Conta escolhida. Testando com a Meta…' })
      const falha = await carregar(true, true)
      setSalvando(falha ? { erro: falha } : { ok: 'Conta conectada. Os números já estão na tela.' })
    } catch (e) { setEscolhendo({ erro: (e as Error).message }) }
  }

  const contaAtual = contas.find((c) => c.codigo === parceiro)
  const nomeParceiro = contaAtual?.nome ?? ''
  // outra conta do mesmo gerenciador de negócios: a mesma chave serve às duas
  const vizinha = contas.find((c) => c.codigo !== parceiro && contaAtual && c.negocio === contaAtual.negocio)
  const copiarChave = async () => {
    if (!vizinha) return
    setSalvando({ indo: true })
    try { await api.copiarChave(sessao, vizinha.codigo, parceiro) }
    catch (e) { setSalvando({ erro: (e as Error).message }); return }
    setSalvando({ indo: true, ok: 'Chave copiada. Testando com a Meta…' })
    const falha = await carregar(true, true)
    setSalvando(falha ? { erro: falha } : { ok: 'Conta conectada com a mesma chave. Os números já estão na tela.' })
  }
  const semChave = meta != null && 'semChave' in meta
  const chaveRuim = (meta != null && 'chaveInvalida' in meta) || (!!falhaMeta && !(meta && 'total' in meta))
  const campanhaDe = (id: string) => painel?.campanhas.find((c) => c.id === id)?.nome ?? ''
  const cabecalho = (id: string) => {
    const m = METRICA.get(id)!
    return <th key={id} className="num"><button type="button" title={m.dica ?? m.nome} className={ordem.col === id ? 'on' : ''} onClick={() => setOrdem((o) => ({ col: id, desc: o.col === id ? !o.desc : !m.menorMelhor }))}>{m.curto}{ordem.col === id ? (ordem.desc ? ' ↓' : ' ↑') : ''}</button></th>
  }

  if (!contas.length) return <p className="aa-vazio">Nenhum parceiro desta plataforma tem conta de anúncios ligada.</p>

  // 04/11/2026, Tiago: "os números da plataforma precisam bater com os da Meta, não pode ter divergência".
  // O cadastro dos anúncios é o da Meta, o mesmo do Gerenciador. A plataforma acompanha pessoa a pessoa
  // só quem chegou pelo link do anúncio neste aparelho (cadAcompanhados): é a base das etapas seguintes.
  const cadDeAnuncio = total?.cadastros ?? 0
  const qtdAlertas = listaDeAlertas.filter((a) => a.tipo !== 'bom').length
  // a aba Financeiro ganha um "!" com pagamento parado ou recusa depois da última cobrança aprovada
  const cobrancaLida = cobranca.estado && 'c' in cobranca.estado ? cobranca.estado.c : null
  const iCobrada = cobrancaLida ? cobrancaLida.eventos.findIndex((e) => e.tipo === 'cobrada') : -1
  const financeiroComProblema = !!cobrancaLida && (DE_PAGAMENTO.has(cobrancaLida.conta.status) || cobrancaLida.conta.status === 2
    || cobrancaLida.eventos.slice(0, iCobrada < 0 ? undefined : iCobrada).some((e) => e.tipo === 'recusada'))

  /*
    09/11/2026 (Tiago: "quando eu troco aquele filtro, todos do /n ou só os de anúncio, não muda nada, os números
    continuam iguais"): o filtro ficava no topo, colado nos números da Meta (que são sempre só de anúncio e não mudam).
    Ele age na jornada depois do cadastro: agora aparece só onde age (Visão geral, Pessoas, Custos), com o que muda.
  */
  const seletorDeOrigem = (
    <div className="aa-origem">
      <div>
        <b>Quem entra na jornada</b>
        <small>{origem === 'anuncios' ? `Só quem chegou pelos anúncios: o ${termo.um} é o da Meta e o resto é de quem a plataforma acompanha.` : `Todos os cadastros do /${parceiro}, de qualquer origem (anúncio, Instagram, link direto…).`}</small>
      </div>
      <div className="aa-troca" role="group" aria-label="De onde vieram os cadastros">
        <button type="button" className={origem === 'anuncios' ? 'on' : ''} onClick={() => setOrigem('anuncios')}>Só os de anúncio</button>
        <button type="button" className={origem === 'todos' ? 'on' : ''} onClick={() => setOrigem('todos')}>Todos do /{parceiro}</button>
      </div>
    </div>
  )

  return (
    <div className="aa">
      <div className="aa-topo">
        <div className="aa-conta">
          {contas.length > 1 && !seletorNoTopo && (
            <div className="aa-troca aa-contas" role="tablist" aria-label="Conta de anúncios">
              {contas.map((c) => <button key={c.codigo} type="button" role="tab" aria-selected={parceiro === c.codigo} className={parceiro === c.codigo ? 'on' : ''} onClick={() => setParceiro(c.codigo)}>{c.nome}</button>)}
            </div>
          )}
          <div><small>Conta de anúncios do {nomeParceiro}</small><b>{painel?.conta.nome || contaAtual?.contaNome || 'Conta ainda não escolhida'}</b>
            {meta && !semChave && !contasDaChave && <button type="button" className="aa-trocar-conta" onClick={() => void abrirEscolha()} disabled={escolhendo.indo}>{escolhendo.indo ? 'Procurando…' : 'Trocar a conta'}</button>}
          </div>
          {/* 08/11/2026: o selo abre a cobrança da conta (Cobranca.tsx); 09/11: embaixo, o resumo do financeiro leva à aba */}
          {painel && <CobrancaDaConta cobranca={cobranca} statusDoPainel={painel.conta.status} nomeParceiro={nomeParceiro} abrirFinanceiro={() => setAba('financeiro')} />}
          {painel && <ResumoFinanceiro cobranca={cobranca} abrir={() => setAba('financeiro')} />}
        </div>
        <div className="aa-acoes">
          <button type="button" className="aa-atualizar aa-subir" onClick={() => { setAba('estudio'); setPedidoEstudio({ tipo: 'novo', n: Date.now() }) }}><span aria-hidden="true">+</span>Subir anúncio</button>
          <button type="button" className="aa-atualizar" onClick={() => setRelatorio(true)}>Relatório</button>
          {!aoMudarCarregando && <button type="button" className="aa-atualizar" onClick={() => void carregar(true)} disabled={carregando}>{carregando ? 'Atualizando…' : 'Atualizar agora'}</button>}
        </div>
      </div>

      {painel && <AvisoDePagamento status={painel.conta.status} link={`https://business.facebook.com/billing_hub/accounts/details?asset_id=${painel.conta.id}`} nomeParceiro={nomeParceiro} />}

      {/* o período vale para a página inteira; o filtro de origem foi para onde ele age (09/11/2026, abaixo) */}
      <div className="aa-filtro-geral">
        <div className="aa-campo">
          <small>Período</small>
          <div className="aa-periodo" role="tablist" aria-label="Período">
            {PERIODOS.map((x) => <button key={x.id} type="button" role="tab" aria-selected={periodo === x.id} className={periodo === x.id ? 'on' : ''} onClick={() => setPeriodo(x.id)}>{x.nome}</button>)}
          </div>
          {/* as datas exatas, para escolher o mesmo período no Gerenciador */}
          <small className="aa-periodo-datas">{de === ate ? dataBr(de) : `${dataBr(de)} a ${dataBr(ate)}`} · no Gerenciador, escolha estas mesmas datas</small>
          {periodo === 'personalizado' && (
            <div className="aa-datas">
              <label>De <input type="date" value={escolha.de} max={escolha.ate} onChange={(e) => e.target.value && setEscolha((x) => ({ ...x, de: e.target.value }))} /></label>
              <label>Até <input type="date" value={escolha.ate} min={escolha.de} max={iso(new Date())} onChange={(e) => e.target.value && setEscolha((x) => ({ ...x, ate: e.target.value }))} /></label>
            </div>
          )}
        </div>
      </div>

      {erro && <div className="aa-erro">{erro}</div>}
      {painel?.ponte && !abrirConectar && (
        <div className="aa-ponte">
          <i aria-hidden="true" />
          <p><b>Números da Meta pela integração do Claude</b> · atualizados às {hora(painel.ponte.em)}. Chegam a cada 30 minutos, com o computador do Tiago ligado. Com a chave do {nomeParceiro}, ficam ao vivo.</p>
          <button type="button" onClick={() => setAbrirConectar(true)}>Colar a chave</button>
        </div>
      )}
      {(semChave || chaveRuim || abrirConectar) && (
        <section className="aa-conectar">
          <div>
            <h3>{chaveRuim ? 'A chave da Meta parou de funcionar' : `Conectar a conta de anúncios do ${nomeParceiro}`}</h3>
            <p>{chaveRuim ? 'A Meta recusou a chave guardada. Gere uma nova e cole abaixo: ela substitui a antiga na hora.' : 'O funil já mostra o que acontece dentro da plataforma. Para trazer investimento, cliques e cada anúncio, cole aqui a chave de acesso da conta de anúncios. A mesma chave liga também o envio do pixel pelo servidor.'}</p>
            <ol>
              <li>Entre no Facebook com o login dono da conta de anúncios. Em <b>developers.facebook.com</b>, <b>Criar app</b> com o caso de uso <b>Criar e gerenciar anúncios com a API de Marketing</b>, ligado ao gerenciador de negócios da conta.</li>
              <li>Em <b>business.facebook.com › Configurações › Usuários do sistema</b>, criar um usuário <b>Administrador</b> (ou usar o que já existe).</li>
              <li><b>Atribuir ativos</b> a ele, com controle total: {contaAtual?.contaNome ? <>a conta <b>{contaAtual.contaNome}</b>, o pixel <b>{contaAtual.pixelNome}</b></> : <>a conta de anúncios, o pixel</>}, a página do Facebook e o app criado.</li>
              <li><b>Gerar novo token</b> com esse app, validade <b>Nunca</b>, marcando <b>ads_read</b>, <b>ads_management</b> e <b>business_management</b>. Se o negócio pedir, outro administrador aprova.</li>
              <li>Cole aqui. A plataforma mostra as contas que a chave alcança para você escolher.</li>
            </ol>
          </div>
          <form onSubmit={(e) => { e.preventDefault(); if (chave.trim()) void salvarChave(chave) }}>
            <label htmlFor="aa-chave">Chave de acesso da Meta</label>
            <input id="aa-chave" type="password" autoComplete="off" spellCheck={false} value={chave} onChange={(e) => setChave(e.target.value)} placeholder="Cole a chave que começa com EA" />
            <button type="submit" disabled={salvando.indo || !chave.trim()}>{salvando.indo ? 'Conectando…' : 'Conectar'}</button>
            {vizinha && !chaveRuim && (
              <button type="button" className="aa-mesma-chave" onClick={() => void copiarChave()} disabled={salvando.indo}>Usar a mesma chave do {vizinha.nome}
                <small>As duas contas estão no mesmo gerenciador de negócios. Antes, confira se a conta {contaAtual?.contaNome} e o {contaAtual?.pixelNome} estão em “Atribuir ativos” do mesmo usuário.</small>
              </button>
            )}
            {chaveRuim && !contasDaChave && <button type="button" className="aa-cancelar" onClick={() => void abrirEscolha()} disabled={escolhendo.indo}>{escolhendo.indo ? 'Procurando…' : 'Ver as contas que a chave guardada alcança'}</button>}
            {abrirConectar && !semChave && !chaveRuim && <button type="button" className="aa-cancelar" onClick={() => setAbrirConectar(false)}>Agora não</button>}
            {salvando.erro && <p className="aa-erro">{salvando.erro}</p>}
            {salvando.ok && <p className="aa-ok">{salvando.ok}</p>}
            <small>A chave fica guardada no servidor e não aparece de novo nem para quem salvou.</small>
          </form>
        </section>
      )}

      {contasDaChave && (() => {
        const c = contasDaChave.contas.find((x) => x.id === pick.conta)
        return (
          <section className="aa-conectar aa-escolher" aria-labelledby="aa-escolher-titulo">
            <div>
              <h3 id="aa-escolher-titulo">Qual é a conta de anúncios do {nomeParceiro}?</h3>
              <p>{contasDaChave.contas.length ? 'A chave alcança estas contas. Escolha a que vai anunciar a GlobalFly: o painel, o Estúdio e o pixel do servidor passam a usar ela.' : 'A chave não alcança nenhuma conta de anúncios. Em Usuários do sistema › Atribuir ativos, adicione a conta com controle total e toque em Procurar de novo.'}</p>
              <div className="aa-escolher-lista" role="radiogroup" aria-label="Contas de anúncios">
                {contasDaChave.contas.map((x) => (
                  <label key={x.id} className={pick.conta === x.id ? 'on' : ''}>
                    <input type="radio" name="aa-conta" checked={pick.conta === x.id} onChange={() => setPick({ conta: x.id, pixel: x.pixels.length === 1 ? x.pixels[0].id : '', pagina: pick.pagina })} />
                    <span><b>{x.nome || `Conta ${x.id}`}</b><small>Nº {x.id}{x.negocio ? ` · ${x.negocio}` : ''} · {x.status === 1 ? 'Ativa' : 'Com restrição'}{x.moeda ? ` · ${x.moeda}` : ''}</small></span>
                  </label>
                ))}
              </div>
            </div>
            <form onSubmit={(e) => { e.preventDefault(); if (pick.conta && pick.pixel) void usarConta() }}>
              <label htmlFor="aa-pixel">Pixel da conta</label>
              <select id="aa-pixel" value={pick.pixel} onChange={(e) => setPick({ ...pick, pixel: e.target.value })} disabled={!c}>
                <option value="">{!c ? 'Escolha a conta primeiro' : c.pixels.length ? 'Escolha o pixel' : 'Essa conta não tem pixel'}</option>
                {c?.pixels.map((x) => <option key={x.id} value={x.id}>{x.nome || x.id} · {x.id}</option>)}
              </select>
              <label htmlFor="aa-pagina">Página que assina os anúncios</label>
              <select id="aa-pagina" value={pick.pagina} onChange={(e) => setPick({ ...pick, pagina: e.target.value })}>
                <option value="">{contasDaChave.paginas.length ? 'Escolher depois' : 'A chave não alcança nenhuma página'}</option>
                {contasDaChave.paginas.map((x) => <option key={x.id} value={x.id}>{x.nome}{x.instagram ? ` · @${x.instagram.usuario}` : ''}</option>)}
              </select>
              <button type="submit" disabled={escolhendo.indo || !pick.conta || !pick.pixel}>{escolhendo.indo ? 'Guardando…' : 'Usar esta conta'}</button>
              <button type="button" className="aa-cancelar" onClick={() => void abrirEscolha()} disabled={escolhendo.indo}>Procurar de novo</button>
              <button type="button" className="aa-cancelar" onClick={() => { setContasDaChave(null); setEscolhendo({}) }} disabled={escolhendo.indo}>Agora não</button>
              {escolhendo.erro && <p className="aa-erro">{escolhendo.erro}</p>}
              {c && !c.pixels.length && <small>Crie o pixel no Gerenciador de Eventos dessa conta (ou atribua o pixel ao usuário do sistema) e toque em Procurar de novo.</small>}
              {!pick.pagina && <small>Sem a página, o painel funciona, mas o Estúdio só sobe anúncio depois que ela for escolhida.</small>}
            </form>
          </section>
        )
      })()}
      {!contasDaChave && escolhendo.erro && <div className="aa-erro">{escolhendo.erro}</div>}
      {/* o recado de quem acabou de escolher a conta, quando o quadro de conectar não está na tela */}
      {!contasDaChave && !(semChave || chaveRuim || abrirConectar) && (salvando.ok || salvando.erro) && <p className={salvando.erro ? 'aa-erro' : 'aa-ok'} role="status">{salvando.erro ?? salvando.ok}</p>}

      {/* o resumo do período: antes uma frase, desde 09/11/2026 os cinco números do Gerenciador com a linha de cada dia */}
      {total && (
        <NumerosDoPeriodo termo={termo} temCompra={(painel?.conjuntos ?? []).some((c) => c.resultado === 'compra')} total={{ ...total, cadastros: cadDeAnuncio }} porDia={painel?.porDia ?? []} periodo={de === ate ? dataBr(de) : `${ddmm(de)} a ${ddmm(ate)}`}
          alertas={qtdAlertas} verAlertas={() => setAba('geral')} brl={(v) => brl(v)} int={int} />
      )}

      <nav className="aa-abas" role="tablist" aria-label="Partes do painel">
        {ABAS.map((x) => (
          <button key={x.id} type="button" role="tab" aria-selected={aba === x.id} className={aba === x.id ? 'on' : ''} onClick={() => { if (x.id === 'pessoas') setFiltroPessoas(null); setAba(x.id) }}>
            {x.nome}
            {x.id === 'anuncios' && painel ? <i>{int(painel.anuncios.length)}</i> : null}
            {x.id === 'geral' && qtdAlertas ? <i className="alerta">{qtdAlertas}</i> : null}
            {x.id === 'estudio' ? <i className="novo">Novo</i> : null}
            {x.id === 'financeiro' && financeiroComProblema ? <i className="alerta fn-alerta" title="Pagamento com problema">!</i> : null}
          </button>
        ))}
      </nav>

      {aba === 'geral' && (
        <>
          {/* 04/11/2026: a leitura da I.A. vem primeiro ("logo que a gente bate o olho") */}
          <AnaliseIA sessao={sessao} api={apiAnalise} parceiro={parceiro} de={de} ate={ate} nomeDoPeriodo={nomeDoPeriodo} contaNome={painel?.conta.nome || contaAtual?.contaNome || ''}
            totalDiaAtual={totalDiaDaConta} moeda={(v) => naMoedaDaConta(v, painel?.conta.moeda ?? 'BRL')} pronta={!!painel} recarregar={() => void carregar(true)} />
          {seletorDeOrigem}
          <DoAnuncioAoDinheiro pessoas={jornada.pessoas} total={jornada.total} falha={jornada.falha} gasto={total?.gasto ?? 0} moeda={painel?.conta.moeda ?? 'BRL'} meta={total} anuncios={anunciosDoPainel}
            origem={origem} parceiro={parceiro} aPessoas={irParaPessoas} />
          {listaDeAlertas.length ? (
            <section className="aa-cartao">
              <header><div><span className="rot">Anúncios da Meta</span><h3>O que merece atenção nos anúncios</h3></div></header>
              <Alertas lista={listaDeAlertas} />
            </section>
          ) : <p className="aa-tudo-ok"><i aria-hidden="true" /><span><b>Nada fora do normal</b> neste período: custos e anúncios dentro do esperado.</span></p>}

          {painel && (
            <section className="aa-cartao">
              <header><div><span className="rot">Dia a dia</span><h3>Investimento e {termo.varios}</h3></div></header>
              <GraficoDoDia dias={dias} origem={origem} soMeta={origem === 'anuncios'} termo={termo} />
            </section>
          )}

          <section className="aa-cartao">
            <header><div><span className="rot">Quando as pessoas se cadastram</span><h3>Melhores horários</h3></div></header>
            <Horarios dados={horarios} origem={origem} />
          </section>
        </>
      )}

      {aba === 'aovivo' && (
        <>
          <section className="aa-cartao aa-funil">
            <header>
              <div><span className="rot">Ao vivo</span><h3>Funil do lançamento</h3></div>
              <Atualizado desde={banco} />
            </header>
            <Funil3D etapas={etapas} mostrarCusto={comCusto} />
            <p className="aa-nota">{origem === 'anuncios'
                ? `As etapas da Meta (viram, clicaram, chegaram e os ${termo.varios}) são as mesmas do Gerenciador, a cada minuto. Começaram o cadastro e do questionário em diante, a plataforma conta quem ela acompanha pessoa a pessoa, a cada 10 segundos.`
                : `As três primeiras etapas vêm da Meta, a cada minuto. As outras vêm da plataforma, a cada 10 segundos, com todos os cadastros do /${parceiro}, de anúncio ou não.`}</p>
          </section>

          <AoVivo sessao={sessao} api={apiCentral} parceiro={parceiro} nomeDoAnuncio={nomeDoAnuncio} nomeDoLink={nomeDoLink} abrir={setFicha} />
        </>
      )}

      {aba === 'pessoas' && (
        <>
          <div className="aa-troca jc-quem-troca" role="group" aria-label="Quem mostrar">
            <button type="button" className={quemNasPessoas === 'cadastros' ? 'on' : ''} onClick={() => setQuemNasPessoas('cadastros')}>Cadastros e a jornada completa</button>
            <button type="button" className={quemNasPessoas === 'visitantes' ? 'on' : ''} onClick={() => setQuemNasPessoas('visitantes')}>Todos os visitantes</button>
          </div>
          {quemNasPessoas === 'cadastros' && seletorDeOrigem}
          {quemNasPessoas === 'cadastros'
            ? <TabelaDaJornada pessoas={jornada.pessoas} falha={jornada.falha} filtroInicial={filtroPessoas} origem={origem} nomeDoAnuncio={nomeDoAnuncio} abrir={setFicha} />
            : <VisitantesDaCentral sessao={sessao} api={apiCentral} parceiro={parceiro} de={de} ate={ate} nomeDoAnuncio={nomeDoAnuncio} nomeDoLink={nomeDoLink} abrir={setFicha} />}
        </>
      )}

      {aba === 'instagram' && <InstagramDoParceiro key={parceiro} sessao={sessao} api={apiInstagram} parceiro={parceiro} nomeDoParceiro={nomeParceiro} />}

      {aba === 'origens' && (
        <>
          {falhaCentral && <p className="aa-erro">{falhaCentral}</p>}
          <Origens resumo={resumoCentral} nomeDoLink={nomeDoLink} nomeDoAnuncio={nomeDoAnuncio} irParaLinks={() => document.getElementById('aa-links')?.scrollIntoView({ behavior: 'smooth' })} />
          <div id="aa-links"><Links key={parceiro} sessao={sessao} api={apiCentral} links={linksCentral} setLinks={setLinksCentral} parceiro={parceiro} /></div>
        </>
      )}

      {aba === 'criativos' && <CriativosDaCentral meta={{ anuncios: anunciosDoPainel, falha: semChave ? 'Os criativos aparecem quando a conta for conectada.' : !painel && falhaMeta ? falhaMeta : null, carregando: !painel && !semChave && !falhaMeta }} resumo={resumoCentral} />}

      {ficha && <Ficha sessao={sessao} api={apiCentral} visitante={ficha} fechar={fecharFicha} abrir={setFicha} nomeDoAnuncio={nomeDoAnuncio} nomeDoLink={nomeDoLink} />}

      {aba === 'estudio' && (
        <EstudioDeAnuncios key={parceiro} sessao={sessao} api={apiEstudio} parceiro={parceiro} contaNome={painel?.conta.nome || contaAtual?.contaNome || ''} painel={painel} funil={funil}
          custoPorCadastro={total && cadDeAnuncio ? total.gasto / cadDeAnuncio : null} recarregar={() => void carregar(true)}
          abrirChave={() => { setAbrirConectar(true); window.scrollTo({ top: 0, behavior: 'smooth' }) }} pedido={pedidoEstudio} aoUsarPedido={() => setPedidoEstudio(null)} />
      )}

      {aba === 'custos' && (
        <>
          {total && (
            <section className="aa-cartao">
              <header><div><span className="rot">Entrega dos anúncios</span><h3>Como o anúncio está rodando</h3></div></header>
              <div className="aa-kpis seis">
                <div><small>CPM</small><b>{brl(total.cpm)}</b><span>custo de mil impressões</span></div>
                <div><small>CTR no link</small><b>{pc(total.ctrLink)}</b><span>{int(total.cliquesLink)} cliques a cada {int(total.impressoes)} impressões</span></div>
                <div><small>Custo por clique</small><b>{brl(total.cpcLink)}</b><span>no link do anúncio</span></div>
                <div><small>Alcance</small><b>{int(total.alcance)}</b><span>pessoas · cada uma viu {dec(total.frequencia)} vezes</span></div>
                <div><small>Página carregou</small><b>{pc(razao(total.lpv, total.cliquesLink) * 100, 1)}</b><span>{int(total.lpv)} de {int(total.cliquesLink)} cliques</span></div>
                <div><small>Página → {termo.um}</small><b>{pc(razao(cadDeAnuncio, total.lpv) * 100, 1)}</b><span>{int(cadDeAnuncio)} {termo.varios} de {int(total.lpv)} visitas</span></div>
              </div>
            </section>
          )}
          <section className="aa-cartao">
            <header><div><span className="rot">Comparado com {anteriorA(de, ate).de === anteriorA(de, ate).ate ? dataBr(anteriorA(de, ate).de) : `${dataBr(anteriorA(de, ate).de)} a ${dataBr(anteriorA(de, ate).ate)}`}</span><h3>Quanto custa cada passo</h3></div></header>
            {seletorDeOrigem}
            <Custos atual={{ meta: total, banco: etapasDoBanco, comecou }} anterior={anterior} origem={origem} termo={termo} />
          </section>
        </>
      )}

      {aba === 'anuncios' && (!painel ? <p className="aa-vazio">{semChave ? 'Os anúncios aparecem quando a conta for conectada.' : 'Carregando…'}</p> : (
        <>
          <section className="aa-cartao">
            <header>
              <div><span className="rot">{int(filtradas.length)} de {int(linhas.length)} {linhas.length === 1 ? 'anúncio' : 'anúncios'} · clique em um para ver tudo dele</span><h3>Cada anúncio</h3></div>
            </header>
            <div className="aa-situacao" role="tablist" aria-label="Situação do anúncio">
              {SITUACOES.map((x) => {
                const n = contagemDaSituacao.get(x.id) ?? 0
                return (
                  <button key={x.id} type="button" role="tab" aria-selected={situacao === x.id} className={`${situacao === x.id ? 'on' : ''} ${x.id}`} disabled={x.id !== 'todos' && n === 0 && situacao !== x.id} onClick={() => setSituacao(x.id)}>
                    {x.nome}<i>{int(n)}</i>
                  </button>
                )
              })}
            </div>
            <Filtros linhas={linhasNaSituacao} ctx={ctxDosAtalhos} busca={busca} setBusca={setBusca} atalhos={atalhos} setAtalhos={setAtalhos} regras={regras} setRegras={setRegras} colunas={colunas} setColunas={setColunas}
              outrosAtivos={!!campanha || !!conjunto} aoLimpar={() => { setCampanha(''); setConjunto('') }}
              seletores={<>
                <select className={campanha ? 'on' : ''} value={campanha} onChange={(e) => { setCampanha(e.target.value); setConjunto('') }} aria-label="Campanha">
                  <option value="">Todas as campanhas</option>
                  {painel.campanhas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </select>
                <select className={conjunto ? 'on' : ''} value={conjunto} onChange={(e) => setConjunto(e.target.value)} aria-label="Conjunto de anúncios">
                  <option value="">Todos os conjuntos</option>
                  {painel.conjuntos.filter((c) => !campanha || c.campanhaId === campanha).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </select>
              </>} />
            {!filtradas.length ? <p className="aa-vazio">{!linhas.length ? 'Nenhum anúncio com entrega neste período.' : !linhasNaSituacao.length ? `Nenhum anúncio ${situacao === 'ativos' ? 'no ar' : regraDaSituacao.nome.toLowerCase()} neste período.` : 'Nenhum anúncio passa por esses filtros.'}</p> : (
              <div className="aa-tabela aa-cel-cartoes">
                <table>
                  <thead><tr><th><span className="aa-th-liga" title="Liga e desliga o anúncio na Meta, como o Off/On do Gerenciador">Off/On</span>Anúncio</th><th className="num" title="O orçamento por dia do conjunto do anúncio, como no Gerenciador. O lápis muda na Meta.">Orçamento/dia</th>{colunas.map(cabecalho)}<th>Qualidade</th></tr></thead>
                  <tbody>
                    {filtradas.map((l) => (
                      <LinhaDoAnuncio key={l.a.id} l={l} termo={termo} colunas={colunas} ordemCol={ordem.col} conjunto={conjuntoPorId.get(l.a.conjuntoId) ?? null} campanha={campanhaPorId.get(l.a.campanhaId) ?? null}
                        anuncios={qtdPorConjunto.get(l.a.conjuntoId) ?? 1} valorNovo={orcNovo[l.a.conjuntoId]} moeda={painel?.conta.moeda ?? 'BRL'} abrir={abrirAnuncio} salvar={salvarOrcamento}
                        ligado={liga.ligadoDe(l.a.id, estaLigado(l.a.ligado, l.a.status))} mudando={liga.indo[l.a.id]} alternar={alternarItem} />
                    ))}
                  </tbody>
                  {somaFiltrada && (
                    <tfoot><tr><td>{totalDaMeta ? (conjunto ? 'Total do conjunto (Meta)' : campanha ? 'Total da campanha (Meta)' : 'Total (Meta)') : `Total dos ${int(filtradas.length)} filtrados`}</td><td className="num" data-rotulo="Orçamento/dia" title={orcamentoDosFiltrados.doTotal ? `Soma dos conjuntos ligados destes anúncios (cada conjunto conta uma vez): ${naMoedaDaConta(orcamentoDosFiltrados.diario, painel?.conta.moeda ?? 'BRL')} de orçamento diário e, em média, ${naMoedaDaConta(orcamentoDosFiltrados.doTotal, painel?.conta.moeda ?? 'BRL')} por dia dos conjuntos com orçamento total` : 'Soma dos conjuntos ligados destes anúncios (cada conjunto conta uma vez)'}>
                      {orcamentoDosFiltrados.doTotal ? '≈ ' : ''}{naMoedaDaConta(orcamentoDosFiltrados.soma, painel?.conta.moeda ?? 'BRL')}<small className="aa-orc-dia">/dia</small>
                      {orcamentoDosFiltrados.doTotal > 0 && <small className="aa-orc-conta">{naMoedaDaConta(orcamentoDosFiltrados.diario, painel?.conta.moeda ?? 'BRL')} diário + ≈ {naMoedaDaConta(orcamentoDosFiltrados.doTotal, painel?.conta.moeda ?? 'BRL')} dos totais</small>}
                    </td>{colunas.map((id) => {
                      const m = METRICA.get(id)!
                      const daMeta = totalDaMeta ? { ...somaFiltrada, a: { ...somaFiltrada.a, m: totalDaMeta } } : null
                      return <td key={id} data-rotulo={m.curto} className="num">{m.formato === 'data' ? '—' : daMeta ? formatar(m.formato, m.valor(daMeta)) : id === 'frequencia' || id === 'alcance' ? '—' : formatar(m.formato, m.valor(somaFiltrada))}</td>
                    })}<td className="aa-cel-vazia" /></tr></tfoot>
                  )}
                </table>
              </div>
            )}
          </section>

          <section className="aa-cartao">
            <header><div><span className="rot">Estrutura</span><h3>Campanhas e conjuntos</h3></div></header>
            {!painel.campanhas.length ? <p className="aa-vazio">Nenhuma campanha neste período.</p> : (
              <div className="aa-tabela">
                <table>
                  <thead><tr><th>Campanha / conjunto</th><th>Orçamento</th><th>Otimiza para</th><th className="num">Valor gasto</th><th className="num">Impressões</th><th className="num">CTR</th><th className="num">Resultados</th><th className="num">Custo por resultado</th></tr></thead>
                  <tbody>
                    {painel.campanhas.map((c) => (
                      <FragmentoCampanha key={c.id} c={c} conjuntos={painel.conjuntos.filter((s) => s.campanhaId === c.id)} termo={termo} ligadoDe={liga.ligadoDe} indo={liga.indo} alternar={alternarItem} />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ))}

      {aba === 'financeiro' && (!painel ? <p className="aa-vazio">{semChave ? 'O financeiro aparece quando a conta for conectada.' : 'Carregando…'}</p> : (
        <Financeiro cobranca={cobranca} statusDoPainel={painel.conta.status} nomeParceiro={nomeParceiro} contaNome={painel.conta.nome || contaAtual?.contaNome || ''}
          gastoDoPeriodo={total?.gasto ?? null} periodo={de === ate ? dataBr(de) : `${ddmm(de)} a ${ddmm(ate)}`} />
      ))}

      {aba === 'publico' && (!painel ? <p className="aa-vazio">{semChave ? 'O público aparece quando a conta for conectada.' : 'Carregando…'}</p> : (
        <>
        <PublicoDosConjuntos termo={termo} conjuntos={painel.conjuntos} campanhas={painel.campanhas} quebras={painel.quebras.porConjunto ?? []} contaId={painel.conta.id}
          brl={(v) => brl(v)} int={int} nomeDaPosicao={(pl, po) => `${PLATAFORMA[pl] ?? pl} · ${POSICAO[po] ?? po.replace(/_/g, ' ')}`}
          orcamento={(c) => <OrcamentoDoConjunto conjunto={c} campanha={campanhaPorId.get(c.campanhaId) ?? null} anuncios={qtdPorConjunto.get(c.id) ?? 1} valorNovo={orcNovo[c.id]} moeda={painel.conta.moeda} salvar={(v) => salvarOrcamento(c.id, v)} />}
          ligadoDe={liga.ligadoDe} indo={liga.indo} alternar={alternarItem} />
        <section className="aa-cartao">
          <header><div><span className="rot">Todos os conjuntos juntos</span><h3>A conta inteira</h3></div></header>
          <div className="aa-quebras">
            <Barras termo={termo} titulo="Idade e gênero" linhas={painel.quebras.idadeGenero} nome={(q) => `${q.age} · ${q.gender === 'male' ? 'Homens' : q.gender === 'female' ? 'Mulheres' : 'Outros'}`} />
            <Barras termo={termo} titulo="Onde apareceu" linhas={painel.quebras.posicionamento} nome={(q) => `${PLATAFORMA[String(q.publisher_platform)] ?? q.publisher_platform} · ${POSICAO[String(q.platform_position)] ?? String(q.platform_position).replace(/_/g, ' ')}`} />
            <Barras termo={termo} titulo="Aparelho" linhas={painel.quebras.aparelho} nome={(q) => APARELHO[String(q.device_platform)] ?? String(q.device_platform)} />
            <Barras termo={termo} titulo="Estados" linhas={painel.quebras.regiao} nome={(q) => String(q.region)} />
          </div>
        </section>
        </>
      ))}

      {aba === 'rastreio' && (
        <div className="aa-dupla">
          <section className="aa-cartao">
            <header><div><span className="rot">Pixel {painel?.pixel.id ?? ''}</span><h3>Eventos que a Meta recebeu</h3></div></header>
            {!painel ? <p className="aa-vazio">{semChave ? 'Aparece quando a conta for conectada.' : 'Carregando…'}</p>
              : 'erro' in painel.pixel ? <p className="aa-erro">Não consegui ler o pixel com esta chave: {painel.pixel.erro}</p> : (
                <ul className="aa-eventos">
                  {painel.pixel.eventos.map((e) => {
                    const max = Math.max(1, ...('eventos' in painel.pixel ? painel.pixel.eventos.map((x) => x.total) : [1]))
                    return (
                      <li key={e.nome} className={EVENTOS[e.nome] ? '' : 'fora'}>
                        <div><b>{EVENTOS[e.nome] ?? e.nome}</b><small>{EVENTOS[e.nome] ? e.nome : 'de outro site do pixel'}</small></div>
                        <strong>{int(e.total)}</strong>
                        <i style={{ width: `${(e.total / max) * 100}%` }} />
                      </li>
                    )
                  })}
                  {!painel.pixel.eventos.length && <li className="aa-vazio">Nenhum evento no período.</li>}
                </ul>
              )}
            <p className="aa-nota">Contagem da própria Meta, de todas as páginas que usam este pixel (o quiz da Universidade Trading também). Os eventos da plataforma aparecem em destaque.</p>
          </section>
          <section className="aa-cartao">
            <header><div><span className="rot">Rastreio</span><h3>Pelo servidor e de onde vieram</h3></div></header>
            <dl className="aa-servidor">
              <div><dt>Conversões enviadas pelo servidor</dt><dd>{int(funil?.servidor.enviados ?? 0)}</dd></div>
              <div><dt>Esperando a chave</dt><dd>{int(funil?.servidor.semChave ?? 0)}</dd></div>
              <div><dt>Recusadas pela Meta</dt><dd className={funil?.servidor.erros ? 'ruim' : ''}>{int(funil?.servidor.erros ?? 0)}</dd></div>
            </dl>
            <h4 className="aa-sub">Cadastros por origem</h4>
            <ul className="aa-origens">
              {(funil?.porOrigem ?? []).map((o) => <li key={o.origem}><span>{o.origem === 'sem origem' ? 'Sem marcação (link direto, orgânico)' : o.origem}</span><b>{int(o.cadastros)}</b></li>)}
              {funil && !funil.porOrigem.length && <li className="aa-vazio">Nenhum cadastro no período.</li>}
            </ul>
          </section>
        </div>
      )}

      {painel?.avisos.length ? <p className="aa-nota">Algumas partes não vieram da Meta agora: {painel.avisos.join(' · ')}</p> : null}
      {painel && <p className="aa-nota">Números da Meta de {hora(painel.em)}{painel.doCache ? ' (guardados há menos de 5 minutos)' : ''}. A Meta pode levar até algumas horas para fechar os números do dia.</p>}

      <AvisoDoInterruptor aviso={liga.aviso} fechar={liga.fecharAviso} />
      {relatorio && <Relatorio fechar={() => setRelatorio(false)} periodo={nomeDoPeriodo} total={total} banco={etapasDoBanco} linhas={filtradas} colunas={colunas} lista={listaDeAlertas} comecou={comecou} origem={origem} />}
      {aberto && painel && <AnuncioAberto a={aberto} fechar={() => setAberto(null)} sessao={sessao} api={api} parceiro={parceiro} de={de} ate={ate} nosso={nossoPorAnuncio.get(aberto.id)} campanha={campanhaDe(aberto.campanhaId)} conjunto={painel.conjuntos.find((s) => s.id === aberto.conjuntoId)?.nome ?? ''} />}
    </div>
  )
}

/** As duas células do resultado: o número com o nome dele (depósitos na campanha de Compra) e o custo de cada um. */
function Resultado({ x, termo }: { x: PainelDaMeta['campanhas'][number] | PainelDaMeta['conjuntos'][number]; termo: TermoDoResultado }) {
  const n = resultadoDe(x)
  return <><td className="num">{n == null ? '—' : int(n)}<small className="aa-unidade">{unidadeDe(x, termo)}</small></td><td className="num">{n == null ? '—' : custo(x.m.gasto, n)}</td></>
}

function FragmentoCampanha({ c, conjuntos, termo, ligadoDe, indo, alternar }: { c: PainelDaMeta['campanhas'][number]; conjuntos: PainelDaMeta['conjuntos']; termo: TermoDoResultado
  ligadoDe: (id: string, daMeta: boolean) => boolean; indo: Record<string, boolean>; alternar: (tipo: TipoDoItem, id: string, nome: string, ligar: boolean) => void }) {
  const orc = (d: number, t: number) => (d ? `${brl(d, 0)}/dia` : t ? `${brl(t, 0)} no total` : 'No conjunto')
  return (
    <>
      <tr className="aa-camp">
        <td><div className="aa-com-liga"><Interruptor ligado={ligadoDe(c.id, estaLigado(c.ligado, c.status))} indo={indo[c.id]} tipo="campanha" nome={c.nome} aoMudar={(v) => alternar('campanha', c.id, c.nome, v)} />
          <div><b>{c.nome}</b><small>{OBJETIVO[c.objetivo] ?? c.objetivo}</small><Status s={c.status} /></div></div></td>
        <td>{orc(c.orcDia, c.orcTotal)}</td><td>—</td>
        <td className="num"><b>{brl(c.m.gasto)}</b></td><td className="num">{int(c.m.impressoes)}</td><td className="num">{pc(c.m.ctrLink)}</td>
        <Resultado x={c} termo={termo} />
      </tr>
      {conjuntos.map((s) => (
        <tr key={s.id} className="aa-conj">
          <td><div className="aa-com-liga"><Interruptor ligado={ligadoDe(s.id, estaLigado(s.ligado, s.status))} indo={indo[s.id]} tipo="conjunto" nome={s.nome} aoMudar={(v) => alternar('conjunto', s.id, s.nome, v)} />
            <div><span>{s.nome}</span>{s.publico && <small>{s.publico}</small>}<Status s={s.status} /></div></div></td>
          <td>{s.orcDia || s.orcTotal ? orc(s.orcDia, s.orcTotal) : '—'}</td><td>{OTIMIZA[s.otimizacao] ?? s.otimizacao}</td>
          <td className="num">{brl(s.m.gasto)}</td><td className="num">{int(s.m.impressoes)}</td><td className="num">{pc(s.m.ctrLink)}</td>
          <Resultado x={s} termo={termo} />
        </tr>
      ))}
    </>
  )
}

/*
  O criativo como a pessoa vê (08/11/2026). A Meta monta a prévia de cada posicionamento num iframe assinado
  (o vídeo toca dentro dele); a tela põe a moldura do celular em volta.
  Tiago, no mesmo dia: "experiência ruim, lento". Agora o celular aparece na hora com a capa do anúncio, o
  Stories do Instagram é pedido primeiro e os outros formatos vêm por trás, um de cada vez. O que já veio fica
  guardado neste aparelho (45 min) e no servidor (50 min), então trocar de aba e reabrir o anúncio é imediato.
*/
// 08/11/2026 (Tiago: "quero o logotipo das redes aqui, insta e face"): os logos nas cores de cada rede
function LogoInstagram() {
  return (
    <svg className="aa-logo-rede" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <defs><radialGradient id="aa-ig-cor" cx="30%" cy="107%" r="150%"><stop offset="0" stopColor="#fdf497" /><stop offset=".05" stopColor="#fdf497" /><stop offset=".45" stopColor="#fd5949" /><stop offset=".6" stopColor="#d6249f" /><stop offset=".9" stopColor="#285AEB" /></radialGradient></defs>
      <rect x="1" y="1" width="22" height="22" rx="6.5" fill="url(#aa-ig-cor)" />
      <rect x="5.5" y="5.5" width="13" height="13" rx="4" fill="none" stroke="#fff" strokeWidth="1.9" />
      <circle cx="12" cy="12" r="3.2" fill="none" stroke="#fff" strokeWidth="1.9" />
      <circle cx="16.4" cy="7.6" r="1.05" fill="#fff" />
    </svg>
  )
}
function LogoFacebook() {
  return (
    <svg className="aa-logo-rede" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill="#1877F2" />
      <path d="M13.4 19.5v-6h2l.3-2.4h-2.3V9.6c0-.7.2-1.2 1.2-1.2h1.2V6.3a16 16 0 0 0-1.8-.1c-1.8 0-3 1.1-3 3.1v1.8H9v2.4h2v6z" fill="#fff" />
    </svg>
  )
}
type Plataforma = 'ig' | 'fb'
type Posicao = 'stories' | 'reels' | 'feed'
const FORMATO_DE: Record<Plataforma, Record<Posicao, string>> = {
  ig: { stories: 'INSTAGRAM_STORY', reels: 'INSTAGRAM_REELS', feed: 'INSTAGRAM_STANDARD' },
  fb: { stories: 'FACEBOOK_STORY_MOBILE', reels: 'FACEBOOK_REELS_MOBILE', feed: 'MOBILE_FEED_STANDARD' },
}
const ORDEM_DE_CARGA = ['INSTAGRAM_STORY', 'INSTAGRAM_REELS', 'INSTAGRAM_STANDARD', 'MOBILE_FEED_STANDARD', 'FACEBOOK_STORY_MOBILE', 'FACEBOOK_REELS_MOBILE']
// o tamanho de cada formato antes de a Meta responder (para o celular não pular de tamanho)
const TAMANHO: Record<string, [number, number]> = {
  INSTAGRAM_STORY: [320, 567], INSTAGRAM_REELS: [320, 567], INSTAGRAM_STANDARD: [320, 540],
  MOBILE_FEED_STANDARD: [335, 540], FACEBOOK_STORY_MOBILE: [320, 567], FACEBOOK_REELS_MOBILE: [320, 567],
}
const PREVIA_SEGURA = /^(https:\/\/(business|www)\.facebook\.com\/ads\/api\/preview_iframe\.php\?|data:text\/html)/
const ALTURA_MAXIMA = 470
type EstadoDaPrevia = PreviaDoFormato | null | 'carregando' | 'erro'
const GUARDADAS = new Map<string, { em: number; valor: PreviaDoFormato | VideoDoAnuncio | null }>()
const guardada = (chave: string) => { const g = GUARDADAS.get(chave); return g && Date.now() - g.em < 45 * 60e3 ? g : null }

export function VitrineDoCriativo({ a, api, sessao, parceiro }: { a: Anuncio; api: ApiAnuncios; sessao: SessaoTeeds; parceiro: string }) {
  const [plataforma, setPlataforma] = useState<Plataforma>('ig')
  const [posicao, setPosicao] = useState<Posicao>('stories')
  const [verVideo, setVerVideo] = useState(false)
  const [previas, setPrevias] = useState<Record<string, EstadoDaPrevia>>({})
  const [video, setVideo] = useState<VideoDoAnuncio | null | undefined>(undefined)
  const [aviso, setAviso] = useState<string | null>(null)
  const [abriu, setAbriu] = useState<string | null>(null)
  const [largura, setLargura] = useState(300)
  const caixa = useRef<HTMLDivElement | null>(null)
  const pedidos = useRef(new Map<string, Promise<void>>())
  const vivo = useRef(true)

  const pedir = useCallback((formato: string): Promise<void> => {
    const chave = `${parceiro}:${a.id}:${formato}`
    const g = guardada(chave)
    if (g) {
      if (formato === 'video') setVideo(g.valor as VideoDoAnuncio | null)
      else setPrevias((p) => ({ ...p, [formato]: g.valor as PreviaDoFormato | null }))
      return Promise.resolve()
    }
    const ja = pedidos.current.get(chave)
    if (ja) return ja
    if (formato !== 'video') setPrevias((p) => ({ ...p, [formato]: p[formato] ?? 'carregando' }))
    const p = api.previa(sessao, parceiro, a.id, formato).then((r) => {
      if (!vivo.current) return
      if ('semChave' in r) { setAviso('A prévia aparece quando a conta de anúncios estiver ligada pela chave.'); return }
      if ('chaveInvalida' in r) { setAviso(r.erro); return }
      if ('video' in r) { GUARDADAS.set(chave, { em: Date.now(), valor: r.video }); setVideo(r.video); return }
      const v = r.previa && PREVIA_SEGURA.test(r.previa.src) ? r.previa : null
      GUARDADAS.set(chave, { em: Date.now(), valor: v })
      setPrevias((x) => ({ ...x, [formato]: v }))
    }).catch(() => { if (vivo.current && formato !== 'video') setPrevias((x) => ({ ...x, [formato]: 'erro' })) })
      .finally(() => { pedidos.current.delete(chave) })
    pedidos.current.set(chave, p)
    return p
  }, [api, sessao, parceiro, a.id])

  // o Stories do Instagram primeiro; depois os outros e o vídeo, um de cada vez, sem pesar
  useEffect(() => {
    vivo.current = true
    setPrevias({}); setVideo(undefined); setAviso(null); setAbriu(null); setVerVideo(false); setPlataforma('ig'); setPosicao('stories')
    void (async () => {
      await pedir('INSTAGRAM_STORY')
      for (const f of [...ORDEM_DE_CARGA.slice(1), 'video']) { if (!vivo.current) return; await pedir(f) }
    })()
    return () => { vivo.current = false }
  }, [a.id]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = caixa.current
    if (!el) return
    const medir = () => setLargura(el.clientWidth)
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const formato = FORMATO_DE[plataforma][posicao]
  const estado = previas[formato]
  // a aba que ainda não chegou passa na frente da fila
  useEffect(() => { if (!verVideo && estado === undefined) void pedir(formato) }, [formato, verVideo, estado, pedir])

  const atual = estado && typeof estado === 'object' ? estado : null
  const [w, h] = atual ? [atual.largura, atual.altura] : TAMANHO[formato]
  const BORDA = 8
  const escala = Math.min(1, (largura - BORDA * 2) / w, ALTURA_MAXIMA / h)
  const capa = a.criativo.imagem || a.criativo.miniatura
  const semPrevia = (f: string) => previas[f] === null || previas[f] === 'erro'
  const carregado = atual && abriu === atual.src

  return (
    <div className="aa-vitrine" ref={caixa}>
      <div className="aa-vitrine-controles">
        <div className="aa-vitrine-troca" role="group" aria-label="Rede">
          {([['ig', 'Instagram'], ['fb', 'Facebook']] as const).map(([id, nome]) => (
            <button key={id} type="button" className={!verVideo && plataforma === id ? 'on' : ''} onClick={() => { setVerVideo(false); setPlataforma(id) }}>{id === 'ig' ? <LogoInstagram /> : <LogoFacebook />}{nome}</button>
          ))}
          {video && <button type="button" className={verVideo ? 'on' : ''} onClick={() => setVerVideo(true)}>Vídeo</button>}
        </div>
        {!verVideo && (
          <div className="aa-vitrine-troca menor" role="group" aria-label="Posicionamento">
            {([['stories', 'Stories'], ['reels', 'Reels'], ['feed', 'Feed']] as const).map(([id, nome]) => (
              <button key={id} type="button" className={posicao === id ? 'on' : ''} disabled={semPrevia(FORMATO_DE[plataforma][id])}
                title={semPrevia(FORMATO_DE[plataforma][id]) ? 'A Meta não tem prévia deste posicionamento para este anúncio' : undefined} onClick={() => setPosicao(id)}>{nome}</button>
            ))}
          </div>
        )}
      </div>

      {verVideo && video ? (
        <div className="aa-celular video" style={{ width: Math.min(largura, Math.round(ALTURA_MAXIMA * 9 / 16) + BORDA * 2) }}>
          <video src={video.url} poster={video.capa ?? capa ?? undefined} controls playsInline preload="metadata" autoPlay />
        </div>
      ) : (
        <div className="aa-celular" style={{ width: w * escala + BORDA * 2 }}>
          <div className="aa-celular-tela" style={{ width: w * escala, height: h * escala }}>
            {/* a capa do anúncio enquanto a Meta monta a prévia: o celular nunca fica vazio */}
            {!carregado && (
              <div className="aa-celular-espera" style={capa ? { backgroundImage: `url("${capa}")` } : undefined}>
                <span>{estado === null || estado === 'erro' ? 'A Meta não tem prévia deste posicionamento.' : aviso ?? 'Abrindo a prévia da Meta…'}</span>
              </div>
            )}
            {atual && (
              <iframe key={atual.src} src={atual.src} title={`Prévia: ${atual.nome}`} width={atual.largura} height={atual.altura}
                allow="autoplay; encrypted-media; fullscreen" sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
                onLoad={() => setAbriu(atual.src)} style={{ transform: `scale(${escala})`, opacity: carregado ? 1 : 0 }} />
            )}
          </div>
        </div>
      )}
      <small className="aa-mudo">{verVideo ? 'O arquivo do vídeo, como foi subido.' : 'Prévia da própria Meta, como aparece no celular.'}</small>
    </div>
  )
}

/*
  O texto do anúncio ao lado do celular (08/11/2026, Tiago: "melhorar esse layout aqui do preview"). Antes era texto
  corrido sem hierarquia; agora é um cartão com rótulos curtos (Título, Texto principal, Botão, Marcações no link),
  o texto em tamanho de leitura com as quebras de linha de quem escreveu e um Copiar em cada parte.
*/
function Copiar({ texto }: { texto: string }) {
  const [ok, setOk] = useState(false)
  return (
    <button type="button" className="aa-copiar" onClick={() => { void navigator.clipboard?.writeText(texto).then(() => { setOk(true); setTimeout(() => setOk(false), 1600) }) }}>
      {ok ? 'Copiado' : 'Copiar'}
    </button>
  )
}
function TextoDoAnuncio({ a, marcado }: { a: Anuncio; marcado: boolean }) {
  const c = a.criativo
  const botao = c.cta ? BOTAO[c.cta] ?? c.cta.replace(/_/g, ' ').toLowerCase() : ''
  return (
    <div className="aa-texto-anuncio">
      <div className="aa-ta-tipo"><span>{c.tipo === 'video' ? 'Vídeo' : c.tipo === 'carrossel' ? 'Carrossel' : 'Imagem'}</span></div>
      {c.titulo && (
        <section>
          <header><small>Título</small><Copiar texto={c.titulo} /></header>
          <h4>{c.titulo}</h4>
        </section>
      )}
      {c.texto && (
        <section>
          <header><small>Texto principal</small><Copiar texto={c.texto} /></header>
          <p>{c.texto}</p>
        </section>
      )}
      {botao && (
        <section className="aa-ta-linha">
          <small>Botão</small><span className="aa-ta-botao">{botao}</span>
        </section>
      )}
      {c.marcacoes != null && (
        <section>
          <header><small>Marcações no link</small>{c.marcacoes ? <Copiar texto={c.marcacoes} /> : null}</header>
          {c.marcacoes ? <code>{c.marcacoes.split('&').map((par, i) => <span key={i}>{i ? '&' : ''}{par}</span>)}</code> : <em className="aa-mudo">Sem marcação no link</em>}
        </section>
      )}
      {!marcado && <p className="aa-aviso">Este anúncio não tem a marcação utm_content={'{{ad.id}}'} no link: os resultados dele contam (são os da Meta), mas a plataforma não consegue seguir essas pessoas até o depósito.</p>}
    </div>
  )
}

function AnuncioAberto({ a, fechar, sessao, api, parceiro, de, ate, nosso, campanha, conjunto }: {
  a: Anuncio; fechar: () => void; sessao: SessaoTeeds; api: ApiAnuncios; parceiro: string; de: string; ate: string
  nosso?: FunilDoBanco['porAnuncio'][number]; campanha: string; conjunto: string
}) {
  const [det, setDet] = useState<DetalheDoAnuncio | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  useEffect(() => {
    let vivo = true
    api.anuncio(sessao, parceiro, a.id, de, ate).then((d) => vivo && setDet(d)).catch((e) => vivo && setErro((e as Error).message))
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') fechar() }
    window.addEventListener('keydown', esc)
    return () => { vivo = false; window.removeEventListener('keydown', esc) }
  }, [a.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const m = a.m
  const marcado = a.criativo.marcacoes == null || /utm_content=\{\{ad\.id\}\}/.test(a.criativo.marcacoes)
  const video = [['3 s', m.video3s], ['25%', m.p25], ['50%', m.p50], ['75%', m.p75], ['95%', m.p95], ['100%', m.p100]] as const
  const maxV = Math.max(1, m.video3s)
  // 22/12/2026: no anúncio de Compra, o resultado (e o gráfico, e as barras) é o depósito
  const compra = a.resultado === 'compra', termo = termoDe(a, termoDoResultado(parceiro)), res = resultadoDe(a) ?? 0
  const doTipo = (l: Quebra[]): Quebra[] => (compra ? l.map((q) => ({ ...q, cadastros: q.compras ?? 0 }) as Quebra) : l)
  const dias = (det?.porDia ?? []).map((d) => ({ dia: d.dia, gasto: d.gasto, meta: compra ? d.compras ?? 0 : d.cadastros, nosso: 0 }))
  return (
    <div className="aa-gaveta-fundo" onMouseDown={fechar}>
      <aside className="aa-gaveta" role="dialog" aria-modal="true" aria-labelledby="aa-gaveta-titulo" onMouseDown={(e) => e.stopPropagation()}>
        <header>
          <div><span className="rot">{campanha}{conjunto ? ` › ${conjunto}` : ''}</span><h3 id="aa-gaveta-titulo">{a.nome}</h3><Status s={a.status} /></div>
          <button type="button" onClick={fechar} aria-label="Fechar">×</button>
        </header>
        {/* 08/11/2026 (Tiago: "ver o criativo, assistir o vídeo, ver o mock-up de como aparece no celular, nos stories"):
            o celular com a prévia da própria Meta em cada posicionamento; o texto do anúncio ao lado */}
        <div className="aa-criativo com-previa">
          <VitrineDoCriativo a={a} api={api} sessao={sessao} parceiro={parceiro} />
          <TextoDoAnuncio a={a} marcado={marcado} />
        </div>
        <div className="aa-kpis mini">
          <div><small>Investido</small><b>{brl(m.gasto)}</b></div>
          <div><small>Impressões</small><b>{int(m.impressoes)}</b></div>
          <div><small>Alcance</small><b>{int(m.alcance)}</b></div>
          <div><small>Frequência</small><b>{dec(m.frequencia)}</b></div>
          <div><small>CPM</small><b>{m.cpm ? brl(m.cpm) : '—'}</b></div>
          <div><small>CTR no link</small><b>{pc(m.ctrLink)}</b></div>
          <div><small>Custo por clique</small><b>{m.cpcLink ? brl(m.cpcLink) : '—'}</b></div>
          <div><small>Chegaram na página</small><b>{int(m.lpv)}</b></div>
          {/* 05/11/2026, noite: Resultado e custo só os do Gerenciador */}
          <div className="destaque"><small>{termo.Varios}</small><b>{int(res)}</b></div>
          <div className="destaque"><small>Custo por {termo.um}</small><b>{custo(m.gasto, res)}</b></div>
          <div><small>Engajamento</small><b>{int(m.engajamento)}</b></div>
        </div>
        <section>
          <h4>O que esse anúncio trouxe para a plataforma</h4>
          <p className="aa-nota">O que as pessoas que chegaram pelo link deste anúncio fizeram depois do cadastro.</p>
          <ol className="aa-trilha">
            {([['Questionário', nosso?.questionario], ['Notificações', nosso?.notificacoes], ['Assistiram à live', nosso?.live], ['GF Member', nosso?.liberados]] as const).map(([nome, v]) => (
              <li key={nome}><b>{int(v ?? 0)}</b><span>{nome}</span></li>
            ))}
          </ol>
        </section>
        {a.criativo.tipo === 'video' && (
          <section>
            <h4>Quanto do vídeo as pessoas assistiram</h4>
            <ul className="aa-video">
              {video.map(([nome, v]) => <li key={nome}><span>{nome}</span><i style={{ width: `${(v / maxV) * 100}%` }} /><b>{int(v)}</b></li>)}
            </ul>
            <p className="aa-nota">Gancho {pc(gancho(m), 1)} das impressões · retenção {pc(retencao(m), 1)} até o fim (ou 15 s).</p>
          </section>
        )}
        <section>
          <h4>Qualidade segundo a Meta</h4>
          <ul className="aa-ranks">
            {([['Qualidade', a.ranking.qualidade], ['Engajamento', a.ranking.engajamento], ['Conversão', a.ranking.conversao]] as const).map(([nome, r]) => (
              <li key={nome}><span>{nome}</span>{r ? <b className={`aa-rank ${RANK[r]?.[1]}`}>{RANK[r]?.[0]}</b> : <small className="aa-mudo">Precisa de 500 impressões</small>}</li>
            ))}
          </ul>
        </section>
        {erro && <p className="aa-erro">{erro}</p>}
        {!det && !erro && <p className="aa-vazio">Carregando o dia a dia…</p>}
        {det && (
          <>
            <section><h4>Dia a dia</h4><GraficoDoDia dias={dias} origem="anuncios" soMeta termo={termo} /></section>
            <div className="aa-quebras dupla">
              <Barras termo={termo} titulo="Idade e gênero" linhas={doTipo(det.idadeGenero)} nome={(q) => `${q.age} · ${q.gender === 'male' ? 'Homens' : q.gender === 'female' ? 'Mulheres' : 'Outros'}`} />
              <Barras termo={termo} titulo="Onde apareceu" linhas={doTipo(det.posicionamento)} nome={(q) => `${PLATAFORMA[String(q.publisher_platform)] ?? q.publisher_platform} · ${POSICAO[String(q.platform_position)] ?? String(q.platform_position).replace(/_/g, ' ')}`} />
            </div>
          </>
        )}
        <p className="aa-nota">Anúncio {a.id} · criado em {new Date(a.criadoEm).toLocaleDateString('pt-BR')}</p>
      </aside>
    </div>
  )
}
