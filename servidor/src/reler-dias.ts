/**
 * Relê a comissão de dias escolhidos de contas escolhidas (22/12/2026: os dias de quem passou de 1.500 operações).
 *   node dist/reler-dias.mjs <user_id>:<conta>:<AAAA-MM-DD> [...] [--gravar]
 */
import './ambiente'
import { fetchAccounts } from '../../src/core/deriv/account'
import { autorizacaoDoCliente } from './cofre'
import { sincronizarConta } from './comissoes'
const gravar = process.argv.includes('--gravar')
let erros = 0
for (const alvo of process.argv.slice(2).filter((a) => !a.startsWith('--'))) {
  const [userId, contaId, dia] = alvo.split(':')
  try {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dia ?? '')) throw new Error('use user_id:conta:AAAA-MM-DD')
    const cofre = await autorizacaoDoCliente(userId)
    if (cofre.tipo !== 'ok') throw new Error(`sem autorização (${cofre.tipo})`)
    const conta = (await fetchAccounts(cofre.sessao)).find((c) => c.accountId === contaId)
    if (!conta) throw new Error('a conta não está nesta autorização')
    const [d] = await sincronizarConta(cofre.sessao, userId, process.env.MARCA_DA_RELEITURA || 'globalfly', conta, { gravar, dias: [dia] })
    console.log(`${contaId} ${dia}: ${d.operacoes} operações · comissão ${d.comissao.toFixed(2)}${d.truncado ? ' · CORTADO' : ''}${gravar ? ' · gravado' : ' · só leitura'}`)
  } catch (e) { erros += 1; console.log(`${contaId} ${dia}: ERRO ${(e as Error).message}`) }
}
process.exit(erros ? 1 : 0)
