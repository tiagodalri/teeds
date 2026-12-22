/**
 * Administração › Anúncios (02/11/2026): os números da Meta (função meta-ads) e o funil do
 * nosso banco (teeds_meta_funil), lado a lado. Ver supabase/migracoes/20261102250000_painel_de_anuncios.sql.
 */
import { MARCA } from '../../marca'
import { SUPABASE } from './config'
import type { SessaoTeeds } from './conta'

export interface Metricas {
  gasto: number; impressoes: number; alcance: number; frequencia: number; cliques: number; cliquesLink: number
  ctrLink: number; ctr: number; cpcLink: number; cpm: number; lpv: number; viewContent: number; leads: number; cadastros: number
  eventosProprios: number; engajamento: number; reacoes: number; comentarios: number; compartilhamentos: number; salvos: number
  video3s: number; videoPlay: number; thruplay: number; p25: number; p50: number; p75: number; p95: number; p100: number
  /** 22/12/2026: Compra na Meta = o 1º depósito (FTD). */
  compras?: number
}
/**
 * O resultado que o item otimiza na Meta (22/12/2026): 'compra' = depósito; sem nada = o do parceiro (contato no /v,
 * cadastro no /n); 'misto' = campanha com conjuntos dos dois tipos, que não se somam.
 */
export type TipoDeResultado = 'compra' | 'misto'
export type Ranking = '' | 'acima' | 'media' | 'abaixo10' | 'abaixo20' | 'abaixo35'
export interface Campanha { id: string; nome: string; status: string; ligado?: boolean; objetivo: string; orcDia: number; orcTotal: number; inicio: string | null; fim: string | null; lance: string | null; resultado?: TipoDeResultado; m: Metricas }
/**
 * 09/11/2026: a segmentação do conjunto em partes (função meta-ads, alvo()). `advantage`: o público Advantage+
 * ligado (idade sugerida, públicos e interesses viram sugestão; local, idade mínima e exclusões continuam valendo).
 */
export interface Alvo {
  locais: string[]; tiposDeLocal: string[]; locaisFora: string[]; idade: [number, number]; sugestaoIdade: [number, number] | null
  generos: 'todos' | 'homens' | 'mulheres'; advantage: boolean
  incluidos: Array<{ id: string; nome: string }>; excluidos: Array<{ id: string; nome: string }>
  interesses: Array<{ tipo: string; nome: string }>; exclusoes: Array<{ tipo: string; nome: string }>
  plataformas: string[] | null; posicoes: string[]; aparelhos: string[]; sistemas: string[]; modelos: string[]; idiomas: number; soWifi: boolean
}
/** `ligado`: o botão do próprio item (status), que o Gerenciador mostra no Off/On; `status` é a entrega (effective_status). */
export interface Conjunto { id: string; nome: string; status: string; ligado?: boolean; campanhaId: string; orcDia: number; orcTotal: number; inicio?: string | null; fim?: string | null; otimizacao: string; publico: string; alvo?: Alvo | null; resultado?: TipoDeResultado; m: Metricas }
export interface QuebraDoConjunto { tipo: 'idade' | 'posicao'; conjunto: string; chave: string; gasto: number; impressoes: number; cliquesLink: number; cadastros: number }
export interface Anuncio {
  id: string; nome: string; status: string; ligado?: boolean; campanhaId: string; conjuntoId: string; criadoEm: string
  /** 08/11/2026: o começo do conjunto do anúncio (vem da lista de conjuntos), para a coluna Início */
  inicioConjunto?: string | null
  criativo: { miniatura: string | null; imagem: string | null; titulo: string; texto: string; tipo: 'video' | 'imagem' | 'carrossel'; cta: string; marcacoes: string | null }
  ranking: { qualidade: Ranking; engajamento: Ranking; conversao: Ranking }
  resultado?: TipoDeResultado
  m: Metricas
}
export type Quebra = Metricas & Record<string, string | number>
export interface PainelDaMeta {
  conta: { id: string; nome: string; moeda: string; status: number; gastoTotal: number; saldo: number; limite: number; fuso: string; motivo: number }
  periodo: { de: string; ate: string }
  total: Metricas
  porDia: Array<Metricas & { dia: string }>
  campanhas: Campanha[]; conjuntos: Conjunto[]; anuncios: Anuncio[]
  quebras: { idadeGenero: Quebra[]; posicionamento: Quebra[]; aparelho: Quebra[]; regiao: Quebra[]; porConjunto?: QuebraDoConjunto[] }
  pixel: { id: string; eventos: Array<{ nome: string; total: number }>; porDia: Array<{ dia: string; ev: Record<string, number> }>; desde: string } | { id: string; erro: string }
  avisos: string[]; em: string; chaveEm?: string; doCache?: boolean
  /** Números trazidos pela ponte (a tarefa do Claude com a integração Meta Ads), sem chave própria. */
  ponte?: { em: string }
}
export type RespostaDaMeta = PainelDaMeta | { semChave: true } | { chaveInvalida: true; erro: string }
export interface DetalheDoAnuncio { porDia: Array<Metricas & { dia: string }>; idadeGenero: Quebra[]; posicionamento: Quebra[] }
/** 08/11/2026: o criativo num posicionamento (prévia da Meta) e o vídeo, quando a chave alcança o arquivo. Um pedido por formato. */
export interface PreviaDoFormato { formato: string; nome: string; src: string; largura: number; altura: number }
export interface VideoDoAnuncio { url: string; capa: string | null; duracao: number }
export type RespostaDaPrevia = { previa: PreviaDoFormato | null } | { video: VideoDoAnuncio | null } | { semChave: true } | { chaveInvalida: true; erro: string }

interface Etapas { cadastros: number; questionario: number; contas: number; notificacoes: number; live: number; liberados: number }
export interface FunilDoBanco {
  total: Etapas; anuncio: Etapas
  porAnuncio: Array<{ id: string; cadastros: number; questionario: number; notificacoes: number; live: number; liberados: number }>
  porDia: Array<{ dia: string; cadastros: number; deAnuncio: number }>
  porOrigem: Array<{ origem: string; cadastros: number }>
  /** 05/11/2026: só os cadastros que NÃO vieram de anúncio, por origem; e os de anúncio sem o número do anúncio. */
  foraPorOrigem?: Array<{ origem: string; cadastros: number }>
  anuncioSemNumero?: number
  servidor: { enviados: number; semChave: number; erros: number }
  /** Passos da página antes do cadastro (parceiro_toques e funil_passos). */
  passos?: { visitas: number; formulario: number; clicou: number; comecou: number }
  /** Os mesmos passos só de quem veio dos anúncios (Central de rastreio, desde 04/11/2026). */
  passosAnuncio?: { visitas: number; formulario: number; clicou: number; comecou: number }
}

async function funcao<T>(sessao: SessaoTeeds, corpo: Record<string, unknown>): Promise<T> {
  const r = await fetch(`${SUPABASE.url}/functions/v1/meta-ads`, {
    method: 'POST', headers: { apikey: SUPABASE.anonKey, Authorization: `Bearer ${sessao.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ marca: MARCA.id, ...corpo }),
  })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(String(d?.erro || `Não consegui falar com a Meta agora (${r.status}).`))
  return d as T
}
async function rpc<T>(sessao: SessaoTeeds, nome: string, corpo: unknown): Promise<T> {
  const r = await fetch(`${SUPABASE.url}/rest/v1/rpc/${nome}`, {
    method: 'POST', headers: { apikey: SUPABASE.anonKey, Authorization: `Bearer ${sessao.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  })
  if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(String(e?.message || `Não consegui falar com o banco agora (${r.status}).`)) }
  // salvar e copiar a chave não devolvem nada (corpo vazio): não é erro
  const texto = await r.text()
  return (texto ? JSON.parse(texto) : null) as T
}

/** O que a tela usa; o laboratório troca por números de exemplo. */
export interface ApiAnuncios {
  painel: (sessao: SessaoTeeds, parceiro: string, de: string, ate: string, forcar?: boolean) => Promise<RespostaDaMeta>
  resumo: (sessao: SessaoTeeds, parceiro: string, de: string, ate: string) => Promise<{ total: Metricas; em: string } | { semChave: true } | { chaveInvalida: true; erro: string }>
  anuncio: (sessao: SessaoTeeds, parceiro: string, id: string, de: string, ate: string) => Promise<DetalheDoAnuncio>
  /** formato: INSTAGRAM_STORY, INSTAGRAM_REELS... ou 'video' */
  previa: (sessao: SessaoTeeds, parceiro: string, id: string, formato: string) => Promise<RespostaDaPrevia>
  funil: (sessao: SessaoTeeds, parceiro: string, de: string, ate: string) => Promise<FunilDoBanco>
  salvarChave: (sessao: SessaoTeeds, parceiro: string, chave: string) => Promise<unknown>
  /** copia, no servidor, a chave de um parceiro para outro do mesmo gerenciador de negócios */
  copiarChave: (sessao: SessaoTeeds, de: string, para: string) => Promise<unknown>
  horarios: (sessao: SessaoTeeds, parceiro: string, de: string, ate: string) => Promise<Horarios>
  /** as contas (com pixels) e páginas que a chave guardada enxerga */
  descobrir: (sessao: SessaoTeeds, parceiro: string) => Promise<Descoberta | { semChave: true } | { chaveInvalida: true; erro: string }>
  /** a conta, o pixel e a página que o parceiro passa a usar no painel, no Estúdio e no pixel do servidor */
  escolher: (sessao: SessaoTeeds, parceiro: string, conta: string, pixel: string, pagina: string | null) => Promise<unknown>
  /** 08/11/2026: situação de pagamento da conta e as cobranças dos últimos 30 dias */
  cobranca?: (sessao: SessaoTeeds, parceiro: string) => Promise<RespostaDaCobranca>
}
/**
 * 08/11/2026: a cobrança da conta de anúncios (função meta-ads, acao 'cobranca'). `status` é o account_status
 * da Meta: 1 ativa, 2 desativada, 3 pagamento em atraso, 7 em análise, 8 acerto pendente, 9 carência,
 * 100 fechando, 101 fechada. `naoCobrado` é o gasto que a Meta ainda vai cobrar no cartão.
 */
export interface EventoDeCobranca { tipo: 'cobrada' | 'recusada' | 'estorno' | 'contestada' | 'situacao'; em: string; valor: number | null; de: number | null; para: number | null }
export interface Cobranca {
  conta: { status: number; motivo: number; moeda: string; naoCobrado: number; gastoTotal: number; limite: number; prePago: boolean; cartao: string | null }
  eventos: EventoDeCobranca[]
  /** false: a Meta não deu o histórico (falta permissão); a situação e o saldo continuam valendo */
  historico: boolean
  link: string
  em: string
}
export type RespostaDaCobranca = Cobranca | { semChave: true } | { escolherConta: true } | { chaveInvalida: true; erro: string }
export interface Descoberta {
  atual: { conta: string; pixel: string; pagina: string | null }
  contas: Array<{ id: string; nome: string; status: number; moeda: string; negocio: string; pixels: Array<{ id: string; nome: string }> }>
  paginas: Array<{ id: string; nome: string; instagram: { id: string; usuario: string } | null }>
}
export interface Horarios { porHora: Array<{ hora: number; cadastros: number; deAnuncio: number }>; porSemana: Array<{ dia: number; cadastros: number; deAnuncio: number }> }
export const API_DO_BANCO: ApiAnuncios = {
  painel: (s, parceiro, de, ate, forcar) => funcao(s, { acao: 'painel', parceiro, de, ate, forcar: !!forcar }),
  resumo: (s, parceiro, de, ate) => funcao(s, { acao: 'resumo', parceiro, de, ate }),
  anuncio: (s, parceiro, id, de, ate) => funcao(s, { acao: 'anuncio', parceiro, id, de, ate }),
  previa: (s, parceiro, id, formato) => funcao(s, { acao: 'previa', parceiro, id, formato }),
  funil: (s, parceiro, de, ate) => rpc(s, 'teeds_meta_funil', { p_marca: MARCA.id, p_parceiro: parceiro, p_de: de, p_ate: ate }),
  salvarChave: (s, parceiro, chave) => rpc(s, 'teeds_meta_ads_chave_salvar', { p_marca: MARCA.id, p_parceiro: parceiro, p_chave: chave }),
  copiarChave: (s, de, para) => rpc(s, 'teeds_meta_ads_chave_copiar', { p_marca: MARCA.id, p_de: de, p_para: para }),
  horarios: (s, parceiro, de, ate) => rpc(s, 'teeds_meta_horarios', { p_marca: MARCA.id, p_parceiro: parceiro, p_de: de, p_ate: ate }),
  descobrir: (s, parceiro) => funcao(s, { acao: 'descobrir', parceiro, de: '2026-01-01', ate: '2026-01-01' }),
  escolher: (s, parceiro, conta, pixel, pagina) => funcao(s, { acao: 'escolher', parceiro, conta, pixel, pagina, de: '2026-01-01', ate: '2026-01-01' }),
  cobranca: (s, parceiro) => funcao(s, { acao: 'cobranca', parceiro }),
}

/**
 * Os parceiros que têm conta de anúncios ligada (o mesmo mapa de supabase/functions/meta-ads).
 * Contas no mesmo gerenciador de negócios (`negocio`) dividem a chave ("Usar a mesma chave").
 * 03/11/2026: o Victor anuncia por um login novo, com uma conta escolhida na tela depois de colar a
 * chave (descobrir/escolher); `contaNome` vazio = ainda não escolhida.
 */
export interface ContaDeAnuncio { codigo: string; nome: string; conta: string; contaNome: string; pixelNome: string; negocio: string }
export const CONTAS_DE_ANUNCIO: Partial<Record<string, ContaDeAnuncio[]>> = {
  globalfly: [
    { codigo: 'n', nome: 'Naor', conta: '977357031377237', contaNome: 'CA - NAOR BEZERRA', pixelNome: 'PIXEL - NAOR BEZERRA OFICIAL', negocio: '1170351821880082' },
    // 08/11/2026: conta nova do Victor, GF Victor, no portfólio Multichapas (login da Melissa), com chave própria;
    // a CA Victor Cordeiro Real (854985874324156, BM Regina Fonseca) saiu
    // 08/12/2026: o /v anuncia pela Conta 10 - BENNZ MOTORS (BM Victor Cordeiro), com o Pixel - Cordeiro VELOC
    { codigo: 'v', nome: 'Victor', conta: '1538069457020766', contaNome: 'Conta 10- BENNZ MOTORS', pixelNome: 'Pixel - Cordeiro VELOC', negocio: '112073783887123' },
  ],
}
