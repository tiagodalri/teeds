/**
 * Ler tudo de um período quando a Deriv limita até onde dá para pular (22/12/2026).
 *
 * A tabela de lucros (`profit_table`) recusa pular 1.499 linhas ou mais: "[InvalidArgument] offset is too big, adjust the date_from or
 * date_to instead" (medido na conta de um cliente com 1.700 operações em 21/12: pular 1.000 passa, 1.499 não). Com o dia inteiro num
 * pedido só, quem fazia 1.500 operações ou mais no mesmo dia ficava com a comissão parada na leitura anterior. Aqui, quando o período
 * não cabe, ele é dividido ao meio até caber. Quem recebe as linhas descarta as repetidas pelo número do contrato.
 */
/** O maior pulo que a Deriv aceita com folga. */
export const PULO_MAXIMO = 1000
/** Trava de segurança: nenhum dia precisa de tantos pedidos. */
const PEDIDOS_MAXIMOS = 400
const NAO_CABE = /offset is too big/i

export async function lerEmPedacos<T>(
  periodo: { de: number; ate: number }, porPagina: number,
  pedir: (de: number, ate: number, pular: number) => Promise<T[]>,
  /** Recebe cada página; devolver `true` encerra a leitura (o resto já é conhecido). */
  aoReceber: (linhas: T[]) => boolean | void,
  /** O extrato (`statement`) aceita pular mais: menos pedidos, menos cota. Se um dia recusar, divide do mesmo jeito. */
  puloMaximo = PULO_MAXIMO,
): Promise<{ truncado: boolean }> {
  let pedidos = 0
  let parou = false
  const ler = async (de: number, ate: number): Promise<boolean> => {
    for (let pular = 0; pular <= puloMaximo; pular += porPagina) {
      if (pedidos >= PEDIDOS_MAXIMOS) return true
      pedidos += 1
      let linhas: T[]
      try {
        linhas = await pedir(de, ate, pular)
      } catch (e) {
        if (pular > 0 && NAO_CABE.test((e as Error).message)) break
        throw e
      }
      if (aoReceber(linhas) === true) { parou = true; return false }
      if (linhas.length < porPagina) return false
    }
    // não coube: cada metade é lida sozinha. Um segundo não se divide mais
    if (ate <= de) return true
    const meio = Math.floor((de + ate) / 2)
    const a = await ler(de, meio)
    if (parou) return false
    const b = await ler(meio + 1, ate)
    return a || b
  }
  return { truncado: await ler(periodo.de, periodo.ate) }
}
