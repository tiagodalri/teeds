/**
 * Laboratório (?tela=ficha-nova&caso=completo|muitos|so-demo|nunca|erro)(&tema=escuro): a nova ficha com clientes de
 * exemplo (nenhum dado de pessoa real). As leituras do banco são respondidas aqui mesmo.
 */
import { useState } from 'react'
import type { ClienteRegistro } from '../../core/teeds/clientes'
import type { FichaNovaDados } from '../../core/teeds/fichaNova'
import { FichaNova } from './FichaNova'

const q = new URLSearchParams(location.search)
const caso = q.get('caso') ?? 'completo'
if (q.get('tema')) document.documentElement.dataset.tema = q.get('tema')!
const ha = (dias: number, h = 0) => new Date(Date.now() - dias * 864e5 - h * 36e5).toISOString()
const dia = (dias: number) => ha(dias).slice(0, 10)

const completo = (): FichaNovaDados => ({
  cliente: { nome: 'Cliente de Exemplo', foto: null, categoria: 'gold', parceiro: 'n', parceiroNome: 'Parceiro Exemplo', telefone: '11900000000', criadoEm: ha(40), vistoEm: ha(0, 5), acessos: 30, segundos: 60000 },
  conta: { conectadaEm: ha(28), saldo: 50, saldoDemo: 9000, lidoEm: ha(0, 1), reais: 1 },
  depositos: [
    { k: 1, em: ha(27.9), valor: 20, saldoAntes: 0, operacoes: 100, resultado: -15, markup: 3, volume: 60, primeiraOp: ha(27.8), stopEm: null, zerouEm: null, acabouEm: null },
    { k: 2, em: ha(26), valor: 30, saldoAntes: 5, operacoes: 200, resultado: -34.5, markup: 6, volume: 120, primeiraOp: ha(25.9), stopEm: ha(26, 0.1), zerouEm: null, acabouEm: ha(18) },
    { k: 3, em: ha(8), valor: 80, saldoAntes: 0.5, operacoes: 150, resultado: -10, markup: 5, volume: 90, primeiraOp: ha(7.9), stopEm: null, zerouEm: ha(18), acabouEm: null },
    { k: 4, em: ha(6), valor: 10, saldoAntes: 70.5, operacoes: 150, resultado: -30.5, markup: 4, volume: 90, primeiraOp: ha(5.9), stopEm: ha(6, 0.15), zerouEm: null, acabouEm: null },
  ],
  saques: [], idasVoltas: [{ em: ha(5), valor: 40, volta: ha(4.99) }],
  zerou: [{ em: ha(18), sobrou: 0.5, fora: false }],
  saldoPorDia: [[28, 20], [27, 12], [26, 35], [24, 28], [22, 20], [20, 9], [18, 0.5], [8, 80], [7, 70.5], [6, 75], [4, 60], [2, 50]].map(([d, saldo]) => ({ conta: 'CR0', dia: dia(d), saldo })),
  real: { operacoes: 600, ganhas: 420, volume: 360, resultado: -90, markup: 18, primeira: ha(27.8), ultima: ha(0, 20), maiorGanho: 5, maiorPerda: -4, entradaMedia: 0.6, ia: -80, manual: -10, opsIa: 560, opsManual: 40 },
  demo: { operacoes: 2000, resultado: -25, sessoes: 30 },
  porNome: [{ nome: 'GF Raptor', robo: 'goreme', fonte: 'ia', operacoes: 400, ganhas: 300, resultado: -65, markup: 12 }, { nome: 'GF Falcon', robo: 'falcon', fonte: 'ia', operacoes: 160, ganhas: 100, resultado: -15, markup: 4 }, { nome: 'Manual', robo: null, fonte: 'manual', operacoes: 40, ganhas: 20, resultado: -10, markup: 2 }],
  porAtivo: [{ ativo: 'R_75', operacoes: 560, ganhas: 390, resultado: -92 }, { ativo: '1HZ25V', operacoes: 30, ganhas: 22, resultado: 1.5 }, { ativo: 'R_50', operacoes: 10, ganhas: 8, resultado: 0.5 }],
  porDia: [[28, 60, -4], [27, 80, -8], [26, 90, -12], [24, 50, -7], [22, 40, 3], [20, 60, -11], [18, 50, -9], [8, 60, 2], [7, 40, 4], [6, 50, -33], [4, 12, -10], [2, 8, -5]].map(([d, operacoes, resultado]) => ({ dia: dia(d), operacoes, resultado, markup: operacoes * 0.03 })),
  porHora: [[8, 60, 4], [9, 90, -10], [10, 110, -35], [14, 60, 5], [16, 50, -8], [19, 70, 3], [20, 100, -40], [22, 60, -9]].map(([hora, operacoes, resultado]) => ({ hora, operacoes, resultado })),
  finais: [{ final: 'meta', vezes: 12, media: 1.5, total: 18, religou: 4 }, { final: 'stop', vezes: 10, media: -9, total: -90, religou: 5 }, { final: 'parou', vezes: 4, media: -1, total: -4, religou: 0 }, { final: 'saldo', vezes: 1, media: -4, total: -4, religou: 0 }],
  limites: { metaMin: 1, metaMax: 2, metaComum: 1.5, stopMin: 5, stopMax: 12 }, rodando: false,
  aulas: { total: 35, concluidas: 20, segundos: 9000, primeira: ha(29), ultima: ha(5), faltam: ['Aula de exemplo 1', 'Aula de exemplo 2', 'Aula de exemplo 3'] },
  lives: { quantas: 5, segundos: 12000, ultima: ha(0, 20) },
  uso: { dias: 12, primeiro: dia(29), aparelhos: ['computador', 'celular'], telas: [['robos', 9000], ['operar', 7000], ['aovivo', 5000], ['inicio', 3000], ['aulas', 2000], ['ajuda', 300], ['gerenciamento', 200], ['perfil', 100]].map(([pagina, segundos]) => ({ pagina: String(pagina), segundos: Number(segundos) })) },
  contato: { suporte: 2, suporteUltima: ha(4), suporteAberto: 0, whatsapp: null, assessor: null, notificacoes: 0 },
  compras: [],
  linha: [
    { tipo: 'manual', grupo: 'operacao', em: ha(0, 20), d: { demo: false, ganhas: 1, operacoes: 3, resultado: -2 } }, { tipo: 'live', grupo: 'estudo', em: ha(0, 21), d: { segundos: 600 } },
    { tipo: 'ia', grupo: 'operacao', em: ha(3), d: { ate: ha(2.99), demo: true, nome: 'GF Falcon, GF Legacy', final: 'meta', metas: 3, stops: 0, sessoes: 3, operacoes: 60, resultado: 40 } },
    { tipo: 'ia', grupo: 'operacao', em: ha(4), d: { ate: ha(3.999), demo: false, nome: 'GF Raptor', final: 'stop', metas: 0, stops: 1, sessoes: 1, operacoes: 12, resultado: -10 } },
    { tipo: 'foi', grupo: 'dinheiro', em: ha(5), d: { valor: 40, volta: ha(4.99) } }, { tipo: 'suporte', grupo: 'outros', em: ha(4.1), d: {} }, { tipo: 'deposito', grupo: 'dinheiro', em: ha(8), d: { valor: 80 } },
    { tipo: 'zerou', grupo: 'dinheiro', em: ha(18), d: { sobrou: 0.5, fora: false } }, { tipo: 'primeira_op', grupo: 'operacao', em: ha(27.8), d: { fonte: 'ia' } }, { tipo: 'conta', grupo: 'dinheiro', em: ha(28), d: { real: true } },
    { tipo: 'aulas', grupo: 'estudo', em: ha(29), d: { quantas: 4, titulo: 'Aula de exemplo 1' } }, { tipo: 'cadastro', grupo: 'outros', em: ha(40), d: {} },
  ],
})

/** 22 depósitos, 40 dias operados e valores altos: o que aperta a tela. */
const muitos = (): FichaNovaDados => {
  const f = completo()
  f.cliente = { ...f.cliente, nome: 'Maria Aparecida dos Santos Albuquerque de Exemplo', categoria: 'prestige', parceiro: null, parceiroNome: null, vistoEm: ha(11) }
  f.conta = { ...f.conta, saldo: 0.24, reais: 2 }
  f.depositos = Array.from({ length: 22 }, (_, i) => ({ k: i + 1, em: ha(44 - i * 1.5), valor: 1250.5 + i * 40, saldoAntes: i % 3 ? 210.4 : 0.3, operacoes: 300, resultado: i % 4 ? -1100.25 : 320.1, markup: 88.4, volume: 9000, primeiraOp: ha(43.9 - i * 1.5), stopEm: i % 5 === 1 ? ha(44 - i * 1.5, 0.2) : null, zerouEm: i && i % 3 === 0 ? ha(44.6 - i * 1.5) : null, acabouEm: i % 3 === 2 ? ha(43.1 - i * 1.5) : null }))
  f.saques = [{ em: ha(20), valor: 4200.75 }, { em: ha(13), valor: 980 }]
  f.zerou = Array.from({ length: 7 }, (_, i) => ({ em: ha(40 - i * 4.4), sobrou: 0.12, fora: i === 6 }))
  f.saldoPorDia = Array.from({ length: 40 }, (_, i) => ({ conta: i % 2 ? 'CR1' : 'CR2', dia: dia(44 - i), saldo: i % 7 === 6 ? 0.2 : 900 + (i % 7) * 310 }))
  f.porDia = Array.from({ length: 40 }, (_, i) => ({ dia: dia(44 - i), operacoes: 210, resultado: i % 3 ? -512.35 : 298.1, markup: 60.2 }))
  f.porHora = Array.from({ length: 24 }, (_, i) => ({ hora: i, operacoes: 320, resultado: i % 3 ? -412.35 : 198.1 }))
  f.real = { ...f.real, resultado: -21450.9, ia: -22950.9, manual: 1500, opsManual: 900, volume: 198450.2, markup: 1944.8 }
  f.compras = [{ produto: 'GF Black', valor: 997, em: ha(30) }, { produto: 'GF Prestige', valor: 2497, em: ha(12) }]
  f.linha = Array.from({ length: 180 }, (_, i) => ({ ...f.linha[i % f.linha.length], em: ha(i / 4) }))
  return f
}
const vazio = (acessou: boolean): FichaNovaDados => ({
  ...completo(), cliente: { nome: acessou ? 'Exemplo Só Demo' : null, foto: null, categoria: 'gold', parceiro: null, parceiroNome: null, telefone: acessou ? '11900000000' : null, criadoEm: ha(9), vistoEm: acessou ? ha(5) : null, acessos: acessou ? 6 : 0, segundos: acessou ? 4000 : 0 },
  conta: { conectadaEm: null, saldo: null, saldoDemo: acessou ? 9800 : null, lidoEm: null, reais: 0 },
  depositos: [], saques: [], idasVoltas: [], zerou: [], saldoPorDia: [], porNome: [], porAtivo: [], porDia: [], porHora: [], finais: [], compras: [],
  real: { operacoes: 0, ganhas: 0, volume: 0, resultado: 0, markup: 0, primeira: null, ultima: null, maiorGanho: null, maiorPerda: null, entradaMedia: null, ia: 0, manual: 0, opsIa: 0, opsManual: 0 },
  demo: acessou ? { operacoes: 240, resultado: 31.2, sessoes: 9 } : { operacoes: 0, resultado: 0, sessoes: 0 }, limites: { metaMin: null, metaMax: null, metaComum: null, stopMin: null, stopMax: null },
  aulas: { total: 35, concluidas: 0, segundos: 0, primeira: null, ultima: null, faltam: [] }, lives: { quantas: 0, segundos: 0, ultima: null }, uso: { dias: acessou ? 2 : 0, primeiro: null, aparelhos: acessou ? ['celular'] : [], telas: [] },
  contato: { suporte: 0, suporteUltima: null, suporteAberto: 0, whatsapp: null, assessor: null, notificacoes: 0 }, linha: [{ tipo: 'cadastro', grupo: 'outros', em: ha(9), d: {} }],
})
const dados = caso === 'muitos' ? muitos() : caso === 'so-demo' ? vazio(true) : caso === 'nunca' ? vazio(false) : completo()
const cheio = caso === 'completo' || caso === 'muitos'
const antiga = {
  cliente: { user_id: 'u1', nome: dados.cliente.nome, email: 'exemplo@exemplo.com', telefone: dados.cliente.telefone, cpf: null, marca: 'globalfly', plano_id: 'gf-member', situacao: 'ativo', criado_em: dados.cliente.criadoEm, visto_em: dados.cliente.vistoEm, total_acessos: dados.cliente.acessos, tempo_total_segundos: dados.cliente.segundos },
  contas: cheio ? [{ conta_id: 'CR0', tipo: 'real', moeda: 'USD', saldo: 50, conectada_em: ha(28), vista_em: ha(0), extrato_em: ha(0) }] : [],
  aulas: cheio ? [{ aula_id: 'a1', aberturas: 2, segundos: 600, posicao_max: 600, concluida: true, primeira_vez: ha(24), ultima_vez: ha(20) }] : [],
  acessos: { dias: cheio ? [{ dia: dia(1), acessos: 3, segundos: 3000, dispositivo: 'computador' }] : [], dias_com_acesso: 16, por_dispositivo: [] },
  robos: { por_robo: [], ultimas: cheio ? [{ robo_nome: 'GF Raptor', robo_id: 'goreme', demo: false, moeda: 'USD', situacao: 'encerrada', operacoes: 12, ganhas: 5, perdidas: 7, resultado: -10, entrada_inicial: 0.5, stop_loss: 10, take_profit: 1, motivo_da_parada: 'limite de perda atingido', criada_em: ha(4), encerrada_em: ha(3.9), conta_id: 'CR0' }] : [] },
  operacoes: { resumo: {}, ultimas: cheio ? [{ robo_nome: 'GF Raptor', ativo: 'R_75', tipo_contrato: 'DIGITOVER', demo: false, moeda: 'USD', entrada: 0.35, pagamento: 0.5, resultado: 0.15, markup: 0.02, ganhou: true, digito_entrada: 4, digito_saida: 7, executada_em: ha(4), conta_id: 'CR0' }] : [] },
  markup: { resumo: {}, por_dia: cheio ? [{ dia: dia(4), operacoes: 12, comissao: 0.36, entradas: 8, resultado: -10 }] : [], por_conta: [], por_origem: [] },
  extrato: { resumo: { depositos: 140, saques: 40, lancamentos: 6 }, lancamentos: cheio ? [{ conta_id: 'CR0', tipo: 'withdrawal', valor: 40, moeda: 'USD', saldo_depois: 0, descricao: 'Saque', ocorrida_em: ha(4), demo: false }, { conta_id: 'CR0', tipo: 'deposit', valor: 80, moeda: 'USD', saldo_depois: 80.5, descricao: 'Depósito', ocorrida_em: ha(6), demo: false }] : [] },
  emails: { enviados: 1, entregues: 1, abertos: 1, clicados: 0, voltaram: 0, mensagens: [{ campanha: 'boas-vindas', enviado_em: ha(40), situacao: 'aberto', aberturas: 1, cliques: 0, primeira_abertura: ha(39), eventos: [] }] },
}
const medias = { depositantes: 100, redepositaram: 40, redepositoMedio: 60, primeiroMedio: 40, depositouTipico: 45, markupTipico: 10 }
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'Content-Type': 'application/json' } })
const rede = window.fetch
window.fetch = (async (u: RequestInfo | URL, i?: RequestInit) => {
  const s = String(u instanceof Request ? u.url : u)
  if (!/\/(rest|functions)\/v1\//.test(s)) return rede(u, i)
  if (s.includes('teeds_ficha_nova_medias')) return json(medias)
  if (s.includes('teeds_ficha_nova')) return caso === 'erro' ? json({ message: 'x' }, 500) : json(dados)
  if (s.includes('teeds_cliente_ficha')) return json(antiga)
  if (s.includes('teeds_cliente_rastro')) return json({ regiao: { cidade: 'São Paulo', estado: 'SP', pais: 'BR' }, paginas: [], cliques: [], por_dia: [] })
  return json(s.includes('/rpc/') ? null : [])
}) as typeof fetch

const registro = { userId: 'u1', nome: dados.cliente.nome, email: 'exemplo@exemplo.com', telefone: dados.cliente.telefone, criadoEm: dados.cliente.criadoEm, vistoEm: dados.cliente.vistoEm, categoria: dados.cliente.categoria, parceiro: dados.cliente.parceiro, totalAcessos: dados.cliente.acessos, origem: { canal: 'anuncio-meta', anuncioNome: 'Anúncio de exemplo', campanha: 'Campanha de exemplo', primeiraEm: ha(47) } } as unknown as ClienteRegistro
const sessao = { token: 'x', refresh: 'x', expiraEm: Date.now() + 36e5, usuario: { id: 'lab', email: 'lab@exemplo.com' } } as any

export default function LabFichaNova() {
  const [aberta, setAberta] = useState(true)
  if (!aberta) return <button type="button" onClick={() => setAberta(true)}>Abrir a ficha</button>
  return <FichaNova sessao={sessao} cliente={registro} fechar={() => setAberta(false)} abrirSuporte={() => {}} edicao={<>
    <div className="adm-form"><label><span>Plano</span><select><option>GF Member</option></select></label><label><span>Validade</span><input type="date" /></label></div>
    <footer><div className="adm-ficha-perigo"><button type="button">Cancelar acesso</button><button type="button">Excluir cadastro</button></div><button type="button">Salvar</button></footer>
  </>} />
}
