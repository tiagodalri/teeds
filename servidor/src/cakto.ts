/**
 * O aviso de compra da Cakto, que libera os robôs avulsos da GlobalFly sozinho.
 *
 * Gulf (gf-gulf), Phenom (gf-phenom) e o Pack (gf-pack) vendem como ASSINATURA
 * ANUAL na Cakto. Quando o pagamento é confirmado, a Cakto chama este gancho e
 * o acesso é ligado na conta do cliente por 1 ano. Renovação soma mais 1 ano;
 * estorno e chargeback tiram na hora; cancelamento mantém até o fim do ano já
 * pago. Quem decide tudo isso é o banco (teeds_cakto_aplicar).
 *
 * TRÊS TRAVAS, iguais em espírito às da Kiwify:
 *
 *  1. ASSINATURA. A Cakto assina cada aviso. No cabeçalho vem
 *     `X-Cakto-Signature: v1=<HMAC-SHA256>` e `X-Cakto-Timestamp`, com o HMAC
 *     feito sobre `timestamp + "." + corpo cru`, usando o segredo do webhook
 *     (devolvido quando o webhook foi criado). O corpo tem de ser o texto
 *     exato que chegou. Como rede de segurança, o corpo também traz um campo
 *     `secret` que tem de bater com o nosso. Sem nenhuma das duas provas, o
 *     aviso é descartado.
 *
 *  2. O PRODUTO CERTO. A conta da Cakto vende muita coisa. Só os produtos da
 *     GlobalFly viram liberação (os três fixos abaixo e os da tabela
 *     cakto_produtos, como Black e Prestige); qualquer outro é ignorado.
 *
 *  3. REPETIÇÃO. A Cakto reenvia quando não recebe 200. Quem decide se já viu
 *     aquele (pedido, evento) é o banco, na chave primária de compras_cakto.
 *
 * Responde 200 em quase tudo de propósito: um 500 faz a Cakto repetir por
 * horas. O que não deu certo vai para o log e para a tabela.
 */
import { createHmac, timingSafeEqual } from 'node:crypto'

const base = () => (process.env.SUPABASE_URL ?? '').replace(/\/+$/, '')
const segredoBanco = () => process.env.SUPABASE_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || ''

/** O segredo do webhook, copiado quando o webhook foi criado na Cakto. */
export const segredoDoGancho = () => process.env.CAKTO_WEBHOOK_SECRET ?? ''

/**
 * Cada conta da Cakto que vende a GlobalFly tem o seu webhook, e cada webhook o
 * seu segredo (08/11/2026): a do Victor em CAKTO_WEBHOOK_SECRET e a do Naor em
 * CAKTO_WEBHOOK_SECRET_NAOR. O aviso vale se bater com qualquer um deles.
 */
export function segredosDoGancho(): { conta: string; segredo: string }[] {
  return [
    { conta: 'victor', segredo: process.env.CAKTO_WEBHOOK_SECRET ?? '' },
    { conta: 'naor', segredo: process.env.CAKTO_WEBHOOK_SECRET_NAOR ?? '' },
  ].filter((c) => c.segredo)
}

/**
 * De qual conta veio o aviso: a assinatura do cabeçalho ou, na falta dela, o
 * `secret` do corpo tem de bater com o segredo de alguma conta. null = nenhuma.
 */
export function contaDoAviso(corpoCru: string, assinatura: string, timestamp: string, segredoNoCorpo: string | null): string | null {
  for (const c of segredosDoGancho()) {
    if (assinaturaConfere(corpoCru, assinatura, timestamp, c.segredo)) return c.conta
  }
  for (const c of segredosDoGancho()) {
    if (segredoNoCorpo && segredoNoCorpo === c.segredo) return c.conta
  }
  return null
}

/**
 * De qual produto da Cakto é cada robô. Os ids são os UUID dos produtos
 * criados na conta (23/10/2026). Vêm do ambiente para não prender o código a
 * uma conta; sem o ambiente, caem nos ids criados nesta conta.
 */
export function produtoDaCakto(cktId: string | null): string | null {
  if (!cktId) return null
  const mapa: Record<string, string> = {
    [process.env.CAKTO_PROD_GULF || '9df6023b-2178-4439-b33b-fdcea75c7043']: 'gf-gulf',
    [process.env.CAKTO_PROD_PHENOM || '37f88860-92b2-4977-a254-581569618102']: 'gf-phenom',
    [process.env.CAKTO_PROD_PACK || '11f87fd7-08b6-47e6-911b-5f8c6126ce76']: 'gf-pack',
  }
  return mapa[cktId] ?? null
}

/**
 * O mapa acima mais a tabela cakto_produtos do banco (05/11/2026). Produto novo
 * na Cakto (Black, Prestige...) entra só na tabela, sem atualizar o servidor.
 */
export async function produtoDaCaktoNoBanco(cktId: string | null): Promise<string | null> {
  const fixo = produtoDaCakto(cktId)
  if (fixo || !cktId) return fixo
  try {
    const r = await fetch(`${base()}/rest/v1/rpc/teeds_cakto_produto`, {
      method: 'POST',
      signal: AbortSignal.timeout(10_000),
      headers: { apikey: segredoBanco(), Authorization: `Bearer ${segredoBanco()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_cakto_id: cktId }),
    })
    if (!r.ok) return null
    const v = await r.json()
    return typeof v === 'string' && v ? v : null
  } catch { return null }
}

export interface AvisoCakto {
  pedido: string
  evento: string
  email: string
  nome: string | null
  produtoCaktoId: string | null
  produtoNome: string | null
  /** Já em reais: o que o cliente pagou (com os juros do parcelamento). */
  valor: number | null
  /**
   * O que entra para o produtor (08/12/2026, Tiago: "o valor que entrou foi R$ 1.995, desconta uma taxinha"):
   * a comissão de produtor do aviso ou, sem ela, o preço do plano menos a taxa da Cakto. null = o aviso não trouxe.
   */
  liquido: number | null
  /** Quando a Cakto libera o dinheiro (Pix na hora, cartão D+2). ISO; null = o aviso não trouxe. */
  liberadoEm: string | null
  /** O `secret` do corpo, para a rede de segurança. */
  segredoNoCorpo: string | null
}

const texto = (v: unknown): string => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim())

/**
 * A assinatura do cabeçalho confere?
 *
 * `v1=<hex>` sobre `timestamp + "." + corpoCru`, HMAC-SHA256 com o segredo do
 * webhook. Recusa entregas com mais de 5 minutos de diferença, para um aviso
 * capturado não poder ser reenviado muito depois.
 */
export function assinaturaConfere(corpoCru: string, assinatura: string, timestamp: string, segredo = segredoDoGancho()): boolean {
  if (!segredo || !assinatura || !timestamp) return false
  const ts = Number(timestamp)
  if (!Number.isFinite(ts)) return false
  const agora = Date.now() / 1000
  const quando = ts > 1e12 ? ts / 1000 : ts
  if (Math.abs(agora - quando) > 300) return false
  const hex = assinatura.trim().replace(/^v1=/, '').toLowerCase()
  const esperado = createHmac('sha256', segredo).update(`${timestamp}.${corpoCru}`, 'utf8').digest('hex')
  const a = Buffer.from(esperado, 'utf8')
  const b = Buffer.from(hex, 'utf8')
  return a.length === b.length && timingSafeEqual(a, b)
}

/** Lê o aviso da Cakto (corpo { secret, event, data }). */
export function lerAviso(corpo: unknown): AvisoCakto | null {
  if (!corpo || typeof corpo !== 'object') return null
  const raiz = corpo as Record<string, any>
  const d = (raiz.data && typeof raiz.data === 'object') ? raiz.data as Record<string, any> : raiz
  const cliente = d.customer ?? d.Customer ?? {}
  const produto = d.product ?? d.Product ?? {}

  const pedido = texto(d.id ?? d.refId ?? d.order_id)
  const evento = texto(raiz.event ?? d.event ?? d.status).toLowerCase()
  const email = texto(cliente.email ?? d.customer_email ?? d.email).toLowerCase()
  if (!pedido || !evento || !email) return null

  const bruto = Number(d.amount ?? d.baseAmount ?? d.value)
  return {
    pedido, evento, email,
    nome: texto(cliente.name ?? cliente.full_name) || null,
    produtoCaktoId: texto(produto.id ?? produto.product_id) || null,
    produtoNome: texto(produto.name ?? produto.short_id) || null,
    valor: Number.isFinite(bruto) && bruto > 0 ? bruto : null,
    liquido: liquidoDoAviso(d),
    liberadoEm: dataDoAviso(d.releaseDate ?? d.release_date ?? d.paidAt ?? d.paid_at),
    segredoNoCorpo: texto(raiz.secret) || null,
  }
}

const numero = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN
  return Number.isFinite(n) ? n : null
}
const centavos = (n: number) => Math.round(n * 100) / 100

/**
 * O que entra para o produtor. A Cakto manda em `commissions` a parte de cada um (produtor, coprodutor,
 * afiliado); a nossa é a de produtor. Sem a lista, o preço do plano (baseAmount, sem os juros do parcelamento)
 * menos a taxa (fees). Confere com a API de pedidos: Pix 1.997,00 − 1,29 = 1.995,71; cartão 12x 997,00 − 57,23.
 */
export function liquidoDoAviso(d: Record<string, any>): number | null {
  const lista = Array.isArray(d.commissions) ? d.commissions as Array<Record<string, unknown>> : []
  const doProdutor = lista.filter((c) => texto(c.type).toLowerCase() === 'producer').map((c) => numero(c.commissionValue ?? c.value)).filter((v): v is number => v != null)
  if (doProdutor.length) { const v = centavos(doProdutor.reduce((a, b) => a + b, 0)); return v > 0 ? v : null }
  const base = numero(d.baseAmount ?? d.base_amount), taxa = numero(d.fees ?? d.fee)
  if (base != null && taxa != null && base > taxa) return centavos(base - taxa)
  return null
}

function dataDoAviso(v: unknown): string | null {
  const t = texto(v)
  if (!t) return null
  const ms = Date.parse(t)
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null
}

export interface ResultadoAplicacao {
  repetido?: boolean
  achou?: boolean
  user_id?: string
  acao?: string
  produto?: string
  expira_em?: string | null
  erro?: string
}

/** Manda o aviso para o banco decidir. */
export async function aplicarNoBanco(aviso: AvisoCakto, produtoId: string, marca = 'globalfly'): Promise<ResultadoAplicacao> {
  const r = await fetch(`${base()}/rest/v1/rpc/teeds_cakto_aplicar`, {
    method: 'POST',
    signal: AbortSignal.timeout(15_000),
    headers: { apikey: segredoBanco(), Authorization: `Bearer ${segredoBanco()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      p_pedido: aviso.pedido, p_evento: aviso.evento, p_marca: marca,
      p_email: aviso.email, p_produto: produtoId, p_valor: aviso.valor,
    }),
  })
  if (!r.ok) throw new Error(`o banco respondeu ${r.status} ${(await r.text().catch(() => '')).slice(0, 200)}`)
  return (await r.json()) as ResultadoAplicacao
}

/*
  De onde veio a venda (01/12/2026, Tiago: "tudo trackeado"). O checkout da Cakto recebe utm_* e src
  dos links do site (webinário, cadastro, régua) e devolve isso no aviso. Não sabemos o nome exato do
  campo em cada versão do aviso (utm_source, utmSource, dentro de um objeto, ou na URL do checkout),
  então procura em todo o corpo. Só guarda: nunca muda a liberação.
*/
const CAMPOS_DA_ORIGEM: Record<string, string> = {
  utmsource: 'utm_source', utmmedium: 'utm_medium', utmcampaign: 'utm_campaign',
  utmcontent: 'utm_content', utmterm: 'utm_term', src: 'src', sck: 'sck',
}

export function origemDoAviso(corpo: unknown): Record<string, string> | null {
  const achado: Record<string, string> = {}
  const pegar = (chave: string, valor: unknown) => {
    const nome = CAMPOS_DA_ORIGEM[chave.toLowerCase().replace(/[^a-z]/g, '')]
    const v = texto(valor)
    if (nome && v && !achado[nome]) achado[nome] = v.slice(0, 120)
  }
  const daUrl = (s: string) => {
    if (!/[?&](utm_|src=|sck=)/i.test(s)) return
    try { new URL(s, 'https://x.invalid').searchParams.forEach((v, k) => pegar(k, v)) } catch { /* não era link */ }
  }
  const andar = (v: unknown, fundo: number) => {
    if (fundo > 5 || v == null) return
    if (typeof v === 'string') { daUrl(v); return }
    if (Array.isArray(v)) { for (const x of v.slice(0, 50)) andar(x, fundo + 1); return }
    if (typeof v === 'object') for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
      if (k === 'secret') continue
      if (typeof x === 'string' || typeof x === 'number') pegar(k, x)
      andar(x, fundo + 1)
    }
  }
  andar(corpo, 0)
  return Object.keys(achado).length ? achado : null
}

/**
 * Guarda o líquido e a data de liberação na linha da compra (pedido + evento), para o Financeiro lançar o que
 * entrou de verdade. Só preenche se ainda está vazio. Falha aqui só vai para o log.
 */
export async function guardarLiquido(aviso: AvisoCakto): Promise<void> {
  if (aviso.liquido == null && !aviso.liberadoEm) return
  const r = await fetch(`${base()}/rest/v1/compras_cakto?pedido=eq.${encodeURIComponent(aviso.pedido)}&evento=eq.${encodeURIComponent(aviso.evento)}&valor_liquido=is.null`, {
    method: 'PATCH',
    signal: AbortSignal.timeout(10_000),
    headers: { apikey: segredoBanco(), Authorization: `Bearer ${segredoBanco()}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify({ valor_liquido: aviso.liquido, liberado_em: aviso.liberadoEm }),
  })
  if (!r.ok) throw new Error(`o banco respondeu ${r.status} ${(await r.text().catch(() => '')).slice(0, 200)}`)
}

/** Guarda a origem na linha da compra (pedido + evento). Falha aqui só vai para o log. */
export async function guardarOrigem(aviso: AvisoCakto, origem: Record<string, string>): Promise<void> {
  const r = await fetch(`${base()}/rest/v1/compras_cakto?pedido=eq.${encodeURIComponent(aviso.pedido)}&evento=eq.${encodeURIComponent(aviso.evento)}&origem=is.null`, {
    method: 'PATCH',
    signal: AbortSignal.timeout(10_000),
    headers: { apikey: segredoBanco(), Authorization: `Bearer ${segredoBanco()}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify({ origem }),
  })
  if (!r.ok) throw new Error(`o banco respondeu ${r.status} ${(await r.text().catch(() => '')).slice(0, 200)}`)
}
