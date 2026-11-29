// Super Live 29/11/2026 (Tiago: "qualquer pessoa colocando o e-mail já consegue assistir").
// Só nesta noite (29/11 22h a 30/11 06h UTC): quem abre /v/aovivo ou /n/aovivo sem conta digita o e-mail
// e recebe uma conta da GlobalFly na hora, com senha gerada aqui, para o navegador entrar e abrir a sala.
// E-mail que JÁ tem conta não ganha sessão (seria entrar na conta de outra pessoa): volta { existe: true }.
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICO = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
const json = (c: unknown, s = 200) => new Response(JSON.stringify(c), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } })
const servico = (p: string, i: RequestInit = {}) => fetch(`${SUPABASE_URL}${p}`, { ...i, headers: { apikey: SERVICO, Authorization: `Bearer ${SERVICO}`, 'Content-Type': 'application/json', ...(i.headers ?? {}) } })
const INICIO = Date.parse('2026-11-29T22:00:00Z'), FIM = Date.parse('2026-11-30T06:00:00Z')

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ erro: 'use POST' }, 405)
  const agora = Date.now()
  if (agora < INICIO || agora > FIM) return json({ erro: 'A entrada só com e-mail valia para a Super Live.' }, 403)
  let c: { email?: string; nome?: string; parceiro?: string }
  try { c = await req.json() } catch { return json({ erro: 'Pedido inválido.' }, 400) }
  const email = String(c.email ?? '').trim().toLowerCase().replace(/\+marca-[a-z0-9]+@/, '@')
  if (!/^[^\s@]{1,64}@[^\s@]+\.[a-z]{2,}$/.test(email) || email.length > 120) return json({ erro: 'Confira o seu e-mail.' }, 400)
  const parceiro = ['v', 'n'].includes(String(c.parceiro ?? '')) ? String(c.parceiro) : null
  const nome = String(c.nome ?? '').replace(/\s+/g, ' ').trim().slice(0, 80) || email.split('@')[0]
  const conta = email.replace('@', '+marca-globalfly@')

  // já tem conta na GlobalFly? (pelo e-mail com e sem etiqueta)
  const ja = await servico(`/rest/v1/clientes?select=user_id&marca=eq.globalfly&or=(email.eq.${encodeURIComponent(email)},email.eq.${encodeURIComponent(conta)})&limit=1`).then((r) => r.ok ? r.json() : [])
  if (Array.isArray(ja) && ja.length) return json({ existe: true })

  const senha = crypto.randomUUID() + 'Aa1!'
  const r = await servico('/auth/v1/admin/users', { method: 'POST', body: JSON.stringify({ email: conta, password: senha, email_confirm: true, user_metadata: { nome, name: nome, origem: 'aovivo-29-11' } }) })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) {
    if (String(d?.msg ?? d?.message ?? '').toLowerCase().includes('already')) return json({ existe: true })
    return json({ erro: 'Não consegui criar o acesso. Tente de novo.' }, 500)
  }
  const uid = d?.id ?? d?.user?.id
  // a conta da marca nasce pelo gatilho do banco; aqui só completa nome e parceiro
  if (uid) {
    for (let i = 0; i < 5; i++) {
      const u = await servico(`/rest/v1/clientes?user_id=eq.${uid}&marca=eq.globalfly`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ nome, ...(parceiro ? { parceiro, parceiro_fonte: 'aovivo-29-11' } : {}) }) }).then((x) => x.ok ? x.json() : [])
      if (Array.isArray(u) && u.length) break
      await new Promise((ok) => setTimeout(ok, 300))
    }
  }
  return json({ senha })
})
