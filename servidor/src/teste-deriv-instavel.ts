import './ambiente'
import {
  tentarAVez, largarAVez, quemTemAVez, DESCANSO_ENTRE_PASSADAS_MS,
  contadorDeFalhas, deMolho, ehEngasgoDaDeriv, esquecerParaTeste,
  faltamSegundos, poremDeMolho, DESCANSO_MS, FALHAS_PARA_DESISTIR, TENTAR_DE_NOVO_MS,
} from './deriv-instavel'
import { LEITURA_COMPLETA_MS, precisaLer } from './extrato'

/**
 * A trava que tira as rotinas de fundo da frente quando a Deriv cai.
 *
 * Escrita depois de 05/10/2026, quando a Deriv ficou fora do ar por doze
 * minutos e a sincronia de comissões varreu os vinte clientes esperando o
 * tempo de cada um estourar — 492 s de martelada, no mesmo minuto em que o
 * play de um robô falhava na tela.
 *
 *   npm run instavel
 */
let passou = 0, falhou = 0
const conferir = (nome: string, deu: unknown, esperado: unknown) => {
  const ok = JSON.stringify(deu) === JSON.stringify(esperado)
  ok ? passou++ : falhou++
  console.log(`${ok ? '  ok  ' : ' FALHA'}  ${nome}${ok ? '' : `\n        esperava ${JSON.stringify(esperado)}, deu ${JSON.stringify(deu)}`}`)
}

console.log('\nSERVIDOR · QUEM É ENGASGO DE TEMPO E QUEM NÃO É\n')
conferir('"não respondeu a tempo" é engasgo',
  ehEngasgoDaDeriv(new Error('A Deriv não respondeu a tempo.')), true)
conferir('"não abriu a conexão" é engasgo',
  ehEngasgoDaDeriv(new Error('A Deriv não abriu a conexão de operação a tempo.')), true)
conferir('"Tempo esgotado ao aguardar resposta da Deriv (buy)" é engasgo',
  ehEngasgoDaDeriv(new Error('Tempo esgotado ao aguardar resposta da Deriv (buy)')), true)
// Estes são problema de UM cliente: a varredura tem que seguir nos outros.
conferir('saldo insuficiente NÃO é engasgo',
  ehEngasgoDaDeriv(new Error('[InsufficientBalance] Your account balance is insufficient.')), false)
conferir('autorização vencida NÃO é engasgo',
  ehEngasgoDaDeriv(new Error('A autorização deste cliente venceu.')), false)

console.log('\nSERVIDOR · TRÊS FALHAS SEGUIDAS ABORTAM A PASSADA\n')
esquecerParaTeste()
const c = contadorDeFalhas('teste')
const tempo = () => new Error('A Deriv não respondeu a tempo.')
conferir('a 1ª falha não aborta', c.falhou(tempo()), false)
conferir('a 2ª falha não aborta', c.falhou(tempo()), false)
conferir('a 3ª falha aborta', c.falhou(tempo()), true)
conferir('e as rotinas ficam de molho', deMolho(), true)

console.log('\nSERVIDOR · UM ACERTO NO MEIO ZERA A CONTA\n')
esquecerParaTeste()
const c2 = contadorDeFalhas('teste')
c2.falhou(tempo()); c2.falhou(tempo())
c2.acertou()
conferir('depois de um acerto, a falha seguinte é a 1ª de novo', c2.falhou(tempo()), false)
conferir('e ninguém foi posto de molho', deMolho(), false)

console.log('\nSERVIDOR · ERRO DE UM CLIENTE SÓ NÃO DERRUBA A VARREDURA\n')
esquecerParaTeste()
const c3 = contadorDeFalhas('teste')
const doCliente = () => new Error('[InsufficientBalance] sem saldo')
conferir('dez erros de saldo não abortam',
  [c3.falhou(doCliente()), c3.falhou(doCliente()), c3.falhou(doCliente()),
   c3.falhou(doCliente()), c3.falhou(doCliente())].some(Boolean), false)
conferir('e nada foi posto de molho', deMolho(), false)
// Mistura: erro de cliente no meio de engasgos também zera a sequência.
c3.falhou(tempo()); c3.falhou(tempo()); c3.falhou(doCliente())
conferir('erro de cliente entre engasgos também zera', c3.falhou(tempo()), false)

console.log('\nSERVIDOR · O DESCANSO TEM FIM\n')
esquecerParaTeste()
const agora = Date.now()
poremDeMolho('teste', agora)
conferir('de molho logo depois de desistir', deMolho(agora + 1_000), true)
conferir('faltam cerca de 5 min', Math.round(faltamSegundos(agora + 1_000) / 60), 5)
conferir('um segundo depois do descanso, já pode', deMolho(agora + DESCANSO_MS + 1_000), false)
conferir('e aí não falta mais nada', faltamSegundos(agora + DESCANSO_MS + 1_000), 0)
conferir('o limite continua sendo três', FALHAS_PARA_DESISTIR, 3)

console.log('\nSERVIDOR · AS ROTINAS DE FUNDO REVEZAM NA DERIV (30/11/2026)\n')
esquecerParaTeste()
const t0 = 1_000_000_000
conferir('o extrato pega a vez', tentarAVez('extrato', t0), true)
conferir('as comissões esperam enquanto o extrato roda', tentarAVez('comissoes', t0 + 60_000), false)
conferir('quem está com a vez é o extrato', quemTemAVez(), 'extrato')
largarAVez('extrato', t0 + 900_000)
conferir('logo depois da passada, a Deriv descansa (ninguém pega)', tentarAVez('comissoes', t0 + 960_000), false)
conferir('o extrato não passa na frente de quem esperou', tentarAVez('extrato', t0 + 900_000 + DESCANSO_ENTRE_PASSADAS_MS + 1), false)
conferir('passado o descanso, as comissões (que esperavam) pegam a vez', tentarAVez('comissoes', t0 + 900_000 + DESCANSO_ENTRE_PASSADAS_MS + 2), true)
largarAVez('comissoes', t0 + 2_000_000)
conferir('e depois do descanso o extrato (que esperou) volta', tentarAVez('extrato', t0 + 2_000_000 + DESCANSO_ENTRE_PASSADAS_MS + 1), true)
conferir('largar a vez de outro não mexe em nada', (largarAVez('comissoes', t0 + 2_100_000), quemTemAVez()), 'extrato')

console.log('\nSERVIDOR · EXTRATO DE 30 EM 30 MIN COM COMISSÕES DE 6 EM 6 H (22/12/2026)\n')
/** 48 h de relógio de mentira: os dois batem juntos, cada passada leva o tempo real medido no servidor. */
function simular(voltaMs: number | null, minutosExtrato: number, duraExtrato: number) {
  esquecerParaTeste()
  const MIN = 60_000, dia = 48 * 60 * MIN
  const rot = { extrato: { cada: minutosExtrato * MIN, dura: duraExtrato * MIN, prox: 1.5 * MIN, volta: 0, fim: 0, rodou: [] as number[] },
    comissoes: { cada: 360 * MIN, dura: 13.5 * MIN, prox: 0.75 * MIN, volta: 0, fim: 0, rodou: [] as number[] } }
  let primeira = { extrato: true, comissoes: true } as Record<string, boolean>
  for (let t = 0; t <= dia; t += 15_000) for (const [q, r] of Object.entries(rot)) {
    if (r.fim && t >= r.fim) { largarAVez(q, t); r.fim = 0 }
    const bateu = t >= r.prox, voltou = r.volta > 0 && t >= r.volta
    if (bateu) { r.prox = primeira[q] ? r.cada : r.prox + r.cada; primeira[q] = false }
    if (voltou) r.volta = 0
    if ((!bateu && !voltou) || r.fim) continue
    if (tentarAVez(q, t)) { r.fim = t + r.dura; r.rodou.push(t) } else if (voltaMs !== null && !r.volta) r.volta = t + voltaMs
  }
  const maior = (l: number[]) => Math.max(...[...l, dia].map((x, i) => x - (i ? l[i - 1] : 0))) / MIN
  return { extrato: maior(rot.extrato.rodou), comissoes: maior(rot.comissoes.rodou) }
}
conferir('como era (6 h e 6 h), o depósito esperava 12 h ou mais', simular(null, 360, 12.5).extrato >= 700, true)
conferir('só trocar para 30 min travaria o depósito por horas', simular(null, 30, 12.5).extrato > 120, true)
const novo = simular(TENTAR_DE_NOVO_MS, 30, 12.5)
conferir('com a correção, o depósito nunca espera mais de 1 h', novo.extrato <= 60, true)
conferir('e as comissões seguem de 6 em 6 h', novo.comissoes <= 390, true)

console.log('\nSERVIDOR · SÓ ABRE O EXTRATO DE QUEM MUDOU DE SALDO\n')
const lida = { saldo: 601.82, em: 1_000 }
conferir('conta nova é lida', precisaLer(undefined, 10, 2_000), true)
conferir('mesmo saldo não é lida', precisaLer(lida, 601.82, 2_000), false)
conferir('saldo mudou, é lida', precisaLer(lida, 2548.13, 2_000), true)
conferir('depois de 6 h é lida mesmo parada', precisaLer(lida, 601.82, 1_000 + LEITURA_COMPLETA_MS), true)

esquecerParaTeste()
console.log(`\n${passou} certos, ${falhou} errados\n`)
process.exit(falhou ? 1 : 0)
