import type { Metricas, TipoDeResultado } from '../../core/teeds/anuncios'

/**
 * O nome do resultado da Meta de cada parceiro (17/12/2026, Tiago: "pode arrumar"). No /v (Conta 10 - BENNZ MOTORS)
 * os conjuntos otimizam para Contato: o clique em "Garantir minha vaga", que leva ao WhatsApp. No /n, o cadastro.
 * O número já vinha certo da função meta-ads (cadastros = o resultado do parceiro); aqui muda só o nome na tela.
 * Os cadastros da PLATAFORMA (quem a plataforma acompanha pessoa a pessoa) continuam se chamando cadastros.
 */
export type TermoDoResultado = { um: string; varios: string; Varios: string; fizeram: string; fez: string; fazem: string; abrev: string }

const CONTATO: TermoDoResultado = { um: 'contato', varios: 'contatos', Varios: 'Contatos', fizeram: 'Chamaram no WhatsApp', fez: 'chamou no WhatsApp', fazem: 'chama no WhatsApp', abrev: 'cont.' }
const CADASTRO: TermoDoResultado = { um: 'cadastro', varios: 'cadastros', Varios: 'Cadastros', fizeram: 'Se cadastraram', fez: 'se cadastrou', fazem: 'se cadastra', abrev: 'cad.' }

export const termoDoResultado = (parceiro: string | null | undefined): TermoDoResultado => (parceiro === 'v' ? CONTATO : CADASTRO)

/**
 * 22/12/2026 (Tiago: "mostrar depósitos na campanha de Compra"): o conjunto que otimiza para Compra tem o 1º depósito
 * como resultado, igual ao Gerenciador. O resto segue no resultado do parceiro.
 */
export const DEPOSITO: TermoDoResultado = { um: 'depósito', varios: 'depósitos', Varios: 'Depósitos', fizeram: 'Depositaram', fez: 'depositou', fazem: 'deposita', abrev: 'dep.' }

type ComResultado = { resultado?: TipoDeResultado; m: Metricas }
/** Quantos resultados o item trouxe. `null` = mistura de tipos (contato com depósito não se somam). */
export const resultadoDe = (x: ComResultado): number | null => (x.resultado === 'misto' ? null : x.resultado === 'compra' ? x.m.compras ?? 0 : x.m.cadastros)
export const termoDe = (x: { resultado?: TipoDeResultado }, doParceiro: TermoDoResultado): TermoDoResultado => (x.resultado === 'compra' ? DEPOSITO : doParceiro)
/** "3 depósitos", "1 contato"; vazio quando mistura. */
export const unidadeDe = (x: ComResultado, doParceiro: TermoDoResultado): string => {
  const n = resultadoDe(x), t = termoDe(x, doParceiro)
  return n == null ? 'tipos diferentes' : n === 1 ? t.um : t.varios
}
