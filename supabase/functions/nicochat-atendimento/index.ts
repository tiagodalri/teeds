// A ponte entre a plataforma da GlobalFly e o NicoChat do Victor (canal "Atendimento DERIV", f320695).
// 07/12/2026, Tiago: "crie os webhooks necessários pra essas integrações. preciso de tudo resolvido."
//
// Quem chama (sempre com o cabeçalho x-segredo = NICOCHAT_WEBHOOK_SEGREDO de config_servicos):
//   - o banco (pg_net), quando a conta do lead do funil é aprovada:     { acao:'aprovado', user_id, email, telefone, conta_nova, print_ja_aprovado }
//   - o banco (pg_cron), 24 h depois do 1º saldo sem print aprovado:   { acao:'etapa3', user_id, motivo }
//   - o NicoChat, quando o lead do funil manda uma imagem:             { acao:'print', user_ns, telefone }
//     (pela palavra-chave de imagem ou pela função check_deposit_print do agente; a ponte confere uma vez só)
//   - o NicoChat, ao fim da Etapa 3 (também a enviada pela equipe):    { acao:'etapa3-enviada', user_ns, telefone }
//   - o agente de I.A. do NicoChat (função send_next_step):            { acao:'etapa2', user_ns, telefone }
//   - o agente de I.A. do NicoChat (função transcribe_audio), SÍNCRONO: { acao:'audio', user_ns, telefone } → { texto }
//   - (reserva, desligada desde 07/12) a I.A. da ponte nas dúvidas:    { acao:'mensagem', user_ns, telefone }
//     Tiago, 07/12: "vamos usar o agente do nico". As dúvidas ficam com o Agente de I.A. do NicoChat (Gemini).
//
// REGRA (Tiago, 07/12): o fluxo comercial NUNCA aborda ninguém. Esta função só fala com quem já está numa conversa
// do funil (o contato existe no NicoChat e tem a etiqueta da Etapa 1 ou 2). Sem isso: só registra.
//
// A I.A.: o Gemini (GEMINI_API_KEY de config_servicos) primeiro; de reserva o Claude (claude-opus-5-5, ANTHROPIC_API_KEY),
// que hoje pede verificação de identidade na conta da Anthropic.
// Nenhuma chave volta na resposta. O que acontece fica em wpp_atendimento e wpp_atendimento_log.

import Anthropic from 'npm:@anthropic-ai/sdk'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICO = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const NICO = 'https://app.nicochat.com/api'
const MODELO = 'claude-opus-5-5'
const SUBFLUXO = {
  etapa2: 'f320695s5221745',
  etapa3: 'f320695s5221749',
  credenciais: 'f320695s5221827',
}
const ETIQUETAS_DO_FUNIL = ['etapa-1-enviada', 'etapa-2-enviada']
const UTM = 'utm_source=whatsapp&utm_medium=atendimento&utm_campaign=atendimento-victor'
const LINK_CADASTRO = `https://globalflytrade.com/v/inicio?plano=gold&o=wpp-atendimento&${UTM}&utm_content=print-sem-conta`
// /v/inicio (sem plano) é a tela de entrar; /v/ abre o cadastro
const LINK_ENTRAR = (c: string) => `https://globalflytrade.com/v/inicio?${UTM}&utm_content=${c}`

const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } })
const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms))

/* ------------------------------------------------------------------ banco */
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

let configCache: Record<string, string> | null = null
async function config(): Promise<Record<string, string>> {
  if (configCache) return configCache
  const linhas = await banco('config_servicos?chave=in.(NICOCHAT_API_KEY,NICOCHAT_WEBHOOK_SEGREDO,ANTHROPIC_API_KEY,GEMINI_API_KEY)&select=chave,valor') as Array<{ chave: string; valor: string }>
  configCache = Object.fromEntries(linhas.map((l) => [l.chave, (l.valor ?? '').trim()]))
  if (!configCache.ANTHROPIC_API_KEY) configCache.ANTHROPIC_API_KEY = Deno.env.get('ANTHROPIC_API_KEY') ?? ''
  return configCache
}

async function registrar(acao: string, telefone: string | null, user_id: string | null, ok: boolean, detalhe: unknown) {
  try { await banco('wpp_atendimento_log', 'POST', { acao, telefone, user_id, ok, detalhe }, { Prefer: 'return=minimal' }) } catch (e) { console.error('log', e) }
}
async function guardar(telefone: string, campos: Record<string, unknown>) {
  await banco('wpp_atendimento?on_conflict=telefone', 'POST', { telefone, ...campos, atualizado_em: new Date().toISOString() },
    { Prefer: 'resolution=merge-duplicates,return=minimal' })
}
/** marca a linha só se o filtro ainda bater: true = esta chamada ganhou a vez */
async function reservar(telefone: string, filtro: string, campos: Record<string, unknown>): Promise<boolean> {
  const l = await banco(`wpp_atendimento?telefone=eq.${telefone}&${filtro}`, 'PATCH', campos, { Prefer: 'return=representation' }) as any[]
  return Array.isArray(l) && l.length > 0
}
async function conversa(telefone: string): Promise<Record<string, any> | null> {
  const l = await banco(`wpp_atendimento?telefone=eq.${telefone}&select=*`) as any[]
  return l[0] ?? null
}

/* ------------------------------------------------------------------ telefone */
function digitos(p: unknown): string | null {
  const d = String(p ?? '').replace(/\D/g, '')
  if (!d) return null
  return d.length === 10 || d.length === 11 ? `55${d}` : d
}
function variantes(p: unknown): string[] {
  const d = digitos(p)
  if (!d) return []
  if (d.startsWith('55') && d.length === 13) return [d, d.slice(0, 4) + d.slice(5)]
  if (d.startsWith('55') && d.length === 12) return [d, d.slice(0, 4) + '9' + d.slice(4)]
  return [d]
}

/* ------------------------------------------------------------------ NicoChat */
async function nico(caminho: string, metodo = 'GET', corpo?: unknown) {
  const { NICOCHAT_API_KEY } = await config()
  const r = await fetch(`${NICO}/${caminho}`, {
    method: metodo,
    headers: { Authorization: `Bearer ${NICOCHAT_API_KEY}`, Accept: 'application/json', 'Content-Type': 'application/json' },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  })
  const t = await r.text()
  let d: any = null
  try { d = JSON.parse(t) } catch { /* html de erro */ }
  if (!r.ok || !d) throw new Error(`nicochat ${caminho.split('?')[0]} ${r.status}: ${t.slice(0, 160)}`)
  return d
}
type Contato = { user_ns: string; phone: string; name: string; tags: string[]; pausado: boolean; agente: number }
async function contatoPorNs(user_ns: string): Promise<Contato | null> {
  const d = await nico(`subscriber/get-info?user_ns=${encodeURIComponent(user_ns)}`).catch(() => null)
  const x = d?.data
  if (!x?.user_ns) return null
  return { user_ns: x.user_ns, phone: x.phone ?? '', name: x.name ?? '', tags: (x.tags ?? []).map((t: any) => t.name),
    pausado: Number(x.paused_diff_seconds ?? 0) > 0, agente: Number(x.agent_id ?? 0) }
}
async function contatoPorTelefone(tel: unknown): Promise<Contato | null> {
  for (const v of variantes(tel)) {
    const d = await nico(`subscribers?phone=${encodeURIComponent('+' + v)}&limit=2`).catch(() => null)
    const x = d?.data?.[0]
    if (x?.user_ns) return contatoPorNs(x.user_ns)
  }
  return null
}
const doFunil = (c: Contato | null) => !!c && c.tags.some((t) => ETIQUETAS_DO_FUNIL.includes(t))
const mandarFluxo = (user_ns: string, sub_flow_ns: string) => nico('subscriber/send-sub-flow', 'POST', { user_ns, sub_flow_ns })
const mandarTexto = (user_ns: string, content: string) => nico('subscriber/send-text', 'POST', { user_ns, content })
const etiquetar = (user_ns: string, tag_name: string) => nico('subscriber/add-tag-by-name', 'POST', { user_ns, tag_name }).catch(() => null)
const campo = (user_ns: string, field_name: string, value: string) => nico('subscriber/set-user-field-by-name', 'PUT', { user_ns, field_name, value })

async function mensagens(user_ns: string, limite = 15): Promise<any[]> {
  const d = await nico(`subscriber/chat-messages?user_ns=${encodeURIComponent(user_ns)}&limit=${limite}&page=1`)
  return ((d?.data ?? []) as any[]).sort((a, b) => Number(b.ts) - Number(a.ts))
}

/* ------------------------------------------------------------------ a I.A. */
async function claudeJson(sistema: string, conteudo: any[], esquema: Record<string, unknown>, esforco: 'low' | 'medium'): Promise<any> {
  const { ANTHROPIC_API_KEY } = await config()
  if (!ANTHROPIC_API_KEY) throw new Error('sem ANTHROPIC_API_KEY')
  const cliente = new Anthropic({ apiKey: ANTHROPIC_API_KEY })
  const r = await cliente.messages.create({
    model: MODELO,
    max_tokens: 4000,
    system: sistema,
    output_config: { effort: esforco, format: { type: 'json_schema', schema: esquema } },
    messages: [{ role: 'user', content: conteudo }],
  } as any)
  if (r.stop_reason === 'refusal') throw new Error('claude recusou')
  const texto = (r.content as any[]).filter((b) => b.type === 'text').map((b) => b.text).join('')
  return JSON.parse(texto)
}

// os mesmos da Psicologia (funcionam com imagem); sobrecarga (503) ou cota (429): tenta o seguinte
const MODELOS_GEMINI = ['gemini-3.5-flash', 'gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-flash-lite-latest']
async function geminiJson(sistema: string, partes: any[]): Promise<any> {
  const { GEMINI_API_KEY } = await config()
  if (!GEMINI_API_KEY) throw new Error('sem GEMINI_API_KEY')
  let ultimo = ''
  for (const m of MODELOS_GEMINI) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
      method: 'POST', headers: { 'x-goog-api-key': GEMINI_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: `${sistema}\n\nResponda SÓ com um objeto JSON.` }] },
        contents: [{ role: 'user', parts: partes }],
        generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 4096, temperature: 0.3 },
      }),
    }).catch((e) => ({ ok: false, status: 0, text: async () => String(e) }) as unknown as Response)
    if (!r.ok) { const e = await r.text().catch(() => ''); ultimo += ` | ${m} ${r.status} ${e.slice(0, 90)}`; continue }
    const d = await r.json()
    const t = d?.candidates?.[0]?.content?.parts?.filter((p: any) => !p.thought).map((p: any) => p.text ?? '').join('') ?? ''
    try { return JSON.parse(t.replace(/^```json\s*|```$/g, '')) } catch { ultimo += ` | ${m} json` }
  }
  throw new Error(`gemini: ${ultimo}`)
}

/* o print */
const ESQUEMA_PRINT = {
  type: 'object', additionalProperties: false,
  properties: {
    veredito: { type: 'string', enum: ['aprovado', 'duvida', 'recusado'] },
    tipo: { type: 'string', enum: ['saldo_deriv', 'comprovante_deposito', 'erro_ou_verificacao', 'outro'] },
    valor: { type: ['number', 'null'] },
    moeda: { type: ['string', 'null'] },
    conta_demo: { type: 'boolean' },
    motivo: { type: 'string' },
  },
  required: ['veredito', 'tipo', 'valor', 'moeda', 'conta_demo', 'motivo'],
}
const SISTEMA_PRINT = `Você confere prints enviados por leads no WhatsApp do atendimento da GlobalFly (plataforma de I.A. que opera na corretora Deriv).
O lead precisa provar que DEPOSITOU dinheiro na conta REAL da Deriv. Valem:
- print do saldo da conta real dentro da Deriv (site, app Deriv, Deriv Trader, Deriv GO, Deriv Bot, cTrader ou MT5 da Deriv) com saldo maior que zero (o preferido);
- comprovante de Pix, cartão, cripto ou transferência cujo destino seja a Deriv (ou um agente de pagamento da Deriv), com valor e data.
Regras:
- "aprovado": a imagem mostra claramente uma das duas coisas acima, em conta REAL, com valor maior que zero.
- "recusado": conta DEMO/virtual (ex.: "Demo", "Virtual", saldo 10.000,00 USD de demonstração), saldo zero, ou imagem que não tem relação com depósito (selfie, figurinha, meme, outra tela).
- "duvida": parece depósito mas está ilegível, cortado, sem destino claro, com sinais de edição ou qualquer incerteza. Na dúvida, "duvida" (a equipe confere).
- Tela de ERRO, aviso de verificação, pedido de documentos ou depósito recusado/pendente na Deriv ou no banco: veredito "duvida" e tipo "erro_ou_verificacao" (o lead está pedindo ajuda; a equipe responde).
O valor mínimo da corretora é 10 dólares, mas NÃO recuse por valor baixo: só registre o valor.
Em "motivo", explique em uma frase curta, em português, o que você viu.`

async function conferirPrint(imagem: { base64: string; tipo: string }) {
  const pedido = 'Confira este print e responda no formato pedido.'
  // o Gemini primeiro (a conta da Anthropic pede verificação de identidade desde 24/11/2026); o Claude de reserva
  try {
    const v = await geminiJson(SISTEMA_PRINT + `\nFormato: {"veredito":"aprovado|duvida|recusado","tipo":"saldo_deriv|comprovante_deposito|erro_ou_verificacao|outro","valor":number|null,"moeda":string|null,"conta_demo":boolean,"motivo":string}`,
      [{ inlineData: { mimeType: imagem.tipo, data: imagem.base64 } }, { text: pedido }])
    if (!['aprovado', 'duvida', 'recusado'].includes(v?.veredito)) throw new Error('gemini: veredito inválido')
    return { ...v, ia: 'gemini' }
  } catch (e) {
    console.error('gemini print', e)
    const v = await claudeJson(SISTEMA_PRINT, [
      { type: 'image', source: { type: 'base64', media_type: imagem.tipo, data: imagem.base64 } },
      { type: 'text', text: pedido },
    ], ESQUEMA_PRINT, 'medium')
    return { ...v, ia: 'claude', erro_gemini: String((e as Error)?.message ?? e).slice(0, 160) }
  }
}

async function baixarImagem(url: string): Promise<{ base64: string; tipo: string }> {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`imagem ${r.status}`)
  const buf = new Uint8Array(await r.arrayBuffer())
  if (buf.length > 4_800_000) throw new Error('imagem grande demais')
  let tipo = (r.headers.get('content-type') ?? '').split(';')[0].trim()
  if (!/^image\/(jpeg|png|gif|webp)$/.test(tipo)) {
    tipo = buf[0] === 0x89 ? 'image/png' : buf[0] === 0x52 ? 'image/webp' : buf[0] === 0x47 ? 'image/gif' : 'image/jpeg'
  }
  let bin = ''
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000))
  return { base64: btoa(bin), tipo }
}

/* a conversa (resposta padrão) */
const ESQUEMA_CONVERSA = {
  type: 'object', additionalProperties: false,
  properties: {
    intencao: { type: 'string', enum: ['abriu_conta', 'duvida_respondida', 'precisa_humano', 'sem_resposta'] },
    resposta: { type: 'string' },
  },
  required: ['intencao', 'resposta'],
}
const SISTEMA_CONVERSA = `Você responde no WhatsApp do Victor Cordeiro, do Projeto de Compartilhamento de Receita da GlobalFly, como se fosse ele: português do Brasil, tom próximo e direto, frases curtas, no máximo 3 parágrafos curtos, sem títulos nem listas longas, emoji com moderação.
O que você sabe (não invente nada além disto):
- O projeto: a pessoa usa a plataforma GlobalFly (curso de day trade, sala ao vivo com a equipe e 3 I.A. que operam) na corretora Deriv, com o dinheiro na conta DELA. A GlobalFly não recebe nem movimenta o dinheiro do cliente.
- O compartilhamento: 10% do lucro, cobrado só depois de 30 dias e só se houver lucro.
- Passo a passo: 1) abrir a conta na corretora pelo link "SITE DA CORRETORA" que o Victor mandou (quem já tem conta na Deriv usa a mesma); 2) depositar (o mínimo da corretora é 10 dólares; o Victor aconselha começar acima de mil reais); o depósito por Pix é explicado no vídeo que ele mandou; 3) criar o acesso na plataforma pelo link que ele mandou; 4) mandar aqui o print do saldo da conta real para ele liberar o acesso completo.
- Depois de liberado: curso, sala ao vivo, as 3 I.A. e a comunidade no WhatsApp.
Regras:
- Nunca prometa ganho, rendimento, porcentagem de retorno ou "lucro garantido". Mercado tem risco; se perguntarem, diga que tem risco e que o curso e a sala ao vivo ensinam o gerenciamento.
- Nunca peça senha, código, dados de cartão ou documento.
- Saque, problema na conta da Deriv, reclamação, reembolso, assunto jurídico, pergunta que você não sabe responder ou o lead pedindo para falar com o Victor/humano: intencao "precisa_humano" e resposta curta tipo "Boa, vou ver isso aqui e já te respondo 🙌".
- Se o lead está dizendo que já abriu/criou a conta na corretora (e ainda não recebeu a etapa 2): intencao "abriu_conta" e resposta vazia.
- Mensagem que não pede resposta (ok, obrigado, figurinha, "vou ver"): intencao "sem_resposta" e resposta vazia, ou uma resposta curtíssima se fizer sentido.
- Fora isso: intencao "duvida_respondida" com a resposta.`

async function responderConversa(historico: string, etapa2: boolean) {
  const pedido = `Situação: o lead ${etapa2 ? 'JÁ recebeu a etapa 2 (saldo, Pix e link da plataforma)' : 'ainda NÃO recebeu a etapa 2'}.\n\nConversa (mais antiga em cima; "Lead:" é o lead, "Victor:" é o atendimento):\n${historico}\n\nResponda à última mensagem do lead.`
  try {
    const r = await geminiJson(SISTEMA_CONVERSA + '\nFormato: {"intencao":"abriu_conta|duvida_respondida|precisa_humano|sem_resposta","resposta":string}', [{ text: pedido }])
    if (!['abriu_conta', 'duvida_respondida', 'precisa_humano', 'sem_resposta'].includes(r?.intencao)) throw new Error('gemini: intenção inválida')
    return { ...r, ia: 'gemini' }
  } catch (e) {
    console.error('gemini conversa', e)
    return { ...(await claudeJson(SISTEMA_CONVERSA, [{ type: 'text', text: pedido }], ESQUEMA_CONVERSA, 'low')), ia: 'claude' }
  }
}

/* ------------------------------------------------------------------ as ações */

/** libera a conta (se estiver pendente) e manda a Etapa 3 uma vez só */
async function liberarEMandarEtapa3(contato: Contato, user_id: string | null, por: string, tel: string) {
  if (user_id) await rpc('gf_ativar_conta', { p_user: user_id, p_marca: 'globalfly', p_por: por }).catch((e) => console.error('ativar', e))
  await guardar(tel, { user_ns: contato.user_ns, ...(user_id ? { user_id } : {}) })
  // reserva a Etapa 3 de uma vez (duas chamadas ao mesmo tempo não mandam duas vezes)
  if (!(await reservar(tel, 'etapa3_em=is.null', { etapa3_em: new Date().toISOString() }))) return 'etapa3-ja-enviada'
  await mandarFluxo(contato.user_ns, SUBFLUXO.etapa3)
  return 'etapa3-enviada'
}

async function aoAprovar(b: any) {
  const tel = digitos(b.telefone)
  const contato = await contatoPorTelefone(b.telefone)
  if (!tel || !contato || !doFunil(contato)) {
    await registrar('aprovado', tel, b.user_id, false, { motivo: contato ? 'contato sem etiqueta do funil' : 'contato não está no NicoChat (não abordamos)' })
    return
  }
  await guardar(tel, { user_ns: contato.user_ns, user_id: b.user_id, email: b.email })
  if (b.conta_nova) {
    await campo(contato.user_ns, 'email_login', String(b.email ?? ''))
    await mandarFluxo(contato.user_ns, SUBFLUXO.credenciais)
    await guardar(tel, { credenciais_em: new Date().toISOString() })
  } else {
    await mandarTexto(contato.user_ns, `Vi aqui que você já tem conta na GlobalFly com o e-mail ${b.email} ✅\n\nÉ só entrar com o seu e-mail e a sua senha:\n${LINK_ENTRAR('conta-existente')}`)
  }
  let etapa3 = ''
  if (b.print_ja_aprovado) { await dormir(8000); etapa3 = await liberarEMandarEtapa3(contato, b.user_id, 'print-antes-da-conta', tel) }
  await registrar('aprovado', tel, b.user_id, true, { conta_nova: !!b.conta_nova, etapa3 })
}

async function aoPrint(b: any) {
  const contato = b.user_ns ? await contatoPorNs(String(b.user_ns)) : await contatoPorTelefone(b.telefone)
  const tel = digitos(contato?.phone || b.telefone)
  if (!contato || !tel || !doFunil(contato)) { await registrar('print', tel, null, false, { motivo: 'fora do funil' }); return }
  const ja = await conversa(tel)
  if (ja?.etapa3_em) { await registrar('print', tel, ja.user_id, true, { motivo: 'etapa 3 já enviada; imagem ignorada' }); return }
  // a mesma imagem pode chegar pela palavra-chave e pelo agente: só uma chamada confere (janela de 60 s)
  await guardar(tel, { user_ns: contato.user_ns })
  const ha60s = new Date(Date.now() - 60_000).toISOString()
  if (!(await reservar(tel, `or=(print_em.is.null,print_em.lt.${ha60s})`, { print_em: new Date().toISOString() }))) {
    await registrar('print', tel, ja?.user_id ?? null, true, { motivo: 'outra chamada já está conferindo' }); return
  }

  // a imagem mais nova que o lead mandou (a mensagem pode levar uns segundos para aparecer na API)
  let url = ''
  for (let i = 0; i < 4 && !url; i++) {
    if (i) await dormir(4000)
    const l = await mensagens(contato.user_ns).catch(() => [])
    const img = l.find((m) => m.type === 'in' && (m.msg_type === 'image' || m.payload?.type === 'image') && m.payload?.url)
    if (img && Date.now() / 1000 - Number(img.ts) < 15 * 60) url = img.payload.url
  }
  if (!url) { await registrar('print', tel, null, false, { motivo: 'imagem não encontrada na API' }); return }

  const veredito = await conferirPrint(await baixarImagem(url))
  await guardar(tel, { user_ns: contato.user_ns, print_em: new Date().toISOString(), print_url: url, print_veredito: veredito })
  const cliente = (await rpc('wpp_cliente_por_telefone', { p_tel: tel, p_marca: 'globalfly' }) as any[])[0] ?? null
  const user_id = cliente?.user_id ?? ja?.user_id ?? null

  if (veredito.veredito === 'aprovado') {
    await guardar(tel, { print_aprovado_em: new Date().toISOString(), ...(user_id ? { user_id } : {}) })
    await etiquetar(contato.user_ns, 'print-aprovado')
    if (user_id) {
      const r = await liberarEMandarEtapa3(contato, user_id, 'print-ia', tel)
      await registrar('print', tel, user_id, true, { veredito, r })
    } else {
      await mandarTexto(contato.user_ns, `Print recebido e conferido ✅\n\nAgora falta só criar o seu acesso na plataforma por este link:\n${LINK_CADASTRO}\n\nAssim que você se cadastrar, eu te mando aqui o seu login e já libero tudo.`)
      await registrar('print', tel, null, true, { veredito, r: 'sem conta ainda' })
    }
    return
  }
  if (veredito.veredito === 'duvida' && veredito.tipo === 'erro_ou_verificacao') {
    // print de erro ou de verificação (pergunta 06 da base do Victor): a equipe ajuda
    await etiquetar(contato.user_ns, 'precisa-humano')
    await mandarTexto(contato.user_ns, 'Recebi o print 🙌 Vou ver com a equipe o que está acontecendo na sua conta e já te respondo por aqui.')
    await registrar('print', tel, user_id, true, { veredito, r: 'erro/verificação: equipe ajuda' })
    return
  }
  if (veredito.veredito === 'duvida') {
    await etiquetar(contato.user_ns, 'print-conferir')
    await mandarTexto(contato.user_ns, 'Recebi o seu print! 🙌 Vou conferir aqui e já te dou retorno.')
    await registrar('print', tel, user_id, true, { veredito, r: 'equipe confere' })
    return
  }
  // recusado: pede o print certo até 2 vezes; depois deixa para a equipe
  const recusas = Number(ja?.print_veredito?.recusas ?? 0) + 1
  await guardar(tel, { print_veredito: { ...veredito, recusas } })
  if (recusas <= 2) {
    await mandarTexto(contato.user_ns, `Não consegui confirmar o depósito por essa imagem 🤔\n\nMe manda o print do *saldo da sua conta REAL* dentro da Deriv (o valor aparece no topo da tela), ou o comprovante do Pix para a Deriv.${veredito.conta_demo ? '\n\nObs.: essa parece ser a conta *demo*. Troca para a conta real antes de tirar o print.' : ''}`)
  } else {
    await etiquetar(contato.user_ns, 'print-conferir')
  }
  await registrar('print', tel, user_id, true, { veredito, recusas })
}

async function aoEtapa3(b: any) {
  // pelo banco (24 h de saldo): acha o telefone do cliente
  const cli = (await banco(`clientes?user_id=eq.${b.user_id}&marca=eq.globalfly&select=telefone`) as any[])[0]
  const contato = cli?.telefone ? await contatoPorTelefone(cli.telefone) : null
  const tel = digitos(contato?.phone || cli?.telefone)
  if (!contato || !tel || !doFunil(contato)) { await registrar('etapa3', tel, b.user_id, false, { motivo: 'contato fora do NicoChat/funil', origem: b.motivo }); return }
  const r = await liberarEMandarEtapa3(contato, b.user_id, b.motivo ?? 'saldo-24h', tel)
  await registrar('etapa3', tel, b.user_id, true, { r, origem: b.motivo })
}

async function aoEtapa3Enviada(b: any) {
  // a Etapa 3 saiu (pela ponte ou pela equipe no Live Chat): a conta é liberada
  const contato = b.user_ns ? await contatoPorNs(String(b.user_ns)) : null
  const tel = digitos(contato?.phone || b.telefone)
  if (!tel) return
  const cliente = (await rpc('wpp_cliente_por_telefone', { p_tel: tel, p_marca: 'globalfly' }) as any[])[0] ?? null
  const ja = await conversa(tel)
  const user_id = cliente?.user_id ?? ja?.user_id ?? null
  if (user_id) await rpc('gf_ativar_conta', { p_user: user_id, p_marca: 'globalfly', p_por: 'etapa3-nicochat' })
  await guardar(tel, { etapa3_em: ja?.etapa3_em ?? new Date().toISOString(), ...(contato ? { user_ns: contato.user_ns } : {}), ...(user_id ? { user_id } : {}) })
  await registrar('etapa3-enviada', tel, user_id, true, { liberou: !!user_id })
}

/** o agente de I.A. do NicoChat entendeu que o lead abriu a conta na corretora: manda a Etapa 2 (uma vez só) */
async function aoEtapa2(b: any) {
  const contato = b.user_ns ? await contatoPorNs(String(b.user_ns)) : null
  const tel = digitos(contato?.phone || b.telefone)
  if (!contato || !tel || !doFunil(contato)) { await registrar('etapa2', tel, null, false, { motivo: 'fora do funil' }); return }
  await dormir(4000)                                              // a resposta do agente sai antes (e a palavra-chave, se pegou, já marcou)
  const agora = await contatoPorNs(contato.user_ns)
  if (!agora || agora.tags.includes('etapa-2-enviada')) { await registrar('etapa2', tel, null, true, { motivo: 'já tinha recebido' }); return }
  await mandarFluxo(contato.user_ns, SUBFLUXO.etapa2)
  await registrar('etapa2', tel, null, true, { origem: 'agente-nicochat' })
}

/** o agente de I.A. do NicoChat não ouve áudio: a ponte transcreve com o Gemini e devolve o texto (função transcribe_audio) */
async function transcreverAudio(b: any): Promise<{ texto: string; erro?: string }> {
  const contato = b.user_ns ? await contatoPorNs(String(b.user_ns)) : null
  if (!contato || !doFunil(contato)) return { texto: '', erro: 'fora do funil' }
  let url = ''
  for (let i = 0; i < 3 && !url; i++) {
    if (i) await dormir(2500)
    const l = await mensagens(contato.user_ns).catch(() => [])
    const a = l.find((m) => m.type === 'in' && (m.msg_type === 'audio' || m.payload?.type === 'audio') && m.payload?.url)
    if (a && Date.now() / 1000 - Number(a.ts) < 10 * 60) url = a.payload.url
  }
  if (!url) return { texto: '', erro: 'áudio não encontrado' }
  const r = await fetch(url)
  if (!r.ok) return { texto: '', erro: `áudio ${r.status}` }
  const buf = new Uint8Array(await r.arrayBuffer())
  if (buf.length > 15_000_000) return { texto: '', erro: 'áudio grande demais' }
  let tipo = (r.headers.get('content-type') ?? '').split(';')[0].trim()
  if (!/^audio\//.test(tipo)) tipo = 'audio/ogg'
  let bin = ''
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000))
  const v = await geminiJson('Você transcreve áudios de WhatsApp em português do Brasil, fielmente, sem resumir nem corrigir o sentido. Formato: {"texto": string}. Áudio sem fala ou ininteligível: {"texto": ""}.',
    [{ inlineData: { mimeType: tipo, data: btoa(bin) } }, { text: 'Transcreva este áudio.' }])
  return { texto: String(v?.texto ?? '').trim().slice(0, 1800) }
}

async function aoMensagem(b: any) {
  const contato = b.user_ns ? await contatoPorNs(String(b.user_ns)) : null
  const tel = digitos(contato?.phone || b.telefone)
  if (!contato || !tel || !doFunil(contato)) return              // fora do funil: a I.A. não fala
  if (contato.pausado || contato.agente) return                   // um atendente assumiu
  if (contato.tags.includes('etapa-3-enviada')) return            // já liberado: conversa com a equipe/comunidade
  await dormir(9000)                                              // junta mensagens seguidas
  const l = await mensagens(contato.user_ns, 20).catch(() => [])
  const ultima = l.find((m) => m.type === 'in')
  if (!ultima || Date.now() / 1000 - Number(ultima.ts) > 10 * 60) return
  // só a chamada da mensagem mais nova responde
  const minha = Number(b.recebido_em ?? 0)
  if (minha && Number(ultima.ts) > minha + 3) return
  if (ultima.msg_type !== 'text') {
    if (ultima.msg_type === 'audio') await etiquetar(contato.user_ns, 'precisa-humano')
    return
  }
  const historico = [...l].reverse().slice(-14).map((m) => {
    const quem = m.type === 'in' ? 'Lead' : 'Victor'
    const t = m.content || (m.payload?.text ?? '') || `[${m.msg_type}]`
    return `${quem}: ${String(t).slice(0, 600)}`
  }).join('\n')
  const etapa2 = contato.tags.includes('etapa-2-enviada')
  const r = await responderConversa(historico, etapa2)
  const atual = await contatoPorNs(contato.user_ns)
  if (!atual || atual.pausado || atual.agente) return
  if (r.intencao === 'abriu_conta' && !etapa2) await mandarFluxo(contato.user_ns, SUBFLUXO.etapa2)
  else if (r.resposta?.trim()) await mandarTexto(contato.user_ns, r.resposta.trim())
  if (r.intencao === 'precisa_humano') await etiquetar(contato.user_ns, 'precisa-humano')
  await registrar('mensagem', tel, null, true, { intencao: r.intencao, ia: r.ia, pergunta: String(ultima.content ?? '').slice(0, 300), resposta: String(r.resposta ?? '').slice(0, 600) })
}

/* ------------------------------------------------------------------ entrada */
Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ erro: 'só POST' }, 405)
  const { NICOCHAT_WEBHOOK_SEGREDO } = await config()
  if (!NICOCHAT_WEBHOOK_SEGREDO || req.headers.get('x-segredo') !== NICOCHAT_WEBHOOK_SEGREDO) return json({ erro: 'não autorizado' }, 401)
  const b = await req.json().catch(() => ({})) as Record<string, any>
  b.recebido_em = Math.floor(Date.now() / 1000)
  const tarefas: Record<string, (b: any) => Promise<void>> = {
    aprovado: aoAprovar, print: aoPrint, etapa3: aoEtapa3, 'etapa3-enviada': aoEtapa3Enviada, mensagem: aoMensagem, etapa2: aoEtapa2,
  }
  if (b.acao === 'teste-ia') {
    // conferência de saúde: a I.A. responde? (sem mandar nada a ninguém)
    const saida: Record<string, unknown> = {}
    try { saida.claude = await claudeJson(SISTEMA_CONVERSA, [{ type: 'text', text: 'Lead: quanto custa?' }], ESQUEMA_CONVERSA, 'low') } catch (e) { saida.claude_erro = String((e as Error).message).slice(0, 300) }
    try { saida.gemini = await geminiJson(SISTEMA_CONVERSA, [{ text: 'Lead: quanto custa?' }]) } catch (e) { saida.gemini_erro = String((e as Error).message).slice(0, 300) }
    return json(saida)
  }
  if (b.acao === 'audio') {
    // síncrono: o workflow do agente espera o texto para continuar a conversa
    const r = await transcreverAudio(b).catch((e) => ({ texto: '', erro: String((e as Error)?.message ?? e).slice(0, 200) }))
    await registrar('audio', digitos(b.telefone), null, !!r.texto, { caracteres: r.texto.length, erro: r.erro ?? null })
    return json({ texto: r.texto || '(não consegui entender o áudio)', ok: !!r.texto })
  }
  const tarefa = tarefas[String(b.acao)]
  if (!tarefa) return json({ erro: 'ação desconhecida' }, 400)
  const trabalho = tarefa(b).catch(async (e) => {
    console.error(b.acao, e)
    await registrar(String(b.acao), digitos(b.telefone), b.user_id ?? null, false, { erro: String((e as Error)?.message ?? e).slice(0, 400) })
  })
  // responde na hora (o NicoChat não espera a I.A.) e termina o trabalho em segundo plano
  // @ts-ignore EdgeRuntime existe no Supabase
  if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(trabalho); else await trabalho
  return json({ ok: true })
})
