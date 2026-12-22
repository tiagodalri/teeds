/** A leitura em pedaços contra uma Deriv de mentira que recusa pular 1.499 ou mais (npx tsx src/teste-em-pedacos.ts). */
import { lerEmPedacos } from '../../src/core/deriv/emPedacos'
let certos = 0, errados = 0
const conferir = (oque: string, veio: unknown, esperado: unknown) => { if (veio === esperado) { certos += 1; console.log(`  ok    ${oque}`) } else { errados += 1; console.log(`  ERRO  ${oque}: veio ${veio}, esperado ${esperado}`) } }
const DIA = { de: 1_797_811_200, ate: 1_797_897_599 }
async function ler(horas: number[], parar?: (n: number) => boolean) {
  const ops = horas.map((h, id) => ({ id, h })).sort((a, b) => a.h - b.h)
  const vistos = new Map<number, number>(); let pedidos = 0
  const r = await lerEmPedacos(DIA, 500, async (de, ate, pular) => {
    pedidos += 1
    if (pular >= 1499) throw new Error('[InvalidArgument] offset is too big, adjust the date_from or date_to instead')
    return ops.filter((o) => o.h >= de && o.h <= ate).slice(pular, pular + 500)
  }, (l) => { l.forEach((o) => vistos.set(o.id, o.h)); return parar?.(pedidos) })
  return { n: vistos.size, pedidos, truncado: r.truncado }
}
const espalhar = (n: number, de = DIA.de, ate = DIA.ate) => Array.from({ length: n }, (_, i) => Math.floor(de + ((ate - de) * i) / Math.max(1, n - 1)))
for (const n of [0, 1, 499, 500, 1484, 1499, 1500, 1501, 1700, 2508, 15_893]) {
  const r = await ler(espalhar(n)); conferir(`${n} operações no dia vêm todas`, r.n, n); if (r.truncado) conferir(`${n} sem corte`, true, false)
}
conferir('quem tem até 1.484 gasta o mesmo de antes (3 pedidos)', (await ler(espalhar(1484))).pedidos, 3)
conferir('1.700 operações em 1 hora (I.A. rápida)', (await ler(espalhar(1700, DIA.de + 50_000, DIA.de + 53_600))).n, 1700)
const mesmoSegundo = await ler(Array.from({ length: 1600 }, () => DIA.de + 10)); conferir('1.600 no mesmo segundo avisa que cortou, sem travar', mesmoSegundo.truncado, true)
conferir('para quando o resto já é conhecido', (await ler(espalhar(2508), (p) => p === 1)).pedidos, 1)
let erro = ''; await lerEmPedacos(DIA, 500, async () => { throw new Error('[RateLimit] calma') }, () => {}).catch((e) => { erro = (e as Error).message }); conferir('outro erro da Deriv não é escondido', erro, '[RateLimit] calma')
console.log(`\n${certos} certos, ${errados} errados`); process.exit(errados ? 1 : 0)
