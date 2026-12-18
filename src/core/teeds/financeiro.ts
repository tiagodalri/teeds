/**
 * Financeiro (11/11/2026). O banco (migração 20261111180000_financeiro) guarda tudo; esta camada:
 *   - abre e fecha a trava (senha individual → token de 12 h no cabeçalho x-fin-token);
 *   - lê e grava lançamentos, categorias, contas, sócios, acessos e histórico;
 *   - faz as contas da tela (resumo, mês a mês, categorias, divisão entre os sócios).
 *
 * O token fica no sessionStorage: fechar a aba tranca o financeiro. A tela também tranca sozinha
 * depois de 20 minutos sem mexer (FinanceiroPainel).
 */
import type { SessaoTeeds } from './conta'
import { SUPABASE } from './config'

export type TipoLancamento = 'receita' | 'despesa' | 'aporte' | 'retirada' | 'devolucao'
export type Papel = 'dono' | 'editor' | 'leitor'

export interface Categoria { id: string; marca: string; tipo: 'entrada' | 'saida'; nome: string; cor: string; ordem: number; ativo: boolean }
export interface Conta { id: string; marca: string; nome: string; tipo: 'banco' | 'caixa' | 'cartao' | 'plataforma' | 'outro'; saldo_inicial: number; cor: string; ordem: number; ativo: boolean }
export interface Projeto { id: string; marca: string; nome: string; cor: string; parceiro: string | null; responsavel: string | null; ordem: number; ativo: boolean }
export interface Socio { id: string; marca: string; nome: string; percentual: number; cor: string; ordem: number; ativo: boolean
  /** o código de parceiro de divulgação desta pessoa, quando o sócio também é parceiro (Victor = 'v') */
  parceiro: string | null }
export interface Anexo { path: string; nome: string; tipo: string; tamanho: number }
export interface Lancamento {
  id: string; marca: string; tipo: TipoLancamento; descricao: string; valor: number
  vencimento: string; pago_em: string | null
  categoria_id: string | null; conta_id: string | null; socio_id: string | null; projeto_id: string | null
  contraparte: string | null; forma: string | null; observacoes: string | null
  grupo: string | null; parcela: number | null; parcelas: number | null
  /** pago por fora (o parceiro pagou do bolso dele): só no custo do projeto */
  pago_fora: boolean
  /** o parceiro (não sócio) que pagou do bolso, ou que fez a devolução: código n, d… */
  pago_por: string | null
  anexos: Anexo[]; origem: string | null; origem_id: string | null
  /** o valor em dólar, quando o dinheiro é em US$ (markup e afiliado da Deriv): na tela ele é o destaque e o R$ fica de referência (17/12/2026) */
  valor_usd?: number | null
  /** o mês a que pertence ('AAAA-MM-01'), quando é diferente do dia em que o dinheiro caiu: o markup de novembro cai em
   *  15/12, mas é receita de novembro e entra no fechamento de novembro (17/12/2026). null = o dia do pagamento */
  competencia?: string | null
  criado_por: string | null; criado_em: string; atualizado_por: string | null; atualizado_em: string
}
export type NovoLancamento = Omit<Lancamento, 'id' | 'criado_por' | 'criado_em' | 'atualizado_por' | 'atualizado_em'> & { id?: string }
export interface Historico { id: number; lancamento_id: string | null; acao: 'criou' | 'editou' | 'pagou' | 'reabriu' | 'apagou'; por: string | null; em: string; antes: Partial<Lancamento> | null; depois: Partial<Lancamento> | null }
export interface Acesso { email: string; nome: string | null; papel: Papel; marcas: string[]; ativo: boolean; trocar_senha: boolean; bloqueado: boolean; ultimo_acesso: string | null; criado_em: string; eu: boolean; projetos?: string[] | null }
export interface Candidato { email: string; nome: string | null; marcas: string[] }
export interface Pessoa { user_id: string; nome: string; email: string }
export interface MeuAcesso { admin: boolean; geral?: boolean; tem: boolean; nesta?: boolean; ativo?: boolean; papel?: Papel | null; marcas?: string[]; trocar_senha?: boolean; criar?: boolean; bloqueado_ate?: string | null
  /** só estes projetos (24/11/2026: o Naor vê só o projeto dele); null/ausente = todos */
  projetos?: string[] | null }
export type ResultadoEntrada = { token: string; expira_em: string; papel: Papel; marcas: string[]; trocar_senha: boolean } | { erro: 'senha'; restam: number } | { erro: 'bloqueado'; ate: string } | { erro: 'sem-acesso' } | { erro: 'criar' }
export type ResultadoTroca = { ok: true } | { erro: 'senha'; restam: number } | { erro: 'bloqueado'; ate: string } | { erro: 'sem-acesso' | 'fraca' | 'igual' }

/** Quem leva quanto do lucro de um projeto (projeto_id null = custo geral). quem = 's:<sócio>' ou 'p:<parceiro>'. */
export interface Parte { marca: string; projeto_id: string | null; quem: string; percentual: number }
/**
 * Revenue Share da Deriv informado à mão (20/11/2026): o valor parcial do mês, por projeto, que o Tiago atualiza todo dia
 * olhando o painel de afiliado. Não é lançamento: só alimenta a previsão do fechamento do mês no Resumo.
 * mes = 'AAAA-MM-01'; moeda USD usa a cotação do momento em que foi salvo.
 */
export interface RevShare { marca: string; projeto_id: string; mes: string; valor: number; moeda: 'USD' | 'BRL'; cotacao: number | null; atualizado_em: string; atualizado_por: string | null }
export interface DadosFin { categorias: Categoria[]; contas: Conta[]; socios: Socio[]; projetos: Projeto[]; partes: Parte[]; lancamentos: Lancamento[]; revshare: RevShare[] }

/** Tudo o que a tela pede ao banco. O laboratório troca por uma versão em memória. */
export interface FinApi {
  marca: string
  /** quem está usando (o parceiro limitado só mexe no que ele mesmo lançou) */
  meuId: string
  meuAcesso(): Promise<MeuAcesso>
  criarMinhaSenha(senha: string): Promise<void>
  entrar(senha: string): Promise<ResultadoEntrada>
  trocarSenha(atual: string, nova: string): Promise<ResultadoTroca>
  sair(): Promise<void>
  /** Há um token guardado e ainda no prazo? */
  destravado(): boolean
  preparar(): Promise<void>
  ler(): Promise<DadosFin>
  salvarLancamentos(l: NovoLancamento[]): Promise<Lancamento[]>
  atualizarLancamento(id: string, campos: Partial<NovoLancamento>): Promise<void>
  atualizarGrupo(grupo: string, aPartirDe: string, campos: Partial<NovoLancamento>): Promise<void>
  apagarLancamentos(ids: string[]): Promise<void>
  salvarCategoria(c: Partial<Categoria> & { tipo: Categoria['tipo']; nome: string }): Promise<Categoria>
  salvarConta(c: Partial<Conta> & { nome: string }): Promise<Conta>
  salvarSocio(s: Partial<Socio> & { nome: string }): Promise<Socio>
  salvarProjeto(p: Partial<Projeto> & { nome: string }): Promise<Projeto>
  /** troca a divisão de um projeto (null = custo geral); só o dono, somando 100% */
  salvarPartes(projetoId: string | null, partes: Array<{ quem: string; percentual: number }>): Promise<void>
  /** grava (ou apaga, com valor null) o Revenue Share parcial de um projeto no mês ('AAAA-MM-01'); editor ou dono */
  salvarRevShare(projetoId: string, mes: string, valor: number | null, moeda: RevShare['moeda'], cotacao: number | null): Promise<void>
  /** dólar comercial agora (null = sem resposta) */
  cotacao(): Promise<number | null>
  historico(limite?: number): Promise<Historico[]>
  pessoas(ids: string[]): Promise<Pessoa[]>
  acessos(): Promise<Acesso[]>
  candidatos(): Promise<Candidato[]>
  darAcesso(email: string, papel: Papel, marcas: string[], senha: string | null): Promise<void>
  tirarAcesso(email: string): Promise<void>
  /** null = volta a ver todos os projetos; com ids = só esses (a pessoa precisa ser leitor) */
  limitarProjetos(email: string, projetos: string[] | null): Promise<void>
  enviarAnexo(lancamentoId: string, arquivo: File): Promise<Anexo>
  linkDoAnexo(a: Anexo): Promise<string>
  apagarAnexo(a: Anexo): Promise<void>
}

// ── Token ─────────────────────────────────────────────────────────────────────────────────────────
const CHAVE_TOKEN = 'fin.token'
interface TokenGuardado { token: string; expira: number; usuario: string }
function lerToken(usuario: string): TokenGuardado | null {
  try {
    const t = JSON.parse(sessionStorage.getItem(CHAVE_TOKEN) ?? 'null') as TokenGuardado | null
    return t && t.usuario === usuario && t.expira > Date.now() ? t : null
  } catch { return null }
}
function guardarToken(t: TokenGuardado | null) {
  try { if (t) sessionStorage.setItem(CHAVE_TOKEN, JSON.stringify(t)); else sessionStorage.removeItem(CHAVE_TOKEN) } catch { /* aba sem armazenamento: pede a senha de novo */ }
}

/** Erro do banco em frase de gente (a exceção do Postgres vem em `message`). */
async function erroDe(r: Response, padrao: string): Promise<Error> {
  try {
    const j = await r.json() as { message?: string; code?: string }
    if (r.status === 401 || r.status === 403 || j.code === '42501') return new FinTrancado()
    if (j.message && !/violates|syntax|column|relation|function/i.test(j.message)) return new Error(j.message)
  } catch { /* corpo vazio */ }
  return new Error(padrao)
}
/** O banco recusou porque o token venceu ou foi encerrado: a tela volta para a senha. */
export class FinTrancado extends Error { constructor() { super('O financeiro foi bloqueado. Digite sua senha de novo.') } }

/**
 * Dólar comercial (compra) para converter o markup da Deriv, que vem em US$. Sem resposta em 4 s: null,
 * e o banco usa a última cotação guardada (fin_cotacoes).
 */
async function cotacaoDoDolar(): Promise<number | null> {
  try {
    const r = await fetch('https://economia.awesomeapi.com.br/json/last/USD-BRL', { signal: AbortSignal.timeout(4000) })
    if (!r.ok) return null
    const v = Number((await r.json() as { USDBRL?: { bid?: string } }).USDBRL?.bid)
    return v > 1 && v < 50 ? v : null
  } catch { return null }
}

export function finDoBanco(sessao: SessaoTeeds, marca: string): FinApi {
  const base = SUPABASE.url
  const cab = (extra: Record<string, string> = {}) => {
    const t = lerToken(sessao.usuario.id)
    return { apikey: SUPABASE.anonKey, Authorization: `Bearer ${sessao.token}`, ...(t ? { 'x-fin-token': t.token } : {}), ...extra }
  }
  const rpc = async <T>(nome: string, corpo: Record<string, unknown> = {}, padrao = 'Não foi possível falar com o banco agora.'): Promise<T> => {
    const r = await fetch(`${base}/rest/v1/rpc/${nome}`, { method: 'POST', headers: cab({ 'Content-Type': 'application/json' }), body: JSON.stringify(corpo) })
    if (!r.ok) throw await erroDe(r, padrao)
    const txt = await r.text()
    return (txt ? JSON.parse(txt) : null) as T
  }
  const get = async <T>(caminho: string): Promise<T> => {
    const r = await fetch(`${base}/rest/v1/${caminho}`, { headers: cab() })
    if (!r.ok) throw await erroDe(r, 'Não foi possível ler o financeiro agora.')
    return await r.json() as T
  }
  // o banco entrega no máximo 1.000 linhas por pedido: os lançamentos vêm em páginas até acabar
  const getTodos = async <T>(caminho: string): Promise<T[]> => {
    const todos: T[] = []
    for (let de = 0; de < 200_000; de += 1000) {
      const pagina = await get<T[]>(`${caminho}&limit=1000&offset=${de}`)
      todos.push(...pagina)
      if (pagina.length < 1000) break
    }
    return todos
  }
  const escrever = async <T>(metodo: 'POST' | 'PATCH' | 'DELETE', caminho: string, corpo?: unknown): Promise<T> => {
    const r = await fetch(`${base}/rest/v1/${caminho}`, {
      method: metodo, headers: cab({ 'Content-Type': 'application/json', Prefer: 'return=representation' }),
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    })
    if (!r.ok) throw await erroDe(r, 'Não foi possível salvar agora.')
    const txt = await r.text()
    return (txt ? JSON.parse(txt) : []) as T
  }
  // a PATCH/DELETE que não acha linha nenhuma (sem permissão) volta [] em silêncio: aqui vira erro
  const exigirLinha = <T>(l: T[]): T[] => { if (!l.length) throw new FinTrancado(); return l }
  const num = <T extends { valor?: unknown; saldo_inicial?: unknown; percentual?: unknown }>(x: T): T => ({
    ...x,
    ...(x.valor !== undefined ? { valor: Number(x.valor) } : {}),
    ...((x as { valor_usd?: unknown }).valor_usd != null ? { valor_usd: Number((x as { valor_usd?: unknown }).valor_usd) } : {}),
    ...(x.saldo_inicial !== undefined ? { saldo_inicial: Number(x.saldo_inicial) } : {}),
    ...(x.percentual !== undefined ? { percentual: Number(x.percentual) } : {}),
  })
  const m = encodeURIComponent(marca)

  return {
    marca,
    meuId: sessao.usuario.id,
    meuAcesso: () => rpc<MeuAcesso>('fin_meu_acesso', { p_marca: marca }),
    criarMinhaSenha: async (senha) => { await rpc('fin_criar_minha_senha', { p_senha: senha }) },
    entrar: async (senha) => {
      const r = await rpc<ResultadoEntrada>('fin_entrar', { p_senha: senha })
      if ('token' in r) guardarToken({ token: r.token, expira: Date.parse(r.expira_em), usuario: sessao.usuario.id })
      return r
    },
    trocarSenha: (atual, nova) => rpc<ResultadoTroca>('fin_trocar_senha', { p_atual: atual, p_nova: nova }),
    sair: async () => { try { await rpc('fin_sair') } finally { guardarToken(null) } },
    destravado: () => !!lerToken(sessao.usuario.id),
    preparar: async () => { await rpc('fin_preparar', { p_marca: marca }) },
    ler: async () => {
      if (!lerToken(sessao.usuario.id) || !(await rpc<string | null>('fin_sessao'))) { guardarToken(null); throw new FinTrancado() }
      // traz as vendas da Cakto e o markup da Deriv para os lançamentos antes de ler (falhou: lê o que já tem)
      try { await rpc('fin_sincronizar_receitas', { p_marca: marca, p_cotacao: await cotacaoDoDolar() }) } catch (e) { if (e instanceof FinTrancado) throw e }
      const [categorias, contas, socios, projetos, partes, revshare, lancamentos] = await Promise.all([
        get<Categoria[]>(`fin_categorias?marca=eq.${m}&order=tipo,ordem,nome`),
        get<Conta[]>(`fin_contas?marca=eq.${m}&order=ordem,nome`),
        get<Socio[]>(`fin_socios?marca=eq.${m}&order=ordem,nome`),
        get<Projeto[]>(`fin_projetos?marca=eq.${m}&order=ordem,nome`),
        get<Parte[]>(`fin_partes?marca=eq.${m}&select=marca,projeto_id,quem,percentual`).catch(() => [] as Parte[]),
        get<RevShare[]>(`fin_revshare?marca=eq.${m}&select=marca,projeto_id,mes,valor,moeda,cotacao,atualizado_em,atualizado_por`).catch(() => [] as RevShare[]),
        getTodos<Lancamento>(`fin_lancamentos?marca=eq.${m}&order=vencimento.desc,criado_em.desc,id`),
      ])
      return { categorias, contas: contas.map(num), socios: socios.map(num), projetos, partes: partes.map(num), lancamentos: lancamentos.map(num),
        revshare: revshare.map((x) => ({ ...num(x), cotacao: x.cotacao == null ? null : Number(x.cotacao) })) }
    },
    salvarLancamentos: async (l) => (await escrever<Lancamento[]>('POST', 'fin_lancamentos', l.map((x) => ({ ...x, marca })))).map(num),
    atualizarLancamento: async (id, campos) => { exigirLinha(await escrever<Lancamento[]>('PATCH', `fin_lancamentos?id=eq.${id}`, campos)) },
    atualizarGrupo: async (grupo, aPartirDe, campos) => { exigirLinha(await escrever<Lancamento[]>('PATCH', `fin_lancamentos?grupo=eq.${grupo}&vencimento=gte.${aPartirDe}`, campos)) },
    apagarLancamentos: async (ids) => { if (ids.length) exigirLinha(await escrever<Lancamento[]>('DELETE', `fin_lancamentos?id=in.(${ids.join(',')})`)) },
    salvarCategoria: async (c) => {
      if (c.id) { const { id, ...resto } = c; return exigirLinha(await escrever<Categoria[]>('PATCH', `fin_categorias?id=eq.${id}`, resto))[0] }
      return (await escrever<Categoria[]>('POST', 'fin_categorias', { ...c, marca }))[0]
    },
    salvarConta: async (c) => {
      if (c.id) { const { id, ...resto } = c; return num(exigirLinha(await escrever<Conta[]>('PATCH', `fin_contas?id=eq.${id}`, resto))[0]) }
      return num((await escrever<Conta[]>('POST', 'fin_contas', { ...c, marca }))[0])
    },
    salvarSocio: async (s) => {
      if (s.id) { const { id, ...resto } = s; return num(exigirLinha(await escrever<Socio[]>('PATCH', `fin_socios?id=eq.${id}`, resto))[0]) }
      return num((await escrever<Socio[]>('POST', 'fin_socios', { ...s, marca }))[0])
    },
    salvarPartes: async (projetoId, partes) => { await rpc('fin_salvar_partes', { p_marca: marca, p_projeto: projetoId, p_partes: partes }, 'Não foi possível salvar a divisão.') },
    salvarRevShare: async (projetoId, mes, valor, moeda, cotacao) => {
      const chave = `fin_revshare?marca=eq.${m}&projeto_id=eq.${projetoId}&mes=eq.${mes}`
      if (valor == null) { await escrever('DELETE', chave); return }
      const r = await fetch(`${base}/rest/v1/fin_revshare?on_conflict=marca,projeto_id,mes`, {
        method: 'POST', headers: cab({ 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }),
        body: JSON.stringify({ marca, projeto_id: projetoId, mes, valor, moeda, cotacao: moeda === 'USD' ? cotacao : null }),
      })
      if (!r.ok) throw await erroDe(r, 'Não foi possível salvar o Revenue Share.')
    },
    cotacao: cotacaoDoDolar,
    salvarProjeto: async (p) => {
      if (p.id) { const { id, ...resto } = p; return exigirLinha(await escrever<Projeto[]>('PATCH', `fin_projetos?id=eq.${id}`, resto))[0] }
      return (await escrever<Projeto[]>('POST', 'fin_projetos', { ...p, marca }))[0]
    },
    historico: (limite = 300) => get<Historico[]>(`fin_historico?marca=eq.${m}&order=em.desc&limit=${limite}`),
    pessoas: (ids) => ids.length ? rpc<Pessoa[]>('fin_pessoas', { p_ids: ids }) : Promise.resolve([]),
    acessos: () => rpc<Acesso[]>('fin_acessos'),
    candidatos: () => rpc<Candidato[]>('fin_candidatos'),
    darAcesso: async (email, papel, marcas, senha) => { await rpc('fin_dar_acesso', { p_email: email, p_papel: papel, p_marcas: marcas, p_senha: senha }) },
    tirarAcesso: async (email) => { await rpc('fin_tirar_acesso', { p_email: email }) },
    limitarProjetos: async (email, projetos) => { await rpc('fin_limitar_projetos', { p_email: email, p_projetos: projetos }) },
    enviarAnexo: async (lancamentoId, arquivo) => {
      // o Storage só aceita com a sessão usada há pouco: renova antes de enviar
      if (!(await rpc<string | null>('fin_sessao'))) throw new FinTrancado()
      const limpo = arquivo.name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '-').slice(-80) || 'arquivo'
      const path = `${marca}/${lancamentoId}/${Date.now().toString(36)}-${limpo}`
      const r = await fetch(`${base}/storage/v1/object/financeiro/${path}`, {
        method: 'POST', headers: { apikey: SUPABASE.anonKey, Authorization: `Bearer ${sessao.token}`, 'Content-Type': arquivo.type || 'application/octet-stream', 'x-upsert': 'false' }, body: arquivo,
      })
      if (!r.ok) throw new Error(r.status === 413 ? 'O arquivo passa de 10 MB.' : 'Não foi possível enviar o comprovante.')
      return { path, nome: arquivo.name, tipo: arquivo.type, tamanho: arquivo.size }
    },
    linkDoAnexo: async (a) => {
      const r = await fetch(`${base}/storage/v1/object/sign/financeiro/${a.path}`, {
        method: 'POST', headers: { apikey: SUPABASE.anonKey, Authorization: `Bearer ${sessao.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ expiresIn: 300 }),
      })
      if (!r.ok) throw new Error('Não foi possível abrir o comprovante.')
      const j = await r.json() as { signedURL?: string; signedUrl?: string }
      return `${base}/storage/v1${j.signedURL ?? j.signedUrl}`
    },
    apagarAnexo: async (a) => {
      await fetch(`${base}/storage/v1/object/financeiro/${a.path}`, { method: 'DELETE', headers: { apikey: SUPABASE.anonKey, Authorization: `Bearer ${sessao.token}` } })
    },
  }
}

// ── Datas (sempre no dia de Brasília) ─────────────────────────────────────────────────────────────
export const FUSO = 'America/Sao_Paulo'
export const hoje = () => new Date().toLocaleDateString('en-CA', { timeZone: FUSO })
export const somarDias = (dia: string, n: number) => { const d = new Date(`${dia}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
/** Soma meses mantendo o dia (31/01 + 1 mês = 28/02). */
export const somarMeses = (dia: string, n: number) => {
  const [a, mm, d] = dia.split('-').map(Number)
  const alvo = new Date(Date.UTC(a, mm - 1 + n, 1, 12))
  const ultimo = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0, 12)).getUTCDate()
  alvo.setUTCDate(Math.min(d, ultimo))
  return alvo.toISOString().slice(0, 10)
}
export const mesDe = (dia: string) => dia.slice(0, 7)
export const inicioDoMes = (dia: string) => `${dia.slice(0, 7)}-01`
export const fimDoMes = (dia: string) => somarDias(somarMeses(inicioDoMes(dia), 1), -1)
export const diasEntre = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5)

export const reais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export const reaisCurto = (v: number) => {
  const a = Math.abs(v)
  if (a >= 1e6) return `R$ ${(v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`
  if (a >= 1e4) return `R$ ${(v / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`
  return reais(v)
}
export const dataCurta = (dia: string) => { const [a, m, d] = dia.split('-'); return `${d}/${m}/${a.slice(2)}` }
export const nomeDoMes = (mes: string, curto = false) => {
  const n = new Date(`${mes}-15T12:00:00Z`).toLocaleDateString('pt-BR', { timeZone: 'UTC', month: curto ? 'short' : 'long', year: curto ? undefined : 'numeric' }).replace('.', '').replace(' de ', ' ')
  return n.charAt(0).toUpperCase() + n.slice(1)
}

// ── Regras ────────────────────────────────────────────────────────────────────────────────────────
/** Entrada ou saída de dinheiro (aporte entra, retirada sai). */
export const ehEntrada = (t: TipoLancamento) => t === 'receita' || t === 'aporte'
/** Entra no resultado do projeto (aporte e retirada são dinheiro dos sócios, não lucro nem custo). */
export const ehOperacional = (t: TipoLancamento) => t === 'receita' || t === 'despesa'
/** O dia que vale para o período: o do pagamento quando pago; o do vencimento quando pendente. */
export const diaDe = (l: Lancamento) => l.pago_em ?? l.vencimento
/** De que mês o lançamento é na lista (18/12/2026, Tiago: "entrou em dezembro, por mais que sacou agora é referente a novembro"):
 *  o mês de referência, quando houver; senão o dia em que caiu (ou vence). */
export const diaNaLista = (l: Lancamento) => l.competencia ?? diaDe(l)
/**
 * O dia que decide de que mês é uma receita ou despesa nas contas do resultado e da divisão (17/12/2026, Tiago: "foram
 * receitas inerentes a novembro, então tem que entrar no fechamento de novembro"): o mês de referência, quando houver
 * (entra no mês mesmo antes de cair), senão o dia em que foi paga. null = em aberto, sem mês de referência.
 */
export const diaDoResultado = (l: Pick<Lancamento, 'competencia' | 'pago_em'>): string | null => l.competencia ?? l.pago_em
const noPeriodo = (dia: string | null, p: { de: string; ate: string }) => !!dia && dia >= p.de && dia <= p.ate
export type Situacao = 'pago' | 'pendente' | 'vencido'
export const situacaoDe = (l: Lancamento, hojeDia = hoje()): Situacao => l.pago_em ? 'pago' : l.vencimento < hojeDia ? 'vencido' : 'pendente'

export const ROTULO_TIPO: Record<TipoLancamento, string> = { receita: 'Receita', despesa: 'Despesa', aporte: 'Aporte de sócio', retirada: 'Retirada de sócio', devolucao: 'Devolução de parceiro' }
export const FORMAS = ['Pix', 'Cripto', 'Cartão de crédito', 'Boleto', 'Transferência', 'Débito automático', 'Dinheiro', 'Plataforma'] as const

export interface Periodo { de: string; ate: string }

export interface Resumo {
  entradas: number; saidas: number; resultado: number; margem: number | null
  aportes: number; retiradas: number
  aReceber: number; aReceberVencido: number; nReceberVencido: number
  aPagar: number; aPagarVencido: number; nPagarVencido: number
  saldoContas: number
  /** a parte de `saidas` que o parceiro pagou do bolso (pago por fora): conta no resultado, não no caixa */
  porFora: number
  /** a parte de `entradas` que é do mês (mês de referência) mas ainda não caiu */
  entradasAReceber: number
}
/**
 * O resumo do período: o que foi recebido e pago nele e o que está em aberto agora.
 * Despesa paga por fora (o parceiro pagou do bolso) entra nas despesas e no resultado (12/11/2026, Tiago: com a
 * receita da Cakto e do markup entrando nos projetos, o resultado sem o custo dos parceiros ficava inflado);
 * continua fora do saldo das contas, do a pagar e da divisão entre os sócios.
 */
export function resumir(d: DadosFin, p: Periodo, hojeDia = hoje()): Resumo {
  let entradas = 0, saidas = 0, aportes = 0, retiradas = 0, porFora = 0, entradasAReceber = 0
  let aReceber = 0, aReceberVencido = 0, nReceberVencido = 0, aPagar = 0, aPagarVencido = 0, nPagarVencido = 0
  for (const l of d.lancamentos) {
    if (l.pago_fora) {
      if (l.tipo === 'despesa' && noPeriodo(diaDoResultado(l), p)) { saidas += l.valor; porFora += l.valor }
      continue
    }
    // receita/despesa com mês de referência: entra no resultado desse mês, caída ou não; o que não caiu segue no a receber
    if (l.competencia && ehOperacional(l.tipo)) {
      if (noPeriodo(l.competencia, p)) {
        if (l.tipo === 'receita') { entradas += l.valor; if (!l.pago_em) entradasAReceber += l.valor } else saidas += l.valor
      }
      if (l.pago_em) continue
      if (ehEntrada(l.tipo)) { aReceber += l.valor; if (l.vencimento < hojeDia) { aReceberVencido += l.valor; nReceberVencido++ } }
      else { aPagar += l.valor; if (l.vencimento < hojeDia) { aPagarVencido += l.valor; nPagarVencido++ } }
      continue
    }
    if (l.pago_em) {
      // aporte/retirada com mês de referência (a retirada de dezembro do lucro de novembro) entra nesse mês
      const dia = l.competencia ?? l.pago_em
      if (dia < p.de || dia > p.ate) continue
      if (l.tipo === 'receita') entradas += l.valor
      else if (l.tipo === 'despesa') saidas += l.valor
      else if (l.tipo === 'aporte') aportes += l.valor
      else retiradas += l.valor
    } else if (l.vencimento > p.ate) {
      continue // série que vence depois do período: entra quando chegar a vez dela
    } else if (ehEntrada(l.tipo)) {
      aReceber += l.valor
      if (l.vencimento < hojeDia) { aReceberVencido += l.valor; nReceberVencido++ }
    } else {
      aPagar += l.valor
      if (l.vencimento < hojeDia) { aPagarVencido += l.valor; nPagarVencido++ }
    }
  }
  const resultado = entradas - saidas
  return {
    entradas, saidas, resultado, margem: entradas > 0 ? resultado / entradas : null, aportes, retiradas,
    aReceber, aReceberVencido, nReceberVencido, aPagar, aPagarVencido, nPagarVencido,
    saldoContas: saldosDasContas(d).reduce((s, c) => s + (c.conta.ativo ? c.saldo : 0), 0),
    porFora, entradasAReceber,
  }
}

/** O saldo de cada conta: o inicial mais tudo o que já foi pago por ela (pendente não mexe). */
/** Saldo de cada conta. `saldoUsd` soma o que entrou e saiu em dólar (só os lançamentos com valor_usd); `temUsd`: a conta mexe com dólar. */
export function saldosDasContas(d: DadosFin): Array<{ conta: Conta; saldo: number; entradas: number; saidas: number; saldoUsd: number; temUsd: boolean; cotacao: number | null }> {
  const m = new Map(d.contas.map((c) => [c.id, { conta: c, saldo: c.saldo_inicial, entradas: 0, saidas: 0, saldoUsd: 0, temUsd: false, cotacao: null as number | null, brlComUsd: 0, usdTotal: 0, soReais: 0 }]))
  for (const l of d.lancamentos) {
    if (l.pago_fora || !l.pago_em || !l.conta_id || (ehOperacional(l.tipo) && l.socio_id)) continue
    const x = m.get(l.conta_id); if (!x) continue
    const sinal = ehEntrada(l.tipo) ? 1 : -1
    if (sinal > 0) { x.saldo += l.valor; x.entradas += l.valor } else { x.saldo -= l.valor; x.saidas += l.valor }
    const u = l.valor_usd != null && l.valor_usd > 0 ? l.valor_usd : null
    if (u != null) { x.temUsd = true; x.saldoUsd += sinal * u; x.usdTotal += u; x.brlComUsd += l.valor }
    else x.soReais += sinal * l.valor
  }
  // 18/12/2026 (Tiago: "saquei os 490 dólares inteiros... ta mostrando que ainda fica uns 100 reais"): numa conta em dólar,
  // o que entra ou sai só em reais (o reembolso pago com o dólar sacado) também mexe no saldo em US$, pela cotação da conta
  // (os reais que o dólar dela valeu)
  return [...m.values()].map(({ brlComUsd, usdTotal, soReais, ...x }) => {
    const cotacao = x.temUsd && usdTotal > 0 && brlComUsd > 0 ? brlComUsd / usdTotal : null
    const saldoUsd = cotacao ? x.saldoUsd + soReais / cotacao : x.saldoUsd
    return { ...x, cotacao, saldo: r2(x.saldo), saldoUsd: r2(saldoUsd) }
  })
}

export interface Mes { mes: string; entradas: number; saidas: number; resultado: number }
/** Receitas e despesas pagas, mês a mês, nos últimos `n` meses até o mês de `ate`. */
export function mesAMes(d: DadosFin, ate: string, n = 12): Mes[] {
  const meses: Mes[] = Array.from({ length: n }, (_, i) => ({ mes: mesDe(somarMeses(inicioDoMes(ate), i - n + 1)), entradas: 0, saidas: 0, resultado: 0 }))
  const por = new Map(meses.map((x) => [x.mes, x]))
  for (const l of d.lancamentos) {
    const dia = diaDoResultado(l)
    if (!dia || !ehOperacional(l.tipo)) continue // pago por fora entra, como no resumo
    const x = por.get(mesDe(dia)); if (!x) continue
    if (l.tipo === 'receita') x.entradas += l.valor; else x.saidas += l.valor
  }
  for (const x of meses) x.resultado = x.entradas - x.saidas
  return meses
}

export interface FatiaCategoria { id: string | null; nome: string; cor: string; valor: number; n: number; parte: number }
/** Para onde foi (ou de onde veio) o dinheiro no período, por categoria, do maior para o menor. */
export function porCategoria(d: DadosFin, p: Periodo, tipo: 'receita' | 'despesa'): FatiaCategoria[] {
  const cat = new Map(d.categorias.map((c) => [c.id, c]))
  const m = new Map<string, FatiaCategoria>()
  let total = 0
  for (const l of d.lancamentos) {
    if (l.tipo !== tipo || !noPeriodo(diaDoResultado(l), p)) continue
    const c = l.categoria_id ? cat.get(l.categoria_id) : undefined
    const chave = c?.id ?? '-'
    const x = m.get(chave) ?? { id: c?.id ?? null, nome: c?.nome ?? 'Sem categoria', cor: c?.cor ?? '#94A3B8', valor: 0, n: 0, parte: 0 }
    x.valor += l.valor; x.n++; total += l.valor
    m.set(chave, x)
  }
  return [...m.values()].map((x) => ({ ...x, parte: total ? x.valor / total : 0 })).sort((a, b) => b.valor - a.valor)
}

export interface LinhaDivisao {
  socio: Socio
  /** parte do resultado no período */
  parte: number
  /** desde o início: parte do resultado acumulado */
  parteTotal: number
  /** colocou no projeto: aportes + despesas pagas do próprio bolso */
  colocou: number
  /** tirou do projeto: retiradas + receitas recebidas na conta pessoal */
  tirou: number
  /** o que o projeto deve ao sócio (positivo) ou o sócio deve ao projeto (negativo) */
  saldo: number
}
/**
 * A divisão entre os sócios. O resultado (receitas − despesas pagas) é dividido pelos percentuais; o
 * acerto de cada sócio, desde o início, é a parte dele + o que ele colocou − o que ele já tirou.
 * Despesa paga do bolso de um sócio conta como dinheiro que ele colocou; receita que caiu na conta
 * pessoal dele conta como dinheiro que ele já tirou.
 */
export function dividir(d: DadosFin, p: Periodo): { resultadoPeriodo: number; resultadoTotal: number; somaPercentual: number; linhas: LinhaDivisao[] } {
  // 16/11/2026: a parte de cada sócio sai da divisão de cada projeto (partilhar), não mais de um percentual único
  const noPeriodo = partilhar(d, p)
  // 17/12/2026 (Tiago, no fechamento de novembro: "esses números não batem, estou no mês de novembro"): o acerto vai do
  // início até o FIM do período escolhido, não até hoje; senão o fechamento de novembro pegava o que já é de dezembro
  const total = partilhar(d, { de: '2000-01-01', ate: p.ate })
  const mov = new Map<string, { colocou: number; tirou: number }>()
  for (const l of d.lancamentos) {
    if (!l.pago_em || !l.socio_id) continue
    if ((diaDoResultado(l) ?? l.pago_em) > p.ate) continue
    const x = mov.get(l.socio_id) ?? { colocou: 0, tirou: 0 }
    // colocou: aporte e despesa paga do bolso (o projeto devolve); tirou: retirada, receita na conta pessoal, devolução
    if (l.tipo === 'aporte' || l.tipo === 'despesa') x.colocou += l.valor
    else x.tirou += l.valor
    mov.set(l.socio_id, x)
  }
  const ativos = d.socios.filter((s) => s.ativo || mov.has(s.id))
  const somaPercentual = d.socios.filter((s) => s.ativo).reduce((s, x) => s + x.percentual, 0)
  const parteDe = (r: Partilha, s: Socio) => r.pessoas.find((x) => x.quem === `s:${s.id}`)?.parte ?? 0
  const linhas = ativos.map((s) => {
    const x = mov.get(s.id) ?? { colocou: 0, tirou: 0 }
    const parteTotal = parteDe(total, s)
    return { socio: s, parte: parteDe(noPeriodo, s), parteTotal, colocou: x.colocou, tirou: x.tirou, saldo: parteTotal + x.colocou - x.tirou }
  })
  return { resultadoPeriodo: noPeriodo.lucro, resultadoTotal: total.lucro, somaPercentual, linhas }
}

/**
 * Acerto dos parceiros que não são sócios (18/12/2026, Tiago: "por mais que o Naor não é sócio, quero o card dele aqui
 * também pra gente acompanhar quanto ele tem pra receber, lançar retiradas, registrar aportes... tudo de acordo com a
 * proporção dele"). A mesma conta dos sócios, do início até o fim do período:
 *   parte dele nos projetos (a proporção cadastrada em cada projeto)
 *   + o que colocou: aporte dele, despesa que pagou do bolso (volta para ele, como na partilha) e devolução que fez a um sócio
 *   − o que tirou: retirada dele.
 * Aporte e retirada de parceiro ficam com socio_id vazio e pago_por = código do parceiro.
 */
export interface LinhaParceiro { codigo: string; nome: string; cor: string; percentuais: Array<{ projeto: string; percentual: number }>; parte: number; parteTotal: number; colocou: number; tirou: number; saldo: number }
export function acertoDosParceiros(d: DadosFin, p: Periodo): LinhaParceiro[] {
  const noPeriodo = partilhar(d, p)
  const total = partilhar(d, { de: '2000-01-01', ate: p.ate })
  const gente = [...pessoasDaPartilha(d).values()].filter((x) => !x.socio)
  return gente.map((g) => {
    const codigo = g.quem.slice(2)
    let colocou = 0, tirou = 0
    for (const l of d.lancamentos) {
      if (l.pago_por !== codigo || !l.pago_em || l.socio_id && l.tipo !== 'devolucao') continue
      if ((diaDoResultado(l) ?? l.pago_em) > p.ate) continue
      if (l.tipo === 'retirada') tirou += l.valor
      else if (l.tipo === 'aporte' || l.tipo === 'despesa' || l.tipo === 'devolucao') colocou += l.valor
    }
    const parteDe = (r: Partilha) => r.pessoas.find((x) => x.quem === g.quem)?.parte ?? 0
    const percentuais = d.projetos.filter((x) => x.ativo).flatMap((pr) => {
      const pct = partesDe(d, pr.id).find((x) => x.quem === g.quem)?.percentual
      return pct ? [{ projeto: pr.nome, percentual: pct }] : []
    })
    const parteTotal = parteDe(total)
    return { codigo, nome: g.nome, cor: g.cor, percentuais, parte: parteDe(noPeriodo), parteTotal, colocou: r2(colocou), tirou: r2(tirou), saldo: r2(parteTotal + colocou - tirou) }
  }).filter((x) => x.percentuais.length > 0 || x.colocou > 0 || x.tirou > 0)
}

// ── Divisão por projeto (16/11/2026) ──────────────────────────────────────────────────────────────
/*
  Tiago: "no projeto dele, /v, ele tem 50% e eu tenho 50% (primeiro pagamos as despesas do projeto e depois dividimos
  o resto). No projeto do Naor, o Naor tem 50%, eu tenho 25% e o Victor tem 25%... Precisava ter tipo uma previsão de
  quanto vai sobrar pra cada". E: quem pagou uma despesa do projeto do próprio bolso recebe de volta do dinheiro do
  projeto antes da divisão.

  Por projeto: lucro = receitas − despesas (todas, inclusive as pagas do bolso). Cada pessoa recebe a parte dela do
  lucro + o que pagou do bolso pelo projeto (reembolso). Previsão: o que já aconteceu + as contas em aberto até o fim
  do período + o resto do período no mesmo ritmo dos dias que já passaram (só no período que está correndo).
*/
export interface PessoaDaPartilha { quem: string; nome: string; cor: string; socio: boolean }
/** Os sócios e os parceiros (pelos projetos). O parceiro que também é sócio (Victor = 'v') vira o sócio. */
export function pessoasDaPartilha(d: DadosFin): Map<string, PessoaDaPartilha> {
  const m = new Map<string, PessoaDaPartilha>()
  for (const s of d.socios) m.set(`s:${s.id}`, { quem: `s:${s.id}`, nome: s.nome, cor: s.cor, socio: true })
  for (const p of d.projetos) {
    if (!p.parceiro || d.socios.some((s) => s.parceiro === p.parceiro) || m.has(`p:${p.parceiro}`)) continue
    m.set(`p:${p.parceiro}`, { quem: `p:${p.parceiro}`, nome: p.responsavel ?? p.nome, cor: p.cor, socio: false })
  }
  return m
}
/** 'p:v' do parceiro que também é sócio vira 's:<id do sócio>' (a mesma pessoa). */
export function normalizarQuem(d: DadosFin, quem: string): string {
  if (!quem.startsWith('p:')) return quem
  const s = d.socios.find((x) => x.parceiro === quem.slice(2))
  return s ? `s:${s.id}` : quem
}
/** A divisão de um projeto (ou do custo geral); sem nada cadastrado, vale o percentual dos sócios. */
export function partesDe(d: DadosFin, projetoId: string | null): Array<{ quem: string; percentual: number }> {
  const l = d.partes.filter((x) => (x.projeto_id ?? null) === projetoId).map((x) => ({ quem: normalizarQuem(d, x.quem), percentual: x.percentual }))
  return l.length ? l : d.socios.filter((s) => s.ativo && s.percentual > 0).map((s) => ({ quem: `s:${s.id}`, percentual: s.percentual }))
}
/** Quem pagou do bolso uma despesa (e recebe de volta do projeto), ou null quando saiu do caixa. */
export const quemPagou = (d: DadosFin, l: Lancamento): string | null =>
  l.tipo !== 'despesa' ? null : l.pago_por ? normalizarQuem(d, `p:${l.pago_por}`) : l.socio_id ? `s:${l.socio_id}` : null

export interface ParteDaPessoa { quem: string; percentual: number; parte: number; reembolso: number; total: number }
export interface Numeros { receitas: number; despesas: number; lucro: number; pessoas: ParteDaPessoa[] }
export interface ProjetoPartilhado {
  projeto: Projeto | null
  /** o que já aconteceu no período */
  agora: Numeros
  /** a previsão até o fim do período */
  previsao: Numeros
  /** em aberto até o fim do período (entra na previsão) */
  aberto: { receitas: number; despesas: number }
  /** o ritmo usado na previsão: dias que já passaram e os que faltam (null = período fechado ou curto demais) */
  ritmo: { passados: number; faltam: number } | null
  somaPercentual: number
}
export interface Partilha {
  projetos: ProjetoPartilhado[]
  /** por pessoa, somando todos os projetos */
  pessoas: Array<ParteDaPessoa & { nome: string; cor: string; socio: boolean; previsto: number; porProjeto: Array<{ projeto: Projeto | null; total: number; previsto: number }> }>
  lucro: number
  lucroPrevisto: number
}
const r2 = (v: number) => Math.round(v * 100) / 100
export function partilhar(d: DadosFin, p: Periodo, hojeDia = hoje()): Partilha {
  const gente = pessoasDaPartilha(d)
  const proj = new Map(d.projetos.map((x) => [x.id, x]))
  type Acum = { r: number; dsp: number; reemb: Map<string, number>; abertoR: number; abertoD: number; primeiro: string | null }
  const acum = new Map<string, Acum>()
  const de = (chave: string): Acum => { let a = acum.get(chave); if (!a) { a = { r: 0, dsp: 0, reemb: new Map(), abertoR: 0, abertoD: 0, primeiro: null }; acum.set(chave, a) } return a }
  for (const x of d.projetos.filter((y) => y.ativo)) de(x.id)
  for (const l of d.lancamentos) {
    if (!ehOperacional(l.tipo)) continue
    const chave = l.projeto_id && proj.has(l.projeto_id) ? l.projeto_id : '-'
    const dia = diaDoResultado(l)
    if (dia) {
      if (dia < p.de || dia > p.ate) continue
      const a = de(chave)
      if (!a.primeiro || dia < a.primeiro) a.primeiro = dia
      if (l.tipo === 'receita') a.r += l.valor
      else {
        a.dsp += l.valor
        const q = l.pago_em ? quemPagou(d, l) : null
        if (q) a.reemb.set(q, (a.reemb.get(q) ?? 0) + l.valor)
      }
    } else if (l.vencimento <= p.ate && l.vencimento >= p.de) {
      const a = de(chave)
      if (l.tipo === 'receita') a.abertoR += l.valor; else a.abertoD += l.valor
    }
  }
  // só projeta no período que está correndo e que é um mês, um ano ou um intervalo escolhido (nunca o "Tudo")
  const correndo = p.de <= hojeDia && hojeDia < p.ate && diasEntre(p.de, p.ate) <= 366
  const projetos: ProjetoPartilhado[] = []
  for (const [chave, a] of acum) {
    const projeto = chave === '-' ? null : proj.get(chave)!
    const partes = partesDe(d, projeto?.id ?? null)
    const somaPercentual = partes.reduce((s, x) => s + x.percentual, 0)
    // o ritmo: do primeiro movimento do projeto no período até hoje
    let ritmo: ProjetoPartilhado['ritmo'] = null
    if (correndo && a.primeiro) {
      const passados = diasEntre(a.primeiro, hojeDia) + 1, faltam = diasEntre(hojeDia, p.ate)
      if (passados >= 3 && faltam > 0) ritmo = { passados, faltam }
    }
    const fator = ritmo ? ritmo.faltam / ritmo.passados : 0
    const numeros = (r: number, dsp: number, reemb: Map<string, number>): Numeros => {
      const lucro = r - dsp
      const quem = new Set([...partes.map((x) => x.quem), ...reemb.keys()])
      const pessoas = [...quem].map((q) => {
        const pct = partes.find((x) => x.quem === q)?.percentual ?? 0
        const parte = r2(lucro * pct / 100), reembolso = r2(reemb.get(q) ?? 0)
        return { quem: q, percentual: pct, parte, reembolso, total: r2(parte + reembolso) }
      }).sort((x, y) => y.percentual - x.percentual || y.total - x.total)
      return { receitas: r2(r), despesas: r2(dsp), lucro: r2(lucro), pessoas }
    }
    const agora = numeros(a.r, a.dsp, a.reemb)
    // previsão: o realizado + o mesmo ritmo nos dias que faltam + o que está em aberto até o fim do período
    const reembPrev = new Map([...a.reemb].map(([q, v]) => [q, v * (1 + fator)]))
    const previsao = numeros(a.r * (1 + fator) + a.abertoR, a.dsp * (1 + fator) + a.abertoD, reembPrev)
    if (!projeto && !a.r && !a.dsp && !a.abertoR && !a.abertoD) continue
    projetos.push({ projeto, agora, previsao, aberto: { receitas: r2(a.abertoR), despesas: r2(a.abertoD) }, ritmo, somaPercentual })
  }
  projetos.sort((x, y) => (x.projeto ? 0 : 1) - (y.projeto ? 0 : 1) || y.agora.lucro - x.agora.lucro || (x.projeto?.ordem ?? 0) - (y.projeto?.ordem ?? 0))
  const porPessoa = new Map<string, Partilha['pessoas'][number]>()
  for (const pr of projetos) {
    for (const x of pr.agora.pessoas) {
      const g = gente.get(x.quem) ?? { quem: x.quem, nome: x.quem, cor: '#94A3B8', socio: false }
      const t = porPessoa.get(x.quem) ?? { ...g, percentual: 0, parte: 0, reembolso: 0, total: 0, previsto: 0, porProjeto: [] }
      t.parte = r2(t.parte + x.parte); t.reembolso = r2(t.reembolso + x.reembolso); t.total = r2(t.total + x.total)
      const prev = pr.previsao.pessoas.find((y) => y.quem === x.quem)?.total ?? 0
      t.previsto = r2(t.previsto + prev)
      t.porProjeto.push({ projeto: pr.projeto, total: x.total, previsto: prev })
      porPessoa.set(x.quem, t)
    }
    for (const x of pr.previsao.pessoas) {
      if (porPessoa.get(x.quem)?.porProjeto.some((y) => y.projeto === pr.projeto)) continue
      const g = gente.get(x.quem) ?? { quem: x.quem, nome: x.quem, cor: '#94A3B8', socio: false }
      const t = porPessoa.get(x.quem) ?? { ...g, percentual: 0, parte: 0, reembolso: 0, total: 0, previsto: 0, porProjeto: [] }
      t.previsto = r2(t.previsto + x.total); t.porProjeto.push({ projeto: pr.projeto, total: 0, previsto: x.total })
      porPessoa.set(x.quem, t)
    }
  }
  const pessoas = [...porPessoa.values()].sort((x, y) => Number(y.socio) - Number(x.socio) || y.previsto - x.previsto)
  return { projetos, pessoas, lucro: r2(projetos.reduce((s, x) => s + x.agora.lucro, 0)), lucroPrevisto: r2(projetos.reduce((s, x) => s + x.previsao.lucro, 0)) }
}

// ── Previsão do fechamento com o Revenue Share (20/11/2026) ───────────────────────────────────────
/*
  Tiago: "O Revenue Share da Deriv varia todo dia e fecha no último dia do mês... quero digitar até o momento, um para o
  Projeto Naor e outro para o Projeto Victor, e ver quanto teriam a receber no total se o mês fechasse com aquele valor".
  Não projeta ritmo: é o realizado do mês + o Revenue Share informado. A divisão é a mesma das outras receitas:
  o valor entra como receita do projeto e passa pelo partilhar().
*/
/** O Revenue Share em reais (US$ pela cotação de quando foi salvo). */
export const revShareEmReais = (x: RevShare) => r2(x.moeda === 'USD' ? x.valor * (x.cotacao ?? 0) : x.valor)
export interface PessoaNaPrevisao { quem: string; nome: string; cor: string; socio: boolean; agora: number; previsto: number; doRevShare: number }
export interface PrevisaoRevShare {
  receitas: number; despesas: number; resultado: number
  /** soma do Revenue Share informado (em reais) */
  revShare: number
  receitasPrevistas: number; resultadoPrevisto: number
  pessoas: PessoaNaPrevisao[]
}
/**
 * O mês (`p` = o mês inteiro) se fechasse hoje com o Revenue Share informado: `d` já vem com o filtro de projeto da
 * tela; `linhas` são as do mês dos projetos que estão na conta.
 */
export function preverComRevShare(d: DadosFin, p: Periodo, linhas: RevShare[]): PrevisaoRevShare {
  const r = resumir(d, p)
  const extras: Lancamento[] = linhas.filter((x) => revShareEmReais(x) !== 0).map((x) => ({
    id: `revshare-${x.projeto_id}`, marca: x.marca, tipo: 'receita', descricao: 'Revenue Share da Deriv (previsão)', valor: revShareEmReais(x),
    vencimento: p.de, pago_em: p.de, categoria_id: null, conta_id: null, socio_id: null, projeto_id: x.projeto_id,
    contraparte: 'Deriv', forma: null, observacoes: null, grupo: null, parcela: null, parcelas: null, pago_fora: false, pago_por: null,
    anexos: [], origem: 'revshare-previsto', origem_id: null, criado_por: null, criado_em: x.atualizado_em, atualizado_por: null, atualizado_em: x.atualizado_em,
  }))
  const revShare = r2(extras.reduce((s, x) => s + x.valor, 0))
  const antes = partilhar(d, p), depois = partilhar({ ...d, lancamentos: [...d.lancamentos, ...extras] }, p)
  const ag = new Map(antes.pessoas.map((x) => [x.quem, x.total]))
  const pessoas = depois.pessoas.filter((x) => x.total || ag.get(x.quem))
    .map((x) => ({ quem: x.quem, nome: x.nome, cor: x.cor, socio: x.socio, agora: ag.get(x.quem) ?? 0, previsto: x.total, doRevShare: r2(x.total - (ag.get(x.quem) ?? 0)) }))
    .sort((a, b) => Number(b.socio) - Number(a.socio) || b.previsto - a.previsto)
  return { receitas: r2(r.entradas), despesas: r2(r.saidas), resultado: r2(r.resultado), revShare, receitasPrevistas: r2(r.entradas + revShare), resultadoPrevisto: r2(r.resultado + revShare), pessoas }
}

// ── Fonte pagadora (11/11/2026) ───────────────────────────────────────────────────────────────────
export interface FontePagadora { id: string; nome: string; tipo: 'caixa' | 'socio' | 'parceiro'; cor: string; socio?: Socio; parceiro?: string }
/** Caixa da plataforma, os sócios e os parceiros que não são sócios (os responsáveis pelos projetos). */
export function fontesPagadoras(d: DadosFin, nomeDoCaixa: string): FontePagadora[] {
  const socios = d.socios.filter((s) => s.ativo)
  const codigosDeSocio = new Set(socios.map((s) => s.parceiro).filter(Boolean))
  const parceiros = new Map<string, FontePagadora>()
  for (const p of d.projetos) {
    if (!p.parceiro || !p.responsavel || codigosDeSocio.has(p.parceiro) || parceiros.has(p.parceiro)) continue
    parceiros.set(p.parceiro, { id: `p:${p.parceiro}`, nome: p.responsavel, tipo: 'parceiro', cor: p.cor, parceiro: p.parceiro })
  }
  return [
    { id: 'caixa', nome: nomeDoCaixa, tipo: 'caixa', cor: '#1E3D6E' },
    ...socios.map((s) => ({ id: `s:${s.id}`, nome: s.nome, tipo: 'socio' as const, cor: s.cor, socio: s })),
    ...parceiros.values(),
  ]
}
/** O parceiro (não sócio) dono do projeto, ou null quando o projeto é de um sócio ou da plataforma. */
export function parceiroDoProjeto(d: DadosFin, projetoId: string | null): { codigo: string; nome: string } | null {
  const p = projetoId ? d.projetos.find((x) => x.id === projetoId) : null
  if (!p?.parceiro || d.socios.some((s) => s.ativo && s.parceiro === p.parceiro)) return null
  return { codigo: p.parceiro, nome: p.responsavel ?? p.nome }
}
export type Efeito = 'caixa' | 'plataforma-devolve' | 'parceiro-devolve' | 'bolso-do-parceiro'
/**
 * As regras do Tiago para quem pagou uma despesa:
 *   caixa → sai do caixa;
 *   sócio + projeto da plataforma, de um sócio ou sem projeto → a plataforma devolve ao sócio (acerto);
 *   sócio + projeto de um parceiro → o parceiro devolve ao sócio (fora do caixa e do resultado);
 *   parceiro → custo do bolso dele, ninguém devolve.
 */
export function regraDoPagamento(d: DadosFin, fonte: string, projetoId: string | null): { socio_id: string | null; pago_fora: boolean; pago_por: string | null; efeito: Efeito; parceiro: { codigo: string; nome: string } | null } {
  if (fonte.startsWith('p:')) return { socio_id: null, pago_fora: true, pago_por: fonte.slice(2), efeito: 'bolso-do-parceiro', parceiro: null }
  if (fonte.startsWith('s:')) {
    const dono = parceiroDoProjeto(d, projetoId)
    return dono
      ? { socio_id: fonte.slice(2), pago_fora: true, pago_por: null, efeito: 'parceiro-devolve', parceiro: dono }
      : { socio_id: fonte.slice(2), pago_fora: false, pago_por: null, efeito: 'plataforma-devolve', parceiro: null }
  }
  return { socio_id: null, pago_fora: false, pago_por: null, efeito: 'caixa', parceiro: null }
}
/** A fonte pagadora de um lançamento já gravado (o caminho inverso de regraDoPagamento). */
export const fonteDe = (l: Pick<Lancamento, 'socio_id' | 'pago_por' | 'pago_fora'>) => l.pago_por ? `p:${l.pago_por}` : l.socio_id ? `s:${l.socio_id}` : 'caixa'

export interface LinhaDevolucao { parceiro: { codigo: string; nome: string; cor: string }; socio: Socio; devido: number; devolvido: number; saldo: number }
/** O que cada parceiro deve devolver a cada sócio: despesas do projeto do parceiro que o sócio pagou − devoluções. */
export function devolucoes(d: DadosFin): LinhaDevolucao[] {
  const soc = new Map(d.socios.map((s) => [s.id, s]))
  const m = new Map<string, LinhaDevolucao>()
  const linha = (codigo: string, socioId: string) => {
    const s = soc.get(socioId); if (!s) return null
    const chave = `${codigo}|${socioId}`
    if (!m.has(chave)) {
      const p = d.projetos.find((x) => x.parceiro === codigo)
      m.set(chave, { parceiro: { codigo, nome: p?.responsavel ?? p?.nome ?? codigo, cor: p?.cor ?? '#94A3B8' }, socio: s, devido: 0, devolvido: 0, saldo: 0 })
    }
    return m.get(chave)!
  }
  for (const l of d.lancamentos) {
    if (!l.pago_em || !l.socio_id) continue
    if (l.tipo === 'devolucao' && l.pago_por) { const x = linha(l.pago_por, l.socio_id); if (x) x.devolvido += l.valor; continue }
    if (l.tipo !== 'despesa' || !l.pago_fora) continue
    const dono = parceiroDoProjeto(d, l.projeto_id)
    if (!dono) continue
    const x = linha(dono.codigo, l.socio_id); if (x) x.devido += l.valor
  }
  return [...m.values()].map((x) => ({ ...x, saldo: Math.round((x.devido - x.devolvido) * 100) / 100 })).sort((a, b) => b.saldo - a.saldo)
}

export interface LinhaProjeto { projeto: Projeto | null; receitas: number; despesas: number; resultado: number; n: number; parte: number
  /** parte das despesas que o parceiro pagou por fora (está dentro de `despesas`) */
  porFora: number }
/**
 * Custo por projeto (11/11/2026, Tiago: "custo por projeto... projeto do Victor, projeto do Naor"): receitas e
 * despesas pagas no período, por projeto; o que não tem projeto é o custo geral. `parte` = fatia das despesas.
 */
export function porProjeto(d: DadosFin, p: Periodo): LinhaProjeto[] {
  const proj = new Map(d.projetos.map((x) => [x.id, x]))
  const m = new Map<string, LinhaProjeto>()
  for (const x of d.projetos.filter((y) => y.ativo)) m.set(x.id, { projeto: x, receitas: 0, despesas: 0, resultado: 0, n: 0, parte: 0, porFora: 0 })
  let totalDespesas = 0
  for (const l of d.lancamentos) {
    if (!ehOperacional(l.tipo) || !noPeriodo(diaDoResultado(l), p)) continue
    const chave = l.projeto_id && proj.has(l.projeto_id) ? l.projeto_id : '-'
    const x = m.get(chave) ?? { projeto: chave === '-' ? null : proj.get(chave)!, receitas: 0, despesas: 0, resultado: 0, n: 0, parte: 0, porFora: 0 }
    if (l.tipo === 'receita') x.receitas += l.valor; else { x.despesas += l.valor; totalDespesas += l.valor; if (l.pago_fora) x.porFora += l.valor }
    x.n++
    m.set(chave, x)
  }
  return [...m.values()].map((x) => ({ ...x, resultado: x.receitas - x.despesas, parte: totalDespesas ? x.despesas / totalDespesas : 0 }))
    .sort((a, b) => (a.projeto ? 0 : 1) - (b.projeto ? 0 : 1) || b.despesas - a.despesas || (a.projeto?.ordem ?? 0) - (b.projeto?.ordem ?? 0))
}
/** Só os lançamentos de um projeto ('geral' = os sem projeto); o resto dos dados igual. */
export function doProjeto(d: DadosFin, projeto: string): DadosFin {
  if (!projeto) return d
  return { ...d, lancamentos: d.lancamentos.filter((l) => projeto === 'geral' ? !l.projeto_id : l.projeto_id === projeto) }
}

/** Planilha (CSV com ; e vírgula decimal, que o Excel em português abre direto). */
export function paraCsv(l: Lancamento[], d: DadosFin): string {
  const cat = new Map(d.categorias.map((c) => [c.id, c.nome]))
  const con = new Map(d.contas.map((c) => [c.id, c.nome]))
  const soc = new Map(d.socios.map((c) => [c.id, c.nome]))
  const pro = new Map(d.projetos.map((c) => [c.id, c.nome]))
  const q = (s: string | null | undefined) => `"${(s ?? '').replace(/"/g, '""')}"`
  const linhas = [['Tipo', 'Descrição', 'Valor', 'Vencimento', 'Pago em', 'Situação', 'Categoria', 'Projeto', 'Conta', 'Sócio', 'Fornecedor ou cliente', 'Forma', 'Parcela', 'Observações'].join(';')]
  for (const x of l) {
    const v = (ehEntrada(x.tipo) ? x.valor : -x.valor).toFixed(2).replace('.', ',')
    linhas.push([q(ROTULO_TIPO[x.tipo]), q(x.descricao), v, dataCurta(x.vencimento), x.pago_em ? dataCurta(x.pago_em) : '', q(situacaoDe(x) === 'pago' ? 'Pago' : situacaoDe(x) === 'vencido' ? 'Vencido' : 'Pendente'),
      q(x.categoria_id ? cat.get(x.categoria_id) : ''), q(x.projeto_id ? pro.get(x.projeto_id) : 'Custo geral'), q(x.conta_id ? con.get(x.conta_id) : ''), q(x.socio_id ? soc.get(x.socio_id) : ''),
      q(x.contraparte), q(x.forma), x.parcelas ? `${x.parcela}/${x.parcelas}` : '', q(x.observacoes)].join(';'))
  }
  return '﻿' + linhas.join('\r\n')
}

// ── Reembolso ao sócio (08/12/2026) ───────────────────────────────────────────────────────────────
/*
  Tiago: "quero a opção de reembolso... vai aparecer todos os lançamentos de coisas que os sócios pagaram do próprio
  bolso, que precisam ser reembolsadas. E aí eu vou selecionar alguma despesa dessa e vou colocar um reembolso
  integral, parcial... para ir dando baixa".

  Despesa do bolso de um sócio que a plataforma devolve = socio_id, sem pago_fora (a paga por fora, no projeto de um
  parceiro, quem devolve é o parceiro, pela Devolução). O reembolso é uma Retirada do sócio (no acerto é dinheiro que
  ele já recebeu de volta) ligada à despesa: origem 'reembolso', origem_id '<id da despesa>:<id curto>' (a chave
  única do banco não deixa repetir origem_id, e uma despesa pode ter vários reembolsos parciais).
*/
export const ORIGEM_REEMBOLSO = 'reembolso'
export const despesaDoReembolso = (l: Pick<Lancamento, 'origem' | 'origem_id'>): string | null =>
  l.origem === ORIGEM_REEMBOLSO && l.origem_id ? l.origem_id.split(':')[0] : null
export const ehDoBolsoDoSocio = (l: Lancamento) => l.tipo === 'despesa' && !!l.socio_id && !l.pago_fora && !!l.pago_em
/** 18/12/2026 (Tiago: "lançar reembolsos de coisas que o Naor pagou"): despesa paga do bolso de um parceiro que não é sócio. */
export const ehDoBolsoDoParceiro = (l: Lancamento) => l.tipo === 'despesa' && !l.socio_id && !!l.pago_por && !!l.pago_em
/** De quem é a despesa do bolso (e a quem vai o reembolso): 's:<sócio>' ou 'p:<código do parceiro>'. */
export const donoDaDespesa = (l: Pick<Lancamento, 'socio_id' | 'pago_por'>) => l.socio_id ? `s:${l.socio_id}` : l.pago_por ? `p:${l.pago_por}` : ''

export interface ReembolsoDaDespesa { despesa: Lancamento; reembolsado: number; falta: number; reembolsos: Lancamento[] }

/** Cada despesa paga do bolso de um sócio, com o que já foi reembolsado e o que falta (a mais antiga primeiro). */
export function reembolsosDasDespesas(d: DadosFin): ReembolsoDaDespesa[] {
  const por = new Map<string, Lancamento[]>()
  for (const l of d.lancamentos) {
    const alvo = despesaDoReembolso(l)
    if (alvo && l.pago_em) por.set(alvo, [...(por.get(alvo) ?? []), l])
  }
  return d.lancamentos.filter((l) => ehDoBolsoDoSocio(l) || ehDoBolsoDoParceiro(l)).map((despesa) => {
    const reembolsos = (por.get(despesa.id) ?? []).sort((a, b) => (a.pago_em ?? '').localeCompare(b.pago_em ?? ''))
    const reembolsado = r2(reembolsos.reduce((s, x) => s + x.valor, 0))
    return { despesa, reembolsado, falta: r2(Math.max(0, despesa.valor - reembolsado)), reembolsos }
  }).sort((a, b) => (a.despesa.pago_em ?? '').localeCompare(b.despesa.pago_em ?? '') || a.despesa.descricao.localeCompare(b.despesa.descricao))
}

// ── Valores em dólar (17/12/2026) ───────────────────────────────────────────────────────────────
/*
  Tiago: "em relação aos valores que a gente recebe em dólar da corretora... o valor em evidência ali seja o valor em
  dólar e você coloque a conversão em reais numa fonte um pouco menor... quando for considerar a somatória em reais,
  considera a cotação certinho, mas coloca uma observação do lado que uma parte daquele valor é em dólar".
  O lançamento guarda os dois: valor (R$, entra em todas as contas) e valor_usd (o que veio em dólar).
*/
export const dolares = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'USD' })
export const emDolar = (l: Pick<Lancamento, 'valor_usd'>): number | null => l.valor_usd != null && l.valor_usd > 0 ? l.valor_usd : null
/** quanto de uma lista em R$ veio de dólar: o total em US$ e a parte em R$ correspondente */
export function parteEmDolar(lista: Lancamento[]): { usd: number; reais: number; n: number } {
  let usd = 0, rs = 0, n = 0
  for (const l of lista) { const u = emDolar(l); if (u != null) { usd += u; rs += l.valor; n++ } }
  return { usd: r2(usd), reais: r2(rs), n }
}
