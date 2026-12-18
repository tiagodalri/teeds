/**
 * Laboratório: Administração › Financeiro com o banco em memória (laboratorio.html?tela=financeiro).
 *   &estado=trava (padrão: aberto) | criar (1º acesso do geral) | provisoria (senha 'provisoria1') | sem (sem acesso) | convite (liberado, cria a senha no 1º acesso) | vazio
 *   &papel=leitor|editor (padrão: dono)
 * Senha do laboratório: 'financeiro1'.
 */
import { useMemo, useState } from 'react'
import type { Acesso, Anexo, Candidato, Categoria, Conta, DadosFin, FinApi, Historico, Lancamento, MeuAcesso, NovoLancamento, Papel, Parte, Projeto, RevShare, Socio } from '../../core/teeds/financeiro'
import { hoje, inicioDoMes, somarDias, somarMeses } from '../../core/teeds/financeiro'
import { FinanceiroPainel } from './FinanceiroPainel'
import '../admin-topo.css'

const q = new URLSearchParams(location.search)
const ESTADO = q.get('estado') ?? 'aberto'
const PAPEL = (q.get('papel') ?? 'dono') as Papel
// &restrito=1 é o Naor: os lançamentos de exemplo são da equipe, os novos são dele
const MEU_ID = q.get('restrito') === '1' ? 'u-naor' : 'u1'
const id = () => crypto.randomUUID()

function semente(vazio: boolean): DadosFin {
  const cat = (tipo: 'entrada' | 'saida', nome: string, cor: string, ordem: number): Categoria => ({ id: id(), marca: 'globalfly', tipo, nome, cor, ordem, ativo: true })
  const categorias = [
    cat('saida', 'Anúncios', '#2F6FDB', 1), cat('saida', 'Ferramentas e assinaturas', '#7C5CC4', 2), cat('saida', 'Servidores e tecnologia', '#0E8C9B', 3),
    cat('saida', 'Equipe e prestadores', '#C2410C', 4), cat('saida', 'Comissões de parceiros', '#B78D39', 5), cat('saida', 'Impostos e taxas', '#DC1F2E', 6),
    cat('saida', 'Contabilidade e jurídico', '#64748B', 7), cat('saida', 'Produção de conteúdo', '#DB2777', 8), cat('saida', 'Outras despesas', '#94A3B8', 9),
    cat('entrada', 'Markup da Deriv', '#0B9E4A', 1), cat('entrada', 'Vendas de planos', '#B78D39', 2), cat('entrada', 'Comissão de afiliado', '#2F8F72', 3), cat('entrada', 'Outras receitas', '#64748B', 4),
  ]
  const contas: Conta[] = [
    { id: id(), marca: 'globalfly', nome: 'Conta PJ', tipo: 'banco', saldo_inicial: 2500, cor: '#1E3D6E', ordem: 1, ativo: true },
    { id: id(), marca: 'globalfly', nome: 'Cakto', tipo: 'plataforma', saldo_inicial: 0, cor: '#2F8F72', ordem: 2, ativo: true },
  ]
  const socios: Socio[] = vazio ? [] : [
    { id: id(), marca: 'globalfly', nome: 'Tiago Dal Ri', percentual: 50, cor: '#1E3D6E', ordem: 1, ativo: true, parceiro: null },
    { id: id(), marca: 'globalfly', nome: 'Victor Cordeiro', percentual: 50, cor: '#B78D39', ordem: 2, ativo: true, parceiro: 'v' },
  ]
  const projetos: Projeto[] = [
    { id: id(), marca: 'globalfly', nome: 'Projeto Victor', cor: '#B78D39', parceiro: 'v', responsavel: 'Victor Cordeiro', ordem: 1, ativo: true },
    { id: id(), marca: 'globalfly', nome: 'Projeto Naor', cor: '#0E8C9B', parceiro: 'n', responsavel: 'Naor Bezerra', ordem: 2, ativo: true },
    { id: id(), marca: 'globalfly', nome: 'Projeto Kaique', cor: '#7C5CC4', parceiro: 'd', responsavel: 'Kaique', ordem: 3, ativo: true },
  ]
  // a divisão de cada projeto (16/11/2026): Victor 50/50 com o Tiago; Naor e Kaique 50% + 25% de cada sócio
  const partes: Parte[] = vazio ? [] : [
    { marca: 'globalfly', projeto_id: projetos[0].id, quem: `s:${socios[0].id}`, percentual: 50 }, { marca: 'globalfly', projeto_id: projetos[0].id, quem: `s:${socios[1].id}`, percentual: 50 },
    ...[1, 2].flatMap((i) => [
      { marca: 'globalfly', projeto_id: projetos[i].id, quem: `p:${projetos[i].parceiro}`, percentual: 50 },
      { marca: 'globalfly', projeto_id: projetos[i].id, quem: `s:${socios[0].id}`, percentual: 25 }, { marca: 'globalfly', projeto_id: projetos[i].id, quem: `s:${socios[1].id}`, percentual: 25 },
    ]),
  ]
  if (vazio) return { categorias, contas, socios, projetos, partes, lancamentos: [], revshare: [] }
  const c = (n: string) => categorias.find((x) => x.nome === n)!.id
  const h = hoje()
  const l: Lancamento[] = []
  const add = (x: Partial<Lancamento> & Pick<Lancamento, 'tipo' | 'descricao' | 'valor' | 'vencimento'>) => l.push({
    id: id(), marca: 'globalfly', pago_em: null, categoria_id: null, conta_id: contas[0].id, socio_id: null, projeto_id: null, pago_fora: false, pago_por: null, contraparte: null, forma: null, observacoes: null,
    grupo: null, parcela: null, parcelas: null, anexos: [], origem: null, origem_id: null, criado_por: 'u1', criado_em: new Date().toISOString(), atualizado_por: 'u1', atualizado_em: new Date().toISOString(), ...x,
  })
  // as cobranças do Facebook (as 31 dos prints de 10/11/2026), pagas no cartão do Tiago
  const fb = [12.68, 13.7, 12.79, 13.78, 20.83, 13.48, 21.34, 17.11, 13.83, 12.81, 17.51, 13.42, 17.06, 49.5, 42.87, 42.84, 12.76, 12.53, 75.18, 71.37, 44.35, 47.13, 111.51, 114.57, 102.45, 75.25, 63.8, 63.78, 73.27, 80.62, 68.31]
  fb.forEach((v, i) => { const d = somarDias(h, -Math.floor(i / 4)); add({ tipo: 'despesa', descricao: 'Anúncios do Facebook', valor: v, vencimento: d, pago_em: d, categoria_id: c('Anúncios'), conta_id: null, socio_id: socios[0].id, contraparte: 'Meta Platforms', forma: 'Cartão de crédito', projeto_id: projetos[0].id, anexos: i === 0 ? [{ path: 'lab/fatura-meta', nome: 'Fatura Meta Ads novembro.pdf', tipo: 'application/pdf', tamanho: 182000 }, { path: 'lab/recibo-meta', nome: 'Recibo do cartao FACEBK 2GL5TE6PX4.pdf', tipo: 'application/pdf', tamanho: 64000 }, { path: 'lab/extrato', nome: 'Extrato Infinite Pay.pdf', tipo: 'application/pdf', tamanho: 31000 }] : [] }) })
  for (let m = 0; m < 6; m++) {
    const d = somarMeses(h, -m)
    add({ tipo: 'receita', descricao: 'Markup da Deriv', valor: [4820.5, 3910.2, 3120, 2280.4, 1650, 980][m], vencimento: d, pago_em: m === 0 ? null : d, categoria_id: c('Markup da Deriv'), contraparte: 'Deriv', forma: 'Transferência', origem: 'markup-deriv', origem_id: `m${m}` })
    add({ tipo: 'despesa', descricao: 'Servidor DigitalOcean', valor: 312.4, vencimento: d, pago_em: m === 0 ? null : d, categoria_id: c('Servidores e tecnologia'), contraparte: 'DigitalOcean', forma: 'Cartão de crédito', grupo: 'g1', parcela: 6 - m })
    add({ tipo: 'despesa', descricao: 'Supabase Pro', valor: 145.9, vencimento: d, pago_em: m === 0 ? null : d, categoria_id: c('Ferramentas e assinaturas'), contraparte: 'Supabase', forma: 'Cartão de crédito' })
    if (m > 0) add({ tipo: 'receita', descricao: 'Vendas Black e Prestige', valor: [0, 2970, 1782, 1485, 891, 594][m], vencimento: d, pago_em: d, categoria_id: c('Vendas de planos'), conta_id: contas[1].id, contraparte: 'Cakto', forma: 'Plataforma', projeto_id: projetos[m % 2].id, origem: 'cakto', origem_id: `c${m}` })
    add({ tipo: 'despesa', descricao: 'Anúncios do Naor', valor: [0, 640, 520, 410, 300, 180][m] || 220, vencimento: d, pago_em: d, categoria_id: c('Anúncios'), conta_id: null, contraparte: 'Meta Platforms', forma: 'Cartão de crédito', projeto_id: projetos[1].id, pago_fora: true, pago_por: 'n' })
  }
  for (let i = 0; i < 8; i++) { const d = somarDias(h, -i); add({ tipo: 'receita', descricao: 'Markup do dia (/v)', valor: 410 + i * 23, vencimento: d, pago_em: d, categoria_id: c('Markup da Deriv'), contraparte: 'Deriv', projeto_id: projetos[0].id }); add({ tipo: 'receita', descricao: 'Markup do dia (/n)', valor: 290 + i * 17, vencimento: d, pago_em: d, categoria_id: c('Markup da Deriv'), contraparte: 'Deriv', projeto_id: projetos[1].id }) }
  add({ tipo: 'despesa', descricao: 'Contabilidade de outubro', valor: 650, vencimento: somarDias(h, -6), categoria_id: c('Contabilidade e jurídico'), contraparte: 'Escritório Alfa', forma: 'Boleto' })
  add({ tipo: 'despesa', descricao: 'Edição dos vídeos da live', valor: 1200, vencimento: somarDias(h, 4), categoria_id: c('Produção de conteúdo'), contraparte: 'Estúdio Norte', forma: 'Pix' })
  add({ tipo: 'receita', descricao: 'Comissão de afiliado', valor: 860.75, vencimento: somarDias(h, 9), categoria_id: c('Comissão de afiliado'), contraparte: 'Deriv', forma: 'Transferência' })
  // A receber (08/12/2026): o markup do mês passado cai no dia 15; um afiliado atrasado; uma baixa recente com valor diferente
  add({ tipo: 'receita', descricao: 'Markup Deriv · mês passado — Victor Cordeiro', valor: 27140.69, vencimento: somarDias(h, 7), categoria_id: c('Markup da Deriv'), contraparte: 'Deriv', forma: 'Plataforma', projeto_id: projetos[0].id, origem: 'markup-deriv', origem_id: 'lab:v', valor_usd: 4795.09, competencia: `${somarMeses(h, -1).slice(0, 7)}-01` })
  add({ tipo: 'receita', descricao: 'Markup Deriv · mês passado — Naor Bezerra', valor: 13792.69, vencimento: somarDias(h, 7), categoria_id: c('Markup da Deriv'), contraparte: 'Deriv', forma: 'Plataforma', projeto_id: projetos[1].id, origem: 'markup-deriv', origem_id: 'lab:n' })
  add({ tipo: 'receita', descricao: 'Afiliado Deriv de outubro (/n)', valor: 2610.4, vencimento: somarDias(h, -5), categoria_id: c('Comissão de afiliado'), contraparte: 'Deriv', forma: 'Transferência', projeto_id: projetos[1].id })
  add({ tipo: 'receita', descricao: 'Afiliado Deriv de outubro (/v)', valor: 2760.1, vencimento: somarDias(h, -20), pago_em: somarDias(h, -2), categoria_id: c('Comissão de afiliado'), contraparte: 'Deriv', forma: 'Transferência', projeto_id: projetos[0].id, observacoes: 'Valor previsto: R$ 2.820,00 (caiu 2.760,10 em ' + somarDias(h, -2).split('-').reverse().join('/').replace(/^(\d\d\/\d\d\/)\d\d(\d\d)$/, '$1$2') + ').' })
  add({ tipo: 'despesa', descricao: 'Edição dos criativos do Naor', valor: 480, vencimento: somarDias(h, -3), pago_em: somarDias(h, -3), categoria_id: c('Produção de conteúdo'), conta_id: null, socio_id: socios[0].id, projeto_id: projetos[1].id, pago_fora: true, contraparte: 'Estúdio Norte', forma: 'Pix' })
  add({ tipo: 'devolucao', descricao: 'Devolução de Naor a Tiago', valor: 200, vencimento: somarDias(h, -1), pago_em: somarDias(h, -1), conta_id: null, socio_id: socios[0].id, pago_fora: true, pago_por: 'n', forma: 'Pix' })
  add({ tipo: 'retirada', descricao: 'Distribuição de lucro de setembro', valor: 1500, vencimento: somarMeses(h, -1), pago_em: somarMeses(h, -1), socio_id: socios[1].id, forma: 'Pix' })
  add({ tipo: 'aporte', descricao: 'Aporte para os anúncios', valor: 3000, vencimento: somarMeses(h, -2), pago_em: somarMeses(h, -2), socio_id: socios[1].id, forma: 'Pix' })
  // o Revenue Share parcial do mês (20/11/2026): o do Victor informado ontem, o do Naor ainda não (&revshare=0 tira os dois)
  const revshare: RevShare[] = q.get('revshare') === '0' ? [] : [
    { marca: 'globalfly', projeto_id: projetos[0].id, mes: inicioDoMes(h), valor: 1180.4, moeda: 'USD', cotacao: 5.34, atualizado_em: new Date(Date.now() - 864e5).toISOString(), atualizado_por: 'u1' },
  ]
  return { categorias, contas, socios, projetos, partes, lancamentos: l, revshare }
}

function apiEmMemoria(): FinApi {
  let dados = semente(ESTADO === 'vazio')
  let destravado = ESTADO === 'aberto' || ESTADO === 'vazio'
  let acesso: MeuAcesso = ESTADO === 'criar' ? { admin: true, geral: true, tem: false }
    : ESTADO === 'sem' ? { admin: true, geral: false, tem: false }
      : ESTADO === 'convite' ? { admin: true, geral: false, tem: true, ativo: true, nesta: true, papel: 'editor', marcas: ['globalfly'], trocar_senha: true, criar: true }
      : { admin: true, geral: PAPEL === 'dono', tem: true, ativo: true, papel: PAPEL, marcas: ['globalfly'], trocar_senha: ESTADO === 'provisoria', projetos: q.get('restrito') === '1' ? ['lab'] : null }
  let senha = ESTADO === 'provisoria' ? 'provisoria1' : 'financeiro1'
  let falhas = 0
  const hist: Historico[] = []
  let acessos: Acesso[] = [
    { email: 'tiago@exemplo.com', nome: 'Tiago Dal Ri', papel: 'dono', marcas: ['*'], ativo: true, trocar_senha: false, bloqueado: false, ultimo_acesso: new Date().toISOString(), criado_em: new Date().toISOString(), eu: true },
    { email: 'victor@exemplo.com', nome: 'Victor Cordeiro', papel: 'leitor', marcas: ['globalfly'], ativo: true, trocar_senha: true, bloqueado: false, ultimo_acesso: null, criado_em: new Date().toISOString(), eu: false },
  ]
  const candidatos: Candidato[] = [{ email: 'naor@exemplo.com', nome: 'Naor Bezerra Santos', marcas: ['globalfly'] }, { email: 'victor@exemplo.com', nome: 'Victor Cordeiro', marcas: ['globalfly'] }, { email: 'saymonn@exemplo.com', nome: 'Saymonn Borba', marcas: ['globalfly'] }]
  const espera = <T,>(v: T) => new Promise<T>((r) => setTimeout(() => r(v), 180))
  const registrar = (acao: Historico['acao'], antes: Lancamento | null, depois: Lancamento | null) => hist.unshift({ id: hist.length + 1, lancamento_id: (depois ?? antes)!.id, acao, por: 'u1', em: new Date().toISOString(), antes, depois })
  return {
    marca: 'globalfly',
    meuId: MEU_ID,
    meuAcesso: () => espera(acesso),
    criarMinhaSenha: async (s) => { senha = s; acesso = ESTADO === 'convite' ? { ...acesso, criar: false, trocar_senha: false } : { admin: true, geral: true, tem: true, ativo: true, papel: 'dono', marcas: ['*'], trocar_senha: false } },
    entrar: async (s) => {
      await espera(null)
      if (s !== senha) { falhas++; return falhas >= 5 ? { erro: 'bloqueado', ate: new Date(Date.now() + 9e5).toISOString() } : { erro: 'senha', restam: 5 - falhas } }
      falhas = 0; destravado = !acesso.trocar_senha
      return { token: 'lab', expira_em: new Date(Date.now() + 432e5).toISOString(), papel: acesso.papel!, marcas: acesso.marcas!, trocar_senha: !!acesso.trocar_senha }
    },
    trocarSenha: async (a, n) => { if (a !== senha) return { erro: 'senha', restam: 4 }; if (a === n) return { erro: 'igual' }; senha = n; acesso = { ...acesso, trocar_senha: false }; destravado = true; return { ok: true } },
    sair: async () => { destravado = false },
    destravado: () => destravado,
    preparar: async () => undefined,
    // &restrito=1: a visão do Naor (o banco entrega só o Projeto Naor)
    ler: () => {
      if (q.get('restrito') !== '1') return espera(structuredClone(dados))
      const ids = dados.projetos.filter((p) => p.nome === 'Projeto Naor').map((p) => p.id)
      return espera(structuredClone({ ...dados, contas: [], projetos: dados.projetos.filter((p) => ids.includes(p.id)), partes: dados.partes.filter((x) => x.projeto_id && ids.includes(x.projeto_id)),
        revshare: dados.revshare.filter((x) => ids.includes(x.projeto_id)), lancamentos: dados.lancamentos.filter((l) => l.projeto_id && ids.includes(l.projeto_id)) }))
    },
    salvarLancamentos: async (l: NovoLancamento[]) => {
      const novos = l.map((x) => ({ ...x, id: x.id ?? id(), criado_por: MEU_ID, criado_em: new Date().toISOString(), atualizado_por: MEU_ID, atualizado_em: new Date().toISOString() }) as Lancamento)
      dados = { ...dados, lancamentos: [...novos, ...dados.lancamentos] }
      novos.forEach((n) => registrar('criou', null, n))
      return espera(novos)
    },
    atualizarLancamento: async (lid, campos) => {
      dados = { ...dados, lancamentos: dados.lancamentos.map((x) => { if (x.id !== lid) return x; const n = { ...x, ...campos } as Lancamento; registrar(!x.pago_em && n.pago_em ? 'pagou' : 'editou', x, n); return n }) }
    },
    atualizarGrupo: async (g, de, campos) => { dados = { ...dados, lancamentos: dados.lancamentos.map((x) => x.grupo === g && x.vencimento >= de ? { ...x, ...campos } as Lancamento : x) } },
    apagarLancamentos: async (ids) => { dados.lancamentos.filter((x) => ids.includes(x.id)).forEach((x) => registrar('apagou', x, null)); dados = { ...dados, lancamentos: dados.lancamentos.filter((x) => !ids.includes(x.id)) } },
    salvarCategoria: async (c) => { const n = { id: c.id ?? id(), marca: 'globalfly', ordem: 99, ativo: true, cor: '#64748B', ...c } as Categoria; dados = { ...dados, categorias: c.id ? dados.categorias.map((x) => x.id === c.id ? { ...x, ...c } : x) : [...dados.categorias, n] }; return n },
    salvarConta: async (c) => { const n = { id: c.id ?? id(), marca: 'globalfly', ordem: 99, ativo: true, tipo: 'banco', saldo_inicial: 0, cor: '#1E3D6E', ...c } as Conta; dados = { ...dados, contas: c.id ? dados.contas.map((x) => x.id === c.id ? { ...x, ...c } : x) : [...dados.contas, n] }; return n },
    salvarPartes: async (pid, lista) => { dados = { ...dados, partes: [...dados.partes.filter((x) => x.projeto_id !== pid), ...lista.map((x) => ({ ...x, marca: 'globalfly', projeto_id: pid }))] } },
    salvarRevShare: async (pid, mes, valor, moeda, cotacao) => {
      await espera(null)
      const resto = dados.revshare.filter((x) => !(x.projeto_id === pid && x.mes === mes))
      dados = { ...dados, revshare: valor == null ? resto : [...resto, { marca: 'globalfly', projeto_id: pid, mes, valor, moeda, cotacao: moeda === 'USD' ? cotacao : null, atualizado_em: new Date().toISOString(), atualizado_por: 'u1' }] }
    },
    cotacao: () => espera(q.get('cotacao') === '0' ? null : 5.36),
    salvarProjeto: async (p) => { const n = { id: p.id ?? id(), marca: 'globalfly', ordem: 99, ativo: true, cor: '#2F6FDB', parceiro: null, responsavel: null, ...p } as Projeto; dados = { ...dados, projetos: p.id ? dados.projetos.map((x) => x.id === p.id ? { ...x, ...p } : x) : [...dados.projetos, n] }; return n },
    salvarSocio: async (s) => { const n = { id: s.id ?? id(), marca: 'globalfly', ordem: 99, ativo: true, percentual: 0, cor: '#B78D39', ...s } as Socio; dados = { ...dados, socios: s.id ? dados.socios.map((x) => x.id === s.id ? { ...x, ...s } : x) : [...dados.socios, n] }; return n },
    historico: () => espera(hist),
    pessoas: () => espera([{ user_id: 'u1', nome: 'Tiago Dal Ri', email: 'tiago@exemplo.com' }]),
    acessos: () => espera(acessos),
    candidatos: () => espera(candidatos),
    darAcesso: async (email, papel, marcas, s) => {
      const c = candidatos.find((x) => x.email === email)
      const j = acessos.find((a) => a.email === email)
      acessos = j ? acessos.map((a) => a.email === email ? { ...a, papel, marcas, ativo: true, trocar_senha: s ? true : a.trocar_senha } : a)
        : [...acessos, { email, nome: c?.nome ?? null, papel, marcas, ativo: true, trocar_senha: true, bloqueado: false, ultimo_acesso: null, criado_em: new Date().toISOString(), eu: false }]
    },
    tirarAcesso: async (email) => { acessos = acessos.map((a) => a.email === email ? { ...a, ativo: false } : a) },
    limitarProjetos: async (email, projetos) => { acessos = acessos.map((a) => a.email === email ? { ...a, projetos } : a) },
    enviarAnexo: async (_l, f): Promise<Anexo> => espera({ path: `lab/${f.name}`, nome: f.name, tipo: f.type, tamanho: f.size }),
    linkDoAnexo: async (a) => {
      let u = pdfsDeExemplo.get(a.path)
      if (!u) { u = pdfDeExemplo(a.nome.replace(/\.pdf$/i, ''), ['Fornecedor: Exemplo Ltda.', `Arquivo: ${a.nome}`, 'Data: 10/11/2026', 'Forma de pagamento: Cartao de credito', 'Comprovante de exemplo do laboratorio']); pdfsDeExemplo.set(a.path, u) }
      return espera(u)
    },
    apagarAnexo: async () => undefined,
  }
}


/** PDF de exemplo montado na hora (só no laboratório), para a miniatura e a prévia terem o que mostrar. */
function pdfDeExemplo(titulo: string, linhas: string[]): string {
  const esc = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[()\\]/g, '\\$&')
  const corpo = [
    'BT /F2 22 Tf 56 770 Td (' + esc(titulo) + ') Tj ET',
    '0.85 g 56 750 500 2 re f 0 g',
    ...linhas.map((l, i) => `BT /F1 12 Tf 56 ${720 - i * 22} Td (${esc(l)}) Tj ET`),
    '0.95 g 56 420 500 60 re f 0 g',
    'BT /F2 16 Tf 72 444 Td (Total pago) Tj ET',
  ].join('\n')
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>',
    `<< /Length ${corpo.length} >>\nstream\n${corpo}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
  ]
  let pdf = '%PDF-1.4\n'
  const pos: number[] = []
  objs.forEach((o, i) => { pos.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n` })
  const xref = pdf.length
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${pos.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}`
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
  return URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' }))
}
const pdfsDeExemplo = new Map<string, string>()

export default function LabFinanceiro() {
  const api = useMemo(apiEmMemoria, [])
  const [pedido, setPedido] = useState(0)
  return (
    <div className="admin-shell">
      <main className="admin-main" style={{ gridColumn: '1 / -1' }}>
        <header className="admin-top"><div><span className="rot">GlobalFly Trade Admin</span><h1>Financeiro</h1>
          <p>Custos, receitas, contas a pagar e a receber e a divisão do resultado entre os sócios. Protegido por senha individual.</p></div>
          <div className="admin-top-acoes"><button className="admin-refresh" onClick={() => setPedido((n) => n + 1)}>Atualizar</button></div></header>
        <FinanceiroPainel api={api} pedido={pedido} nomeDaPlataforma="GlobalFly Trade" />
      </main>
    </div>
  )
}
