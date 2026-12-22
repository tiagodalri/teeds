// Os marcos do WhatsApp do Victor no funil (08/12/2026).
// Tiago: "preciso dar um jeito de ter isso integrado nas campanhas pra saber exatamente quantas pessoas tem em cada
// etapa... quantas mensagens foram recebidas no WhatsApp etc." e "em vez de usar um código feio na mensagem do cliente,
// por que não cria diferentes mensagens? ... pra ser uma identificação nossa, sutil".
//
// Quem chama:
//   - o NicoChat (canal Atendimento DERIV do Victor, f320695, e o Atendimento Naor - Deriv, f319203), no começo de cada etapa: { acao:'marco', etapa, user_ns }
//     etapa = etapa1 | etapa2 | lembrete-2h | lembrete-20h. Na Etapa 1 a função lê a 1ª mensagem do lead e descobre,
//     pela versão da mensagem pronta (wpp_variante_do_texto), de que anúncio ele veio; liga também ao visitante do quiz
//     (o quiz-concluiu mais perto, antes da mensagem).
//   - o banco (pg_cron, a cada 15 min): { acao:'contar' } reconta as mensagens de quem falou nos últimos 3 dias.
//   - nós, à mão: { acao:'recuperar', user_ns } traz ao funil uma conversa que ficou de fora (contato sem número).
// Tudo vai para wpp_funil; o funil lê pela teeds_funil_whatsapp.
//
// Para a Meta (08/12/2026, Tiago: "pra ter mais métrica... conectar o wpp do victor no gerenciador"): cada passo da conversa
// vira um evento do pixel do /v pela API de Conversões (chave META_CAPI_GLOBALFLY_V, pixel de META_CONTA_GLOBALFLY_V), com o
// telefone embaralhado e o mesmo id do navegador dos eventos do quiz (external_id), uma vez só por lead (meta_conversoes):
//   Lead = começou a conversa (Etapa 1) · SubmitApplication = abriu a conta na corretora (Etapa 2)
//   Purchase = print do depósito aprovado (o FTD). Desde 17/12/2026 vai como evento do SITE, com o valor real em US$,
//   o e-mail e o navegador do quiz (meta_visitantes), para as campanhas de Compra somarem (ver paraMeta)
// O número do WhatsApp não é ligado à Meta: ele roda na Z-API e isso poderia derrubar o atendimento.
//
// Sem segredo de propósito: a função não manda nada a ninguém, só anota datas e contagens, e só para contatos que
// existem no NicoChat (o telefone vem do próprio NicoChat, nunca do pedido). É separada da nicochat-atendimento para
// não depender de publicar a ponte.

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICO = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const NICO = 'https://app.nicochat.com/api'
// 09/12/2026 (Tiago: "replicar exatamente o mesmo funil ... para o Naor"): dois canais, cada um com a sua conta do NicoChat,
// o seu parceiro (/v ou /n) e o seu pixel. O canal sai do user_ns (f320695u... = Victor, f319203u... = Naor). Sem a conta
// META_CONTA_GLOBALFLY_N (pixel do /n), os passos do Naor ficam anotados em meta_conversoes como sem-chave e nada vai à Meta.
type Canal = { parceiro: 'v' | 'n'; chave: string; capi: string; conta: string }
const CANAIS: Record<string, Canal> = {
  f320695: { parceiro: 'v', chave: 'NICOCHAT_API_KEY', capi: 'META_CAPI_GLOBALFLY_V', conta: 'META_CONTA_GLOBALFLY_V' },
  f319203: { parceiro: 'n', chave: 'NICOCHAT_API_KEY_NAOR', capi: 'META_CAPI_GLOBALFLY_N', conta: 'META_CONTA_GLOBALFLY_N' },
}
const canalDoNs = (ns: unknown): Canal | null => CANAIS[/^(f\d+)u\d{4,20}$/.exec(String(ns ?? ''))?.[1] ?? ''] ?? null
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

const chaves: Record<string, { valor: string; em: number }> = {}
async function nico(caminho: string, nomeDaChave = 'NICOCHAT_API_KEY') {
  let k = chaves[nomeDaChave]
  if (!k || Date.now() - k.em > 60_000) {
    const l = await banco(`config_servicos?chave=eq.${nomeDaChave}&select=valor`) as Array<{ valor: string }>
    k = chaves[nomeDaChave] = { valor: (l[0]?.valor ?? '').trim(), em: Date.now() }
  }
  const chave = k.valor
  if (!chave) throw new Error(`sem ${nomeDaChave}`)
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
/**
 * 21/12/2026: o WhatsApp parou de mostrar o número de alguns contatos (chegam só com "…@lid"). Eles entram no funil com o mesmo
 * código que a ponte usa (000 + os dígitos do @lid). Tiago: "inclua com o número também além do código... quero ver os números".
 * O número de verdade vem do NicoChat quando ele passa a mostrar, ou do cadastro/da conversa, sempre confirmado (ver acharNumero).
 * O código nunca vai à Meta como telefone.
 */
const codigoDoLid = (user_id: unknown): string | null => { const m = /^(\d{10,22})@lid$/.exec(String(user_id ?? '').trim()); return m ? `000${m[1]}` : null }
const ehCodigo = (t: unknown) => /^000\d{10,22}$/.test(String(t ?? ''))
/** o telefone para a Meta: só número de verdade */
const numeroDe = (f: Record<string, any>): string | null => f.numero ? String(f.numero) : f.telefone && !ehCodigo(f.telefone) ? String(f.telefone) : null
const textoDe = (m: any) => String(m?.content || m?.payload?.text || '').trim()
const quando = (ts: number) => new Date(ts * 1000).toISOString()

async function mensagens(user_ns: string, limite = 100): Promise<any[]> {
  const c = canalDoNs(user_ns)
  if (!c) return []
  const d = await nico(`subscriber/chat-messages?user_ns=${encodeURIComponent(user_ns)}&limit=${limite}&page=1&include_bot=1`, c.chave)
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
async function origem(primeira: string, ts: number, parceiro: 'v' | 'n'): Promise<{ variante: number | null; anuncio: string | null; visitante: string | null }> {
  const variante = await rpc('wpp_variante_do_texto', { p_parceiro: parceiro, p_texto: primeira }).catch(() => null) as number | null
  let anuncio: string | null = null
  if (typeof variante === 'number' && variante > 0) {
    const l = await banco(`wpp_variantes_anuncio?marca=eq.globalfly&parceiro=eq.${parceiro}&indice=eq.${variante}&select=anuncio`) as any[]
    anuncio = l[0]?.anuncio ?? null
  }
  // o clique no botão verde mais perto antes da mensagem (até 40 min antes, 5 min depois por causa do relógio)
  const de = quando(ts - 40 * 60), ate = quando(ts + 5 * 60)
  const buscar = (filtro: string) => banco(`rastreio_eventos?marca=eq.globalfly&parceiro=eq.${parceiro}&evento=eq.quiz-concluiu&criado_em=gte.${de}&criado_em=lte.${ate}${filtro}&select=visitante,conteudo,canal,criado_em&order=criado_em.desc&limit=10`).catch(() => []) as Promise<any[]>
  // com o anúncio, só os cliques dele; com a mensagem de sempre, primeiro quem não veio de anúncio (e, se ninguém, qualquer um:
  // quem chegou antes das variantes existirem também recebeu a de sempre)
  let cliques = await buscar(anuncio ? `&conteudo=eq.${anuncio}` : variante === 0 ? '&or=(conteudo.is.null,conteudo.not.like.1202*)' : '')
  if (!cliques.length && !anuncio) cliques = await buscar('')
  const usados = new Set(((await banco(`wpp_funil?visitante=in.(${cliques.map((c) => `"${c.visitante}"`).join(',') || '""'})&select=visitante`).catch(() => [])) as any[]).map((x) => x.visitante))
  const antes = cliques.filter((c) => !usados.has(c.visitante))
  const escolhido = antes.find((c) => new Date(c.criado_em).getTime() <= ts * 1000) ?? antes[antes.length - 1]
  if (!anuncio && escolhido?.conteudo && /^\d{10,25}$/.test(escolhido.conteudo)) anuncio = escolhido.conteudo
  // 22/12/2026: às vezes a Meta abre o link sem trocar o {{ad.id}} pelo anúncio (uma Compra do Naor ficou sem ir por isso). Se o
  // clique foi mesmo de anúncio, vale o anúncio que o rastreio desse visitante guardou (a visita mais nova, depois a primeira)
  if (!anuncio && escolhido?.visitante && escolhido.canal === 'anuncio-meta') {
    const v = ((await banco(`rastreio_visitantes?marca=eq.globalfly&parceiro=eq.${parceiro}&visitante=eq.${encodeURIComponent(String(escolhido.visitante))}&select=p_canal,p_conteudo,u_canal,u_conteudo&limit=1`).catch(() => [])) as any[])[0]
    anuncio = [[v?.u_canal, v?.u_conteudo], [v?.p_canal, v?.p_conteudo]].find(([c, a]) => c === 'anuncio-meta' && /^\d{10,25}$/.test(String(a ?? '')))?.[1] ?? null
  }
  return { variante: typeof variante === 'number' ? variante : null, anuncio, visitante: escolhido?.visitante ?? null }
}

async function aoMarco(etapa: string, user_ns: string, canal: Canal) {
  const info = await nico(`subscriber/get-info?user_ns=${encodeURIComponent(user_ns)}`, canal.chave)
  const codigo = codigoDoLid(info?.data?.user_id), numero = digitos(info?.data?.phone)
  // quem já está no funil com o número continua nele, mesmo se o WhatsApp esconder o número depois (senão entraria repetido)
  const conhecido = numero ? null : ((await banco(`wpp_funil?user_ns=eq.${user_ns}&select=telefone&limit=1`).catch(() => [])) as any[])[0]?.telefone ?? null
  const tel = numero ?? conhecido ?? codigo
  if (!tel) return { fim: 'contato sem telefone' }
  // o número apareceu: tudo o que estava no código passa para ele
  if (numero && codigo) await rpc('wpp_trocar_codigo_por_numero', { p_codigo: codigo, p_numero: numero }).catch((e) => console.error('trocar', e))
  const antes = ((await banco(`wpp_funil?telefone=eq.${tel}&select=*`)) as any[])[0] ?? null
  const agora = new Date().toISOString()
  const campos: Record<string, unknown> = { telefone: tel, user_ns, marca: 'globalfly', parceiro: canal.parceiro, atualizado_em: agora }
  campos[COLUNA[etapa]] = antes?.[COLUNA[etapa]] ?? agora
  if (codigo && tel === codigo) campos.codigo = codigo
  const l = await mensagens(user_ns).catch(() => [] as any[])
  Object.assign(campos, contagem(l))
  if (!antes?.primeira_msg) {
    const primeira = l.find((m) => m.type === 'in' && textoDe(m))
    if (primeira) {
      const ts = Number(primeira.ts)
      campos.primeira_msg = textoDe(primeira).slice(0, 500)
      campos.primeira_msg_em = quando(ts)
      Object.assign(campos, await origem(textoDe(primeira), ts, canal.parceiro))
    }
  }
  await banco('wpp_funil?on_conflict=telefone', 'POST', campos, { Prefer: 'resolution=merge-duplicates,return=minimal' })
  await eventosDoLead({ ...(antes ?? {}), ...campos }).catch((e) => console.error('meta', e))
  return { fim: 'anotado', etapa, variante: campos.variante ?? antes?.variante ?? null, anuncio: campos.anuncio ?? antes?.anuncio ?? null }
}

/* ------------------------------------------------------------------ quem chegou sem número */
/** A Z-API diz de que @lid é um número. Só serve o que ela confirma ser deste contato. */
async function numeroConfere(numero: string, codigo: string): Promise<string | null> {
  const l = await banco('config_servicos?chave=eq.ZAPI_GLOBALFLY&select=valor') as Array<{ valor: string }>
  let c: any = null
  try { c = JSON.parse(l[0]?.valor ?? 'null') } catch { /* sem Z-API */ }
  if (!c?.instancia || !c?.token) return null
  const r = await fetch(`https://api.z-api.io/instances/${encodeURIComponent(c.instancia)}/token/${encodeURIComponent(c.token)}/phone-exists/${numero}`,
    { headers: c.clientToken ? { 'Client-Token': c.clientToken } : {} })
  const d = await r.json().catch(() => null) as any
  if (!r.ok || d?.exists !== true || String(d?.lid ?? '') !== `${codigo.slice(3)}@lid`) return null
  const n = digitos(d.phone)
  return n && /^[1-9]\d{9,14}$/.test(n) ? n : numero
}
/** Procura o número de quem está só com o código: o cadastro dele na plataforma e os números que ele mesmo escreveu na conversa. */
async function acharNumero(codigo: string, user_ns: string): Promise<string | null> {
  const a = ((await banco(`wpp_atendimento?telefone=eq.${codigo}&select=user_id,email,email_informado`).catch(() => [])) as any[])[0]
  const candidatos: string[] = []
  const por = (t: unknown) => { const d = digitos(t); if (d && /^[1-9]\d{9,14}$/.test(d) && !candidatos.includes(d)) candidatos.push(d) }
  if (a?.user_id) for (const c of (await banco(`clientes?user_id=eq.${a.user_id}&select=telefone`).catch(() => [])) as any[]) por(c.telefone)
  for (const e of [a?.email, a?.email_informado].map((x) => String(x ?? '').trim().toLowerCase()).filter((x) => /^[^\s@,()"]+@[^\s@,()"]+\.[^\s@,()"]{2,}$/.test(x))) {
    for (const x of (await banco(`leads_capturados?email_normalizado=eq.${encodeURIComponent(e)}&select=telefone,telefone_normalizado&limit=5`).catch(() => [])) as any[]) { por(x.telefone); por(x.telefone_normalizado) }
    for (const x of (await banco(`clientes?email=eq.${encodeURIComponent(e)}&select=telefone&limit=5`).catch(() => [])) as any[]) por(x.telefone)
  }
  // só formato de telefone do Brasil, e nunca em mensagem que fala de CPF, CNPJ ou Pix
  for (const m of (await mensagens(user_ns).catch(() => [] as any[])).filter((x) => x.type === 'in' && !/cpf|cnpj|pix/i.test(textoDe(x))))
    for (const x of textoDe(m).match(/(?<!\d)(?:\+?55[\s.-]?)?\(?\d{2}\)?[\s.-]?9?[\s.-]?\d{4}[\s.-]?\d{4}(?!\d)/g) ?? []) if (/^55[1-9][1-9](9\d{8}|[2-9]\d{7})$/.test(digitos(x) ?? '')) por(x)
  for (const n of candidatos.slice(0, 6)) { const ok = await numeroConfere(n, codigo).catch(() => null); if (ok) return ok }
  return null
}
/** De 15 em 15 min: quem está no código e já tem número no NicoChat passa para o número; dos outros, procura (a cada 6 h). */
async function semNumero() {
  const desde = new Date(Date.now() - 14 * 864e5).toISOString(), corte = new Date(Date.now() - 6 * 3600e3).toISOString()
  const l = await banco(`wpp_funil?telefone=like.000*&atualizado_em=gte.${desde}&or=(numero_visto_em.is.null,numero_visto_em.lt.${corte})&select=telefone,user_ns,numero&order=atualizado_em.desc&limit=15`) as any[]
  for (const f of l) {
    if (!ehCodigo(f.telefone) || !canalDoNs(f.user_ns)) continue
    const info = await nico(`subscriber/get-info?user_ns=${encodeURIComponent(f.user_ns)}`, canalDoNs(f.user_ns)!.chave).catch(() => null)
    const noNico = digitos(info?.data?.phone)
    if (noNico && codigoDoLid(info?.data?.user_id) === f.telefone) { await rpc('wpp_trocar_codigo_por_numero', { p_codigo: f.telefone, p_numero: noNico }); continue }
    const numero = f.numero ?? await acharNumero(f.telefone, f.user_ns).catch(() => null)
    await banco(`wpp_funil?telefone=eq.${f.telefone}`, 'PATCH', { numero_visto_em: new Date().toISOString(), ...(numero ? { numero } : {}) }, { Prefer: 'return=minimal' })
  }
}
/**
 * Traz para o funil uma conversa que ficou de fora (o contato não tinha número quando as etapas saíram). As horas das etapas vêm
 * das anotações do próprio fluxo ("Etapa 1 enviada…"); sem elas, a conversa não é do funil e nada é criado.
 */
async function aoRecuperar(user_ns: string, canal: Canal) {
  if (((await banco(`wpp_funil?user_ns=eq.${user_ns}&select=telefone&limit=1`)) as any[])[0]) return { fim: 'já está no funil' }
  const info = await nico(`subscriber/get-info?user_ns=${encodeURIComponent(user_ns)}`, canal.chave)
  const codigo = codigoDoLid(info?.data?.user_id), numero = digitos(info?.data?.phone), tel = numero ?? codigo
  if (!tel) return { fim: 'sem número e sem código' }
  if (((await banco(`wpp_funil?telefone=eq.${tel}&select=telefone`)) as any[])[0]) return { fim: 'esse contato já está no funil' }
  const d = await nico(`subscriber/chat-messages?user_ns=${encodeURIComponent(user_ns)}&limit=100&page=1&include_bot=1&include_note=1`, canal.chave)
  const tudo = ((d?.data ?? []) as any[]).sort((a, b) => Number(a.ts) - Number(b.ts))
  const nota = (r: RegExp) => { const m = tudo.find((x) => x.type === 'note' && r.test(textoDe(x))); return m ? quando(Number(m.ts)) : null }
  const etapa1 = nota(/^Etapa 1 enviada/i), l = tudo.filter((m) => ['in', 'out', 'agent'].includes(m?.type)), primeira = l.find((m) => m.type === 'in' && textoDe(m))
  if (!etapa1 || !primeira) return { fim: 'não é conversa do funil' }
  const ts = Number(primeira.ts), etapa2 = nota(/^Etapa 2 enviada/i)
  const campos: Record<string, unknown> = { telefone: tel, codigo, user_ns, marca: 'globalfly', parceiro: canal.parceiro, criado_em: quando(ts), atualizado_em: new Date().toISOString(),
    etapa1_em: etapa1, ...(etapa2 ? { etapa2_em: etapa2 } : {}), ...contagem(l), primeira_msg: textoDe(primeira).slice(0, 500), primeira_msg_em: quando(ts), ...(await origem(textoDe(primeira), ts, canal.parceiro)) }
  await banco('wpp_funil?on_conflict=telefone', 'POST', campos, { Prefer: 'resolution=ignore-duplicates,return=minimal' })
  await rpc('wpp_marcar_lead', { p_telefone: tel }).catch((e) => console.error('marcar', e))   // a campanha entra na marcação do depósito
  await eventosDoLead(campos).catch((e) => console.error('meta', e))
  return { fim: 'trazido para o funil', etapa2: !!etapa2, anuncio: campos.anuncio ?? null }
}

async function aoContar() {
  const desde = new Date(Date.now() - 3 * 864e5).toISOString(), corte = new Date(Date.now() - 10 * 60e3).toISOString()
  const linhas = await banco(`wpp_funil?atualizado_em=gte.${desde}&user_ns=not.is.null&or=(msgs_contadas_em.is.null,msgs_contadas_em.lt.${corte})&select=telefone,user_ns&limit=40`) as any[]
  // os passos que ainda não foram à Meta (inclui o depósito, que o atendimento aprova fora desta função)
  const semana = new Date(Date.now() - 7 * 864e5).toISOString()
  // 17/12/2026: primeiro quem teve o depósito aprovado na semana (antes o limite de 200 deixava FTDs de fora: 297 conversas
  // na semana e 2 Compras nunca foram), depois as conversas mais recentes
  // 17/12/2026: o 1º depósito pela plataforma (só quem veio de anúncio) vai primeiro: é leve e não pode ficar para trás
  await semNumero().catch((e) => console.error('sem número', e))
  await ftdsDaPlataforma('n').catch((e) => console.error('ftds', e))
  await depositosConfirmados('n').catch((e) => console.error('dep', e))
  const ftds = ((await banco(`wpp_atendimento?print_aprovado_em=gte.${semana}&select=telefone&limit=300`).catch(() => [])) as any[]).map((x) => x.telefone).filter((t) => /^\d{8,25}$/.test(String(t)))
  const dosFtds = ftds.length ? (await banco(`wpp_funil?telefone=in.(${ftds.join(',')})&select=*`).catch(() => [])) as any[] : []
  const recentes = (await banco(`wpp_funil?criado_em=gte.${semana}&select=*&order=atualizado_em.desc&limit=300`).catch(() => [])) as any[]
  const vistos = new Set<string>()
  const fila = [...dosFtds, ...recentes].filter((f) => /^\d{8,25}$/.test(String(f.telefone)) && !vistos.has(f.telefone) && vistos.add(f.telefone))
  // 17/12/2026: tudo de uma vez (antes eram ~1.200 consultas uma a uma e a chamada passava de 150 s e era cortada):
  // o que já foi à Meta e o atendimento de cada um
  const dezDias = new Date(Date.now() - 10 * 864e5).toISOString()
  const ja = new Set(((await banco(`meta_conversoes?marca=eq.globalfly&criado_em=gte.${dezDias}&or=(event_id.like.Lead-wpp-*,event_id.like.SubmitApplication-wpp-*,event_id.like.Purchase-*)&select=event_id&order=criado_em.desc&limit=5000`).catch(() => [])) as any[]).map((x) => x.event_id))
  const atend = new Map<string, any>()
  for (let i = 0; i < fila.length; i += 150) {
    const tels = fila.slice(i, i + 150).map((f) => f.telefone).join(',')
    for (const a of (await banco(`wpp_atendimento?telefone=in.(${tels})&select=telefone,print_aprovado_em,teste_sem_conta,email,email_informado,user_id`).catch(() => [])) as any[]) atend.set(a.telefone, a)
  }
  for (const f of fila) await eventosDoLead(f, { a: atend.get(f.telefone) ?? null, ja }).catch((e) => console.error('meta', e))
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

/* ------------------------------------------------------------------ a Meta (API de Conversões) */
const GRAPH = 'https://graph.facebook.com/v24.0'
async function sha256(t: string): Promise<string> {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')
}
const metas: Record<string, { chave: string; pixel: string; em: number }> = {}
async function chaveDaMeta(parceiro: string) {
  const c = Object.values(CANAIS).find((x) => x.parceiro === parceiro) ?? CANAIS.f320695
  const m = metas[parceiro]
  if (m && Date.now() - m.em < 60_000) return m
  const l = await banco(`config_servicos?chave=in.(${c.capi},${c.conta})&select=chave,valor`) as Array<{ chave: string; valor: string }>
  let pixel = ''
  try { pixel = String(JSON.parse(l.find((x) => x.chave === c.conta)?.valor ?? 'null')?.pixel ?? '') } catch { /* sem pixel */ }
  return (metas[parceiro] = { chave: (l.find((x) => x.chave === c.capi)?.valor ?? '').trim(), pixel, em: Date.now() })
}
/**
 * 19/12/2026 (pedido do Naor): manda um evento à Meta com até 3 tentativas (falha de rede, 5xx, limite de chamadas ou erro
 * temporário da Meta) e devolve a confirmação dela (eventos recebidos e fbtrace_id) para anotar em meta_conversoes.
 */
async function enviarMeta(pixel: string, chave: string, evt: Record<string, unknown>): Promise<{ ok: boolean; detalhe: string }> {
  let ultimo = ''
  for (let tentativa = 1; tentativa <= 3; tentativa++) {
    try {
      const r = await fetch(`${GRAPH}/${pixel}/events?access_token=${encodeURIComponent(chave)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: [evt] }),
      })
      const d = await r.json().catch(() => ({})) as any
      if (r.ok) return { ok: true, detalhe: `recebidos ${d?.events_received ?? '?'} · fbtrace ${d?.fbtrace_id ?? '-'}${tentativa > 1 ? ` · tentativa ${tentativa}` : ''}` }
      ultimo = `${d?.error?.message ?? `HTTP ${r.status}`}${d?.error?.fbtrace_id ? ` · fbtrace ${d.error.fbtrace_id}` : ''}`
      const temporario = r.status >= 500 || r.status === 429 || d?.error?.is_transient === true || [1, 2, 4, 17, 341, 613].includes(Number(d?.error?.code))
      if (!temporario) break
    } catch (e) { ultimo = (e as Error).message }
    if (tentativa < 3) await new Promise((ok) => setTimeout(ok, tentativa * 2000))
  }
  return { ok: false, detalhe: ultimo }
}
/**
 * Manda um passo do WhatsApp à Meta, uma vez só por lead (event_id = evento + telefone).
 * 17/12/2026 (Naor: "o cara depositou, entrou na GlobalFly, tem que ir lá mandar o sentido de compra pro Facebook, pra otimizar
 * as campanhas por depósito, pra FTD"): a Compra (o FTD) vai como evento do SITE, porque as campanhas de Compra são de site e só
 * somam Compra do site (como "chat" ela chegava e não contava: 3 Compras e 0 na campanha). Vai com o valor real do depósito em
 * US$ (wpp_marcacoes, o print revisado; sem ele, US$ 20), o e-mail da conta e o navegador do quiz (meta_visitantes). Novo
 * event_id (Purchase-ftd-<tel>) para não ser descartado como repetido das Compras de "chat" que já foram.
 */
async function paraMeta(evento: 'Lead' | 'SubmitApplication' | 'Purchase', f: Record<string, any>, quandoIso: string | null, a: Record<string, any> | null = null) {
  if (!f?.telefone || !quandoIso) return
  const t = new Date(quandoIso).getTime()
  if (!t || Date.now() - t > 7 * 864e5) return                       // a Meta só aceita até 7 dias para trás
  const doSite = evento === 'Purchase'
  const parceiro = f.parceiro === 'n' ? 'n' : 'v'
  const eventId = doSite ? `Purchase-ftd-${f.telefone}` : `${evento}-wpp-${f.telefone}`
  // no /v, quem já foi como Compra de "chat" não vai de novo (a conta do Victor contaria duas vezes); o /n reenvia (pedido do Naor)
  if (doSite && parceiro === 'v') {
    const velha = ((await banco(`meta_conversoes?marca=eq.globalfly&parceiro=eq.v&event_id=eq.Purchase-wpp-${f.telefone}&select=id`).catch(() => [])) as any[])[0]
    if (velha) return
  }
  // 17/12/2026 (Tiago: "não passar esses dados de cadastros por fora para o Facebook"): no /n a Compra do WhatsApp só vai de quem
  // veio de anúncio (a 1ª mensagem ou o clique do quiz apontam o anúncio). E não vai se a mesma pessoa já foi pela plataforma.
  if (doSite && parceiro === 'n') {
    if (!f.anuncio && !(await chegouPorAnuncio(parceiro, f.visitante))) return
    if (a?.user_id) {
      const pelaPlataforma = ((await banco(`meta_conversoes?marca=eq.globalfly&parceiro=eq.n&event_id=eq.Purchase-ftd-u-${a.user_id}&select=id`).catch(() => [])) as any[])[0]
      if (pelaPlataforma) return
    }
  }
  const ins = await banco('meta_conversoes?select=id&on_conflict=marca,parceiro,event_id', 'POST',
    { marca: 'globalfly', parceiro, evento, event_id: eventId, lead_id: null, detalhe: f.anuncio ? `anuncio ${f.anuncio}` : 'whatsapp' },
    { Prefer: 'return=representation,resolution=ignore-duplicates' }).catch(() => null) as any[] | null
  const linha = ins?.[0]
  if (!linha) return                                                   // já foi
  const anotar = (situacao: string, detalhe: string | null) => banco(`meta_conversoes?id=eq.${linha.id}`, 'PATCH', { situacao, detalhe: detalhe?.slice(0, 300) ?? null }, { Prefer: 'return=minimal' }).catch(() => null)
  const { chave, pixel } = await chaveDaMeta(parceiro)
  if (!chave || !pixel) { await anotar('sem-chave', null); return }
  const numero = numeroDe(f)                                           // o código de quem não tem número nunca vai como telefone
  const user_data: Record<string, unknown> = { ...(numero ? { ph: [await sha256(numero)] } : {}), country: [await sha256('br')] }
  if (f.visitante) user_data.external_id = [await sha256(String(f.visitante))]
  else if (!numero) user_data.external_id = [await sha256(String(f.telefone))]
  const custom_data: Record<string, unknown> = { canal: 'whatsapp', ...(f.anuncio ? { anuncio: String(f.anuncio) } : {}) }
  const evt: Record<string, unknown> = { event_name: evento, event_time: Math.floor(t / 1000), event_id: eventId, action_source: 'chat', user_data, custom_data }
  if (doSite) {
    const email = String(a?.email || a?.email_informado || '').trim().toLowerCase()
    if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) user_data.em = [await sha256(email)]
    const nav = f.visitante ? ((await banco(`meta_visitantes?marca=eq.globalfly&parceiro=eq.${parceiro}&visitante=eq.${encodeURIComponent(String(f.visitante))}&select=fbp,fbc,ip,ua,pagina`).catch(() => [])) as any[])[0] : null
    if (nav?.fbp) user_data.fbp = nav.fbp
    if (nav?.fbc) user_data.fbc = nav.fbc
    if (nav?.ip) user_data.client_ip_address = nav.ip
    if (nav?.ua) user_data.client_user_agent = nav.ua
    const m = ((await banco(`wpp_marcacoes?telefone=eq.${f.telefone}&select=deposito_usd,deposito_conta`).catch(() => [])) as any[])[0]
    const usd = m && m.deposito_conta !== false && Number(m.deposito_usd) > 0 ? Math.round(Number(m.deposito_usd) * 100) / 100 : 20
    Object.assign(custom_data, { value: usd, currency: 'USD', content_name: 'FTD GlobalFly', ...(await utmsDoVisitante(parceiro, f.visitante)) })
    Object.assign(evt, { action_source: 'website', event_source_url: nav?.pagina || `https://globalflytrade.com/${parceiro}/trafego` })
  }
  const r = await enviarMeta(pixel, chave, evt)
  await anotar(r.ok ? 'enviado' : 'erro', `${f.anuncio ? `anuncio ${f.anuncio}` : 'whatsapp'} · ${r.detalhe}`)
}
/** 22/12/2026: o link do anúncio veio quebrado ({{ad.id}}) e não dá para saber qual foi, mas a 1ª visita da pessoa foi por anúncio. */
async function chegouPorAnuncio(parceiro: string, visitante: unknown): Promise<boolean> {
  if (!visitante) return false
  const v = ((await banco(`rastreio_visitantes?marca=eq.globalfly&parceiro=eq.${parceiro}&visitante=eq.${encodeURIComponent(String(visitante))}&select=p_canal&limit=1`).catch(() => [])) as any[])[0]
  return v?.p_canal === 'anuncio-meta'
}
/** A campanha e o anúncio da 1ª visita (utm_campaign e utm_content), para irem junto da Compra. */
async function utmsDoVisitante(parceiro: string, visitante: unknown): Promise<Record<string, string>> {
  if (!visitante) return {}
  const v = ((await banco(`rastreio_visitantes?marca=eq.globalfly&parceiro=eq.${parceiro}&visitante=eq.${encodeURIComponent(String(visitante))}&select=p_campanha,p_conteudo&limit=1`).catch(() => [])) as any[])[0]
  const bom = (x: unknown) => !!x && !String(x).includes('{{')
  return { ...(bom(v?.p_campanha) ? { utm_campaign: String(v.p_campanha).slice(0, 200) } : {}), ...(bom(v?.p_conteudo) ? { utm_content: String(v.p_conteudo).slice(0, 100) } : {}) }
}
/**
 * 17/12/2026, etapa 2 (Naor): o 1º depósito real feito direto na plataforma também vira Compra do site, MAS só de quem chegou por
 * anúncio (Tiago: "eu preciso saber isoladamente o resultado que aquela campanha em específico gerou... não passar esses dados de
 * cadastros por fora para o Facebook"). A lista e a regra estão no banco (meta_ftds_da_plataforma): Instagram, Google, link,
 * direto e sem rastro ficam de fora, e quem tem FTD pelo WhatsApp vai pelo outro caminho. Uma vez por pessoa
 * (Purchase-ftd-u-<user_id>); não vai se o mesmo telefone já foi como Compra do WhatsApp.
 */
async function ftdsDaPlataforma(parceiro: 'n') {
  const lista = (await rpc('meta_ftds_da_plataforma', { p_parceiro: parceiro }).catch((e) => { console.error('ftds', e); return [] })) as any[]
  if (!lista?.length) return 0
  const { chave, pixel } = await chaveDaMeta(parceiro)
  let n = 0
  for (const x of lista) {
    const tel = ehCodigo(x.telefone) ? null : digitos(x.telefone)
    if (tel) {
      const pelaConversa = ((await banco(`meta_conversoes?marca=eq.globalfly&parceiro=eq.${parceiro}&event_id=in.(Purchase-ftd-${tel},Purchase-wpp-${tel})&select=id`).catch(() => [])) as any[])[0]
      if (pelaConversa) continue
    }
    const eventId = `Purchase-ftd-u-${x.user_id}`
    const ins = await banco('meta_conversoes?select=id&on_conflict=marca,parceiro,event_id', 'POST',
      { marca: 'globalfly', parceiro, evento: 'Purchase', event_id: eventId, lead_id: null, detalhe: `plataforma ${x.canal}${x.campanha ? ` · ${x.campanha}` : ''}`.slice(0, 300) },
      { Prefer: 'return=representation,resolution=ignore-duplicates' }).catch(() => null) as any[] | null
    const linha = ins?.[0]
    if (!linha) continue                                               // já foi
    const anotar = (situacao: string, detalhe: string | null) => banco(`meta_conversoes?id=eq.${linha.id}`, 'PATCH', { situacao, ...(detalhe ? { detalhe: detalhe.slice(0, 300) } : {}) }, { Prefer: 'return=minimal' }).catch(() => null)
    if (!chave || !pixel) { await anotar('sem-chave', null); continue }
    const user_data: Record<string, unknown> = { country: [await sha256('br')], external_id: [await sha256(String(x.visitante || x.user_id))] }
    if (x.email) user_data.em = [await sha256(String(x.email))]
    if (tel) user_data.ph = [await sha256(tel)]
    const partes = String(x.nome ?? '').trim().split(/\s+/).map((p) => p.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, ''))
    if (partes[0]) user_data.fn = [await sha256(partes[0])]
    if (partes.length > 1 && partes.at(-1)) user_data.ln = [await sha256(partes.at(-1)!)]
    const nav = x.visitante ? ((await banco(`meta_visitantes?marca=eq.globalfly&parceiro=eq.${parceiro}&visitante=eq.${encodeURIComponent(String(x.visitante))}&select=fbp,fbc,ip,ua,pagina`).catch(() => [])) as any[])[0] : null
    if (nav?.fbp) user_data.fbp = nav.fbp
    if (nav?.fbc) user_data.fbc = nav.fbc
    if (nav?.ip) user_data.client_ip_address = nav.ip
    if (nav?.ua) user_data.client_user_agent = nav.ua
    const valor = Math.round(Number(x.valor) * 100) / 100
    const evt = {
      event_name: 'Purchase', event_time: Math.floor(new Date(x.deposito_em).getTime() / 1000), event_id: eventId, action_source: 'website',
      event_source_url: nav?.pagina || `https://globalflytrade.com/${parceiro}/`, user_data,
      custom_data: { value: valor > 0 ? valor : 20, currency: /^[A-Z]{3}$/.test(String(x.moeda)) ? x.moeda : 'USD', content_name: 'FTD GlobalFly', canal: 'plataforma', ...(x.campanha ? { utm_campaign: String(x.campanha).slice(0, 200) } : {}), ...(x.anuncio ? { anuncio: String(x.anuncio), utm_content: String(x.anuncio) } : {}) },
    }
    const r = await enviarMeta(pixel, chave, evt)
    await anotar(r.ok ? 'enviado' : 'erro', `plataforma ${x.canal} · ${r.detalhe}`)
    if (r.ok) n++
  }
  return n
}
/**
 * 19/12/2026 (pedido do Naor: "marcar a Compra no momento em que o depósito é confirmado pelo print"): o banco chama
 * { acao:'ftd', telefone } assim que o depósito do print é anotado (gatilho em wpp_marcacoes). Manda os passos que faltam
 * desse lead, a Compra inclusive, sem esperar a verificação de 15 min. Se o atendimento ainda não gravou a aprovação,
 * tenta de novo em 20 s e 40 s; se nem assim, a verificação de 15 min pega. Sem segredo: só manda o que o banco já tem
 * como aprovado, uma vez por pessoa.
 */
async function aoFtd(telefone: string) {
  for (let i = 0; i < 3; i++) {
    if (i) await new Promise((ok) => setTimeout(ok, 20_000))
    const f = ((await banco(`wpp_funil?telefone=eq.${telefone}&select=*`).catch(() => [])) as any[])[0]
    if (!f) return { fim: 'sem conversa no funil' }
    await eventosDoLead(f)
    const foi = ((await banco(`meta_conversoes?marca=eq.globalfly&event_id=in.(Purchase-ftd-${telefone},Purchase-wpp-${telefone})&select=situacao`).catch(() => [])) as any[])[0]
    if (foi) return { fim: `compra ${foi.situacao}`, tentativa: i + 1 }
  }
  return { fim: 'compra não saiu agora (fica para a verificação de 15 min)' }
}

/**
 * 19/12/2026 (pedido do Naor, tarefa 4): quando quem já teve a Compra do WhatsApp conecta a Deriv na GlobalFly e a plataforma
 * lê o 1º depósito real, vai um evento personalizado "DepositoConfirmado" com o valor real em US$. NÃO é outra Compra (a
 * campanha não conta duas vezes). Uma vez por pessoa (DepositoConfirmado-u-<user_id>). A lista vem do banco
 * (meta_depositos_confirmados): só quem tem a Compra do WhatsApp enviada.
 */
async function depositosConfirmados(parceiro: 'n') {
  const lista = (await rpc('meta_depositos_confirmados', { p_parceiro: parceiro }).catch((e) => { console.error('dep', e); return [] })) as any[]
  if (!lista?.length) return 0
  const { chave, pixel } = await chaveDaMeta(parceiro)
  let n = 0
  for (const x of lista) {
    const eventId = `DepositoConfirmado-u-${x.user_id}`
    const ins = await banco('meta_conversoes?select=id&on_conflict=marca,parceiro,event_id', 'POST',
      { marca: 'globalfly', parceiro, evento: 'DepositoConfirmado', event_id: eventId, lead_id: null, detalhe: 'deriv' },
      { Prefer: 'return=representation,resolution=ignore-duplicates' }).catch(() => null) as any[] | null
    const linha = ins?.[0]
    if (!linha) continue                                               // já foi
    const anotar = (situacao: string, detalhe: string) => banco(`meta_conversoes?id=eq.${linha.id}`, 'PATCH', { situacao, detalhe: detalhe.slice(0, 300) }, { Prefer: 'return=minimal' }).catch(() => null)
    if (!chave || !pixel) { await anotar('sem-chave', 'deriv'); continue }
    const tel = ehCodigo(x.telefone) ? null : digitos(x.telefone)
    const user_data: Record<string, unknown> = { country: [await sha256('br')], external_id: [await sha256(String(x.visitante || x.user_id))] }
    if (tel) user_data.ph = [await sha256(tel)]
    if (x.email) user_data.em = [await sha256(String(x.email).trim().toLowerCase())]
    const partes = String(x.nome ?? '').trim().split(/\s+/).map((p) => p.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, ''))
    if (partes[0]) user_data.fn = [await sha256(partes[0])]
    if (partes.length > 1 && partes.at(-1)) user_data.ln = [await sha256(partes.at(-1)!)]
    const nav = x.visitante ? ((await banco(`meta_visitantes?marca=eq.globalfly&parceiro=eq.${parceiro}&visitante=eq.${encodeURIComponent(String(x.visitante))}&select=fbp,fbc,ip,ua,pagina`).catch(() => [])) as any[])[0] : null
    if (nav?.fbp) user_data.fbp = nav.fbp
    if (nav?.fbc) user_data.fbc = nav.fbc
    if (nav?.ip) user_data.client_ip_address = nav.ip
    if (nav?.ua) user_data.client_user_agent = nav.ua
    const valor = Math.round(Number(x.valor) * 100) / 100
    if (!(valor > 0)) { await anotar('sem-valor', 'deriv'); continue }
    const r = await enviarMeta(pixel, chave, {
      event_name: 'DepositoConfirmado', event_time: Math.floor(new Date(x.deposito_em).getTime() / 1000), event_id: eventId, action_source: 'website',
      event_source_url: nav?.pagina || `https://globalflytrade.com/${parceiro}/trafego`, user_data,
      custom_data: { value: valor, currency: /^[A-Z]{3}$/.test(String(x.moeda)) ? x.moeda : 'USD', content_name: 'Deposito confirmado na Deriv', ...(await utmsDoVisitante(parceiro, x.visitante)) },
    })
    await anotar(r.ok ? 'enviado' : 'erro', `deriv US$ ${valor} · ${r.detalhe}`)
    if (r.ok) n++
  }
  return n
}
/** Os passos que o lead já deu e que a Meta ainda não recebeu (o depósito vem do atendimento: print aprovado). */
async function eventosDoLead(f: Record<string, any>, pre?: { a: Record<string, any> | null; ja: Set<string> }) {
  const a = pre ? pre.a : ((await banco(`wpp_atendimento?telefone=eq.${f.telefone}&select=print_aprovado_em,teste_sem_conta,email,email_informado,user_id`).catch(() => [])) as any[])[0] ?? null
  if (a?.teste_sem_conta) return                                       // o número de teste do Tiago não vai à Meta
  // com a lista do que já foi (pre.ja), só chama a Meta para o que falta
  const falta = (id: string) => !pre?.ja.has(id)
  if (falta(`Lead-wpp-${f.telefone}`)) await paraMeta('Lead', f, f.etapa1_em ?? f.primeira_msg_em)
  if (f.etapa2_em && falta(`SubmitApplication-wpp-${f.telefone}`)) await paraMeta('SubmitApplication', f, f.etapa2_em)
  const compraVelhaDoV = f.parceiro !== 'n' && !falta(`Purchase-wpp-${f.telefone}`)
  if (a?.print_aprovado_em && falta(`Purchase-ftd-${f.telefone}`) && !compraVelhaDoV) await paraMeta('Purchase', f, a.print_aprovado_em, a)
}

const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ erro: 'só POST' }, 405)
  const b = await req.json().catch(() => ({})) as Record<string, any>
  if (b.acao === 'contar') {
    // 17/12/2026: responde na hora e trabalha em segundo plano (o pg_net desiste em 5 s e a chamada era cortada em 150 s)
    const t0 = Date.now()
    const trabalho = aoContar().then((r) => console.log('contar', JSON.stringify(r), `${Date.now() - t0} ms`)).catch((e) => console.error('contar', e))
    // @ts-ignore EdgeRuntime existe no Supabase
    if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(trabalho); else await trabalho
    return json({ ok: true })
  }
  if (b.acao === 'ftd') {
    const tel = String(b.telefone ?? '')
    if (!/^\d{10,25}$/.test(tel)) return json({ erro: 'telefone inválido' }, 400)
    const trabalho = aoFtd(tel).then((r) => console.log('ftd', tel.slice(-4), JSON.stringify(r))).catch((e) => console.error('ftd', e))
    // @ts-ignore EdgeRuntime existe no Supabase
    if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(trabalho); else await trabalho
    return json({ ok: true })
  }
  if (b.acao === 'recuperar') {
    const ns = String(b.user_ns ?? ''), c = canalDoNs(ns)
    if (!c) return json({ erro: 'pedido inválido' }, 400)
    const r = await aoRecuperar(ns, c).catch((e) => { console.error('recuperar', e); return { fim: 'erro' } })
    console.log('recuperar', ns, JSON.stringify(r))
    return json({ ok: r.fim !== 'erro' })
  }
  if (b.acao !== 'marco') return json({ erro: 'ação desconhecida' }, 400)
  const etapa = String(b.etapa ?? ''), user_ns = String(b.user_ns ?? '')
  const canal = canalDoNs(user_ns)
  if (!COLUNA[etapa] || !canal) return json({ erro: 'pedido inválido' }, 400)
  // responde na hora (o fluxo do NicoChat não espera) e anota em segundo plano
  const trabalho = aoMarco(etapa, user_ns, canal).then((r) => console.log('marco', JSON.stringify(r))).catch((e) => console.error('marco', etapa, e))
  // @ts-ignore EdgeRuntime existe no Supabase
  if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(trabalho); else await trabalho
  return json({ ok: true })
})
