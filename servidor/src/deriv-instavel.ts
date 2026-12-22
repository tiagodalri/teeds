/**
 * Quando a Deriv cai, as rotinas de fundo saem da frente.
 *
 * O QUE ACONTECEU EM 05/10/2026. Das 14h26 às 14h40 (UTC) a Deriv parou de
 * responder — REST e WebSocket juntos, para todos os clientes. Enquanto isso,
 * a sincronia de comissões varreu os vinte clientes da lista, um por um,
 * esperando o tempo inteiro de cada um estourar: a passada que leva 41 s
 * levou 492 s e terminou com zero contas e vinte erros. O extrato fez o
 * mesmo logo depois.
 *
 * Isso não derrubou nada, mas foi oito minutos de martelada numa porta que
 * já estava fechada — e no mesmo minuto em que o Tiago tentava ligar um robô
 * e via "Iniciando… 122 s" na tela. O que o cliente pede ao vivo vale mais
 * que um número de administração que pode esperar cinco minutos.
 *
 * A regra aqui é curta: três falhas de tempo seguidas e a rotina desiste da
 * passada e fica de molho. Três porque uma é azar e duas é coincidência; a
 * terceira já é padrão. E de molho porque, se a Deriv está fora, a próxima
 * passada daqui a cinco minutos só repetiria o desperdício.
 *
 * Erro de verdade (conta sem autorização, dinheiro insuficiente, parâmetro
 * errado) NÃO conta: esse é problema de um cliente só e a varredura tem que
 * continuar nos outros. Só o engasgo de tempo entra na conta.
 */

/** Falhas de tempo seguidas que bastam para considerar a Deriv fora do ar. */
export const FALHAS_PARA_DESISTIR = 3
/** Quanto tempo as rotinas de fundo esperam depois de desistir. */
export const DESCANSO_MS = 5 * 60_000

/**
 * O texto de um engasgo de tempo da Deriv.
 *
 * Vem da mesma família de mensagens que o `ligarInsistindo` do servidor já
 * reconhece — se um dia mudarem, mudam juntos.
 */
const ENGASGO = /não respondeu a tempo|não abriu a conexão|instável|tempo esgotado|timed? ?out/i

export const ehEngasgoDaDeriv = (e: unknown): boolean =>
  ENGASGO.test(e instanceof Error ? e.message : String(e ?? ''))

let deMolhoAte = 0

/** A rotina desistiu: ninguém mais incomoda a Deriv por um tempo. */
export function poremDeMolho(quem: string, agora = Date.now()): void {
  deMolhoAte = agora + DESCANSO_MS
  console.warn(
    `[${quem}] a Deriv falhou ${FALHAS_PARA_DESISTIR} vezes seguidas por tempo — ` +
    `passada abortada. As rotinas de fundo ficam de molho por ${Math.round(DESCANSO_MS / 60_000)} min ` +
    'para não disputar a Deriv com quem está operando.',
  )
}

/** Ainda está de molho? */
export const deMolho = (agora = Date.now()): boolean => agora < deMolhoAte

/** Quantos segundos faltam para voltar. Zero quando já pode. */
export const faltamSegundos = (agora = Date.now()): number =>
  Math.max(0, Math.ceil((deMolhoAte - agora) / 1000))

/*
 * A vez na Deriv (30/11/2026). Das 10h35 às 10h40 a Deriv demorou para todo mundo e, logo antes, o extrato
 * (a cada 10 min) e as comissões (a cada 5 min) rodavam JUNTOS havia ~15 min, varrendo ~350 contas cada um.
 * Todas as leituras usam o mesmo app da plataforma na Deriv, e a cota é desse app: duas varreduras em paralelo
 * dobram o consumo bem na hora em que os clientes ligam I.A. Agora as rotinas de fundo revezam: uma de cada
 * vez, e depois de cada passada a Deriv descansa DESCANSO_ENTRE_PASSADAS_MS antes da próxima rotina.
 */
export const DESCANSO_ENTRE_PASSADAS_MS = 2 * 60_000
/**
 * 22/12/2026: quem não consegue a vez tenta de novo em 3 min, em vez de esperar o próximo intervalo. Com o extrato e as comissões
 * marcados para 6 em 6 h, os dois batiam juntos e cada um só rodava de 12 em 12 h (o depósito do Nayron não aparecia).
 */
export const TENTAR_DE_NOVO_MS = 3 * 60_000
let vezDe: string | null = null
let largouEm = 0

/** Pega a vez na Deriv. false = outra rotina está rodando, ou a anterior acabou há pouco (pula esta passada). */
let esperando: string | null = null
export function tentarAVez(quem: string, agora = Date.now()): boolean {
  // revezamento justo: quem ficou para trás passa na frente (as comissões, de 5 em 5 min, não tomam a vez do extrato)
  const recusar = (vezDe !== null && vezDe !== quem) || (vezDe === null && agora - largouEm < DESCANSO_ENTRE_PASSADAS_MS) ||
    (vezDe === null && esperando !== null && esperando !== quem)
  if (recusar) { if (esperando === null && vezDe !== quem) esperando = quem; return false }
  if (esperando === quem) esperando = null
  vezDe = quem
  return true
}
/** Devolve a vez (no fim da passada, deu certo ou não). */
export function largarAVez(quem: string, agora = Date.now()): void {
  if (vezDe !== quem) return
  vezDe = null
  largouEm = agora
}
/** Quem está com a vez agora (para o log). */
export const quemTemAVez = (): string | null => vezDe

/** Só para os testes: volta ao estado de quem nunca falhou. */
export function esquecerParaTeste(): void { deMolhoAte = 0; vezDe = null; largouEm = 0; esperando = null }

/**
 * Conta as falhas seguidas de uma varredura.
 *
 * Fica aqui, e não solto em cada rotina, porque as duas precisam contar do
 * mesmo jeito — e porque "seguidas" é a parte que se erra sozinho: um acerto
 * no meio zera a conta, senão vinte erros espalhados ao longo de uma hora
 * acabariam abortando uma passada que estava indo bem.
 */
export function contadorDeFalhas(quem: string) {
  let seguidas = 0
  return {
    acertou(): void { seguidas = 0 },
    /** Devolve true quando é hora de abortar a passada. */
    falhou(e: unknown): boolean {
      if (!ehEngasgoDaDeriv(e)) { seguidas = 0; return false }
      seguidas += 1
      if (seguidas < FALHAS_PARA_DESISTIR) return false
      poremDeMolho(quem)
      return true
    },
  }
}
