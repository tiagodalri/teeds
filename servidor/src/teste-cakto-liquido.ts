import { lerAviso } from './cakto'

/**
 * O líquido da Cakto (08/12/2026), sem rede e sem banco: o que entra para o produtor tem de sair do aviso igual
 * ao que a API de pedidos mostrou nas vendas de novembro (Pix com R$ 1,29 de taxa; cartão 12x, que o cliente
 * paga com juros, entra pelo preço do plano menos a taxa).
 *
 *   npm run cakto-liquido
 */
let passou = 0, falhou = 0
const conferir = (nome: string, deu: unknown, esperado: unknown) => {
  const ok = JSON.stringify(deu) === JSON.stringify(esperado)
  ok ? passou++ : falhou++
  console.log(`${ok ? '  ok  ' : ' FALHA'}  ${nome}${ok ? '' : `\n        esperava ${JSON.stringify(esperado)}, deu ${JSON.stringify(deu)}`}`)
}
const aviso = (data: Record<string, unknown>) => ({ secret: 'x', event: 'purchase_approved', data: { id: 'P1', customer: { email: 'a@b.com' }, product: { id: 'prod' }, ...data } })

const pix = lerAviso(aviso({ amount: '1997.99', baseAmount: '1997.00', fees: '1.29', paymentMethod: 'pix',
  paidAt: '2026-11-09T22:57:38.741508-03:00', releaseDate: '2026-11-09T22:57:38.741508-03:00',
  commissions: [{ userId: '4445040', type: 'producer', commissionPercentage: 100, commissionValue: 1995.71 }] }))
conferir('Pix: valor é o que o cliente pagou', pix?.valor, 1997.99)
conferir('Pix: líquido é a comissão de produtor', pix?.liquido, 1995.71)
conferir('Pix: liberado na hora do pagamento', pix?.liberadoEm, '2026-11-10T01:57:38.741Z')

const cartao = lerAviso(aviso({ amount: '1236.67', baseAmount: '997.00', fees: '57.23', installments: 12, paymentMethod: 'credit_card',
  paidAt: '2026-11-10T05:34:34.083063-03:00', releaseDate: '2026-11-12T05:34:33.622740-03:00',
  commissions: [{ userId: '122844', type: 'producer', commissionPercentage: 100, commissionValue: 939.77 }] }))
conferir('Cartão 12x: líquido sem os juros e sem a taxa', cartao?.liquido, 939.77)
conferir('Cartão 12x: liberado em D+2', cartao?.liberadoEm, '2026-11-12T08:34:33.622Z')

const semLista = lerAviso(aviso({ amount: '2476.07', baseAmount: '1997.00', fees: '112.13' }))
conferir('Sem commissions: preço do plano menos a taxa', semLista?.liquido, 1884.87)

const coprodutor = lerAviso(aviso({ amount: '1000', commissions: [
  { type: 'producer', commissionValue: '600.50' }, { type: 'coproducer', commissionValue: 300 }, { type: 'affiliate', commissionValue: 50 }] }))
conferir('Com coprodutor e afiliado: só a parte de produtor', coprodutor?.liquido, 600.5)

const vazio = lerAviso(aviso({ amount: '1997.99' }))
conferir('Aviso sem taxa nem comissão: líquido fica vazio', vazio?.liquido, null)
conferir('Aviso sem data: liberação fica vazia', vazio?.liberadoEm, null)

console.log(`\n${passou} ok, ${falhou} falha(s)`)
if (falhou) process.exit(1)
