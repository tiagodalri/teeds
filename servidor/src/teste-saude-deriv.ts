import { novoVigia, registrar, duracaoLegivel, horaDeBrasilia, lerADeriv, LEITURAS_PARA_QUEDA } from './saude-deriv'

/**
 * O diário das quedas da Deriv: quando uma leitura ruim é só engasgo, quando
 * vira queda e como a queda fecha.
 *
 *   npm run saude-deriv          (só as regras)
 *   AO_VIVO=1 npm run saude-deriv (também lê a Deriv de verdade uma vez)
 */
let passou = 0, falhou = 0
const conferir = (nome: string, deu: unknown, esperado: unknown) => {
  const ok = JSON.stringify(deu) === JSON.stringify(esperado)
  if (ok) passou++; else falhou++
  console.log(`${ok ? '✓' : '✗'} ${nome}${ok ? '' : `\n    deu:      ${JSON.stringify(deu)}\n    esperado: ${JSON.stringify(esperado)}`}`)
}

const MIN = 60_000
const T0 = Date.UTC(2026, 10, 30, 15, 15) // 12h15 em Brasília
const boa = (i: number) => ({ em: T0 + i * MIN, ok: true, motivo: '' })
const ruim = (i: number, motivo = 'REST 503') => ({ em: T0 + i * MIN, ok: false, motivo })

{
  const v = novoVigia()
  conferir('leitura boa sem histórico não gera nada', registrar(v, boa(0)), null)
}
{
  const v = novoVigia()
  conferir('1 falha sozinha ainda não é queda', registrar(v, ruim(0)), null)
  conferir('falha seguida de boa = engasgo, com a hora e o motivo da falha', registrar(v, boa(1)), { tipo: 'engasgo', em: T0, motivo: 'REST 503' })
  conferir('depois do engasgo o vigia zera', [v.falhasSeguidas, v.quedaAberta], [0, null])
}
{
  const v = novoVigia()
  registrar(v, ruim(0, 'REST 503'))
  conferir(`${LEITURAS_PARA_QUEDA} falhas seguidas abrem a queda na hora da 1ª`, registrar(v, ruim(1, 'REST 504')), { tipo: 'caiu', inicio: T0, motivo: 'REST 503' })
  conferir('falhas seguintes não repetem o aviso', [registrar(v, ruim(2)), registrar(v, ruim(3))], [null, null])
  const volta = registrar(v, boa(6))
  conferir('a 1ª leitura boa fecha a queda com a duração', volta, { tipo: 'voltou', queda: { inicio: T0, fim: T0 + 6 * MIN, duracaoS: 360, motivo: 'REST 503' } })
  conferir('depois de voltar, outra falha sozinha não reabre', registrar(v, ruim(7)), null)
}
conferir('hora em Brasília', horaDeBrasilia(T0), '12h15')
conferir('duração curta em segundos', duracaoLegivel(45), '45 s')
conferir('duração em minutos', duracaoLegivel(360), '6 min')
conferir('duração em horas', duracaoLegivel(2 * 3600 + 5 * 60), '2 h 05 min')

if (process.env.AO_VIVO === '1') {
  const l = await lerADeriv()
  console.log(`  leitura ao vivo: ${l.ok ? 'Deriv de pé' : `Deriv com problema (${l.motivo})`}`)
}

console.log(`\n${passou} passaram, ${falhou} falharam`)
if (falhou) process.exit(1)
