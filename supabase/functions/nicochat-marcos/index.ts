// Os marcos do WhatsApp do Victor no funil (08/12/2026).
// Tiago: "preciso dar um jeito de ter isso integrado nas campanhas pra saber exatamente quantas pessoas tem em cada
// etapa... quantas mensagens foram recebidas no WhatsApp etc." e "em vez de usar um código feio na mensagem do cliente,
// por que não cria diferentes mensagens? ... pra ser uma identificação nossa, sutil".
//
// Quem chama:
//   - o NicoChat (canal Atendimento DERIV, f320695), no começo de cada etapa: { acao:'marco', etapa, user_ns }
//     etapa = etapa1 | etapa2 | lembrete-2h | lembrete-20h. Na Etapa 1 a função lê a 1ª mensagem do lead e descobre,
//     pela versão da mensagem pronta (wpp_variante_do_texto), de que anúncio ele veio; liga também ao visitante do quiz
//     (o quiz-concluiu mais perto, antes da mensagem).
//   - o banco (pg_cron, a cada 15 min): { acao:'contar' } reconta as mensagens de quem falou nos últimos 3 dias.
// Tudo vai para wpp_funil; o funil lê pela teeds_funil_whatsapp.
//
// Sem segredo de propósito: a função não manda nada a ninguém, só anota datas e contagens, e só para contatos que
// existem no NicoChat (o telefone vem do próprio NicoChat, nunca do pedido). É separada da nicochat-atendimento para
// não depender de publicar a ponte.

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICO = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const NICO = 'https://app.nicochat.com/api'
const CANAL = 'f320695'
const COLUNA: Record<string, string> = { etapa1: 'etapa1_em', etapa2: 'etapa2_em', 'lembrete-2h': 'lembrete_2h_em', 'lembrete-20h': 'lembrete_20h_em' }

async function banco(caminho: string, metodo = 'GET', corpo?: unknown, extra: Record<string, string> = {}) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${caminho}`, {
    method: metodo,
    headers: { apikey: SERVICO, Authorization: `Bearer ${SERVICO}`, 'Content-Type': 'application/json', ...extra },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  })
  const t = await r.text()
  if (!r.ok) throw new Error(`banco ${caminho.split('?')[0]} ${r.status}: ${t.slice(0, 200)}`)
  return t ? JSON.parse(t) : null
}
const rpc = (nome: string, args: Record<string, unknown>) => banco(`rpc/${nome}`, 'POST', args)

let chave = '', chaveEm = 0
async function nico(caminho: string) {
  if (!chave || Date.now() - chaveEm > 60_000) {
    const l = await banco('config_servicos?chave=eq.NICOCHAT_API_KEY&select=valor') as Array<{ valor: string }>
    chave = (l[0]?.valor ?? '').trim(); chaveEm = Date.now()
  }
  const r = await fetch(`${NICO}/${caminho}`, { headers: { Authorization: `Bearer ${chave}`, Accept: 'application/json' } })
  const t = await r.text()
  let d: any = null
  try { d = JSON.parse(t) } catch { /* html de erro */ }
  if (!r.ok || !d) throw new Error(`nicochat ${caminho.split('?')[0]} ${r.status}: ${t.slice(0, 160)}`)
  return d
}

function digitos(p: unknown): string | null {
  const d = String(p ?? '').replace(/\D/g, '')
  if (!d) return null
  return d.length === 10 || d.length === 11 ? `55${d}` : d
}
const textoDe = (m: any) => String(m?.content || m?.payload?.text || '').trim()
const quando = (ts: number) => new Date(ts * 1000).toISOString()

async function mensagens(user_ns: string, limite = 100): Promise<any[]> {
  const d = await nico(`subscriber/chat-messages?user_ns=${encodeURIComponent(user_ns)}&limit=${limite}&page=1&include_bot=1`)
  return ((d?.data ?? []) as any[]).filter((m) => ['in', 'out', 'agent'].includes(m?.type)).sort((a, b) => Number(a.ts) - Number(b.ts))
}
function contagem(l: any[]) {
  return {
    msgs_recebidas: l.filter((m) => m.type === 'in').length,
    msgs_enviadas: l.filter((m) => m.type === 'out').length,
    msgs_equipe: l.filter((m) => m.type === 'agent').length,
    ultima_msg_em: l.length ? quando(Number(l[l.length - 1].ts)) : null,
    msgs_contadas_em: new Date().toISOString(),
  }
}

/** De que anúncio e de que visitante do quiz veio o lead, pela 1ª mensagem dele. */
async function origem(primeira: string, ts: number): Promise<{ variante: number | null; anuncio: string | null; visitante: string | null }> {
  const variante = await rpc('wpp_variante_do_texto', { p_parceiro: 'v', p_texto: primeira }).catch(() => null) as number | null
  let anuncio: string | null = null
  if (typeof variante === 'number' && variante > 0) {
    const l = await banco(`wpp_variantes_anuncio?marca=eq.globalfly&parceiro=eq.v&indice=eq.${variante}&select=anuncio`) as any[]
    anuncio = l[0]?.anuncio ?? null
  }
  // o clique no botão verde mais perto antes da mensagem (até 40 min antes, 5 min depois por causa do relógio)
  const de = quando(ts - 40 * 60), ate = quando(ts + 5 * 60)
  const buscar = (filtro: string) => banco(`rastreio_eventos?marca=eq.globalfly&parceiro=eq.v&evento=eq.quiz-concluiu&criado_em=gte.${de}&criado_em=lte.${ate}${filtro}&select=visitante,conteudo,criado_em&order=criado_em.desc&limit=10`).catch(() => []) as Promise<any[]>
  // com o anúncio, só os cliques dele; com a mensagem de sempre, primeiro quem não veio de anúncio (e, se ninguém, qualquer um:
  // quem chegou antes das variantes existirem também recebeu a de sempre)
  let cliques = await buscar(anuncio ? `&conteudo=eq.${anuncio}` : variante === 0 ? '&or=(conteudo.is.null,conteudo.not.like.1202*)' : '')
  if (!cliques.length && !anuncio) cliques = await buscar('')
  const usados = new Set(((await banco(`wpp_funil?visitante=in.(${cliques.map((c) => `"${c.visitante}"`).join(',') || '""'})&select=visitante`).catch(() => [])) as any[]).map((x) => x.visitante))
  const antes = cliques.filter((c) => !usados.has(c.visitante))
  const escolhido = antes.find((c) => new Date(c.criado_em).getTime() <= ts * 1000) ?? antes[antes.length - 1]
  if (!anuncio && escolhido?.conteudo && /^\d{10,25}$/.test(escolhido.conteudo)) anuncio = escolhido.conteudo
  return { variante: typeof variante === 'number' ? variante : null, anuncio, visitante: escolhido?.visitante ?? null }
}

async function aoMarco(etapa: string, user_ns: string) {
  const info = await nico(`subscriber/get-info?user_ns=${encodeURIComponent(user_ns)}`)
  const tel = digitos(info?.data?.phone)
  if (!tel) return { fim: 'contato sem telefone' }
  const antes = ((await banco(`wpp_funil?telefone=eq.${tel}&select=*`)) as any[])[0] ?? null
  const agora = new Date().toISOString()
  const campos: Record<string, unknown> = { telefone: tel, user_ns, marca: 'globalfly', parceiro: 'v', atualizado_em: agora }
  campos[COLUNA[etapa]] = antes?.[COLUNA[etapa]] ?? agora
  const l = await mensagens(user_ns).catch(() => [] as any[])
  Object.assign(campos, contagem(l))
  if (!antes?.primeira_msg) {
    const primeira = l.find((m) => m.type === 'in' && textoDe(m))
    if (primeira) {
      const ts = Number(primeira.ts)
      campos.primeira_msg = textoDe(primeira).slice(0, 500)
      campos.primeira_msg_em = quando(ts)
      Object.assign(campos, await origem(textoDe(primeira), ts))
    }
  }
  await banco('wpp_funil?on_conflict=telefone', 'POST', campos, { Prefer: 'resolution=merge-duplicates,return=minimal' })
  return { fim: 'anotado', etapa, variante: campos.variante ?? antes?.variante ?? null, anuncio: campos.anuncio ?? antes?.anuncio ?? null }
}

async function aoContar() {
  const desde = new Date(Date.now() - 3 * 864e5).toISOString(), corte = new Date(Date.now() - 10 * 60e3).toISOString()
  const linhas = await banco(`wpp_funil?atualizado_em=gte.${desde}&user_ns=not.is.null&or=(msgs_contadas_em.is.null,msgs_contadas_em.lt.${corte})&select=telefone,user_ns&limit=40`) as any[]
  let n = 0
  for (const x of linhas) {
    try {
      const l = await mensagens(x.user_ns)
      const c = contagem(l)
      // se a conversa continuou, a linha segue "viva" por mais 3 dias
      await banco(`wpp_funil?telefone=eq.${x.telefone}`, 'PATCH', { ...c, ...(c.ultima_msg_em ? { atualizado_em: c.ultima_msg_em } : {}) }, { Prefer: 'return=minimal' })
      n++
    } catch (e) { console.error('contar', x.telefone, e) }
  }
  return { contados: n }
}

const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ erro: 'só POST' }, 405)
  const b = await req.json().catch(() => ({})) as Record<string, any>
  if (b.acao === 'contar') return json(await aoContar().catch((e) => ({ erro: String((e as Error).message).slice(0, 300) })))
  if (b.acao !== 'marco') return json({ erro: 'ação desconhecida' }, 400)
  const etapa = String(b.etapa ?? ''), user_ns = String(b.user_ns ?? '')
  if (!COLUNA[etapa] || !new RegExp(`^${CANAL}u\\d{4,20}$`).test(user_ns)) return json({ erro: 'pedido inválido' }, 400)
  // responde na hora (o fluxo do NicoChat não espera) e anota em segundo plano
  const trabalho = aoMarco(etapa, user_ns).then((r) => console.log('marco', JSON.stringify(r))).catch((e) => console.error('marco', etapa, e))
  // @ts-ignore EdgeRuntime existe no Supabase
  if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(trabalho); else await trabalho
  return json({ ok: true })
})
