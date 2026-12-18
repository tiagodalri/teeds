// Envio conferido do atendimento no WhatsApp (17/12/2026).
// Tiago: "o fluxo automático está falhando na hora de enviar alguns áudios, alguns vídeos... às vezes pausa do nada, para
// de mandar ou manda coisa errada. A gente precisa que o fluxo funcione perfeitamente."
//
// O que foi medido em 259 conversas do Victor (08 a 17/12): 17 vídeos e 3 áudios não saíram, quase sempre SEM erro no log
// do NicoChat. O sinal é um só: a mensagem fica gravada sem o id do WhatsApp (mid vazio). A Z-API demora a converter a
// mídia, o NicoChat desiste da chamada e o fluxo segue como se tivesse mandado.
//
// Quem chama: os fluxos da Etapa 1 e da Etapa 2 no NicoChat (Victor f320695 e Naor f319203).
//   { acao:'conferir', user_ns, arquivo }  logo depois de cada áudio ou vídeo. Responde na hora { ok:"1" } (saiu) ou
//       { ok:"0" } (não saiu). Com "0" o fluxo volta ao bloco da mídia e manda de novo, no mesmo lugar da conversa.
//       Depois de 3 tentativas sem sair responde "1" para o fluxo seguir (o laço nunca fica preso).
//   { acao:'etapa', user_ns, etapa }       no fim da etapa. Anota uma linha "envio" em wpp_atendimento_log (mídias,
//       reenvios, o que mesmo assim não saiu) e, se algo não saiu, põe a etiqueta midia-nao-saiu no contato.
//
// Dois jeitos de falhar, um por tipo de conexão:
//   - Z-API (Victor): a mensagem fica gravada SEM id do WhatsApp (mid vazio).
//   - API oficial do WhatsApp (Naor): a mensagem ganha id na hora e o erro chega uns segundos depois, numa linha de
//     sistema ("WhatsApp Error ... Media upload error", "(#131000) Something went wrong"). Vale como falha da mídia que
//     vem logo antes dele (até 25 s, sem outra mídia no meio). Por isso, nesse canal, o fluxo confere depois de uma pausa.
//
// Sem segredo de propósito (como a nicochat-marcos): não manda mensagem a ninguém, só lê as mensagens de um contato que
// existe no NicoChat e anota. É separada da nicochat-atendimento para o fluxo não precisar carregar o segredo dela e
// para poder mudar sem publicar a ponte.

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICO = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const NICO = 'https://app.nicochat.com/api'
const CHAVE_DO_CANAL: Record<string, string> = { f320695: 'NICOCHAT_API_KEY', f319203: 'NICOCHAT_API_KEY_NAOR' }
const TENTATIVAS = 3          // a primeira e mais dois reenvios
const JANELA = 420            // segundos: só conta o que saiu agora, nesta etapa

const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms))
const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } })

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

const chaves = new Map<string, { valor: string; em: number }>()
async function nico(canal: string, caminho: string, metodo = 'GET', corpo?: unknown) {
  const nome = CHAVE_DO_CANAL[canal]
  let c = chaves.get(nome)
  if (!c || Date.now() - c.em > 60_000) {
    const l = await banco(`config_servicos?chave=eq.${nome}&select=valor`) as Array<{ valor: string }>
    c = { valor: (l[0]?.valor ?? '').trim(), em: Date.now() }
    chaves.set(nome, c)
  }
  if (!c.valor) throw new Error('sem a chave do NicoChat deste canal')
  const r = await fetch(`${NICO}/${caminho}`, {
    method: metodo,
    headers: { Authorization: `Bearer ${c.valor}`, Accept: 'application/json', 'Content-Type': 'application/json' },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
    signal: AbortSignal.timeout(12_000),
  })
  const t = await r.text()
  let d: any = null
  try { d = JSON.parse(t) } catch { /* html de erro */ }
  if (!r.ok || !d) throw new Error(`nicochat ${caminho.split('?')[0]} ${r.status}: ${t.slice(0, 160)}`)
  return d
}

const OFICIAL = new Set(['f319203'])          // canais na API oficial do WhatsApp (o erro chega depois, numa linha de sistema)
const ERRO_DE_ENVIO = /WhatsApp Error|\(#13\d{4}\)|Media upload|Something went wrong/i
const eMidia = (m: any) => m?.type === 'out' && !!m?.payload?.url
const eErro = (m: any) => m?.type === 'system' && m?.msg_type === 'error' && ERRO_DE_ENVIO.test(String(m?.content ?? m?.payload?.text ?? ''))

/** a conversa do contato (mensagens nossas e linhas de sistema), da mais nova para a mais antiga */
async function conversa(canal: string, user_ns: string, limite: number): Promise<any[]> {
  const d = await nico(canal, `subscriber/chat-messages?user_ns=${encodeURIComponent(user_ns)}&limit=${limite}&page=1&include_bot=1&include_system=1`)
  return ((d?.data ?? []) as any[]).filter((m) => eMidia(m) || eErro(m)).sort((a, b) => Number(b.ts) - Number(a.ts) || Number(b.id) - Number(a.id))
}
/** a mídia saiu? Tem id do WhatsApp e, na API oficial, nenhum erro de envio chegou logo depois dela. */
function saiu(m: any, todas: any[], canal: string): boolean {
  if (!String(m?.mid ?? '').trim()) return false
  if (!OFICIAL.has(canal)) return true
  const depois = todas.filter((x) => Number(x.id) > Number(m.id)).sort((a, b) => Number(a.id) - Number(b.id))
  for (const x of depois) {
    if (eMidia(x)) return true                                   // veio outra mídia antes de qualquer erro: o erro não é desta
    if (eErro(x)) return Number(x.ts) - Number(m.ts) > 25         // erro logo depois dela (até 25 s): não saiu
  }
  return true
}

async function registrar(user_ns: string, ok: boolean, detalhe: Record<string, unknown>) {
  try {
    const l = await banco(`wpp_atendimento?user_ns=eq.${encodeURIComponent(user_ns)}&select=telefone&limit=1`) as Array<{ telefone: string }>
    await banco('wpp_atendimento_log', 'POST', { acao: 'envio', telefone: l[0]?.telefone ?? null, ok, detalhe: { user_ns, ...detalhe } }, { Prefer: 'return=minimal' })
  } catch (e) { console.error('registrar', e) }
}

async function conferir(canal: string, user_ns: string, arquivo: string, janela: number, simular: boolean): Promise<{ ok: string; motivo: string; tentativas?: number }> {
  for (let i = 0; i < 2; i++) {
    if (i) await dormir(2500)                    // a linha pode levar um instante para aparecer na API
    const agora = Date.now() / 1000
    const todas = await conversa(canal, user_ns, janela > JANELA ? 100 : 20)
    const l = todas.filter((m) => eMidia(m) && String(m.payload.url).includes(arquivo) && agora - Number(m.ts) < janela)
    if (!l.length) continue
    if (saiu(l[0], todas, canal)) return { ok: '1', motivo: 'saiu', tentativas: l.length }
    if (l.length >= TENTATIVAS) {
      if (!simular) await registrar(user_ns, false, { arquivo, tentativas: l.length, r: 'não saiu nem com os reenvios: o fluxo segue sem ela' })
      return { ok: '1', motivo: `não saiu em ${l.length} tentativas: sigo sem ela`, tentativas: l.length }
    }
    if (!simular) await registrar(user_ns, false, { arquivo, tentativas: l.length, r: 'mídia sem id do WhatsApp: o fluxo manda de novo' })
    return { ok: '0', motivo: 'não saiu', tentativas: l.length }
  }
  return { ok: '1', motivo: 'não achei a mensagem (na dúvida, não repete)' }
}

async function fimDaEtapa(canal: string, user_ns: string, etapa: string) {
  await dormir(5000)
  const agora = Date.now() / 1000
  // 5 min cobrem a etapa inteira, mesmo com reenvios, sem pegar as mídias da etapa anterior de quem respondeu rápido
  const todas = await conversa(canal, user_ns, 40)
  const l = todas.filter((m) => eMidia(m) && agora - Number(m.ts) < 300)
  const ultima = new Map<string, any>()            // por arquivo vale a tentativa mais nova
  for (const m of l) { const a = String(m.payload.url).split('/').pop() ?? ''; if (!ultima.has(a)) ultima.set(a, m) }
  const naoSaiu = [...ultima].filter(([, m]) => !saiu(m, todas, canal)).map(([a]) => a)
  if (naoSaiu.length) await nico(canal, 'subscriber/add-tag-by-name', 'POST', { user_ns, tag_name: 'midia-nao-saiu' }).catch((e) => console.error('etiqueta', e))
  await registrar(user_ns, !naoSaiu.length, { etapa, midias: ultima.size, reenvios: l.length - ultima.size, nao_saiu: naoSaiu })
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ erro: 'só POST' }, 405)
  const b = await req.json().catch(() => ({})) as Record<string, any>
  const user_ns = String(b.user_ns ?? ''), canal = /^(f\d+)u\d{4,20}$/.exec(user_ns)?.[1] ?? ''
  if (!CHAVE_DO_CANAL[canal]) return json({ ok: '1', motivo: 'pedido inválido' }, 400)
  if (b.acao === 'conferir') {
    const arquivo = String(b.arquivo ?? '')
    if (!/^[\w.\-]{4,80}$/.test(arquivo)) return json({ ok: '1', motivo: 'arquivo inválido' }, 400)
    const janela = Math.min(Math.max(Number(b.segundos) || JANELA, 30), 40 * 86400)     // (maior só para conferir um caso antigo)
    // qualquer erro aqui responde "1": na dúvida o fluxo segue, nunca repete mídia por engano
    return json(await conferir(canal, user_ns, arquivo, janela, b.simular === true || janela > JANELA).catch((e) => ({ ok: '1', motivo: `erro na conferência: ${String((e as Error)?.message ?? e).slice(0, 200)}` })))
  }
  if (b.acao === 'etapa') {
    const trabalho = fimDaEtapa(canal, user_ns, String(b.etapa ?? '').slice(0, 20)).catch((e) => console.error('etapa', e))
    // @ts-ignore EdgeRuntime existe no Supabase
    if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(trabalho); else await trabalho
    return json({ ok: true })
  }
  return json({ erro: 'ação desconhecida' }, 400)
})
