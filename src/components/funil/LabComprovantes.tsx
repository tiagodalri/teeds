import { useMemo, useState } from 'react'
import { ComprovantesDoFunil } from './Comprovantes'
import type { ComprovanteDoFunil, FunilApi } from '../../core/teeds/funil'
import './editor-funil.css'

/** Laboratório (?tela=comprovantes): a janela dos comprovantes de depósito com anexos de mentira. */
const tela = (titulo: string, valor: string, cor: string, alto = false) => `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${alto ? 720 : 1280}" height="${alto ? 1500 : 760}" viewBox="0 0 ${alto ? 720 : 1280} ${alto ? 1500 : 760}">
  <rect width="100%" height="100%" fill="#f3f4f6"/><rect width="100%" height="${alto ? 520 : 300}" fill="${cor}"/>
  <text x="48" y="120" font-family="Arial" font-size="40" fill="#ffffffb0">${titulo}</text>
  <text x="48" y="230" font-family="Arial" font-weight="700" font-size="92" fill="#fff">${valor}</text>
  <circle cx="110" cy="${alto ? 400 : 430}" r="46" fill="#ff444f"/><text x="180" y="${alto ? 414 : 444}" font-family="Arial" font-size="34" fill="${alto ? '#fff' : '#111'}">Depósito</text>
  <text x="48" y="${alto ? 700 : 600}" font-family="Arial" font-weight="700" font-size="44" fill="#111">Wallet</text>
  <text x="48" y="${alto ? 800 : 680}" font-family="Arial" font-size="38" fill="#333">US Dollar</text></svg>`)}`
const PDF = 'data:application/pdf;base64,JVBERi0xLjQKMSAwIG9iago8PC9UeXBlL0NhdGFsb2cvUGFnZXMgMiAwIFI+PgplbmRvYmoKMiAwIG9iago8PC9UeXBlL1BhZ2VzL0tpZHNbMyAwIFJdL0NvdW50IDE+PgplbmRvYmoKMyAwIG9iago8PC9UeXBlL1BhZ2UvUGFyZW50IDIgMCBSL01lZGlhQm94WzAgMCAzMDAgNDAwXS9Db250ZW50cyA0IDAgUi9SZXNvdXJjZXM8PC9Gb250PDwvRjEgNSAwIFI+Pj4+Pj4KZW5kb2JqCjQgMCBvYmoKPDwvTGVuZ3RoIDcwPj4Kc3RyZWFtCkJUIC9GMSAxOCBUZiAzMCAzNDAgVGQgKENvbXByb3ZhbnRlIGRlIFBpeCkgVGogMCAtNDAgVGQgKFIkIDEwMCwwMCkgVGogRVQKZW5kc3RyZWFtCmVuZG9iago1IDAgb2JqCjw8L1R5cGUvRm9udC9TdWJ0eXBlL1R5cGUxL0Jhc2VGb250L0hlbHZldGljYT4+CmVuZG9iagp0cmFpbGVyCjw8L1Jvb3QgMSAwIFI+PgolJUVPRgo='
const h = (min: number) => new Date(Date.now() - min * 6e4).toISOString()
const ARQUIVOS: Record<string, string> = {
  a: PDF, b: tela('Valor total', '26.26 USD', '#1b1f28'), c: tela('Valor total estimado', '12.25 USD', '#1b1f28', true),
  d: tela('CR1002929 · Extrato', '2.711,48 USD', '#16233a', true), e: tela('Demo · Options', '10,000.00 USD', '#4b5563'), f: tela('Valor total estimado', '0.00 USD', '#1b1f28', true),
}
const base = { conjunto: 'PÚBLICO 4 | FXCM | H 25-55 A+ | Contato | R$100', campanha: 'GF | Victor | VSL /v/trafego | Benz | ABO | Públicos 4 e 2 | 08/12', bytes: 180000, nomeWhatsapp: null, userId: null }
const inicial = (): ComprovanteDoFunil[] => [
  { ...base, id: '1', telefone: '5554991837189', codigo: '00017124101700001', nome: 'Paulo Oliveira Cavalheiro', email: 'paulo.exemplo@gmail.com', anuncio: 'IRL-4 | Victor', recebidoEm: h(900), caminho: 'a', mime: 'application/pdf', situacao: 'aprovado', doDeposito: true, ativadoEm: h(880), contaNova: true,
    ia: { tipo: 'comprovante_deposito', valor: 100, moeda: 'BRL', motivo: 'O comprovante identifica a Attrus, intermediária de pagamentos da Deriv, como destinatária do Pix e informa o valor e a data.', descricao: 'O PDF do Banco Genial mostra um comprovante de Pix de R$ 100,00 para a Attrus Instituição de Pagamento S.A.', contaDemo: false },
    deposito: { conta: true, valor: 100, moeda: 'BRL', usd: 17.33, cotacao: 5.7711, tipo: 'comprovante_deposito', em: h(890), nota: null, lidoValor: 100, lidoMoeda: 'BRL', revisadoEm: null, revisadoPor: null } },
  { ...base, id: '2', telefone: '00017124101700002', nome: 'Lucas Fernando Alves', email: 'lucas.exemplo@gmail.com', anuncio: 'IRL-4 | Victor', recebidoEm: h(130), caminho: 'b', mime: 'image/jpeg', situacao: 'aprovado', doDeposito: true, ativadoEm: h(128), contaNova: true,
    ia: { tipo: 'saldo_deriv', valor: 26.26, moeda: 'USD', motivo: 'A tela da conta real da Deriv mostra saldo total positivo de 26,26 USD.', descricao: 'A página inicial da Deriv exibe o valor total de 26,26 USD e os botões Depósito e Transferência.', contaDemo: false },
    deposito: { conta: true, valor: 26.26, moeda: 'USD', usd: 26.26, cotacao: null, tipo: 'saldo_deriv', em: h(129), nota: null, lidoValor: 26.26, lidoMoeda: 'USD', revisadoEm: null, revisadoPor: null } },
  { ...base, id: '3', telefone: '5511988885368', nome: 'Jefferson Maicon de Souza', email: 'jefferson.exemplo@gmail.com', anuncio: 'REACTY | Victor', recebidoEm: h(240), caminho: 'c', mime: 'image/jpeg', situacao: 'aprovado', doDeposito: true, ativadoEm: h(238), contaNova: true,
    ia: { tipo: 'saldo_deriv', valor: 12.25, moeda: 'USD', motivo: 'A carteira da conta real na Deriv exibe saldo positivo de 12,25 USD.', descricao: 'A tela de visão geral da Deriv mostra 12,25 USD na carteira US Dollar.', contaDemo: false },
    deposito: { conta: true, valor: 12.25, moeda: 'USD', usd: 12.25, cotacao: null, tipo: 'saldo_deriv', em: h(239), nota: null, lidoValor: 12.25, lidoMoeda: 'USD', revisadoEm: null, revisadoPor: null } },
  { ...base, id: '4', telefone: '5511977779248', nome: 'teste Naor Bezerra', email: 'teste.exemplo@gmail.com', anuncio: null, campanha: null, conjunto: null, recebidoEm: h(600), caminho: 'd', mime: 'image/jpeg', situacao: 'aprovado', doDeposito: true, ativadoEm: h(598), contaNova: false,
    ia: { tipo: 'saldo_deriv', valor: 2711.48, moeda: 'USD', motivo: 'O print mostra saldo positivo em uma conta real da Binary.com, plataforma anterior da Deriv.', descricao: 'O extrato da Binary.com mostra saldo de 2.711,48 USD no cabeçalho e registros de retiradas para um agente de pagamento.', contaDemo: false },
    deposito: { conta: false, valor: 2711.48, moeda: 'USD', usd: 2711.48, cotacao: null, tipo: 'saldo_deriv', em: h(599), nota: 'Teste do Victor Cordeiro: foto de um extrato antigo da Binary.com (jan/2023), não é depósito', lidoValor: 2711.48, lidoMoeda: 'USD', revisadoEm: h(60), revisadoPor: 'Tiago Dal Ri' } },
  { ...base, id: '5', telefone: '5521966665856', nome: null, nomeWhatsapp: 'Rafa', email: null, anuncio: 'REACTY | Victor', recebidoEm: h(560), caminho: 'e', mime: 'image/jpeg', situacao: 'recusado', doDeposito: false, ativadoEm: null, contaNova: null,
    ia: { tipo: 'saldo_deriv', valor: 10000, moeda: 'USD', motivo: 'O saldo exibido é de demonstração e não comprova depósito em conta real.', descricao: 'A tela inicial da Deriv mostra as contas de demonstração Options e CFDs Standard, cada uma com saldo virtual de 10.000,00 USD.', contaDemo: true }, deposito: null },
  { ...base, id: '6', telefone: '5531955558584', nome: 'Pedro Miguel', email: 'pedro.exemplo@gmail.com', anuncio: 'REACTY | Victor', recebidoEm: h(760), caminho: 'f', mime: 'image/jpeg', situacao: 'recusado', doDeposito: false, ativadoEm: null, contaNova: null,
    ia: { tipo: 'saldo_deriv', valor: 0, moeda: 'USD', motivo: 'O saldo exibido na Deriv é de 0,00 USD e não comprova um depósito.', descricao: 'A tela de visão geral da Deriv mostra o valor total estimado de 0,00 USD e a mensagem “Faça seu primeiro depósito”.', contaDemo: false }, deposito: null },
]

export default function LabComprovantes() {
  const [aberta, setAberta] = useState(true)
  const api = useMemo(() => {
    let lista = inicial()
    const espera = <T,>(v: T) => new Promise<T>((r) => setTimeout(() => r(v), 350))
    return {
      comprovantes: () => espera(lista.map((x) => ({ ...x }))),
      arquivoDoComprovante: (caminho: string) => espera(ARQUIVOS[caminho] ?? ''),
      revisarComprovante: (id: string, acao: string, dados?: { valor?: number; moeda?: 'USD' | 'BRL'; nota?: string }) => {
        lista = lista.map((x) => {
          if (x.id !== id) return x
          const d = x.deposito ?? { conta: true, valor: null, moeda: null, usd: null, cotacao: null, tipo: x.ia.tipo, em: x.recebidoEm, nota: null, lidoValor: x.ia.valor, lidoMoeda: x.ia.moeda, revisadoEm: null, revisadoPor: null }
          const comum = { nota: dados?.nota ?? null, revisadoEm: new Date().toISOString(), revisadoPor: 'Tiago Dal Ri' }
          if (acao === 'desconsiderar') return { ...x, deposito: { ...d, ...comum, conta: false } }
          if (acao === 'contar') return { ...x, deposito: { ...d, ...comum, conta: true } }
          const v = dados?.valor ?? 0, m = dados?.moeda ?? 'USD'
          return { ...x, doDeposito: true, deposito: { ...d, ...comum, conta: true, valor: v, moeda: m, cotacao: m === 'BRL' ? 5.7711 : null, usd: m === 'BRL' ? Math.round((v / 5.7711) * 100) / 100 : v } }
        })
        return espera(undefined)
      },
    } as unknown as FunilApi
  }, [])
  return <div className="fe" style={{ minHeight: '100vh', padding: 40 }}>
    <button type="button" className="fe-btn" onClick={() => setAberta(true)}>Abrir os comprovantes</button>
    {aberta && <ComprovantesDoFunil api={api} parceiro="v" de="2026-12-08" ate="2026-12-09" periodo="desde 08/12" aoFechar={() => setAberta(false)} />}
  </div>
}
