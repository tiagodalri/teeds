/**
 * Administração › WhatsApp (05/11/2026). O WhatsApp oficial do Naor dentro do ADM.
 *
 * Tiago: "quero layout semelhante ao do whatsapp oficial mas claro que com as
 * funções extras que teremos nesse crm de atendimento". Então: a cara do WhatsApp
 * Web (lista, papel de parede, balões com ponta, tique azul, emojis, "+" de anexos,
 * microfone, busca na conversa, dados do contato com mídia) e, por cima, o que um
 * atendimento precisa: responsável, resolver, etiquetas, notas internas, respostas
 * prontas, modelos aprovados, a regra das 24 horas e a ficha do cliente na plataforma.
 *
 * Antes de conectar o número, a central abre com conversas de EXEMPLO (marcadas).
 */
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { SessaoTeeds } from '../../core/teeds/conta'
import {
  whatsappDoBanco, whatsappDeExemplo, janela, JANELA_LIVRE, textoDaJanela, telefoneBonito, nomeDoContato, conferirArquivo,
  LIMITE_LEGIVEL, QUALIDADE_LEGIVEL, POR_PAGINA,
  type WhatsAppApi, type EstadoWpp, type ContatoWpp, type MensagemWpp, type RespostaPronta, type ModeloWpp, type FichaWpp,
  type PessoaDaEquipe, type MidiaWpp, type ArquivosDoContato, type AchadoWpp,
} from '../../core/teeds/whatsapp'
import { EscolherModelo, GerirRespostas, Conexao, Janela } from './JanelasWpp'
import { JanelaContato, JanelaEditar, JanelaEncaminhar, JanelaLocalizacao, JanelaStatus } from './JanelasAssessor'
import { NovaConversaPainel, type EscolhaDeContato } from './NovaConversaPainel'
import { FichaDoCliente } from '../assessor/FichaDoCliente'
import { GaleriaDoContato, Visualizador, FaixaDeMidias, NotasDoContato } from './MidiasDoContato'
import { formatar, soEmoji, rotuloDoTipo, horaCurta, dataCurta, dataEHora, tamanho, duracao, horaOuDia, diaDaMensagem, haQuanto, corDaEtiqueta, EMOJIS, REACOES } from './textoWpp'
import { PRIORIDADES, STATUS, type Prioridade } from '../../core/teeds/suporte'
import { PERGUNTAS } from '../../core/teeds/faq'
import './central-whatsapp.css'

const PESO_PRIORIDADE: Record<Prioridade, number> = { urgente: 4, alta: 3, normal: 2, baixa: 1 }
/** As respostas prontas do suporte trazem {nome}: vira o primeiro nome do cliente (sem nome, some o vocativo). */
function comNome(texto: string, nome: string | null): string {
  const primeiro = (nome ?? '').trim().split(/\s+/)[0]
  if (!texto.includes('{nome}')) return texto
  if (primeiro && !primeiro.includes('@')) return texto.replace(/\{nome\}/g, primeiro)
  return texto.replace(/,\s*\{nome\}/g, '').replace(/\{nome\},\s*/g, '').replace(/\{nome\}/g, '').replace(/^\s*\S/, (l) => l.trim().toUpperCase())
}

type Filtro = 'todas' | 'esperando' | 'nao-lidas' | 'minhas' | 'sem-dono' | 'equipe' | 'resolvidas' | 'arquivadas'

/** Há quanto tempo o cliente espera resposta (a última mensagem é dele). Verde até 5 min, amarelo até 30, vermelho depois. */
function espera(c: ContatoWpp): { min: number; tom: 'ok' | 'alerta' | 'perigo'; texto: string } | null {
  // suporte: conta desde a 1ª mensagem do cliente ainda sem resposta (o mesmo prazo de 30 min da tela antiga)
  const desde = c.suporte ? (c.suporte.status === 'aberta' && !c.suporte.arquivada ? c.suporte.aguardandoDesde ?? c.ultimaEm : null)
    : c.situacao === 'aberta' && c.ultimaDirecao === 'entrada' ? c.ultimaEm : null
  if (!desde) return null
  const min = Math.max(0, Math.floor((Date.now() - new Date(desde).getTime()) / 60_000))
  const texto = min < 1 ? 'agora' : min < 60 ? `${min} min` : min < 1440 ? `${Math.floor(min / 60)} h` : `${Math.floor(min / 1440)} d`
  return { min, tom: min < 5 ? 'ok' : min < 30 ? 'alerta' : 'perigo', texto }
}

const CHAVE_AVISOS = 'wpp-avisos-no-computador'
const chaveRascunhos = (marca: string) => `wpp-rascunhos-${marca}`

/* ================================================================ casca */
export function CentralWhatsApp({ sessao, marca, apiDeTeste, onAbrirCliente, pedido, onConexao, extraFaixa }: {
  sessao: SessaoTeeds; marca: string; apiDeTeste?: WhatsAppApi
  /** só no Assessor: o que vai à esquerda da faixa (a chave Conversas | Conexão) */
  extraFaixa?: ReactNode
  /** só no Assessor: o botão "Conexão" da faixa leva à aba de conexão */
  onConexao?: () => void
  /** abre a ficha completa do cliente no painel */
  onAbrirCliente?: (userId: string) => void
  /** "Conversar no WhatsApp" vindo de fora (ficha do cliente): abre a conversa com este número */
  pedido?: { numero: string; nome: string; vez: number } | null
}) {
  const real = useMemo(() => apiDeTeste ?? whatsappDoBanco(sessao, marca), [apiDeTeste, sessao, marca])
  const [estado, setEstado] = useState<EstadoWpp | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [conectando, setConectando] = useState(false)
  // 25/11/2026: o chat em tela cheia (Esc volta)
  const [expandido, setExpandido] = useState(false)
  const [postandoStatus, setPostandoStatus] = useState(false)
  const [avisoStatus, setAvisoStatus] = useState(false)
  // suporte: os números do dia na faixa saem da mesma lista de conversas
  const [contatosDaFaixa, setContatosDaFaixa] = useState<ContatoWpp[] | null>(null)
  useEffect(() => {
    if (!expandido) return
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.wz-fundo, .wz-menu')) setExpandido(false) }
    window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f)
  }, [expandido])

  const carregar = useCallback(async () => {
    setErro(null)
    try { setEstado(await real.estado()) } catch (e) { setErro((e as Error).message) }
  }, [real])
  useEffect(() => { void carregar() }, [carregar])

  const api = useMemo(() => {
    if (!estado) return null
    if (real.perfil?.assessor || real.perfil?.suporte) return real
    if (estado.conectado && estado.podeVer && !real.exemplo) return real
    return whatsappDeExemplo(estado, sessao.usuario.id)
  }, [estado, real, sessao.usuario.id])

  if (erro) return <section className="wz-aviso-cartao"><h3>Não consegui abrir o WhatsApp</h3><p>{erro}</p><button className="wz-btn" onClick={() => void carregar()}>Tentar de novo</button></section>
  if (!estado || !api) return <div className="wz-carregando"><i />Abrindo o WhatsApp…</div>
  if (!estado.podeVer && !estado.podeConectar) {
    return <section className="wz-aviso-cartao"><span className="wz-rot">WhatsApp oficial</span><h3>Este número é de outro parceiro</h3>
      <p>O WhatsApp conectado nesta plataforma é {estado.dono ? <>do parceiro <b>/{estado.dono}</b></> : 'da equipe geral'}. As conversas ficam só com o dono do número e com o administrador geral.</p></section>
  }

  return <div className={`wz ${api.perfil?.assessor || api.perfil?.suporte ? 'wz-assessor' : ''} ${api.perfil?.suporte ? 'wz-suporte' : ''} ${expandido ? 'wz-expandido' : ''}`}>
    {api.perfil?.suporte ? <FaixaDoSuporte contatos={contatosDaFaixa} titulo={api.perfil.titulo ?? 'Suporte'} expandido={expandido} onExpandir={() => setExpandido((v) => !v)} />
      : api.perfil?.assessor ? <FaixaDoAssessor estado={estado} extra={extraFaixa} expandido={expandido} onExpandir={() => setExpandido((v) => !v)} onStatus={api.postarStatus ? () => setPostandoStatus(true) : undefined} statusPublicado={avisoStatus} onConexao={onConexao} onGeral={api.pausarGeral ? async (sim) => { await api.pausarGeral!(sim); await carregar() } : undefined} /> : <FaixaDaConexao estado={estado} onAbrir={() => setConectando(true)} />}
    <Mesa key={api.exemplo ? 'exemplo' : 'real'} api={api} estado={estado} marca={marca} onAbrirCliente={onAbrirCliente} pedido={pedido ?? null} onContatos={api.perfil?.suporte ? setContatosDaFaixa : undefined} />
    {conectando && <Conexao api={real} estado={estado} onFechar={() => setConectando(false)} onMudou={() => void carregar()} />}
    {postandoStatus && <JanelaStatus api={api} onFechar={() => setPostandoStatus(false)} onFeito={() => { setPostandoStatus(false); setAvisoStatus(true); setTimeout(() => setAvisoStatus(false), 5000) }} />}
  </div>
}

/** A faixa do topo no chat do Assessor (Z-API): número, ao vivo e o atalho para a conexão. */
function FaixaDoAssessor({ estado, onConexao, onGeral, extra, expandido, onExpandir, onStatus, statusPublicado }: { estado: EstadoWpp; onConexao?: () => void; onGeral?: (sim: boolean) => Promise<void>; extra?: ReactNode; expandido?: boolean; onExpandir?: () => void; onStatus?: () => void; statusPublicado?: boolean }) {
  const c = estado.conta
  const pausado = !!estado.assessorPausadoGeral
  const [indo, setIndo] = useState(false)
  const alternar = async () => {
    if (!onGeral) return
    if (!pausado && !window.confirm('Pausar o Assessor em TODAS as conversas? A I.A. para de responder todo mundo até você religar. As mensagens continuam chegando aqui.')) return
    setIndo(true); try { await onGeral(!pausado) } catch (e) { window.alert((e as Error).message) } finally { setIndo(false) }
  }
  return <div className={`wz-faixa wz-faixa-assessor ${!estado.conectado || pausado ? 'perigo' : 'ok'}`}>
    {extra}
    <span className="wz-faixa-icone"><I.whats /></span>
    <div><b>Assessor GF {c?.numero && <span className="wz-num">{telefoneBonito(c.numero)}</span>}{estado.conectado && <em className={`wz-ponto ${pausado ? 'perigo' : 'ok'}`}>{pausado ? 'Pausado para todos' : 'Respondendo'}</em>}</b>
      <small>{!estado.conectado ? (c?.erro || 'O WhatsApp do Assessor está desconectado: as mensagens novas não chegam até reconectar.')
        : pausado ? 'A I.A. não está respondendo ninguém: tudo o que chegar fica para a equipe responder por aqui.'
        : 'A I.A. responde sozinha. Toque em Assumir para responder você mesmo: o Assessor fica quieto naquela conversa até você devolver.'}</small></div>
    {onGeral && estado.conectado && <button className={`wz-btn ${pausado ? 'ouro' : ''}`} disabled={indo} onClick={() => void alternar()}>{indo ? '…' : pausado ? 'Religar o Assessor' : 'Pausar para todos'}</button>}
    {onStatus && estado.conectado && <button className={`wz-btn ${statusPublicado ? 'verde' : ''}`} onClick={onStatus} title="Publicar um status (story) no WhatsApp do Assessor">{statusPublicado ? '✓ Status publicado' : 'Postar status'}</button>}
    {onExpandir && <button className="wz-icone-btn" onClick={onExpandir} title={expandido ? 'Sair da tela cheia (Esc)' : 'Chat em tela cheia'} aria-label={expandido ? 'Sair da tela cheia' : 'Chat em tela cheia'}><I.ampliar /></button>}
  </div>
}

/**
 * A faixa do topo no suporte da plataforma (02/12/2026): os números da tela antiga numa linha só, para o chat
 * ficar grande. Prazo da 1ª resposta: 30 min.
 */
const PRAZO_SUPORTE_MIN = 30
function FaixaDoSuporte({ contatos, titulo, expandido, onExpandir }: { contatos: ContatoWpp[] | null; titulo: string; expandido?: boolean; onExpandir?: () => void }) {
  const [, setTique] = useState(0)
  useEffect(() => { const t = setInterval(() => setTique((n) => n + 1), 30_000); return () => clearInterval(t) }, [])
  const k = useMemo(() => {
    const l = (contatos ?? []).filter((c) => c.suporte)
    const agora = Date.now()
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0)
    const abertas = l.filter((c) => c.suporte!.status === 'aberta' && !c.suporte!.arquivada)
    const tempos = l.filter((c) => c.suporte!.primeiraRespostaEm && Date.parse(c.suporte!.criadaEm) > agora - 7 * 86_400_000)
      .map((c) => (Date.parse(c.suporte!.primeiraRespostaEm!) - Date.parse(c.suporte!.criadaEm)) / 60_000).sort((a, b) => a - b)
    const notas = l.map((c) => c.suporte!.avaliacao).filter((n): n is number => !!n)
    return {
      abertas: abertas.length,
      fora: abertas.filter((c) => c.suporte!.aguardandoDesde && agora - Date.parse(c.suporte!.aguardandoDesde) > PRAZO_SUPORTE_MIN * 60_000).length,
      cliente: l.filter((c) => c.suporte!.status === 'respondida' && !c.suporte!.arquivada).length,
      hoje: l.filter((c) => c.suporte!.resolvidaEm && Date.parse(c.suporte!.resolvidaEm) >= hoje.getTime()).length,
      mediana: tempos.length ? tempos[Math.floor(tempos.length / 2)] : null,
      media: notas.length ? notas.reduce((a, b) => a + b, 0) / notas.length : null, notas: notas.length,
    }
  }, [contatos])
  const tempo = (m: number | null) => (m === null ? '—' : m < 60 ? `${Math.max(1, Math.round(m))} min` : `${(m / 60).toFixed(1).replace('.', ',')} h`)
  return <div className={`wz-faixa wz-faixa-assessor wz-faixa-suporte ${k.fora ? 'perigo' : 'ok'}`}>
    <span className="wz-faixa-icone"><I.balao /></span>
    <div className="wz-faixa-suporte-quem"><b>{titulo} <em className="wz-ponto ok">Equipe online</em></b>
      <small>Chat da plataforma: o que você manda aparece na hora no chat do cliente.</small></div>
    <div className="wz-kpis" role="list" aria-label="Números do suporte">
      <span role="listitem" className={`wz-kpi ${k.abertas ? 'alerta' : ''}`} title="Conversas em que o cliente espera a equipe">Aguardando a equipe <b>{k.abertas}</b></span>
      <span role="listitem" className={`wz-kpi ${k.fora ? 'perigo' : 'ok'}`} title={`Esperando há mais de ${PRAZO_SUPORTE_MIN} min: responda essas primeiro`}>Fora do prazo ({PRAZO_SUPORTE_MIN} min) <b>{k.fora}</b></span>
      <span role="listitem" className="wz-kpi" title="A equipe respondeu e espera o cliente">Aguardando o cliente <b>{k.cliente}</b></span>
      <span role="listitem" className="wz-kpi ok">Resolvidas hoje <b>{k.hoje}</b></span>
      <span role="listitem" className="wz-kpi" title="Mediana do tempo até a 1ª resposta da equipe, nos últimos 7 dias">1ª resposta · 7 dias <b>{tempo(k.mediana)}</b></span>
      <span role="listitem" className="wz-kpi" title={`${k.notas} avaliaç${k.notas === 1 ? 'ão' : 'ões'} dos clientes`}>Satisfação <b>{k.media === null ? '—' : `${k.media.toFixed(1).replace('.', ',')} ★`}</b></span>
    </div>
    {onExpandir && <button className="wz-icone-btn" onClick={onExpandir} title={expandido ? 'Sair da tela cheia (Esc)' : 'Chat em tela cheia'} aria-label={expandido ? 'Sair da tela cheia' : 'Chat em tela cheia'}><I.ampliar /></button>}
  </div>
}

function FaixaDaConexao({ estado, onAbrir }: { estado: EstadoWpp; onAbrir: () => void }) {
  const c = estado.conta
  if (!estado.conectado) {
    return <div className={`wz-faixa ${c?.situacao === 'erro' ? 'perigo' : ''}`}>
      <span className="wz-faixa-icone"><I.whats /></span>
      <div><b>{c?.situacao === 'erro' ? 'O WhatsApp oficial desconectou' : 'Falta conectar o WhatsApp oficial'}</b>
        <small>{c?.situacao === 'erro' && c.erro ? c.erro : 'As conversas abaixo são de exemplo, para você ver como funciona. Nada é enviado.'}</small></div>
      {estado.podeConectar ? <button className="wz-btn ouro" onClick={onAbrir}>Conectar o WhatsApp</button> : <small className="wz-faixa-quem">Quem conecta é o administrador geral ou o dono do número.</small>}
    </div>
  }
  const q = c?.qualidade ? QUALIDADE_LEGIVEL[c.qualidade] : null
  return <div className="wz-faixa ok">
    <span className="wz-faixa-icone"><I.whats /></span>
    <div><b>{c?.nomeVerificado || 'WhatsApp oficial'} <span className="wz-num">{c?.numero}</span></b>
      <small>{q && <em className={`wz-ponto ${q.tom}`}>{q.rotulo}</em>}{c?.limite && <> · {LIMITE_LEGIVEL[c.limite] ?? c.limite}</>}{c?.ultimoAvisoEm ? <> · última mensagem da Meta {haQuanto(c.ultimoAvisoEm)}</> : <> · ainda sem aviso da Meta</>}</small></div>
    <button className="wz-btn" onClick={onAbrir}>Conexão</button>
  </div>
}

/* ================================================================ mesa */
function Mesa({ api, estado, marca, onAbrirCliente, pedido, onContatos }: { api: WhatsAppApi; estado: EstadoWpp; marca: string; onAbrirCliente?: (userId: string) => void; pedido: { numero: string; nome: string; vez: number } | null; onContatos?: (l: ContatoWpp[] | null) => void }) {
  const [contatos, setContatos] = useState<ContatoWpp[] | null>(null)
  useEffect(() => { onContatos?.(contatos) }, [contatos]) // eslint-disable-line react-hooks/exhaustive-deps
  const suporte = !!api.perfil?.suporte
  const [aberto, setAberto] = useState<string | null>(null)
  const [msgs, setMsgs] = useState<Record<string, MensagemWpp[]>>({})
  const [tudo, setTudo] = useState<Record<string, boolean>>({})
  const [filtro, setFiltro] = useState<Filtro>('todas')
  const [etiquetaFiltro, setEtiquetaFiltro] = useState<string | null>(null)
  const [busca, setBusca] = useState('')
  const [equipe, setEquipe] = useState<PessoaDaEquipe[]>([])
  const [respostas, setRespostas] = useState<RespostaPronta[]>([])
  const [modelos, setModelos] = useState<ModeloWpp[]>([])
  const [aoVivo, setAoVivo] = useState(false)
  const [presencas, setPresencas] = useState<Record<string, string>>({})
  const [dadosAbertos, setDadosAbertos] = useState(() => (typeof window !== 'undefined' ? window.innerWidth > 1320 : true))
  const [novaConversa, setNovaConversa] = useState(false)
  const [gerirRespostas, setGerirRespostas] = useState(false)
  const [rascunhos, setRascunhos] = useState<Record<string, string>>(() => { try { return JSON.parse(localStorage.getItem(chaveRascunhos(marca)) ?? '{}') } catch { return {} } })
  useEffect(() => { const t = setTimeout(() => { try { localStorage.setItem(chaveRascunhos(marca), JSON.stringify(Object.fromEntries(Object.entries(rascunhos).filter(([, v]) => v.trim())))) } catch { /* sem espaço */ } }, 400); return () => clearTimeout(t) }, [rascunhos, marca])
  const [avisos, setAvisos] = useState(() => { try { return localStorage.getItem(CHAVE_AVISOS) === '1' && typeof Notification !== 'undefined' && Notification.permission === 'granted' } catch { return false } })
  const avisosRef = useRef(avisos); avisosRef.current = avisos
  const [menuLista, setMenuLista] = useState(false)
  const [atalhos, setAtalhos] = useState(false)
  const [achados, setAchados] = useState<AchadoWpp[]>([])
  const [pedirModelo, setPedirModelo] = useState<string | null>(null)
  const campoBusca = useRef<HTMLInputElement>(null)
  const contatosRef = useRef<ContatoWpp[] | null>(null)
  const [naoLidasAoAbrir, setNaoLidasAoAbrir] = useState<Record<string, number>>({})
  const [visor, setVisor] = useState<{ itens: MensagemWpp[]; inicial: string } | null>(null)
  const [irPara, setIrPara] = useState<{ id: string; vez: number } | null>(null)
  const mostrarNaConversa = (m: MensagemWpp) => { setVisor(null); if (typeof window !== 'undefined' && window.innerWidth <= 1320) setDadosAbertos(false); setIrPara({ id: m.id, vez: Date.now() }) }
  const [, setRelogio] = useState(0)
  const semNovaRef = useRef(!!api.perfil?.semNovaConversa)
  const abertoRef = useRef<string | null>(null)
  abertoRef.current = aberto
  contatosRef.current = contatos

  useEffect(() => {
    let vivo = true
    void api.contatos().then((l) => vivo && setContatos(l)).catch(() => vivo && setContatos([]))
    void api.equipe().then((l) => vivo && setEquipe(l))
    void api.respostas().then((l) => vivo && setRespostas(l))
    void api.modelos().then((l) => vivo && setModelos(l))
    const parar = api.acompanhar((m) => {
      if (m.tipo === 'presenca') { setPresencas((a) => (JSON.stringify(a) === JSON.stringify(m.item) ? a : m.item)); return }
      if (m.tipo === 'contato') {
        const antes = contatosRef.current?.find((c) => c.id === m.item.id)
        const chegou = m.item.ultimaDirecao === 'entrada' && m.item.naoLidas > (antes?.naoLidas ?? 0)
        if (chegou && avisosRef.current && typeof Notification !== 'undefined' && Notification.permission === 'granted' && (document.hidden || abertoRef.current !== m.item.id)) {
          try {
            // sem som: a plataforma só toca som em 3 momentos (ver teeds-sons-tres-momentos)
            const n = new Notification(nomeDoContato(m.item), { body: m.item.ultimaTexto ?? 'Nova mensagem', tag: `wpp-${m.item.id}`, silent: true })
            n.onclick = () => { window.focus(); void abrirRef.current?.(m.item.id); n.close() }
          } catch { /* navegador sem aviso */ }
        }
        setContatos((l) => {
          const lista = l ?? []
          const i = lista.findIndex((c) => c.id === m.item.id)
          return i >= 0 ? lista.map((c) => (c.id === m.item.id ? m.item : c)) : [m.item, ...lista]
        })
        if (m.item.id === abertoRef.current && m.item.naoLidas > 0 && document.visibilityState === 'visible') void api.ler(m.item.id)
      } else {
        setMsgs((t) => {
          const l = t[m.item.contatoId]
          if (!l) return t
          const i = l.findIndex((x) => x.id === m.item.id)
          let nova = i >= 0 ? l.map((x) => (x.id === m.item.id ? m.item : x)) : [...l, m.item]
          if (i < 0 && m.item.direcao !== 'entrada') nova = nova.filter((x) => !(x.enviando && x.texto === m.item.texto && x.direcao === m.item.direcao))
          return { ...t, [m.item.contatoId]: nova }
        })
      }
    }, setAoVivo)
    const relogio = setInterval(() => setRelogio((n) => n + 1), 60_000)
    return () => { vivo = false; parar(); clearInterval(relogio) }
  }, [api])

  // a contagem na aba do navegador, como o WhatsApp Web faz
  const totalNaoLidas = (contatos ?? []).reduce((s, c) => s + (c.naoLidas > 0 ? 1 : 0), 0)
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\)\s*/, '')
    document.title = totalNaoLidas ? `(${totalNaoLidas}) ${base}` : base
    return () => { document.title = document.title.replace(/^\(\d+\)\s*/, '') }
  }, [totalNaoLidas])

  const abrirRef = useRef<((id: string) => Promise<void>) | null>(null)
  const abrir = useCallback(async (id: string) => {
    setAberto(id)
    const c = contatos?.find((x) => x.id === id)
    setNaoLidasAoAbrir((t) => ({ ...t, [id]: c?.naoLidas ?? 0 }))
    if (c?.naoLidas) void api.ler(id)
    if (!msgs[id]) {
      const l = await api.mensagens(id).catch(() => [])
      setMsgs((t) => ({ ...t, [id]: l }))
      setTudo((t) => ({ ...t, [id]: l.length < POR_PAGINA }))
    }
  }, [api, contatos, msgs])

  abrirRef.current = abrir

  /** Abre (ou cria) a conversa com um número. Sem janela aberta, já oferece o modelo. */
  const conversarCom = useCallback(async (e: EscolhaDeContato) => {
    setNovaConversa(false)
    let id = e.contatoId
    if (!id) {
      const existe = (contatos ?? []).find((c) => c.waId === e.numero)
      id = existe?.id ?? await api.novo(e.numero, e.nome).catch(() => null)
    }
    if (!id) return
    const l = await api.contatos().catch(() => null)
    if (l) setContatos(l)
    setFiltro('todas'); setBusca(''); setEtiquetaFiltro(null)
    await abrirRef.current?.(id)
    const c = (l ?? contatos ?? []).find((x) => x.id === id)
    if (!api.perfil?.semJanela && !janela(c ?? null).aberta) setPedirModelo(id)
  }, [api, contatos])
  // "Conversar no WhatsApp" pedido por fora (ficha do cliente no painel)
  useEffect(() => {
    if (!pedido || contatos === null) return
    const n = pedido.numero.replace(/\D/g, '')
    const numero = n.length === 10 || n.length === 11 ? '55' + n : n
    if (numero.length >= 12) void conversarCom({ numero, nome: pedido.nome, contatoId: null })
  }, [pedido?.vez, contatos === null]) // eslint-disable-line react-hooks/exhaustive-deps

  // busca nas mensagens de todas as conversas
  useEffect(() => {
    const t = busca.trim()
    if (t.length < 3) { setAchados([]); return }
    let vivo = true
    const h = setTimeout(() => { void api.buscarMensagens(t).then((l) => vivo && setAchados(l)) }, 300)
    return () => { vivo = false; clearTimeout(h) }
  }, [api, busca])

  // atalhos do teclado
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey
      const digitando = /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement)?.tagName ?? '')
      if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); campoBusca.current?.focus(); campoBusca.current?.select() }
      else if (e.altKey && e.key.toLowerCase() === 'n') { e.preventDefault(); if (!semNovaRef.current) setNovaConversa(true) }
      else if (e.altKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        e.preventDefault()
        const ids = listaRef.current.map((c) => c.id)
        if (!ids.length) return
        const i = abertoRef.current ? ids.indexOf(abertoRef.current) : -1
        const prox = e.key === 'ArrowDown' ? Math.min(ids.length - 1, i + 1) : Math.max(0, i - 1)
        void abrirRef.current?.(ids[prox])
      }
      else if (!digitando && e.key === '?' && e.shiftKey) setAtalhos(true)
    }
    window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f)
  }, [])

  async function ligarAvisos() {
    if (avisos) { setAvisos(false); try { localStorage.setItem(CHAVE_AVISOS, '0') } catch { /* */ } return }
    if (typeof Notification === 'undefined') return
    const p = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission()
    const ok = p === 'granted'
    setAvisos(ok); try { localStorage.setItem(CHAVE_AVISOS, ok ? '1' : '0') } catch { /* */ }
  }

  // 25/11/2026: uma carga por vez (o topo da rolagem pedia várias seguidas e trazia o histórico inteiro, às vezes em dobro)
  const carregandoAntigas = useRef<Set<string>>(new Set())
  const maisAntigas = useCallback(async (id: string) => {
    const l = msgs[id]
    if (!l?.length || tudo[id] || carregandoAntigas.current.has(id)) return
    carregandoAntigas.current.add(id)
    try {
      const antes = await api.mensagens(id, l[0].criadoEm).catch(() => [])
      setMsgs((t) => { const atuais = t[id] ?? []; const ja = new Set(atuais.map((x) => x.id)); return { ...t, [id]: [...antes.filter((x) => !ja.has(x.id)), ...atuais] } })
      setTudo((t) => ({ ...t, [id]: antes.length < POR_PAGINA }))
    } finally { carregandoAntigas.current.delete(id) }
  }, [api, msgs, tudo])

  const recarregar = useCallback(async (id: string) => {
    const l = await api.mensagens(id).catch(() => null)
    if (!l) return
    setMsgs((t) => {
      const antigas = (t[id] ?? []).filter((x) => !x.enviando && !l.some((y) => y.id === x.id) && x.criadoEm < (l[0]?.criadoEm ?? ''))
      const provisorias = (t[id] ?? []).filter((x) => x.enviando || x.falhouAqui)
      return { ...t, [id]: [...antigas, ...l, ...provisorias.filter((p) => !l.some((y) => y.direcao === p.direcao && y.texto === p.texto && Math.abs(new Date(y.criadoEm).getTime() - new Date(p.criadoEm).getTime()) < 120_000))] }
    })
  }, [api])

  const enviar = useCallback(async (id: string, provisoria: Partial<MensagemWpp>, fazer: () => Promise<unknown>) => {
    const tmp: MensagemWpp = { id: `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, contatoId: id, wamid: null, direcao: 'saida', tipo: 'texto', texto: null, midia: null, modelo: null, citando: null, reacao: null, reacaoEquipe: null, status: 'pendente', erro: null, autor: api.euId, criadoEm: new Date().toISOString(), enviando: true, ...provisoria }
    setMsgs((t) => ({ ...t, [id]: [...(t[id] ?? []), tmp] }))
    try {
      await fazer()
      setMsgs((t) => ({ ...t, [id]: (t[id] ?? []).filter((x) => x.id !== tmp.id) }))
      if (!api.exemplo) await recarregar(id)
    } catch (e) {
      setMsgs((t) => ({ ...t, [id]: (t[id] ?? []).map((x) => (x.id === tmp.id ? { ...x, enviando: false, falhouAqui: (e as Error).message, status: 'falhou' } : x)) }))
    }
  }, [api, recarregar])

  const todasEtiquetas = useMemo(() => [...new Set((contatos ?? []).flatMap((c) => c.etiquetas))].sort(), [contatos])
  const lista = useMemo(() => {
    const q = busca.trim().toLowerCase(), qd = q.replace(/\D/g, '')
    return (contatos ?? []).filter((c) => {
      if (q && !(nomeDoContato(c).toLowerCase().includes(q) || (qd.length >= 3 && c.waId.includes(qd)) || c.etiquetas.some((e) => e.toLowerCase().includes(q)) || (c.ultimaTexto ?? '').toLowerCase().includes(q) || (c.suporte?.email ?? '').toLowerCase().includes(q) || (c.suporte?.assunto ?? '').toLowerCase().includes(q))) return false
      if (etiquetaFiltro && !c.etiquetas.includes(etiquetaFiltro)) return false
      // suporte: arquivada sai da fila (volta sozinha se o cliente escrever de novo); "Arquivadas" mostra só elas
      if (c.suporte && (filtro === 'arquivadas') !== c.suporte.arquivada) return false
      if (filtro === 'arquivadas') return true
      if (filtro === 'todas') return c.situacao === 'aberta'
      if (filtro === 'esperando') return !!espera(c)
      if (filtro === 'nao-lidas') return c.naoLidas > 0
      if (filtro === 'minhas') return c.responsavel === api.euId && c.situacao === 'aberta'
      if (filtro === 'sem-dono') return !c.responsavel && c.situacao === 'aberta'
      if (filtro === 'equipe') return !!c.iaPausada && c.situacao === 'aberta'
      return c.situacao === 'resolvida'
    }).sort((a, b) => filtro === 'esperando'
      ? (a.suporte && b.suporte ? PESO_PRIORIDADE[b.suporte.prioridade] - PESO_PRIORIDADE[a.suporte.prioridade] || (a.suporte.aguardandoDesde ?? '').localeCompare(b.suporte.aguardandoDesde ?? '') // suporte: o mais urgente e quem espera há mais tempo
        : (a.ultimaEm ?? '').localeCompare(b.ultimaEm ?? '')) // quem espera há mais tempo primeiro
      : Number(b.fixada) - Number(a.fixada) || (b.ultimaEm ?? b.criadoEm).localeCompare(a.ultimaEm ?? a.criadoEm))
  }, [contatos, busca, filtro, etiquetaFiltro, api.euId])
  const listaRef = useRef<ContatoWpp[]>([]); listaRef.current = lista
  const contagem = useMemo(() => {
    const l = (contatos ?? []).filter((c) => !c.suporte?.arquivada)
    return {
      arquivadas: (contatos ?? []).filter((c) => c.suporte?.arquivada).length,
      todas: l.filter((c) => c.situacao === 'aberta').length, esperando: l.filter((c) => !!espera(c)).length, 'nao-lidas': l.filter((c) => c.naoLidas > 0).length,
      minhas: l.filter((c) => c.responsavel === api.euId && c.situacao === 'aberta').length, 'sem-dono': l.filter((c) => !c.responsavel && c.situacao === 'aberta').length,
      equipe: l.filter((c) => !!c.iaPausada && c.situacao === 'aberta').length,
      resolvidas: l.filter((c) => c.situacao === 'resolvida').length,
    }
  }, [contatos, api.euId])

  const contato = contatos?.find((c) => c.id === aberto) ?? null
  const nomeDe = (id: string | null) => (id ? (id === 'assessor' ? 'Assessor GF · I.A.' : id === api.euId ? 'Você' : equipe.find((p) => p.id === id)?.nome ?? 'Equipe') : null)
  const semNova = !!api.perfil?.semNovaConversa
  const mudar = (id: string, c: Parameters<WhatsAppApi['mudarContato']>[1]) => {
    setContatos((l) => (l ?? []).map((x) => (x.id === id ? { ...x, ...c, ...(x.suporte && c.situacao ? { suporte: { ...x.suporte, status: c.situacao === 'resolvida' ? 'resolvida' as const : 'aberta' as const } } : {}) } : x)))
    void api.mudarContato(id, c)
  }
  /** suporte: prioridade e arquivar (o banco confirma pelo tempo real) */
  const mudarSuporte = (id: string, c: { prioridade?: Prioridade; arquivada?: boolean }) => {
    setContatos((l) => (l ?? []).map((x) => (x.id === id && x.suporte ? { ...x, suporte: { ...x.suporte, ...c } } : x)))
    if (c.arquivada && aberto === id) setAberto(null)
    void api.suporte?.mudar(id, c).catch((e) => window.alert((e as Error).message))
  }
  const apagarConversa = async (c: ContatoWpp) => {
    if (!api.suporte || !window.confirm(`Apagar a conversa com ${nomeDoContato(c)}? As mensagens e os prints somem para a equipe e para o cliente. Não dá para desfazer. Para só tirar da fila, use Arquivar.`)) return
    try {
      await api.suporte.apagarConversa(c.id)
      setContatos((l) => (l ?? []).filter((x) => x.id !== c.id))
      if (aberto === c.id) setAberto(null)
    } catch (e) { window.alert((e as Error).message) }
  }
  /** suporte: abrir outra conversa do mesmo cliente (pela ficha), mesmo que seja antiga e não esteja na lista */
  const abrirOutra = (c: ContatoWpp) => {
    setContatos((l) => ((l ?? []).some((x) => x.id === c.id) ? l : [...(l ?? []), c]))
    setFiltro(c.suporte?.arquivada ? 'arquivadas' : c.situacao === 'resolvida' ? 'resolvidas' : 'todas'); setBusca(''); setEtiquetaFiltro(null)
    setTimeout(() => void abrirRef.current?.(c.id), 0)
  }

  return <div className={`wz-mesa ${aberto ? 'com-conversa' : ''} ${dadosAbertos && contato ? 'com-dados' : ''}`}>
    <aside className="wz-lista" aria-label="Conversas">
      <header className="wz-lista-topo">
        <h2>{suporte ? 'Suporte' : 'Conversas'}{api.exemplo && <span className="wz-selo-exemplo">Exemplo</span>}</h2>
        <div className="wz-lista-acoes">
          {!api.exemplo && <span className={`wz-vivo ${aoVivo ? 'on' : ''}`} title={aoVivo ? 'Recebendo ao vivo' : 'Reconectando…'}><i /></span>}
          {!semNova && <button className="wz-icone-btn" onClick={() => setNovaConversa(true)} title="Nova conversa (Alt + N)" aria-label="Nova conversa"><I.novaConversa /></button>}
          <span className="wz-menu-ancora">
            <button className={`wz-icone-btn ${menuLista ? 'on' : ''}`} onClick={() => setMenuLista((v) => !v)} aria-label="Mais opções" aria-expanded={menuLista}><I.mais /></button>
            {menuLista && <div className="wz-menu" role="menu" onMouseLeave={() => setMenuLista(false)}>
              {!semNova && <button role="menuitem" onClick={() => { setNovaConversa(true); setMenuLista(false) }}><I.novaConversa />Nova conversa</button>}
              <button role="menuitem" onClick={() => { setGerirRespostas(true); setMenuLista(false) }}><I.raio />Respostas prontas</button>
              <button role="menuitem" onClick={() => { void ligarAvisos(); setMenuLista(false) }}><I.sino />{avisos ? 'Desligar avisos no computador' : 'Avisar no computador'}</button>
              <button role="menuitem" onClick={() => { setAtalhos(true); setMenuLista(false) }}><I.teclado />Atalhos do teclado</button>
            </div>}
          </span>
        </div>
      </header>
      <label className="wz-busca"><I.lupa /><input ref={campoBusca} value={busca} onChange={(e) => setBusca(e.target.value)} placeholder={suporte ? 'Pesquisar nome, e-mail ou mensagem' : 'Pesquisar nome, número ou mensagem'} aria-label="Pesquisar conversa" />{busca && <button onClick={() => setBusca('')} aria-label="Limpar busca"><I.x /></button>}</label>
      <div className="wz-filtros" role="tablist" aria-label="Filtrar conversas">
        {(api.perfil?.assessor
          ? [['todas', 'Abertas'], ['nao-lidas', 'Não lidas'], ['equipe', 'Com a equipe'], ['esperando', 'Esperando'], ['minhas', 'Minhas'], ['resolvidas', 'Resolvidas']] as const
          : suporte
          ? [['todas', 'Abertas'], ['esperando', 'Esperando'], ['nao-lidas', 'Não lidas'], ['minhas', 'Minhas'], ['sem-dono', 'Sem dono'], ['resolvidas', 'Resolvidas'], ...(contagem.arquivadas || filtro === 'arquivadas' ? [['arquivadas', 'Arquivadas']] as const : [])] as const
          : [['todas', 'Abertas'], ['esperando', 'Esperando'], ['nao-lidas', 'Não lidas'], ['minhas', 'Minhas'], ['sem-dono', 'Sem dono'], ['resolvidas', 'Resolvidas']] as const).map(([id, nome]) =>
          <button key={id} role="tab" aria-selected={filtro === id} className={filtro === id ? 'on' : ''} onClick={() => setFiltro(id)}>{nome}{contagem[id] > 0 && id !== 'resolvidas' && <b>{contagem[id]}</b>}</button>)}
      </div>
      {todasEtiquetas.length > 0 && <div className="wz-filtro-etiquetas">
        {todasEtiquetas.map((e) => <button key={e} className={etiquetaFiltro === e ? 'on' : ''} style={{ ['--cor' as string]: corDaEtiqueta(e) }} onClick={() => setEtiquetaFiltro((x) => (x === e ? null : e))}><i />{e}</button>)}
      </div>}
      <div className="wz-itens">
        {contatos === null && <ListaCarregando />}
        {contatos !== null && !lista.length && !(busca.trim().length >= 3 && achados.length) && <div className="wz-vazio-lista">
          {busca || etiquetaFiltro ? <><b>Nada encontrado</b><small>Confira o nome, o número ou a etiqueta.</small>{!semNova && busca.replace(/\D/g, '').length >= 10 && <button className="wz-btn" onClick={() => { const n = busca.replace(/\D/g, ''); void conversarCom({ numero: n.length <= 11 ? '55' + n : n, nome: '', contatoId: null }) }}>Conversar com {telefoneBonito(busca.replace(/\D/g, '').length <= 11 ? '55' + busca.replace(/\D/g, '') : busca.replace(/\D/g, ''))}</button>}</>
            : filtro === 'esperando' ? <><b>Ninguém esperando ✓</b><small>Todas as conversas abertas já têm resposta da equipe.</small></>
            : filtro === 'nao-lidas' ? <><b>Tudo lido ✓</b><small>Nenhuma conversa esperando resposta.</small></>
            : filtro === 'minhas' ? <><b>Nenhuma conversa sua</b><small>Assuma uma conversa no topo dela para ela aparecer aqui.</small></>
            : filtro === 'sem-dono' ? <><b>Todas têm responsável</b><small>Nenhuma conversa aberta sem dono.</small></>
            : filtro === 'equipe' ? <><b>O Assessor está em todas ✓</b><small>Nenhuma conversa assumida pela equipe agora.</small></>
            : filtro === 'resolvidas' ? <><b>Nenhuma resolvida</b><small>Quando terminar um atendimento, toque em "{suporte ? 'Encerrar' : 'Resolver'}".</small></>
            : filtro === 'arquivadas' ? <><b>Nenhuma arquivada</b><small>Arquive pelo menu da conversa para tirar da fila.</small></>
            : <><b>{suporte ? 'Fila zerada ✓' : 'Nenhuma conversa ainda'}</b><small>{suporte ? 'Quando um cliente escrever pelo chat de suporte, a conversa aparece aqui na hora.' : <>Quando alguém mandar mensagem para o {api.perfil?.assessor ? 'Assessor' : 'número'}, ela aparece aqui na hora.</>}</small></>}
        </div>}
        {lista.map((c) => <ItemDaLista key={c.id} c={c} api={api.fotoDoContato ? api : undefined} semJanela={!!api.perfil?.semJanela} ativo={c.id === aberto} rascunho={c.id !== aberto ? rascunhos[c.id] : undefined} nomeDe={nomeDe} onAbrir={() => void abrir(c.id)} onMudar={(x) => mudar(c.id, x)}
          onSuporte={c.suporte ? { arquivar: () => mudarSuporte(c.id, { arquivada: !c.suporte!.arquivada }), apagar: () => void apagarConversa(c) } : undefined} />)}
        {achados.length > 0 && <div className="wz-achados">
          <span className="wz-achados-titulo">Mensagens</span>
          {achados.map((a) => { const c = contatos?.find((x) => x.id === a.contatoId); if (!c) return null; return <button key={a.id} className="wz-achado-item" onClick={() => { void abrir(c.id).then(() => setIrPara({ id: a.id, vez: Date.now() })) }}>
            <span className="wz-achado-topo"><b>{nomeDoContato(c)}</b><time>{horaOuDia(a.criadoEm)}</time></span>
            <span className="wz-achado-texto">{a.direcao === 'saida' && <Tique status="lida" pequeno />}{a.direcao === 'nota' && <em className="wz-rascunho">Nota:</em>}{formatar(trechoAoRedor(a.texto, busca.trim()), busca.trim())}</span>
          </button> })}
        </div>}
      </div>
      {novaConversa && <NovaConversaPainel api={api} onFechar={() => setNovaConversa(false)} onEscolher={(e) => void conversarCom(e)} />}
    </aside>

    <main className="wz-centro">
      {contato
        ? <Conversa key={contato.id} api={api} estado={estado} contato={contato} mensagens={msgs[contato.id] ?? null} temMais={!tudo[contato.id]}
            presenca={presencas[contato.waId] ?? null} contatos={contatos ?? []}
            onMensagemLocal={(id, x) => setMsgs((t) => ({ ...t, [contato.id]: (t[contato.id] ?? []).map((y) => (y.id === id ? { ...y, ...x } : y)) }))}
            equipe={equipe} respostas={respostas} modelos={modelos} nomeDe={nomeDe} naoLidasAoAbrir={naoLidasAoAbrir[contato.id] ?? 0}
            rascunho={rascunhos[contato.id] ?? ''} onRascunho={(t) => setRascunhos((r) => ({ ...r, [contato.id]: t }))}
            irPara={irPara} onAbrirMidia={(m, itens) => setVisor({ itens, inicial: m.id })}
            abrirModelo={pedirModelo === contato.id} onModeloAberto={() => setPedirModelo(null)}
            onFavoritar={(m) => {
              const sim = !m.favorita
              setMsgs((t) => ({ ...t, [contato.id]: (t[contato.id] ?? []).map((x) => (x.id === m.id ? { ...x, favorita: sim } : x)) }))
              void api.favoritar(m.id, sim).catch(() => setMsgs((t) => ({ ...t, [contato.id]: (t[contato.id] ?? []).map((x) => (x.id === m.id ? { ...x, favorita: !sim } : x)) })))
            }}
            onMudarLocal={(x) => setContatos((l) => (l ?? []).map((c) => (c.id === contato.id ? { ...c, ...x, responsavel: c.responsavel ?? api.euId } : c)))}
            onVoltar={() => setAberto(null)} onDados={() => setDadosAbertos((v) => !v)} dadosAbertos={dadosAbertos} onMudar={(x) => mudar(contato.id, x)}
            onMaisAntigas={() => void maisAntigas(contato.id)} onEnviar={(p, f) => void enviar(contato.id, p, f)}
            onNota={async (t) => { const m = await api.nota(contato.id, t); setMsgs((x) => ({ ...x, [contato.id]: (x[contato.id] ?? []).some((y) => y.id === m.id) ? x[contato.id] : [...(x[contato.id] ?? []), m] })) }}
            onReagir={(m, emoji) => {
              setMsgs((t) => ({ ...t, [contato.id]: (t[contato.id] ?? []).map((x) => (x.id === m.id ? { ...x, reacaoEquipe: emoji || null } : x)) }))
              void api.reagir(contato.id, m.wamid!, emoji).catch(() => setMsgs((t) => ({ ...t, [contato.id]: (t[contato.id] ?? []).map((x) => (x.id === m.id ? { ...x, reacaoEquipe: m.reacaoEquipe } : x)) })))
            }}
            onPrioridade={(pr) => mudarSuporte(contato.id, { prioridade: pr })}
            onModelosMudaram={setModelos} onRespostas={() => setGerirRespostas(true)} onRepetir={(m) => {
              setMsgs((t) => ({ ...t, [contato.id]: (t[contato.id] ?? []).filter((x) => x.id !== m.id) }))
              if (m.tipo === 'texto' && m.texto) void enviar(contato.id, { texto: m.texto, citando: m.citando }, () => api.enviarTexto(contato.id, m.texto!, m.citando))
            }} />
        : <BoasVindas exemplo={api.exemplo} perfil={api.perfil} onNova={() => setNovaConversa(true)} />}
    </main>

    {contato && dadosAbertos && <DadosDoContato key={contato.id} api={api} contato={contato} equipe={equipe} mensagens={msgs[contato.id] ?? []} nomeDe={nomeDe}
      onFechar={() => setDadosAbertos(false)} onMudar={(x) => mudar(contato.id, x)} onAbrirMidia={(m, itens) => setVisor({ itens, inicial: m.id })} onMostrar={mostrarNaConversa} onAbrirCliente={onAbrirCliente}
      onPrioridade={(pr) => mudarSuporte(contato.id, { prioridade: pr })} onAbrirOutra={abrirOutra}
      onEmailTrocado={(email) => setContatos((l) => (l ?? []).map((x) => (x.suporte && x.userId === contato.userId ? { ...x, suporte: { ...x.suporte, email } } : x)))} />}
    {contato && visor && <Visualizador api={api} contato={contato} itens={visor.itens} inicial={visor.inicial} nomeDe={nomeDe} onFechar={() => setVisor(null)} onMostrar={mostrarNaConversa} />}

    {atalhos && <Janela titulo="Atalhos do teclado" onFechar={() => setAtalhos(false)}>
      <dl className="wz-atalhos">
        {([['Ctrl / ⌘ + K', 'Pesquisar conversas e mensagens'], ['Alt + N', 'Nova conversa'], ['Alt + ↓ / ↑', 'Próxima / conversa anterior'], ['Enter', 'Enviar'], ['Shift + Enter', 'Pular linha'], ['/', 'Respostas prontas'], ['Esc', 'Fechar painéis e menus'], ['?', 'Mostrar esta lista']] as const).map(([k, d]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{d}</dd></div>)}
      </dl>
    </Janela>}
    {gerirRespostas && <GerirRespostas api={api} respostas={respostas} semAtalho={suporte} onFechar={() => setGerirRespostas(false)} onMudou={() => void api.respostas().then(setRespostas)} />}
  </div>
}

function BoasVindas({ exemplo, perfil, onNova }: { exemplo: boolean; perfil?: WhatsAppApi['perfil']; onNova: () => void }) {
  if (perfil?.suporte) return <div className="wz-sem-conversa">
    <div className="wz-sem-conversa-arte" aria-hidden><span className="a" /><span className="b" /><I.balao /></div>
    <h3>{perfil.titulo ?? 'Suporte'}</h3>
    <p>{perfil.boasVindas}</p>
    <ul><li>A fila <b>Esperando</b> mostra primeiro o mais urgente e quem espera há mais tempo</li><li><kbd>/</kbd> abre as respostas prontas · nota interna o cliente não vê</li><li><kbd>Enter</kbd> envia · <kbd>Ctrl</kbd> + <kbd>Enter</kbd> envia e encerra · cole um print com <kbd>Ctrl</kbd> + <kbd>V</kbd></li></ul>
    <small className="wz-cadeado"><I.cadeado /> {perfil.aviso}</small>
  </div>
  if (perfil?.assessor) return <div className="wz-sem-conversa">
    <div className="wz-sem-conversa-arte" aria-hidden><span className="a" /><span className="b" /><I.whats /></div>
    <h3>{perfil.titulo ?? 'Assessor GF'} no WhatsApp</h3>
    <p>{perfil.boasVindas}</p>
    <button className="wz-btn verde" onClick={onNova}><I.novaConversa />Nova conversa com um cliente</button>
    <ul><li><b>Assumir</b> pausa o Assessor só naquela conversa · <b>Devolver</b> religa</li><li>Responder à mão também assume a conversa</li><li>Sem a equipe escrever por 6 h, a conversa volta sozinha para o Assessor</li><li><kbd>/</kbd> abre as respostas prontas · nota interna o cliente não vê</li></ul>
    <small className="wz-cadeado"><I.cadeado /> {perfil.aviso}</small>
  </div>
  return <div className="wz-sem-conversa">
    <div className="wz-sem-conversa-arte" aria-hidden><span className="a" /><span className="b" /><I.whats /></div>
    <h3>{exemplo ? 'Veja como fica o atendimento' : 'GlobalFly no WhatsApp'}</h3>
    <p>{exemplo ? 'Abra uma conversa de exemplo à esquerda: responda, mande foto, grave um áudio, use uma resposta pronta (/) ou um modelo. Quando o número estiver conectado, as conversas de verdade aparecem aqui.' : 'Responda por aqui e o cliente recebe no WhatsApp dele, do número oficial. Toda a equipe vê a mesma conversa, ao vivo.'}</p>
    <button className="wz-btn verde" onClick={onNova}><I.novaConversa />Começar uma conversa</button>
    <ul><li><kbd>Enter</kbd> envia · <kbd>Shift</kbd> + <kbd>Enter</kbd> pula linha</li><li><kbd>/</kbd> abre as respostas prontas</li><li>Arraste uma foto ou um PDF para dentro da conversa</li></ul>
    <small className="wz-cadeado"><I.cadeado /> Conversas guardadas na plataforma. Só a equipe autorizada vê.</small>
  </div>
}

function ItemDaLista({ c, ativo, rascunho, nomeDe, onAbrir, onMudar, semJanela, api, onSuporte }: {
  c: ContatoWpp; ativo: boolean; rascunho?: string; nomeDe: (id: string | null) => string | null
  onAbrir: () => void; onMudar: (c: Parameters<WhatsAppApi['mudarContato']>[1]) => void; semJanela?: boolean; api?: WhatsAppApi
  /** suporte: arquivar e apagar a conversa */
  onSuporte?: { arquivar: () => void; apagar: () => void }
}) {
  const [menu, setMenu] = useState(false)
  const j = semJanela ? JANELA_LIVRE : janela(c)
  const e = espera(c)
  const s = c.suporte
  return <div className={`wz-item ${ativo ? 'on' : ''} ${c.naoLidas ? 'nao-lida' : ''} ${s ? `p-${s.prioridade}` : ''}`} onMouseLeave={() => setMenu(false)}
    onContextMenu={s ? (ev) => { ev.preventDefault(); setMenu(true) } : undefined}>
    <button className="wz-item-corpo" onClick={onAbrir}>
      {api ? <AvatarDoContato api={api} contato={c} /> : <Avatar nome={nomeDoContato(c)} />}
      <span className="wz-item-meio">
        <span className="wz-item-topo"><b>{nomeDoContato(c)}</b><time>{c.ultimaEm ? horaOuDia(c.ultimaEm) : ''}</time></span>
        <span className="wz-item-baixo">
          <span className="wz-item-ultima">
            {rascunho?.trim() ? <><em className="wz-rascunho">Rascunho:</em> {rascunho}</>
              : <>{c.ultimaDirecao === 'saida' && <Tique status="lida" pequeno />}{c.ultimaTexto ?? 'Sem mensagens ainda'}</>}
          </span>
          <span className="wz-item-icones">
            {c.fixada && <I.alfinete title="Fixada" />}
            {c.naoLidas > 0 && <em className="wz-nao-lidas" aria-label={`${c.naoLidas} não lidas`}>{c.naoLidas}</em>}
          </span>
        </span>
        {(c.etiquetas.length > 0 || c.responsavel || e || c.iaPausada || s || (semJanela && !c.userId) || (!j.aberta && c.situacao === 'aberta')) && <span className="wz-item-selos">
          {s && (s.prioridade === 'urgente' || s.prioridade === 'alta') && <i className={`prio ${s.prioridade}`}>{PRIORIDADES[s.prioridade]}</i>}
          {s?.status === 'respondida' && <i className="cliente" title="A equipe respondeu: falta o cliente">Aguardando o cliente</i>}
          {s?.status === 'resolvida' && <i className="resolvida">Resolvida{s.avaliacao ? ` · ${s.avaliacao} ★` : ''}</i>}
          {c.iaPausada && <i className="pausada" title="A equipe assumiu: o Assessor não responde esta conversa"><I.pausa />Com a equipe</i>}
          {semJanela && !c.userId && !s && <i className="fechada" title="Este número ainda não confirmou o WhatsApp no perfil: o Assessor não mexe em conta nenhuma"><I.alerta />Não confirmado</i>}
          {e && <i className={`espera ${e.tom}`} title="O cliente está esperando resposta"><I.relogio />Esperando {e.texto}</i>}
          {!j.aberta && c.situacao === 'aberta' && <i className="fechada" title="Janela de 24 horas fechada: só modelo aprovado"><I.relogio />Só modelo</i>}
          {c.responsavel && <i className="dono"><I.pessoa />{nomeDe(c.responsavel)}</i>}
          {c.etiquetas.slice(0, 2).map((e) => <i key={e} className="etq" style={{ ['--cor' as string]: corDaEtiqueta(e) }}>{e}</i>)}
          {c.etiquetas.length > 2 && <i>+{c.etiquetas.length - 2}</i>}
        </span>}
      </span>
    </button>
    <button className={`wz-item-seta ${menu ? 'on' : ''}`} onClick={() => setMenu((v) => !v)} aria-label="Opções da conversa" aria-expanded={menu}><I.seta /></button>
    {menu && <div className="wz-menu wz-menu-item" role="menu">
      <button role="menuitem" onClick={() => { onMudar({ fixada: !c.fixada }); setMenu(false) }}><I.alfinete />{c.fixada ? 'Desafixar' : 'Fixar conversa'}</button>
      <button role="menuitem" onClick={() => { onMudar({ naoLidas: c.naoLidas ? 0 : 1 }); setMenu(false) }}><I.balao />{c.naoLidas ? 'Marcar como lida' : 'Marcar como não lida'}</button>
      <button role="menuitem" onClick={() => { onMudar({ situacao: c.situacao === 'aberta' ? 'resolvida' : 'aberta' }); setMenu(false) }}><I.certo />{c.situacao === 'aberta' ? (s ? 'Encerrar' : 'Resolver') : 'Reabrir'}</button>
      {onSuporte && <button role="menuitem" onClick={() => { onSuporte.arquivar(); setMenu(false) }}><I.arquivo />{s?.arquivada ? 'Voltar para a fila' : 'Arquivar'}</button>}
      {onSuporte && s?.email && <button role="menuitem" onClick={() => { void navigator.clipboard?.writeText(s.email!); setMenu(false) }}><I.copiar />Copiar e-mail</button>}
      {onSuporte && <button role="menuitem" className="perigo" onClick={() => { setMenu(false); onSuporte.apagar() }}><I.lixo />Apagar conversa</button>}
    </div>}
  </div>
}

/* ================================================================ conversa */
function Conversa(p: {
  api: WhatsAppApi; estado: EstadoWpp; contato: ContatoWpp; mensagens: MensagemWpp[] | null; temMais: boolean
  equipe: PessoaDaEquipe[]; respostas: RespostaPronta[]; modelos: ModeloWpp[]; nomeDe: (id: string | null) => string | null
  naoLidasAoAbrir: number; rascunho: string; onRascunho: (t: string) => void
  irPara: { id: string; vez: number } | null; onAbrirMidia: (m: MensagemWpp, itens: MensagemWpp[]) => void
  abrirModelo: boolean; onModeloAberto: () => void; onFavoritar: (m: MensagemWpp) => void
  onVoltar: () => void; onDados: () => void; dadosAbertos: boolean; onMudar: (c: Parameters<WhatsAppApi['mudarContato']>[1]) => void
  onMaisAntigas: () => void; onEnviar: (provisoria: Partial<MensagemWpp>, fazer: () => Promise<unknown>) => void
  onNota: (texto: string) => Promise<void>; onReagir: (m: MensagemWpp, emoji: string) => void
  onModelosMudaram: (l: ModeloWpp[]) => void; onRespostas: () => void; onRepetir: (m: MensagemWpp) => void
  /** muda a conversa só na tela (o servidor já fez: responder à mão assume a conversa do Assessor) */
  onMudarLocal?: (c: Partial<ContatoWpp>) => void
  /** Assessor: "digitando…", "gravando áudio…", online (aviso de presença da Z-API) */
  presenca?: string | null
  contatos?: ContatoWpp[]
  onMensagemLocal?: (id: string, x: Partial<MensagemWpp>) => void
  /** suporte: mudar a prioridade do atendimento */
  onPrioridade?: (p: Prioridade) => void
}) {
  const { api, contato, mensagens } = p
  const [citando, setCitando] = useState<MensagemWpp | null>(null)
  const [escolhendoModelo, setEscolhendoModelo] = useState(false)
  const [arrastando, setArrastando] = useState(false)
  const [soltou, setSoltou] = useState<File[] | null>(null)
  const [novasEmbaixo, setNovasEmbaixo] = useState(0)
  const [buscando, setBuscando] = useState(false)
  const [termo, setTermo] = useState('')
  const [achado, setAchado] = useState(0)
  const [menuTopo, setMenuTopo] = useState(false)
  const [sugestao, setSugestao] = useState<{ texto: string; vez: number } | null>(null)
  const [encaminhando, setEncaminhando] = useState<MensagemWpp | null>(null)
  const [localizando, setLocalizando] = useState(false)
  const [mandandoContato, setMandandoContato] = useState(false)
  const seletorFigurinha = useRef<HTMLInputElement>(null)
  // a mensagem nova chega pelo acompanhamento ao vivo (a cada 3 s)
  const recarregarDepois = () => undefined
  const [editando, setEditando] = useState<MensagemWpp | null>(null)
  const [avisoTopo, setAvisoTopo] = useState<string | null>(null)
  const avisar = (t: string) => { setAvisoTopo(t); setTimeout(() => setAvisoTopo(null), 4000) }
  async function apagar(m: MensagemWpp) {
    if (!api.apagar || !window.confirm('Apagar esta mensagem para todos? Ela some do WhatsApp do cliente (aqui fica riscada para a equipe).')) return
    try { await api.apagar(contato.id, m); p.onMensagemLocal?.(m.id, { status: 'apagada' }) } catch (e) { avisar((e as Error).message) }
  }
  async function bloquear() {
    if (!api.bloquear || !window.confirm(`Bloquear ${nomeDoContato(contato)} no WhatsApp do Assessor? A pessoa não consegue mais mandar mensagem para este número.`)) return
    try { await api.bloquear(contato.id, true); avisar('Contato bloqueado no WhatsApp do Assessor.') } catch (e) { avisar((e as Error).message) }
  }
  const [sugerindo, setSugerindo] = useState<string | null>(null)
  async function sugerir() {
    if (!api.sugerirResposta) return
    setSugerindo('Escrevendo…')
    try { setSugestao({ texto: await api.sugerirResposta(contato.id), vez: Date.now() }); setSugerindo(null) }
    catch (e) { setSugerindo((e as Error).message); setTimeout(() => setSugerindo(null), 6000) }
  }
  const rolagem = useRef<HTMLDivElement>(null)
  const abertaEm = useRef(Date.now() - 1500)
  const [longeDoFim, setLongeDoFim] = useState(false)
  const noFim = useRef(true)
  const qtd = useRef(0)
  const perfil = api.perfil
  const j = perfil?.semJanela ? JANELA_LIVRE : janela(contato)
  // conversa nova sem janela aberta: já abre a escolha do modelo
  useEffect(() => { if (p.abrirModelo) { setEscolhendoModelo(true); p.onModeloAberto() } }, [p.abrirModelo]) // eslint-disable-line react-hooks/exhaustive-deps
  const [exportando, setExportando] = useState(false)
  async function exportar() {
    setExportando(true)
    try {
      const l = await api.todasMensagens(contato.id)
      const linhas = l.map((m) => {
        const quem = m.direcao === 'entrada' ? nomeDoContato(contato) : m.direcao === 'nota' ? `Nota interna (${p.nomeDe(m.autor) ?? 'Equipe'})` : (p.nomeDe(m.autor) ?? 'Equipe')
        const corpo = [m.midia ? `<${rotuloDoTipo(m.tipo)}${m.midia.nome ? `: ${m.midia.nome}` : ''}>` : '', m.texto ?? ''].filter(Boolean).join(' ')
        return `[${dataEHora(m.criadoEm)}] ${quem}: ${corpo}`
      })
      const cabeca = `${contato.suporte ? 'Conversa do suporte' : 'Conversa no WhatsApp'} com ${nomeDoContato(contato)} (${contato.suporte ? contato.suporte.email ?? '' : telefoneBonito(contato.waId)})\nExportada em ${dataEHora(new Date().toISOString())}\n\n`
      const blob = new Blob([cabeca + linhas.join('\n')], { type: 'text/plain;charset=utf-8' })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `${contato.suporte ? 'Suporte' : 'WhatsApp'} - ${nomeDoContato(contato).replace(/[\\/:*?"<>|]/g, '')} - ${dataCurta(new Date().toISOString()).replace(/\//g, '-')}.txt`
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000)
    } finally { setExportando(false) }
  }

  // âncora: ao carregar as antigas, a tela fica onde a pessoa estava (sem pular nem contar como "novas embaixo")
  const ancora = useRef<{ altura: number; topo: number; primeiro: string | undefined } | null>(null)
  const pedirAntigas = () => {
    const el = rolagem.current
    if (!el || !p.temMais || !mensagens || mensagens.length < POR_PAGINA || ancora.current) return
    const a = { altura: el.scrollHeight, topo: el.scrollTop, primeiro: mensagens[0]?.id }
    ancora.current = a
    p.onMaisAntigas()
    setTimeout(() => { if (ancora.current === a) ancora.current = null }, 8000)
  }
  useLayoutEffect(() => {
    const el = rolagem.current, a = ancora.current
    if (!el || !a || !mensagens || mensagens[0]?.id === a.primeiro) return
    el.scrollTop = el.scrollHeight - a.altura + a.topo
    ancora.current = null
    qtd.current = mensagens.length
  }, [mensagens])
  // foto, vídeo e prévia carregando mudam a altura: quem está no fim continua no fim
  useEffect(() => {
    const el = rolagem.current, trilho = el?.firstElementChild
    if (!el || !trilho || typeof ResizeObserver === 'undefined') return
    const o = new ResizeObserver(() => { if (noFim.current && !ancora.current) el.scrollTop = el.scrollHeight })
    o.observe(trilho)
    return () => o.disconnect()
  }, [])

  // posição da rolagem decidida antes de pintar a tela (sem piscar no topo e sem pulo visível)
  useLayoutEffect(() => {
    const el = rolagem.current
    if (!el || !mensagens) return
    const cresceu = mensagens.length > qtd.current
    const primeira = qtd.current === 0
    qtd.current = mensagens.length
    // a mensagem que eu acabei de mandar sempre aparece (mesmo com a conversa rolada para cima)
    const ultima = mensagens[mensagens.length - 1]
    if (cresceu && ultima?.enviando) { el.scrollTop = el.scrollHeight; noFim.current = true; setNovasEmbaixo(0); return }
    if (primeira) {
      // abre na primeira não lida, como o WhatsApp; senão, no fim
      const marco = el.querySelector('.wz-marco-nao-lidas') as HTMLElement | null
      if (marco) { el.scrollTop += marco.getBoundingClientRect().top - el.getBoundingClientRect().top - 80; noFim.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80 }
      else { el.scrollTop = el.scrollHeight; noFim.current = true }
    } else if (cresceu && noFim.current) { el.scrollTop = el.scrollHeight; setNovasEmbaixo(0) }
    else if (cresceu) setNovasEmbaixo((n) => n + 1)
  }, [mensagens])

  const porWamid = useMemo(() => new Map((mensagens ?? []).filter((m) => m.wamid).map((m) => [m.wamid!, m])), [mensagens])
  // ações das bolhas sempre com o estado atual, mas com a mesma identidade (assim cada bolha só redesenha quando ela muda)
  const acoes: AcoesDoBalao = {
    nomeDe: p.nomeDe, citar: (m) => setCitando(m), repetir: (m) => p.onRepetir(m),
    encaminhar: (m) => setEncaminhando(m), editar: (m) => setEditando(m), apagar: (m) => void apagar(m),
    ampliar: (m) => p.onAbrirMidia(m, (mensagens ?? []).filter((x) => (x.tipo === 'imagem' || x.tipo === 'video' || x.tipo === 'figurinha') && x.midia && !x.enviando)),
    reagir: (m, emoji) => p.onReagir(m, emoji), favoritar: (m) => p.onFavoritar(m),
    irPara: (w) => rolagem.current?.querySelector(`[data-msg="${porWamid.get(w)?.id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }),
  }
  const acoesAtuais = useRef(acoes); acoesAtuais.current = acoes
  const acoesFixas = useMemo<AcoesDoBalao>(() => ({
    nomeDe: (id) => acoesAtuais.current.nomeDe(id), citar: (m) => acoesAtuais.current.citar(m), repetir: (m) => acoesAtuais.current.repetir(m),
    encaminhar: (m) => acoesAtuais.current.encaminhar(m), editar: (m) => acoesAtuais.current.editar(m), apagar: (m) => acoesAtuais.current.apagar(m),
    ampliar: (m) => acoesAtuais.current.ampliar(m), reagir: (m, e) => acoesAtuais.current.reagir(m, e), favoritar: (m) => acoesAtuais.current.favoritar(m),
    irPara: (w) => acoesAtuais.current.irPara(w),
  }), [])
  // o marco "N mensagens não lidas" fica onde estava quando a conversa abriu
  const marco = useRef<string | null | undefined>(undefined)
  if (marco.current === undefined && mensagens) {
    const entradas = mensagens.filter((m) => m.direcao === 'entrada')
    marco.current = p.naoLidasAoAbrir ? entradas[Math.max(0, entradas.length - p.naoLidasAoAbrir)]?.id ?? null : null
  }
  const idPrimeiraNaoLida = marco.current ?? null
  const blocos = useMemo(() => {
    const saida: Array<{ dia: string; itens: MensagemWpp[] }> = []
    for (const m of mensagens ?? []) {
      const dia = diaDaMensagem(m.criadoEm)
      if (saida[saida.length - 1]?.dia !== dia) saida.push({ dia, itens: [] })
      saida[saida.length - 1].itens.push(m)
    }
    return saida
  }, [mensagens])

  // "Mostrar na conversa" (da galeria ou do visualizador): rola até a mensagem e ela pisca;
  // se ainda não estiver carregada, busca as mais antigas até achar
  useEffect(() => {
    if (!p.irPara || !mensagens) return
    const el = rolagem.current?.querySelector(`[data-msg="${p.irPara.id}"]`) as HTMLElement | null
    if (el) {
      el.scrollIntoView({ block: 'center', behavior: 'smooth' })
      el.classList.remove('wz-piscar'); void el.offsetWidth; el.classList.add('wz-piscar')
    } else pedirAntigas()
  }, [p.irPara?.vez, mensagens]) // eslint-disable-line react-hooks/exhaustive-deps

  // busca dentro da conversa
  const achados = useMemo(() => {
    const t = termo.trim().toLowerCase()
    if (t.length < 2) return [] as string[]
    return (mensagens ?? []).filter((m) => (m.texto ?? '').toLowerCase().includes(t) || (m.midia?.nome ?? '').toLowerCase().includes(t)).map((m) => m.id)
  }, [termo, mensagens])
  useEffect(() => { setAchado(achados.length ? achados.length - 1 : 0) }, [achados.length])
  useEffect(() => {
    const id = achados[achado]
    if (!id) return
    rolagem.current?.querySelector(`[data-msg="${id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [achado, achados])

  return <section className={`wz-conversa ${arrastando ? 'arrastando' : ''}`}
    onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setArrastando(true) } }}
    onDragLeave={(e) => { if (e.currentTarget === e.target) setArrastando(false) }}
    onDrop={(e) => { e.preventDefault(); setArrastando(false); const f = [...(e.dataTransfer.files ?? [])]; if (f.length) setSoltou(f) }}>
    <header className="wz-conversa-topo">
      <button className="wz-voltar" onClick={p.onVoltar} aria-label="Voltar para as conversas"><I.voltar /></button>
      <button className="wz-conversa-quem" onClick={p.onDados} title="Dados do contato">
        <AvatarDoContato api={api} contato={contato} />
        <span>
          <b>{nomeDoContato(contato)}</b>
          <small>{contato.suporte ? <><span className="wz-email">{contato.suporte.email ?? 'Cliente da plataforma'}</span>{contato.suporte.onde && <span className="wz-onde"> · {contato.suporte.onde}</span>}</> : <span className="wz-tel">{telefoneBonito(contato.waId)}</span>}{contato.suporte ? null : perfil?.assessor
            ? p.presenca === 'COMPOSING' || p.presenca === 'RECORDING' || p.presenca === 'AVAILABLE'
              ? <span className="wz-presenca"><i />{p.presenca === 'COMPOSING' ? 'Digitando…' : p.presenca === 'RECORDING' ? 'Gravando áudio…' : 'Online'}</span>
              : <span className={`wz-janela ${contato.iaPausada || p.estado.assessorPausadoGeral ? 'fechada' : 'aberta'}`}><i />{contato.iaPausada ? <>Com a equipe · Assessor quieto</> : p.estado.assessorPausadoGeral ? <>Assessor pausado para todos</> : !contato.userId ? <>Número não confirmado</> : <>Assessor respondendo</>}</span>
            : <span className={`wz-janela ${j.aberta ? 'aberta' : 'fechada'}`}><i />{j.aberta ? <>Janela aberta · {textoDaJanela(j.restaMs)}</> : <>Janela de 24 h fechada</>}</span>}</small>
        </span>
      </button>
      <div className="wz-conversa-acoes">
        {contato.suporte && p.onPrioridade && <label className={`wz-dono wz-prioridade p-${contato.suporte.prioridade}`} title="Prioridade do atendimento">
          <I.alerta />
          <select value={contato.suporte.prioridade} onChange={(e) => p.onPrioridade!(e.target.value as Prioridade)} aria-label="Prioridade do atendimento">
            {(Object.keys(PRIORIDADES) as Prioridade[]).map((x) => <option key={x} value={x}>{PRIORIDADES[x]}</option>)}
          </select>
        </label>}
        <label className="wz-dono" title="Quem cuida desta conversa">
          <I.pessoa />
          <select value={contato.responsavel ?? ''} onChange={(e) => p.onMudar({ responsavel: e.target.value || null })} aria-label="Responsável pela conversa">
            <option value="">Sem responsável</option>
            {p.equipe.map((x) => <option key={x.id} value={x.id}>{x.id === api.euId ? 'Você' : x.nome}</option>)}
          </select>
        </label>
        {perfil?.assessor && (contato.iaPausada
          ? <button className="wz-btn devolver" onClick={() => p.onMudar({ iaPausada: false })} title="O Assessor volta a responder esta conversa"><I.whats /><span className="wz-btn-texto">Devolver</span></button>
          : <button className="wz-btn ouro assumir" onClick={() => p.onMudar({ iaPausada: true, ...(contato.responsavel ? {} : { responsavel: api.euId }) })} title="O Assessor para de responder esta conversa até você devolver"><I.pessoa /><span className="wz-btn-texto">Assumir</span></button>)}
        {contato.situacao === 'aberta'
          ? <button className="wz-btn resolver" onClick={() => p.onMudar({ situacao: 'resolvida' })}><I.certo /><span className="wz-btn-texto">{contato.suporte ? 'Encerrar' : 'Resolver'}</span></button>
          : <button className="wz-btn" onClick={() => p.onMudar({ situacao: 'aberta' })}><span className="wz-btn-texto">Reabrir</span></button>}
        <button className={`wz-icone-btn wz-so-largo ${buscando ? 'on' : ''}`} onClick={() => { setBuscando((v) => !v); setTermo('') }} title="Pesquisar na conversa" aria-label="Pesquisar na conversa"><I.lupa /></button>
        <span className="wz-menu-ancora">
          <button className={`wz-icone-btn ${menuTopo ? 'on' : ''}`} onClick={() => setMenuTopo((v) => !v)} aria-label="Mais opções" aria-expanded={menuTopo}><I.mais /></button>
          {menuTopo && <div className="wz-menu" role="menu" onMouseLeave={() => setMenuTopo(false)}>
            <button role="menuitem" className="wz-so-estreito" onClick={() => { setBuscando(true); setTermo(''); setMenuTopo(false) }}><I.lupa />Pesquisar na conversa</button>
            <button role="menuitem" onClick={() => { p.onDados(); setMenuTopo(false) }}><I.pessoa />{api.fichaCompleta ? 'Ficha do cliente' : 'Dados do contato'}</button>
            <button role="menuitem" onClick={() => { p.onMudar({ fixada: !contato.fixada }); setMenuTopo(false) }}><I.alfinete />{contato.fixada ? 'Desafixar conversa' : 'Fixar conversa'}</button>
            <button role="menuitem" onClick={() => { p.onMudar({ naoLidas: 1 }); setMenuTopo(false); p.onVoltar() }}><I.balao />Marcar como não lida</button>
            {!perfil?.semModelos && <button role="menuitem" onClick={() => { setEscolhendoModelo(true); setMenuTopo(false) }}><I.modelo />Mandar modelo aprovado</button>}
            {contato.suporte
              ? contato.suporte.email && <button role="menuitem" onClick={() => { void navigator.clipboard?.writeText(contato.suporte!.email!); setMenuTopo(false) }}><I.copiar />Copiar e-mail</button>
              : <button role="menuitem" onClick={() => { void navigator.clipboard?.writeText(telefoneBonito(contato.waId)); setMenuTopo(false) }}><I.copiar />Copiar número</button>}
            {api.bloquear && <button role="menuitem" onClick={() => { setMenuTopo(false); void bloquear() }}><I.alerta />Bloquear contato</button>}
            <button role="menuitem" disabled={exportando} onClick={() => { void exportar(); setMenuTopo(false) }}><I.baixar />{exportando ? 'Exportando…' : 'Exportar conversa'}</button>
          </div>}
        </span>
      </div>
    </header>
    {buscando && <div className="wz-busca-conversa">
      <I.lupa />
      <input autoFocus value={termo} onChange={(e) => setTermo(e.target.value)} placeholder="Pesquisar nesta conversa" aria-label="Pesquisar nesta conversa"
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); setAchado((a) => (e.shiftKey ? Math.min(achados.length - 1, a + 1) : Math.max(0, a - 1))) } if (e.key === 'Escape') { setBuscando(false); setTermo('') } }} />
      <small>{termo.trim().length >= 2 ? (achados.length ? `${achados.length - achado} de ${achados.length}` : 'Nada encontrado') : ''}</small>
      <button className="wz-icone-btn" disabled={!achados.length} onClick={() => setAchado((a) => Math.max(0, a - 1))} aria-label="Anterior"><I.cima /></button>
      <button className="wz-icone-btn" disabled={!achados.length} onClick={() => setAchado((a) => Math.min(achados.length - 1, a + 1))} aria-label="Próximo"><I.baixo /></button>
      <button className="wz-icone-btn" onClick={() => { setBuscando(false); setTermo('') }} aria-label="Fechar pesquisa"><I.x /></button>
    </div>}

    <div className="wz-mensagens" ref={rolagem} onScroll={(e) => {
      const el = e.currentTarget
      const falta = el.scrollHeight - el.scrollTop - el.clientHeight
      noFim.current = falta < 80
      if (noFim.current && novasEmbaixo) setNovasEmbaixo(0)
      // a seta de descer aparece quando a pessoa subiu bastante, como no WhatsApp (só muda o estado quando cruza o limite)
      const longe = falta > 600
      if (longe !== longeDoFim) setLongeDoFim(longe)
      // pede as antigas antes de bater no topo (rolagem contínua, sem esperar)
      if (el.scrollTop < 400) pedirAntigas()
    }}>
      <div className="wz-mensagens-trilho">
        {mensagens === null && <div className="wz-carregando pequeno"><i />Carregando a conversa…</div>}
        {mensagens && p.temMais && mensagens.length >= POR_PAGINA && <button className="wz-mais" onClick={pedirAntigas}>Ver mensagens anteriores</button>}
        {mensagens && <div className="wz-aviso-cripto"><I.cadeado />{perfil?.aviso ?? 'As mensagens chegam pelo WhatsApp oficial da Meta e ficam guardadas na plataforma. Só a equipe autorizada vê esta conversa.'}</div>}
        {mensagens && contato.suporte?.triagem && <TriagemDoCliente t={contato.suporte.triagem} />}
        {mensagens && !mensagens.length && <div className="wz-conversa-vazia">
          <b>Conversa nova</b><small>{perfil?.assessor ? 'Escreva a primeira mensagem: ela sai pelo WhatsApp do Assessor e a conversa já fica com você (o Assessor quieto).' : j.aberta ? 'Escreva a primeira mensagem.' : 'Para falar primeiro com alguém, o WhatsApp pede um modelo aprovado. Quando a pessoa responder, a conversa fica livre por 24 horas.'}</small>
        </div>}
        {blocos.map((b) => <div key={b.dia} className="wz-dia">
          <span className="wz-dia-rotulo">{b.dia}</span>
          {b.itens.map((m, i) => <div key={m.id} data-msg={m.id} className={[achados[achado] === m.id ? 'wz-achado' : '', Date.parse(m.criadoEm) > abertaEm.current ? 'wz-entrou' : ''].filter(Boolean).join(' ') || undefined}>
            {m.id === idPrimeiraNaoLida && <div className="wz-marco-nao-lidas">{p.naoLidasAoAbrir} mensage{p.naoLidasAoAbrir > 1 ? 'ns' : 'm'} não lida{p.naoLidasAoAbrir > 1 ? 's' : ''}</div>}
            <BalaoLeve m={m} anterior={b.itens[i - 1]} citada={m.citando ? porWamid.get(m.citando) ?? null : null} termo={buscando ? termo.trim() : ''}
              contato={contato} api={api} janelaAberta={j.aberta} a={acoesFixas} />
          </div>)}
        </div>)}
        {mensagens && contato.suporte?.avaliacao && <div className="wz-avaliacao"><b aria-label={`${contato.suporte.avaliacao} de 5 estrelas`}>{'★'.repeat(contato.suporte.avaliacao)}{'☆'.repeat(5 - contato.suporte.avaliacao)}</b><span>{contato.suporte.avaliacaoComentario ? `“${contato.suporte.avaliacaoComentario}”` : 'Avaliação do cliente'}</span></div>}
      </div>
      <div className="wz-descer-trilho">{(novasEmbaixo > 0 || longeDoFim) && <button className="wz-descer" onClick={() => { const el = rolagem.current; if (el) el.scrollTo({ top: el.scrollHeight, behavior: el.scrollHeight - el.scrollTop > 4000 ? 'auto' : 'smooth' }); setNovasEmbaixo(0) }} aria-label={novasEmbaixo ? 'Ir para as mensagens novas' : 'Ir para o fim da conversa'}>{novasEmbaixo > 0 && <b>{novasEmbaixo}</b>}<I.baixo /></button>}</div>
    </div>
    {arrastando && <div className="wz-soltar"><span><I.clipe /></span><b>Solte para anexar</b><small>{contato.suporte ? 'Imagem ou print' : 'Foto, vídeo, áudio ou PDF'}</small></div>}

    {perfil?.assessor && <div className={`wz-faixa-assumir ${contato.iaPausada ? 'com-equipe' : ''}`}>
      {contato.iaPausada
        ? <><I.pessoa /><span title="O Assessor fica quieto até alguém devolver (ou 6 h sem a equipe escrever)."><b>{(() => { const q = p.nomeDe(contato.pausadaPor ?? contato.responsavel); return q === 'Você' ? 'Você assumiu esta conversa' : `${q ?? 'A equipe'} assumiu esta conversa` })()}</b><small> · O Assessor fica quieto até alguém devolver (ou 6 h sem a equipe escrever).</small></span><button className="wz-btn" onClick={() => p.onMudar({ iaPausada: false })}>Devolver ao Assessor</button></>
        : <><I.whats /><span>{p.estado.assessorPausadoGeral ? 'O Assessor está pausado para todos: responda por aqui.' : 'O Assessor está respondendo. Se você escrever, assume a conversa e ele para de responder aqui.'}</span></>}
      {api.sugerirResposta && contato.userId && <button className="wz-btn sugerir" disabled={sugerindo === 'Escrevendo…'} onClick={() => void sugerir()} title="O Assessor escreve a resposta para a última mensagem do cliente, com os dados dele. Você revisa antes de enviar; nada é ligado nem enviado sozinho.">{sugerindo === 'Escrevendo…' ? 'Escrevendo…' : <><I.raio />Sugerir resposta</>}</button>}
    </div>}
    {sugerindo && sugerindo !== 'Escrevendo…' && <div className="wz-aviso-sugestao" role="alert">{sugerindo}</div>}
    <Compositor key={contato.id} contato={contato} janelaAberta={j.aberta} semModelos={!!perfil?.semModelos} textoNovo={sugestao}
      suporte={contato.suporte ? { encerrar: (t) => { p.onEnviar({ texto: t }, async () => { await api.enviarTexto(contato.id, t, null); p.onMudar({ situacao: 'resolvida' }) }) } } : undefined}
      extras={perfil?.assessor ? {
        localizacao: api.enviarLocalizacao ? () => setLocalizando(true) : undefined,
        contato: api.enviarContato ? () => setMandandoContato(true) : undefined,
        figurinha: api.enviarFigurinha ? () => seletorFigurinha.current?.click() : undefined,
      } : undefined} respostas={p.respostas} citando={citando} arquivoSolto={soltou}
      rascunho={p.rascunho} onRascunho={p.onRascunho} onRespostas={p.onRespostas}
      onSoltouUsado={() => setSoltou(null)} onTirarCitacao={() => setCitando(null)} onModelo={() => setEscolhendoModelo(true)}
      onTexto={(t) => { const c = citando; setCitando(null); if (perfil?.assessor && !contato.iaPausada) p.onMudarLocal?.({ iaPausada: true, pausadaPor: api.euId }); p.onEnviar({ texto: t, citando: c?.wamid ?? null }, () => api.enviarTexto(contato.id, t, c?.wamid ?? null)) }}
      onArquivo={(f, legenda) => {
        const c = citando; setCitando(null)
        if (perfil?.assessor && !contato.iaPausada) p.onMudarLocal?.({ iaPausada: true, pausadaPor: api.euId })
        const tipo = f.type.startsWith('image/') ? 'imagem' : f.type.startsWith('audio/') ? 'audio' : f.type.startsWith('video/') ? 'video' : 'documento'
        p.onEnviar({ tipo, texto: legenda || null, midia: { exemplo: tipo === 'imagem' || tipo === 'audio' ? URL.createObjectURL(f) : undefined, nome: f.name, mime: f.type, tamanho: f.size, voz: f.name.startsWith('audio-gravado') } }, () => api.enviarArquivo(contato.id, f, legenda, c?.wamid ?? null))
      }}
      onNota={p.onNota} />

    {avisoTopo && <div className="wz-aviso-sugestao" role="status">{avisoTopo}</div>}
    {localizando && <JanelaLocalizacao api={api} contato={contato} onFechar={() => setLocalizando(false)} onFeito={() => { setLocalizando(false); if (perfil?.assessor && !contato.iaPausada) p.onMudarLocal?.({ iaPausada: true, pausadaPor: api.euId }); recarregarDepois() }} />}
    {mandandoContato && <JanelaContato api={api} contato={contato} onFechar={() => setMandandoContato(false)} onFeito={() => { setMandandoContato(false); if (perfil?.assessor && !contato.iaPausada) p.onMudarLocal?.({ iaPausada: true, pausadaPor: api.euId }); recarregarDepois() }} />}
    <input ref={seletorFigurinha} type="file" hidden accept="image/webp,image/png,image/jpeg,image/gif" onChange={(e) => {
      const f = e.target.files?.[0]; e.target.value = ''
      if (!f || !api.enviarFigurinha) return
      if (perfil?.assessor && !contato.iaPausada) p.onMudarLocal?.({ iaPausada: true, pausadaPor: api.euId })
      p.onEnviar({ tipo: 'figurinha', midia: { exemplo: URL.createObjectURL(f), nome: f.name, mime: f.type, tamanho: f.size } }, () => api.enviarFigurinha!(contato.id, f))
    }} />
    {encaminhando && <JanelaEncaminhar api={api} origem={contato} mensagem={encaminhando} contatos={p.contatos ?? []} onFechar={() => setEncaminhando(null)} onFeito={(n) => { setEncaminhando(null); avisar(`Encaminhada para ${n} conversa${n > 1 ? 's' : ''}.`) }} />}
    {editando && <JanelaEditar api={api} contato={contato} mensagem={editando} onFechar={() => setEditando(null)} onFeito={(t) => { p.onMensagemLocal?.(editando.id, { texto: t, status: 'editada' }); setEditando(null) }} />}
    {escolhendoModelo && <EscolherModelo api={api} estado={p.estado} contato={contato} modelos={p.modelos} onModelos={p.onModelosMudaram} onFechar={() => setEscolhendoModelo(false)}
      onEnviar={(m, vars, texto) => { setEscolhendoModelo(false); p.onEnviar({ tipo: 'modelo', texto, modelo: { nome: m.nome, idioma: m.idioma } }, () => api.enviarModelo(contato.id, m, vars)) }} />}
  </section>
}

/* ================================================================ balão */
type AcoesDoBalao = {
  nomeDe: (id: string | null) => string | null; citar: (m: MensagemWpp) => void; repetir: (m: MensagemWpp) => void
  encaminhar: (m: MensagemWpp) => void; editar: (m: MensagemWpp) => void; apagar: (m: MensagemWpp) => void
  ampliar: (m: MensagemWpp) => void; reagir: (m: MensagemWpp, emoji: string) => void; favoritar: (m: MensagemWpp) => void; irPara: (wamid: string) => void
}
const BalaoLeve = memo(function BalaoLeve({ m, anterior, citada, termo, contato, api, janelaAberta, a }: {
  m: MensagemWpp; anterior?: MensagemWpp; citada: MensagemWpp | null; termo: string; contato: ContatoWpp; api: WhatsAppApi; janelaAberta: boolean; a: AcoesDoBalao
}) {
  return <Balao m={m} anterior={anterior} citada={citada} termo={termo} contato={contato} api={api} janelaAberta={janelaAberta} nomeDe={a.nomeDe}
    onCitar={() => a.citar(m)} onRepetir={() => a.repetir(m)} onAmpliar={() => a.ampliar(m)} onReagir={(e) => a.reagir(m, e)} onFavoritar={() => a.favoritar(m)} onIrPara={a.irPara}
    onEncaminhar={api.encaminhar ? () => a.encaminhar(m) : undefined} onEditar={api.editar ? () => a.editar(m) : undefined} onApagar={api.apagar ? () => a.apagar(m) : undefined} />
})
function Balao({ m, anterior, citada, termo, contato, api, janelaAberta, nomeDe, onCitar, onAmpliar, onRepetir, onReagir, onIrPara, onFavoritar, onEncaminhar, onEditar, onApagar }: {
  m: MensagemWpp; anterior?: MensagemWpp; citada: MensagemWpp | null; termo: string; contato: ContatoWpp; api: WhatsAppApi; janelaAberta: boolean
  nomeDe: (id: string | null) => string | null; onCitar: () => void; onAmpliar: (url: string) => void; onRepetir: () => void
  onReagir: (emoji: string) => void; onIrPara: (wamid: string) => void; onFavoritar: () => void
  onEncaminhar?: () => void; onEditar?: () => void; onApagar?: () => void
}) {
  const [menu, setMenu] = useState(false)
  const emSequencia = !!anterior && anterior.direcao === m.direcao && anterior.direcao !== 'nota' && anterior.autor !== 'sistema' && new Date(m.criadoEm).getTime() - new Date(anterior.criadoEm).getTime() < 5 * 60_000
  // suporte: a 1ª resposta automática da plataforma vira uma linha discreta no meio (como a tela antiga)
  if (m.autor === 'sistema' && api.perfil?.suporte) return <div className="wz-sistema" title={m.texto ?? ''}><I.certo />Resposta automática enviada · {horaCurta(m.criadoEm)}</div>
  if (m.direcao === 'nota') {
    return <div className="wz-nota"><span className="wz-nota-rot"><I.nota />{(() => { const quem = nomeDe(m.autor) ?? 'Equipe'; return quem === 'Você' ? 'Sua nota interna' : `Nota interna de ${quem}` })()} · o cliente não vê</span>
      <p>{formatar(m.texto ?? '', termo)}</p><time title={dataEHora(m.criadoEm)}>{m.favorita && <I.estrela />}{horaCurta(m.criadoEm)}</time></div>
  }
  const sai = m.direcao === 'saida'
  const grande = m.tipo === 'texto' && soEmoji(m.texto)
  const midiaCheia = (m.tipo === 'imagem' || m.tipo === 'video' || m.tipo === 'figurinha') && !m.texto
  const quemCitada = citada ? (citada.direcao === 'entrada' ? nomeDoContato(contato) : 'Você') : null
  const reacoes = [m.reacao, m.reacaoEquipe].filter(Boolean) as string[]
  const podeReagir = !sai && !!m.wamid && janelaAberta
  const apagada = m.status === 'apagada'
  const minutos = (Date.now() - new Date(m.criadoEm).getTime()) / 60_000
  const podeEditar = !!onEditar && sai && m.tipo === 'texto' && !!m.wamid && !apagada && minutos < 15
  const podeApagar = !!onApagar && sai && !!m.wamid && !apagada && minutos < 60 * 48
  return <div className={`wz-linha ${sai ? 'sai' : 'entra'} ${emSequencia ? 'seguida' : 'cauda'} ${reacoes.length ? 'com-reacao' : ''}`} onMouseLeave={() => setMenu(false)}>
    <div className={`wz-balao ${m.tipo} ${grande ? 'emoji' : ''} ${midiaCheia ? 'midia-cheia' : ''} ${m.falhouAqui || m.status === 'falhou' ? 'falhou' : ''} ${apagada ? 'apagada' : ''}`}
      onContextMenu={(e) => { if (m.enviando || m.falhouAqui) return; e.preventDefault(); setMenu(true) }}>
      {sai && m.autor && !emSequencia && <span className="wz-autor">{nomeDe(m.autor)}</span>}
      {m.tipo === 'modelo' && <span className="wz-modelo-rot"><I.modelo />Modelo · {m.modelo?.nome?.replace(/_/g, ' ')}</span>}
      {citada && <button className="wz-citada" onClick={() => citada.wamid && onIrPara(citada.wamid)}><b>{quemCitada}</b><span>{citada.texto || rotuloDoTipo(citada.tipo)}</span></button>}
      {m.midia && <Midia m={m} api={api} onAmpliar={onAmpliar} />}
      {apagada && <p className="wz-apagada-rot">🚫 {sai ? 'Você apagou esta mensagem para todos' : 'O cliente apagou esta mensagem'}</p>}
      {m.texto && <p className={grande ? 'grande' : ''}>{formatar(m.texto, termo)}<span className="wz-espaco-pe" aria-hidden /></p>}
      <span className={`wz-pe ${midiaCheia ? 'sobre' : ''}`} title={dataEHora(m.criadoEm)}>{m.favorita && <I.estrela />}{m.status === 'editada' && <em className="wz-editada">editada</em>}<time>{horaCurta(m.criadoEm)}</time>{sai && !apagada && <Tique status={m.enviando ? 'pendente' : m.status === 'editada' ? 'enviada' : m.status} />}</span>
      {!m.enviando && !m.falhouAqui && <button className={`wz-balao-seta ${menu ? 'on' : ''}`} onClick={() => setMenu((v) => !v)} aria-label="Opções da mensagem" aria-expanded={menu}><I.seta /></button>}
      {menu && <div className={`wz-menu wz-menu-msg ${sai ? 'esq' : 'dir'}`} role="menu">
        {podeReagir && <div className="wz-reagir" role="group" aria-label="Reagir">{REACOES.map((e) => <button key={e} className={m.reacaoEquipe === e ? 'on' : ''} onClick={() => { onReagir(m.reacaoEquipe === e ? '' : e); setMenu(false) }} aria-label={`Reagir com ${e}`}>{e}</button>)}</div>}
        {m.wamid && <button role="menuitem" onClick={() => { onCitar(); setMenu(false) }}><I.responder />Responder</button>}
        {m.texto && <button role="menuitem" onClick={() => { void navigator.clipboard?.writeText(m.texto ?? ''); setMenu(false) }}><I.copiar />Copiar texto</button>}
        {onEncaminhar && m.wamid && !apagada && <button role="menuitem" onClick={() => { setMenu(false); onEncaminhar() }}><I.encaminhar />Encaminhar</button>}
        {podeEditar && <button role="menuitem" onClick={() => { setMenu(false); onEditar!() }}><I.lapis />Editar</button>}
        {podeApagar && <button role="menuitem" className="perigo" onClick={() => { setMenu(false); onApagar!() }}><I.lixo />Apagar para todos</button>}
        {!m.id.startsWith('tmp-') && !api.perfil?.suporte && <button role="menuitem" onClick={() => { onFavoritar(); setMenu(false) }}><I.estrela />{m.favorita ? 'Tirar dos favoritos' : 'Favoritar'}</button>}
        <div className="wz-menu-info"><small>{sai ? `Enviada por ${nomeDe(m.autor) ?? 'Equipe'}` : `Recebida`} · {dataEHora(m.criadoEm)}</small>{sai && <small>{({ pendente: 'Enviando…', enviada: 'Enviada', entregue: api.perfil?.suporte ? 'O cliente ainda não leu' : 'Entregue no celular do cliente', lida: 'Lida pelo cliente', falhou: 'Não enviada', recebida: '', apagada: 'Apagada para todos', editada: 'Editada' } as Record<string, string>)[m.status]}</small>}</div>
      </div>}
    </div>
    {reacoes.length > 0 && <span className="wz-reacao" title={[m.reacao && 'Reação do cliente', m.reacaoEquipe && 'Reação da equipe'].filter(Boolean).join(' · ')}>{reacoes.join('')}</span>}
    {(m.falhouAqui || (m.status === 'falhou' && m.erro)) && <div className="wz-falha"><I.alerta /><span>{m.falhouAqui ?? m.erro}</span>{m.falhouAqui && m.tipo === 'texto' && <button onClick={onRepetir}>Tentar de novo</button>}</div>}
  </div>
}

function Midia({ m, api, onAmpliar }: { m: MensagemWpp; api: WhatsAppApi; onAmpliar: (url: string) => void }) {
  const midia = m.midia as MidiaWpp
  const [url, setUrl] = useState<string | null>(midia.exemplo && midia.exemplo !== 'audio' ? midia.exemplo : null)
  const [falhou, setFalhou] = useState(!!midia.falhou)
  const pronto = !!midia.caminho || (!!midia.exemplo && midia.exemplo !== 'audio')
  useEffect(() => {
    if (url || !midia.caminho) return
    let vivo = true
    api.abrirArquivo(midia).then((u) => vivo && setUrl(u)).catch(() => vivo && setFalhou(true))
    return () => { vivo = false }
  }, [api, midia, url])

  if (m.tipo === 'imagem' || m.tipo === 'figurinha') {
    if (url) return <button className={`wz-foto ${m.tipo}`} onClick={() => onAmpliar(url)} aria-label="Ampliar foto"><img src={url} alt={midia.nome ?? 'Foto'} loading="lazy" /></button>
    return <div className="wz-foto-espera"><I.foto />{falhou ? 'Não consegui abrir a foto' : pronto ? 'Abrindo a foto…' : 'Recebendo a foto…'}</div>
  }
  if (m.tipo === 'audio') return <Audio url={url} exemplo={midia.exemplo === 'audio'} duracaoExemplo={midia.duracao} falhou={falhou} voz={midia.voz !== false} sai={m.direcao === 'saida'} />
  if (m.tipo === 'video') {
    if (url) return <span className="wz-video-caixa"><video className="wz-video" controls preload="metadata" src={url} /><button className="wz-video-ampliar" onClick={() => onAmpliar(url)} aria-label="Abrir em tela cheia" title="Abrir em tela cheia"><I.ampliar /></button></span>
    return <div className="wz-foto-espera"><I.foto />{falhou ? 'Não consegui abrir o vídeo' : 'Recebendo o vídeo…'}</div>
  }
  const ext = (midia.nome?.split('.').pop() ?? 'doc').slice(0, 4).toUpperCase()
  return <a className={`wz-doc ${url ? '' : 'espera'}`} href={url ?? undefined} download={midia.nome ?? 'arquivo'} target="_blank" rel="noreferrer" onClick={(e) => { if (!url) e.preventDefault() }}>
    <span className={`wz-doc-icone ${ext === 'PDF' ? 'pdf' : ''}`}>{ext}</span>
    <span><b>{midia.nome ?? 'Arquivo'}</b><small>{ext}{midia.tamanho ? ` · ${tamanho(midia.tamanho)}` : ''}{falhou ? ' · não consegui abrir' : ''}</small></span>
    {url && <span className="wz-doc-baixar" aria-hidden><I.baixar /></span>}
  </a>
}

/** O áudio no jeito do WhatsApp: play, onda, tempo e velocidade 1x / 1,5x / 2x. */
function Audio({ url, exemplo, duracaoExemplo, falhou, voz, sai }: { url: string | null; exemplo: boolean; duracaoExemplo?: number; falhou: boolean; voz: boolean; sai: boolean }) {
  const el = useRef<HTMLAudioElement>(null)
  const [tocando, setTocando] = useState(false)
  const [pos, setPos] = useState(0)
  const [total, setTotal] = useState(duracaoExemplo ?? 0)
  const [vel, setVel] = useState(1)
  const barras = useMemo(() => Array.from({ length: 34 }, (_, i) => 22 + Math.abs(Math.sin(i * 1.7 + (url?.length ?? 3))) * 78), [url])
  const andamento = total ? pos / total : 0
  if (!url && !exemplo) return <div className="wz-audio espera"><I.mic />{falhou ? 'Não consegui abrir o áudio' : 'Recebendo o áudio…'}</div>
  const tocar = () => {
    const a = el.current
    if (!a) { setTocando((v) => !v); return }
    if (a.paused) void a.play(); else a.pause()
  }
  return <div className={`wz-audio ${sai ? 'sai' : ''}`}>
    {url && <audio ref={el} src={url} preload="metadata" onLoadedMetadata={(e) => setTotal(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)}
      onTimeUpdate={(e) => setPos(e.currentTarget.currentTime)} onPlay={() => setTocando(true)} onPause={() => setTocando(false)} onEnded={() => { setTocando(false); setPos(0) }} />}
    {voz && <span className="wz-audio-foto" aria-hidden><I.mic /></span>}
    <button className="wz-audio-play" onClick={tocar} aria-label={tocando ? 'Pausar' : 'Tocar'} disabled={exemplo} title={exemplo ? 'Áudio de exemplo' : undefined}>{tocando ? <I.pausa /> : <I.play />}</button>
    <span className="wz-onda" onClick={(e) => { const a = el.current; if (!a || !total) return; const r = e.currentTarget.getBoundingClientRect(); a.currentTime = ((e.clientX - r.left) / r.width) * total }}>
      {barras.map((h, i) => <i key={i} className={i / barras.length < andamento ? 'on' : ''} style={{ height: `${h}%` }} />)}
    </span>
    <small>{duracao(tocando || pos ? pos : total)}</small>
    {url && <button className="wz-audio-vel" onClick={() => { const v = vel === 1 ? 1.5 : vel === 1.5 ? 2 : 1; setVel(v); if (el.current) el.current.playbackRate = v }} aria-label="Velocidade">{String(vel).replace('.', ',')}x</button>}
    {url && !exemplo && <a className="wz-audio-baixar" href={url} download="audio" target="_blank" rel="noreferrer" aria-label="Baixar o áudio" title="Baixar o áudio"><I.baixar /></a>}
  </div>
}

/* ================================================================ compositor */
function Compositor({ contato, janelaAberta, semModelos, textoNovo, extras, suporte, respostas, citando, arquivoSolto, rascunho, onRascunho, onRespostas, onSoltouUsado, onTirarCitacao, onModelo, onTexto, onArquivo, onNota }: {
  contato: ContatoWpp; janelaAberta: boolean; semModelos?: boolean; textoNovo?: { texto: string; vez: number } | null
  extras?: { localizacao?: () => void; contato?: () => void; figurinha?: () => void }
  /** suporte da plataforma: só texto e imagem, sem áudio, e "Enviar e encerrar" (Ctrl/⌘ + Enter) */
  suporte?: { encerrar: (t: string) => void }
  respostas: RespostaPronta[]; citando: MensagemWpp | null; arquivoSolto: File[] | null
  rascunho: string; onRascunho: (t: string) => void; onRespostas: () => void
  onSoltouUsado: () => void; onTirarCitacao: () => void; onModelo: () => void
  onTexto: (t: string) => void; onArquivo: (f: File, legenda: string) => void; onNota: (t: string) => Promise<void>
}) {
  const [texto, setTextoInterno] = useState(rascunho)
  // 25/11/2026: o rascunho vai para a lista só depois de uma pausa (cada letra redesenhava a conversa inteira e a lista)
  const rascunhoPendente = useRef<{ t: string; timer: ReturnType<typeof setTimeout> } | null>(null)
  const guardarRascunho = useRef(onRascunho); guardarRascunho.current = onRascunho
  const setTexto = (t: string) => {
    setTextoInterno(t)
    if (rascunhoPendente.current) clearTimeout(rascunhoPendente.current.timer)
    rascunhoPendente.current = { t, timer: setTimeout(() => { rascunhoPendente.current = null; guardarRascunho.current(t) }, 500) }
  }
  useEffect(() => () => { const r = rascunhoPendente.current; if (r) { clearTimeout(r.timer); guardarRascunho.current(r.t) } }, [])
  const [nota, setNota] = useState(!janelaAberta)
  const [arquivos, setArquivos] = useState<File[]>([])
  const arquivo = arquivos[0] ?? null
  const [previa, setPrevia] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [sel, setSel] = useState(0)
  const [painel, setPainel] = useState<'emoji' | 'mais' | null>(null)
  const [mostrarTravada, setMostrarTravada] = useState(!janelaAberta)
  const [gravando, setGravando] = useState<{ inicio: number; rec: MediaRecorder; partes: Blob[]; mime: string } | null>(null)
  const [, setTique] = useState(0)
  const campo = useRef<HTMLTextAreaElement>(null)
  const seletor = useRef<HTMLInputElement>(null)
  const seletorFoto = useRef<HTMLInputElement>(null)

  useEffect(() => { if (arquivoSolto) { escolher(arquivoSolto); onSoltouUsado() } }, [arquivoSolto]) // eslint-disable-line react-hooks/exhaustive-deps
  // "Sugerir resposta": o texto entra na caixa para revisar antes de enviar
  useEffect(() => { if (textoNovo?.texto) { setNota(false); setTexto(textoNovo.texto); setTimeout(() => { const el = campo.current; if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length) } }, 0) } }, [textoNovo?.vez]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const el = campo.current; if (!el) return; el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight, 148)}px` }, [texto])
  useEffect(() => { if (citando) { setNota(false); campo.current?.focus() } }, [citando])
  useEffect(() => { if (!janelaAberta) setNota(true); else setMostrarTravada(false) }, [janelaAberta])
  useEffect(() => { if (!gravando) return; const t = setInterval(() => setTique((n) => n + 1), 250); return () => clearInterval(t) }, [gravando])
  useEffect(() => () => { if (previa) URL.revokeObjectURL(previa) }, [previa])

  const atalho = /^\/(\S*)$/.exec(texto)?.[1]
  const sugestoes = atalho !== undefined && !nota ? respostas.filter((r) => r.atalho.startsWith(atalho.toLowerCase()) || r.titulo.toLowerCase().includes(atalho.toLowerCase())).slice(0, 6) : []
  const mimeDeVoz = useMemo(() => {
    if (suporte || typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) return null
    // o WhatsApp só aceita áudio em OGG (Opus) ou MP4/AAC; webm não passa
    return ['audio/ogg;codecs=opus', 'audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/aac'].find((t) => MediaRecorder.isTypeSupported(t)) ?? null
  }, [])

  function escolher(lista: File | File[]) {
    if (!janelaAberta) { setErro('Com a janela de 24 horas fechada, só dá para mandar modelo aprovado.'); return }
    const fs = (Array.isArray(lista) ? lista : [lista]).slice(0, 10)
    // o chat do cliente só mostra imagem: o resto nem sai daqui
    const conferir = (f: File) => (suporte && !f.type.startsWith('image/') ? 'Pelo chat do suporte dá para mandar só imagem (print ou foto).' : conferirArquivo(f))
    const ruins = fs.map((f) => conferir(f)).filter(Boolean)
    const bons = fs.filter((f) => !conferir(f))
    setErro(ruins[0] ? `${ruins[0]}${bons.length ? ` Os outros ${bons.length} vão normalmente.` : ''}` : null)
    if (!bons.length) return
    setArquivos(bons); setNota(false); setPrevia(bons[0].type.startsWith('image/') ? URL.createObjectURL(bons[0]) : null); setPainel(null); campo.current?.focus()
  }
  async function mandar() {
    const t = texto.trim()
    if (nota) { if (!t) return; setTexto(''); await onNota(t).catch((e) => setErro((e as Error).message)); return }
    if (arquivos.length) { arquivos.forEach((f, i) => onArquivo(f, i === 0 ? t : '')); setArquivos([]); setPrevia(null); setTexto(''); return }
    if (!t) return
    onTexto(t); setTexto('')
  }
  function mandarEEncerrar() {
    const t = texto.trim()
    if (!suporte || nota || arquivos.length || !t) return
    suporte.encerrar(t); setTexto('')
  }
  async function gravar() {
    if (!mimeDeVoz) return
    setErro(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const rec = new MediaRecorder(stream, { mimeType: mimeDeVoz })
      const partes: Blob[] = []
      rec.ondataavailable = (e) => { if (e.data.size) partes.push(e.data) }
      rec.start(250)
      setGravando({ inicio: Date.now(), rec, partes, mime: mimeDeVoz })
    } catch { setErro('Não consegui usar o microfone. Libere o microfone para este site no navegador.') }
  }
  function pararGravacao(enviar: boolean) {
    const g = gravando
    if (!g) return
    g.rec.onstop = () => {
      g.rec.stream.getTracks().forEach((t) => t.stop())
      if (!enviar || Date.now() - g.inicio < 800) return
      const tipo = g.mime.split(';')[0]
      const ext = tipo === 'audio/ogg' ? 'ogg' : 'm4a'
      onArquivo(new File([new Blob(g.partes, { type: g.mime })], `audio-gravado-${Date.now()}.${ext}`, { type: tipo }), '')
    }
    g.rec.stop()
    setGravando(null)
  }

  if (!janelaAberta && mostrarTravada) {
    const esperando = contato.ultimaDirecao === 'saida'
    return <footer className="wz-compor travado">
      <div className="wz-travado">
        <span className="wz-travado-icone">{esperando ? <I.relogio /> : <I.cadeado />}</span>
        {esperando
          ? <div><b>Mensagem enviada · esperando o cliente responder</b><small>Assim que ele responder, a conversa fica livre por 24 horas e você escreve normalmente. Até lá, só outro modelo aprovado.</small></div>
          : <div><b>{contato.ultimaEntradaEm ? 'Faz mais de 24 horas que o cliente não responde' : 'Este cliente ainda não mandou mensagem'}</b><small>Pela regra do WhatsApp, para falar com ele agora só dá para mandar um modelo aprovado. Quando ele responder, a conversa fica livre de novo.</small></div>}
        <div className="wz-travado-acoes"><button className={`wz-btn ${esperando ? '' : 'ouro'}`} onClick={onModelo}>{esperando ? 'Outro modelo' : 'Escolher modelo'}</button><button className="wz-btn" onClick={() => { setMostrarTravada(false); setNota(true); setTimeout(() => campo.current?.focus(), 0) }}>Escrever nota interna</button></div>
      </div>
    </footer>
  }

  if (gravando) {
    const s = (Date.now() - gravando.inicio) / 1000
    return <footer className="wz-compor gravando">
      <button className="wz-icone-btn perigo" onClick={() => pararGravacao(false)} aria-label="Descartar o áudio" title="Descartar"><I.lixo /></button>
      <span className="wz-gravando"><i />{duracao(s)}<span className="wz-gravando-onda">{Array.from({ length: 28 }, (_, i) => <em key={i} style={{ animationDelay: `${(i % 7) * 0.09}s` }} />)}</span></span>
      <button className="wz-enviar" onClick={() => pararGravacao(true)} aria-label="Enviar o áudio" title="Enviar"><I.enviar /></button>
    </footer>
  }

  return <footer className={`wz-compor ${nota ? 'nota' : ''}`}>
    {nota && <div className="wz-modo-nota"><I.nota /><b>Nota interna</b><span>só a equipe vê, o cliente não recebe</span>{janelaAberta && <button onClick={() => setNota(false)}>Voltar a mensagem</button>}</div>}
    {citando && !nota && <div className="wz-citando"><div><b>{citando.direcao === 'entrada' ? nomeDoContato(contato) : 'Você'}</b><span>{citando.texto || rotuloDoTipo(citando.tipo)}</span></div><button onClick={onTirarCitacao} aria-label="Tirar a citação"><I.x /></button></div>}
    {arquivo && <div className="wz-anexo">
      {previa ? <img src={previa} alt="" /> : <span className="wz-doc-icone">{(arquivo.name.split('.').pop() ?? '').slice(0, 4).toUpperCase()}</span>}
      <div><b>{arquivos.length > 1 ? `${arquivos.length} arquivos` : arquivo.name}</b><small>{arquivos.length > 1 ? `${arquivos.map((f) => f.name).slice(0, 3).join(', ')}${arquivos.length > 3 ? '…' : ''} · a legenda vai na primeira` : `${tamanho(arquivo.size)} · escreva uma legenda, se quiser`}</small></div>
      <button onClick={() => { setArquivos([]); setPrevia(null) }} aria-label="Tirar os anexos"><I.x /></button>
    </div>}
    {erro && <div className="wz-compor-erro" role="alert"><I.alerta />{erro}<button onClick={() => setErro(null)} aria-label="Fechar aviso"><I.x /></button></div>}
    {sugestoes.length > 0 && <div className="wz-sugestoes" role="listbox" aria-label="Respostas prontas">
      <div className="wz-sugestoes-topo"><span>Respostas prontas</span><button onClick={onRespostas}>Gerenciar</button></div>
      {sugestoes.map((r, i) => <button key={r.id} role="option" aria-selected={i === sel} className={i === sel ? 'on' : ''} onMouseEnter={() => setSel(i)} onClick={() => { setTexto(comNome(r.texto, contato.nome)); setSel(0); campo.current?.focus() }}><b>/{r.atalho}</b><span>{r.titulo}</span><small>{r.texto}</small></button>)}
    </div>}
    {painel === 'emoji' && <div className="wz-emojis" role="dialog" aria-label="Emojis">
      {EMOJIS.map((g) => <div key={g.nome}><span>{g.nome}</span><div>{g.lista.map((e) => <button key={e} onClick={() => { const el = campo.current; const a = el?.selectionStart ?? texto.length, b = el?.selectionEnd ?? texto.length; setTexto(texto.slice(0, a) + e + texto.slice(b)); requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(a + e.length, a + e.length) }) }}>{e}</button>)}</div></div>)}
    </div>}
    {painel === 'mais' && <div className="wz-menu wz-menu-mais" role="menu">
      <button role="menuitem" disabled={!janelaAberta} onClick={() => seletorFoto.current?.click()}><span className="roxo"><I.foto /></span>{suporte ? 'Imagem ou print' : 'Fotos e vídeos'}</button>
      {!suporte && <button role="menuitem" disabled={!janelaAberta} onClick={() => seletor.current?.click()}><span className="azul"><I.doc /></span>Documento</button>}
      {extras?.figurinha && <button role="menuitem" onClick={() => { setPainel(null); extras.figurinha!() }}><span className="verde"><I.emoji /></span>Figurinha</button>}
      {extras?.localizacao && <button role="menuitem" onClick={() => { setPainel(null); extras.localizacao!() }}><span className="verde"><I.local /></span>Localização</button>}
      {extras?.contato && <button role="menuitem" onClick={() => { setPainel(null); extras.contato!() }}><span className="azul"><I.pessoa /></span>Contato</button>}
      <button role="menuitem" onClick={() => { setPainel(null); setTexto('/'); campo.current?.focus() }}><span className="verde"><I.raio /></span>Resposta pronta</button>
      {!semModelos && <button role="menuitem" onClick={() => { setPainel(null); onModelo() }}><span className="ouro"><I.modelo /></span>Modelo aprovado</button>}
      <button role="menuitem" onClick={() => { setPainel(null); setNota(true); campo.current?.focus() }}><span className="amarelo"><I.nota /></span>Nota interna</button>
      {suporte && contato.situacao === 'aberta' && <button role="menuitem" disabled={!texto.trim() || nota || !!arquivos.length} onClick={() => { setPainel(null); mandarEEncerrar() }}><span className="verde"><I.certo /></span>Enviar e encerrar</button>}
    </div>}
    <div className="wz-compor-linha">
      <button className={`wz-icone-btn ${painel === 'emoji' ? 'on' : ''}`} onClick={() => setPainel((v) => (v === 'emoji' ? null : 'emoji'))} aria-label="Emojis" title="Emojis"><I.emoji /></button>
      <button className={`wz-icone-btn mais ${painel === 'mais' ? 'on' : ''}`} onClick={() => setPainel((v) => (v === 'mais' ? null : 'mais'))} aria-label="Anexar e mais" title="Anexar e mais"><I.nova /></button>
      <input ref={seletor} type="file" hidden multiple accept="application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,audio/*" onChange={(e) => { const f = [...(e.target.files ?? [])]; if (f.length) escolher(f); e.target.value = '' }} />
      <input ref={seletorFoto} type="file" hidden multiple accept={suporte ? 'image/*' : 'image/*,video/mp4,video/3gpp'} onChange={(e) => { const f = [...(e.target.files ?? [])]; if (f.length) escolher(f); e.target.value = '' }} />
      <textarea ref={campo} rows={1} value={texto} onChange={(e) => { setTexto(e.target.value); setSel(0) }} onFocus={() => setPainel((v) => (v === 'mais' ? null : v))}
        placeholder={nota ? 'Escreva a nota para a equipe' : arquivo ? 'Legenda (opcional)' : suporte ? `Mensagem para ${(contato.nome ?? '').split(/\s+/)[0] || 'o cliente'}` : 'Digite uma mensagem'}
        aria-label={nota ? 'Nota interna' : 'Mensagem'}
        onPaste={(e) => { const f = [...(e.clipboardData.files ?? [])]; if (f.length && !nota) { e.preventDefault(); escolher(f) } }}
        onKeyDown={(e) => {
          if (sugestoes.length) {
            if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => (s + 1) % sugestoes.length); return }
            if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => (s - 1 + sugestoes.length) % sugestoes.length); return }
            if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); setTexto(comNome(sugestoes[sel].texto, contato.nome)); setSel(0); return }
            if (e.key === 'Escape') { setTexto(''); return }
          }
          if (e.key === 'Escape') setPainel(null)
          if (e.key === 'Enter' && suporte && (e.metaKey || e.ctrlKey) && !nota && !arquivos.length && contato.situacao === 'aberta') { e.preventDefault(); mandarEEncerrar(); return }
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void mandar() }
        }} />
      {texto.trim() || arquivos.length || nota || !mimeDeVoz || !janelaAberta
        ? <button className={`wz-enviar ${nota ? 'nota' : ''}`} onClick={() => void mandar()} disabled={!texto.trim() && !arquivos.length} aria-label={nota ? 'Salvar nota' : 'Enviar'} title={nota ? 'Salvar nota' : 'Enviar'}><I.enviar /></button>
        : <button className="wz-enviar mic" onClick={() => void gravar()} aria-label="Gravar áudio" title="Gravar áudio"><I.mic /></button>}
    </div>
  </footer>
}

/* ================================================================ dados do contato */
function DadosDoContato({ api, contato, equipe, mensagens, nomeDe, onFechar, onMudar, onAbrirMidia, onMostrar, onAbrirCliente, onPrioridade, onAbrirOutra, onEmailTrocado }: {
  api: WhatsAppApi; contato: ContatoWpp; equipe: PessoaDaEquipe[]; mensagens: MensagemWpp[]; nomeDe: (id: string | null) => string | null
  onFechar: () => void; onMudar: (c: Parameters<WhatsAppApi['mudarContato']>[1]) => void
  onAbrirMidia: (m: MensagemWpp, itens: MensagemWpp[]) => void; onMostrar: (m: MensagemWpp) => void; onAbrirCliente?: (userId: string) => void
  /** suporte */
  onPrioridade?: (p: Prioridade) => void; onAbrirOutra?: (c: ContatoWpp) => void; onEmailTrocado?: (email: string) => void
}) {
  const [editandoNome, setEditandoNome] = useState(false)
  const [novoNome, setNovoNome] = useState(contato.nome ?? '')
  const [ficha, setFicha] = useState<FichaWpp | null | undefined>(undefined)
  const [arquivos, setArquivos] = useState<ArquivosDoContato | null>(null)
  const [galeria, setGaleria] = useState<'midia' | 'docs' | 'links' | null>(null)
  const [etiqueta, setEtiqueta] = useState('')
  useEffect(() => { let vivo = true; void api.ficha(contato.id).then((f) => vivo && setFicha(f)).catch(() => vivo && setFicha(null)); return () => { vivo = false } }, [api, contato.id, contato.userId, contato.leadId])
  // os arquivos vêm do banco (a conversa inteira, não só o que está carregado na tela) e
  // atualizam quando chega mensagem nova
  const qtd = mensagens.filter((m) => !m.enviando).length + mensagens.filter((m) => m.favorita).length * 1000
  useEffect(() => { let vivo = true; void api.arquivos(contato.id).then((a) => vivo && setArquivos(a)).catch(() => vivo && setArquivos({ midias: [], docs: [], links: [], notas: [], favoritas: [] })); return () => { vivo = false } }, [api, contato.id, qtd])
  const k = ficha?.cliente, l = ficha?.lead
  const j = api.perfil?.semJanela ? JANELA_LIVRE : janela(contato)
  const addEtiqueta = () => {
    const t = etiqueta.trim().replace(/\s+/g, ' ')
    if (!t || contato.etiquetas.includes(t)) { setEtiqueta(''); return }
    onMudar({ etiquetas: [...contato.etiquetas, t].slice(0, 8) }); setEtiqueta('')
  }
  const midias = arquivos?.midias ?? [], docs = arquivos?.docs ?? [], links = arquivos?.links ?? [], notas = arquivos?.notas ?? [], favoritas = arquivos?.favoritas ?? []
  return <aside className="wz-dados" aria-label="Dados do contato">
    <header><button className="wz-icone-btn" onClick={onFechar} aria-label="Fechar"><I.x /></button><b>{api.fichaCompleta ? 'Ficha do cliente' : 'Dados do contato'}</b></header>
    <div className={`wz-dados-rolagem ${api.fichaCompleta ? 'com-ficha' : ''}`}>
      {api.fichaCompleta ? <FichaDoCliente api={api} contato={contato} onAbrirCliente={onAbrirCliente} /> : <section className="wz-dados-quem">
        <Avatar nome={nomeDoContato(contato)} grande />
        {editandoNome
          ? <form className="wz-dados-nome" onSubmit={(e) => { e.preventDefault(); onMudar({ nome: novoNome.trim() || null }); setEditandoNome(false) }}>
              <input autoFocus value={novoNome} onChange={(e) => setNovoNome(e.target.value)} maxLength={60} placeholder="Nome do contato" aria-label="Nome do contato" onKeyDown={(e) => { if (e.key === 'Escape') setEditandoNome(false) }} />
              <button className="wz-icone-btn" type="submit" aria-label="Salvar o nome"><I.certo /></button>
            </form>
          : <b className="wz-dados-nome-ver">{contato.nome || k?.nome || l?.nome || nomeDoContato(contato)}<button className="wz-icone-btn" onClick={() => { setNovoNome(contato.nome || k?.nome || l?.nome || ''); setEditandoNome(true) }} aria-label="Editar o nome" title="Editar o nome"><I.lapis /></button></b>}
        <span>{telefoneBonito(contato.waId)}</span>
        {contato.nome && (k?.nome || l?.nome) && contato.nome !== (k?.nome || l?.nome) && <small>No WhatsApp: ~{contato.nome}</small>}
        <div className="wz-dados-atalhos">
          <button onClick={() => void navigator.clipboard?.writeText(telefoneBonito(contato.waId))}><I.copiar /><span>Copiar</span></button>
          <button onClick={() => onMudar({ fixada: !contato.fixada })} className={contato.fixada ? 'on' : ''}><I.alfinete /><span>{contato.fixada ? 'Fixada' : 'Fixar'}</span></button>
          <button onClick={() => onMudar({ situacao: contato.situacao === 'aberta' ? 'resolvida' : 'aberta' })}><I.certo /><span>{contato.situacao === 'aberta' ? 'Resolver' : 'Reabrir'}</span></button>
        </div>
      </section>}

      {contato.suporte && api.suporte && <NesteAtendimento api={api} contato={contato} onPrioridade={onPrioridade} onAbrirOutra={onAbrirOutra} onEmailTrocado={onEmailTrocado} />}

      {arquivos === null
        ? <section className="wz-dados-bloco"><span className="wz-dados-titulo">Mídia, links e docs</span><div className="wz-faixa-midias-tira">{[0, 1, 2].map((i) => <span key={i} className="wz-mini grande esqueleto" />)}</div></section>
        : <FaixaDeMidias api={api} midias={midias} docs={docs} links={links} onAbrirGaleria={setGaleria} onAbrir={(m) => onAbrirMidia(m, midias)} />}

      {!api.fichaCompleta && <section className="wz-dados-bloco">
        <span className="wz-dados-titulo">Na plataforma</span>
        {ficha === undefined && <div className="wz-carregando pequeno"><i />Procurando o cadastro…</div>}
        {ficha?.extras && ficha.extras.length > 0 && <dl className="wz-dados-extras">
          {ficha.extras.map((x) => <div key={x.rotulo}><dt>{x.rotulo}</dt><dd className={x.tom ?? ''}>{x.valor}</dd></div>)}
        </dl>}
        {k && <dl>
          <div><dt>Subplano</dt><dd><span className={`wz-subplano ${k.subplano ?? 'gold'}`}>{(k.subplano ?? 'gold').replace(/^./, (x) => x.toUpperCase())}</span></dd></div>
          {k.parceiro && <div><dt>Veio de</dt><dd>/{k.parceiro}</dd></div>}
          {k.email && <div><dt>E-mail</dt><dd className="quebra">{k.email}</dd></div>}
          {k.status && <div><dt>Acesso</dt><dd>{k.status.replace(/^./, (x) => x.toUpperCase())}</dd></div>}
          {k.criadoEm && <div><dt>Cadastro</dt><dd>{dataCurta(k.criadoEm)}</dd></div>}
          {k.vistoEm && <div><dt>Último acesso</dt><dd>{haQuanto(k.vistoEm)}</dd></div>}
          {(k.cidade || k.uf) && <div><dt>Cidade</dt><dd>{[k.cidade, k.uf].filter(Boolean).join(' · ')}</dd></div>}
        </dl>}
        {!k && l && <dl>
          <div><dt>Situação</dt><dd>Lead, sem conta ainda</dd></div>
          {l.parceiro && <div><dt>Veio de</dt><dd>/{l.parceiro}</dd></div>}
          {l.temperatura && <div><dt>Temperatura</dt><dd>{l.temperatura.replace(/^./, (x) => x.toUpperCase())}</dd></div>}
          {l.campanha && <div><dt>Campanha</dt><dd className="quebra">{l.campanha}</dd></div>}
          <div><dt>Aceitou receber</dt><dd className={l.consentiu ? 'ok' : 'alerta'}>{l.consentiu ? 'Sim' : 'Não informado'}</dd></div>
          {l.criadoEm && <div><dt>Cadastro</dt><dd>{dataCurta(l.criadoEm)}</dd></div>}
        </dl>}
        {ficha !== undefined && !k && !l && <small className="wz-dados-dica">Não achamos um cadastro nem um lead com este número. Pode ser alguém que ainda não se cadastrou, ou que usou outro telefone.</small>}
        <div className="wz-dados-links">
          {k && onAbrirCliente && <button className="wz-btn" onClick={() => onAbrirCliente(k.userId)}><I.pessoa />Abrir ficha completa</button>}
          {k?.email && <button className="wz-link" onClick={() => void navigator.clipboard?.writeText(k.email!)}>Copiar e-mail</button>}
        </div>
      </section>}

      <section className="wz-dados-bloco">
        <span className="wz-dados-titulo">Atendimento</span>
        <dl>
          {contato.suporte
            ? <div><dt>Situação</dt><dd className={contato.suporte.status === 'aberta' ? 'alerta' : 'ok'}>{STATUS[contato.suporte.status]}</dd></div>
            : api.perfil?.assessor
            ? <div><dt>Assessor</dt><dd className={contato.iaPausada ? 'alerta' : 'ok'}>{contato.iaPausada ? 'Pausado · com a equipe' : 'Respondendo'}</dd></div>
            : <div><dt>Janela</dt><dd className={j.aberta ? 'ok' : 'alerta'}>{j.aberta ? textoDaJanela(j.restaMs).replace(/^./, (x) => x.toUpperCase()) : 'Fechada · só modelo'}</dd></div>}
          <div><dt>Responsável</dt><dd>
            <select className="wz-select-mini" value={contato.responsavel ?? ''} onChange={(e) => onMudar({ responsavel: e.target.value || null })} aria-label="Responsável">
              <option value="">Ninguém</option>{equipe.map((x) => <option key={x.id} value={x.id}>{x.id === api.euId ? 'Você' : x.nome}</option>)}
            </select></dd></div>
          {!contato.suporte && <div><dt>Situação</dt><dd>{contato.situacao === 'aberta' ? 'Em atendimento' : 'Resolvida'}</dd></div>}
          <div><dt>{contato.suporte ? 'Aberta em' : 'Primeiro contato'}</dt><dd>{contato.suporte ? dataEHora(contato.criadoEm) : dataCurta(contato.criadoEm)}</dd></div>
        </dl>
        <span className="wz-dados-titulo">Etiquetas</span>
        <div className="wz-etiquetas">
          {contato.etiquetas.map((e) => <span key={e} style={{ ['--cor' as string]: corDaEtiqueta(e) }}><i />{e}<button onClick={() => onMudar({ etiquetas: contato.etiquetas.filter((x) => x !== e) })} aria-label={`Tirar ${e}`}><I.x /></button></span>)}
          <input value={etiqueta} onChange={(e) => setEtiqueta(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addEtiqueta() } }} onBlur={addEtiqueta} placeholder="+ Etiqueta" aria-label="Nova etiqueta" maxLength={24} />
        </div>
      </section>

      {favoritas.length > 0 && <section className="wz-dados-bloco">
        <span className="wz-dados-titulo">Mensagens favoritas <b className="wz-n">{favoritas.length}</b></span>
        <div className="wz-favoritas">{favoritas.slice(0, 5).map((m) => <button key={m.id} onClick={() => onMostrar(m)} title="Mostrar na conversa">
          <I.estrela /><span><p>{m.texto || rotuloDoTipo(m.tipo)}</p><small>{m.direcao === 'entrada' ? nomeDoContato(contato) : m.direcao === 'nota' ? 'Nota interna' : (nomeDe(m.autor) ?? 'Equipe')} · {dataCurta(m.criadoEm)}</small></span>
        </button>)}</div>
      </section>}

      <NotasDoContato notas={notas} nomeDe={nomeDe} onMostrar={onMostrar} />

      <section className="wz-dados-bloco wz-dados-rodape">
        <div><I.cadeado /><span><b>Conversa protegida</b><small>{contato.suporte ? 'As mensagens são do chat de suporte da plataforma. Só a equipe vê esta conversa e as notas internas.' : 'As mensagens chegam pelo WhatsApp oficial da Meta. Só o administrador geral e o dono do número veem esta conversa.'}</small></span></div>
      </section>
    </div>
    {galeria && <GaleriaDoContato api={api} contato={contato} abaInicial={galeria} midias={midias} docs={docs} links={links} carregando={arquivos === null}
      onVoltar={() => setGaleria(null)} onAbrir={(m) => onAbrirMidia(m, midias)} onMostrar={onMostrar} />}
  </aside>
}

/** Suporte: o que a pessoa escolheu antes de escrever (a equipe não precisa perguntar o básico). */
function TriagemDoCliente({ t }: { t: NonNullable<NonNullable<ContatoWpp['suporte']>['triagem']> }) {
  const vistas = t.faqVistas.map((id) => PERGUNTAS.find((p) => p.id === id)?.pergunta).filter(Boolean)
  return <div className="wz-triagem">
    <span className="wz-rot">Triagem do cliente</span>
    <b>{t.rotulo}{t.alta && <i>Prioridade alta</i>}</b>
    {t.respostas.length > 0 && <dl>{t.respostas.map((r, n) => <div key={n}><dt>{r.pergunta}</dt><dd>{r.resposta}</dd></div>)}</dl>}
    {vistas.length > 0 && <small>Leu na Ajuda e não resolveu: {vistas.join(' · ')}</small>}
  </div>
}

/** Suporte: o bloco "Neste atendimento" da ficha (onde escreveu, prioridade, trocar o e-mail, outras conversas). */
function NesteAtendimento({ api, contato, onPrioridade, onAbrirOutra, onEmailTrocado }: {
  api: WhatsAppApi; contato: ContatoWpp; onPrioridade?: (p: Prioridade) => void; onAbrirOutra?: (c: ContatoWpp) => void; onEmailTrocado?: (email: string) => void
}) {
  const s = contato.suporte!
  const [outras, setOutras] = useState<ContatoWpp[] | null>(null)
  const [novoEmail, setNovoEmail] = useState<string | null>(null)
  const [trocando, setTrocando] = useState(false)
  const [aviso, setAviso] = useState<{ tom: 'ok' | 'erro'; texto: string } | null>(null)
  useEffect(() => { let vivo = true; void api.suporte!.historico(contato.id).then((l) => vivo && setOutras(l)).catch(() => vivo && setOutras([])); return () => { vivo = false } }, [api, contato.id])
  const valido = !!novoEmail && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(novoEmail.trim())
  async function trocar() {
    if (!valido || trocando) return
    setTrocando(true); setAviso(null)
    try {
      const email = await api.suporte!.trocarEmail(contato.id, novoEmail!.trim())
      setNovoEmail(null); onEmailTrocado?.(email)
      setAviso({ tom: 'ok', texto: `Pronto: o e-mail de acesso agora é ${email}. A senha continua a mesma. Ficou uma nota interna na conversa.` })
    } catch (e) { setAviso({ tom: 'erro', texto: (e as Error).message }) } finally { setTrocando(false) }
  }
  return <section className="wz-dados-bloco wz-neste">
    <span className="wz-dados-titulo">Neste atendimento</span>
    <dl>
      {s.assunto && <div><dt>Assunto</dt><dd className="quebra">{s.assunto}</dd></div>}
      <div><dt>Onde escreveu</dt><dd className="quebra">{s.onde || '—'}</dd></div>
      {onPrioridade && <div><dt>Prioridade</dt><dd>
        <select className={`wz-select-mini p-${s.prioridade}`} value={s.prioridade} onChange={(e) => onPrioridade(e.target.value as Prioridade)} aria-label="Prioridade">
          {(Object.keys(PRIORIDADES) as Prioridade[]).map((x) => <option key={x} value={x}>{PRIORIDADES[x]}</option>)}
        </select></dd></div>}
      {s.email && <div><dt>E-mail de acesso</dt><dd className="quebra">{s.email}</dd></div>}
    </dl>
    {novoEmail === null
      ? <button className="wz-btn" onClick={() => { setNovoEmail(''); setAviso(null) }}>Trocar o e-mail de acesso</button>
      : <div className="wz-trocar-email">
          <input type="email" autoFocus value={novoEmail} onChange={(e) => setNovoEmail(e.target.value)} placeholder="novo@email.com" aria-label="Novo e-mail de acesso"
            onKeyDown={(e) => { if (e.key === 'Enter') void trocar(); if (e.key === 'Escape') setNovoEmail(null) }} />
          <small>Confira com o cliente antes. A troca vale na hora; a senha continua a mesma.</small>
          <div><button className="wz-btn" onClick={() => setNovoEmail(null)}>Cancelar</button><button className="wz-btn ouro" disabled={!valido || trocando} onClick={() => void trocar()}>{trocando ? 'Trocando…' : 'Confirmar'}</button></div>
        </div>}
    {aviso && <p className={`wz-neste-aviso ${aviso.tom}`} role={aviso.tom === 'erro' ? 'alert' : 'status'}>{aviso.texto}</p>}
    <span className="wz-dados-titulo">Outras conversas {outras && outras.length > 0 && <b className="wz-n">{outras.length}</b>}</span>
    {outras === null ? <div className="wz-carregando pequeno"><i />Procurando…</div>
      : outras.length === 0 ? <small className="wz-dados-dica">Primeira conversa desta pessoa com o suporte.</small>
      : <div className="wz-outras">{outras.slice(0, 6).map((o) => <button key={o.id} onClick={() => onAbrirOutra?.(o)}>
          <b>{o.suporte?.assunto || o.ultimaTexto || 'Conversa'}</b>
          <small>{dataCurta(o.criadoEm)} · {o.suporte ? STATUS[o.suporte.status] : ''}{o.suporte?.avaliacao ? ` · ${o.suporte.avaliacao} ★` : ''}</small>
        </button>)}</div>}
  </section>
}

/* ================================================================ peças */
/** O pedaço da mensagem em volta do termo buscado (para a lista de resultados). */
function trechoAoRedor(texto: string, termo: string): string {
  const i = texto.toLowerCase().indexOf(termo.toLowerCase())
  if (i < 0 || texto.length <= 90) return texto
  const ini = Math.max(0, i - 30)
  return `${ini > 0 ? '…' : ''}${texto.slice(ini, ini + 90)}${ini + 90 < texto.length ? '…' : ''}`
}
const TONS = ['#00A884', '#53BDEB', '#B78D39', '#9C6B9E', '#C2724F', '#5B7FA6', '#3E8E7E']
/** A foto do contato (Assessor: a do WhatsApp; sem ela, a da plataforma), pedida uma vez por aba e no máximo 4 por vez. */
const fotosGuardadas = new Map<string, Promise<string | null>>()
let fotosPedindo = 0
const filaDeFotos: Array<() => void> = []
function pedirFoto(api: WhatsAppApi, id: string): Promise<string | null> {
  let p = fotosGuardadas.get(id)
  if (p) return p
  p = new Promise<string | null>((ok) => {
    const ir = () => { fotosPedindo++; api.fotoDoContato!(id).catch(() => null).then((u) => { ok(u); fotosPedindo--; filaDeFotos.shift()?.() }) }
    if (fotosPedindo < 4) ir(); else filaDeFotos.push(ir)
  })
  fotosGuardadas.set(id, p)
  return p
}
function AvatarDoContato({ api, contato, grande }: { api: WhatsAppApi; contato: ContatoWpp; grande?: boolean }) {
  const [url, setUrl] = useState<string | null>(null)
  const [falhou, setFalhou] = useState(false)
  useEffect(() => {
    if (!api.fotoDoContato) return
    let vivo = true
    void pedirFoto(api, contato.id).then((u) => vivo && setUrl(u))
    return () => { vivo = false }
  }, [api, contato.id])
  if (url && !falhou) return <span className={`wz-avatar foto ${grande ? 'grande' : ''}`} aria-hidden><img src={url} alt="" loading="lazy" onError={() => setFalhou(true)} /></span>
  return <Avatar nome={nomeDoContato(contato)} grande={grande} />
}
function Avatar({ nome, grande }: { nome: string; grande?: boolean }) {
  let h = 0; for (const ch of nome) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  const iniciais = nome.replace(/^\+/, '').split(/\s+/).filter((p) => /\p{L}/u.test(p)).slice(0, 2).map((p) => p[0].toUpperCase()).join('')
  return <span className={`wz-avatar ${grande ? 'grande' : ''}`} style={{ ['--tom' as string]: TONS[h % TONS.length] }} aria-hidden>{iniciais || <I.pessoa />}</span>
}
function Tique({ status, pequeno }: { status: MensagemWpp['status']; pequeno?: boolean }) {
  const cls = `wz-tique ${status} ${pequeno ? 'pequeno' : ''}`
  if (status === 'pendente') return <svg className={cls} viewBox="0 0 16 16" aria-label="Enviando"><path d="M8 4.5v3.7l2.2 1.4M8 1.8a6.2 6.2 0 1 1 0 12.4A6.2 6.2 0 0 1 8 1.8z" /></svg>
  if (status === 'falhou') return <svg className={cls} viewBox="0 0 16 16" aria-label="Não enviada"><path d="M8 4.8v4M8 11.2v.2M8 1.8a6.2 6.2 0 1 1 0 12.4A6.2 6.2 0 0 1 8 1.8z" /></svg>
  if (status === 'enviada') return <svg className={cls} viewBox="0 0 16 16" aria-label="Enviada"><path d="M3 8.6l2.8 2.7L13 4.4" /></svg>
  return <svg className={cls} viewBox="0 0 18 16" aria-label={status === 'lida' ? 'Lida' : 'Entregue'}><path d="M1.6 8.6l2.8 2.7L11.6 4.4M7.6 11.3L15 4.4" /></svg>
}
function ListaCarregando() { return <>{Array.from({ length: 7 }, (_, i) => <div key={i} className="wz-item esqueleto"><span className="wz-item-corpo"><span className="wz-avatar" /><span className="wz-item-meio"><i /><i /></span></span></div>)}</> }

/** Os ícones de traço da central (24x24). */
const icone = (d: string, cheio = false) => function Ic({ title }: { title?: string }) {
  return <svg viewBox="0 0 24 24" className={cheio ? 'cheio' : undefined} aria-hidden={!title} role={title ? 'img' : undefined}>{title && <title>{title}</title>}<path d={d} /></svg>
}
const I = {
  whats: icone('M4.2 19.8l1.2-3.9A8.2 8.2 0 1 1 8.4 18.7zM9.2 8.4c.2-.5.9-.6 1.2-.1l.8 1.4c.2.3.1.7-.2.9l-.5.4c.5 1.1 1.3 1.9 2.4 2.4l.4-.5c.2-.3.6-.4.9-.2l1.4.8c.5.3.4 1-.1 1.2-2.9 1.3-7.6-3.4-6.3-6.3z'),
  lupa: icone('M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM15.5 15.5 20 20'),
  nova: icone('M12 5v14M5 12h14'),
  raio: icone('M13 3L5 13.5h6L10 21l8-10.5h-6z'),
  x: icone('M6 6l12 12M18 6L6 18'),
  seta: icone('M7 10l5 5 5-5'),
  voltar: icone('M15 5l-7 7 7 7'),
  mais: icone('M12 5.5v.01M12 12v.01M12 18.5v.01'),
  pessoa: icone('M12 12a3.6 3.6 0 1 0 0-7.2 3.6 3.6 0 0 0 0 7.2zM5 20a7 7 0 0 1 14 0'),
  certo: icone('M5 12.5l4.2 4.2L19 7'),
  alfinete: icone('M14.5 4l5.5 5.5-2.2.6-3.4 3.4.3 3.6-1.5 1.5-3.4-3.4L5 20l-1-1 4.8-4.8-3.4-3.4 1.5-1.5 3.6.3 3.4-3.4z'),
  balao: icone('M4 5h16v11H9l-5 4z'),
  relogio: icone('M12 7v5l3 2M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18z'),
  cadeado: icone('M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z'),
  modelo: icone('M5 4h14v16H5zM8.5 8.5h7M8.5 12h7M8.5 15.5h4'),
  copiar: icone('M9 9h10v11H9zM5 15V4h10'),
  responder: icone('M9 7L4 12l5 5M4 12h10a6 6 0 0 1 6 6'),
  nota: icone('M12 4l2.4 4.9 5.4.8-3.9 3.8.9 5.4L12 16.4 7.2 18.9l.9-5.4L4.2 9.7l5.4-.8z'),
  alerta: icone('M12 8v5M12 16.5v.5M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18z'),
  foto: icone('M4 6h16v12H4zM8.5 10.5a1.5 1.5 0 1 0 0-.01M20 15l-4.5-4.5L7 18'),
  doc: icone('M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 16.5h6'),
  clipe: icone('M20 11.5l-7.8 7.8a5 5 0 0 1-7.1-7.1l8.2-8.2a3.3 3.3 0 0 1 4.7 4.7l-8.2 8.2a1.7 1.7 0 0 1-2.4-2.4l7.4-7.4'),
  emoji: icone('M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM8.5 14.5c.9 1.3 2.1 2 3.5 2s2.6-.7 3.5-2M9 9.5v.5M15 9.5v.5'),
  mic: icone('M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3'),
  enviar: icone('M4 12l16-8-6 16-2.5-6.5z'),
  play: icone('M8 5.5v13l10.5-6.5z', true),
  pausa: icone('M8 5.5h3v13H8zM13 5.5h3v13h-3z', true),
  lixo: icone('M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13M10 11v5M14 11v5'),
  cima: icone('M7 14l5-5 5 5'),
  baixo: icone('M7 10l5 5 5-5'),
  baixar: icone('M12 4v11M7 10.5l5 5 5-5M5 20h14'),
  ampliar: icone('M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7'),
  novaConversa: icone('M4.5 19.5l1.2-3.6A8 8 0 1 1 8.6 18.6zM12 8.5v6M9 11.5h6'),
  sino: icone('M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.6 2H4.9l1.6-2zM10 20.5a2 2 0 0 0 4 0'),
  teclado: icone('M3 7h18v10H3zM7 10.5h.01M10.5 10.5h.01M14 10.5h.01M17.5 10.5h.01M8 14h8'),
  estrela: icone('M12 4l2.4 4.9 5.4.8-3.9 3.8.9 5.4L12 16.4 7.2 18.9l.9-5.4L4.2 9.7l5.4-.8z'),
  lapis: icone('M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4'),
  encaminhar: icone('M14 5l6 6-6 6M20 11H9a5 5 0 0 0-5 5v3'),
  local: icone('M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 1 1 13 0c0 5.4-6.5 11-6.5 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z'),
  arquivo: icone('M4 5h16v4H4zM5.5 9v10h13V9M10 13h4'),
}
