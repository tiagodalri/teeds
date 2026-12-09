/**
 * A leitura de cada etapa do funil: quem entra, quem sai, a conversão contra a meta,
 * o custo de cada um que sai e uma frase do que fazer. As fontes vêm do `conteudo` da
 * moldura da etapa (entrada, saida, meta, custo, foco, nota) e os números do período.
 */
import type { Bloco, FonteDaMetrica, Numeros } from '../../core/teeds/funil'

export type Tom = 'bom' | 'perto' | 'ruim' | 'sem'
export interface Leitura {
  entrada: number | null; saida: number | null
  rotuloEntrada: string; rotuloSaida: string
  conversao: number | null; meta: number | null; custo: number | null
  /** 09/12/2026: um valor em dinheiro da etapa (ex.: depósitos em dólar), vindo de `conteudo.valor` */
  valor: number | null; rotuloValor: string; moedaDoValor: 'usd' | 'brl'
  tom: Tom; frase: string
  mesmaFonte: boolean
  /** saíram mais do que entraram: a saída também conta gente de outras origens (orgânico, base, outros links) */
  acimaDaEntrada: boolean
}

const num = (n: Numeros, f: unknown): number | null => {
  if (typeof f !== 'string' || !f) return null
  const v = n[f as Exclude<FonteDaMetrica, 'manual'>]
  return typeof v === 'number' ? v : null
}
const pct = (v: number) => `${v.toLocaleString('pt-BR', { maximumFractionDigits: v < 10 ? 1 : 0 })}%`
const reais = (v: number) => `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: v < 100 ? 2 : 0, maximumFractionDigits: v < 100 ? 2 : 0 })}`

export function lerEtapa(e: Bloco, n: Numeros): Leitura | null {
  const c = e.conteudo
  if (!c.entrada && !c.saida) return null
  const entrada = num(n, c.entrada), saida = num(n, c.saida)
  const mesmaFonte = c.entrada === c.saida
  const rotuloEntrada = typeof c.rotuloEntrada === 'string' ? c.rotuloEntrada : 'entraram'
  const rotuloSaida = typeof c.rotuloSaida === 'string' ? c.rotuloSaida : 'seguiram'
  const meta = typeof c.meta === 'number' ? c.meta : null
  const gasto = num(n, 'meta_gasto')
  const acimaDaEntrada = !mesmaFonte && entrada != null && saida != null && entrada > 0 && saida > entrada
  const conversao = !mesmaFonte && entrada && saida != null && !acimaDaEntrada ? (saida / entrada) * 100 : null
  const custo = c.custo && gasto && saida ? gasto / saida : null
  const nota = typeof c.nota === 'string' ? c.nota : ''
  const valor = num(n, c.valor)
  const rotuloValor = typeof c.rotuloValor === 'string' ? c.rotuloValor : 'no período'
  const moedaDoValor = c.moedaDoValor === 'brl' ? 'brl' as const : 'usd' as const
  const foco = typeof c.foco === 'string' ? c.foco : ''
  let tom: Tom = 'sem', frase = ''
  if (entrada == null && saida == null) frase = nota || 'Sem dado no período: esta etapa começa a medir quando as páginas dela estiverem no ar.'
  else if (acimaDaEntrada) frase = `${(saida ?? 0).toLocaleString('pt-BR')} ${rotuloSaida} para ${(entrada ?? 0).toLocaleString('pt-BR')} que ${rotuloEntrada}: parte veio de outras origens (orgânico, base, outros links), então a conversão desta etapa não dá para medir só por aqui.`
  else if (mesmaFonte || conversao == null) frase = nota || `${(saida ?? entrada ?? 0).toLocaleString('pt-BR')} ${rotuloSaida} no período.`
  else if (meta == null) { tom = 'perto'; frase = `De cada 100 que ${rotuloEntrada}, ${Math.round(conversao)} ${rotuloSaida}.` }
  else if (conversao >= meta) { tom = 'bom'; frase = `Acima da meta (${pct(meta)}): de cada 100 que ${rotuloEntrada}, ${Math.round(conversao)} ${rotuloSaida}.` }
  else if (conversao >= meta * 0.7) { tom = 'perto'; frase = `Perto da meta (${pct(meta)}). ${foco ? `Para chegar lá: ${foco}.` : ''}`.trim() }
  else { tom = 'ruim'; frase = `Abaixo da meta (${pct(meta)}): só ${pct(conversao)} ${rotuloSaida}. ${foco ? `Foco: ${foco}.` : ''}`.trim() }
  if (custo != null && tom !== 'sem') frase += ` Custo por ${typeof c.rotuloCusto === 'string' ? c.rotuloCusto : 'resultado'}: ${reais(custo)}.`
  if (acimaDaEntrada && custo != null) frase += ` Custo por ${typeof c.rotuloCusto === 'string' ? c.rotuloCusto : 'resultado'}: ${reais(custo)}.`
  return { entrada, saida, rotuloEntrada, rotuloSaida, conversao, meta, custo, valor, rotuloValor, moedaDoValor, tom, frase, mesmaFonte, acimaDaEntrada }
}

const dolares = (v: number) => `US$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: v < 100 ? 2 : 0, maximumFractionDigits: v < 100 ? 2 : 0 })}`

export { pct, reais, dolares }
