/**
 * Funil › Comprovantes de depósito (09/12/2026). Abre no número "em depósitos" do cabeçalho da etapa.
 *
 * Pedido do Tiago: "esses valores não estão batendo… quero que esse cardzinho seja clicável e abra um
 * modalzinho com todos os anexos dos comprovantes em print, PDF etc. pra eu conferir. Vai ter o nome do
 * lead, WhatsApp, e-mail e o anexo pra clicar e ampliar."
 *
 * A soma do funil vinha do que a I.A. leu em cada print. Aqui cada anexo aparece ao lado do número, e quem
 * confere pode corrigir o valor ou tirar da soma (um print de teste de US$ 2.711 tinha entrado).
 * Prefixo das classes: cvf-. Cores: as variáveis --fk-* do editor (vale nos dois temas).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { AcaoNoComprovante, ComprovanteDoFunil, FunilApi } from '../../core/teeds/funil'
import { codigoDoLead, NUMERO_OCULTO, numeroDoLead, whatsappDoLead } from './numeroDoLead'
import './comprovantes.css'

type Estado = 'vale' | 'fora' | 'duvida' | 'recusado' | 'outro'
type Filtro = 'vale' | 'fora' | 'naoconta' | 'todos'

const NOME_DO_ESTADO: Record<Estado, string> = { vale: 'Vale na soma', fora: 'Fora da soma', duvida: 'Em dúvida', recusado: 'Recusado pela I.A.', outro: 'Outro envio' }
const MOTIVOS = ['Print de teste', 'Não é depósito', 'Print antigo ou de outra pessoa', 'É saldo antigo, não depósito novo']

const estadoDe = (c: ComprovanteDoFunil): Estado =>
  c.doDeposito && c.deposito ? (c.deposito.conta ? 'vale' : 'fora') : c.situacao === 'recusado' ? 'recusado' : c.situacao === 'duvida' ? 'duvida' : 'outro'
const ePdf = (c: ComprovanteDoFunil) => c.mime === 'application/pdf' || /\.pdf$/i.test(c.caminho ?? '')
const dinheiro = (v: number, moeda: string | null) =>
  `${moeda === 'BRL' ? 'R$' : 'US$'} ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const dolar = (v: number) => dinheiro(v, 'USD')
const quando = (iso: string | null) => (iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', ' ·') : '—')
const tipoLegivel = (t: string | null) =>
  t === 'comprovante_deposito' ? 'Comprovante de depósito' : t === 'saldo_deriv' ? 'Saldo da conta real' : t === 'erro_ou_verificacao' ? 'Erro ou verificação' : 'Outro tipo de imagem'
const iniciais = (n: string) => n.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('') || '?'

const Lupa = () => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.6-3.6M11 8v6M8 11h6" /></svg>
const Fechar = () => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
const Seta = ({ lado }: { lado: 'e' | 'd' }) => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={lado === 'e' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} /></svg>
const Documento = () => <svg viewBox="0 0 48 60" width="44" height="55" fill="none" aria-hidden="true"><path d="M6 2h24l12 12v40a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4Z" fill="currentColor" opacity=".12" stroke="currentColor" strokeWidth="2" /><path d="M30 2v12h12" stroke="currentColor" strokeWidth="2" /><path d="M11 30h26M11 38h26M11 46h16" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" opacity=".55" /></svg>

/** Copia e mostra "Copiado" por um instante. */
function Copiar({ texto, rotulo }: { texto: string; rotulo: string }) {
  const [ok, setOk] = useState(false)
  return <button type="button" className={`cvf-copiar ${ok ? 'ok' : ''}`} title={`Copiar ${rotulo}`}
    onClick={(e) => { e.stopPropagation(); void navigator.clipboard?.writeText(texto).then(() => { setOk(true); window.setTimeout(() => setOk(false), 1400) }).catch(() => { /* sem permissão: nada */ }) }}>
    {ok ? 'Copiado' : 'Copiar'}
  </button>
}

export function ComprovantesDoFunil({ api, parceiro, de, ate, periodo, aoFechar, aoMudar }: {
  api: FunilApi; parceiro: string; de: string; ate: string; periodo?: string; aoFechar: () => void; aoMudar?: () => void
}) {
  const [lista, setLista] = useState<ComprovanteDoFunil[] | null>(null)
  const [erro, setErro] = useState('')
  const [filtro, setFiltro] = useState<Filtro>('vale')
  const [busca, setBusca] = useState('')
  const [aberto, setAberto] = useState<string | null>(null)
  const [urls, setUrls] = useState<Record<string, string>>({})
  const pedidos = useRef(new Set<string>())

  const carregar = useCallback(async () => {
    if (!api.comprovantes) return
    try { setLista(await api.comprovantes(parceiro, de, ate)); setErro('') }
    catch (e) { setErro(e instanceof Error ? e.message : 'Não consegui carregar os comprovantes.') }
  }, [api, parceiro, de, ate])
  useEffect(() => { void carregar() }, [carregar])

  // o endereço de cada arquivo guardado (vale 1 h); pede uma vez só por arquivo
  useEffect(() => {
    if (!lista || !api.arquivoDoComprovante) return
    for (const c of lista) {
      if (!c.caminho || pedidos.current.has(c.caminho)) continue
      pedidos.current.add(c.caminho)
      const caminho = c.caminho
      api.arquivoDoComprovante(caminho).then((u) => setUrls((m) => ({ ...m, [caminho]: u }))).catch(() => setUrls((m) => ({ ...m, [caminho]: '' })))
    }
  }, [lista, api])

  // Esc fecha a janela (o visor, quando aberto, trata o Esc antes)
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape' && !aberto) aoFechar() }
    window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f)
  }, [aberto, aoFechar])

  const resumo = useMemo(() => {
    const r = { vale: 0, valeN: 0, pix: 0, pixN: 0, saldo: 0, saldoN: 0, fora: 0, foraN: 0, naoConta: 0, total: lista?.length ?? 0 }
    for (const c of lista ?? []) {
      const e = estadoDe(c), usd = c.deposito?.usd ?? 0
      if (e === 'vale') {
        r.vale += usd; r.valeN++
        if (c.deposito?.tipo === 'comprovante_deposito') { r.pix += usd; r.pixN++ } else { r.saldo += usd; r.saldoN++ }
      } else if (e === 'fora') { r.fora += usd; r.foraN++ } else r.naoConta++
    }
    return r
  }, [lista])

  const visiveis = useMemo(() => {
    const q = busca.trim().toLowerCase(), qd = q.replace(/\D/g, '')
    return (lista ?? []).filter((c) => {
      const e = estadoDe(c)
      if (filtro === 'vale' && e !== 'vale') return false
      if (filtro === 'fora' && e !== 'fora') return false
      if (filtro === 'naoconta' && (e === 'vale' || e === 'fora')) return false
      if (!q) return true
      return [c.nome, c.nomeWhatsapp, c.email, c.campanha, c.anuncio].some((v) => (v ?? '').toLowerCase().includes(q)) || (qd.length >= 3 && [c.telefone, c.numero, c.codigo].some((v) => (v ?? '').includes(qd)))
    })
  }, [lista, filtro, busca])

  // sem nada que vale (ou tudo já revisado), a janela não abre vazia: mostra todos
  useEffect(() => { if (lista && filtro === 'vale' && resumo.valeN === 0 && lista.length > 0) setFiltro('todos') }, [lista]) // eslint-disable-line react-hooks/exhaustive-deps

  const revisar = useCallback(async (id: string, acao: AcaoNoComprovante, dados?: { valor?: number; moeda?: 'USD' | 'BRL'; nota?: string }) => {
    if (!api.revisarComprovante) return
    await api.revisarComprovante(id, acao, dados)
    await carregar()
    aoMudar?.()
  }, [api, carregar, aoMudar])

  const indice = aberto ? visiveis.findIndex((c) => c.id === aberto) : -1
  const noVisor = indice >= 0 ? visiveis[indice] : (aberto ? (lista ?? []).find((c) => c.id === aberto) ?? null : null)
  const pct = (v: number) => (resumo.vale > 0 ? Math.max(0, Math.min(100, (v / resumo.vale) * 100)) : 0)
  const FILTROS: Array<[Filtro, string, number]> = [['vale', 'Valem na soma', resumo.valeN], ['fora', 'Fora da soma', resumo.foraN], ['naoconta', 'Recusados e outros', resumo.naoConta], ['todos', 'Todos', resumo.total]]

  return <div className="cvf-fundo" role="dialog" aria-modal="true" aria-label="Comprovantes de depósito" onPointerDown={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) aoFechar() }} onWheel={(e) => e.stopPropagation()}>
    <div className="cvf">
      <header className="cvf-topo">
        <div>
          <small>Atendimento no WhatsApp{periodo ? ` · ${periodo}` : ''}</small>
          <h3>Comprovantes de depósito</h3>
          <p>Cada print ou PDF que o lead mandou para provar o depósito, ao lado do valor que entrou na soma. Clique num anexo para ampliar e conferir.</p>
        </div>
        <button type="button" className="cvf-x" onClick={aoFechar} aria-label="Fechar"><Fechar /></button>
      </header>

      <section className="cvf-resumo">
        <div className="cvf-total">
          <small>Vale na soma</small>
          <b>{dolar(resumo.vale)}</b>
          <span>{resumo.valeN} {resumo.valeN === 1 ? 'depósito conferido' : 'depósitos'} · é este número que aparece no funil</span>
          {resumo.vale > 0 && <div className="cvf-barra" aria-hidden="true"><i className="cvf-b-pix" style={{ width: `${pct(resumo.pix)}%` }} /><i className="cvf-b-saldo" style={{ width: `${pct(resumo.saldo)}%` }} /></div>}
        </div>
        <div className="cvf-fatia cvf-f-pix"><small><i />Comprovantes de depósito</small><b>{dolar(resumo.pix)}</b><span>{resumo.pixN} {resumo.pixN === 1 ? 'anexo' : 'anexos'} · Pix, cartão ou transferência</span></div>
        <div className="cvf-fatia cvf-f-saldo"><small><i />Saldo da conta real</small><b>{dolar(resumo.saldo)}</b><span>{resumo.saldoN} {resumo.saldoN === 1 ? 'print' : 'prints'} · é o saldo que aparece na tela</span></div>
        <div className={`cvf-fatia cvf-f-fora ${resumo.foraN ? 'tem' : ''}`}><small><i />Fora da soma</small><b>{dolar(resumo.fora)}</b><span>{resumo.foraN} {resumo.foraN === 1 ? 'tirado' : 'tirados'} na conferência</span></div>
      </section>

      <div className="cvf-barra-de-acao">
        <div className="cvf-filtros" role="tablist" aria-label="Quais comprovantes mostrar">
          {FILTROS.map(([id, nome, n]) => <button key={id} type="button" role="tab" aria-selected={filtro === id} className={filtro === id ? 'on' : ''} onClick={() => setFiltro(id)}>{nome}<em>{n}</em></button>)}
        </div>
        <input className="cvf-busca" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome, WhatsApp ou e-mail" aria-label="Buscar comprovante" />
      </div>

      <div className="cvf-lista">
        {erro && <p className="cvf-aviso ruim">{erro}</p>}
        {!erro && !lista && <div className="cvf-esqueleto" aria-label="Carregando">{[0, 1, 2].map((i) => <span key={i} />)}</div>}
        {lista && visiveis.length === 0 && <p className="cvf-aviso">{lista.length === 0
          ? 'Nenhum print ou comprovante chegou neste período. Os anexos passam a ser guardados assim que o lead envia.'
          : 'Nada aqui com esse filtro.'}</p>}
        {visiveis.length > 0 && <div className="cvf-grade">
          {visiveis.map((c) => <Cartao key={c.id} c={c} url={c.caminho ? urls[c.caminho] : ''} aoAbrir={() => setAberto(c.id)} />)}
        </div>}
      </div>
    </div>

    {noVisor && <Visor c={noVisor} url={noVisor.caminho ? urls[noVisor.caminho] : ''} posicao={indice >= 0 ? `${indice + 1} de ${visiveis.length}` : ''}
      aoFechar={() => setAberto(null)} podeRevisar={!!api.revisarComprovante} revisar={revisar}
      anterior={indice > 0 ? () => setAberto(visiveis[indice - 1].id) : undefined}
      proximo={indice >= 0 && indice < visiveis.length - 1 ? () => setAberto(visiveis[indice + 1].id) : undefined} />}
  </div>
}

/** O valor do cartão: o que vale, o que a I.A. leu, ou nada. */
function ValorDoCartao({ c }: { c: ComprovanteDoFunil }) {
  const e = estadoDe(c)
  if (c.doDeposito && c.deposito && c.deposito.usd != null) {
    const d = c.deposito
    const corrigido = d.revisadoEm && d.lidoValor != null && (d.lidoValor !== d.valor || d.lidoMoeda !== d.moeda)
    return <div className={`cvf-valor ${e}`}>
      <b>{dolar(d.usd ?? 0)}</b>
      <span>{d.moeda === 'BRL' && d.valor != null ? `${dinheiro(d.valor, 'BRL')} no comprovante${d.cotacao ? ` · dólar a ${d.cotacao.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : ''}` : tipoLegivel(d.tipo)}</span>
      {corrigido && d.lidoValor != null && <small>A I.A. tinha lido {dinheiro(d.lidoValor, d.lidoMoeda)}</small>}
    </div>
  }
  return <div className={`cvf-valor ${e}`}>
    <b>{c.ia.valor != null && c.ia.valor > 0 ? dinheiro(c.ia.valor, c.ia.moeda) : '—'}</b>
    <span>{c.ia.contaDemo ? 'Conta demo: não conta' : c.ia.valor ? 'Lido no anexo, não entrou na soma' : 'Sem valor para somar'}</span>
  </div>
}

function Cartao({ c, url, aoAbrir }: { c: ComprovanteDoFunil; url?: string; aoAbrir: () => void }) {
  const e = estadoDe(c), pdf = ePdf(c)
  const nome = c.nome || c.nomeWhatsapp || 'Lead sem nome'
  return <article className={`cvf-cartao ${e}`}>
    <button type="button" className={`cvf-anexo ${pdf ? 'pdf' : ''}`} onClick={aoAbrir} aria-label={`Ampliar o anexo de ${nome}`}>
      {pdf ? <span className="cvf-pdf"><Documento /><b>PDF</b><small>Comprovante em arquivo</small></span>
        : url ? <img src={url} alt="" loading="lazy" draggable={false} />
          : <span className="cvf-sem">{url === '' && c.caminho ? 'Não consegui abrir o arquivo' : c.caminho ? 'Abrindo…' : 'Arquivo não guardado'}</span>}
      <span className={`cvf-selo ${e}`}>{NOME_DO_ESTADO[e]}</span>
      <span className="cvf-tipo">{pdf ? 'PDF' : 'Print'}</span>
      <span className="cvf-ampliar"><Lupa />Ampliar</span>
    </button>
    <div className="cvf-corpo">
      <div className="cvf-quem">
        <span className="cvf-avatar" aria-hidden="true">{iniciais(nome)}</span>
        <div><b title={nome}>{nome}</b><small>{c.contaNova === false ? 'Já tinha conta' : c.ativadoEm ? `Ativado em ${quando(c.ativadoEm)}` : 'Ainda sem acesso'}</small></div>
      </div>
      <ValorDoCartao c={c} />
      <dl className="cvf-contato">
        <div><dt>WhatsApp</dt><dd>{numeroDoLead(c) ? <><a href={`https://wa.me/${numeroDoLead(c)}`} target="_blank" rel="noreferrer" onClick={(ev) => ev.stopPropagation()}>{whatsappDoLead(c)}</a><Copiar texto={numeroDoLead(c)!} rotulo="o WhatsApp" /></> : <span className="vazio">{NUMERO_OCULTO}</span>}</dd></div>
        {codigoDoLead(c) && <div><dt>Código</dt><dd><span title={codigoDoLead(c)!}>{codigoDoLead(c)}</span><Copiar texto={codigoDoLead(c)!} rotulo="o código" /></dd></div>}
        <div><dt>E-mail</dt><dd>{c.email ? <><span title={c.email}>{c.email}</span><Copiar texto={c.email} rotulo="o e-mail" /></> : <span className="vazio">Não informou</span>}</dd></div>
      </dl>
      {c.deposito?.nota && c.doDeposito ? <p className="cvf-nota"><b>Observação:</b> {c.deposito.nota}</p>
        : c.ia.motivo ? <p className="cvf-ia"><b>I.A.:</b> {c.ia.motivo}</p> : null}
      <footer><span>{quando(c.recebidoEm)}</span>{(c.anuncio || c.campanha) && <span className="cvf-origem" title={[c.campanha, c.conjunto, c.anuncio].filter(Boolean).join(' › ')}>{c.anuncio || c.campanha}</span>}</footer>
    </div>
  </article>
}

/** O anexo em tela cheia, com zoom, e ao lado os dados do lead e a conferência. */
function Visor({ c, url, posicao, aoFechar, anterior, proximo, podeRevisar, revisar }: {
  c: ComprovanteDoFunil; url?: string; posicao: string; aoFechar: () => void; anterior?: () => void; proximo?: () => void
  podeRevisar: boolean; revisar: (id: string, acao: AcaoNoComprovante, dados?: { valor?: number; moeda?: 'USD' | 'BRL'; nota?: string }) => Promise<void>
}) {
  const e = estadoDe(c), pdf = ePdf(c)
  const nome = c.nome || c.nomeWhatsapp || 'Lead sem nome'
  const [vista, setVista] = useState({ z: 1, x: 0, y: 0, giro: 0 })
  const palco = useRef<HTMLDivElement>(null)
  const arrasto = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null)
  const [modo, setModo] = useState<'' | 'corrigir' | 'tirar'>('')
  const [valor, setValor] = useState('')
  const [moeda, setMoeda] = useState<'USD' | 'BRL'>('USD')
  const [nota, setNota] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [falha, setFalha] = useState('')
  // o PDF é baixado e aberto a partir da memória: assim o leitor do navegador abre dentro da janela, sem depender do servidor do arquivo
  const [pdfLocal, setPdfLocal] = useState('')
  useEffect(() => {
    setPdfLocal('')
    if (!pdf || !url) return
    let vivo = true, criado = ''
    fetch(url).then((r) => (r.ok ? r.blob() : Promise.reject(new Error('arquivo')))).then((b) => {
      if (!vivo) return
      criado = URL.createObjectURL(new Blob([b], { type: 'application/pdf' })); setPdfLocal(criado)
    }).catch(() => { if (vivo) setPdfLocal(url) })
    return () => { vivo = false; if (criado) URL.revokeObjectURL(criado) }
  }, [pdf, url])

  // anexo novo: volta ao enquadramento e fecha o formulário
  useEffect(() => { setVista({ z: 1, x: 0, y: 0, giro: 0 }); setModo(''); setFalha(''); setNota('') }, [c.id])

  const zoom = useCallback((fator: number) => setVista((v) => {
    const z = Math.max(1, Math.min(6, v.z * fator))
    return z === 1 ? { ...v, z, x: 0, y: 0 } : { ...v, z, x: v.x * (z / v.z), y: v.y * (z / v.z) }
  }), [])

  // a rodinha aproxima (ouvinte não passivo: a página atrás não rola)
  useEffect(() => {
    const el = palco.current
    if (!el || pdf) return
    const f = (ev: WheelEvent) => { ev.preventDefault(); zoom(ev.deltaY < 0 ? 1.18 : 1 / 1.18) }
    el.addEventListener('wheel', f, { passive: false }); return () => el.removeEventListener('wheel', f)
  }, [zoom, pdf])

  useEffect(() => {
    const f = (ev: KeyboardEvent) => {
      if ((ev.target as HTMLElement | null)?.closest('input, textarea, select')) { if (ev.key === 'Escape') setModo(''); return }
      if (ev.key === 'Escape') { ev.stopPropagation(); if (modo) setModo(''); else aoFechar() }
      else if (ev.key === 'ArrowLeft') anterior?.()
      else if (ev.key === 'ArrowRight') proximo?.()
      else if (ev.key === '+' || ev.key === '=') zoom(1.3)
      else if (ev.key === '-') zoom(1 / 1.3)
      else if (ev.key === '0') setVista((v) => ({ ...v, z: 1, x: 0, y: 0 }))
    }
    window.addEventListener('keydown', f, true); return () => window.removeEventListener('keydown', f, true)
  }, [aoFechar, anterior, proximo, zoom, modo])

  const abrirCorrigir = () => {
    const d = c.doDeposito ? c.deposito : null
    const v = d?.valor ?? c.ia.valor
    setValor(v != null && v > 0 ? String(v).replace('.', ',') : '')
    setMoeda((d?.moeda ?? c.ia.moeda) === 'BRL' ? 'BRL' : 'USD')
    setNota(''); setFalha(''); setModo('corrigir')
  }
  const enviar = async (acao: AcaoNoComprovante, dados?: { valor?: number; moeda?: 'USD' | 'BRL'; nota?: string }) => {
    setSalvando(true); setFalha('')
    try { await revisar(c.id, acao, dados); setModo('') }
    catch (err) { setFalha(err instanceof Error ? err.message : 'Não consegui salvar.') }
    finally { setSalvando(false) }
  }
  const salvarValor = () => {
    const n = Number(valor.replace(/\./g, '').replace(',', '.'))
    if (!Number.isFinite(n) || n <= 0) { setFalha('Informe um valor maior que zero.'); return }
    void enviar('corrigir', { valor: n, moeda, nota: nota.trim() || undefined })
  }

  return <div className="cvf-visor" onPointerDown={(ev) => ev.stopPropagation()}>
    <div className="cvf-visor-palco">
      <div className="cvf-visor-barra">
        <span className={`cvf-selo ${e}`}>{NOME_DO_ESTADO[e]}</span>
        <b>{nome}</b>{posicao && <em>{posicao}</em>}
        <span className="cvf-espaco" />
        {!pdf && url && <>
          <button type="button" onClick={() => zoom(1 / 1.3)} title="Afastar (tecla -)" aria-label="Afastar">−</button>
          <button type="button" className="pct" onClick={() => setVista((v) => ({ ...v, z: 1, x: 0, y: 0 }))} title="Ajustar à tela (tecla 0)">{Math.round(vista.z * 100)}%</button>
          <button type="button" onClick={() => zoom(1.3)} title="Aproximar (tecla +)" aria-label="Aproximar">+</button>
          <button type="button" onClick={() => setVista((v) => ({ ...v, giro: (v.giro + 90) % 360 }))} title="Girar" aria-label="Girar">⟳</button>
        </>}
        {url && <a href={url} target="_blank" rel="noreferrer" title="Abrir o arquivo original em outra aba">Abrir original</a>}
        <button type="button" className="x" onClick={aoFechar} aria-label="Fechar o anexo"><Fechar /></button>
      </div>
      <div ref={palco} className={`cvf-visor-area ${vista.z > 1 ? 'solto' : ''} ${pdf ? 'pdf' : ''}`}
        onDoubleClick={() => !pdf && setVista((v) => (v.z > 1 ? { ...v, z: 1, x: 0, y: 0 } : { ...v, z: 2.5 }))}
        onPointerDown={(ev) => { if (pdf || vista.z <= 1) return; arrasto.current = { x: ev.clientX, y: ev.clientY, ox: vista.x, oy: vista.y }; (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId) }}
        onPointerMove={(ev) => { const a = arrasto.current; if (a) setVista((v) => ({ ...v, x: a.ox + ev.clientX - a.x, y: a.oy + ev.clientY - a.y })) }}
        onPointerUp={() => { arrasto.current = null }} onPointerCancel={() => { arrasto.current = null }}>
        {!url ? <p className="cvf-visor-sem">{c.caminho ? (url === '' ? 'Não consegui abrir o arquivo guardado.' : 'Abrindo o anexo…') : 'O arquivo deste envio não foi guardado.'}</p>
          : pdf ? (pdfLocal ? <iframe title={`Comprovante de ${nome}`} src={`${pdfLocal}#toolbar=0&navpanes=0&view=FitH`} /> : <p className="cvf-visor-sem">Abrindo o PDF…</p>)
            : <img src={url} alt={`Anexo enviado por ${nome}`} draggable={false} style={{ transform: `translate(${vista.x}px, ${vista.y}px) scale(${vista.z}) rotate(${vista.giro}deg)` }} />}
      </div>
      {anterior && <button type="button" className="cvf-nav e" onClick={anterior} aria-label="Anexo anterior"><Seta lado="e" /></button>}
      {proximo && <button type="button" className="cvf-nav d" onClick={proximo} aria-label="Próximo anexo"><Seta lado="d" /></button>}
      {!pdf && url && <p className="cvf-dica">Rodinha ou dois cliques para aproximar · arraste para mover · setas trocam de anexo</p>}
    </div>

    <aside className="cvf-visor-lado">
      <section className="cvf-lead">
        <span className="cvf-avatar grande" aria-hidden="true">{iniciais(nome)}</span>
        <div><b>{nome}</b><small>{c.contaNova === false ? 'Já tinha conta na plataforma' : c.ativadoEm ? `Acesso criado em ${quando(c.ativadoEm)}` : 'Ainda sem acesso'}</small></div>
      </section>
      <dl className="cvf-ficha">
        <div><dt>WhatsApp</dt><dd>{numeroDoLead(c) ? <><a href={`https://wa.me/${numeroDoLead(c)}`} target="_blank" rel="noreferrer">{whatsappDoLead(c)}</a><Copiar texto={numeroDoLead(c)!} rotulo="o WhatsApp" /></> : <span className="vazio">{NUMERO_OCULTO}</span>}</dd></div>
        {codigoDoLead(c) && <div><dt>Código</dt><dd><span title={codigoDoLead(c)!}>{codigoDoLead(c)}</span><Copiar texto={codigoDoLead(c)!} rotulo="o código" /></dd></div>}
        <div><dt>E-mail</dt><dd>{c.email ? <><span>{c.email}</span><Copiar texto={c.email} rotulo="o e-mail" /></> : <span className="vazio">Não informou</span>}</dd></div>
        <div><dt>Recebido</dt><dd>{quando(c.recebidoEm)}</dd></div>
        {c.campanha && <div><dt>Campanha</dt><dd>{c.campanha}</dd></div>}
        {c.conjunto && <div><dt>Conjunto</dt><dd>{c.conjunto}</dd></div>}
        {c.anuncio && <div><dt>Anúncio</dt><dd>{c.anuncio}</dd></div>}
      </dl>

      <section className="cvf-caixa">
        <h4>O que a I.A. leu</h4>
        <p className="cvf-lido"><b>{c.ia.valor != null && c.ia.valor > 0 ? dinheiro(c.ia.valor, c.ia.moeda) : 'Sem valor'}</b><span>{tipoLegivel(c.ia.tipo)}{c.ia.contaDemo ? ' · conta demo' : ''}</span></p>
        {c.ia.motivo && <p>{c.ia.motivo}</p>}
        {c.ia.descricao && <p className="fraco">{c.ia.descricao}</p>}
      </section>

      <section className={`cvf-caixa cvf-na-soma ${e}`}>
        <h4>Na soma do funil</h4>
        {c.doDeposito && c.deposito
          ? <>
            <p className="cvf-conta"><b>{c.deposito.conta && c.deposito.usd != null ? dolar(c.deposito.usd) : 'US$ 0,00'}</b>
              <span>{c.deposito.conta ? (c.deposito.moeda === 'BRL' && c.deposito.valor != null ? `${dinheiro(c.deposito.valor, 'BRL')} convertidos pelo dólar do dia` : 'Entra inteiro na soma') : `Fora da soma${c.deposito.usd != null ? ` (eram ${dolar(c.deposito.usd)})` : ''}`}</span></p>
            {c.deposito.nota && <p><b>Observação:</b> {c.deposito.nota}</p>}
            {c.deposito.revisadoEm && <p className="fraco">Conferido {c.deposito.revisadoPor ? `por ${c.deposito.revisadoPor} ` : ''}em {quando(c.deposito.revisadoEm)}</p>}
          </>
          : <p className="fraco">Este anexo não entrou na soma{e === 'recusado' ? ': a I.A. recusou.' : e === 'duvida' ? ': ficou para a equipe conferir.' : ': o depósito do lead veio de outro envio.'}</p>}

        {podeRevisar && modo === '' && <div className="cvf-acoes">
          {c.doDeposito && c.deposito?.conta && <>
            <button type="button" onClick={abrirCorrigir}>Corrigir o valor</button>
            <button type="button" className="perigo" onClick={() => { setNota(''); setFalha(''); setModo('tirar') }}>Tirar da soma</button>
          </>}
          {c.doDeposito && c.deposito && !c.deposito.conta && <button type="button" className="forte" disabled={salvando} onClick={() => void enviar('contar')}>Voltar a contar</button>}
          {!c.doDeposito && <button type="button" onClick={abrirCorrigir}>Contar este como depósito</button>}
        </div>}

        {modo === 'corrigir' && <form className="cvf-form" onSubmit={(ev) => { ev.preventDefault(); salvarValor() }}>
          <label><span>Valor que aparece no anexo</span>
            <div className="cvf-valor-campo">
              <select value={moeda} onChange={(ev) => setMoeda(ev.target.value === 'BRL' ? 'BRL' : 'USD')} aria-label="Moeda"><option value="USD">US$</option><option value="BRL">R$</option></select>
              <input autoFocus inputMode="decimal" value={valor} onChange={(ev) => setValor(ev.target.value)} placeholder="0,00" />
            </div></label>
          {moeda === 'BRL' && <small>Reais viram dólar pela cotação do dia em que o anexo chegou.</small>}
          <label><span>Observação (opcional)</span><input value={nota} onChange={(ev) => setNota(ev.target.value)} placeholder="Ex.: o depósito foi de 50, o resto já estava na conta" maxLength={200} /></label>
          <div className="cvf-acoes"><button type="submit" className="forte" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar o valor'}</button><button type="button" onClick={() => setModo('')}>Cancelar</button></div>
        </form>}

        {modo === 'tirar' && <form className="cvf-form" onSubmit={(ev) => { ev.preventDefault(); void enviar('desconsiderar', { nota: nota.trim() || undefined }) }}>
          <span className="cvf-rotulo">Por que este não conta?</span>
          <div className="cvf-motivos">{MOTIVOS.map((m) => <button key={m} type="button" className={nota === m ? 'on' : ''} onClick={() => setNota(m)}>{m}</button>)}</div>
          <label><span>Ou escreva</span><input value={nota} onChange={(ev) => setNota(ev.target.value)} placeholder="O motivo fica guardado no comprovante" maxLength={200} /></label>
          <div className="cvf-acoes"><button type="submit" className="perigo forte" disabled={salvando}>{salvando ? 'Tirando…' : 'Tirar da soma'}</button><button type="button" onClick={() => setModo('')}>Cancelar</button></div>
        </form>}
        {falha && <p className="cvf-falha" role="alert">{falha}</p>}
      </section>
    </aside>
  </div>
}
