/**
 * O cadastro de clientes da Teeds, no Supabase.
 *
 * Cada usuario grava (e enxerga) so o proprio registro — as regras de RLS
 * garantem isso no servidor, nao aqui. Administradores (tabela
 * `administradores`) leem tudo: e o que alimenta a visao de clientes no
 * painel de Gestao.
 *
 * Tres tabelas: `clientes` (um por usuario, espelho do cadastro),
 * `contas_deriv` (cada conta da corretora que ele conectou) e
 * `comissoes_diarias` (a comissao agregada por conta e por dia, que o
 * proprio app envia). Tudo em REST puro (PostgREST), sem biblioteca,
 * como o resto da Teeds.
 */

import { SUPABASE, autenticacaoConfigurada } from './config'
import type { SessaoTeeds } from './conta'
import { vitrine } from './parceiro'
import { MARCA } from '../../marca'
import { MARCAS } from '../../marca/marcas'
import { lembrarNomesDosPlanos, planoClienteValido } from './planos'
import { emailDaConta } from './emailDaConta'
import { dispositivoAtual } from './insights'

function cabecalhos(token: string): Record<string, string> {
  return {
    apikey: SUPABASE.anonKey,
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  }
}

async function rest<T>(caminho: string, token: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${SUPABASE.url}/rest/v1${caminho}`, {
    ...init,
    headers: { ...cabecalhos(token), ...(init.headers as Record<string, string> ?? {}) },
  })
  if (!res.ok) {
    const corpo = await res.json().catch(() => ({}))
    throw new Error(corpo?.message || `Erro ${res.status} ao falar com o banco da ${MARCA.prosa}`)
  }
  if (res.status === 204) return undefined as T
  return (await res.json().catch(() => undefined)) as T
}

/** Sinal que cancela a leitura depois de `ms` (a abertura do app não espera uma conexão presa). */
const comPrazo = (ms: number) => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal }

/** Grava; se a linha ja existir, atualiza — o upsert do PostgREST. */
const MESCLAR = { Prefer: 'resolution=merge-duplicates,return=minimal' }

/* --------------------------------------------------------- escrita */

/**
 * Registra (ou atualiza) o proprio cliente: espelho do cadastro + visto_em.
 * Chamado ao abrir a plataforma logado. Falha em silencio: o cadastro e
 * util, nunca condicao para operar.
 */
const sessaoDeUso = (() => { try { const k=`${MARCA.id}.sessao-uso`; const v=sessionStorage.getItem(k); if(v)return v; const n=crypto.randomUUID(); sessionStorage.setItem(k,n); return n } catch { return `${Date.now()}-${Math.random()}` } })()

/**
 * A marca que as telas de ADMINISTRAÇÃO estão olhando.
 *
 * A Teeds é a plataforma master: as outras (OMNI e as próximas) são
 * whitelabels. Só o admin da Teeds troca o foco; nas outras marcas isto
 * fica preso na própria. O banco confere de novo, em `teeds_sou_admin_da`
 * — a tela escolher não é permissão, é só o filtro.
 *
 * Leituras seguem o foco. ESCRITAS continuam na marca do site: criar acesso,
 * salvar plano e liberar produto acontecem sempre em casa.
 */
/**
 * O foco pode ser uma marca ou a rede inteira.
 *
 * 'todas' é a visão da rede: a Teeds e as whitelabels somadas no mesmo
 * número. Quem administra uma whitelabel pode pedir 'todas' à vontade — o
 * banco devolve só a marca dele.
 */
export const REDE = 'todas'
let marcaEmFoco = MARCA.id
export const marcaAdmin = () => marcaEmFoco
export const ehMaster = () => MARCA.id === 'teeds'
export const vendoARede = () => marcaEmFoco === REDE
/** As marcas que o foco atual abrange, para os filtros REST. */
export const marcasEmFoco = (): string[] =>
  marcaEmFoco === REDE ? Object.keys(MARCAS) : [marcaEmFoco]
/** `marca=eq.teeds` ou `marca=in.(teeds,omni)`, conforme o foco. */
const filtroMarca = (campo = 'marca'): string => {
  const lista = marcasEmFoco()
  return lista.length === 1 ? `${campo}=eq.${lista[0]}` : `${campo}=in.(${lista.join(',')})`
}
export function definirMarcaAdmin(id: string): void {
  marcaEmFoco = ehMaster() || id === REDE ? id : MARCA.id
}

/**
 * A situação da própria ficha: liberada ou ainda esperando aprovação.
 *
 * Desde 30/09/2026 a conta de acesso nasce no cadastro, para a senha
 * provisória poder ir por e-mail na hora. Quem ainda não foi aprovado entra
 * na plataforma e encontra a tela de espera — e quem decide isso é o banco,
 * não a tela: a ficha nasce 'pendente' e só a aprovação a torna 'ativo'.
 * Um gatilho impede que a própria pessoa mexa nesse campo.
 *
 * Erro de rede devolve 'ativo': uma consulta que falhou não pode trancar
 * quem já é cliente do lado de fora da própria plataforma.
 */
export type SituacaoDaFicha = 'pendente' | 'ativo' | 'suspenso' | 'expirado' | 'cancelado'
export async function minhaSituacao(sessao: SessaoTeeds): Promise<SituacaoDaFicha> {
  if (!autenticacaoConfigurada()) return 'ativo'
  try {
    const linhas = await rest<any[]>(
      `/clientes?select=status_acesso&marca=eq.${MARCA.id}&user_id=eq.${sessao.usuario.id}&limit=1`,
      sessao.token,
      { signal: comPrazo(10_000) },
    )
    const s = linhas?.[0]?.status_acesso
    return s === 'pendente' ? 'pendente' : (s ?? 'ativo')
  } catch { return 'ativo' }
}

/** O plano da minha ficha nesta marca (ex.: 'treino', o GF Member); null se não der para ler. */
export async function meuPlano(sessao: SessaoTeeds): Promise<string | null> {
  if (!autenticacaoConfigurada()) return null
  try {
    const linhas = await rest<any[]>(`/clientes?select=plano_id&marca=eq.${MARCA.id}&user_id=eq.${sessao.usuario.id}&limit=1`, sessao.token, { signal: comPrazo(10_000) })
    return linhas?.[0]?.plano_id ?? null
  } catch { return null }
}

/**
 * 06/11/2026 (Tiago): a exceção da live de lançamento, cliente por cliente. Com a marca ligada pelo
 * administrador (clientes.liberado_antes_da_live), a plataforma e as aulas abrem antes da live.
 * Se não der para ler, vale a regra de todos (trancado).
 */
export async function liberadoAntesDaLive(sessao: SessaoTeeds): Promise<boolean> {
  if (!autenticacaoConfigurada()) return false
  try {
    const linhas = await rest<any[]>(`/clientes?select=liberado_antes_da_live&marca=eq.${MARCA.id}&user_id=eq.${sessao.usuario.id}&limit=1`, sessao.token, { signal: comPrazo(10_000) })
    return linhas?.[0]?.liberado_antes_da_live === true
  } catch { return false }
}

/** As fichas que esta aba já garantiu (criou ou viu que existem) desde que abriu. */
const fichasGarantidas = new Set<string>()

export async function registrarPresenca(sessao: SessaoTeeds, segundos = 0): Promise<void> {
  if (!autenticacaoConfigurada()) return
  const u = sessao.usuario
  try {
    // 25/11/2026 (Victor trocou o telefone no perfil e o número antigo voltava): o nome, o telefone e o CPF da
    // sessão são os do LOGIN. Regravar a cada sinal desfazia o que a pessoa acabou de salvar em Meu perfil.
    // Agora eles só entram se a ficha ainda não existe (ignore-duplicates); o sinal de sempre só marca visto_em.
    if (!fichasGarantidas.has(`${u.id}:${MARCA.id}`)) {
      await rest('/clientes?on_conflict=user_id,marca', sessao.token, {
        method: 'POST',
        headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
        // marca: em qual plataforma esta pessoa entrou. É o que separa a lista de clientes de cada admin.
        body: JSON.stringify({ user_id: u.id, marca: MARCA.id, nome: u.nome, email: u.email, telefone: u.telefone, cpf: u.cpf, visto_em: new Date().toISOString() }),
      })
      fichasGarantidas.add(`${u.id}:${MARCA.id}`)
    }
    await rest('/clientes?on_conflict=user_id,marca', sessao.token, {
      method: 'POST',
      headers: MESCLAR,
      body: JSON.stringify({ user_id: u.id, marca: MARCA.id, email: u.email, visto_em: new Date().toISOString() }),
    })
  } catch (e) {
    console.warn('[teeds] nao consegui gravar a ficha na presenca:', (e as Error).message)
  }
  // o registro de acesso (tempo de uso, aparelho) vale mesmo se a ficha acima falhar (09/11/2026)
  try {
    await rest('/rpc/teeds_registrar_acesso', sessao.token, { method:'POST', body:JSON.stringify({ p_marca:MARCA.id, p_sessao:sessaoDeUso, p_segundos:Math.max(0,Math.round(segundos)), p_fuso:Intl.DateTimeFormat().resolvedOptions().timeZone||null, p_idioma:navigator.language||null, p_dispositivo:dispositivoAtual() }) })
  } catch (e) {
    console.warn('[teeds] nao consegui registrar a presenca:', (e as Error).message)
  }
  // cada visita (início, último sinal, duração, aparelho) para Admin › Acessos ao vivo (10/11/2026).
  // Função à parte: se falhar, a presença acima já foi gravada.
  try {
    await rest('/rpc/teeds_registrar_visita', sessao.token, { method:'POST', body:JSON.stringify({ p_marca:MARCA.id, p_sessao:sessaoDeUso, p_segundos:Math.max(0,Math.round(segundos)), p_dispositivo:dispositivoAtual() }) })
  } catch { /* só o painel de acessos sente */ }
}

/** A conta Deriv que a pessoa conectou agora. */
/**
 * Liga esta conta da corretora a este login — e diz quando não consegue.
 *
 * Dentro de uma plataforma, uma conta da Deriv tem um dono só. Se ela já
 * pertence a outro login, o banco recusa. Durante meses essa recusa caía
 * num `console.warn` e mais nada: a pessoa conectava a Deriv, a tela dizia
 * que estava tudo certo, e na hora de ligar o robô vinha um "esta conta não
 * é sua" que ninguém sabia explicar.
 *
 * Agora a recusa volta escrita, e quem chamou decide o que mostrar.
 */
export async function registrarContaDeriv(
  sessao: SessaoTeeds,
  conta: { accountId: string; type: string; currency: string; balance: number },
): Promise<string | null> {
  if (!autenticacaoConfigurada()) return null
  try {
    await rest('/contas_deriv?on_conflict=user_id,conta_id,marca', sessao.token, {
      method: 'POST',
      headers: MESCLAR,
      body: JSON.stringify({
        user_id: sessao.usuario.id,
        marca: MARCA.id,
        conta_id: conta.accountId,
        tipo: conta.type,
        moeda: conta.currency,
        saldo: conta.balance,
        vista_em: new Date().toISOString(),
      }),
    })
    return null
  } catch (e) {
    const cru = (e as Error).message
    // Desde 07/09 a mesma conta pode estar em mais de um login: nao ha mais
    // "outro dono". Se falhar, e problema de rede ou de permissao — diz qual.
    // o erro técnico fica no console (para o suporte); o cliente lê o que fazer
    const recado = `Não deu para ligar a conta ${conta.accountId} da Deriv ao seu login. Conecte a Deriv de novo ou fale com o suporte.`
    console.warn('[teeds] conta Deriv:', cru)
    return recado
  }
}

/**
 * Envia a comissao agregada por dia — o resultado de `simularComissao`,
 * que o painel de Gestao ja calcula. Upsert por (usuario, conta, dia):
 * recalcular nunca duplica, so corrige.
 */
export async function enviarComissoes(
  sessao: SessaoTeeds,
  contaId: string,
  demo: boolean,
  moeda: string,
  porDia: Array<{
    data: string; comissao: number; operacoes: number; pagamentos: number
    entradas?: number; resultado?: number
  }>,
): Promise<void> {
  if (!autenticacaoConfigurada() || porDia.length === 0) return
  const linhas = porDia.map((d) => ({
    user_id: sessao.usuario.id,
    // Sem isto não dá para responder "quanto a OMNI rendeu esse mês".
    marca: MARCA.id,
    conta_id: contaId,
    dia: d.data,
    operacoes: d.operacoes,
    pagamentos: d.pagamentos,
    comissao: d.comissao,
    entradas: d.entradas ?? 0,
    resultado: d.resultado ?? 0,
    moeda,
    demo,
    atualizado_em: new Date().toISOString(),
  }))
  try {
    await rest('/comissoes_diarias?on_conflict=user_id,conta_id,dia,marca', sessao.token, {
      method: 'POST',
      headers: MESCLAR,
      body: JSON.stringify(linhas),
    })
  } catch (e) {
    console.warn('[teeds] nao consegui enviar as comissoes:', (e as Error).message)
  }
}

/* --------------------------------------------------------- leitura */

/** A tabela so devolve a propria linha — se vier algo, a pessoa e admin. */
export async function souAdmin(sessao: SessaoTeeds, propagarFalha = false): Promise<boolean> {
  if (!autenticacaoConfigurada()) return false
  try {
    // Admin de uma plataforma não é admin da outra. Quem administra as duas
    // tem uma linha para cada — explícito, em vez de por acidente.
    const linhas = await rest<Array<{ user_id: string }>>(
      `/administradores?select=user_id&marca=eq.${MARCA.id}`, sessao.token)
    return Array.isArray(linhas) && linhas.length > 0
  } catch (erro) {
    if (propagarFalha) throw erro
    return false
  }
}

export interface ClienteRegistro {
  userId: string
  /** 10/11/2026: markup gerado (conta real, contagem interna), desde sempre e hoje. Só vem na Base de clientes. */
  markupTotal?: number | null
  markupHoje?: number | null
  nome: string | null
  email: string | null
  telefone: string | null
  cpf: string | null
  criadoEm: string
  vistoEm: string
  planoId: string
  statusAcesso: 'ativo' | 'suspenso' | 'expirado' | 'cancelado'
  acessoInicio: string | null
  acessoExpiraEm: string | null
  observacoes: string | null
  totalAcessos: number
  tempoTotalSegundos: number
  fusoHorario: string | null
  idioma: string | null
  /** Selo Silver/Gold (GlobalFly); null nas outras marcas. */
  categoria: 'silver' | 'gold' | 'black' | 'prestige' | null
  /** Parceiro de divulgação que trouxe o cliente (27/10/2026); null = direto. */
  parceiro?: string | null
  /** 11/12/2026: de onde o cliente veio (só na Base de clientes). */
  origem?: OrigemDoCliente | null
}

/**
 * De onde o cliente veio (11/12/2026), lido pelo banco em teeds_origem_dos_clientes: o 1º toque do navegador que
 * se cadastrou (rastreio_visitantes), as marcações do formulário (leads_capturados), o nome do anúncio da Meta e o
 * nome do link curto. `canal`: anuncio-meta | direto | instagram | stories | whatsapp | email | busca | equipe | sem-rastro.
 */
export interface OrigemDoCliente {
  canal: string
  campanha?: string
  anuncioId?: string
  anuncioNome?: string
  link?: string
  linkNome?: string
  origem?: string
  meio?: string
  conteudo?: string
  ref?: string
  primeiraEm?: string
  ultimaEm?: string
  dispositivo?: string
  navegador?: string
  visitas?: number
  pagina?: string
  /** 'whatsapp' = chegou pelo anúncio de conversa (Contato) da Meta: campanha e anúncio vêm do atendimento. */
  via?: string
  conjunto?: string
  conversaEm?: string
  ultimo?: { canal?: string; campanha?: string; link?: string; anuncioNome?: string; conteudo?: string }
}

/** Contagem de um grupo da lista: quantos clientes e quantos conectaram a Deriv. */
export interface GrupoDaOrigem { total: number; deriv: number }
/** O que o banco conta sobre as origens da lista filtrada (teeds_clientes_pagina, chave `origens`). */
export interface OrigensDaLista {
  canais: Array<GrupoDaOrigem & { canal: string }>
  campanhas: Array<GrupoDaOrigem & { campanha: string }>
  anuncios: Array<GrupoDaOrigem & { id: string; nome: string | null; campanha: string | null }>
  inteligentes: Record<string, number>
  resumo: { total: number; acessaram: number; deriv: number; comSaldo: number; markup: number; baseTotal: number; baseDeriv: number }
  melhorAnuncio: (GrupoDaOrigem & { id: string; nome: string | null }) | null
}

/** O que o plano libera (as funções do banco leem daqui: teeds_plano_tem). */
export interface RecursosDoPlano { simulador: boolean; salaDeTreino: boolean; aoVivo: boolean }
/** Um plano como a marca o configurou (planos_da_marca). Os números só vêm do painel de planos. */
export interface PlanoRegistro {
  id: string; nome: string; duracaoDias: number | null; ativo: boolean
  descricao: string | null; padrao: boolean; recursos: RecursosDoPlano; ordem: number; marca: string
  clientes?: number; ativos?: number; expirados?: number; novos30d?: number; pendentes?: number
  criadoEm?: string | null; atualizadoEm?: string | null
}
const recursosDoBanco = (r: any): RecursosDoPlano => ({ simulador: r?.simulador === true, salaDeTreino: r?.sala_de_treino === true, aoVivo: r?.ao_vivo !== false })
const planoDoBanco = (l: any, marca: string): PlanoRegistro => ({
  id: l.id ?? l.plano_id, nome: l.nome, duracaoDias: l.duracao_dias ?? null, ativo: Boolean(l.ativo),
  descricao: l.descricao ?? null, padrao: Boolean(l.padrao), recursos: recursosDoBanco(l.recursos), ordem: Number(l.ordem) || 0, marca: l.marca ?? marca,
  clientes: l.clientes, ativos: l.ativos, expirados: l.expirados, novos30d: l.novos_30d, pendentes: l.pendentes,
  criadoEm: l.criado_em ?? null, atualizadoEm: l.atualizado_em ?? null,
})
export interface ProdutoRegistro { id: string; nome: string; categoria: string; precoCentavos: number | null; ativo: boolean }
export interface ClienteProdutoRegistro { userId: string; produtoId: string; concedidoEm: string; expiraEm: string | null; ativo: boolean }

export interface ContaDerivRegistro {
  userId: string
  contaId: string
  tipo: string
  moeda: string | null
  saldo: number | null
  vistaEm: string
}

export interface ComissaoDia {
  userId: string
  contaId: string
  /** De qual plataforma é esta linha — a visão da rede precisa separar. */
  marca: string
  dia: string
  operacoes: number
  pagamentos: number
  comissao: number
  /** Soma das entradas do cliente no dia (o que ele apostou). */
  entradas: number
  /** Lucro (+) ou prejuízo (-) do cliente no dia. */
  resultado: number
  moeda: string | null
  demo: boolean
  /** Quando esta linha foi gravada — diz se veio do cálculo novo. */
  atualizadoEm: string | null
}
export interface OperacaoRoboRegistro {
  contractId: number; userId: string; contaId: string; roboId: string; roboNome: string
  ativo: string; tipoContrato: string; moeda: string; demo: boolean; entrada: number
  pagamento: number; resultado: number; markup: number
  /** O markup que a Deriv informou. Null = ela nao informou nesta operacao. */
  markupDeriv?: number | null
  ganhou: boolean; executadaEm: string
}
export interface MetricaRoboRegistro {
  roboId: string; roboNome: string; operacoes: number; vitorias: number
  clientes: number; volume: number; resultado: number; markup: number
}

/** Corrige registros antigos que foram salvos com UTF-8 interpretado como MacRoman. */
const textoLegivel = (valor: string | null): string | null => {
  if (!valor) return valor
  const mapa: Array<[string,string]> = [['√¥','ô'],['√©','é'],['√ß','ç'],['√µ','õ'],['√£','ã'],['√°','à'],['√≠','í'],['√Å','Á'],['√ì','Ó']]
  return mapa.reduce((texto,[ruim,bom]) => texto.split(ruim).join(bom), valor)
}

/** Uma linha da tabela `clientes` virando ficha. */
const paraCliente = (l: any): ClienteRegistro => ({
  userId: l.user_id, nome: textoLegivel(l.nome), email: l.email, telefone: l.telefone,
  cpf: l.cpf, criadoEm: l.criado_em, vistoEm: l.visto_em,
  planoId: l.plano_id ?? 'essencial', statusAcesso: l.status_acesso ?? 'ativo',
  acessoInicio: l.acesso_inicio ?? null, acessoExpiraEm: l.acesso_expira_em ?? null,
  observacoes: l.observacoes ?? null, totalAcessos: Number(l.total_acessos ?? 0),
  tempoTotalSegundos: Number(l.tempo_total_segundos ?? 0),
  fusoHorario: l.fuso_horario ?? null, idioma: l.idioma ?? null,
  categoria: ['silver', 'gold', 'black', 'prestige'].includes(l.categoria) ? l.categoria : null,
  parceiro: l.parceiro ?? null,
  markupTotal: l.markup_total == null ? null : Number(l.markup_total),
  markupHoje: l.markup_hoje == null ? null : Number(l.markup_hoje),
  origem: l.origem_canal ? paraOrigem(l.origem, l.origem_canal) : null,
})

const textoOuNada = (v: unknown) => (typeof v === 'string' && v.trim() ? v : undefined)
function paraOrigem(o: any, canal: string): OrigemDoCliente {
  const u = o?.ultimo
  return {
    canal, campanha: textoOuNada(o?.campanha), anuncioId: textoOuNada(o?.anuncio_id), anuncioNome: textoOuNada(o?.anuncio_nome),
    link: textoOuNada(o?.link), linkNome: textoOuNada(o?.link_nome), origem: textoOuNada(o?.origem), meio: textoOuNada(o?.meio),
    conteudo: textoOuNada(o?.conteudo), ref: textoOuNada(o?.ref), primeiraEm: textoOuNada(o?.primeira_em), ultimaEm: textoOuNada(o?.ultima_em),
    dispositivo: textoOuNada(o?.dispositivo), navegador: textoOuNada(o?.navegador), visitas: o?.visitas == null ? undefined : Number(o.visitas),
    pagina: textoOuNada(o?.pagina), via: textoOuNada(o?.via), conjunto: textoOuNada(o?.conjunto), conversaEm: textoOuNada(o?.conversa_em),
    ultimo: u ? { canal: textoOuNada(u.canal), campanha: textoOuNada(u.campanha), link: textoOuNada(u.link), anuncioNome: textoOuNada(u.anuncio_nome), conteudo: textoOuNada(u.conteudo) } : undefined,
  }
}

function paraOrigens(o: any): OrigensDaLista | undefined {
  if (!o) return undefined
  const n = (v: unknown) => Number(v ?? 0)
  const r = o.resumo ?? {}
  const m = o.melhor_anuncio
  return {
    canais: (o.canais ?? []).map((c: any) => ({ canal: String(c.canal), total: n(c.total), deriv: n(c.deriv) })),
    campanhas: (o.campanhas ?? []).map((c: any) => ({ campanha: String(c.campanha), total: n(c.total), deriv: n(c.deriv) })),
    anuncios: (o.anuncios ?? []).map((a: any) => ({ id: String(a.id), nome: a.nome ?? null, campanha: a.campanha ?? null, total: n(a.total), deriv: n(a.deriv) })),
    inteligentes: Object.fromEntries(Object.entries(o.inteligentes ?? {}).map(([k, v]) => [k, n(v)])),
    resumo: { total: n(r.total), acessaram: n(r.acessaram), deriv: n(r.deriv), comSaldo: n(r.com_saldo), markup: n(r.markup), baseTotal: n(r.base_total), baseDeriv: n(r.base_deriv) },
    melhorAnuncio: m ? { id: String(m.id), nome: m.nome ?? null, total: n(m.total), deriv: n(m.deriv) } : null,
  }
}

export interface PaginaClientes {
  /** Quantos clientes a marca tem no total (sem busca nem filtro). */
  total: number
  ativos: number
  expirados: number
  /** Acessos que vencem nos próximos 7 dias. */
  vencendo: number
  /** Quem entrou de verdade nas últimas 24h. */
  ativos24h: number
  /** Quantos já entraram ao menos uma vez desde que se cadastraram. */
  acessaram: number
  /** Quantos sobram depois da busca e do filtro — o tamanho da paginação. */
  filtrados: number
  /** Quantos clientes em cada plano, na base inteira. */
  porPlano: Record<string, number>
  pagina: ClienteRegistro[]
  /** 11/12/2026: as origens da lista (canais, campanhas, anúncios, filtros inteligentes e o resumo do filtro). */
  origens?: OrigensDaLista
}

export type OrdemClientes =
  | 'cadastro' | 'cadastro-asc' | 'acesso' | 'acesso-asc' | 'saldo' | 'saldo-asc'
  | 'nome' | 'nome-desc' | 'status' | 'status-desc' | 'plano' | 'plano-desc'
  | 'markup' | 'markup-asc'
  | 'origem' | 'origem-desc'
  | 'acessos'

export interface FiltroClientes {
  busca?: string
  /** 'todos' | 'ativo' | 'suspenso' | 'expirado' | 'cancelado'. */
  status?: string
  limite?: number
  deslocamento?: number
  /** 'cadastro' = mais novos primeiro; 'acessos' = quem entrou por último. */
  /**
   * A coluna que ordena a lista, com a direção dentro do próprio nome.
   *
   * Vai para o banco porque a tabela mostra 50 de 11 mil: ordenar no
   * navegador ordenaria só a página aberta, e "o maior saldo" seria o maior
   * daquelas 50 — errado de um jeito que parece certo.
   *
   * `acessos` é o antigo, de regra própria (quem já acessou primeiro), e a
   * tela de Criar acesso depende dele.
   */
  ordem?: OrdemClientes
  /** Qual plataforma ler. Vazio = a que o admin master escolheu. */
  marca?: string
  /** Parceiro de divulgação (27/10/2026): '' todos, 'direto' sem parceiro, ou o código. */
  parceiro?: string
  /** 11/12/2026: canal de origem (anuncio-meta, instagram...), campanha ('(sem campanha)' = sem), id do anúncio. */
  canal?: string
  campanha?: string
  anuncio?: string
  /** Filtro inteligente: nunca-entrou | sem-deriv | sem-saldo | com-saldo | esfriando | novos. */
  inteligente?: string
  /** Só quem se cadastrou nos últimos N dias. */
  dias?: number
  /** Datas escolhidas do cadastro (AAAA-MM-DD, dia de Brasília, inclusive). */
  de?: string
  ate?: string
}

/**
 * Uma página de clientes, com os totais da base junto.
 *
 * Antes o painel baixava a base inteira e filtrava no navegador. Depois da
 * importação de leads de 11/09/2026 isso virou 11 mil fichas em doze idas e
 * voltas ao banco — uns bons segundos de tela parada — para mostrar 50 nomes.
 *
 * Agora a conta é feita no banco: ele devolve só a página pedida e, na mesma
 * resposta, os números do topo (total, ativos, expirados, vencendo) e a
 * distribuição por plano, que precisam olhar a base toda. Busca, filtro,
 * ordem e paginação vão como parâmetro.
 */
export async function listarClientesPagina(sessao: SessaoTeeds, filtro: FiltroClientes = {}): Promise<PaginaClientes> {
  const r = await rest<any>('/rpc/teeds_clientes_pagina', sessao.token, {
    method: 'POST',
    body: JSON.stringify({
      p_marca: filtro.marca ?? marcaAdmin(),
      p_busca: filtro.busca?.trim() || null,
      p_status: filtro.status ?? 'todos',
      p_limite: filtro.limite ?? 50,
      p_offset: filtro.deslocamento ?? 0,
      p_ordem: filtro.ordem ?? 'cadastro',
      ...(filtro.parceiro ? { p_parceiro: filtro.parceiro } : {}),
      ...(filtro.canal ? { p_canal: filtro.canal } : {}),
      ...(filtro.campanha ? { p_campanha: filtro.campanha } : {}),
      ...(filtro.anuncio ? { p_anuncio: filtro.anuncio } : {}),
      ...(filtro.inteligente ? { p_inteligente: filtro.inteligente } : {}),
      ...(filtro.dias ? { p_dias: filtro.dias } : {}),
      ...(filtro.de ? { p_de: filtro.de } : {}),
      ...(filtro.ate ? { p_ate: filtro.ate } : {}),
    }),
  })
  const n = (v: unknown) => Number(v ?? 0)
  return {
    total: n(r?.total), ativos: n(r?.ativos), expirados: n(r?.expirados), vencendo: n(r?.vencendo),
    ativos24h: n(r?.ativos24h), acessaram: n(r?.acessaram), filtrados: n(r?.filtrados),
    porPlano: (r?.por_plano ?? {}) as Record<string, number>,
    pagina: (r?.pagina ?? []).map(paraCliente),
    origens: paraOrigens(r?.origens),
  }
}

/**
 * As fichas destes clientes, pelo id. Serve para o ranking: o banco diz quem
 * são os sete que mais geraram markup, e só esses sete precisam de nome.
 */
/**
 * Fichas de clientes por `user_id`.
 *
 * Sem `marca`, segue o seletor da Administração — é o certo para as telas do
 * painel, que mudam de plataforma junto com ele.
 *
 * COM `marca`, fica presa naquela. Quem lê dados de UMA marca precisa disso: o
 * monitoramento busca as sessões sempre em `MARCA.id` (a marca do site), mas
 * buscava os nomes pelo seletor. Bastava deixar o seletor em OMNI na
 * Administração e abrir o monitoramento: os `user_id` da Teeds eram procurados
 * entre os clientes da OMNI, não achavam ninguém, e a tela inteira virava
 * "Sem nome" (Tiago, 06/10/2026). O dado estava lá; a pergunta é que ia para a
 * marca errada.
 */
export async function clientesPorId(sessao: SessaoTeeds, ids: string[], marca?: string): Promise<ClienteRegistro[]> {
  const lista = [...new Set(ids)].filter(Boolean)
  if (!lista.length) return []
  const filtro = marca ? `marca=eq.${marca}` : filtroMarca()
  const linhas = await rest<any[]>(
    `/clientes?select=*&${filtro}&user_id=in.(${lista.join(',')})`, sessao.token,
  )
  return (linhas ?? []).map(paraCliente)
}

export async function listarPlanos(sessao: SessaoTeeds): Promise<PlanoRegistro[]> {
  const linhas = await rest<any[]>(`/planos_da_marca?select=*&marca=in.(${marcasEmFoco().join(',')})&order=ordem.asc,nome.asc`, sessao.token)
  // na visão da rede o mesmo id aparece uma vez por marca: fica o da marca deste site, ou o primeiro
  const porId = new Map<string, PlanoRegistro>()
  for (const l of linhas ?? []) { const p = planoDoBanco(l, l.marca); if (!porId.has(p.id) || p.marca === MARCA.id) porId.set(p.id, p) }
  const lista = [...porId.values()]
  lembrarNomesDosPlanos(lista)
  return lista
}

/** Os planos desta marca com os números de cada um (Administração > Planos). */
export async function painelDePlanos(sessao: SessaoTeeds): Promise<PlanoRegistro[]> {
  const linhas = await rest<any[]>('/rpc/teeds_planos_painel', sessao.token, { method: 'POST', body: JSON.stringify({ p_marca: MARCA.id }) })
  const lista = (linhas ?? []).map((l) => planoDoBanco(l, MARCA.id))
  lembrarNomesDosPlanos(lista)
  return lista
}

export async function listarProdutos(sessao: SessaoTeeds): Promise<ProdutoRegistro[]> {
  const linhas = await rest<any[]>(`/produtos?select=*&marcas=ov.{${marcasEmFoco().join(',')}}&order=nome.asc`, sessao.token)
  return (linhas ?? []).map((l) => ({ id: l.id, nome: textoLegivel(l.nome) ?? l.nome, categoria: textoLegivel(l.categoria) ?? l.categoria, precoCentavos: l.preco_centavos, ativo: Boolean(l.ativo) }))
}

export async function listarProdutosClientes(sessao: SessaoTeeds): Promise<ClienteProdutoRegistro[]> {
  const linhas = await rest<any[]>(`/cliente_produtos?select=*&ativo=eq.true&${filtroMarca()}`, sessao.token)
  return (linhas ?? []).map((l) => ({ userId: l.user_id, produtoId: l.produto_id, concedidoEm: l.concedido_em, expiraEm: l.expira_em, ativo: Boolean(l.ativo) }))
}

export async function atualizarAcessoCliente(sessao: SessaoTeeds, userId: string, dados: {
  planoId: string; statusAcesso: ClienteRegistro['statusAcesso']; acessoExpiraEm: string | null; observacoes: string | null
  /** Selo Silver/Gold (GlobalFly). Omitido = não mexe. */
  categoria?: 'silver' | 'gold' | 'black' | 'prestige'
}, marca: string = MARCA.id): Promise<void> {
  if (!planoClienteValido(dados.planoId, MARCAS[marca] ?? MARCA)) throw new Error('Escolha um dos planos da lista.')
  await rest(`/clientes?user_id=eq.${encodeURIComponent(userId)}&marca=eq.${encodeURIComponent(marca)}`, sessao.token, {
    method: 'PATCH', headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ plano_id: dados.planoId, status_acesso: dados.statusAcesso, acesso_expira_em: dados.acessoExpiraEm, observacoes: dados.observacoes, ...(dados.categoria ? { categoria: dados.categoria } : {}) }),
  })
}

export async function definirProdutoCliente(sessao: SessaoTeeds, userId: string, produtoId: string, ativo: boolean, marca: string = MARCA.id): Promise<void> {
  await rest('/cliente_produtos?on_conflict=user_id,produto_id,marca', sessao.token, {
    method: 'POST', headers: MESCLAR,
    body: JSON.stringify({ user_id: userId, produto_id: produtoId, marca, ativo, origem: 'admin', concedido_em: new Date().toISOString() }),
  })
}

/**
 * Cria (sem id) ou altera um plano DESTA marca. Antes gravava direto na linha
 * compartilhada de `planos` e trocava a lista de marcas pela de quem salvava
 * (editar pela GlobalFly tirava o plano da Teeds). Agora passa pela função do
 * banco, que só mexe na configuração da marca. Devolve o id.
 */
export async function salvarPlano(sessao: SessaoTeeds, plano: Pick<PlanoRegistro, 'id' | 'nome' | 'descricao' | 'duracaoDias' | 'ativo' | 'padrao' | 'recursos'>): Promise<string> {
  return rest<string>('/rpc/teeds_plano_salvar', sessao.token, {
    method: 'POST',
    body: JSON.stringify({
      p_marca: MARCA.id, p_id: plano.id || null, p_nome: plano.nome, p_descricao: plano.descricao, p_duracao_dias: plano.duracaoDias,
      p_ativo: plano.ativo, p_padrao: plano.padrao,
      p_recursos: { simulador: plano.recursos.simulador, sala_de_treino: plano.recursos.salaDeTreino, ao_vivo: plano.recursos.aoVivo },
    }),
  })
}

/** Apaga um plano desta marca. O banco recusa se houver cliente nele ou se for o plano de quem se cadastra. */
export async function apagarPlano(sessao: SessaoTeeds, id: string): Promise<void> {
  await rest('/rpc/teeds_plano_apagar', sessao.token, { method: 'POST', body: JSON.stringify({ p_marca: MARCA.id, p_id: id }) })
}

export async function salvarProduto(sessao: SessaoTeeds, produto: ProdutoRegistro): Promise<void> {
  await rest('/produtos?on_conflict=id', sessao.token, {
    method: 'POST', headers: MESCLAR,
    body: JSON.stringify({ id: produto.id, nome: produto.nome, categoria: produto.categoria, preco_centavos: produto.precoCentavos, ativo: produto.ativo, marcas: [MARCA.id] }),
  })
}

/**
 * Cria o login pelo endpoint público de cadastro sem trocar a sessão do ADM.
 * O trigger do banco cria a ficha de cliente; depois o painel configura plano
 * e validade. Se a confirmação de e-mail estiver ativa, o cliente confirma no
 * próprio e-mail antes do primeiro acesso.
 *
 * `marca` (29/10/2026): a plataforma em foco no painel. Antes era sempre a do
 * site aberto: com o master na Teeds e o seletor em OMNI, a conta nascia na
 * Teeds e o cliente da OMNI recebia o e-mail da Teeds.
 */
export async function criarAcessoCliente(sessao: SessaoTeeds, dados: {
  nome: string; email: string; telefone?: string; cpf?: string; senha: string
}, marca: string = MARCA.id): Promise<{ userId: string | null; precisaConfirmar: boolean }> {
  const res = await fetch(`${SUPABASE.url}/auth/v1/signup`, {
    method: 'POST',
    headers: { apikey: SUPABASE.anonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: emailDaConta(dados.email, marca), senha: undefined, password: dados.senha,
      data: { nome: dados.nome.trim(), telefone: dados.telefone?.trim() || null, cpf: dados.cpf?.trim() || null, marca, trocar_senha: true },
    }),
  })
  const corpo = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(corpo?.msg || corpo?.message || 'Não foi possível criar este acesso.')
  const userId = corpo?.user?.id ?? null
  // Garante a ficha quando o trigger ainda estiver processando.
  if (userId) {
    await new Promise((resolve) => setTimeout(resolve, 350))
    // admin do parceiro (ou o geral com um parceiro em foco): a conta nasce do parceiro dele
    await rest('/rpc/teeds_atribuir_ao_meu_escopo', sessao.token, { method: 'POST', body: JSON.stringify({ p_user: userId, p_marca: marca }) }).catch(() => undefined)
    try {
      await rest('/clientes?on_conflict=user_id,marca', sessao.token, {
        method: 'POST', headers: MESCLAR,
        body: JSON.stringify({ user_id: userId, marca, nome: dados.nome.trim(), email: dados.email.trim().toLowerCase(), telefone: dados.telefone?.trim() || null, cpf: dados.cpf?.trim() || null }),
      })
    } catch { /* o trigger já criou ou a confirmação ainda está pendente */ }
  }
  return { userId, precisaConfirmar: !corpo?.session }
}

/**
 * Os clientes de um parceiro pela CONTA (clientes.parceiro), como a contagem
 * "Clientes cadastrados" (28/10/2026). As comissões e as contas Deriv são da
 * conta inteira, não de uma vitrine: o filtro /n ou /v soma só os clientes
 * do parceiro, e não um admin que testou a vitrine dele. 'direto' = sem parceiro.
 */
export async function idsDoParceiro(sessao: SessaoTeeds, parceiro: string): Promise<Set<string>> {
  const filtro = parceiro === 'direto' ? 'or=(parceiro.is.null,parceiro.eq.)' : `parceiro=eq.${encodeURIComponent(parceiro)}`
  const linhas = await rest<any[]>(`/clientes?select=user_id&${filtroMarca()}&${filtro}`, sessao.token)
  return new Set((linhas ?? []).map((l) => String(l.user_id)))
}

/*
  Saldo real e saldo demo de cada cliente (10/11/2026, Tiago: "quero que apareçam 2 saldos, Saldo
  Real e Saldo Demo, independente se esteja operando na demo ou real"). É o último saldo que o app do
  cliente leu de cada conta (contas_deriv.saldo, gravado a cada poucos minutos); a conta em que a I.A.
  opera tem o número ao vivo pelo espelho, e a tela prefere esse. Chave: `${userId}|${marca}`.
*/
export interface SaldoGuardado { saldo: number; moeda: string; vistaEm: string }
export interface SaldosDoCliente { real: SaldoGuardado | null; demo: SaldoGuardado | null }
export async function saldosDosClientes(sessao: SessaoTeeds, ids: string[]): Promise<Map<string, SaldosDoCliente>> {
  const lista = [...new Set(ids)].filter(Boolean)
  const mapa = new Map<string, SaldosDoCliente>()
  if (!lista.length) return mapa
  const linhas = await rest<any[]>(`/contas_deriv?select=user_id,marca,tipo,saldo,moeda,vista_em&user_id=in.(${lista.join(',')})&saldo=not.is.null&order=vista_em.desc`, sessao.token)
  for (const l of linhas ?? []) {
    const chave = `${l.user_id}|${l.marca}`
    const atual = mapa.get(chave) ?? { real: null, demo: null }
    const tipo: 'real' | 'demo' = l.tipo === 'demo' ? 'demo' : 'real'
    // a mais recente de cada tipo (a lista vem da mais recente para a mais antiga)
    if (!atual[tipo]) atual[tipo] = { saldo: Number(l.saldo), moeda: l.moeda ?? 'USD', vistaEm: l.vista_em }
    mapa.set(chave, atual)
    // e por pessoa, sem a marca: a sessão ao vivo nem sempre traz a marca preenchida
    const geral = mapa.get(`${l.user_id}|*`) ?? { real: null, demo: null }
    if (!geral[tipo]) geral[tipo] = { saldo: Number(l.saldo), moeda: l.moeda ?? 'USD', vistaEm: l.vista_em }
    mapa.set(`${l.user_id}|*`, geral)
  }
  return mapa
}

export async function listarContasDeriv(sessao: SessaoTeeds): Promise<ContaDerivRegistro[]> {
  const linhas = await rest<any[]>(`/contas_deriv?select=*&${filtroMarca()}&order=vista_em.desc`, sessao.token)
  return (linhas ?? []).map((l) => ({
    userId: l.user_id, contaId: l.conta_id, tipo: l.tipo,
    moeda: l.moeda, saldo: l.saldo === null ? null : Number(l.saldo), vistaEm: l.vista_em,
  }))
}

/**
 * A comissão de tudo — robô e operação manual — desta marca.
 *
 * Vem de `comissoes_diarias`, que é calculada a partir do extrato da Deriv
 * e por isso enxerga também o que a pessoa operou na mão. O preço disso é
 * que a tabela só é escrita quando alguém abre a tela de Gestão: se ninguém
 * abre, ela congela. Para o número que nunca atrasa (mas que só conta
 * robôs), use `comissaoDosRobos`.
 */
export async function listarComissoes(sessao: SessaoTeeds, dias: number): Promise<ComissaoDia[]> {
  const de = new Date()
  de.setDate(de.getDate() - (dias - 1))
  const corte = de.toISOString().slice(0, 10)
  const linhas = await rest<any[]>(
    `/comissoes_diarias?${filtroMarca()}&select=*&dia=gte.${corte}&order=dia.desc`, sessao.token,
  )
  return (linhas ?? []).map((l) => ({
    userId: l.user_id, contaId: l.conta_id, marca: String(l.marca ?? MARCA.id), dia: l.dia,
    operacoes: Number(l.operacoes), pagamentos: Number(l.pagamentos),
    comissao: Number(l.comissao),
    entradas: Number(l.entradas ?? 0), resultado: Number(l.resultado ?? 0),
    moeda: l.moeda, demo: Boolean(l.demo),
    atualizadoEm: l.atualizado_em ?? null,
  }))
}

export async function registrarOperacaoRobo(sessao: SessaoTeeds, op: Omit<OperacaoRoboRegistro, 'userId'>): Promise<void> {
  try {
    await rest('/operacoes_robos?on_conflict=user_id,contract_id', sessao.token, {
      method: 'POST', headers: MESCLAR,
      body: JSON.stringify({ contract_id: op.contractId, user_id: sessao.usuario.id, marca: MARCA.id, conta_id: op.contaId, robo_id: op.roboId, robo_nome: op.roboNome, ativo: op.ativo, tipo_contrato: op.tipoContrato, moeda: op.moeda, demo: op.demo, entrada: op.entrada, pagamento: op.pagamento, resultado: op.resultado, markup: op.markup, markup_deriv: op.markupDeriv ?? null, ganhou: op.ganhou, executada_em: op.executadaEm, parceiro: vitrine() }),
    })
  } catch (e) { console.warn('[teeds] telemetria do robô indisponível:', (e as Error).message) }
}

/** Uma operação manual encerrada, com o markup (23/10/2026: o modo CEO acompanha o manual também). */
export interface OperacaoManualRegistro {
  contractId: number; contaId: string; demo: boolean; ativo: string; tipoContrato: string; moeda: string
  entrada: number; pagamento: number; resultado: number; markup: number; markupOficial: boolean
  compradaEm: string; encerradaEm: string | null
  /** 'aberta' na compra; 'ganhou' | 'perdeu' | 'vendida' | 'encerrada' no fim. */
  situacao?: string; expiraEm?: string | null
}
export async function registrarOperacaoManual(sessao: SessaoTeeds, op: OperacaoManualRegistro): Promise<void> {
  try {
    await rest('/operacoes_manuais?on_conflict=user_id,contract_id', sessao.token, {
      method: 'POST', headers: MESCLAR,
      body: JSON.stringify({ user_id: sessao.usuario.id, contract_id: op.contractId, marca: MARCA.id, conta_id: op.contaId, demo: op.demo, ativo: op.ativo, tipo_contrato: op.tipoContrato, moeda: op.moeda, entrada: op.entrada, pagamento: op.pagamento, resultado: op.resultado, markup: op.markup, markup_oficial: op.markupOficial, comprada_em: op.compradaEm, encerrada_em: op.encerradaEm, situacao: op.situacao ?? 'encerrada', ...(op.expiraEm !== undefined ? { expira_em: op.expiraEm } : {}), atualizado_em: new Date().toISOString(), parceiro: vitrine() }),
    })
  } catch (e) { console.warn('[teeds] registro da operação manual indisponível:', (e as Error).message) }
}
/** Uma manual encerrada, como o banco guardou (para refazer "Suas últimas entradas" ao abrir a página). */
export interface ManualDoDia {
  contractId: number; ativo: string; tipoContrato: string; moeda: string
  entrada: number; pagamento: number; resultado: number; markup: number | null
  situacao: string; compradaEm: string; encerradaEm: string | null; expiraEm: string | null
  precoEntrada: number | null; precoSaida: number | null; barreira: number | null
}
/** O começo do dia de hoje em Brasília (sem horário de verão desde 2019: sempre -03:00). */
export function inicioDoDiaBrasilia(agora = new Date()): Date {
  const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora)
  return new Date(`${dia}T00:00:00-03:00`)
}
/*
  16/11/2026 (Victor Cordeiro: "sai da tela, quando voltei sumiu todo histórico"): a lista
  "Suas últimas entradas" ficava só na memória da página. Agora, ao abrir, ela volta com as
  manuais encerradas de HOJE (dia de Brasília) desta conta, lidas de operacoes_manuais.
  Só as do próprio cliente (user_id), mesmo para administradores. Falha em silêncio: a lista
  segue com o que acontecer a partir de agora.
*/
export async function manuaisEncerradasDoDia(sessao: SessaoTeeds, contaId: string): Promise<ManualDoDia[]> {
  const desde = inicioDoDiaBrasilia().toISOString()
  const n = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number(v))
  try {
    const linhas = await rest<any[]>(
      `/operacoes_manuais?user_id=eq.${sessao.usuario.id}&marca=eq.${encodeURIComponent(MARCA.id)}&conta_id=eq.${encodeURIComponent(contaId)}`
      + `&comprada_em=gte.${encodeURIComponent(desde)}&situacao=in.(ganhou,perdeu,vendida,encerrada)`
      + `&select=contract_id,ativo,tipo_contrato,moeda,entrada,pagamento,resultado,markup,situacao,comprada_em,encerrada_em,expira_em,preco_entrada,preco_saida,barreira`
      + `&order=comprada_em.desc&limit=5000`,
      sessao.token, { signal: comPrazo(15_000) },
    )
    return (linhas ?? []).map((l) => ({
      contractId: Number(l.contract_id), ativo: String(l.ativo ?? ''), tipoContrato: String(l.tipo_contrato ?? ''), moeda: String(l.moeda ?? 'USD'),
      entrada: Number(l.entrada ?? 0), pagamento: Number(l.pagamento ?? 0), resultado: Number(l.resultado ?? 0), markup: n(l.markup),
      situacao: String(l.situacao ?? ''), compradaEm: l.comprada_em, encerradaEm: l.encerrada_em ?? null, expiraEm: l.expira_em ?? null,
      precoEntrada: n(l.preco_entrada), precoSaida: n(l.preco_saida), barreira: n(l.barreira),
    })).filter((m) => Number.isFinite(m.contractId) && m.compradaEm)
  } catch (e) { console.warn('[teeds] entradas do dia indisponíveis:', (e as Error).message); return [] }
}
/** Uma operação de I.A. de hoje, como o banco guardou (19/11/2026: "Suas operações com I.A." volta ao recarregar). */
export interface OperacaoDaIADoDia {
  contractId: number; sessaoId: string | null; roboId: string; roboNome: string; tipoContrato: string; moeda: string
  entrada: number; resultado: number; markup: number | null; executadaEm: string; precoSaida: number | null; digitoSaida: number | null
}
/*
  19/11/2026 (Victor Cordeiro: "se eu atualizo, zera o histórico das operações com I.A. de hoje"): as operações
  das I.A. desta conta HOJE (dia de Brasília), de operacoes_robos, só do próprio cliente (user_id), mesmo para
  administradores. O banco devolve no máximo 1.000 por vez: lê em páginas. null = não deu para ler agora.
*/
export async function operacoesDaIADoDia(sessao: SessaoTeeds, contaId: string): Promise<OperacaoDaIADoDia[] | null> {
  const desde = inicioDoDiaBrasilia().toISOString()
  const n = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number(v))
  try {
    const todas: any[] = []
    for (let de = 0; de < 10_000; de += 1000) {
      const linhas = await rest<any[]>(
        `/operacoes_robos?user_id=eq.${sessao.usuario.id}&marca=eq.${encodeURIComponent(MARCA.id)}&conta_id=eq.${encodeURIComponent(contaId)}`
        + `&executada_em=gte.${encodeURIComponent(desde)}`
        + `&select=contract_id,sessao_id,robo_id,robo_nome,tipo_contrato,moeda,entrada,resultado,markup,executada_em,preco_saida,digito_saida`
        + `&order=executada_em.desc,contract_id.desc&offset=${de}&limit=1000`,
        sessao.token, { signal: comPrazo(15_000) },
      )
      todas.push(...(linhas ?? []))
      if (!linhas || linhas.length < 1000) break
    }
    return todas.map((l) => ({
      contractId: Number(l.contract_id), sessaoId: l.sessao_id ?? null, roboId: String(l.robo_id ?? ''), roboNome: String(l.robo_nome ?? l.robo_id ?? ''),
      tipoContrato: String(l.tipo_contrato ?? ''), moeda: String(l.moeda ?? 'USD'), entrada: Number(l.entrada ?? 0), resultado: Number(l.resultado ?? 0),
      markup: n(l.markup), executadaEm: String(l.executada_em), precoSaida: n(l.preco_saida), digitoSaida: n(l.digito_saida),
    })).filter((o) => Number.isFinite(o.contractId) && o.executadaEm)
  } catch (e) { console.warn('[teeds] operações das I.A. de hoje indisponíveis:', (e as Error).message); return null }
}
/*
  Os preços da operação manual (10/11/2026): a cabine ao vivo do Monitoramento desenha o preço pela
  cotação pública da Deriv e precisa da entrada, da barreira e, no fim, da saída. Vai num PATCH à
  parte, que só toca nessas colunas: o registro da operação (acima) nunca depende dele, e o fim gravado
  pelo upsert não é desfeito. Sem as colunas no banco, a primeira recusa desliga o envio nesta aba.
*/
let precosDaManualIndisponiveis = false
export async function registrarPrecosDaManual(sessao: SessaoTeeds, p: { contractId: number; precoEntrada?: number | null; precoSaida?: number | null; barreira?: number | null }): Promise<void> {
  if (precosDaManualIndisponiveis) return
  const corpo: Record<string, number> = {}
  if (p.precoEntrada != null && Number.isFinite(p.precoEntrada)) corpo.preco_entrada = p.precoEntrada
  if (p.precoSaida != null && Number.isFinite(p.precoSaida)) corpo.preco_saida = p.precoSaida
  if (p.barreira != null && Number.isFinite(p.barreira)) corpo.barreira = p.barreira
  if (!Object.keys(corpo).length) return
  try {
    await rest(`/operacoes_manuais?user_id=eq.${sessao.usuario.id}&contract_id=eq.${p.contractId}`, sessao.token, {
      method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(corpo),
    })
  } catch (e) {
    const msg = (e as Error).message
    if (/preco_|barreira|column|schema cache/i.test(msg)) precosDaManualIndisponiveis = true
    console.warn('[teeds] preços da operação manual não gravados:', msg)
  }
}
/** O resumo do markup manual por ativo (admin). */
export async function resumoMarkupManual(sessao: SessaoTeeds, dias = 30): Promise<Array<{ ativo: string; demo: boolean; operacoes: number; clientes: number; entradas: number; pagamentos: number; resultado: number; markup: number; oficiais: number }>> {
  try {
    const linhas = await rest<any[]>('/rpc/teeds_markup_manual', sessao.token, { method: 'POST', body: JSON.stringify({ p_marca: MARCA.id, p_dias: dias }) })
    return (linhas ?? []).map((l) => ({ ativo: l.ativo, demo: Boolean(l.demo), operacoes: Number(l.operacoes), clientes: Number(l.clientes), entradas: Number(l.entradas), pagamentos: Number(l.pagamentos), resultado: Number(l.resultado), markup: Number(l.markup), oficiais: Number(l.oficiais) }))
  } catch { return [] }
}

export async function listarOperacoesRobos(sessao: SessaoTeeds, dias = 90): Promise<OperacaoRoboRegistro[]> {
  const corte = new Date(Date.now() - (dias - 1) * 864e5).toISOString()
  try {
    const linhas = await rest<any[]>(`/operacoes_robos?${filtroMarca()}&select=*&executada_em=gte.${encodeURIComponent(corte)}&order=executada_em.desc`, sessao.token)
    return (linhas ?? []).map(l => ({ contractId:Number(l.contract_id),userId:l.user_id,contaId:l.conta_id,roboId:l.robo_id,roboNome:l.robo_nome,ativo:l.ativo,tipoContrato:l.tipo_contrato,moeda:l.moeda,demo:Boolean(l.demo),entrada:Number(l.entrada),pagamento:Number(l.pagamento),resultado:Number(l.resultado),markup:Number(l.markup),markupDeriv:l.markup_deriv===null||l.markup_deriv===undefined?null:Number(l.markup_deriv),ganhou:Boolean(l.ganhou),executadaEm:l.executada_em }))
  } catch { return [] }
}

/** Resumo calculado no banco: o painel recebe uma linha por robô, não o histórico inteiro. */
/* ------------------------------------------- análise com filtros finos */

export interface FiltroAnalise {
  /** Qual plataforma ler. Vazio = a que o admin master escolheu. */
  marca?: string
  /** Início e fim, em ISO (instantes; o fim é exclusivo). */
  de: string
  ate: string
  /** Faixa de horas no fuso informado; pode cruzar a meia-noite (22 → 2). */
  horaDe?: number
  horaAte?: number
  fuso?: string
  robo?: string | null
  /** true = só demo, false = só real, null = as duas. */
  demo?: boolean | null
  /** A régua do markup interno (10/11/2026): parceiro do topo ('' = todos, 'direto') e equipe fora. */
  parceiro?: string | null
  semEquipe?: boolean
  conta?: string | null
}

export interface AnaliseOperacoes {
  total: {
    operacoes: number; ganhas: number; entradas: number; pagamentos: number
    markup: number; markupDeriv: number; resultado: number; clientes: number; contas: number
  }
  porHora: Array<{ hora: number; operacoes: number; ganhas: number; markup: number; resultado: number }>
  porDia: Array<{ dia: string; operacoes: number; ganhas: number; entradas: number; markup: number; resultado: number }>
  porRobo: Array<{ roboId: string; roboNome: string; operacoes: number; ganhas: number; clientes: number; entradas: number; markup: number; resultado: number }>
  porConta: Array<{ contaId: string; demo: boolean; operacoes: number; markup: number; resultado: number }>
}

/**
 * Operações de ROBÔ no filtro, já resumidas pelo banco: totais, por hora do
 * dia, por dia, por robô e por conta. O banco filtra porque a tabela tem
 * dezenas de milhares de linhas — trazer tudo para o navegador cortaria em
 * mil e ninguém perceberia. Operação manual não entra (não está na tabela).
 */
export async function analiseOperacoes(sessao: SessaoTeeds, f: FiltroAnalise): Promise<AnaliseOperacoes | null> {
  const n = (v: unknown) => Number(v ?? 0)
  try {
    const r = await rest<any>('/rpc/teeds_analise_operacoes', sessao.token, {
      method: 'POST',
      body: JSON.stringify({
        p_marca: f.marca ?? marcaAdmin(), p_de: f.de, p_ate: f.ate,
        p_hora_de: f.horaDe ?? 0, p_hora_ate: f.horaAte ?? 23,
        p_fuso: f.fuso ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'America/Sao_Paulo',
        p_robo: f.robo ?? null, p_demo: f.demo === undefined ? false : f.demo, p_conta: f.conta ?? null,
        ...(f.semEquipe ? { p_sem_equipe: true, p_parceiro: f.parceiro || null } : {}),
      }),
    })
    if (!r || !r.total) return null
    return {
      total: {
        operacoes: n(r.total.operacoes), ganhas: n(r.total.ganhas), entradas: n(r.total.entradas),
        pagamentos: n(r.total.pagamentos), markup: n(r.total.markup), markupDeriv: n(r.total.markup_deriv),
        resultado: n(r.total.resultado), clientes: n(r.total.clientes), contas: n(r.total.contas),
      },
      porHora: (r.por_hora ?? []).map((x: any) => ({ hora: n(x.hora), operacoes: n(x.operacoes), ganhas: n(x.ganhas), markup: n(x.markup), resultado: n(x.resultado) })),
      porDia: (r.por_dia ?? []).map((x: any) => ({ dia: String(x.dia), operacoes: n(x.operacoes), ganhas: n(x.ganhas), entradas: n(x.entradas), markup: n(x.markup), resultado: n(x.resultado) })),
      porRobo: (r.por_robo ?? []).map((x: any) => ({ roboId: String(x.robo_id), roboNome: textoLegivel(x.robo_nome) ?? String(x.robo_id), operacoes: n(x.operacoes), ganhas: n(x.ganhas), clientes: n(x.clientes), entradas: n(x.entradas), markup: n(x.markup), resultado: n(x.resultado) })),
      porConta: (r.por_conta ?? []).map((x: any) => ({ contaId: String(x.conta_id), demo: Boolean(x.demo), operacoes: n(x.operacoes), markup: n(x.markup), resultado: n(x.resultado) })),
    }
  } catch { return null }
}

/* ------------------------------------------------------------------ *
 * De onde vêm as operações da conta do cliente.
 *
 * A conta Deriv é dele: pode operar pela Teeds, pela OMNI, pelo app da
 * própria Deriv ou por outro robô. O servidor separa contrato por contrato
 * (ver servidor/src/atribuicao.ts) e grava aqui. Receita é só o que tem a
 * marca; o resto existe para conferência, nunca para somar.
 * ------------------------------------------------------------------ */
export interface OrigemDoContrato {
  dia: string
  contaId: string
  userId: string
  /** 'teeds', 'omni', 'externo' ou 'sem-dono'. */
  origem: string
  demo: boolean
  operacoes: number
  entradas: number
  pagamentos: number
  resultado: number
  markupEstimado: number
  porRegistro: number
  porApp: number
  porHorario: number
  semPista: number
  apps: string[]
}

export async function contratosPorOrigem(sessao: SessaoTeeds, dias = 30): Promise<OrigemDoContrato[]> {
  if (!autenticacaoConfigurada()) return []
  // Mesma janela das outras telas: N dias contando hoje, e não N dias atrás.
  const corte = new Date(Date.now() - (dias - 1) * 86400000).toISOString().slice(0, 10)
  try {
    const linhas = await rest<any[]>(
      `/contratos_por_origem?${filtroMarca()}&select=*&dia=gte.${corte}&order=dia.desc`, sessao.token)
    // A MESMA conta Deriv pode estar ligada a um cadastro da Teeds e a outro
    // da OMNI: cada leitura grava a sua linha, com a marca de quem leu. Na
    // visão da rede as duas chegam juntas e o mesmo contrato contaria duas
    // vezes — por isso a chave aqui é dia + conta + origem, sem a marca.
    const vistos = new Set<string>()
    const unicas = (linhas ?? []).filter((l) => {
      const chave = `${l.dia}|${l.conta_id}|${l.origem}|${Boolean(l.demo)}`
      if (vistos.has(chave)) return false
      vistos.add(chave)
      return true
    })
    return unicas.map((l) => ({
      dia: String(l.dia), contaId: String(l.conta_id), userId: String(l.user_id),
      origem: String(l.origem), demo: Boolean(l.demo),
      operacoes: Number(l.operacoes ?? 0), entradas: Number(l.entradas ?? 0),
      pagamentos: Number(l.pagamentos ?? 0), resultado: Number(l.resultado ?? 0),
      markupEstimado: Number(l.markup_estimado ?? 0),
      porRegistro: Number(l.por_registro ?? 0), porApp: Number(l.por_app ?? 0),
      porHorario: Number(l.por_horario ?? 0), semPista: Number(l.sem_pista ?? 0),
      apps: Array.isArray(l.apps) ? l.apps.map(String) : [],
    }))
  } catch { return [] }
}

export async function listarMetricasRobos(sessao: SessaoTeeds, dias = 90): Promise<MetricaRoboRegistro[]> {
  try {
    const linhas = await rest<any[]>('/rpc/teeds_metricas_robos', sessao.token, {
      method: 'POST', body: JSON.stringify({ p_dias: dias, p_marca: marcaAdmin() }),
    })
    return (linhas ?? []).map((l) => ({
      roboId: l.robo_id, roboNome: l.robo_nome, operacoes: Number(l.operacoes),
      vitorias: Number(l.vitorias), clientes: Number(l.clientes), volume: Number(l.volume),
      resultado: Number(l.resultado), markup: Number(l.markup),
    }))
  } catch { return [] }
}

/* ------------------------------------------------- relatórios do admin */

/**
 * O número OFICIAL da Deriv, dia a dia.
 *
 * A API `markup-statistics` só devolve totais do app inteiro — não há quebra
 * por cliente nem por contrato, e só o dono do app consegue lê-la. Então o
 * painel do admin guarda esse total aqui, e a comparação com o que a Teeds
 * calculou acontece no banco (`teeds_comissao_conferencia`).
 */
export async function enviarMarkupOficial(
  sessao: SessaoTeeds,
  appId: string,
  porDia: Array<{ data: string; comissao: number; volume: number; contratos: number }>,
): Promise<void> {
  if (!autenticacaoConfigurada() || porDia.length === 0) return
  try {
    await rest('/markup_oficial_diario?on_conflict=dia,app_id', sessao.token, {
      method: 'POST', headers: MESCLAR,
      body: JSON.stringify(porDia.map((d) => ({
        dia: d.data, app_id: appId, marca: MARCA.id, comissao: d.comissao,
        volume: d.volume, contratos: d.contratos,
        atualizado_em: new Date().toISOString(),
      }))),
    })
  } catch (e) {
    console.warn('[teeds] não consegui gravar o markup oficial:', (e as Error).message)
  }
}

export interface LinhaRelatorioCliente {
  userId: string; nome: string | null; email: string | null
  contas: number; contasReais: number
  operacoes: number; entradas: number; pagamentos: number
  /** Quanto o cliente ganhou (+) ou perdeu (-) no período. */
  resultado: number
  comissaoCalculada: number
  /** A parte da comissão calculada que veio de conta real. */
  comissaoReal: number
  /** Dias com operação no período, e quantos deles a varredura antiga gravou sem resultado. */
  diasComDados: number
  diasSemResultado: number
  operacoesRobos: number; resultadoRobos: number; markupRobos: number
  ultimoDia: string | null; vistoEm: string | null
}

/**
 * Uma linha por cliente, com conta real e demonstração SEPARADAS.
 *
 * Não existe campo "total" de propósito. Somar dinheiro de demonstração com
 * dinheiro de verdade não é um filtro ruim, é uma conta errada: foi assim que
 * a tela anunciou US$ 23.547,45 de comissão quando só US$ 25,38 existiam
 * (Tiago, 06/10/2026). Sem o campo somado, o erro não tem como voltar por
 * descuido — só por decisão explícita de quem for escrever a soma à mão.
 */
export interface LinhaClientePorConta {
  userId: string; nome: string | null; email: string | null
  real: MedidasDaConta; demo: MedidasDaConta
  /** Dias com operação no período, e quantos a varredura antiga gravou sem resultado. */
  diasComDados: number; diasSemResultado: number
  vistoEm: string | null
}
export interface MedidasDaConta {
  contas: number; operacoes: number; entradas: number; pagamentos: number
  resultado: number; comissao: number
  operacoesRobos: number; resultadoRobos: number; markupRobos: number
  ultimoDia: string | null
}

/** Um intervalo de dias de Brasília ('aaaa-mm-dd'), os dois inclusive (03/12/2026). */
export interface JanelaDeDias { de: string; ate: string }

export async function relatorioClientesPorConta(
  sessao: SessaoTeeds, janela: JanelaDeDias,
): Promise<LinhaClientePorConta[]> {
  try {
    const linhas = await rest<any[]>('/rpc/teeds_relatorio_clientes_por_conta_periodo', sessao.token, {
      method: 'POST', body: JSON.stringify({ p_de: janela.de, p_ate: janela.ate, p_marca: marcaAdmin() }),
    })
    const n = (v: unknown) => Number(v ?? 0)
    return (linhas ?? []).map((l) => ({
      userId: l.user_id, nome: textoLegivel(l.nome), email: l.email,
      real: {
        contas: n(l.contas_reais), operacoes: n(l.operacoes_real), entradas: n(l.entradas_real),
        pagamentos: n(l.pagamentos_real), resultado: n(l.resultado_real), comissao: n(l.comissao_real),
        operacoesRobos: n(l.operacoes_robos_real), resultadoRobos: n(l.resultado_robos_real),
        markupRobos: n(l.markup_robos_real), ultimoDia: l.ultimo_dia_real ?? null,
      },
      demo: {
        contas: n(l.contas_demo), operacoes: n(l.operacoes_demo), entradas: n(l.entradas_demo),
        pagamentos: n(l.pagamentos_demo), resultado: n(l.resultado_demo), comissao: n(l.comissao_demo),
        operacoesRobos: n(l.operacoes_robos_demo), resultadoRobos: n(l.resultado_robos_demo),
        markupRobos: n(l.markup_robos_demo), ultimoDia: l.ultimo_dia_demo ?? null,
      },
      diasComDados: n(l.dias_com_dados), diasSemResultado: n(l.dias_sem_resultado),
      vistoEm: l.visto_em ?? null,
    }))
  } catch { return [] }
}

/** Uma linha por cliente: quanto operou, quanto ganhou ou perdeu, quanto rendeu. */
export async function relatorioClientes(
  sessao: SessaoTeeds, dias = 30, incluirDemo = true,
): Promise<LinhaRelatorioCliente[]> {
  try {
    const linhas = await rest<any[]>('/rpc/teeds_relatorio_clientes', sessao.token, {
      method: 'POST', body: JSON.stringify({ p_dias: dias, p_incluir_demo: incluirDemo, p_marca: marcaAdmin() }),
    })
    return (linhas ?? []).map((l) => ({
      userId: l.user_id, nome: textoLegivel(l.nome), email: l.email,
      contas: Number(l.contas), contasReais: Number(l.contas_reais),
      operacoes: Number(l.operacoes), entradas: Number(l.entradas),
      pagamentos: Number(l.pagamentos), resultado: Number(l.resultado),
      comissaoCalculada: Number(l.comissao_calculada),
      comissaoReal: Number(l.comissao_real ?? 0),
      diasComDados: Number(l.dias_com_dados ?? 0),
      diasSemResultado: Number(l.dias_sem_resultado ?? 0),
      operacoesRobos: Number(l.operacoes_robos), resultadoRobos: Number(l.resultado_robos),
      markupRobos: Number(l.markup_robos),
      ultimoDia: l.ultimo_dia ?? null, vistoEm: l.visto_em ?? null,
    }))
  } catch { return [] }
}

/** O extrato de operações de um cliente (o admin vê de qualquer um). */
export async function operacoesDoCliente(
  sessao: SessaoTeeds, userId: string, janela: JanelaDeDias,
): Promise<OperacaoRoboRegistro[]> {
  try {
    const linhas = await rest<any[]>('/rpc/teeds_operacoes_cliente_periodo', sessao.token, {
      method: 'POST', body: JSON.stringify({ p_user_id: userId, p_de: janela.de, p_ate: janela.ate, p_marca: marcaAdmin() }),
    })
    return (linhas ?? []).map((l) => ({
      contractId: Number(l.contract_id), userId, contaId: l.conta_id,
      roboId: l.robo_id, roboNome: l.robo_nome, ativo: l.ativo,
      tipoContrato: l.tipo_contrato, moeda: 'USD', demo: Boolean(l.demo),
      entrada: Number(l.entrada), pagamento: Number(l.pagamento),
      resultado: Number(l.resultado), markup: Number(l.markup),
      markupDeriv: l.markup_deriv === null || l.markup_deriv === undefined ? null : Number(l.markup_deriv),
      ganhou: Boolean(l.ganhou), executadaEm: l.executada_em,
    }))
  } catch { return [] }
}

/**
 * A comissão dos robôs, ao vivo.
 *
 * Sai direto das operações que o servidor grava a cada liquidação, então
 * nunca atrasa e nunca depende de alguém abrir tela nenhuma. Em troca,
 * enxerga só robô: quem quiser o total, incluindo operação manual, usa
 * `listarComissoes`.
 */
export async function comissaoDosRobos(sessao: SessaoTeeds, dias = 30): Promise<ComissaoDia[]> {
  try { return await lerComissaoDosRobos(sessao, dias) } catch { return [] }
}

/**
 * O mesmo, mas que ACUSA o erro. Para a receita dos Insights: numa tela de
 * dinheiro, um erro que vira lista vazia aparece como "US$ 0,00" e parece
 * verdade. Quem chama esta decide o que mostrar quando falha.
 */
export async function lerComissaoDosRobos(sessao: SessaoTeeds, dias = 30): Promise<ComissaoDia[]> {
  {
    const linhas = await rest<any[]>('/rpc/teeds_comissao_viva', sessao.token, {
      method: 'POST', body: JSON.stringify({ p_dias: dias, p_marca: marcaAdmin() }),
    })
    return (linhas ?? []).map((l) => ({
      userId: l.user_id, contaId: l.conta_id, marca: String(l.marca ?? marcaAdmin()), dia: l.dia,
      operacoes: Number(l.operacoes), pagamentos: Number(l.pagamentos),
      comissao: Number(l.comissao),
      entradas: Number(l.entradas ?? 0), resultado: Number(l.resultado ?? 0),
      moeda: l.moeda, demo: Boolean(l.demo),
      atualizadoEm: l.atualizado_em ?? null,
    }))
  }
}

export interface DiaConferencia {
  dia: string
  /** O que a Teeds calculou (3% do pagamento, cliente a cliente). */
  calculada: number
  /** O que a Deriv registrou de fato, no app inteiro. */
  oficial: number
  diferenca: number
  diferencaPct: number | null
  operacoes: number
  contratosDeriv: number
  clientes: number
  /**
   * Naquele dia só houve operação em conta de demonstração.
   *
   * Demo não gera markup: o lado oficial fica zerado e está certo. Sem esta
   * marca, a tela acusaria uma diferença de 100% num dia em que não havia
   * nada a conferir.
   */
  soDemo: boolean
}

/** Os dois números lado a lado, dia a dia. Só conta real. */
export async function conferenciaComissao(sessao: SessaoTeeds, janela: JanelaDeDias): Promise<DiaConferencia[]> {
  try {
    const linhas = await rest<any[]>('/rpc/teeds_comissao_conferencia_periodo', sessao.token, {
      method: 'POST',
      // Na visão da rede a conferência é de todos os nossos apps, não de um.
      body: JSON.stringify({ p_de: janela.de, p_ate: janela.ate, p_marca: marcaAdmin(), p_app_id: vendoARede() ? null : MARCA.appId }),
    })
    return (linhas ?? []).map((l) => ({
      dia: l.dia, calculada: Number(l.calculada), oficial: Number(l.oficial),
      diferenca: Number(l.diferenca),
      diferencaPct: l.diferenca_pct === null ? null : Number(l.diferenca_pct),
      operacoes: Number(l.operacoes), contratosDeriv: Number(l.contratos_deriv),
      clientes: Number(l.clientes),
      soDemo: Boolean(l.so_demo),
    }))
  } catch { return [] }
}

/* ------------------------------------------------- depósitos e saques */

export interface DiaMovimentacao {
  dia: string
  depositos: number; qtdDepositos: number
  saques: number; qtdSaques: number
  clientes: number
}

export interface MovimentacaoRegistro {
  userId: string; nome: string | null; email: string | null
  contaId: string; transacaoId: number
  tipo: 'deposit' | 'withdrawal'
  valor: number; moeda: string
  saldoDepois: number | null; descricao: string | null
  ocorridaEm: string
}

export interface ColetaExtrato {
  contaId: string; userId: string; nome: string | null; email: string | null
  ultimaTentativaEm: string; ultimoSucessoEm: string | null
  ultimaMovimentacaoEm: string | null; ultimoErro: string | null
  movimentacoes: number
}

/** Quanto entrou e quanto saiu por dia (UTC), só conta real. Agregado no banco. */
export async function movimentacoesDiarias(sessao: SessaoTeeds, dias = 30): Promise<DiaMovimentacao[]> {
  try {
    const linhas = await rest<any[]>('/rpc/teeds_movimentacoes_diarias', sessao.token, {
      method: 'POST', body: JSON.stringify({ p_dias: dias, p_marca: marcaAdmin() }),
    })
    return (linhas ?? []).map((l) => ({
      dia: l.dia,
      depositos: Number(l.depositos), qtdDepositos: Number(l.qtd_depositos),
      saques: Number(l.saques), qtdSaques: Number(l.qtd_saques),
      clientes: Number(l.clientes),
    }))
  } catch { return [] }
}

/** As movimentações uma a uma, com o nome do cliente, da mais recente para a mais antiga. */
export async function movimentacoesRecentes(sessao: SessaoTeeds, dias = 30, limite = 500): Promise<MovimentacaoRegistro[]> {
  try {
    const linhas = await rest<any[]>('/rpc/teeds_movimentacoes_recentes', sessao.token, {
      method: 'POST', body: JSON.stringify({ p_dias: dias, p_marca: marcaAdmin(), p_limite: limite }),
    })
    return (linhas ?? []).map((l) => ({
      userId: l.user_id, nome: textoLegivel(l.nome), email: l.email,
      contaId: l.conta_id, transacaoId: Number(l.transacao_id),
      tipo: l.tipo === 'withdrawal' ? 'withdrawal' : 'deposit',
      valor: Number(l.valor), moeda: l.moeda ?? 'USD',
      saldoDepois: l.saldo_depois === null || l.saldo_depois === undefined ? null : Number(l.saldo_depois),
      descricao: l.descricao ?? null,
      ocorridaEm: l.ocorrida_em,
    }))
  } catch { return [] }
}

/** Uma movimentação do período, com o cliente e o parceiro dele (10/11/2026). */
export interface MovimentacaoDoPeriodo extends MovimentacaoRegistro {
  parceiro: string | null; parceiroNome: string | null
}

/**
 * Todas as movimentações de conta real entre `inicio` e `fim` (dias de Brasília, AAAA-MM-DD),
 * da mais recente para a mais antiga. A tela filtra, ordena e agrupa por dia e por
 * cliente a partir desta lista. O banco aplica o escopo: o admin do parceiro só
 * recebe os clientes dele. Diferente das outras leituras daqui, a falha SOBE:
 * a tela mostra "não conseguimos ler" em vez de um vazio que parece verdade.
 */
export async function movimentacoesDoPeriodo(sessao: SessaoTeeds, inicio: string, fim: string, limite = 5000): Promise<MovimentacaoDoPeriodo[]> {
  const linhas = await rest<any[]>('/rpc/teeds_movimentacoes_periodo', sessao.token, {
    method: 'POST', body: JSON.stringify({ p_marca: marcaAdmin(), p_inicio: inicio, p_fim: fim, p_limite: limite, p_fuso: 'America/Sao_Paulo' }),
  })
  return (linhas ?? []).map((l) => ({
    userId: l.user_id, nome: textoLegivel(l.nome), email: l.email,
    parceiro: l.parceiro ?? null, parceiroNome: l.parceiro_nome ?? null,
    contaId: l.conta_id, transacaoId: Number(l.transacao_id),
    tipo: l.tipo === 'withdrawal' ? 'withdrawal' : 'deposit',
    valor: Number(l.valor), moeda: l.moeda ?? 'USD',
    saldoDepois: l.saldo_depois === null || l.saldo_depois === undefined ? null : Number(l.saldo_depois),
    descricao: l.descricao ?? null,
    ocorridaEm: l.ocorrida_em,
  }))
}

/** A coleta está viva? Uma linha por conta real conectada. */
export async function coletasDeExtrato(sessao: SessaoTeeds): Promise<ColetaExtrato[]> {
  try {
    const linhas = await rest<any[]>('/rpc/teeds_extrato_coletas', sessao.token, {
      method: 'POST', body: JSON.stringify({ p_marca: marcaAdmin() }),
    })
    return (linhas ?? []).map((l) => ({
      contaId: l.conta_id, userId: l.user_id, nome: textoLegivel(l.nome), email: l.email,
      ultimaTentativaEm: l.ultima_tentativa_em, ultimoSucessoEm: l.ultimo_sucesso_em ?? null,
      ultimaMovimentacaoEm: l.ultima_movimentacao_em ?? null, ultimoErro: l.ultimo_erro ?? null,
      movimentacoes: Number(l.movimentacoes ?? 0),
    }))
  } catch { return [] }
}

/** O markup de um cliente contado operação por operação (I.A. + manuais, conta real), igual à lista de clientes. */
export interface MarkupDoCliente { total: number; hoje: number; operacoes: number; ia: number; manual: number; ultima: string | null }
export async function markupDoCliente(sessao: SessaoTeeds, userId: string, marca: string): Promise<MarkupDoCliente | null> {
  const r = await rest<any>('/rpc/teeds_markup_do_cliente', sessao.token, {
    method: 'POST', body: JSON.stringify({ p_marca: marca, p_user_id: userId }),
  })
  if (!r) return null
  return { total: Number(r.total ?? 0), hoje: Number(r.hoje ?? 0), operacoes: Number(r.operacoes ?? 0), ia: Number(r.ia ?? 0), manual: Number(r.manual ?? 0), ultima: r.ultima ?? null }
}

/* ------------------------------------------------------- a ficha completa */

export interface FichaCliente {
  cliente: {
    userId: string; nome: string | null; email: string | null; telefone: string | null; cpf: string | null
    marca: string; planoId: string | null; situacao: string
    criadoEm: string; vistoEm: string | null
    acessoInicio: string | null; acessoExpiraEm: string | null
    totalAcessos: number; tempoTotalSegundos: number
    sessaoAtual: string | null; sessaoAtualSegundos: number
    fusoHorario: string | null; idioma: string | null; observacoes: string | null
    /** 'AAAA-MM-DD' e de onde veio (17/11/2026) */
    nascimento: string | null; nascimentoFonte: 'cliente' | 'deriv' | null
  }
  cadastro: { status: string; pedidoEm: string; decididoEm: string | null; recadastro: boolean; emailCadastroEm: string | null; emailAprovacaoEm: string | null } | null
  produtos: Array<{ produtoId: string; ativo: boolean; concedidoEm: string; expiraEm: string | null; origem: string | null }>
  contas: Array<{ contaId: string; tipo: string; moeda: string; saldo: number; conectadaEm: string | null; vistaEm: string | null; extratoEm: string | null }>
  autorizacao: { expiraEm: string | null; atualizadoEm: string | null } | null
  acessos: {
    dias: Array<{ dia: string; acessos: number; segundos: number; dispositivo: string | null; fuso: string | null }>
    primeiroDia: string | null; diasComAcesso: number
    porDispositivo: Array<{ dispositivo: string; acessos: number; segundos: number }>
  }
  aulas: Array<{ aulaId: string; aberturas: number; segundos: number; posicaoMax: number; concluida: boolean; primeiraVez: string | null; ultimaVez: string | null }>
  robos: {
    porRobo: Array<{ roboId: string; roboNome: string | null; sessoes: number; operacoes: number; ganhas: number; perdidas: number; resultado: number; ultimaVez: string | null; sessoesDemo: number; markupReal: number }>
    ultimas: Array<{ roboNome: string | null; roboId: string; demo: boolean; moeda: string | null; situacao: string; operacoes: number; ganhas: number; perdidas: number; resultado: number; entradaInicial: number | null; stopLoss: number | null; takeProfit: number | null; motivoDaParada: string | null; criadaEm: string; encerradaEm: string | null; contaId: string | null }>
  }
  operacoes: {
    resumo: { total: number; ganhas: number; entradas: number; resultado: number; markup: number; reais: number; entradasReais: number; resultadoReal: number; markupReal: number; primeira: string | null; ultima: string | null }
    porAtivo: Array<{ ativo: string | null; operacoes: number; ganhas: number; resultado: number; markup: number }>
    porHora: Array<{ hora: number; operacoes: number }>
    ultimas: Array<{ roboNome: string | null; ativo: string | null; tipoContrato: string | null; demo: boolean; moeda: string | null; entrada: number; pagamento: number; resultado: number; markup: number; ganhou: boolean; digitoEntrada: number | null; digitoSaida: number | null; executadaEm: string; contaId: string | null }>
  }
  markup: {
    resumo: { comissao: number; comissaoReal: number; operacoes: number; entradas: number; pagamentos: number; resultado: number; primeiroDia: string | null; ultimoDia: string | null }
    porDia: Array<{ dia: string; operacoes: number; comissao: number; entradas: number; resultado: number; soDemo: boolean }>
    porConta: Array<{ contaId: string; demo: boolean; moeda: string | null; operacoes: number; comissao: number; resultado: number }>
    porOrigem: Array<{ origem: string; operacoes: number; entradas: number; resultado: number; markup: number; demo: boolean; nosso: boolean; apps: string[] }>
  }
  extrato: {
    resumo: { depositos: number; saques: number; lancamentos: number; primeiro: string | null; ultimo: string | null }
    lancamentos: Array<{ contaId: string; tipo: string | null; valor: number; moeda: string | null; saldoDepois: number | null; descricao: string | null; ocorridaEm: string; demo: boolean }>
  }
  assistente: { mensagens: number; dias: number; ultimoDia: string | null } | null
  emails: {
    enviados: number; entregues: number; abertos: number; clicados: number; voltaram: number
    ultimoEnvio: string | null; ultimaAbertura: string | null; descadastrado: boolean
    mensagens: Array<{
      campanha: string; enviadoEm: string; erro: string | null
      situacao: string; aberturas: number; cliques: number; primeiraAbertura: string | null
      eventos: Array<{ tipo: string; quando: string }>
    }>
  } | null
}

/**
 * Tudo o que a casa sabe sobre uma pessoa, numa consulta só.
 *
 * Vem inteiro de propósito: quinze consultas separadas seriam quinze estados
 * de carregamento e quinze jeitos de a ficha ficar pela metade. Devolve null
 * para quem não é admin da marca dela — a função no banco é que decide.
 */
export async function lerFichaCliente(sessao: SessaoTeeds, userId: string): Promise<FichaCliente | null> {
  const r = await rest<any>('/rpc/teeds_cliente_ficha', sessao.token, {
    method: 'POST',
    body: JSON.stringify({ p_marca: marcaAdmin(), p_user_id: userId }),
  })
  if (!r?.cliente) return null
  const n = (v: unknown) => Number(v ?? 0)
  const c = r.cliente
  const lista = (v: unknown): any[] => Array.isArray(v) ? v : []
  return {
    cliente: {
      userId: c.user_id, nome: c.nome, email: c.email, telefone: c.telefone, cpf: c.cpf,
      marca: c.marca, planoId: c.plano_id, situacao: c.situacao,
      criadoEm: c.criado_em, vistoEm: c.visto_em,
      acessoInicio: c.acesso_inicio, acessoExpiraEm: c.acesso_expira_em,
      totalAcessos: n(c.total_acessos), tempoTotalSegundos: n(c.tempo_total_segundos),
      sessaoAtual: c.sessao_atual, sessaoAtualSegundos: n(c.sessao_atual_segundos),
      fusoHorario: c.fuso_horario, idioma: c.idioma, observacoes: c.observacoes,
      nascimento: c.data_nascimento ? String(c.data_nascimento).slice(0, 10) : null,
      nascimentoFonte: c.nascimento_fonte === 'deriv' || c.nascimento_fonte === 'cliente' ? c.nascimento_fonte : null,
    },
    cadastro: r.cadastro ? {
      status: r.cadastro.status, pedidoEm: r.cadastro.pedido_em, decididoEm: r.cadastro.decidido_em,
      recadastro: Boolean(r.cadastro.recadastro),
      emailCadastroEm: r.cadastro.email_cadastro_em, emailAprovacaoEm: r.cadastro.email_aprovacao_em,
    } : null,
    produtos: lista(r.produtos).map((x) => ({ produtoId: x.produto_id, ativo: Boolean(x.ativo), concedidoEm: x.concedido_em, expiraEm: x.expira_em, origem: x.origem })),
    contas: lista(r.contas).map((x) => ({ contaId: x.conta_id, tipo: x.tipo, moeda: x.moeda, saldo: n(x.saldo), conectadaEm: x.conectada_em, vistaEm: x.vista_em, extratoEm: x.extrato_em })),
    autorizacao: r.autorizacao ? { expiraEm: r.autorizacao.expira_em, atualizadoEm: r.autorizacao.atualizado_em } : null,
    acessos: {
      dias: lista(r.acessos?.dias).map((x) => ({ dia: x.dia, acessos: n(x.acessos), segundos: n(x.segundos), dispositivo: x.dispositivo, fuso: x.fuso })),
      primeiroDia: r.acessos?.primeiro_dia ?? null,
      diasComAcesso: n(r.acessos?.dias_com_acesso),
      porDispositivo: lista(r.acessos?.por_dispositivo).map((x) => ({ dispositivo: x.dispositivo, acessos: n(x.acessos), segundos: n(x.segundos) })),
    },
    aulas: lista(r.aulas).map((x) => ({ aulaId: x.aula_id, aberturas: n(x.aberturas), segundos: n(x.segundos), posicaoMax: n(x.posicao_max), concluida: Boolean(x.concluida), primeiraVez: x.primeira_vez, ultimaVez: x.ultima_vez })),
    robos: {
      porRobo: lista(r.robos?.por_robo).map((x) => ({ roboId: x.robo_id, roboNome: x.robo_nome, sessoes: n(x.sessoes), operacoes: n(x.operacoes), ganhas: n(x.ganhas), perdidas: n(x.perdidas), resultado: n(x.resultado), ultimaVez: x.ultima_vez, sessoesDemo: n(x.sessoes_demo), markupReal: n(x.markup_real) })),
      ultimas: lista(r.robos?.ultimas).map((x) => ({ roboNome: x.robo_nome, roboId: x.robo_id, demo: Boolean(x.demo), moeda: x.moeda, situacao: x.situacao, operacoes: n(x.operacoes), ganhas: n(x.ganhas), perdidas: n(x.perdidas), resultado: n(x.resultado), entradaInicial: x.entrada_inicial === null ? null : n(x.entrada_inicial), stopLoss: x.stop_loss === null ? null : n(x.stop_loss), takeProfit: x.take_profit === null ? null : n(x.take_profit), motivoDaParada: x.motivo_da_parada, criadaEm: x.criada_em, encerradaEm: x.encerrada_em, contaId: x.conta_id })),
    },
    operacoes: {
      resumo: {
        total: n(r.operacoes?.resumo?.total), ganhas: n(r.operacoes?.resumo?.ganhas),
        entradas: n(r.operacoes?.resumo?.entradas), resultado: n(r.operacoes?.resumo?.resultado),
        markup: n(r.operacoes?.resumo?.markup), reais: n(r.operacoes?.resumo?.reais),
        entradasReais: n(r.operacoes?.resumo?.entradas_reais),
        resultadoReal: n(r.operacoes?.resumo?.resultado_real), markupReal: n(r.operacoes?.resumo?.markup_real),
        primeira: r.operacoes?.resumo?.primeira ?? null, ultima: r.operacoes?.resumo?.ultima ?? null,
      },
      porAtivo: lista(r.operacoes?.por_ativo).map((x) => ({ ativo: x.ativo, operacoes: n(x.operacoes), ganhas: n(x.ganhas), resultado: n(x.resultado), markup: n(x.markup) })),
      porHora: lista(r.operacoes?.por_hora).map((x) => ({ hora: n(x.hora), operacoes: n(x.operacoes) })),
      ultimas: lista(r.operacoes?.ultimas).map((x) => ({ roboNome: x.robo_nome, ativo: x.ativo, tipoContrato: x.tipo_contrato, demo: Boolean(x.demo), moeda: x.moeda, entrada: n(x.entrada), pagamento: n(x.pagamento), resultado: n(x.resultado), markup: n(x.markup), ganhou: Boolean(x.ganhou), digitoEntrada: x.digito_entrada === null ? null : n(x.digito_entrada), digitoSaida: x.digito_saida === null ? null : n(x.digito_saida), executadaEm: x.executada_em, contaId: x.conta_id })),
    },
    markup: {
      resumo: {
        comissao: n(r.markup?.resumo?.comissao), comissaoReal: n(r.markup?.resumo?.comissao_real),
        operacoes: n(r.markup?.resumo?.operacoes), entradas: n(r.markup?.resumo?.entradas),
        pagamentos: n(r.markup?.resumo?.pagamentos), resultado: n(r.markup?.resumo?.resultado),
        primeiroDia: r.markup?.resumo?.primeiro_dia ?? null, ultimoDia: r.markup?.resumo?.ultimo_dia ?? null,
      },
      porDia: lista(r.markup?.por_dia).map((x) => ({ dia: x.dia, operacoes: n(x.operacoes), comissao: n(x.comissao), entradas: n(x.entradas), resultado: n(x.resultado), soDemo: Boolean(x.so_demo) })),
      porConta: lista(r.markup?.por_conta).map((x) => ({ contaId: x.conta_id, demo: Boolean(x.demo), moeda: x.moeda, operacoes: n(x.operacoes), comissao: n(x.comissao), resultado: n(x.resultado) })),
      porOrigem: lista(r.markup?.por_origem).map((x) => ({ origem: x.origem, operacoes: n(x.operacoes), entradas: n(x.entradas), resultado: n(x.resultado), markup: n(x.markup), demo: Boolean(x.demo), nosso: Boolean(x.nosso), apps: Array.isArray(x.apps) ? x.apps : [] })),
    },
    extrato: {
      resumo: {
        depositos: n(r.extrato?.resumo?.depositos), saques: n(r.extrato?.resumo?.saques),
        lancamentos: n(r.extrato?.resumo?.lancamentos),
        primeiro: r.extrato?.resumo?.primeiro ?? null, ultimo: r.extrato?.resumo?.ultimo ?? null,
      },
      lancamentos: lista(r.extrato?.lancamentos).map((x) => ({ contaId: x.conta_id, tipo: x.tipo, valor: n(x.valor), moeda: x.moeda, saldoDepois: x.saldo_depois === null ? null : n(x.saldo_depois), descricao: x.descricao, ocorridaEm: x.ocorrida_em, demo: Boolean(x.demo) })),
    },
    assistente: r.assistente ? { mensagens: n(r.assistente.mensagens), dias: n(r.assistente.dias), ultimoDia: r.assistente.ultimo_dia } : null,
    emails: r.emails ? {
      enviados: n(r.emails.enviados), entregues: n(r.emails.entregues), abertos: n(r.emails.abertos),
      clicados: n(r.emails.clicados), voltaram: n(r.emails.voltaram),
      ultimoEnvio: r.emails.ultimo_envio, ultimaAbertura: r.emails.ultima_abertura,
      descadastrado: Boolean(r.emails.descadastrado),
      mensagens: lista(r.emails.mensagens).map((x) => ({
        campanha: x.campanha, enviadoEm: x.enviado_em, erro: x.erro, situacao: x.situacao,
        aberturas: n(x.aberturas), cliques: n(x.cliques), primeiraAbertura: x.primeira_abertura,
        eventos: lista(x.eventos).map((e) => ({ tipo: e.tipo, quando: e.quando })),
      })),
    } : null,
  }
}

/* ------------------------------------------------- o rastro de navegação */

export interface RastroCliente {
  regiao: { cidade: string | null; estado: string | null; pais: string | null; lidaEm: string | null }
  paginas: Array<{ pagina: string; visitas: number; segundos: number; ultimaEm: string }>
  cliques: Array<{ alvo: string; pagina: string; vezes: number; ultimaEm: string }>
  porDia: Array<{ dia: string; segundos: number; visitas: number; cliques: number }>
  desde: string | null
}

/**
 * Por onde esta pessoa andou: telas, tempo em cada uma e botões clicados.
 *
 * Fora da ficha principal de propósito. A ficha já é uma consulta pesada, e
 * o rastro só interessa a quem abriu a aba de comportamento — carregar junto
 * seria pagar por um dado que quase sempre ninguém olha.
 */
export async function lerRastroCliente(sessao: SessaoTeeds, userId: string): Promise<RastroCliente | null> {
  const r = await rest<any>('/rpc/teeds_cliente_rastro', sessao.token, {
    method: 'POST',
    body: JSON.stringify({ p_marca: marcaAdmin(), p_user_id: userId }),
  })
  if (!r) return null
  const n = (v: unknown) => Number(v ?? 0)
  const lista = (v: unknown): any[] => Array.isArray(v) ? v : []
  return {
    regiao: {
      cidade: r.regiao?.cidade ?? null, estado: r.regiao?.estado ?? null,
      pais: r.regiao?.pais ?? null, lidaEm: r.regiao?.lida_em ?? null,
    },
    paginas: lista(r.paginas).map((x) => ({ pagina: x.pagina, visitas: n(x.visitas), segundos: n(x.segundos), ultimaEm: x.ultima_em })),
    cliques: lista(r.cliques).map((x) => ({ alvo: x.alvo, pagina: x.pagina, vezes: n(x.vezes), ultimaEm: x.ultima_em })),
    porDia: lista(r.por_dia).map((x) => ({ dia: x.dia, segundos: n(x.segundos), visitas: n(x.visitas), cliques: n(x.cliques) })),
    desde: r.desde ?? null,
  }
}

/**
 * 09/12/2026: a marcação do cliente que entrou pelo atendimento no WhatsApp (wpp_marcacoes):
 * campanha, conjunto e anúncio de onde ele veio, o depósito que o print aprovado mostrava
 * (em dólar) e a data de ativação. Congelada no primeiro valor; quem não veio pelo WhatsApp não tem.
 */
export interface MarcacaoDoCliente {
  campanha: string | null; conjunto: string | null; anuncio: string | null
  primeiraMsgEm: string | null; ativadoEm: string | null; contaNova: boolean | null
  depositoUsd: number | null; depositoValor: number | null; depositoMoeda: string | null
  depositoTipo: string | null; depositoEm: string | null
}
export async function lerMarcacaoDoCliente(sessao: SessaoTeeds, userId: string): Promise<MarcacaoDoCliente | null> {
  const r = await rest<any>('/rpc/teeds_marcacao_do_cliente', sessao.token, { method: 'POST', body: JSON.stringify({ p_user_id: userId }) })
  if (!r) return null
  const num = (v: unknown) => (v == null || v === '' ? null : Number(v))
  return {
    campanha: r.campanha ?? null, conjunto: r.conjunto ?? null, anuncio: r.anuncio ?? null,
    primeiraMsgEm: r.primeira_msg_em ?? null, ativadoEm: r.ativado_em ?? null, contaNova: r.conta_nova ?? null,
    depositoUsd: num(r.deposito_usd), depositoValor: num(r.deposito_valor), depositoMoeda: r.deposito_moeda ?? null,
    depositoTipo: r.deposito_tipo ?? null, depositoEm: r.deposito_em ?? null,
  }
}
