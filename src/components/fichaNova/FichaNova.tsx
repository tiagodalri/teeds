/**
 * A nova ficha do cliente (22/12/2026), só na GlobalFly. Desenho aprovado pelo Tiago: Mockups/ficha-do-cliente.html.
 *
 * Três camadas: o que abre no clique (quem é, 8 números, o caminho, o que os dados dizem, o saldo), as abas por
 * assunto, e a história de cada número (gaveta) junto da linha do tempo. As listas completas da ficha antiga
 * continuam dentro das abas (PerfilCliente com `so`), para nenhum registro se perder. Prefixo de CSS: fdn-.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { ClienteRegistro } from '../../core/teeds/clientes'
import type { SessaoTeeds } from '../../core/teeds/conta'
import {
  antesDoDeposito, caminhoDe, contasDe, ddmm, diaHora, diaMes, diasDeCalendario, duracao, entre, hora, leiturasDe, lerFichaNova, lerMediasDaFicha,
  num, plural, saldoDiario, seloDe, sinal, textoDoEvento, usd, type FichaNovaDados, type MediasDaFicha,
} from '../../core/teeds/fichaNova'
import { NOME_EM_PORTUGUES, nomeDoAtivo } from '../../core/deriv/market'
import { MARCA } from '../../marca'
import { linhasDaOrigem } from '../admin/OrigemDosClientes'
import { PerfilCliente, type SecaoDaFicha } from '../FichaCliente'
import './ficha-nova.css'

const TELA: Record<string, string> = {
  inicio: 'Início', operar: 'Manual', robos: MARCA.menu?.nomes?.robos ?? 'I.A.', aovivo: 'Ao vivo', aulas: 'Aulas', ajuda: 'Ajuda', gerenciamento: 'Gerenciamento',
  perfil: 'Perfil', assistente: 'Assistente', marketplace: 'Marketplace', noticias: 'Notícias', relatorios: 'Relatórios', simulador: 'Simulador', gestao: 'Administração',
}
const maiuscula = (t: string) => (t ? t[0].toUpperCase() + t.slice(1).replace(/-/g, ' ') : t)
/** O código da Deriv no nome que a plataforma mostra: R_75 -> 75 Index, 1HZ75V -> 75 (1s) Index. */
const ativo = (a: string | null) => {
  if (!a) return '—'
  const v = /^(?:R_(\d+)|1HZ(\d+)V)$/.exec(a)
  return nomeDoAtivo(NOME_EM_PORTUGUES[a] ?? (v ? `Volatility ${v[1] ?? `${v[2]} (1s)`} Index` : a.replace(/^frx(\w{3})(\w{3})$/, '$1/$2')))
}
const cor = (v: number) => (v > 0 ? 'fdn-bom' : v < 0 ? 'fdn-ruim' : '')
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0)
const FINAL = { meta: 'Bateu a meta', stop: 'Caiu no stop', parou: 'Parou por conta própria', saldo: 'Ficou sem saldo' } as const

type Aba = SecaoDaFicha | 'linha'
const ABAS: Array<[Aba, string]> = [
  ['dinheiro', 'Dinheiro'], ['operacoes', 'Operações'], ['receita', 'Receita'], ['comportamento', 'Comportamento'],
  ['estudo', 'Estudo e uso'], ['contato', 'Contato'], ['cadastro', 'Cadastro'], ['linha', 'Linha do tempo'],
]

const Bloco = ({ titulo, nota, children }: { titulo?: string; nota?: string; children: ReactNode }) => (
  <section className="fdn-cartao fdn-bloco">{titulo && <h3>{titulo}{nota && <small>{nota}</small>}</h3>}{children}</section>
)
const Fatos = ({ itens }: { itens: Array<[string, ReactNode]> }) => <dl className="fdn-fatos">{itens.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
const Resumo = ({ itens }: { itens: Array<[string, string, string]> }) => (
  <section className="fdn-cartao fdn-resumo">{itens.map(([k, v, s]) => <div key={k}><span>{k}</span><b>{v}</b><small>{s}</small></div>)}</section>
)
const Vazio = ({ children }: { children: ReactNode }) => <p className="fdn-vazio">{children}</p>

function Barras({ itens, texto, curto }: { itens: Array<{ rotulo: string; valor: number; tom?: 'bom' | 'ruim' }>; texto: (v: number) => string; curto?: (v: number) => string }) {
  const maior = Math.max(0.0001, ...itens.map((i) => Math.abs(i.valor)))
  return <div className="fdn-barras" style={{ ['--n' as string]: itens.length }}>{itens.map((i) => (
    <div key={i.rotulo} title={`${i.rotulo}: ${texto(i.valor)}`}><em>{(curto ?? texto)(i.valor)}</em><i className={i.tom ?? ''} style={{ height: `${Math.max(2, (Math.abs(i.valor) / maior) * 88)}px` }} /><span>{i.rotulo}</span></div>
  ))}</div>
}
const tomDe = (v: number) => (v > 0 ? 'bom' as const : v < 0 ? 'ruim' as const : undefined)

/* ------------------------------------------------------------- listas */

function Depositos({ f, estreita, soRe }: { f: FichaNovaDados; estreita?: boolean; soRe?: boolean }) {
  const lista = soRe ? f.depositos.filter((d) => d.k > 1) : f.depositos
  if (!lista.length) return <Vazio>{soRe ? 'Nenhum redepósito até agora.' : 'Nenhum depósito até agora.'}</Vazio>
  return <>
    <div className={`fdn-dep${estreita ? ' estreita' : ''}`}>
      <div className="cab"><span>Depósito</span><span className="d">Valor</span><span>Tempo de espera</span><span>O que aconteceu antes</span><span>Quanto durou</span><span className="d">Resultado</span><span className="d">Markup</span></div>
      {lista.map((d) => {
        const antes = antesDoDeposito(f, d)
        const anterior = f.depositos[d.k - 2]
        const temProximo = d.k < f.depositos.length
        return <div className="lin" key={d.k}>
          <span><b>{d.k === 1 ? '1º depósito' : `${d.k - 1}º redepósito`}</b><small>{diaHora(d.em)}</small></span>
          <span className="d n" data-r="Valor">{usd(d.valor)}</span>
          <span data-r="Tempo de espera"><u>{d.k === 1 ? (d.em > f.cliente.criadoEm ? entre(f.cliente.criadoEm, d.em) : 'Antes do cadastro') : entre(anterior.em, d.em)}{d.k === 1 && d.em > f.cliente.criadoEm && <small>Desde o cadastro</small>}{d.k > 1 && Date.parse(d.em) - Date.parse(anterior.em) < 6e5 && <small>Em sequência</small>}</u></span>
          <span data-r="Antes">{antes.tom ? <em className={`fdn-etq ${antes.tom}`}>{antes.texto}</em> : antes.texto}</span>
          <span data-r="Quanto durou"><u>{d.acabouEm ? <>{entre(d.em, d.acabouEm)}<small>Zerou em {diaMes(d.acabouEm)}</small></> : temProximo ? 'Somou com o seguinte' : (f.conta.saldo ?? 0) >= 1 ? 'Ainda em uso' : 'Sem saldo hoje'}</u></span>
          <span className={`d n ${cor(d.resultado)}`} data-r="Resultado">{sinal(d.resultado)}</span>
          <span className="d n" data-r="Markup">{num(d.markup, 2)}</span>
        </div>
      })}
    </div>
    <p className="fdn-nota">Resultado e markup são os de cada depósito até o seguinte.</p>
  </>
}

const IdasVoltas = ({ f }: { f: FichaNovaDados }) => <>
  <div className="fdn-lista">{f.idasVoltas.map((x) => <div key={x.em}><span>{diaMes(x.em)}<small>Saiu {hora(x.em)}, voltou {hora(x.volta)}</small></span><b>{usd(x.valor)}</b></div>)}</div>
  <p className="fdn-nota">É o mesmo dinheiro passando pela carteira da Deriv. Não conta como saque nem como redepósito.</p>
</>

function Tabela({ cab, linhas }: { cab: string[]; linhas: ReactNode[][] }) {
  return <div className="fdn-tab"><table><thead><tr>{cab.map((c) => <th key={c}>{c}</th>)}</tr></thead><tbody>{linhas.map((l, i) => <tr key={i}>{l.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table></div>
}
const V = ({ v }: { v: number }) => <span className={cor(v)}>{sinal(v)}</span>
const PorNome = ({ f }: { f: FichaNovaDados }) => <Tabela cab={['Como operou', 'Operações', 'Acerto', 'Resultado']} linhas={[
  ...f.porNome.map((x) => [<b>{x.nome}</b>, num(x.operacoes), `${pct(x.ganhas, x.operacoes)}%`, <V v={x.resultado} />]),
  [<b>Total</b>, num(f.real.operacoes), `${pct(f.real.ganhas, f.real.operacoes)}%`, <b><V v={f.real.resultado} /></b>],
]} />
const MarkupPorNome = ({ f }: { f: FichaNovaDados }) => <Tabela cab={['De onde veio', 'Markup']} linhas={[...f.porNome.map((x) => [x.nome, usd(x.markup)]), [<b>Total</b>, <b>{usd(f.real.markup)}</b>]]} />

/* -------------------------------------------------------------- saldo */

function GraficoDoSaldo({ f }: { f: FichaNovaDados }) {
  const s = useMemo(() => saldoDiario(f), [f])
  if (s.length < 2) return <Vazio>O gráfico aparece quando houver pelo menos dois dias com movimento em conta real.</Vazio>
  const L = 560, A = 250, t = (d: string) => Date.parse(`${d}T12:00:00Z`)
  const de = t(s[0].dia), ate = t(s[s.length - 1].dia), maior = Math.max(1, ...s.map((x) => x.saldo))
  const passo = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000, 10000].find((p) => maior / p <= 4) ?? Math.ceil(maior / 4)
  const topo = maior * 1.12
  const x = (d: string) => 52 + ((t(d) - de) / Math.max(1, ate - de)) * (L - 82), y = (v: number) => A - 30 - (Math.max(0, v) / topo) * (A - 50)
  const linha = s.reduce((p, q, i) => (i ? `${p}H${x(q.dia)}V${y(q.saldo)}` : `M${x(q.dia)} ${y(q.saldo)}`), '')
  const noDia = (iso: string) => { const d = new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }); return s.find((q) => q.dia === d) }
  const deps = [...new Set(f.depositos.map((d) => noDia(d.em)))].filter(Boolean) as typeof s
  const zeros = [...new Set(f.zerou.filter((z) => !z.fora).map((z) => noDia(z.em)))].filter((q) => q && q.saldo < 1) as typeof s
  // datas embaixo: as pontas e até duas no meio, sem encostar
  const datas = [s[0].dia]
  for (const q of [...zeros.slice(-1), ...deps.slice(-1), s[Math.floor(s.length / 2)]]) if (datas.length < 3 && datas.every((d) => Math.abs(x(d) - x(q.dia)) > 75) && x(s[s.length - 1].dia) - x(q.dia) > 75) datas.push(q.dia)
  datas.push(s[s.length - 1].dia)
  return <svg className="fdn-graf" viewBox={`0 0 ${L} ${A}`} role="img" aria-label={`Saldo real de ${usd(s[0].saldo)} em ${ddmm(s[0].dia)} a ${usd(s[s.length - 1].saldo)} em ${ddmm(s[s.length - 1].dia)}`}>
    {Array.from({ length: Math.floor(topo / passo) + 1 }, (_, i) => i * passo).map((v) => <g key={v}><line x1={52} x2={L - 20} y1={y(v)} y2={y(v)} className="gr" /><text x={44} y={y(v) + 4} textAnchor="end">{num(v)}</text></g>)}
    <path d={linha} className="ln" />
    {deps.map((q) => <circle key={`d${q.dia}`} cx={x(q.dia)} cy={y(q.saldo)} r={5.5} className="dp"><title>{`Depósito em ${ddmm(q.dia)}`}</title></circle>)}
    {zeros.map((q) => <circle key={`z${q.dia}`} cx={x(q.dia)} cy={y(q.saldo)} r={5.5} className="zr"><title>{`Zerou em ${ddmm(q.dia)}`}</title></circle>)}
    {datas.map((d) => <text key={d} x={x(d)} y={A - 8} textAnchor="middle">{ddmm(d)}</text>)}
  </svg>
}

/* ----------------------------------------------------- linha do tempo */

function LinhaDoTempo({ f }: { f: FichaNovaDados }) {
  const [grupo, setGrupo] = useState<'' | 'dinheiro' | 'operacao' | 'estudo'>('')
  const [quantos, setQuantos] = useState(60)
  const lista = grupo ? f.linha.filter((e) => e.grupo === grupo) : f.linha
  return <Bloco>
    <div className="fdn-filtros" role="group" aria-label="Filtrar a linha do tempo">{([['', 'Tudo'], ['dinheiro', 'Dinheiro'], ['operacao', 'Operação'], ['estudo', 'Estudo']] as const).map(([id, nome]) => (
      <button type="button" key={id} className={grupo === id ? 'on' : ''} aria-pressed={grupo === id} onClick={() => { setGrupo(id); setQuantos(60) }}>{nome}</button>))}</div>
    {lista.length ? <ol className="fdn-linha">{lista.slice(0, quantos).map((e, i) => {
      const t = textoDoEvento(e)
      return <li key={`${e.tipo}${e.em}${i}`} className={t.tom === 'ruim' && e.tipo === 'zerou' ? 'zerou' : e.grupo}><time>{diaMes(e.em)} {hora(e.em)}</time><i aria-hidden /><div><b>{t.titulo}</b>{t.detalhe && <small>{t.detalhe}</small>}</div>{t.valor && <span className={t.tom ? `fdn-${t.tom}` : ''}>{t.valor}</span>}</li>
    })}</ol> : <Vazio>Nada registrado aqui ainda.</Vazio>}
    {lista.length > quantos && <button type="button" className="fdn-mais" onClick={() => setQuantos((q) => q + 100)}>Mostrar mais ({num(lista.length - quantos)})</button>}
  </Bloco>
}

/* --------------------------------------------------------------- ficha */

type NumeroId = 'depositou' | 'redepositos' | 'sacou' | 'saldo' | 'resultado' | 'markup' | 'produtos' | 'zerou'

export function FichaNova({ sessao, cliente, fechar, edicao, travada, abrirSuporte }: {
  sessao: SessaoTeeds; cliente: ClienteRegistro; fechar: () => void; edicao: ReactNode; travada?: boolean; abrirSuporte?: () => void
}) {
  const [f, setF] = useState<FichaNovaDados | null>(null)
  const [medias, setMedias] = useState<MediasDaFicha | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [vez, setVez] = useState(0)
  const [aba, setAba] = useState<Aba>('dinheiro')
  const [aberto, setAberto] = useState<NumeroId | null>(null)
  const [editando, setEditando] = useState(false)
  const [semFoto, setSemFoto] = useState(false)
  const pagina = useRef<HTMLDivElement>(null)
  const botaoFechar = useRef<HTMLButtonElement>(null)
  const origemDoFoco = useRef<HTMLElement | null>(null)

  useEffect(() => {
    let vivo = true
    setErro(null)
    lerFichaNova(sessao, cliente.userId).then((r) => { if (vivo) { if (r) setF(r); else setErro('Esta ficha não está disponível para o seu acesso.') } }).catch((e: Error) => { if (vivo) setErro(e.message) })
    lerMediasDaFicha(sessao).then((m) => { if (vivo) setMedias(m) }).catch(() => {})
    return () => { vivo = false }
  }, [sessao.usuario.id, cliente.userId, vez]) // eslint-disable-line react-hooks/exhaustive-deps

  const camada = aberto || editando
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || travada) return
      if (camada) { setAberto(null); setEditando(false) } else fechar()
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [camada, travada, fechar])
  useEffect(() => {
    if (camada) botaoFechar.current?.focus()
    else { origemDoFoco.current?.focus(); origemDoFoco.current = null }
  }, [camada])
  // a página de trás não rola enquanto a ficha cobre a tela
  useEffect(() => {
    const antes = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    pagina.current?.focus()
    return () => { document.body.style.overflow = antes }
  }, [])

  const c = useMemo(() => (f ? contasDe(f) : null), [f])
  const passos = useMemo(() => (f ? caminhoDe(f) : []), [f])
  const leitura = useMemo(() => (f ? leiturasDe(f) : null), [f])
  const abrirCamada = (abre: () => void) => { origemDoFoco.current = document.activeElement as HTMLElement; abre() }

  const nome = f?.cliente.nome || cliente.nome || cliente.email || 'Sem nome'
  const iniciais = nome.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('')
  const telefone = f?.cliente.telefone ?? cliente.telefone
  const selo = f ? seloDe(f) : null
  const origem = cliente.origem ? linhasDaOrigem(cliente.origem) : null
  const parceiro = f?.cliente.parceiroNome ?? null

  const numeros: Array<{ id: NumeroId; nome: string; valor: string; nota: string; tom?: string }> = f && c ? [
    { id: 'depositou', nome: 'Depositou', valor: usd(c.depositou), nota: f.depositos.length ? `${plural(f.depositos.length, 'depósito', 'depósitos')} · o 1º foi de ${usd(f.depositos[0].valor)}` : 'Nenhum depósito ainda' },
    { id: 'redepositos', nome: 'Redepósitos', valor: num(c.re.length), nota: c.re.length ? `${usd(c.redepositou)} · ${pct(c.redepositou, c.depositou)}% do que depositou` : medias?.depositantes ? `${pct(medias.redepositaram, medias.depositantes)}% dos que depositam voltam a depositar` : 'Nenhum até agora' },
    { id: 'sacou', nome: 'Sacou', valor: usd(c.sacou), nota: f.saques.length ? plural(f.saques.length, 'saque', 'saques') + (c.idaVolta ? ` · ${usd(c.idaVolta)} foi e voltou` : '') : c.idaVolta ? `${usd(c.idaVolta)} foi e voltou da carteira` : 'Nenhum saque' },
    { id: 'saldo', nome: 'Saldo real', valor: f.conta.saldo === null ? 'Não informado' : usd(f.conta.saldo), nota: f.conta.saldo === null ? 'Sem conta real conectada' : f.rodando ? 'Operando agora: o saldo está mudando' : f.conta.lidoEm ? `Lido em ${diaHora(f.conta.lidoEm)}` : 'Leitura sem data' },
    { id: 'resultado', nome: 'Resultado', valor: usd(f.real.resultado), tom: cor(f.real.resultado), nota: f.real.operacoes ? `I.A. ${sinal(f.real.ia)} · Manual ${sinal(f.real.manual)}` : 'Nenhuma operação em conta real' },
    { id: 'markup', nome: 'Markup', valor: usd(f.real.markup), tom: cor(f.real.markup), nota: medias?.markupTipico ? `Cliente típico: ${usd(medias.markupTipico)}` : 'O que a casa ganhou com o cliente' },
    { id: 'produtos', nome: 'Produtos comprados', valor: f.compras.length ? num(f.compras.length) : 'Nenhum', nota: f.compras.length ? f.compras.map((x) => x.produto).join(', ') : `Usa o ${maiuscula(f.cliente.categoria ?? 'gold')}, sem compra registrada` },
    { id: 'zerou', nome: 'Zerou a banca', valor: f.zerou.length ? plural(f.zerou.length, 'vez', 'vezes') : 'Nunca', nota: f.zerou.length ? `A última em ${diaMes(f.zerou[f.zerou.length - 1].em)}${f.zerou[f.zerou.length - 1].fora ? ', fora da plataforma' : ''}` : f.depositos.length ? 'Mantém saldo desde o 1º depósito' : 'Ainda não depositou' },
  ] : []

  const historia = (id: NumeroId): ReactNode => {
    if (!f || !c) return null
    switch (id) {
      case 'depositou': return <Depositos f={f} estreita />
      case 'redepositos': return <><Depositos f={f} estreita soRe />{f.idasVoltas.length > 0 && <><h3>Foi e voltou da carteira</h3><IdasVoltas f={f} /></>}</>
      case 'sacou': return <>{f.saques.length ? <div className="fdn-lista">{[...f.saques].reverse().map((s) => <div key={s.em}><span>{diaHora(s.em)}</span><b>{usd(s.valor)}</b></div>)}</div> : <Vazio>Nenhum saque até agora.</Vazio>}{f.idasVoltas.length > 0 && <><h3>Foi e voltou da carteira</h3><IdasVoltas f={f} /></>}</>
      case 'saldo': return <><h3>Como chegou neste saldo</h3><Fatos itens={[['Depositou', usd(c.depositou)], ['Sacou', c.sacou ? `− ${usd(c.sacou)}` : usd(0)], ['Resultado das operações', <span className={cor(f.real.resultado)}>{usd(f.real.resultado)}</span>],
        ...(c.fora ? [['Movimento fora da plataforma', <span className={cor(c.fora)}>{usd(c.fora)}</span>] as [string, ReactNode]] : []), ['Saldo na última leitura', f.conta.saldo === null ? 'Não informado' : usd(f.conta.saldo)], ['Lido em', f.conta.lidoEm ? diaHora(f.conta.lidoEm) : 'Não informado'], ['Saldo na conta demo', f.conta.saldoDemo === null ? 'Não informado' : usd(f.conta.saldoDemo)]]} />
        {c.fora !== 0 && <p className="fdn-nota">A diferença veio de operações feitas em outro aplicativo ou de lançamentos que a Deriv ainda não nos mostrou.</p>}</>
      case 'resultado': return f.real.operacoes ? <><PorNome f={f} /><h3>Por dia</h3><Tabela cab={['Dia', 'Operações', 'Resultado']} linhas={[...f.porDia].reverse().map((d) => [ddmm(d.dia), num(d.operacoes), <V v={d.resultado} />])} /></> : <Vazio>Nenhuma operação em conta real.</Vazio>
      case 'markup': return f.real.operacoes ? <><MarkupPorNome f={f} /><h3>Por dia</h3><Tabela cab={['Dia', 'Operações', 'Markup']} linhas={[...f.porDia].reverse().map((d) => [ddmm(d.dia), num(d.operacoes), num(d.markup, 2)])} /></> : <Vazio>Nenhuma operação em conta real.</Vazio>
      case 'produtos': return f.compras.length ? <div className="fdn-lista">{f.compras.map((x) => <div key={x.em}><span>{x.produto}<small>{diaHora(x.em)}</small></span><b>{x.valor ? `R$ ${num(x.valor, 2)}` : '—'}</b></div>)}</div> : <Vazio>Nenhuma compra de Black, Prestige ou outro produto registrada.</Vazio>
      case 'zerou': return f.zerou.length ? <div className="fdn-lista">{[...f.zerou].reverse().map((z) => {
        const volta = f.depositos.find((d) => d.em > z.em)
        return <div key={z.em}><span>{z.fora ? `Depois de ${diaHora(z.em)}` : diaHora(z.em)}<small>{z.fora ? 'O saldo acabou fora da plataforma' : `Sobrou US$ ${num(Math.max(0, z.sobrou), 2)}`} · {volta ? `${z.fora ? 'novo depósito em ' + diaMes(volta.em) : 'voltou ' + entre(z.em, volta.em).toLowerCase() + ' depois'}` : 'ainda não depositou de novo'}</small></span><b>{volta ? usd(volta.valor) : '—'}</b></div>
      })}</div> : <Vazio>Nunca zerou a banca.</Vazio>
    }
  }

  const conteudo = (): ReactNode => {
    if (!f || !c) return null
    const fim = (k: 'meta' | 'stop') => f.finais.find((x) => x.final === k)
    const meta = fim('meta'), stop = fim('stop')
    switch (aba) {
      case 'dinheiro': return <>
        <Resumo itens={[
          ['Redepósito médio', c.redepositoMedio === null ? '—' : usd(c.redepositoMedio), medias?.redepositoMedio ? `Média dos clientes: ${usd(medias.redepositoMedio)}` : 'Sem redepósito'],
          ['Maior depósito', c.maior ? usd(c.maior.valor) : '—', c.maior ? `Em ${diaMes(c.maior.em)}` : 'Nenhum ainda'],
          ['Entre depósitos', c.intervaloMedio === null ? '—' : duracao(c.intervaloMedio), c.intervaloMedio === null ? 'Sem redepósito' : 'Em média'],
          ['Desde o último', c.ultimo ? maiuscula(entre(c.ultimo.em, new Date().toISOString())) : '—', c.ultimo ? `Foi em ${diaMes(c.ultimo.em)}` : 'Nenhum ainda'],
        ]} />
        <Bloco titulo="Cada depósito, do primeiro ao último"><Depositos f={f} /></Bloco>
        {f.idasVoltas.length > 0 && <Bloco titulo="Foi e voltou da carteira"><IdasVoltas f={f} /></Bloco>}
      </>
      case 'operacoes': return <>
        <Resumo itens={[
          ['Operações reais', num(f.real.operacoes), `${num(f.real.opsIa)} com I.A. e ${num(f.real.opsManual)} no manual`],
          ['Acerto', f.real.operacoes ? `${pct(f.real.ganhas, f.real.operacoes)}%` : '—', plural(f.real.ganhas, 'ganha', 'ganhas')],
          ['Total operado', usd(f.real.volume), c.depositou ? `${num(f.real.volume / c.depositou, 1)} vezes o que depositou` : 'Em conta real'],
          ['Dias no positivo', c.diasOperados ? `${num(c.diasPositivos)} de ${num(c.diasOperados)}` : '—', f.real.entradaMedia ? `Entrada média de ${usd(f.real.entradaMedia)}` : 'Sem operação real'],
        ]} />
        {f.real.operacoes > 0 && <>
          <div className="fdn-dupla">
            <Bloco titulo="Por I.A. e manual"><PorNome f={f} /></Bloco>
            <Bloco titulo="Como as sessões de I.A. terminaram">{f.finais.length ? <Tabela cab={['Como parou', 'Vezes', 'Média', 'Total']} linhas={(['meta', 'stop', 'parou', 'saldo'] as const).flatMap((k) => { const x = f.finais.find((y) => y.final === k); return x ? [[FINAL[k], num(x.vezes), <V v={x.media} />, <V v={x.total} />]] : [] })} /> : <Vazio>Nenhuma sessão de I.A. em conta real.</Vazio>}</Bloco>
          </div>
          <Bloco titulo="Resultado por dia" nota={f.porDia.length > 30 ? 'Últimos 30 dias operados' : undefined}><Barras texto={sinal} curto={(v) => (Math.abs(v) >= 100 ? `${v < 0 ? '−' : '+'}${num(Math.abs(v))}` : sinal(v))} itens={f.porDia.slice(-30).map((d) => ({ rotulo: ddmm(d.dia), valor: d.resultado, tom: tomDe(d.resultado) }))} /></Bloco>
          <Bloco titulo="Resultado por horário" nota="Horário de Brasília"><Barras texto={sinal} curto={(v) => (Math.abs(v) >= 100 ? `${v < 0 ? '−' : '+'}${num(Math.abs(v))}` : sinal(v))} itens={f.porHora.map((h) => ({ rotulo: `${h.hora}h`, valor: h.resultado, tom: tomDe(h.resultado) }))} /></Bloco>
          <Bloco titulo="Por ativo"><Tabela cab={['Ativo', 'Operações', 'Acerto', 'Resultado']} linhas={f.porAtivo.map((x) => [<b>{ativo(x.ativo)}</b>, num(x.operacoes), `${pct(x.ganhas, x.operacoes)}%`, <V v={x.resultado} />])} /></Bloco>
        </>}
        <Bloco titulo="Conta demo, sempre separada">{f.demo.operacoes ? <p className="fdn-frase">{plural(f.demo.sessoes, 'sessão', 'sessões')} de I.A., {plural(f.demo.operacoes, 'operação', 'operações')} no total e resultado de <b className={cor(f.demo.resultado)}>{usd(f.demo.resultado)}</b>.</p> : <Vazio>Nunca operou na conta demo.</Vazio>}</Bloco>
      </>
      case 'receita': return <>
        <Resumo itens={[
          ['Markup total', usd(f.real.markup), medias?.markupTipico ? `Cliente típico: ${usd(medias.markupTipico)}` : 'Conta real'],
          ['Sobre o que depositou', c.depositou ? `${pct(f.real.markup, c.depositou)}%` : '—', `${usd(c.depositou)} depositados`],
          ['Por dia operado', c.diasOperados ? usd(f.real.markup / c.diasOperados) : '—', plural(c.diasOperados, 'dia operando', 'dias operando')],
          ['Produtos', f.compras.length ? num(f.compras.length) : 'Nenhum', f.compras.length ? f.compras.map((x) => x.produto).join(', ') : 'Sem compra registrada'],
        ]} />
        <div className="fdn-dupla">
          <Bloco titulo="De onde veio o markup">{f.real.operacoes ? <MarkupPorNome f={f} /> : <Vazio>Nenhuma operação em conta real.</Vazio>}</Bloco>
          <Bloco titulo="Quanto cada depósito rendeu">{f.depositos.length ? <Tabela cab={['Depósito', 'Valor', 'Markup']} linhas={f.depositos.map((d) => [`${d.k}º, em ${diaMes(d.em)}`, usd(d.valor), num(d.markup, 2)])} /> : <Vazio>Nenhum depósito ainda.</Vazio>}</Bloco>
        </div>
      </>
      case 'comportamento': return f.real.operacoes ? <>
        <div className="fdn-dupla">
          <Bloco titulo="Depois de cair no stop"><Fatos itens={[['Stops', num(stop?.vezes ?? 0)], ['Religou em menos de 3 min', plural(stop?.religou ?? 0, 'vez', 'vezes')], ['Redepositou em até 1 hora', plural(c.re.filter((d) => antesDoDeposito(f, d).tom === 'stop').length, 'vez', 'vezes')], ['Perda média por stop', stop ? usd(stop.media) : '—']]} /></Bloco>
          <Bloco titulo="Depois de bater a meta"><Fatos itens={[['Metas batidas', num(meta?.vezes ?? 0)], ['Religou em menos de 3 min', plural(meta?.religou ?? 0, 'vez', 'vezes')], ['Ganho médio por meta', meta ? usd(meta.media) : '—'], ['Meta mais usada', f.limites.metaComum ? usd(f.limites.metaComum) : '—']]} /></Bloco>
        </div>
        <Bloco titulo="Horários em que mais opera" nota="Quantidade de operações, horário de Brasília"><Barras texto={(v) => num(v)} itens={f.porHora.map((h) => ({ rotulo: `${h.hora}h`, valor: h.operacoes }))} /></Bloco>
        {f.real.maiorGanho !== null && <Bloco titulo="Extremos"><Fatos itens={[['Maior ganho em uma operação', <span className={cor(f.real.maiorGanho)}>{usd(f.real.maiorGanho)}</span>], ['Maior perda em uma operação', <span className={cor(f.real.maiorPerda ?? 0)}>{usd(f.real.maiorPerda ?? 0)}</span>], ['Entrada média', usd(f.real.entradaMedia ?? 0)], ['Última operação real', f.real.ultima ? diaHora(f.real.ultima) : '—']]} /></Bloco>}
      </> : <Bloco><Vazio>O comportamento aparece depois da primeira operação em conta real.</Vazio></Bloco>
      case 'estudo': return <>
        <Resumo itens={[
          ['Aulas concluídas', `${num(f.aulas.concluidas)} de ${num(f.aulas.total)}`, `${duracao(f.aulas.segundos * 1000)} assistindo`],
          ['Lives', num(f.lives.quantas), f.lives.ultima ? `${duracao(f.lives.segundos * 1000)} · a última em ${diaMes(f.lives.ultima)}` : 'Nenhuma ainda'],
          ['Tempo na plataforma', duracao(f.cliente.segundos * 1000), plural(f.cliente.acessos, 'acesso', 'acessos')],
          ['Dias ativos', num(f.uso.dias), f.uso.aparelhos.map(maiuscula).join(' e ') || 'Nunca entrou'],
        ]} />
        {f.uso.telas.length > 0 && <Bloco titulo="Telas em que passa mais tempo"><Barras texto={(v) => (v >= 3600 ? `${num(v / 3600, 1)} h` : `${num(v / 60)} min`)} itens={f.uso.telas.map((t) => ({ rotulo: TELA[t.pagina] ?? maiuscula(t.pagina), valor: t.segundos }))} /></Bloco>}
        {f.aulas.faltam.length > 0 && f.aulas.concluidas > 0 && <Bloco titulo="Aulas que faltam"><p className="fdn-frase">{f.aulas.faltam.slice(0, 12).join(' · ')}{f.aulas.faltam.length > 12 ? ` e mais ${num(f.aulas.faltam.length - 12)}` : ''}</p></Bloco>}
      </>
      case 'contato': return <Bloco titulo="Canais"><Fatos itens={[
        ['WhatsApp comercial', f.contato.whatsapp ? `Conversa desde ${diaMes(f.contato.whatsapp)}` : 'Nenhuma conversa ligada ao cadastro'],
        ['Assessor no WhatsApp', f.contato.assessor ? `Confirmado em ${diaMes(f.contato.assessor)}` : 'Não ativado'],
        ['Suporte', f.contato.suporte ? `${plural(f.contato.suporte, 'conversa', 'conversas')}${f.contato.suporteAberto ? `, ${num(f.contato.suporteAberto)} em aberto` : ''} · a última em ${diaMes(f.contato.suporteUltima!)}` : 'Nenhuma conversa'],
        ['Notificações', f.contato.notificacoes ? `Ativadas em ${plural(f.contato.notificacoes, 'aparelho', 'aparelhos')}` : 'Não ativadas'],
      ]} /></Bloco>
      case 'cadastro': return <Bloco titulo="De onde veio"><Fatos itens={[
        ['Origem', origem ? origem.titulo : 'Não informado'], ...(origem?.detalhe ? [['Detalhe', origem.detalhe] as [string, ReactNode]] : []),
        ['Primeira visita', cliente.origem?.primeiraEm ? diaHora(cliente.origem.primeiraEm) : 'Não informado'], ['Cadastro', diaHora(f.cliente.criadoEm)],
        ['Conta real da Deriv', f.conta.conectadaEm ? `Conectada em ${diaHora(f.conta.conectadaEm)}` : 'Não conectada'],
      ]} /></Bloco>
      case 'linha': return <LinhaDoTempo f={f} />
    }
  }

  return createPortal(<div className="fdn" role="dialog" aria-modal="true" aria-label={`Ficha de ${nome}`} ref={pagina} tabIndex={-1}>
    <div className="fdn-pag">
      <button type="button" className="fdn-volta" onClick={fechar}>← Clientes</button>
      <header className="fdn-cartao fdn-topo">
        {f?.cliente.foto && !semFoto ? <img className="fdn-foto" src={f.cliente.foto} alt="" onError={() => setSemFoto(true)} /> : <span className="fdn-foto" aria-hidden>{iniciais}</span>}
        <div className="fdn-quem"><h2>{nome}</h2><div className="fdn-selos">
          {selo && <span className={`s-${selo.tom}`}>{selo.texto}</span>}
          {(f?.cliente.categoria ?? cliente.categoria) && <span className="s-plano">{maiuscula((f?.cliente.categoria ?? cliente.categoria)!)}</span>}
          {f && <span>{parceiro ? `Parceiro ${parceiro.split(' ')[0]}` : 'Sem parceiro'}</span>}
          {origem && <span>{origem.titulo}</span>}
          <span>Cadastro há {plural(diasDeCalendario(cliente.criadoEm, Date.now()), 'dia', 'dias')}</span>
        </div></div>
        <div className="fdn-acoes">
          {telefone && <button type="button" className="cheio" onClick={() => window.dispatchEvent(new CustomEvent('whatsapp:conversar', { detail: { numero: telefone, nome } }))}>WhatsApp</button>}
          {abrirSuporte && <button type="button" onClick={abrirSuporte}>Suporte</button>}
          <button type="button" onClick={() => abrirCamada(() => setEditando(true))}>Editar</button>
        </div>
      </header>

      {erro && !f ? <div className="fdn-cartao fdn-bloco fdn-erro"><p>{erro}</p><button type="button" className="fdn-mais" onClick={() => setVez((v) => v + 1)}>Tentar de novo</button></div>
        : !f || !leitura ? <div className="fdn-cartao fdn-bloco fdn-lendo" aria-busy="true">Lendo a ficha completa…</div> : <>
        <section className="fdn-cartao fdn-numeros" aria-label="Números principais">{numeros.map((x) => (
          <button type="button" key={x.id} onClick={() => abrirCamada(() => setAberto(x.id))}><span className="k">{x.nome}<i aria-hidden>›</i></span><b className={x.tom ?? ''}>{x.valor}</b><small>{x.nota}</small></button>))}</section>

        <section className="fdn-cartao fdn-bloco"><h3>O caminho do cliente</h3><ol className="fdn-caminho" style={{ gridTemplateColumns: `repeat(${passos.length}, minmax(0, 1fr))` }}>{passos.map((p, i) => {
          const prox = passos[i + 1]
          const longe = prox && Date.parse(prox.em) - Date.parse(p.em) >= 7 * 864e5 && prox.nome !== 'Último acesso'
          return <li key={`${p.nome}${p.em}`} className={p.tom}><b>{p.nome}</b><small>{p.detalhe}</small>{prox && <span className={longe ? 'longe' : ''}>{entre(p.em, prox.em)}</span>}</li>
        })}</ol></section>

        <div className="fdn-dupla topo">
          <Bloco titulo="O que os dados dizem">
            {leitura.frases.length ? <ul className="fdn-diz">{leitura.frases.map((l) => <li key={l.titulo}><b>{l.titulo}</b><span>{l.prova}</span></li>)}</ul> : <Vazio>Ainda há poucos dados para tirar uma conclusão.</Vazio>}
            <p className="fdn-prox"><b>Próximo passo sugerido:</b> {leitura.proximo}</p>
          </Bloco>
          <Bloco titulo="Saldo dia a dia">{f.saldoPorDia.length > 1 && <p className="fdn-nota cima">Conta real. Pontos dourados são depósitos; vermelhos, quando zerou.</p>}<GraficoDoSaldo f={f} /></Bloco>
        </div>

        <nav className="fdn-abas" role="tablist" aria-label="Assuntos da ficha">{ABAS.map(([id, t]) => <button type="button" role="tab" aria-selected={aba === id} key={id} className={aba === id ? 'on' : ''} onClick={(e) => { setAba(id); e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'center' }) }}>{t}</button>)}</nav>
        <div className="fdn-painel" role="tabpanel">
          {conteudo()}
          {/* sempre montado: os registros completos são lidos uma vez só */}
          <div className="fdn-registros" hidden={aba === 'linha' || aba === 'comportamento'}><PerfilCliente sessao={sessao} userId={cliente.userId} so={aba === 'linha' ? 'comportamento' : aba} /></div>
        </div>
      </>}
    </div>

    {camada && <div className="fdn-fundo" onMouseDown={() => { if (!travada) { setAberto(null); setEditando(false) } }}>
      <aside className={editando ? 'fdn-gaveta larga adm-modal-ficha' : 'fdn-gaveta'} role="dialog" aria-modal="true" aria-label={editando ? 'Editar cliente' : numeros.find((x) => x.id === aberto)?.nome} onMouseDown={(e) => e.stopPropagation()}>
        <header><div><h2>{editando ? 'Editar cliente' : numeros.find((x) => x.id === aberto)?.nome}</h2>{aberto && <b className={numeros.find((x) => x.id === aberto)?.tom ?? ''}>{numeros.find((x) => x.id === aberto)?.valor}</b>}</div><button type="button" ref={botaoFechar} onClick={() => { setAberto(null); setEditando(false) }}>Fechar</button></header>
        {editando ? <div className="fdn-edicao">{edicao}</div> : aberto && historia(aberto)}
      </aside>
    </div>}
  </div>, document.body)
}
