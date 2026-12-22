/**
 * A nova ficha do cliente (22/12/2026, desenho aprovado em Mockups/ficha-do-cliente.html; só na GlobalFly).
 *
 * O banco (teeds_ficha_nova) devolve os fatos já somados; aqui ficam as contas de tela, o caminho e as frases de
 * "O que os dados dizem". Regras da casa:
 *  - resultado = I.A. + manual, só conta real; demo sempre à parte;
 *  - saque que volta em até 60 min com o mesmo valor "foi e voltou da carteira": não é saque nem redepósito;
 *  - frase só com o que os números provam, e nada é perguntado ao cliente.
 */
import { marcaAdmin } from './clientes'
import type { SessaoTeeds } from './conta'
import { SUPABASE } from './config'

export interface DepositoDaFicha {
  k: number; em: string; valor: number; saldoAntes: number; operacoes: number; resultado: number; markup: number; volume: number
  primeiraOp: string | null; stopEm: string | null; zerouEm: string | null; acabouEm: string | null
}
export interface EventoDaFicha { tipo: string; grupo: 'dinheiro' | 'operacao' | 'estudo' | 'outros'; em: string; d: Record<string, any> }
export interface FichaNovaDados {
  cliente: { nome: string | null; foto: string | null; categoria: string | null; parceiro: string | null; parceiroNome: string | null; telefone: string | null; criadoEm: string; vistoEm: string | null; acessos: number; segundos: number }
  conta: { conectadaEm: string | null; saldo: number | null; saldoDemo: number | null; lidoEm: string | null; reais: number }
  depositos: DepositoDaFicha[]
  saques: Array<{ em: string; valor: number }>
  idasVoltas: Array<{ em: string; valor: number; volta: string }>
  zerou: Array<{ em: string; sobrou: number; fora: boolean }>
  saldoPorDia: Array<{ conta: string; dia: string; saldo: number }>
  real: { operacoes: number; ganhas: number; volume: number; resultado: number; markup: number; primeira: string | null; ultima: string | null; maiorGanho: number | null; maiorPerda: number | null; entradaMedia: number | null; ia: number; manual: number; opsIa: number; opsManual: number }
  demo: { operacoes: number; resultado: number; sessoes: number }
  porNome: Array<{ nome: string; robo: string | null; fonte: 'ia' | 'manual'; operacoes: number; ganhas: number; resultado: number; markup: number }>
  porAtivo: Array<{ ativo: string | null; operacoes: number; ganhas: number; resultado: number }>
  porDia: Array<{ dia: string; operacoes: number; resultado: number; markup: number }>
  porHora: Array<{ hora: number; operacoes: number; resultado: number }>
  finais: Array<{ final: 'meta' | 'stop' | 'saldo' | 'parou'; vezes: number; media: number; total: number; religou: number }>
  limites: { metaMin: number | null; metaMax: number | null; metaComum: number | null; stopMin: number | null; stopMax: number | null }
  rodando: boolean
  aulas: { total: number; concluidas: number; segundos: number; primeira: string | null; ultima: string | null; faltam: string[] }
  lives: { quantas: number; segundos: number; ultima: string | null }
  uso: { dias: number; primeiro: string | null; aparelhos: string[]; telas: Array<{ pagina: string; segundos: number }> }
  contato: { suporte: number; suporteUltima: string | null; suporteAberto: number; whatsapp: string | null; assessor: string | null; notificacoes: number }
  compras: Array<{ produto: string; valor: number | null; em: string }>
  linha: EventoDaFicha[]
}
export interface MediasDaFicha { depositantes: number; redepositaram: number; redepositoMedio: number | null; primeiroMedio: number | null; depositouTipico: number | null; markupTipico: number | null }

async function rpc<T>(sessao: SessaoTeeds, nome: string, corpo: unknown): Promise<T> {
  const r = await fetch(`${SUPABASE.url}/rest/v1/rpc/${nome}`, {
    method: 'POST', headers: { apikey: SUPABASE.anonKey, Authorization: `Bearer ${sessao.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo),
  })
  if (!r.ok) throw new Error('Não foi possível ler a ficha agora. Tente de novo em instantes.')
  return r.json() as Promise<T>
}
export const lerFichaNova = (sessao: SessaoTeeds, userId: string) => rpc<FichaNovaDados | null>(sessao, 'teeds_ficha_nova', { p_marca: marcaAdmin(), p_user: userId })
export const lerMediasDaFicha = (sessao: SessaoTeeds) => rpc<MediasDaFicha | null>(sessao, 'teeds_ficha_nova_medias', { p_marca: marcaAdmin() })

/* ------------------------------------------------------------ formatos */

const BR = 'America/Sao_Paulo'
const DIA = 864e5
export const num = (v: number, casas = 0) => v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })
export const usd = (v: number) => `${v < 0 ? '−\u00a0' : ''}US$\u00a0${num(Math.abs(v), 2)}`
export const sinal = (v: number) => `${v < 0 ? '−' : v > 0 ? '+' : ''}${num(Math.abs(v), 2)}`
export const plural = (n: number, um: string, muitos: string) => `${num(n)} ${n === 1 ? um : muitos}`
export const diaMes = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { timeZone: BR, day: '2-digit', month: '2-digit' })
export const hora = (iso: string) => {
  const [h, m] = new Date(iso).toLocaleTimeString('pt-BR', { timeZone: BR, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).split(':')
  return `${Number(h)}h${m}`
}
export const diaHora = (iso: string) => `${diaMes(iso)}, ${hora(iso)}`
/** 'AAAA-MM-DD' (dia já em Brasília) em DD/MM. */
export const ddmm = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`
/** O tempo entre dois momentos: "4 min", "1 h 28", "15 h", "8 dias". */
export function duracao(ms: number): string {
  const min = Math.max(0, Math.floor(ms / 6e4))
  if (min < 1) return 'Menos de 1 min'
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  if (h < 10) return min % 60 ? `${h} h ${min % 60}` : `${h} h`
  if (h < 48) return `${h} h`
  return `${Math.floor(h / 24)} dias`
}
export const entre = (de: string, ate: string) => duracao(Date.parse(ate) - Date.parse(de))
const diaDeBrasilia = (t: number) => new Date(t).toLocaleDateString('en-CA', { timeZone: BR })
/** Quantas viradas de dia (em Brasília) entre dois momentos: "entrou ontem" é 1 mesmo com 3 horas de diferença. */
export const diasDeCalendario = (de: string, ate: number) => Math.max(0, Math.round((Date.parse(diaDeBrasilia(ate)) - Date.parse(diaDeBrasilia(Date.parse(de)))) / DIA))

/* ------------------------------------------------------------- contas */

export type TomDoSelo = 'ativo' | 'esfriando' | 'risco' | 'parado' | 'nunca'
export function seloDe(f: FichaNovaDados, agora = Date.now()): { tom: TomDoSelo; texto: string } {
  if (!f.cliente.vistoEm || !f.cliente.acessos) return { tom: 'nunca', texto: 'Nunca entrou' }
  const d = diasDeCalendario(f.cliente.vistoEm, agora)
  const quando = d === 0 ? 'entrou hoje' : d === 1 ? 'entrou ontem' : `${d} dias sem entrar`
  if (d <= 3) return { tom: 'ativo', texto: `Ativo · ${quando}` }
  if (d <= 7) return { tom: 'esfriando', texto: `Esfriando · ${quando}` }
  if (d <= 14) return { tom: 'risco', texto: `Em risco · ${quando}` }
  return { tom: 'parado', texto: `Parado · ${quando}` }
}

const soma = (l: number[]) => l.reduce((s, x) => s + x, 0)
export function contasDe(f: FichaNovaDados) {
  const depositou = soma(f.depositos.map((d) => d.valor))
  const re = f.depositos.filter((d) => d.k > 1)
  const redepositou = soma(re.map((d) => d.valor))
  const sacou = soma(f.saques.map((s) => s.valor))
  const idaVolta = soma(f.idasVoltas.map((s) => s.valor))
  // o que falta para a conta fechar foi ganho, perdido ou movido fora da nossa plataforma
  const fora = f.conta.saldo === null || !f.depositos.length ? 0 : f.conta.saldo - (depositou - sacou + f.real.resultado)
  const intervalos = re.map((d, i) => Date.parse(d.em) - Date.parse(f.depositos[i].em))
  return {
    depositou, redepositou, re, sacou, idaVolta, fora: Math.abs(fora) >= 0.5 ? fora : 0,
    redepositoMedio: re.length ? redepositou / re.length : null,
    maior: f.depositos.reduce<DepositoDaFicha | null>((m, d) => (!m || d.valor > m.valor ? d : m), null),
    intervaloMedio: intervalos.length ? soma(intervalos) / intervalos.length : null,
    ultimo: f.depositos[f.depositos.length - 1] ?? null,
    diasOperados: f.porDia.length, diasPositivos: f.porDia.filter((d) => d.resultado > 0).length,
  }
}

/** O saldo somado das contas reais, dia a dia (cada conta mantém o último valor conhecido). */
export function saldoDiario(f: FichaNovaDados): Array<{ dia: string; saldo: number }> {
  const porConta = new Map<string, number>()
  const fim = new Map<string, number>()
  for (const s of f.saldoPorDia) { porConta.set(s.conta, s.saldo); fim.set(s.dia, soma([...porConta.values()])) }
  return [...fim].map(([dia, saldo]) => ({ dia, saldo }))
}

export interface PassoDoCaminho { nome: string; detalhe: string; em: string; tom: '' | 'dinheiro' | 'perda' }
/** Do cadastro ao último acesso, em no máximo 10 passos: o que sobra no meio é resumido pelos mais recentes. */
export function caminhoDe(f: FichaNovaDados): PassoDoCaminho[] {
  type P = PassoDoCaminho & { peso: number }
  const p: P[] = [{ nome: 'Cadastro', detalhe: diaHora(f.cliente.criadoEm), em: f.cliente.criadoEm, tom: '', peso: 9 }]
  const por = (em: string | null, nome: string, peso: number, tom: P['tom'] = '', detalhe?: string) => { if (em) p.push({ nome, detalhe: detalhe ?? diaHora(em), em, tom, peso }) }
  por(f.aulas.primeira, '1ª aula', 5)
  por(f.conta.conectadaEm, 'Conectou a Deriv', 8)
  por(f.real.primeira, '1ª operação real', 7)
  const n = f.depositos.length
  f.depositos.forEach((d, i) => por(d.em, `${d.k}º depósito`, i === 0 ? 9 : i === 1 ? 7 : i === n - 1 ? 6 : 2 + i / n, 'dinheiro', `${diaMes(d.em)} · US$ ${num(d.valor, 2)}`))
  const z = f.zerou.filter((x) => !x.fora)
  z.forEach((x, i) => por(x.em, 'Zerou a banca', i === z.length - 1 ? 6.5 : 1 + i / z.length, 'perda'))
  if (f.cliente.acessos) por(f.cliente.vistoEm, 'Último acesso', 9)
  const ficam = new Set([...p].sort((a, b) => b.peso - a.peso).slice(0, 10))
  return p.filter((x) => ficam.has(x)).sort((a, b) => Date.parse(a.em) - Date.parse(b.em))
}

/** O que aconteceu logo antes de um depósito, e como mostrar. */
export function antesDoDeposito(f: FichaNovaDados, d: DepositoDaFicha): { texto: string; tom: '' | 'stop' | 'zerou' } {
  if (d.stopEm && Date.parse(d.em) - Date.parse(d.stopEm) <= 36e5) return { texto: `${entre(d.stopEm, d.em)} depois de um stop`, tom: 'stop' }
  if (d.zerouEm) return { texto: `${entre(d.zerouEm, d.em)} depois de zerar`, tom: 'zerou' }
  if (d.k === 1) {
    if (f.conta.conectadaEm && f.conta.conectadaEm < d.em) return { texto: `${entre(f.conta.conectadaEm, d.em)} depois de conectar a Deriv`, tom: '' }
    return { texto: 'Antes de conectar a Deriv aqui', tom: '' }
  }
  if (d.saldoAntes < 1) return { texto: 'Estava sem saldo', tom: 'zerou' }
  return { texto: `Ainda tinha US$ ${num(d.saldoAntes, 2)}`, tom: '' }
}

/* --------------------------------------------- o que os dados dizem */

export interface Leitura { titulo: string; prova: string; peso: number }
const NUMERO = ['Nenhum', 'Um', 'Dois', 'Três', 'Quatro', 'Cinco', 'Seis', 'Sete', 'Oito', 'Nove', 'Dez']
const extenso = (n: number) => NUMERO[n] ?? num(n)

export function leiturasDe(f: FichaNovaDados, agora = Date.now()): { frases: Leitura[]; proximo: string } {
  const c = contasDe(f)
  const L: Leitura[] = []
  const diz = (peso: number, titulo: string, prova: string) => L.push({ peso, titulo, prova })
  const meta = f.finais.find((x) => x.final === 'meta')
  const stop = f.finais.find((x) => x.final === 'stop')
  const parado = f.cliente.vistoEm && f.cliente.acessos ? diasDeCalendario(f.cliente.vistoEm, agora) : null
  const saldo = f.conta.saldo ?? 0
  const res = f.real.resultado

  // 1. o tamanho do stop contra o da meta
  let stopPesado = false
  if (meta && stop && meta.vezes >= 3 && stop.vezes >= 3 && meta.media > 0 && stop.media < 0) {
    const vezes = Math.floor(-stop.media / meta.media)
    if (vezes >= 2) {
      stopPesado = true
      diz(10, `Um stop apaga ${extenso(vezes).toLowerCase()} metas.`, `Bateu a meta ${num(meta.vezes)} vezes e ganhou US$ ${num(meta.total, 2)}. Caiu no stop ${num(stop.vezes)} vezes e perdeu US$ ${num(-stop.total, 2)}.`)
    }
  }
  // 2. redepósito no calor do stop
  const quentes = c.re.filter((d) => d.stopEm && Date.parse(d.em) - Date.parse(d.stopEm) <= 18e5)
  if (quentes.length >= 2 || (quentes.length === 1 && c.re.length === 1)) {
    diz(9, c.re.length === 1 ? 'O redepósito veio minutos depois de um stop.' : `${extenso(quentes.length)} dos ${extenso(c.re.length).toLowerCase()} redepósitos vieram minutos depois de um stop.`,
      `${quentes.slice(-3).map((d) => `${entre(d.stopEm!, d.em)} depois em ${diaMes(d.em)}`).join(', ')}.`)
  }
  // 3. zerou e o que fez depois
  const volta = [...c.re].reverse().find((d) => d.zerouEm)
  const ultimoZero = [...f.zerou].reverse().find((z) => !z.fora)
  const zeradoAgora = f.zerou.length > 0 && saldo < 1 && c.sacou < c.depositou
  if (zeradoAgora) {
    const z = ultimoZero && (!c.ultimo || ultimoZero.em > c.ultimo.em) ? ultimoZero : null
    diz(9.5, 'Zerou e ainda não voltou a depositar.', z ? `Foi em ${diaMes(z.em)}. Já depositou US$ ${num(c.depositou, 2)} ao todo.` : `Está com US$ ${num(saldo, 2)} na conta. Já depositou US$ ${num(c.depositou, 2)} ao todo.`)
  } else if (volta) {
    const antes = f.depositos[volta.k - 2]
    const longe = Date.parse(volta.em) - Date.parse(volta.zerouEm!) >= 2 * DIA
    const maior = volta.valor > antes.valor * 1.1
    diz(8, `Zerou${longe ? ', sumiu' : ''} e voltou ${maior ? 'com mais' : volta.valor < antes.valor * 0.9 ? 'com menos' : 'com o mesmo valor'}.`,
      `Levou ${entre(volta.zerouEm!, volta.em)} para depositar de novo: US$ ${num(volta.valor, 2)}, contra US$ ${num(antes.valor, 2)} antes${c.maior?.k === volta.k && c.re.length > 1 ? '. É o maior depósito até hoje' : ''}.`)
  }
  if (f.zerou.length >= 3) diz(7.5, `Já zerou a banca ${num(f.zerou.length)} vezes.`, `Em ${plural(f.depositos.length, 'depósito', 'depósitos')}, soma US$ ${num(c.depositou, 2)}.`)
  // 4. religa logo depois do stop
  if (stop && stop.vezes >= 5 && stop.religou / stop.vezes >= 0.4) {
    diz(7, 'Religa a I.A. logo depois do stop.', `Em ${num(stop.religou)} dos ${num(stop.vezes)} stops, ligou de novo em menos de 3 minutos.`)
  }
  // 5. os horários que concentram o prejuízo (só com 30 operações ou mais na hora)
  if (res < -1) {
    const ruins = f.porHora.filter((h) => h.operacoes >= 30 && h.resultado < 0).sort((a, b) => a.resultado - b.resultado).slice(0, 2)
    const t = soma(ruins.map((h) => h.resultado))
    if (ruins.length && f.porHora.length > 2 && t / res >= 0.5) {
      const hs = ruins.map((h) => h.hora).sort((a, b) => a - b).map((h) => `às ${h}h`)
      const perdas = -soma(f.porHora.filter((h) => h.resultado < 0).map((h) => h.resultado))
      diz(6, `Perde mais ${hs.join(' e ')}.`, `${ruins.length === 2 ? 'Os dois horários somam' : 'Esse horário soma'} US$ ${num(-t, 2)} dos US$ ${num(perdas, 2)} perdidos nas horas ruins.`)
    }
  }
  // 6. um dia só pesa no prejuízo
  if (res < -1 && f.porDia.length >= 4) {
    const pior = [...f.porDia].sort((a, b) => a.resultado - b.resultado)[0]
    const perdas = -soma(f.porDia.filter((d) => d.resultado < 0).map((d) => d.resultado))
    if (-pior.resultado / perdas >= 0.35) diz(5.5, `O dia ${ddmm(pior.dia)} foi o mais pesado.`, `Perdeu US$ ${num(-pior.resultado, 2)} em ${plural(pior.operacoes, 'operação', 'operações')}, de US$ ${num(perdas, 2)} perdidos em todos os dias ruins.`)
  }
  // 7. I.A. contra manual
  if (f.real.opsIa >= 30 && f.real.opsManual >= 30 && Math.sign(f.real.ia) !== Math.sign(f.real.manual) && f.real.ia && f.real.manual) {
    const boa = f.real.ia > 0
    diz(6.5, boa ? 'Ganha com a I.A. e perde no manual.' : 'Ganha no manual e perde com a I.A.', `I.A.: ${usd(f.real.ia)}. Manual: ${usd(f.real.manual)}.`)
  }
  // 8. está no positivo
  if (f.real.operacoes >= 30 && res > 0) diz(8.5, 'Está no positivo.', `${usd(res)} em ${plural(f.real.operacoes, 'operação', 'operações')}, com ${num(c.diasPositivos)} de ${plural(c.diasOperados, 'dia', 'dias')} no azul.`)
  // 9. quem ainda não chegou no dinheiro
  if (!f.cliente.acessos) diz(10, 'Fez o cadastro e nunca entrou.', `O cadastro foi em ${diaMes(f.cliente.criadoEm)}.`)
  else if (!f.conta.reais) diz(9.5, 'Entrou e não conectou a conta real da Deriv.', `${plural(f.cliente.acessos, 'acesso', 'acessos')} até agora${f.aulas.concluidas ? ` e ${plural(f.aulas.concluidas, 'aula concluída', 'aulas concluídas')}` : ''}.`)
  else if (!f.depositos.length) diz(9, 'Conectou a Deriv e ainda não depositou.', f.conta.conectadaEm ? `Conectou em ${diaMes(f.conta.conectadaEm)}.` : 'A conta real está ligada.')
  else if (!f.real.operacoes) diz(9, 'Depositou e ainda não operou em conta real aqui.', `Depositou US$ ${num(c.depositou, 2)}.`)
  if (!f.real.operacoes && f.demo.operacoes >= 20) diz(6, 'Só operou na conta demo.', `${plural(f.demo.operacoes, 'operação', 'operações')} de treino, resultado de ${usd(f.demo.resultado)}.`)
  // 10. sumiu ou deixou dinheiro parado
  if (parado !== null && parado >= 4) diz(parado >= 8 ? 8.8 : 6, `Está há ${num(parado)} dias sem entrar.`, `${saldo >= 1 ? `Ainda tem US$ ${num(saldo, 2)} na conta real. ` : ''}O último acesso foi em ${diaHora(f.cliente.vistoEm!)}.`)
  const semOperar = f.real.ultima ? diasDeCalendario(f.real.ultima, agora) : null
  const saldoParado = saldo >= 10 && semOperar !== null && semOperar >= 7
  if (saldoParado) diz(7.8, 'Tem saldo parado.', `US$ ${num(saldo, 2)} na conta e ${num(semOperar!)} dias sem operar em conta real.`)
  // 11. movimento por fora
  if (Math.abs(c.fora) >= Math.max(5, c.depositou * 0.1)) diz(5, 'Também movimenta a conta fora da plataforma.', `${usd(c.fora)} no saldo não vieram de operações feitas aqui.`)
  // 12. estudo
  if (f.aulas.total && f.aulas.concluidas / f.aulas.total >= 0.8 && f.real.operacoes >= 30 && res < 0) diz(4, 'Estudou quase tudo e segue no negativo.', `Concluiu ${num(f.aulas.concluidas)} de ${num(f.aulas.total)} aulas.`)
  else if (!f.aulas.concluidas && f.real.operacoes >= 30) diz(4.5, 'Opera sem ter concluído nenhuma aula.', `${plural(f.real.operacoes, 'operação', 'operações')} em conta real.`)

  const faixa = (a: number | null, b: number | null) => (a === null || b === null ? null : a === b ? `US$ ${num(a, a % 1 ? 2 : 0)}` : `US$ ${num(a, a % 1 ? 2 : 0)} a US$ ${num(b, b % 1 ? 2 : 0)}`)
  const m = faixa(f.limites.metaComum, f.limites.metaComum), s = faixa(f.limites.stopMin, f.limites.stopMax)
  const proximo = !f.cliente.acessos ? 'Ajudar no primeiro acesso.'
    : !f.conta.reais ? 'Ajudar a conectar a conta real da Deriv.'
    : !f.depositos.length ? 'Mostrar como fazer o primeiro depósito.'
    : !f.real.operacoes ? 'Ajudar na primeira operação em conta real.'
    : f.contato.suporteAberto ? 'Responder o suporte: há conversa em aberto.'
    : zeradoAgora ? 'Falar de gerenciamento antes de um novo depósito.'
    : parado !== null && parado >= 8 ? 'Chamar para saber como está: parou de entrar.'
    : stopPesado ? `Falar de gerenciamento.${m && s ? ` A meta mais usada é de ${m}, com stop de ${s}.` : ''}`
    : quentes.length ? 'Falar sobre pausar depois do stop, antes de depositar de novo.'
    : saldoParado ? 'Chamar para voltar a operar: há saldo parado na conta.'
    : res > 0 ? 'Manter por perto: está no positivo.'
    : 'Acompanhar os próximos dias.'
  return { frases: L.sort((a, b) => b.peso - a.peso).slice(0, 4), proximo }
}

/* --------------------------------------------------- linha do tempo */

const FINAL: Record<string, string> = { meta: 'bateu a meta', stop: 'caiu no stop', saldo: 'ficou sem saldo', parou: 'parou por conta própria' }
export function textoDoEvento(e: EventoDaFicha): { titulo: string; detalhe: string; valor: string; tom: '' | 'bom' | 'ruim' } {
  const d = e.d
  const r = Number(d.resultado ?? 0)
  const tomR = r > 0 ? 'bom' as const : r < 0 ? 'ruim' as const : '' as const
  const demo = d.demo ? 'Conta demo · ' : ''
  switch (e.tipo) {
    case 'cadastro': return { titulo: 'Fez o cadastro', detalhe: '', valor: '', tom: '' }
    case 'conta': return { titulo: 'Conectou a Deriv', detalhe: d.real ? 'Com conta real' : 'Só conta demo', valor: '', tom: '' }
    case 'deposito': return { titulo: 'Depositou', detalhe: '', valor: usd(Number(d.valor)), tom: '' }
    case 'saque': return { titulo: 'Sacou', detalhe: '', valor: usd(Number(d.valor)), tom: '' }
    case 'foi': return { titulo: 'Foi e voltou da carteira', detalhe: `Voltou às ${hora(d.volta)}. Não conta como saque`, valor: usd(Number(d.valor)), tom: '' }
    case 'zerou': return d.fora
      ? { titulo: 'Ficou sem saldo fora da plataforma', detalhe: 'Depois desta data; o momento exato não aparece para nós', valor: '', tom: 'ruim' }
      : { titulo: 'Zerou a banca', detalhe: `Sobrou US$ ${num(Math.max(0, Number(d.sobrou)), 2)}`, valor: '', tom: 'ruim' }
    case 'primeira_op': return { titulo: 'Primeira operação em conta real', detalhe: d.fonte === 'ia' ? 'Com I.A.' : 'No manual', valor: '', tom: '' }
    case 'ia': {
      const n = Number(d.sessoes)
      const como = n === 1 ? FINAL[d.final] ?? '' : [d.metas ? plural(d.metas, 'meta', 'metas') : '', d.stops ? plural(d.stops, 'stop', 'stops') : ''].filter(Boolean).join(' e ')
      return { titulo: `Operou com ${d.nome}`, detalhe: `${demo}${n > 1 ? `${num(n)} sessões, ` : ''}${plural(Number(d.operacoes), 'operação', 'operações')} em ${entre(e.em, d.ate).toLowerCase()}${como ? ` · ${como}` : ''}`, valor: sinal(r), tom: tomR }
    }
    case 'manual': return { titulo: 'Operou no manual', detalhe: `${demo}${plural(Number(d.operacoes), 'operação', 'operações')} no dia, ${plural(Number(d.ganhas), 'ganha', 'ganhas')}`, valor: sinal(r), tom: tomR }
    case 'aulas': return { titulo: Number(d.quantas) === 1 ? 'Abriu uma aula nova' : `Abriu ${num(d.quantas)} aulas novas`, detalhe: Number(d.quantas) === 1 ? d.titulo : `A primeira foi ${d.titulo}`, valor: '', tom: '' }
    case 'live': return { titulo: 'Assistiu à live', detalhe: d.segundos ? duracao(Number(d.segundos) * 1000) : '', valor: '', tom: '' }
    case 'suporte': return { titulo: 'Falou com o suporte', detalhe: '', valor: '', tom: '' }
    case 'compra': return { titulo: `Comprou ${d.produto}`, detalhe: '', valor: d.valor ? `R$ ${num(Number(d.valor), 2)}` : '', tom: 'bom' }
    default: return { titulo: e.tipo, detalhe: '', valor: '', tom: '' }
  }
}
