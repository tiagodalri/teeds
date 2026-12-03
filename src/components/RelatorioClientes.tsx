import { useEffect, useMemo, useState } from 'react'
import type { SessaoTeeds } from '../core/teeds/conta'
import {
  conferenciaComissao, operacoesDoCliente, relatorioClientesPorConta,
  type DiaConferencia, type JanelaDeDias, type LinhaClientePorConta, type MedidasDaConta, type OperacaoRoboRegistro,
} from '../core/teeds/clientes'
import { MARCA } from '../marca'
import { IconeFechar } from './IconeFechar'
import { NomeDoRobo } from './NomeDoRobo'
import './ordem-relatorio-clientes.css'

/**
 * Resultados por cliente — a tela que responde três perguntas do admin:
 * quanto cada cliente operou, quanto ganhou ou perdeu, e quanto rendeu de
 * comissão. Tudo agregado no banco (`teeds_relatorio_clientes`); o navegador
 * recebe uma linha por cliente, nunca o histórico inteiro.
 *
 * Dois números de comissão convivem aqui e nunca se misturam:
 *  - calculada: 3% do pagamento, cliente a cliente (nosso)
 *  - oficial:   o total do app por dia, que a Deriv informa (dela)
 * A Deriv não quebra por cliente, então a conferência é por dia.
 */

const usd = (v: number, sinal = false) =>
  `${sinal && v > 0 ? '+' : ''}US$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const inteiro = (v: number) => v.toLocaleString('pt-BR')
/** Número com vírgula decimal (pt-BR): "12,50", nunca "12.50". */
const dec = (v: number, casas = 2) => v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })
const diaBr = (iso: string | null) => iso ? new Date(`${iso}T12:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '—'
const horaBr = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
const classe = (v: number) => v > 0 ? 'positivo' : v < 0 ? 'negativo' : ''

/*
  PERÍODO E FILTROS (03/12/2026, Tiago: "quero mais filtros aqui, personalizados etc. datas etc").

  O período deixou de ser só 7, 30 ou 90 dias: tem hoje, ontem, este mês, mês
  passado e "Escolher datas" (de/até). Tudo em dia de Brasília, o mesmo dia
  da comissão. O período é o único filtro que vai ao banco.

  Os outros (busca, resultado, origem, comissão mínima) filtram a lista que já
  chegou, e os cartões do topo somam só o que sobrou na lista: o número de cima
  é sempre a soma das linhas de baixo. A conferência com a Deriv é do app
  inteiro, por dia, então só o período vale para ela.
*/
type Periodo = 'hoje' | 'ontem' | 7 | 30 | 90 | 'mes' | 'mesPassado' | 'personalizado'
const PERIODOS: Array<[Periodo, string]> = [
  ['hoje', 'Hoje'], ['ontem', 'Ontem'], [7, '7 dias'], [30, '30 dias'], [90, '90 dias'],
  ['mes', 'Este mês'], ['mesPassado', 'Mês passado'], ['personalizado', 'Escolher datas'],
]
const diaSp = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' })
const hojeSp = () => diaSp.format(Date.now())
const somarDias = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10)
function janelaDo(periodo: Periodo, de: string, ate: string, hoje: string): JanelaDeDias {
  switch (periodo) {
    case 'hoje': return { de: hoje, ate: hoje }
    case 'ontem': { const o = somarDias(hoje, -1); return { de: o, ate: o } }
    case 'mes': return { de: `${hoje.slice(0, 8)}01`, ate: hoje }
    case 'mesPassado': { const fim = somarDias(`${hoje.slice(0, 8)}01`, -1); return { de: `${fim.slice(0, 8)}01`, ate: fim } }
    case 'personalizado': return de <= ate ? { de, ate } : { de: ate, ate: de }
    default: return { de: somarDias(hoje, -(periodo - 1)), ate: hoje }
  }
}
/** O período em palavras, para os títulos: "7 dias", "Ontem", "01/11 a 15/11". */
function rotuloDo(periodo: Periodo, j: JanelaDeDias): string {
  if (periodo === 'personalizado') return j.de === j.ate ? diaBr(j.de) : `${diaBr(j.de)} a ${diaBr(j.ate)}`
  return PERIODOS.find(([id]) => id === periodo)![1]
}

type FiltroResultado = 'todos' | 'lucro' | 'prejuizo'
const RESULTADOS: Array<[FiltroResultado, string]> = [['todos', 'Todos'], ['lucro', 'No lucro'], ['prejuizo', 'No prejuízo']]
type FiltroOrigem = 'todas' | 'ia' | 'manual'
const NOME_IA = MARCA.vocabularioIA ? 'I.A.' : 'robôs'
const ORIGENS: Array<[FiltroOrigem, string]> = [['todas', 'Todas'], ['ia', `Com ${NOME_IA}`], ['manual', 'Só manual']]
const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/*
  CONTA REAL E DEMONSTRAÇÃO NÃO SE SOMAM.

  Antes a tela tinha um "Incluir contas de demonstração" marcado por padrão, e
  os números saíam somados: a "Comissão calculada" anunciava US$ 23.547,45
  quando só US$ 25,38 eram de verdade — 685 operações reais contra 31.741 de
  demonstração no mesmo período. O destaque da tela era ficção.

  Agora são três escolhas explícitas, e o padrão é CONTA REAL: é o dinheiro que
  existe. Em "Lado a lado" nada é somado — cada número aparece duas vezes,
  rotulado, porque US$ 1 de demonstração não vale US$ 1.
*/
type Conta = 'real' | 'demo' | 'ambas'
const CONTAS: Array<[Conta, string]> = [['real', 'Conta real'], ['demo', 'Demonstração'], ['ambas', 'Lado a lado']]
/** O lado que manda nos totais e na ordenação quando os dois aparecem. */
const principal = (l: LinhaClientePorConta, conta: Conta): MedidasDaConta => conta === 'demo' ? l.demo : l.real
const operou = (m: MedidasDaConta) => m.operacoes > 0 || m.operacoesRobos > 0
const VAZIO: MedidasDaConta = { contas: 0, operacoes: 0, entradas: 0, pagamentos: 0, resultado: 0, comissao: 0, operacoesRobos: 0, resultadoRobos: 0, markupRobos: 0, ultimoDia: null }
const somaDoLado = (linhas: LinhaClientePorConta[], lado: 'real' | 'demo'): MedidasDaConta =>
  linhas.reduce((s, l) => {
    const m = l[lado]
    return { contas: s.contas + m.contas, operacoes: s.operacoes + m.operacoes, entradas: s.entradas + m.entradas,
      pagamentos: s.pagamentos + m.pagamentos, resultado: s.resultado + m.resultado, comissao: s.comissao + m.comissao,
      operacoesRobos: s.operacoesRobos + m.operacoesRobos, resultadoRobos: s.resultadoRobos + m.resultadoRobos,
      markupRobos: s.markupRobos + m.markupRobos, ultimoDia: null }
  }, { ...VAZIO })
const MAX_LINHAS_EXTRATO = 400
/** O PostgREST devolve no maximo 1000 linhas por chamada — o extrato e "as ultimas 1000", nao "todas". */
const TETO_CONSULTA = 1000

/*
  ORDENAR PELO TÍTULO DA COLUNA (12/11/2026, Tiago).

  Clicar num título ordena por ele; clicar de novo inverte. Número começa do
  maior, o nome do cliente começa de A a Z. Antes do primeiro clique a lista
  fica na ordem que o banco devolve, a de sempre.

  A comparação usa os números de verdade (`MedidasDaConta`), nunca o texto
  formatado: "US$ 4.332,20" comparado como texto põe 9 antes de 10.000. Em
  "Lado a lado" ordena pela conta real, o mesmo lado que manda nos totais.
  Quem não tem o valor (último dia vazio) fica sempre no fim, nos dois sentidos.
*/
type ColCliente = 'nome' | 'contas' | 'operacoes' | 'entradas' | 'pagamentos' | 'resultado' | 'comissao' | 'robos' | 'ultimoDia'
type Direcao = 'asc' | 'desc'
interface Ordem { col: ColCliente; dir: Direcao }
const COLUNAS: Array<[ColCliente, string]> = [
  ['nome', 'Cliente'], ['contas', 'Contas'], ['operacoes', 'Operações'], ['entradas', 'Entradas'], ['pagamentos', 'Pagamentos'],
  ['resultado', 'Resultado'], ['comissao', 'Comissão'], ['robos', MARCA.vocabularioIA ? 'I.A.' : 'Robôs'], ['ultimoDia', 'Último dia'],
]
const TEXTOS: ColCliente[] = ['nome']
function valorDaColuna(l: LinhaClientePorConta, col: ColCliente, conta: Conta): string | number | null {
  const m = principal(l, conta === 'ambas' ? 'real' : conta)
  switch (col) {
    case 'nome': return (l.nome || l.email || '').trim() || null
    case 'contas': return m.contas
    case 'operacoes': return m.operacoes
    case 'entradas': return m.entradas
    case 'pagamentos': return m.pagamentos
    case 'resultado': return m.resultado
    case 'comissao': return m.comissao
    case 'robos': return m.operacoesRobos
    case 'ultimoDia': { const d = conta === 'demo' ? l.demo.ultimoDia : m.ultimoDia; return d ? Date.parse(`${d}T12:00:00Z`) : null }
  }
}
function ordenarClientes(lista: LinhaClientePorConta[], ordem: Ordem | null, conta: Conta): LinhaClientePorConta[] {
  if (!ordem) return lista
  const s = ordem.dir === 'asc' ? 1 : -1
  return [...lista].sort((a, b) => {
    const x = valorDaColuna(a, ordem.col, conta), y = valorDaColuna(b, ordem.col, conta)
    if (x === y) return 0
    if (x === null) return 1
    if (y === null) return -1
    return s * (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'pt-BR', { sensitivity: 'base' }))
  })
}
/** Clicar na mesma coluna inverte; numa nova, número começa do maior e texto de A a Z. */
const alternar = (atual: Ordem | null, col: ColCliente): Ordem =>
  atual?.col === col ? { col, dir: atual.dir === 'asc' ? 'desc' : 'asc' } : { col, dir: TEXTOS.includes(col) ? 'asc' : 'desc' }

export function RelatorioClientes({ sessao }: { sessao: SessaoTeeds }) {
  const [periodo, setPeriodo] = useState<Periodo>(30)
  const hoje = hojeSp()
  const [de, setDe] = useState(() => somarDias(hojeSp(), -29))
  const [ate, setAte] = useState(hojeSp)
  const janela = useMemo(() => janelaDo(periodo, de, ate, hoje), [periodo, de, ate, hoje])
  const rotulo = rotuloDo(periodo, janela)
  const [busca, setBusca] = useState('')
  const [resultado, setResultado] = useState<FiltroResultado>('todos')
  const [origem, setOrigem] = useState<FiltroOrigem>('todas')
  const [minimo, setMinimo] = useState('')
  /* Começa em conta real: é o dinheiro que existe. */
  const [conta, setConta] = useState<Conta>('real')
  const [linhas, setLinhas] = useState<LinhaClientePorConta[]>([])
  const [conferencia, setConferencia] = useState<DiaConferencia[]>([])
  const [carregando, setCarregando] = useState(false)
  const [aberto, setAberto] = useState<LinhaClientePorConta | null>(null)
  /* null = a ordem de sempre, a do banco, até alguém clicar num título. */
  const [ordem, setOrdem] = useState<Ordem | null>(null)

  /* O período muda a consulta; a conta NÃO. Os dois lados vêm sempre do banco,
     separados, e trocar de conta só muda o que a tela mostra — sem ida à rede
     e sem chance de os números de um lado ficarem de outra consulta. */
  useEffect(() => {
    let vivo = true
    setCarregando(true)
    /* Digitando a data, cada tecla troca o valor: espera um instante antes de ir ao banco. */
    const t = window.setTimeout(() => {
      Promise.all([relatorioClientesPorConta(sessao, janela), conferenciaComissao(sessao, janela)])
        .then(([r, c]) => { if (vivo) { setLinhas(r); setConferencia(c) } })
        .finally(() => vivo && setCarregando(false))
    }, periodo === 'personalizado' ? 400 : 0)
    return () => { vivo = false; window.clearTimeout(t) }
  }, [sessao.token, janela.de, janela.ate])

  const minimoNum = Math.max(0, Number(minimo.replace(',', '.')) || 0)
  const termo = semAcento(busca.trim())
  /* Quem operou no período e passa nos filtros. Os filtros olham o lado que
     manda na tela: a conta real, ou a demonstração quando só ela aparece. */
  const filtradas = useMemo(() => linhas.filter((l) => {
    if (!(conta === 'ambas' ? (operou(l.real) || operou(l.demo)) : operou(principal(l, conta)))) return false
    const m = principal(l, conta === 'ambas' ? 'real' : conta)
    if (termo && !semAcento(`${l.nome ?? ''} ${l.email ?? ''}`).includes(termo)) return false
    if (resultado === 'lucro' && !(m.resultado > 0)) return false
    if (resultado === 'prejuizo' && !(m.resultado < 0)) return false
    if (origem === 'ia' && !(m.operacoesRobos > 0)) return false
    if (origem === 'manual' && !(m.operacoes > 0 && m.operacoesRobos === 0)) return false
    if (minimoNum > 0 && m.comissao < minimoNum) return false
    return true
  }), [linhas, conta, termo, resultado, origem, minimoNum])

  /* Cada filtro ligado vira um selo que sai com um toque. */
  const selos: Array<[string, () => void]> = []
  if (termo) selos.push([`Busca: ${busca.trim()}`, () => setBusca('')])
  if (resultado !== 'todos') selos.push([resultado === 'lucro' ? 'No lucro' : 'No prejuízo', () => setResultado('todos')])
  if (origem !== 'todas') selos.push([origem === 'ia' ? `Com ${NOME_IA}` : 'Só manual', () => setOrigem('todas')])
  if (minimoNum > 0) selos.push([`Comissão a partir de ${usd(minimoNum)}`, () => setMinimo('')])
  const limpar = () => { setBusca(''); setResultado('todos'); setOrigem('todas'); setMinimo('') }

  const totais = useMemo(() => {
    const ativos = filtradas
    const lado = (l: 'real' | 'demo') => somaDoLado(ativos, l)
    const m = conta === 'demo' ? lado('demo') : lado('real')
    return {
      clientes: ativos.length,
      real: lado('real'), demo: lado('demo'), vendo: m,
      ganhando: ativos.filter((l) => principal(l, conta === 'ambas' ? 'real' : conta).resultado > 0).length,
      perdendo: ativos.filter((l) => principal(l, conta === 'ambas' ? 'real' : conta).resultado < 0).length,
      semResultado: ativos.reduce((s, l) => s + l.diasSemResultado, 0),
    }
  }, [filtradas, conta])

  const visiveis = useMemo(() => ordenarClientes(filtradas, ordem, conta), [filtradas, ordem, conta])

  const oficialTotal = conferencia.reduce((s, d) => s + d.oficial, 0)
  const calculadaTotal = conferencia.reduce((s, d) => s + d.calculada, 0)
  const temOficial = conferencia.some((d) => d.oficial > 0)
  /* Só houve demonstração no período: não há comissão a conferir, e a
     ausência do número oficial está certa. */
  const soDemo = conferencia.length > 0 && conferencia.every((d) => d.soDemo)

  return <>
    <div className="rc-filtros">
      <div className="rc-periodo" role="group" aria-label="Período">{PERIODOS.map(([p, nome]) => <button key={p} className={periodo === p ? 'on' : ''} aria-pressed={periodo === p} onClick={() => setPeriodo(p)}>{nome}</button>)}</div>
      {periodo === 'personalizado' && <div className="rc-datas">
        <label><span>De</span><input type="date" value={de} max={hoje} onChange={(e) => e.target.value && setDe(e.target.value)} /></label>
        <label><span>Até</span><input type="date" value={ate} max={hoje} onChange={(e) => e.target.value && setAte(e.target.value)} /></label>
      </div>}
      <div className="rc-conta" role="group" aria-label="Tipo de conta">
        {CONTAS.map(([id, nome]) => <button key={id} className={conta === id ? 'on' : ''} aria-pressed={conta === id} onClick={() => setConta(id)}>{nome}</button>)}
      </div>
      {carregando && <span className="rc-carregando">Atualizando…</span>}
    </div>

    <div className="rc-filtros rc-finos">
      <label className="rc-busca"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar cliente por nome ou e-mail" aria-label="Buscar cliente" /></label>
      <div className="rc-periodo" role="group" aria-label="Resultado do cliente">
        {RESULTADOS.map(([id, nome]) => <button key={id} className={resultado === id ? 'on' : ''} aria-pressed={resultado === id} onClick={() => setResultado(id)}>{nome}</button>)}
      </div>
      <div className="rc-periodo" role="group" aria-label="Como operou">
        {ORIGENS.map(([id, nome]) => <button key={id} className={origem === id ? 'on' : ''} aria-pressed={origem === id} onClick={() => setOrigem(id)}>{nome}</button>)}
      </div>
      <label className="rc-minimo"><span>Comissão mínima US$</span>
        <input type="text" inputMode="decimal" value={minimo} onChange={(e) => setMinimo(e.target.value.replace(/[^0-9.,]/g, ''))} placeholder="0,00" aria-label="Comissão mínima em dólares" /></label>
    </div>
    {selos.length > 0 && <div className="rc-selos" aria-live="polite">
      <span>Os números abaixo somam só quem passa nos filtros:</span>
      {selos.map(([texto, tirar]) => <button key={texto} type="button" onClick={tirar} title="Tirar este filtro">{texto}<i aria-hidden="true">×</i></button>)}
      <button type="button" className="rc-limpar" onClick={limpar}>Limpar filtros</button>
    </div>}

    <div className="adm-kpis">
      <article><span>Clientes que operaram</span><strong>{totais.clientes}</strong><small>{conta === 'demo' ? 'Em demonstração' : `${totais.ganhando} no lucro · ${totais.perdendo} no prejuízo`}</small></article>
      {/* Cada cartão mostra UM mundo por vez. Em "Lado a lado" os dois aparecem
          na mesma ficha, um sobre o outro — nunca somados numa cifra só. */}
      <article><span>Operações · {rotulo}</span>
        <strong>{inteiro(totais.vendo.operacoes)}</strong>
        <small>{conta === 'ambas' ? `${inteiro(totais.demo.operacoes)} em demonstração` : conta === 'demo' ? 'Dinheiro fictício' : 'Só contas reais'}</small></article>
      <article className={totais.vendo.resultado >= 0 ? 'ok' : 'perigo'}><span>Resultado dos clientes</span>
        <strong>{usd(totais.vendo.resultado, true)}</strong>
        <small>{conta === 'ambas' ? `${usd(totais.demo.resultado, true)} em demonstração` : conta === 'demo' ? 'Resultado fictício' : 'O que ganharam ou perderam de verdade'}</small></article>
      <article className="alerta"><span>Comissão {conta === 'demo' ? 'simulada' : 'calculada'}</span>
        <strong>{usd(totais.vendo.comissao)}</strong>
        <small>{conta === 'ambas' ? `${usd(totais.demo.comissao)} seria em demonstração` : conta === 'demo' ? 'Não entra no caixa' : 'Comissão de verdade'}</small></article>
    </div>

    {totais.semResultado > 0 && <div className="rc-aviso">
      <b>Resultado parcial.</b> {totais.semResultado} {totais.semResultado === 1 ? 'dia foi gravado' : 'dias foram gravados'} pela varredura antiga, que só conhecia a comissão — o resultado desses dias aparece como zero. Eles são recalculados quando o cliente abre a Gestão de novo.
    </div>}

    <section className="admin-card full">
      <header><div><span className="rot">Por cliente · {rotulo} · {conta === 'real' ? 'conta real' : conta === 'demo' ? 'demonstração' : 'real e demonstração, lado a lado'}</span><h3>Quem operou, quanto sobrou, quanto rendeu</h3></div><small>{visiveis.length} {visiveis.length === 1 ? 'cliente' : 'clientes'}{linhas.length >= TETO_CONSULTA ? ` · lista cortada nos ${inteiro(TETO_CONSULTA)} primeiros` : ''}</small></header>
      {/* No celular a tabela vira cartões e o cabeçalho some: a ordem vai para um seletor. */}
      <label className="rc-ordem-cel"><span>Ordenar</span>
        <select value={ordem ? `${ordem.col}:${ordem.dir}` : ''} onChange={(e) => { const [col, dir] = e.target.value.split(':'); setOrdem(col ? { col: col as ColCliente, dir: dir as Direcao } : null) }}>
          <option value="">Ordem padrão</option>
          {COLUNAS.flatMap(([c, r]) => TEXTOS.includes(c)
            ? [<option key={`${c}a`} value={`${c}:asc`}>{r} · de A a Z</option>, <option key={`${c}d`} value={`${c}:desc`}>{r} · de Z a A</option>]
            : [<option key={`${c}d`} value={`${c}:desc`}>{r} · maior primeiro</option>, <option key={`${c}a`} value={`${c}:asc`}>{r} · menor primeiro</option>])}
        </select>
      </label>
      <div className={`rc-tabela ${conta === 'ambas' ? 'lado-a-lado' : ''}`}>
        <div className="cab adm-cab-ordem rc-cab-ordem" role="row">
          {COLUNAS.map(([col, rotulo]) => {
            const ativa = ordem?.col === col
            return <span key={col} role="columnheader" aria-sort={ativa ? (ordem!.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
              <button type="button" className={ativa ? 'on' : ''} onClick={() => setOrdem((o) => alternar(o, col))} title={`Ordenar por ${rotulo}`}>
                {rotulo}<i aria-hidden="true">{ativa ? (ordem!.dir === 'asc' ? '▲' : '▼') : '⇅'}</i></button></span>
          })}
        </div>
        {visiveis.map((l) => {
          const m = principal(l, conta === 'ambas' ? 'real' : conta)
          const d = l.demo
          const dois = conta === 'ambas'
          /* Em "Lado a lado" a segunda linha de cada célula é a demonstração,
             sempre com a tarja `rc-demo-val`: a cor cinza e o rótulo são o que
             impedem alguém de ler US$ 23 mil de mentira como receita. */
          const par = (real: string, demo: string, cls?: string) =>
            <>{<span className={cls}>{real}</span>}{dois && <small className="rc-demo-val">{demo}</small>}</>
          return (
          <button key={l.userId} onClick={() => setAberto(l)}>
            <span className="adm-pessoa"><i>{(l.nome || l.email || '?')[0].toUpperCase()}</i><b>{l.nome || 'Sem nome'}<small>{l.email}</small></b></span>
            <span>{dois ? par(`${m.contas} ${m.contas === 1 ? 'real' : 'reais'}`, String(d.contas)) : <>{m.contas}<small>{conta === 'demo' ? 'demo' : 'real'}</small></>}</span>
            <span>{par(inteiro(m.operacoes), inteiro(d.operacoes))}</span>
            <span>{par(usd(m.entradas), usd(d.entradas))}</span>
            <span>{par(usd(m.pagamentos), usd(d.pagamentos))}</span>
            <span>{par(usd(m.resultado, true), usd(d.resultado, true), classe(m.resultado))}{l.diasSemResultado > 0 && <small title="dias gravados pela varredura antiga, sem resultado">{l.diasSemResultado}d sem resultado</small>}</span>
            <strong>{par(usd(m.comissao), usd(d.comissao))}</strong>
            <span>{par(inteiro(m.operacoesRobos), inteiro(d.operacoesRobos))}</span>
            <span>{diaBr(conta === 'demo' ? d.ultimoDia : m.ultimoDia)}</span>
          </button>
        )})}
        {!carregando && !visiveis.length && <div className="adm-vazio">{selos.length > 0 ? 'Nenhum cliente passa nesses filtros.' : `Nenhum cliente operou ${conta === 'demo' ? 'em demonstração ' : conta === 'real' ? 'em conta real ' : ''}nesse período.`}{selos.length > 0 && <> <button type="button" className="rc-limpar" onClick={limpar}>Limpar filtros</button></>}</div>}
      </div>
    </section>

    <section className="admin-card full rc-conferencia">
      <header>
        <div><span className="rot">Conferência · só conta real</span><h3>O nosso número e o da Deriv, dia a dia</h3></div>
        <div className="rc-totais"><span>Calculada <b>{usd(calculadaTotal)}</b></span><span>Oficial <b>{usd(oficialTotal)}</b></span>{temOficial && <span className={classe(calculadaTotal - oficialTotal)}>Diferença <b>{usd(calculadaTotal - oficialTotal, true)}</b></span>}</div>
      </header>
      {/*
        Falta o número oficial? Antes de acusar problema, é preciso saber por
        quê. Só uma das três razões é defeito.
      */}
      {!temOficial && (soDemo ? (
        <div className="rc-aviso neutro">
          <b>Nada a conferir ainda.</b> No período todo só houve operação em
          conta de demonstração, e demonstração não gera comissão. Assim que a
          primeira operação em conta real acontecer, a coluna oficial começa a
          preencher sozinha.
        </div>
      ) : (
        <div className="rc-aviso neutro">
          <b>O total oficial ainda não chegou.</b> A Deriv leva de uma a duas
          horas para publicar o número do dia — o de hoje quase sempre aparece
          vazio, e isso é atraso, não erro. Se um dia antigo continuar vazio,
          abra a aba <em>Comissões</em> uma vez: é ela que grava o número
          oficial, e só o dono do app consegue lê-lo.
        </div>
      ))}
      {conferencia.length > 0 && <div className="rc-tabela dias">
        <div className="cab"><span>Dia</span><span>Calculada</span><span>Oficial</span><span>Diferença</span><span>%</span><span>Operações</span><span>Clientes</span></div>
        {conferencia.map((d) => (
          <div key={d.dia}>
            <span>{diaBr(d.dia)}</span>
            <span>{usd(d.calculada)}</span>
            <span>{d.oficial ? usd(d.oficial) : <small>—</small>}</span>
            <span className={d.oficial ? classe(d.diferenca) : ''}>{d.oficial ? usd(d.diferenca, true) : <small>—</small>}</span>
            <span>{d.diferencaPct === null
              ? <small title={d.soDemo ? 'Só demonstração nesse dia — não gera comissão' : 'O número da Deriv ainda não chegou'}>—</small>
              : `${d.diferencaPct > 0 ? '+' : ''}${dec(d.diferencaPct)}%`}</span>
            <span>{inteiro(d.operacoes)}</span>
            <span>{d.clientes}</span>
          </div>
        ))}
      </div>}
      {!carregando && conferencia.length === 0 && <div className="adm-vazio">Nenhuma operação em conta real nesse período.</div>}
    </section>

    {aberto && <ExtratoCliente sessao={sessao} cliente={aberto} janela={janela} rotulo={rotulo} fechar={() => setAberto(null)} />}
  </>
}

/** O extrato de um cliente: as operações dos robôs, uma a uma, com os dois markups. */
function ExtratoCliente({ sessao, cliente, janela, rotulo, fechar }: { sessao: SessaoTeeds; cliente: LinhaClientePorConta; janela: JanelaDeDias; rotulo: string; fechar: () => void }) {
  const [ops, setOps] = useState<OperacaoRoboRegistro[] | null>(null)
  const [erroOps, setErroOps] = useState<string | null>(null)
  useEffect(() => {
    let vivo = true
    setErroOps(null)
    operacoesDoCliente(sessao, cliente.userId, janela).then((o) => vivo && setOps(o))
      .catch((e) => { if (vivo) { setErroOps((e as Error).message || 'Não foi possível carregar o extrato.'); setOps([]) } })
    return () => { vivo = false }
  }, [sessao.token, cliente.userId, janela.de, janela.ate])

  const resumo = useMemo(() => {
    const lista = ops ?? []
    const medidas = lista.filter((o) => o.markupDeriv !== null && o.markupDeriv !== undefined)
    return {
      vitorias: lista.filter((o) => o.ganhou).length,
      markupCalc: lista.reduce((s, o) => s + o.markup, 0),
      markupDeriv: medidas.reduce((s, o) => s + (o.markupDeriv ?? 0), 0),
      medidas: medidas.length,
      robos: [...new Set(lista.map((o) => o.roboNome))],
    }
  }, [ops])

  const visiveis = (ops ?? []).slice(0, MAX_LINHAS_EXTRATO)

  return <div className="adm-modal-fundo" onMouseDown={fechar}>
    <section className="adm-modal rc-extrato" onMouseDown={(e) => e.stopPropagation()}>
      <header>
        <div className="adm-pessoa"><i>{(cliente.nome || cliente.email || '?')[0].toUpperCase()}</i><b>{cliente.nome || 'Sem nome'}<small>{cliente.email}</small></b></div>
        <button onClick={fechar}><IconeFechar /></button>
      </header>
      <div className="adm-detail-kpis">
        <div><span>Operações · {rotulo}</span><b>{inteiro(cliente.real.operacoes)}</b>{cliente.demo.operacoes > 0 && <small className="rc-demo-val">{inteiro(cliente.demo.operacoes)} em demonstração</small>}</div>
        <div><span>Resultado</span><b className={classe(cliente.real.resultado)}>{usd(cliente.real.resultado, true)}</b>{cliente.demo.operacoes > 0 && <small className="rc-demo-val">{usd(cliente.demo.resultado, true)} em demonstração</small>}</div>
        <div><span>Comissão de verdade</span><b>{usd(cliente.real.comissao)}</b>{cliente.demo.comissao > 0 && <small className="rc-demo-val">{usd(cliente.demo.comissao)} seria em demonstração</small>}</div>
        <div><span>Contas</span><b>{cliente.real.contas} {cliente.real.contas === 1 ? 'real' : 'reais'}</b>{cliente.demo.contas > 0 && <small className="rc-demo-val">{cliente.demo.contas} demo</small>}</div>
      </div>
      <div className="rc-extrato-corpo">
        <div className="rc-extrato-resumo">
          <span className="rot">Extrato dos robôs</span>
          {ops === null ? <p>Carregando…</p> : erroOps ? <p role="alert">{erroOps} Feche e abra o extrato para tentar de novo.</p> : ops.length === 0
            ? <p>Nenhuma operação de robô registrada nesse período. O extrato operação a operação existe só para o que os robôs da {MARCA.prosa} executaram a partir de 04/09 — o que veio antes, ou foi manual, entra só nos totais do dia.</p>
            : <p>{ops.length >= TETO_CONSULTA ? <>Últimas <b>{inteiro(ops.length)}</b> operações <small>(teto da consulta — o cliente tem {inteiro(cliente.real.operacoesRobos + cliente.demo.operacoesRobos)} no período)</small></> : <>{inteiro(ops.length)} operações</>} · {resumo.vitorias} vitórias ({ops.length ? Math.round(resumo.vitorias / ops.length * 100) : 0}%) · {resumo.robos.join(', ')}<br />
              markup calculado <b>{usd(resumo.markupCalc)}</b> · markup medido pela Deriv <b>{resumo.medidas ? usd(resumo.markupDeriv) : '—'}</b> <small>({resumo.medidas} de {ops.length} operações com o valor da Deriv)</small></p>}
        </div>
        {visiveis.length > 0 && <div className="rc-tabela ops">
          <div className="cab"><span>Quando</span><span>Robô</span><span>Conta</span><span>Entrada → Pagamento</span><span>Resultado</span><span>Markup calc.</span><span>Markup Deriv</span></div>
          {visiveis.map((o) => (
            <div key={o.contractId}>
              <span>{horaBr(o.executadaEm)}</span>
              <span><NomeDoRobo nome={o.roboNome} id={o.roboId} /><small>{o.ativo} · {o.tipoContrato}</small></span>
              <span>{o.contaId}<small>{o.demo ? 'demo' : 'real'}</small></span>
              <span>{dec(o.entrada)} → {dec(o.pagamento)}</span>
              <span className={o.ganhou ? 'positivo' : 'negativo'}>{o.resultado > 0 ? '+' : ''}{dec(o.resultado)}</span>
              <span>{dec(o.markup, 4)}</span>
              <span>{o.markupDeriv === null || o.markupDeriv === undefined ? <small>Não informado</small> : dec(o.markupDeriv, 4)}</span>
            </div>
          ))}
          {(ops?.length ?? 0) > MAX_LINHAS_EXTRATO && <div className="adm-vazio">Mostrando as {MAX_LINHAS_EXTRATO} mais recentes de {inteiro(ops!.length)}.</div>}
        </div>}
      </div>
    </section>
  </div>
}
