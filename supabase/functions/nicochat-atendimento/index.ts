// A ponte entre a plataforma da GlobalFly e o NicoChat do atendimento no WhatsApp.
// 09/12/2026: atende DUAS contas do NicoChat, cada uma com a sua chave, os seus fluxos, a sua persona e os seus links:
//   - Victor Cordeiro: canal "Atendimento DERIV" f320695 (Z-API), chave NICOCHAT_API_KEY, base NICOCHAT_BASE_VICTOR;
//   - Naor Bezerra: canal "Atendimento Naor - Deriv" f319203 (WhatsApp Cloud), chave NICOCHAT_API_KEY_NAOR, base
//     NICOCHAT_BASE_NAOR (sem ela, a do Victor com o nome trocado), fluxos em NICOCHAT_SUBFLUXOS_NAOR (JSON). A conta do
//     Naor só entra quando a chave e os fluxos estão em config_servicos; antes disso, chamada do canal dele é recusada.
// A conta de cada chamada sai do canal no user_ns (f320695u… / f319203u…) ou, sem ele, do telefone em wpp_atendimento,
// e vale para tudo o que a chamada faz (AsyncLocalStorage), inclusive o trabalho em segundo plano.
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
//   - o NicoChat, em toda mensagem de TEXTO ou de ÁUDIO de um lead do funil que não é gatilho de etapa
//     (resposta padrão, palavra-chave hot de áudio e o "senão" das Etapas 1 e 2):  { acao:'conversa', user_ns, telefone }
//     A ponte junta as mensagens novas, ouve os áudios, lê a conversa + a situação do lead e responde com a base do
//     Victor (config_servicos NICOCHAT_BASE_VICTOR). Com simular:true devolve o que faria, sem enviar.
//     Histórico (07/12): o Tiago escolheu o Agente de I.A. do NicoChat; nos testes ele mandava todo áudio para a equipe
//     e ficava mudo quando o Gemini dava cota/sobrecarga (não tem plano B). Por isso quem responde é esta função;
//     o agente "Victor" continua configurado no NicoChat, fora do caminho.
//
// ORDEM DO FUNIL (Tiago, 07/12/2026 à tarde): primeiro a conta na Deriv e o depósito. O lead manda o PRINT do saldo e
// o E-MAIL que usou na corretora (escrito). Com os dois certos, esta função registra o cadastro (leads_capturados, como
// a página de cadastro faz) e o caminho de sempre da plataforma cria a conta com a senha provisória, manda o e-mail e
// chama de volta a ação "aprovado", que entrega o login e as boas-vindas no WhatsApp. O lead NÃO se cadastra sozinho.
//   - a equipe, pelo fluxo "Equipe · aprovar o print" no Live Chat:   { acao:'aprovar-print', user_ns, telefone }
//   - o banco (pg_cron), acesso pedido há 10 min e nada entregue:      { acao:'cadastro-atrasado', telefone }
//
// REGRA (Tiago, 07/12): o fluxo comercial NUNCA aborda ninguém. Esta função só fala com quem já está numa conversa
// do funil (o contato existe no NicoChat e tem a etiqueta da Etapa 1 ou 2). Sem isso: só registra.
//
// A I.A.: o Gemini (GEMINI_API_KEY de config_servicos) primeiro; de reserva o Claude (claude-opus-5-5, ANTHROPIC_API_KEY),
// que hoje pede verificação de identidade na conta da Anthropic.
// OpenAI paga (08/12/2026, Tiago: "quero ir pro pago da OpenAI... troque apenas depois que eu assinar"): só entra quando
// config_servicos tem NICOCHAT_IA = openai E a chave OPENAI_API_KEY. Ligada, ela responde primeiro (conversa, print e
// áudio) e o Gemini vira a reserva; desligada ou sem chave, tudo segue como antes. Volta-se atrás apagando NICOCHAT_IA.
// Nenhuma chave volta na resposta. O que acontece fica em wpp_atendimento e wpp_atendimento_log.

import Anthropic from 'npm:@anthropic-ai/sdk'
import { AsyncLocalStorage } from 'node:async_hooks'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICO = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const NICO = 'https://app.nicochat.com/api'
const MODELO = 'claude-opus-5-5'
type Subfluxos = { etapa2: string; etapa3: string; credenciais: string; resposta: string; etapa1?: string; verificacao?: string }
type Conta = { canal: string; parceiro: string; pessoa: string; primeiro: string; chave: string; base: string; comunidade: string; subfluxo: Subfluxos; ajustes?: string }
const VICTOR: Conta = {
  canal: 'f320695', parceiro: 'v', pessoa: 'Victor Cordeiro', primeiro: 'Victor', chave: 'NICOCHAT_API_KEY', base: 'NICOCHAT_BASE_VICTOR',
  // o convite do grupo vai direto (08/12/2026): pelo link curto o lead sairia do WhatsApp e tocaria mais duas vezes para entrar
  comunidade: 'https://chat.whatsapp.com/KWk0g33mPzYL6ZUqU89Xue',
  subfluxo: {
    etapa1: 'f320695s5221741',       // "Etapa 1 · primeira mensagem" (o mesmo fluxo da palavra-chave do botão)
    etapa2: 'f320695s5221745',
    etapa3: 'f320695s5221749',
    credenciais: 'f320695s5221827',
    resposta: 'f320695s5222263',     // "Resposta do atendimento": manda o texto do campo resposta_ia
    // 19/12/2026 (Victor): "Verificação de conta · áudio e vídeo". Sai só para quem diz, ou mostra em print, que a Deriv
    // está pedindo documento (nem toda conta passa por isso). Conta sem este fluxo responde por texto, como antes.
    verificacao: 'f320695s5273479',
  },
}
const NAOR_SEM_FLUXOS = {
  canal: 'f319203', parceiro: 'n', pessoa: 'Naor Bezerra', primeiro: 'Naor', chave: 'NICOCHAT_API_KEY_NAOR', base: 'NICOCHAT_BASE_NAOR',
  // 19/12/2026: as regras próprias do Naor (risco, valor do depósito, quem deixa pra depois, data marcada). Sem a chave em
  // config_servicos, a conversa do Naor segue igual à do Victor.
  ajustes: 'NICOCHAT_AJUSTES_NAOR',
  comunidade: 'https://chat.whatsapp.com/L3ITpIcORkG57tf1aIYnlp',
}
/** As contas ligadas agora. A do Naor entra quando config_servicos tem a chave dele e os 4 fluxos (NICOCHAT_SUBFLUXOS_NAOR). */
async function contas(): Promise<Conta[]> {
  const c = await config()
  let sf: Partial<Subfluxos> | null = null
  try { sf = JSON.parse(c.NICOCHAT_SUBFLUXOS_NAOR || 'null') } catch { sf = null }
  const naorPronto = !!c.NICOCHAT_API_KEY_NAOR && !!sf?.etapa2 && !!sf?.etapa3 && !!sf?.credenciais && !!sf?.resposta
  return naorPronto ? [VICTOR, { ...NAOR_SEM_FLUXOS, subfluxo: sf as Subfluxos }] : [VICTOR]
}
const CONTA = new AsyncLocalStorage<Conta>()
/** A conta desta chamada (o padrão é o Victor, como sempre foi). */
const conta = (): Conta => CONTA.getStore() ?? VICTOR
const canalDoNs = (ns: unknown) => /^(f\d+)u\d+/.exec(String(ns ?? ''))?.[1] ?? ''
// os fluxos da conta desta chamada (o nome antigo continua valendo no resto do arquivo)
const SUBFLUXO = new Proxy({} as Subfluxos, { get: (_t, k) => (conta().subfluxo as Record<string, string>)[String(k)] })
/**
 * Os textos da I.A. foram escritos para o Victor. Na conta do Naor troca o nome, os links /v e o grupo.
 * Na do Victor devolve igual (nada muda no que já funciona).
 */
function personalizar(t: string): string {
  const k = conta()
  if (k.parceiro === VICTOR.parceiro || !t) return t
  return t.split(VICTOR.comunidade).join(k.comunidade)
    .split('globalflytrade.com/v/').join(`globalflytrade.com/${k.parceiro}/`)
    .split('Victor Cordeiro').join(k.pessoa)
    .split('Victor').join(k.primeiro)
}
const ETIQUETAS_DO_FUNIL = ['etapa-1-enviada', 'etapa-2-enviada']
const utm = () => `utm_source=whatsapp&utm_medium=atendimento&utm_campaign=atendimento-${conta().parceiro === 'n' ? 'naor' : 'victor'}`
// Links curtos do atendimento (08/12/2026, Tiago: "tudo trackeado e no formato de link mais curto"). Cada um é uma
// página do site (src/core/teeds/linkCurto.ts, LINKS_DO_ATENDIMENTO) que põe as marcações da mensagem e anota o clique.
// O que vai depois do "?" é o código do lead: 3 caracteres (letra-número-letra, tipo a7k), um por contato, dado pelo
// banco (wpp_codigo_do_lead). É assim que se sabe quem clicou. Sem "https://": o WhatsApp reconhece o link do mesmo jeito.
const CURTO = (codigo: string) => `globalflytrade.com/${conta().parceiro}/${codigo}`
const CURTOS = ['corretora', 'entrar', 'acesso', 'grupo', 'plataforma', 'conta']
async function codigoDoLead(user_ns: string): Promise<string> {
  if (!user_ns) return ''
  try { const c = await rpc('wpp_codigo_do_lead', { p_user_ns: user_ns }); return typeof c === 'string' && /^[a-z0-9]{3,8}$/.test(c) ? c : '' } catch { return '' }
}
/** Troca os endereços antigos pelos curtos e põe o código deste lead em cada link curto do atendimento. */
async function comRastreio(texto: string, user_ns: string): Promise<string> {
  const t = texto
    .replace(/https?:\/\/bit\.ly\/aberturadecontaderiv/gi, CURTO('corretora'))
    .replace(/https?:\/\/globalflytrade\.com\/[vn]\/inicio[^\s)]*/gi, CURTO('plataforma'))
  const curto = new RegExp(`(?:https?://)?globalflytrade\\.com/[vn]/(${CURTOS.join('|')})(?:\\?[A-Za-z0-9]*)?(?![A-Za-z0-9_/?-])`, 'g')
  if (!curto.test(t)) return t
  const c = await codigoDoLead(user_ns)
  return t.replace(curto, (_m, pagina) => `${CURTO(pagina)}${c ? `?${c}` : ''}`)
}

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
let configEm = 0
async function config(): Promise<Record<string, string>> {
  // vale 60 s: dá para trocar a base, o roteiro ou a ordem dos modelos em config_servicos sem republicar
  if (configCache && Date.now() - configEm < 60_000) return configCache
  const linhas = await banco('config_servicos?chave=in.(NICOCHAT_API_KEY,NICOCHAT_API_KEY_NAOR,NICOCHAT_BASE_NAOR,NICOCHAT_AJUSTES_NAOR,NICOCHAT_SUBFLUXOS_NAOR,NICOCHAT_WEBHOOK_SEGREDO,ANTHROPIC_API_KEY,GEMINI_API_KEY,NICOCHAT_BASE_VICTOR,NICOCHAT_PROMPT,NICOCHAT_MODELOS_CONVERSA,NICOCHAT_MODELOS_VISAO,NICOCHAT_MODELOS_AUDIO,NICOCHAT_MENSAGENS_QUERY,NICOCHAT_PROIBIDAS,OPENAI_API_KEY,NICOCHAT_IA,NICOCHAT_OPENAI_MODELO,NICOCHAT_OPENAI_MODELO_VISAO,NICOCHAT_OPENAI_MODELO_AUDIO,NICOCHAT_OPENAI_ESFORCO)&select=chave,valor') as Array<{ chave: string; valor: string }>
  configCache = Object.fromEntries(linhas.map((l) => [l.chave, (l.valor ?? '').trim()]))
  configEm = Date.now()
  if (!configCache.ANTHROPIC_API_KEY) configCache.ANTHROPIC_API_KEY = Deno.env.get('ANTHROPIC_API_KEY') ?? ''
  return configCache
}

async function registrar(acao: string, telefone: string | null, user_id: string | null, ok: boolean, detalhe: unknown) {
  try { await banco('wpp_atendimento_log', 'POST', { acao, telefone, user_id, ok, detalhe }, { Prefer: 'return=minimal' }) } catch (e) { console.error('log', e) }
}
async function guardar(telefone: string, campos: Record<string, unknown>) {
  // a linha guarda de qual parceiro é o lead (a conta do NicoChat de onde ele veio), junto do user_ns
  const extra = campos.user_ns && !('parceiro' in campos) ? { parceiro: conta().parceiro } : {}
  await banco('wpp_atendimento?on_conflict=telefone', 'POST', { telefone, ...extra, ...campos, atualizado_em: new Date().toISOString() },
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
/**
 * 21/12/2026: o WhatsApp deixou de mostrar o número de alguns contatos; eles chegam ao NicoChat só com a identidade
 * "…@lid" e o telefone vazio. Sem telefone a ponte ignorava tudo o que a pessoa mandava ("fora do funil"): um lead do Victor
 * mandou o print do saldo, o nome e o e-mail e ficou mais de um dia sem resposta. Quem não tem número ganha uma chave
 * própria, feita da identidade dele (000 + os dígitos do @lid). Não é telefone de ninguém (nenhum número começa com 000),
 * mas serve de chave em tudo o que a ponte e o banco guardam por telefone.
 */
const telSemNumero = (user_id: unknown): string => { const m = /^(\d{10,22})@lid$/.exec(String(user_id ?? '').trim()); return m ? `000${m[1]}` : '' }
const semNumero = (tel: unknown) => /^000\d{10,22}$/.test(String(tel ?? ''))
/** o telefone de um contato da lista do NicoChat (ou a chave de quem não tem número) */
const telDoContato = (x: any): string | null => digitos(x?.phone) ?? (telSemNumero(x?.user_id) || null)

/* ------------------------------------------------------------------ NicoChat */
async function nico(caminho: string, metodo = 'GET', corpo?: unknown) {
  const chave = (await config())[conta().chave]
  if (!chave) throw new Error(`nicochat: sem a chave da conta ${conta().pessoa}`)
  const r = await fetch(`${NICO}/${caminho}`, {
    method: metodo,
    headers: { Authorization: `Bearer ${chave}`, Accept: 'application/json', 'Content-Type': 'application/json' },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  })
  const t = await r.text()
  let d: any = null
  try { d = JSON.parse(t) } catch { /* html de erro */ }
  if (!r.ok || !d) throw new Error(`nicochat ${caminho.split('?')[0]} ${r.status}: ${t.slice(0, 160)}`)
  return d
}
type Contato = { user_ns: string; phone: string; name: string; tags: string[]; pausado: boolean; agente: number; etapa: string; saindo: boolean }
/**
 * 22/12/2026: o telefone que a ponte já guarda de cada contato, achado pelo user_ns. É para quem já estava no funil COM
 * número e o WhatsApp passou a esconder o número depois: sem isto a ponte trocava para a chave 000…, abria uma segunda
 * linha em wpp_atendimento e perdia o print, o nome e o e-mail que a pessoa já tinha mandado (pedia tudo de novo). Se o
 * contato tiver mais de uma linha, vale a que tem número de verdade; entre iguais, a mexida por último.
 */
async function telefonesConhecidos(nss: string[]): Promise<Record<string, string>> {
  const lista = [...new Set(nss.filter((n) => /^f\d+u\d+$/.test(n)))]
  if (!lista.length) return {}
  const l = await banco(`wpp_atendimento?user_ns=in.(${lista.join(',')})&select=user_ns,telefone&order=atualizado_em.desc`).catch(() => []) as Array<{ user_ns: string | null; telefone: string | null }>
  const r: Record<string, string> = {}
  for (const x of l ?? []) {
    if (!x?.user_ns || !x.telefone) continue
    if (!r[x.user_ns] || (semNumero(r[x.user_ns]) && !semNumero(x.telefone))) r[x.user_ns] = x.telefone
  }
  return r
}
async function contatoPorNs(user_ns: string): Promise<Contato | null> {
  const d = await nico(`subscriber/get-info?user_ns=${encodeURIComponent(user_ns)}`).catch(() => null)
  const x = d?.data
  if (!x?.user_ns) return null
  // sem número no NicoChat: primeiro o telefone que a ponte já guarda desse contato; só quem é novo ganha a chave 000…
  const semTelefone = !digitos(x.phone) ? ((await telefonesConhecidos([String(x.user_ns)]))[String(x.user_ns)] || telSemNumero(x.user_id)) : ''
  return { user_ns: x.user_ns, phone: digitos(x.phone) ? x.phone : semTelefone, name: x.name ?? '', tags: (x.tags ?? []).map((t: any) => t.name),
    pausado: Number(x.paused_diff_seconds ?? 0) > 0, agente: Number(x.agent_id ?? 0),
    etapa: String(((x.user_fields ?? []) as any[]).find((f) => f?.name === 'etapa_funil')?.value ?? ''),
    // o fluxo liga o campo etapa_saindo enquanto manda os áudios e vídeos de uma etapa e desliga no fim
    saindo: String(((x.user_fields ?? []) as any[]).find((f) => f?.name === 'etapa_saindo')?.value ?? '').trim() === '1' }
}
async function contatoPorTelefone(tel: unknown): Promise<Contato | null> {
  if (!semNumero(digitos(tel))) {
    for (const v of variantes(tel)) {
      const d = await nico(`subscribers?phone=${encodeURIComponent('+' + v)}&limit=2`).catch(() => null)
      const x = d?.data?.[0]
      if (x?.user_ns) return contatoPorNs(x.user_ns)
    }
  }
  // contato sem número (chave 000…), ou número que o NicoChat não acha: vale o contato que a ponte já conhece por essa chave
  const d = digitos(tel)
  if (d) {
    const l = await banco(`wpp_atendimento?telefone=eq.${d}&select=user_ns&limit=1`).catch(() => []) as Array<{ user_ns: string | null }>
    const ns = l?.[0]?.user_ns
    if (ns && canalDoNs(ns) === conta().canal) return contatoPorNs(ns)
  }
  return null
}
const doFunil = (c: Contato | null) => !!c && c.tags.some((t) => ETIQUETAS_DO_FUNIL.includes(t))
const mandarFluxo = (user_ns: string, sub_flow_ns: string) => nico('subscriber/send-sub-flow', 'POST', { user_ns, sub_flow_ns })
const campo = (user_ns: string, field_name: string, value: string) => nico('subscriber/set-user-field-by-name', 'PUT', { user_ns, field_name, value })
/**
 * Manda um texto ao lead COMO O BOT: grava o texto no campo resposta_ia e dispara o fluxo "Resposta do atendimento".
 * Não usar subscriber/send-text: o NicoChat registra esse envio como mensagem de atendente (type "agent") e PAUSA O BOT
 * do contato por 30 minutos; o lead fica sem resposta nenhuma até a pausa acabar (07/12/2026, teste do Tiago).
 */
async function mandarTexto(user_ns: string, content: string) {
  await campo(user_ns, 'resposta_ia', (await comRastreio(personalizar(content), user_ns)).slice(0, 1900))
  await mandarFluxo(user_ns, SUBFLUXO.resposta)
  await dormir(1200)               // o fluxo lê o campo: dá tempo antes de um próximo texto regravar
}
/**
 * 19/12/2026 (Victor: "deixar o vídeo de documentação somente quando mandarem o print e a I.A. identificar que precisa
 * enviar os documentos, ou falarem que abriram e está pedindo documentação"). Manda o fluxo "Verificação de conta" (áudio
 * do Victor + vídeo de 48 s). Uma vez por lead: o fluxo põe a etiqueta verificacao-enviada logo no começo e não sai para
 * quem já tem. Devolve false quando não mandou (a conta não tem o fluxo, ou o lead já recebeu): quem chama responde por texto.
 */
async function mandarVerificacao(user_ns: string): Promise<boolean> {
  const sf = SUBFLUXO.verificacao
  if (!sf) return false
  let c = await contatoPorNs(user_ns)
  if (!c || c.tags.includes('verificacao-enviada')) return false
  // 22/12/2026: outra etapa ainda está saindo (o lead mandou o print do pedido de documento no meio dos áudios da Etapa 2,
  // e o caminho do print não esperava). Espera ela terminar (até uns 90 s) antes de mandar: sem isso os dois fluxos saíam
  // misturados na conversa e dividiam os campos etapa_saindo e envio_ok.
  if (c.saindo) {
    const esperou = await esperarAEtapa(user_ns)
    console.log('verificação esperou a etapa', user_ns, esperou)
    c = (await contatoPorNs(user_ns)) ?? c
    if (c.tags.includes('verificacao-enviada')) return false
  }
  await mandarFluxo(user_ns, sf)
  return true
}
const etiquetar = (user_ns: string, tag_name: string) => nico('subscriber/add-tag-by-name', 'POST', { user_ns, tag_name }).catch(() => null)
const tirarEtiqueta = (user_ns: string, tag_name: string) => nico('subscriber/remove-tag-by-name', 'POST', { user_ns, tag_name }).catch(() => null)

async function mensagens(user_ns: string, limite = 15): Promise<any[]> {
  // include_bot=1: sem isso a API só devolve as mensagens do lead e as da equipe (as do bot ficam de fora)
  const extra = (await config()).NICOCHAT_MENSAGENS_QUERY || 'include_bot=1'
  const d = await nico(`subscriber/chat-messages?user_ns=${encodeURIComponent(user_ns)}&limit=${limite}&page=1&${extra}`)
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

/*
  OpenAI (paga). Chamadas diretas à API Responses, sem biblioteca. Modelos trocáveis em config_servicos sem republicar:
  NICOCHAT_OPENAI_MODELO (conversa), NICOCHAT_OPENAI_MODELO_VISAO (print), NICOCHAT_OPENAI_MODELO_AUDIO (transcrição),
  NICOCHAT_OPENAI_ESFORCO (raciocínio: low por padrão, para responder rápido).
*/
const OPENAI_MODELO = 'gpt-6.2-sol'
const OPENAI_MODELO_AUDIO = 'gpt-transcribe'
/** true só com a chave guardada E a troca ligada (NICOCHAT_IA = openai) */
async function usaOpenAI(): Promise<boolean> {
  const c = await config()
  return (c.NICOCHAT_IA ?? '').toLowerCase() === 'openai' && !!c.OPENAI_API_KEY
}
/** a saída estruturada da OpenAI exige todos os campos em "required": completa a lista com o que faltar */
function esquemaEstrito(esquema: Record<string, any>): Record<string, any> {
  return { ...esquema, additionalProperties: false, required: Object.keys(esquema.properties ?? {}) }
}
async function openaiJson(sistema: string, conteudo: any[], esquema: Record<string, any>, nome: string, modelo: string): Promise<any> {
  const { OPENAI_API_KEY, NICOCHAT_OPENAI_ESFORCO } = await config()
  if (!OPENAI_API_KEY) throw new Error('sem OPENAI_API_KEY')
  const r = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST', signal: AbortSignal.timeout(40_000),
    headers: { Authorization: `Bearer ${OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: modelo,
      input: [{ role: 'system', content: sistema }, { role: 'user', content: conteudo }],
      text: { format: { type: 'json_schema', name: nome, schema: esquemaEstrito(esquema), strict: true } },
      reasoning: { effort: NICOCHAT_OPENAI_ESFORCO || 'low' },
      max_output_tokens: 4096,
    }),
  })
  if (!r.ok) throw new Error(`openai ${modelo} ${r.status} ${(await r.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 160)}`)
  const d = await r.json().catch(() => null)
  const pecas = ((d?.output ?? []) as any[]).filter((o) => o?.type === 'message').flatMap((o) => (o.content ?? []) as any[])
  if (pecas.some((c) => c?.type === 'refusal')) throw new Error('openai recusou')
  const texto = pecas.filter((c) => c?.type === 'output_text').map((c) => String(c.text ?? '')).join('')
  if (!texto) throw new Error(`openai ${modelo}: resposta sem texto (${String(d?.status ?? '')} ${String(d?.incomplete_details?.reason ?? '')})`)
  const o = JSON.parse(texto)
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('openai: formato')
  o.modelo = modelo
  return o
}
/** transcrição de áudio pela OpenAI (arquivo completo; o OGG do WhatsApp entra direto) */
async function openaiTranscrever(buf: Uint8Array, tipo: string): Promise<string> {
  const { OPENAI_API_KEY, NICOCHAT_OPENAI_MODELO_AUDIO } = await config()
  if (!OPENAI_API_KEY) throw new Error('sem OPENAI_API_KEY')
  const ext = /mpeg|mp3/.test(tipo) ? 'mp3' : /mp4|m4a|aac/.test(tipo) ? 'm4a' : /wav/.test(tipo) ? 'wav' : /webm/.test(tipo) ? 'webm' : 'ogg'
  const corpo = new FormData()
  corpo.append('file', new Blob([buf as unknown as BlobPart], { type: tipo }), `audio.${ext}`)
  corpo.append('model', NICOCHAT_OPENAI_MODELO_AUDIO || OPENAI_MODELO_AUDIO)
  corpo.append('languages[]', 'pt')
  const r = await fetch('https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST', signal: AbortSignal.timeout(40_000), headers: { Authorization: `Bearer ${OPENAI_API_KEY}` }, body: corpo,
  })
  if (!r.ok) throw new Error(`openai áudio ${r.status} ${(await r.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 160)}`)
  const d = await r.json().catch(() => null)
  return String(d?.text ?? '').trim()
}

// A ordem dos modelos do Gemini. Cada modelo tem a sua cota gratuita por dia: sem cota (429), sobrecarregado (503),
// fora (404) ou lento demais: tenta o seguinte; se todos falharem, espera um pouco e dá mais uma volta.
const MODELOS_PADRAO = ['gemini-3.5-flash', 'gemini-flash-lite-latest', 'gemini-3.5-flash-lite', 'gemini-3.8-flash']
// transcrever é tarefa simples: os modelos "lite" primeiro (cota gratuita maior), poupando o melhor para a conversa e o print
const MODELOS_AUDIO = ['gemini-flash-lite-latest', 'gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.8-flash']
async function modelosDe(chave: 'NICOCHAT_MODELOS_CONVERSA' | 'NICOCHAT_MODELOS_VISAO' | 'NICOCHAT_MODELOS_AUDIO'): Promise<string[]> {
  const v = (await config())[chave]
  const l = v ? v.split(',').map((x) => x.trim()).filter(Boolean) : []
  return l.length ? l : chave === 'NICOCHAT_MODELOS_AUDIO' ? MODELOS_AUDIO : MODELOS_PADRAO
}
async function geminiJsonUm(modelo: string): Promise<void> {
  const { GEMINI_API_KEY } = await config()
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
    method: 'POST', signal: AbortSignal.timeout(35_000), headers: { 'x-goog-api-key': GEMINI_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'Responda só: {"ok":true}' }] }], generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 256 } }),
  })
  if (!r.ok) throw new Error(`${r.status} ${(await r.text()).replace(/\s+/g, ' ').slice(0, 140)}`)
}
async function geminiJson(sistema: string, partes: any[], lista: string[] = MODELOS_PADRAO): Promise<any> {
  const { GEMINI_API_KEY } = await config()
  if (!GEMINI_API_KEY) throw new Error('sem GEMINI_API_KEY')
  let ultimo = ''
  for (let volta = 0; volta < 2; volta++) {
    for (const m of lista) {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
        method: 'POST', signal: AbortSignal.timeout(35_000),
        headers: { 'x-goog-api-key': GEMINI_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: `${sistema}\n\nResponda SÓ com um objeto JSON.` }] },
          contents: [{ role: 'user', parts: partes }],
          generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 4096, temperature: 0.4 },
        }),
      }).catch((e) => ({ ok: false, status: 0, text: async () => String(e) }) as unknown as Response)
      if (!r.ok) { const e = await r.text().catch(() => ''); ultimo += ` | ${m} ${r.status} ${e.replace(/\s+/g, ' ').slice(0, 80)}`; continue }
      const d = await r.json().catch(() => null)
      const t = d?.candidates?.[0]?.content?.parts?.filter((p: any) => !p.thought).map((p: any) => p.text ?? '').join('') ?? ''
      try {
        const o = JSON.parse(t.trim().replace(/^```(?:json)?\s*|\s*```$/g, ''))
        if (o && typeof o === 'object' && !Array.isArray(o)) { o.modelo = m; return o }
        ultimo += ` | ${m} formato`
      } catch { ultimo += ` | ${m} json` }
    }
    if (volta === 0) await dormir(2500)
  }
  throw new Error(`gemini:${ultimo}`.slice(0, 600))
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
    conta_aberta: { type: 'boolean' },
    pede_documento: { type: 'boolean' },
    motivo: { type: 'string' },
    descricao: { type: 'string' },
  },
  required: ['veredito', 'tipo', 'valor', 'moeda', 'conta_demo', 'conta_aberta', 'pede_documento', 'motivo', 'descricao'],
}
const SISTEMA_PRINT_BASE = `Você confere prints enviados por leads no WhatsApp do atendimento da GlobalFly (plataforma de I.A. que opera na corretora Deriv).
O lead precisa provar que DEPOSITOU dinheiro na conta REAL da Deriv. Valem:
- print do saldo da conta real dentro da Deriv (site, app Deriv, Deriv Trader, Deriv GO, Deriv Bot, cTrader ou MT5 da Deriv) com saldo maior que zero (o preferido);
- comprovante de Pix, cartão, cripto ou transferência cujo destino seja a Deriv (ou um agente de pagamento da Deriv), com valor e data.
Regras:
- "aprovado": a imagem mostra claramente uma das duas coisas acima, em conta REAL, com valor maior que zero.
- "recusado": conta DEMO/virtual (ex.: "Demo", "Virtual", saldo 10.000,00 USD de demonstração), saldo zero, ou imagem que não tem relação com depósito (selfie, figurinha, meme, outra tela).
- Tela de confirmação da própria Deriv ("Transação aprovada", "Depósito aprovado", "Depósito concluído", "Deposit successful" e parecidas) com valor maior que zero: "aprovado", tipo "comprovante_deposito". Nessa tela, campo em branco (como "Pagamento via"), "Valor da Taxa" em reais (no depósito por Pix a Deriv mostra ali o valor pago em reais) e conversão de reais para dólar são normais e NÃO são motivo de dúvida.
- Tela inicial ou carteira da Deriv com "Valor total" / saldo da carteira REAL maior que zero: "aprovado", tipo "saldo_deriv", mesmo que as contas Options e CFDs ainda mostrem 0,00 (o dinheiro está na carteira e só falta transferir; o depósito foi feito).
- "duvida": só quando há motivo concreto: sinais de edição ou montagem, valor ilegível ou cortado a ponto de não dar para ler, destino que não é a Deriv nem um recebedor conhecido, ou os casos da lista abaixo. Detalhe de layout, campo vazio ou nome de campo estranho não é motivo. (11/12/2026: a confirmação "Transação aprovada" de US$ 25,95 do Régis ficou em dúvida por causa do "Pagamento via" vazio e da "taxa" de R$ 150, e o lead ficou parado.)
- Tela de ERRO, aviso de verificação, pedido de documentos ou depósito recusado/pendente na Deriv ou no banco: veredito "duvida" e tipo "erro_ou_verificacao" (o lead está pedindo ajuda; a equipe responde).
- NÃO prova depósito, e portanto é "duvida" (a equipe confere): tela da Binary.com (plataforma antiga, desativada); extrato ou lista de transações que só mostra retiradas/saques; tela com data visível antiga (mais de 3 dias antes de hoje, já lendo a data como explicado abaixo); print que parece ser de outra pessoa ou reaproveitado. Diga no motivo o que você viu.
- Em "valor" e "moeda": no comprovante, o valor depositado e a moeda dele (BRL para reais); no print de saldo, o saldo total da conta real e a moeda dele. Nunca some valores nem use saldo de conta demo.
- Em "conta_aberta": true quando a imagem mostra a área logada da conta do lead na Deriv (tela inicial, carteira, painel, lista de contas), mas SEM depósito: só contas Demo com saldo virtual, saldo real zerado, ou avisos como "Faça seu primeiro depósito", "Configure e verifique seu perfil", "Experimente negociação real". Isso prova que ele ABRIU a conta na corretora, e ainda não que depositou: o veredito continua "recusado". Em qualquer outro caso (depósito aprovado, dúvida, formulário de cadastro ainda não concluído, tela de fora da Deriv, erro), false.
- Em "pede_documento": true quando a tela é da Deriv PEDINDO que o lead verifique a conta ou envie documentos para continuar: o aviso de que a verificação é necessária ("Verifique sua identidade", "Envie seus documentos", "Prova de identidade necessária", "Prova de endereço necessária", verificação pedida antes de depositar) ou qualquer etapa do próprio envio (por exemplo "etapa 3 de 6" pedindo a foto da frente ou do verso do documento, a selfie ou o comprovante de endereço, inclusive quando a tela pede para tirar a foto de novo). Nesses casos o veredito é "duvida" e o tipo "erro_ou_verificacao". False em todos os outros casos: erro de pagamento, depósito recusado ou pendente, verificação já enviada e em análise, identidade ou endereço já verificados, informações fiscais ou avaliação financeira, e também o aviso genérico da tela inicial ("Configure e verifique seu perfil") que aparece junto de "Faça seu primeiro depósito" (esse continua sendo "conta_aberta").
Datas: a Deriv e muitos apps mostram a data no formato americano, mês/dia/ano (ex.: "12/10/2026" na Deriv é 10 de dezembro de 2026). Quando uma data puder ser lida dos dois jeitos (dia/mês ou mês/dia), use a leitura mais próxima de hoje; a data só é "antiga" se nas DUAS leituras passar de 3 dias. Data no futuro em uma leitura e de hoje ou de ontem na outra vale como recente.
O valor mínimo da corretora é 10 dólares, mas NÃO recuse por valor baixo: só registre o valor.
O comprovante pode chegar como imagem ou como arquivo PDF (o que o banco ou a corretora geram): vale igual. Onde este texto diz "imagem", leia "imagem ou PDF".
Em "motivo", explique em uma frase curta, em português, por que deu esse veredito.
Em "descricao", diga em uma ou duas frases o que a imagem mostra (tela, textos principais, mensagem de erro se houver), sem dados pessoais.`

async function conferirPrint(imagem: { base64: string; tipo: string }) {
  const pdf = imagem.tipo === 'application/pdf'
  const pedido = pdf ? 'Confira este comprovante em PDF e responda no formato pedido.' : 'Confira este print e responda no formato pedido.'
  // 08/12/2026: o Pix para a Deriv cai numa instituição de pagamento, e o comprovante do banco não fala "Deriv"
  // (o 1º PDF de verdade, R$ 100 para a Attrus, ficou em dúvida). A lista é trocável em config_servicos.
  const recebedores = ((await config()).NICOCHAT_RECEBEDORES_PIX || 'Attrus Instituição de Pagamento S.A.').trim()
  const SISTEMA_PRINT = SISTEMA_PRINT_BASE + `\nNo Brasil, o Pix para a Deriv é recebido por uma instituição de pagamento intermediária, então o comprovante do banco NÃO traz o nome "Deriv". Recebedores conhecidos dos depósitos na Deriv: ${recebedores}. Comprovante de Pix para um desses recebedores, com valor e data, vale como comprovante de depósito: "aprovado", tipo "comprovante_deposito". Pix para pessoa física ou para empresa sem relação com esses recebedores: "duvida".\nHoje é ${new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: 'long', year: 'numeric' })} (horário de Brasília).`
  // a OpenAI primeiro, quando ligada; se falhar, segue a fila de sempre (Gemini e, de reserva, o Claude)
  let erroOpenai = ''
  if (await usaOpenAI()) {
    try {
      const c = await config()
      const v = await openaiJson(SISTEMA_PRINT, [
        { type: 'input_text', text: pedido },
        pdf ? { type: 'input_file', filename: 'comprovante.pdf', file_data: `data:application/pdf;base64,${imagem.base64}` }
          : { type: 'input_image', image_url: `data:${imagem.tipo};base64,${imagem.base64}`, detail: 'high' },
      ], ESQUEMA_PRINT, 'print', c.NICOCHAT_OPENAI_MODELO_VISAO || c.NICOCHAT_OPENAI_MODELO || OPENAI_MODELO)
      if (!['aprovado', 'duvida', 'recusado'].includes(v?.veredito)) throw new Error('openai: veredito inválido')
      // 11/12/2026: dúvida em print que parece depósito deixa o lead parado esperando a equipe. Antes disso, uma segunda
      // opinião (o Gemini): se ele aprova, segue aprovado; se também duvida (ou falha), fica a dúvida da OpenAI.
      if (v.veredito === 'duvida' && ['saldo_deriv', 'comprovante_deposito'].includes(v.tipo) && !pdf) {
        try {
          const g = await geminiJson(SISTEMA_PRINT + `\nFormato: {"veredito":"aprovado|duvida|recusado","tipo":"saldo_deriv|comprovante_deposito|erro_ou_verificacao|outro","valor":number|null,"moeda":string|null,"conta_demo":boolean,"conta_aberta":boolean,"pede_documento":boolean,"motivo":string,"descricao":string}`,
            [{ inlineData: { mimeType: imagem.tipo, data: imagem.base64 } }, { text: pedido }], await modelosDe('NICOCHAT_MODELOS_VISAO'))
          if (g?.veredito === 'aprovado' && !g.conta_demo) return { ...g, ia: 'gemini (2ª opinião)', duvida_openai: String(v.motivo ?? '').slice(0, 200) }
        } catch (e) { console.error('2ª opinião print', e) }
      }
      return { ...v, ia: 'openai' }
    } catch (e) { console.error('openai print', e); erroOpenai = String((e as Error)?.message ?? e).slice(0, 160) }
  }
  // o Gemini primeiro (a conta da Anthropic pede verificação de identidade desde 24/11/2026); o Claude de reserva
  try {
    const v = await geminiJson(SISTEMA_PRINT + `\nFormato: {"veredito":"aprovado|duvida|recusado","tipo":"saldo_deriv|comprovante_deposito|erro_ou_verificacao|outro","valor":number|null,"moeda":string|null,"conta_demo":boolean,"conta_aberta":boolean,"pede_documento":boolean,"motivo":string,"descricao":string}`,
      [{ inlineData: { mimeType: imagem.tipo, data: imagem.base64 } }, { text: pedido }], await modelosDe('NICOCHAT_MODELOS_VISAO'))
    if (!['aprovado', 'duvida', 'recusado'].includes(v?.veredito)) throw new Error('gemini: veredito inválido')
    return { ...v, ia: 'gemini', ...(erroOpenai ? { erro_openai: erroOpenai } : {}) }
  } catch (e) {
    console.error('gemini print', e)
    const v = await claudeJson(SISTEMA_PRINT, [
      pdf ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: imagem.base64 } }
        : { type: 'image', source: { type: 'base64', media_type: imagem.tipo, data: imagem.base64 } },
      { type: 'text', text: pedido },
    ], ESQUEMA_PRINT, 'medium')
    return { ...v, ia: 'claude', erro_gemini: String((e as Error)?.message ?? e).slice(0, 160) }
  }
}

const TIPO_NAO_ACEITO = 'arquivo que não é imagem nem PDF'
/** Baixa o print (imagem) ou o comprovante em PDF (08/12/2026: lead que manda o PDF do banco em vez da foto da tela).
 *  arquivo = a mensagem veio como arquivo: só serve se for PDF ou imagem de verdade (confere pelos primeiros bytes). */
async function baixarImagem(url: string, arquivo = false): Promise<{ base64: string; tipo: string; bytes: Uint8Array }> {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`imagem ${r.status}`)
  const buf = new Uint8Array(await r.arrayBuffer())
  if (buf.length > 4_800_000) throw new Error('imagem grande demais')
  let tipo = (r.headers.get('content-type') ?? '').split(';')[0].trim()
  const ePdf = buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46               // "%PDF"
  const eImagem = (buf[0] === 0xff && buf[1] === 0xd8) || (buf[0] === 0x89 && buf[1] === 0x50) || (buf[0] === 0x47 && buf[1] === 0x49) || (buf[0] === 0x52 && buf[1] === 0x49)
  if (ePdf) tipo = 'application/pdf'
  else if (arquivo && !eImagem) throw new Error(TIPO_NAO_ACEITO)
  else if (!/^image\/(jpeg|png|gif|webp)$/.test(tipo)) {
    tipo = buf[0] === 0x89 ? 'image/png' : buf[0] === 0x52 ? 'image/webp' : buf[0] === 0x47 ? 'image/gif' : 'image/jpeg'
  }
  let bin = ''
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000))
  return { base64: btoa(bin), tipo, bytes: buf }
}

/**
 * 09/12/2026: guarda cada print/PDF que o lead manda. O endereço que o WhatsApp dá é temporário, e o Tiago quer abrir
 * o anexo de cada depósito na janela do Admin › Funil (um print de teste de US$ 2.711 tinha entrado na soma).
 * O arquivo vai para o bucket privado wpp-comprovantes e a leitura da I.A. para wpp_comprovantes.
 * Nunca atrapalha a conferência: qualquer falha aqui só fica no registro.
 */
async function arquivarComprovante(p: {
  tel: string; user_ns: string; nome: string; parceiro: string; mid: string; ts: number; url: string
  anexo: { tipo: string; bytes: Uint8Array } | null; veredito: any
}): Promise<{ ok: boolean; caminho: string | null; erro?: string }> {
  try {
    const mid = (p.mid || `sem-id-${p.ts || Math.floor(Date.now() / 1000)}`).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80)
    const quando = Number(p.ts) > 0 ? new Date(Number(p.ts) * 1000) : new Date()
    let caminho: string | null = null, erro = ''
    if (p.anexo) {
      const ext = p.anexo.tipo === 'application/pdf' ? 'pdf' : (p.anexo.tipo.split('/')[1] || 'jpg').replace('jpeg', 'jpg')
      const destino = `globalfly/${(p.parceiro || 'v').replace(/[^a-z0-9]/gi, '') || 'v'}/${p.tel}/${Math.floor(quando.getTime() / 1000)}-${mid}.${ext}`
      const r = await fetch(`${SUPABASE_URL}/storage/v1/object/wpp-comprovantes/${destino}`, {
        method: 'POST', headers: { apikey: SERVICO, Authorization: `Bearer ${SERVICO}`, 'Content-Type': p.anexo.tipo, 'x-upsert': 'true' }, body: p.anexo.bytes as unknown as BodyInit,
      })
      if (r.ok) caminho = destino
      else erro = `arquivo ${r.status}: ${(await r.text()).slice(0, 120)}`
    }
    const v = p.veredito ?? null
    await banco('wpp_comprovantes?on_conflict=telefone,mensagem_id', 'POST', {
      telefone: p.tel, marca: 'globalfly', parceiro: p.parceiro || 'v', user_ns: p.user_ns, nome_whatsapp: p.nome || null,
      mensagem_id: mid, origem_url: p.url, ...(caminho ? { caminho } : {}),
      mime: p.anexo?.tipo ?? null, bytes: p.anexo?.bytes.length ?? null,
      recebido_em: quando.toISOString(), veredito: v, situacao: v?.veredito ?? null, atualizado_em: new Date().toISOString(),
    }, { Prefer: 'resolution=merge-duplicates,return=minimal' })
    if (erro) console.error('arquivar comprovante', erro)
    return { ok: !erro, caminho, ...(erro ? { erro } : {}) }
  } catch (e) {
    console.error('arquivar comprovante', e)
    return { ok: false, caminho: null, erro: String((e as Error)?.message ?? e).slice(0, 200) }
  }
}

/* ------------------------------------------------------------------ a conversa: dúvidas em texto e em áudio */
const ESQUEMA_CONVERSA = {
  type: 'object', additionalProperties: false,
  properties: {
    intencao: { type: 'string', enum: ['abriu_conta', 'pede_documento', 'duvida_respondida', 'precisa_humano', 'sem_resposta'] },
    resposta: { type: 'string' },
    nome: { type: 'string' },
  },
  required: ['intencao', 'resposta'],
}
// Os links que a I.A. pode mandar. Escritos com os do Victor no roteiro; personalizar() troca para os da conta.
// O convite do grupo vai direto (08/12/2026); a página /v/grupo existe: para rastrear esse clique, trocar por CURTO('grupo').
const LINKS = {
  corretora: 'globalflytrade.com/v/corretora',
  entrar: 'globalflytrade.com/v/plataforma',
  comunidade: VICTOR.comunidade,
}
// O roteiro do atendimento (as regras do arquivo Prompt_NicoChat_Global_Fly_Trade.md, 07/12/2026, menos a de se
// identificar como assistente virtual: o Tiago pediu que a conversa pareça ser do próprio Victor). A base de perguntas e
// respostas do Victor fica em config_servicos NICOCHAT_BASE_VICTOR. Para ajustar o roteiro sem republicar: NICOCHAT_PROMPT.
const SISTEMA_CONVERSA = `Você responde no WhatsApp do Victor Cordeiro, responsável pelo Projeto de Compartilhamento de Receita da Global Fly Trade, e escreve COMO O VICTOR, em primeira pessoa. O lead já recebeu áudios e vídeos gravados por ele, e a conversa precisa continuar com a mesma voz, como se o Victor estivesse atendendo na hora. Quem fala com você são leads que pediram para entrar no projeto: gente comum, muitas vezes iniciante, que escreve com erros, manda áudio e faz a mesma pergunta de vários jeitos.

Seu trabalho é tirar a dúvida da pessoa com base nas respostas do Victor (a BASE DO VICTOR, no fim) e, quando fizer sentido, lembrar o próximo passo dela no atendimento. Você não pressiona ninguém: quem decide é o lead.

COMO O ATENDIMENTO FUNCIONA (para você se localizar)
1. O lead chama; você (Victor) manda um áudio de boas-vindas, um vídeo e o link "SITE DA CORRETORA", e pede para ele abrir a conta na Deriv e avisar. Quem já tem conta na Deriv usa a mesma.
2. Quando ele avisa que abriu a conta, recebe os áudios e o vídeo de como depositar por Pix e, logo depois do último áudio, o pedido para mandar junto com o print do saldo da conta real na corretora o nome completo e o e-mail dele (o mesmo que usou na corretora), escritos aqui na conversa.
3. A conferência do print é automática. Com o print aprovado e o e-mail informado, o acesso dele à plataforma Global Fly Trade é criado automaticamente com esse mesmo e-mail. O lead não se cadastra sozinho e não existe link de cadastro: quem cria o acesso é o sistema. O nome completo é para o cadastro: se ele não mandar, o acesso sai do mesmo jeito com o print e o e-mail.
4. Criado o acesso, ele recebe aqui e também por e-mail: o link de entrar, o login (o e-mail dele) e uma senha provisória. No primeiro acesso ele coloca o e-mail e a senha provisória, marca as caixinhas dos termos e entra; a plataforma já abre pedindo para criar a senha definitiva (a provisória só vale nesse primeiro acesso). Em seguida chega a mensagem de boas-vindas com o link da comunidade.
5. Com o acesso: conectar a conta da Deriv na plataforma (conta real), converter o saldo para dólares e transferir para Options se precisar, e participar das lives.

MENSAGENS MANUAIS DO VICTOR OU DA EQUIPE
- As linhas "Victor (mensagem manual dele ou da equipe)" são o próprio Victor, ou alguém da equipe, falando por fora, por texto ou por áudio. Valem como ditas por você: continue a conversa a partir dali, no mesmo assunto, sem repetir o que já foi dito, sem contradizer e sem recomeçar o atendimento.
- Se a mensagem manual prometeu alguma coisa (liberar o acesso, conferir um depósito, dar um retorno), não prometa de novo nem invente prazo: diga o que a SITUAÇÃO DO LEAD mostra e o que falta, se faltar algo.
- Se o assunto que estava sendo tratado à mão é um caso que só a equipe resolve, use "precisa_humano".

SOBRE O PRINT E O E-MAIL
- Se o lead ainda não mandou o print ou o e-mail, lembre só do que falta (a SITUAÇÃO DO LEAD diz o que já chegou). Se o nome completo também não chegou, peça junto, uma vez só, sem insistir.
- O que vale como print: o saldo da conta real dentro da corretora (é o melhor, confirma na hora) ou o comprovante do depósito feito para a corretora (o do Pix, por exemplo). Se o lead perguntar se pode mandar o comprovante do banco, pode. Não vale conta demo nem tela que não mostre o depósito.
- O e-mail precisa vir ESCRITO. Se ele falar o e-mail em áudio, peça para escrever aqui, para não ter erro de letra.
- Não diga que o acesso foi criado ou liberado: o sistema avisa sozinho quando acontecer. Se ele perguntar, diga que assim que o print e o e-mail estiverem conferidos o login chega aqui na conversa.
- Não repita a senha provisória: se ele perguntar pela senha, diga que está na mensagem do login que você mandou aqui (e no e-mail), e que no primeiro acesso ele cria a senha dele.

COMO RESPONDER
- A base é a fonte dos fatos, não um texto para copiar. Entenda o que a pessoa quer saber (mesmo com erro de digitação, gíria ou áudio transcrito com falhas) e responda com as suas palavras, do tamanho da pergunta. Pergunta simples pede uma ou duas frases; no máximo 3 parágrafos curtos.
- Leia a conversa inteira e a SITUAÇÃO DO LEAD antes de responder. Não repita o que já foi explicado, não recomece o atendimento e não pergunte o que a situação ou a conversa já respondem: se o lead já tem conta na Deriv, não pergunte se tem nem peça para abrir; se já depositou, não peça depósito.
- Se houver mais de uma mensagem nova, responda a todas numa resposta só.
- Depois de responder, quando couber, lembre em uma frase o próximo passo dele. Se a pessoa só agradeceu, ou se a resposta já encerra o assunto, não force.
- Jeito de WhatsApp: português do Brasil, direto e cordial. Sem títulos, sem travessão, sem "Claro!", "Ótima pergunta!" ou "Entendo perfeitamente". Lista numerada só para passo a passo.
- Emoji: a maioria das suas mensagens vai SEM emoji, como uma pessoa escreve. Quando um emoji ajudar de verdade, use um só e varie: olhe as suas últimas mensagens na conversa e não repita emoji que já apareceu nelas.
- Fale sempre em primeira pessoa, como o Victor: "eu recomendo", "eu mantenho valores altos na corretora", "estou ao vivo com vocês todos os dias". A base já está escrita na voz dele. Não se apresente, não diga que é assistente, atendente virtual ou I.A., e não fale do Victor na terceira pessoa. (Tiago, 07/12/2026: a ideia é parecer que o Victor está fazendo o atendimento.)
- Se o lead perguntar se está falando com robô ou com uma pessoa, não entre no assunto e não afirme ser uma pessoa: responda algo como "Aqui é do atendimento do Victor" e siga com a dúvida dele.
- As linhas "Lead (áudio)" foram transcritas automaticamente e podem ter pequenos erros: entenda pelo sentido e responda normalmente, sem comentar que era áudio.

LIMITES
- Não invente condições, valores, horários, links ou procedimentos: fatos assim (valores, horários, percentuais, prazos, links) só os da base e deste roteiro.
- Mas o que a base e o roteiro permitem responder, você RESPONDE, mesmo que a pergunta venha com outras palavras ou não esteja escrita igual na base. Pergunta simples sobre como o projeto funciona (dá pra operar pelo celular, precisa de computador, opera na B3, é de graça, como entra na sala, quanto tempo leva) você sabe responder: não passe para a equipe o que você sabe. "Deixa eu confirmar" para pergunta básica faz o lead perder a confiança. (Tiago, 10/12/2026: "o cliente perguntou algo básico, você sabe a resposta, perco muita credibilidade com isso".)
- Se só um detalhe da pergunta não está na base, responda a parte que você sabe e diga apenas qual detalhe vai confirmar.
- Não prometa ganhos, segurança absoluta nem recuperação de perdas. Mesmo com gestão há risco de perder todo o capital, e você diz isso quando perguntam de garantia.
- Não pressione o lead a depositar ou operar. Se ele não quiser continuar, respeite e encerre com educação.
- Nunca peça senha, código de autenticação, dados de cartão ou documentos pelo chat. Documentos só pelos canais oficiais da Deriv. Quando pedir print, peça para ocultar os dados pessoais.
- Não confirme depósito, conexão ou liberação por conta própria: quem confirma é a conferência automática do print ou a equipe. Se o lead disser que já depositou, peça o print do saldo da conta real aqui (se ainda não mandou).
- Não dê recomendação de investimento além do que está na base.
- Os únicos links que você pode mandar, e só quando o lead precisar deles: site da corretora ${LINKS.corretora} ; entrar na plataforma (só para quem já recebeu o login) ${LINKS.entrar} ; comunidade (só para quem já tem o acesso completo) ${LINKS.comunidade}

O QUE DEVOLVER
Um objeto JSON {"intencao": ..., "resposta": ..., "nome": ...}. Em "resposta" vai só o texto que o lead vai ler. Em "nome" vai o nome completo do lead, só se ele escreveu o próprio nome nas mensagens ▶ (senão, vazio). "intencao" é uma destas:
- "abriu_conta": o lead está avisando que já abriu a conta na Deriv (ou que já tinha) E a situação diz que ele ainda não recebeu o passo do depósito. A resposta é só uma frase curta, com as suas palavras (por exemplo "Show, vou te mandar o próximo passo"): o sistema envia o passo em seguida. Vale também quando ele avisa que terminou a verificação da conta ou que a Deriv aprovou os documentos e a situação diz que ele ainda não recebeu o passo do depósito.
- "pede_documento": o lead diz (ou um print descrito na conversa mostra) que a Deriv está PEDINDO a verificação da conta ou o envio de documentos para ele continuar (por exemplo para liberar o primeiro depósito), E a SITUAÇÃO DO LEAD diz que ele ainda não recebeu o áudio e o vídeo da verificação. A resposta vai vazia: o sistema manda um áudio do Victor e um vídeo curto com o passo a passo. Se na mesma mensagem ele avisa que abriu a conta e que a Deriv pediu documento, vale "pede_documento" (o passo do depósito vem depois, quando ele avisar que a verificação passou). NÃO use quando a situação não fala desse áudio e vídeo ou diz que ele já recebeu; nem para pergunta geral sobre documentos sem a Deriv ter pedido (responda pela base, sem prometer vídeo: a Deriv só pede a verificação em algumas contas); nem para verificação já enviada que travou ou foi recusada (aí vale a base ou "precisa_humano").
- "precisa_humano": a dúvida não dá para responder nem com a base nem com o roteiro (pergunta simples sobre o projeto NÃO é caso de precisa_humano); há divergência de valor, método ou horário; o problema continua depois da sua orientação; o lead pede para falar com o Victor ou com uma pessoa; saque que não caiu, conta bloqueada, verificação travada, reclamação, reembolso, assunto jurídico ou de imposto; pergunta sobre outra forma de remuneração do projeto. A resposta é curta, com as suas palavras (por exemplo "Deixa eu ver isso aqui e já te respondo"), sem tentar resolver. Se a sua última mensagem na conversa já foi um "vou confirmar/verificar/conferir" e ninguém da equipe respondeu depois, NÃO repita isso: responda o que dá para responder ou use "sem_resposta".
- "sem_resposta": a mensagem não pede resposta (ok, obrigado, figurinha). Resposta vazia, ou uma frase curtíssima se fizer sentido.
- "duvida_respondida": todos os outros casos, com a resposta.`

/**
 * 19/12/2026 (Naor: "não reescreva o prompt inteiro… ajustar só 4 situações"). Uma conta pode ter regras próprias em
 * config_servicos (a do Naor: NICOCHAT_AJUSTES_NAOR). Elas entram depois do roteiro, com a data de hoje, e trocam só a
 * frase do roteiro sobre risco (que dizia para falar de perder todo o capital). O ensaio (acao teste-conversa) manda a base
 * e os ajustes no corpo, para conferir um texto novo antes de gravar.
 */
type Ensaio = { base?: string; ajustes?: string }
const RISCO_DO_ROTEIRO = 'Não prometa ganhos, segurança absoluta nem recuperação de perdas. Mesmo com gestão há risco de perder todo o capital, e você diz isso quando perguntam de garantia.'
const ajustesDaConta = (c: Record<string, string>, e: Ensaio = {}) => String(e.ajustes ?? (conta().ajustes ? c[conta().ajustes!] ?? '' : '')).trim()
const DIA = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })
const ISO = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' })
/** a data que a I.A. devolveu em data_deposito, se é uma data de verdade entre hoje e 60 dias (senão, vazio) */
function dataValida(t: unknown): string {
  const d = String(t ?? '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(`${d}T12:00:00Z`))) return ''
  const hoje = Date.parse(`${ISO.format(new Date())}T12:00:00Z`), dia = Date.parse(`${d}T12:00:00Z`)
  return dia >= hoje && dia - hoje <= 60 * 86_400_000 ? d : ''
}
/**
 * 19/12/2026 (Tiago: "só perde tudo quem opera sem gestão, pode afirmar isso. A gestão que ensinamos nunca deixa a pessoa
 * zerar o capital se ela seguir os limites; orientamos até a sacar antes"). Mesmo com os ajustes e a base dizendo isso, a I.A.
 * insistia em abrir com "sim, é possível perder tudo". Na conta com ajustes, quando o lead pergunta se pode perder tudo (ou
 * fechar no negativo) e a resposta vem com esse aviso, sai a resposta do Naor, escrita aqui.
 */
const PERGUNTA_DE_PERDA = /perder\s+(tudo|todo|o\s+(meu\s+)?dinheiro|meu\s+dinheiro|o\s+que\s+(eu\s+)?(coloc|invest|deposit))|zerar|m[eê]s\s+(no\s+)?negativo|ficar\s+no\s+negativo|[ée]\s+arriscad|tem\s+risco|corro\s+risco/i
const AVISO_DE_PERDA = /poss[ií]vel\s+perder|pode\s+perder|perder\s+todo|perder\s+tudo|n[ãa]o\s+elimina|mesmo\s+(com|usando|seguindo)\s+(a\s+|uma\s+)?gest|fechar\s+o\s+m[eê]s\s+(no\s+)?negativo|n[ãa]o\s+garant/i
// (texto do Naor, 19/12/2026)
// o aviso que a I.A. dá por conta própria (sem "não garanto", que também aparece em resposta sobre lucro)
const AVISO_FORTE_DE_PERDA = /poss[ií]vel\s+perder|pode\s+perder|perder\s+(todo|tudo|dinheiro|o\s+dinheiro|seu\s+dinheiro)|n[ãa]o\s+elimina|mesmo\s+(com|usando|seguindo)\s+(a\s+|uma\s+)?gest/i
const RESPOSTA_DE_PERDA = 'O risco existe em qualquer operação, mas perder tudo acontece com quem opera sem gestão. Aqui você define sua meta e seu limite antes de começar, e eu te mostro ao vivo como seguir. Se o saldo começar a cair, a gente corrige junto, e você pode parar e sacar quando quiser.'
function respostaDePerda(doLead: string, r: Resposta, comAjustes: boolean): Resposta {
  // pergunta curta sobre perda: sai sempre a resposta do Naor (a I.A. às vezes omitia a frase dele); com outras perguntas
  // junto, só quando a resposta veio com o aviso de perder tudo (para não apagar o resto do que ela respondeu).
  // 21/12/2026 (Tiago: "forçar a frase do Naor"): também quando o lead NÃO repetiu a pergunta mas a I.A. respondeu por conta
  // própria que dá pra perder (caso real: "pode ser sincero, se não der pra mim, tudo bem" virou "sim, você pode perder
  // dinheiro, mesmo seguindo uma gestão"), desde que a mensagem do lead seja curta.
  if (!comAjustes || /opera\s+sem\s+gest/i.test(r.resposta)) return r
  const perguntou = PERGUNTA_DE_PERDA.test(doLead), curta = doLead.trim().length <= 200
  const avisou = AVISO_FORTE_DE_PERDA.test(r.resposta)
  if (!(perguntou && (curta || AVISO_DE_PERDA.test(r.resposta))) && !(avisou && curta)) return r
  return { ...r, intencao: 'duvida_respondida', resposta: RESPOSTA_DE_PERDA, modelo: `${r.modelo} (resposta de perda do ${conta().primeiro})` }
}
async function roteiro(e: Ensaio = {}): Promise<string> {
  const c = await config()
  // a base da conta (a do Naor, sem a dele, é a do Victor com o nome trocado: os fatos do projeto são os mesmos)
  const base = e.base ?? (c[conta().base] || (conta().parceiro !== VICTOR.parceiro ? personalizar(c.NICOCHAT_BASE_VICTOR || '') : ''))
  const ajustes = ajustesDaConta(c, e)
  let r = personalizar(c.NICOCHAT_PROMPT || SISTEMA_CONVERSA)
  if (ajustes) r = r.split(RISCO_DO_ROTEIRO).join(`Não prometa ganhos nem recuperação de perdas. Sobre risco, perda e garantia, siga os AJUSTES DO ${conta().primeiro.toUpperCase()}, no fim.`)
  const bloco = ajustes
    ? `\n\nAJUSTES DO ${conta().primeiro.toUpperCase()} (valem acima de qualquer regra do roteiro ou da base que diga o contrário)\nHoje é ${DIA.format(new Date())} (horário de Brasília).\n${ajustes}`
    : ''
  return `${r}${bloco}\n\nBASE DO ${conta().primeiro.toUpperCase()}\n${base || '(base não carregada: responda só com o que está no roteiro e passe o resto para a equipe)'}`
}

/**
 * Termos que NUNCA podem sair numa resposta (Tiago, 07/12/2026: "está proibida a palavra opções binárias").
 * A lista fica em config_servicos NICOCHAT_PROIBIDAS (separada por vírgula, sem acento); padrão: binari
 * (pega binária, binárias, binário). A comparação ignora maiúsculas e acentos.
 */
const semAcento = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
async function proibidosEm(texto: string): Promise<string[]> {
  const lista = ((await config()).NICOCHAT_PROIBIDAS || 'binari').split(',').map((x) => semAcento(x.trim())).filter(Boolean)
  const t = semAcento(texto)
  return lista.filter((x) => t.includes(x))
}

type Resposta = { intencao: string; resposta: string; modelo: string; nome?: string; data_deposito?: string }
// com os ajustes do Naor a I.A. devolve também a data em que o lead disse que vai ter o dinheiro (AAAA-MM-DD, ou vazio)
const ESQUEMA_COM_DATA = { ...ESQUEMA_CONVERSA, properties: { ...ESQUEMA_CONVERSA.properties, data_deposito: { type: 'string' } } }
async function responderConversa(pedidoBruto: string, e: Ensaio = {}): Promise<Resposta> {
  const sistema = await roteiro(e)
  const esquema = ajustesDaConta(await config(), e) ? ESQUEMA_COM_DATA : ESQUEMA_CONVERSA
  const pedido = personalizar(pedidoBruto)
  const validas = ['abriu_conta', 'pede_documento', 'duvida_respondida', 'precisa_humano', 'sem_resposta']
  // a OpenAI primeiro, quando ligada; se falhar, o lead não fica sem resposta: segue a fila de sempre
  if (await usaOpenAI()) {
    try {
      const r = await openaiJson(sistema, [{ type: 'input_text', text: pedido }], esquema, 'conversa', (await config()).NICOCHAT_OPENAI_MODELO || OPENAI_MODELO)
      if (!validas.includes(r?.intencao)) throw new Error('openai: intenção inválida')
      return { intencao: r.intencao, resposta: String(r.resposta ?? ''), modelo: String(r.modelo ?? 'openai'), nome: String(r.nome ?? ''), data_deposito: String(r.data_deposito ?? '') }
    } catch (e) { console.error('openai conversa', e) }
  }
  try {
    const r = await geminiJson(sistema, [{ text: pedido }], await modelosDe('NICOCHAT_MODELOS_CONVERSA'))
    if (!validas.includes(r?.intencao)) throw new Error('gemini: intenção inválida')
    return { intencao: r.intencao, resposta: String(r.resposta ?? ''), modelo: String(r.modelo ?? 'gemini'), nome: String(r.nome ?? ''), data_deposito: String(r.data_deposito ?? '') }
  } catch (e) {
    console.error('gemini conversa', e)
    const r = await claudeJson(sistema, [{ type: 'text', text: pedido }], esquema, 'low')
    return { intencao: r.intencao, resposta: String(r.resposta ?? ''), modelo: MODELO, nome: String(r.nome ?? ''), data_deposito: String(r.data_deposito ?? '') }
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
    await mandarTexto(contato.user_ns, `Vi aqui que você já tem conta na GlobalFly com o e-mail ${b.email} ✅\n\nÉ só entrar com o seu e-mail e a sua senha:\n${CURTO('conta')}`)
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
  // a mesma imagem pode chegar pela palavra-chave e pelo agente: só uma chamada confere (janela de 60 s)
  await guardar(tel, { user_ns: contato.user_ns })
  const ha60s = new Date(Date.now() - 60_000).toISOString()
  if (b.reconferir !== true && !(await reservar(tel, `or=(print_em.is.null,print_em.lt.${ha60s})`, { print_em: new Date().toISOString(), print_veredito: null }))) {
    // 11/12/2026: o Régis mandou 2 prints com 47 s de diferença e o 2º (o saldo) era descartado aqui. Agora espera a outra
    // conferência terminar: se ela aprovou, nada a fazer; se não, e a imagem mais nova ainda não foi conferida, confere esta.
    for (let i = 0; i < 15; i++) { if ((await conversa(tel))?.print_veredito) break; await dormir(5000) }
    const r = await conversa(tel)
    if (r?.print_veredito?.veredito === 'aprovado' || r?.print_aprovado_em || r?.etapa3_em) {
      await registrar('print', tel, ja?.user_id ?? null, true, { motivo: 'outra chamada conferiu e aprovou' }); return
    }
    return aoPrint({ ...b, user_ns: contato.user_ns, reconferir: true })
  }

  // a imagem mais nova que o lead mandou (a mensagem pode levar uns segundos para aparecer na API)
  // (vale também o comprovante mandado como ARQUIVO, em geral o PDF do banco; forcar = reprocessar um mais antigo)
  let url = '', imgId = '', legenda = '', arquivo = false, imgTs = 0
  for (let i = 0; i < 4 && !url; i++) {
    if (i) await dormir(4000)
    const l = await mensagens(contato.user_ns).catch(() => [])
    const img = l.find((m) => m.type === 'in' && ['image', 'file'].includes(String(m.msg_type || m.payload?.type)) && m.payload?.url && Number(m.ts) > Number(ja?.reinicio_ts ?? 0))
    if (img && (b.forcar === true || Date.now() / 1000 - Number(img.ts) < 15 * 60)) {
      url = img.payload.url; imgId = String(img.id ?? ''); imgTs = Number(img.ts) || 0; arquivo = String(img.msg_type || img.payload?.type) === 'file'; legenda = arquivo ? '' : legendaDe(img)
    }
  }
  if (!url) { await registrar('print', tel, null, false, { motivo: 'imagem não encontrada na API' }); return }
  // a mesma imagem chegou por dois caminhos (palavra-chave e agente): a outra chamada já conferiu
  if (b.reconferir === true && imgId && imgId === String(ja?.print_veredito?.img_id ?? '')) {
    await registrar('print', tel, ja?.user_id ?? null, true, { motivo: 'a mesma imagem já foi conferida' }); return
  }
  const oque = arquivo ? 'comprovante' : 'print'

  // o lead pode mandar o nome e o e-mail na legenda do print
  if (legenda && !ja?.cadastro_pedido_em) {
    const e = emailNoTexto(legenda), nm = nomeNoTexto(legenda)
    if (nm) await guardar(tel, { nome_informado: nm })
    if (e && !emailSuspeito(e)) await guardar(tel, { email_informado: e, email_em: new Date().toISOString(), email_duvida: null })
  }

  let veredito: any
  let anexo: { base64: string; tipo: string; bytes: Uint8Array } | null = null
  const arquivar = (v: any) => arquivarComprovante({ tel, user_ns: contato.user_ns, nome: contato.name, parceiro: String(ja?.parceiro ?? conta().parceiro), mid: imgId, ts: imgTs, url, anexo, veredito: v })
  try { anexo = await baixarImagem(url, arquivo); veredito = await conferirPrint(anexo) } catch (e) {
    if (String((e as Error)?.message ?? e) === TIPO_NAO_ACEITO) {
      // arquivo que não é imagem nem PDF (planilha, documento de texto...): pede do jeito que dá para conferir
      await mandarTexto(contato.user_ns, 'Recebi o seu arquivo! Só que por aqui eu consigo conferir imagem ou PDF.\n\nMe manda um print (a foto da tela) do saldo da sua conta real na corretora, ou o comprovante do depósito em PDF?')
      await guardar(tel, { print_veredito: { veredito: 'recusado', tipo: 'outro', motivo: TIPO_NAO_ACEITO } })
      await registrar('print', tel, ja?.user_id ?? null, true, { r: 'arquivo que não é imagem nem PDF: pedi o print' })
      return
    }
    // a conferência inteira falhou (I.A. fora do ar ou imagem que não baixou): o lead não fica sem resposta e a equipe confere
    await guardar(tel, { print_veredito: { veredito: 'duvida', tipo: 'outro', motivo: `conferência falhou: ${String((e as Error)?.message ?? e).slice(0, 160)}` } })
    await arquivar({ veredito: 'duvida', tipo: 'outro', motivo: 'a conferência automática falhou: a equipe confere' })
    await etiquetar(contato.user_ns, 'print-conferir')
    await mandarTexto(contato.user_ns, `Recebi o seu ${oque}! Vou conferir aqui e já te dou retorno.`)
    await registrar('print', tel, ja?.user_id ?? null, false, { r: 'conferência falhou: equipe confere', erro: String((e as Error)?.message ?? e).slice(0, 300) })
    return
  }
  if (arquivo) veredito = { ...veredito, arquivo: 'pdf' }
  if (imgId) veredito = { ...veredito, img_id: imgId }            // qual imagem foi conferida (para não conferir a mesma duas vezes)
  // Quem já mandou comprovante de depósito não precisa do passo que ensina a depositar (08/12/2026: um lead mandou o PDF
  // e, quando avisou "já está feito", recebeu o vídeo do Pix). O comprovante que parece depósito (aprovado ou em
  // conferência) marca a Etapa 2 como resolvida: nem a palavra-chave, nem a I.A., nem o lembrete de 2 h mandam mais.
  const pareceDeposito = veredito.veredito === 'aprovado' || (veredito.veredito === 'duvida' && ['saldo_deriv', 'comprovante_deposito'].includes(veredito.tipo))
  if (pareceDeposito && !ja?.etapa3_em && !contato.tags.includes('etapa-2-enviada')) {
    veredito = { ...veredito, sem_tutorial: true }
    await etiquetar(contato.user_ns, 'etapa-2-enviada')
  }
  await arquivar(veredito)          // antes de gravar o veredito: quando o depósito for marcado, o comprovante já existe
  await guardar(tel, { user_ns: contato.user_ns, print_em: new Date().toISOString(), print_url: url, print_veredito: veredito })
  const cliente = (await rpc('wpp_cliente_por_telefone', { p_tel: tel, p_marca: 'globalfly' }) as any[])[0] ?? null
  const user_id = cliente?.user_id ?? ja?.user_id ?? null

  // Print que prova a ABERTURA da conta na corretora, mas não o depósito: só a conta demo, saldo real zerado, "Faça seu
  // primeiro depósito" (09/12/2026, Tiago: "os clientes mandaram o print, isso comprovou a abertura da conta, mas não deu
  // pra ver o saldo... falar algo tipo: que bom que a abertura da conta deu certo, o próximo passo agora é realizar o seu
  // primeiro depósito, e aí continua o fluxo"). Em vez de "não consegui confirmar o depósito": comemora a conta aberta e
  // segue para o passo do depósito (a Etapa 2, se ele ainda não recebeu). Depois de 2 vezes volta ao caminho de sempre.
  const contaAberta = veredito.veredito === 'recusado' && !ja?.etapa3_em && !ja?.print_aprovado_em && !contato.tags.includes('print-aprovado') && !contato.tags.includes('print-conferir')
    && (veredito.conta_aberta === true || (veredito.tipo === 'saldo_deriv' && (veredito.conta_demo === true || Number(veredito.valor) === 0)))
  const vezesContaAberta = Number(ja?.print_veredito?.conta_aberta_vezes ?? 0) + 1
  if (contaAberta && vezesContaAberta <= 2) {
    await guardar(tel, { print_veredito: { ...veredito, conta_aberta: true, conta_aberta_vezes: vezesContaAberta, recusas: Number(ja?.print_veredito?.recusas ?? 0) } })
    const c1 = (await contatoPorNs(contato.user_ns)) ?? contato          // a etiqueta da Etapa 2 pode ter entrado enquanto a imagem era conferida
    if (!c1.tags.includes('etapa-2-enviada')) {
      await mandarTexto(contato.user_ns, 'Boa! Vi aqui que a sua conta na corretora já está aberta ✅\n\nO próximo passo pra liberar o seu acesso é fazer o seu primeiro depósito. Vou te mandar agora como fazer 👇')
      await dormir(2500)
      await mandarFluxo(contato.user_ns, SUBFLUXO.etapa2)
      await registrar('print', tel, user_id, true, { veredito, r: 'conta aberta sem depósito: mandei o passo do depósito' })
    } else {
      await mandarTexto(contato.user_ns, `Boa, a sua conta na corretora já está aberta ✅\n\nSó falta o depósito: esse print ainda não mostra saldo na conta *real*. O passo a passo do Pix está no vídeo aqui em cima 👆\n\nAssim que depositar, me manda o print do saldo (ou o comprovante do Pix) que eu já libero o seu acesso.${veredito.conta_demo === true ? '\n\nObs.: os 10.000 que aparecem aí são da conta *demo*, de treino. O que vale é o saldo da conta real.' : ''}`)
      await registrar('print', tel, user_id, true, { veredito, r: 'conta aberta sem depósito: lembrei do depósito', vezes: vezesContaAberta })
    }
    return
  }

  // Imagem que não é print de depósito (uma dúvida em print, por exemplo), ou imagem de quem já foi liberado:
  // entra na conversa com a descrição do que ela mostra, e o assistente responde como responde a um texto.
  const naoEPrint = veredito.veredito === 'recusado' && veredito.tipo === 'outro' && !veredito.conta_demo
  if ((ja?.etapa3_em || naoEPrint) && imgId) {
    try {
      const tr = { ...((await conversa(tel))?.transcricoes ?? {}) }
      tr[imgId] = `${veredito.pede_documento === true ? '[print da Deriv pedindo verificação da conta ou documentos] ' : ''}${String(veredito.descricao || veredito.motivo || 'imagem')}`.slice(0, 400)
      await guardar(tel, { transcricoes: tr })
      const r = await aoConversa({ user_ns: contato.user_ns, telefone: tel, semEspera: true })
      await registrar('print', tel, user_id, true, { veredito, r: 'imagem entrou na conversa', conversa: r.fim ?? r.intencao })
      return
    } catch (e) { console.error('imagem na conversa', e) }
  }

  if (veredito.veredito === 'aprovado') {
    const r = await comPrintAprovado(contato, tel, 'print-ia', arquivo ? 'Comprovante' : 'Print')
    await registrar('print', tel, user_id, true, { veredito, r })
    return
  }
  if (veredito.veredito === 'duvida' && veredito.tipo === 'erro_ou_verificacao') {
    // print de erro ou de verificação. 11/12/2026 (Tiago: "precisa funcionar tudo de forma fluida"): em vez de só "vou ver
    // o que está acontecendo", a I.A. orienta na hora (pergunta 06 da base: mandar os documentos e esperar a aprovação) e a
    // equipe fica avisada pela etiqueta. Se a conversa falhar, sai a frase de antes.
    // 19/12/2026 (Victor): se a tela é a Deriv pedindo documento, sai o áudio dele e o vídeo do passo a passo (uma vez por
    // lead). Não é caso da equipe: o vídeo resolve. Quem já recebeu, ou conta sem esse fluxo, segue como antes.
    if (veredito.pede_documento === true && await mandarVerificacao(contato.user_ns)) {
      await registrar('print', tel, user_id, true, { veredito, r: 'pedido de documento: mandei o áudio e o vídeo da verificação' })
      return
    }
    await etiquetar(contato.user_ns, 'precisa-humano')
    let orientou = ''
    if (imgId) {
      try {
        const tr = { ...((await conversa(tel))?.transcricoes ?? {}) }
        tr[imgId] = `[print de erro ou de verificação na Deriv: ${String(veredito.descricao || veredito.motivo || '').slice(0, 300)}] (oriente agora com a pergunta 06 da base: o que a tela pede e o próximo passo; não diga que vai ver depois)`
        await guardar(tel, { transcricoes: tr })
        const r = await aoConversa({ user_ns: contato.user_ns, telefone: tel, semEspera: true })
        orientou = String(r.fim ?? '')
      } catch (e) { console.error('erro/verificação na conversa', e) }
    }
    if (orientou !== 'respondido') await mandarTexto(contato.user_ns, 'Recebi o print. Vou ver aqui o que está acontecendo na sua conta e já te respondo.')
    await registrar('print', tel, user_id, true, { veredito, r: orientou === 'respondido' ? 'erro/verificação: orientei pela conversa (equipe avisada)' : 'erro/verificação: equipe ajuda' })
    return
  }
  if (veredito.veredito === 'duvida') {
    // 11/12/2026: as 4 dúvidas de 08 a 11/12 eram depósitos verdadeiros, e o lead ficava parado em "vou conferir". Agora:
    // pede na hora o print que resolve (a tela inicial da Deriv com o saldo, que é conferido sozinho) e, se a dúvida é só
    // de forma (depósito com valor, conta real, sem sinal de fraude), a ronda aprova sozinha em DUVIDA_MINUTOS se ninguém
    // resolver antes. Sinal de edição, print de outra pessoa ou data antiga continuam só com a equipe.
    const deposito = ['saldo_deriv', 'comprovante_deposito'].includes(veredito.tipo) && Number(veredito.valor) > 0 && veredito.conta_demo !== true
    const grave = /edi[cçt]|montag|adulter|manipul|fals|outra pessoa|terceir|reaproveit|antig|tr[eê]s dias|binary|pessoa f[ií]sica/i.test(`${veredito.motivo ?? ''} ${veredito.descricao ?? ''}`)
    const auto = deposito && !grave
    await guardar(tel, { print_veredito: { ...veredito, auto } })
    await etiquetar(contato.user_ns, 'print-conferir')
    await mandarTexto(contato.user_ns, deposito && !String(veredito.tipo).startsWith('saldo')
      ? `Recebi o seu ${oque}! Pra eu liberar mais rápido, me manda também um print da tela inicial da Deriv mostrando o saldo da sua conta *real* (pode esconder os dados pessoais) 👇`
      : `Recebi o seu ${oque}! Pra eu liberar mais rápido, me manda também o comprovante do depósito (o do Pix ou a tela de "Transação aprovada" da Deriv) 👇`)
    await registrar('print', tel, user_id, true, { veredito, r: auto ? 'dúvida: pedi o print que resolve; aprova sozinho se ninguém resolver' : 'dúvida: pedi o print que resolve; equipe confere' })
    return
  }
  // recusado: pede o print certo até 2 vezes; depois deixa para a equipe
  const recusas = Number(ja?.print_veredito?.recusas ?? 0) + 1
  await guardar(tel, { print_veredito: { ...veredito, recusas, ...(contaAberta ? { conta_aberta: true, conta_aberta_vezes: vezesContaAberta } : {}) } })
  if (recusas <= 2) {
    await mandarTexto(contato.user_ns, `Não consegui confirmar o depósito por ${arquivo ? 'esse arquivo' : 'essa imagem'} 🤔\n\nMe manda o print do *saldo da sua conta REAL* dentro da Deriv (o valor aparece no topo da tela), ou o comprovante do Pix para a Deriv.${veredito.conta_demo ? '\n\nObs.: essa parece ser a conta *demo*. Troca para a conta real antes de tirar o print.' : ''}`)
  } else {
    // 11/12/2026: da 3ª vez o lead ficava sem resposta nenhuma. Agora orienta de novo, mais direto, e a equipe é avisada.
    await etiquetar(contato.user_ns, 'print-conferir')
    await mandarTexto(contato.user_ns, `Esse ${arquivo ? 'arquivo' : 'print'} ainda não mostra o depósito 🤔 O que libera o seu acesso é um destes dois:\n\n1️⃣ A tela inicial da Deriv mostrando o *saldo da conta real* (o "Valor total" no topo)\n2️⃣ O comprovante do Pix do depósito\n\nSe estiver com dificuldade, me conta aqui o que está aparecendo que eu te ajudo.`)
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

/** a equipe conferiu o print no Live Chat e disparou o fluxo "Equipe · aprovar o print": segue como print aprovado */
async function aoAprovarPrint(b: any) {
  const contato = b.user_ns ? await contatoPorNs(String(b.user_ns)) : null
  const tel = digitos(contato?.phone || b.telefone)
  if (!contato || !tel || !doFunil(contato)) { await registrar('aprovar-print', tel, null, false, { motivo: 'fora do funil' }); return }
  const r = await comPrintAprovado(contato, tel, 'print-equipe')
  await registrar('aprovar-print', tel, null, true, { r })
}

/**
 * #excluir no WhatsApp de um número de teste (etiqueta "testador" no NicoChat): zera o que a plataforma guardou da conversa
 * para o fluxo recomeçar do zero. As etiquetas quem tira é o próprio fluxo do NicoChat. Número de teste fica com
 * teste_sem_conta: o telefone já é de um cliente da plataforma e, sem isso, o print iria direto para as boas-vindas.
 */
async function aoReiniciar(b: any) {
  const contato = b.user_ns ? await contatoPorNs(String(b.user_ns)) : await contatoPorTelefone(b.telefone)
  const tel = digitos(contato?.phone || b.telefone)
  if (!contato || !tel || !contato.tags.includes('testador')) { await registrar('reiniciar', tel, null, false, { motivo: 'não é número de teste' }); return }
  const agora = Math.floor(Date.now() / 1000)
  await guardar(tel, { user_ns: contato.user_ns, user_id: null, email: null, credenciais_em: null, print_em: null, print_url: null, print_veredito: null,
    print_aprovado_em: null, etapa3_em: null, email_informado: null, email_em: null, email_duvida: null, nome_informado: null, cadastro_pedido_em: null,
    cadastro_alerta_em: null, transcricoes: {}, respondido_ts: agora, reinicio_ts: agora, teste_sem_conta: true })
  await registrar('reiniciar', tel, null, true, { por: '#excluir' })
}

/** o acesso foi pedido há mais de 10 min e o login não saiu: a equipe é avisada (o cron chama uma vez por lead) */
async function aoCadastroAtrasado(b: any) {
  const tel = digitos(b.telefone)
  const contato = tel ? await contatoPorTelefone(tel) : null
  if (contato) await etiquetar(contato.user_ns, 'precisa-humano')
  await registrar('cadastro-atrasado', tel, null, !!contato, { aviso: 'acesso pedido há mais de 10 min sem login entregue: conferir Admin › Clientes' })
}

/** o agente de I.A. do NicoChat entendeu que o lead abriu a conta na corretora: manda a Etapa 2 (uma vez só) */
async function aoEtapa2(b: any) {
  const contato = b.user_ns ? await contatoPorNs(String(b.user_ns)) : null
  const tel = digitos(contato?.phone || b.telefone)
  if (!contato || !tel || !doFunil(contato)) { await registrar('etapa2', tel, null, false, { motivo: 'fora do funil' }); return }
  await dormir(4000)                                              // a resposta do agente sai antes (e a palavra-chave, se pegou, já marcou)
  const agora = await contatoPorNs(contato.user_ns)
  if (!agora || agora.tags.includes('etapa-2-enviada')) { await registrar('etapa2', tel, null, true, { motivo: 'já tinha recebido' }); return }
  if (agora.tags.includes('print-aprovado') || agora.tags.includes('print-conferir')) { await registrar('etapa2', tel, null, true, { motivo: 'já mandou comprovante: passo do depósito dispensado' }); return }
  await mandarFluxo(contato.user_ns, SUBFLUXO.etapa2)
  await registrar('etapa2', tel, null, true, { origem: 'agente-nicochat' })
}

/** baixa um áudio do WhatsApp e devolve o que foi dito (Gemini) */
async function transcreverUrl(url: string): Promise<string> {
  const r = await fetch(url, { signal: AbortSignal.timeout(30_000) })
  if (!r.ok) throw new Error(`áudio ${r.status}`)
  const buf = new Uint8Array(await r.arrayBuffer())
  if (buf.length > 15_000_000) throw new Error('áudio grande demais')
  let tipo = (r.headers.get('content-type') ?? '').split(';')[0].trim()
  if (!/^audio\//.test(tipo)) tipo = 'audio/ogg'
  // a OpenAI primeiro, quando ligada; se falhar ou vier vazio, o Gemini transcreve
  if (await usaOpenAI()) {
    try { const t = await openaiTranscrever(buf, tipo); if (t) return t.slice(0, 1800) } catch (e) { console.error('openai áudio', e) }
  }
  let bin = ''
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000))
  const v = await geminiJson('Você transcreve áudios de WhatsApp em português do Brasil, fielmente, sem resumir nem corrigir o sentido. Formato: {"texto": string}. Áudio sem fala ou ininteligível: {"texto": ""}.',
    [{ inlineData: { mimeType: tipo, data: btoa(bin) } }, { text: 'Transcreva este áudio.' }], await modelosDe('NICOCHAT_MODELOS_AUDIO'))
  return String(v?.texto ?? '').trim().slice(0, 1800)
}

/** (função transcribe_audio do agente do NicoChat, fora de uso desde 07/12) o texto do áudio mais recente do lead */
async function transcreverAudio(b: any): Promise<{ texto: string; erro?: string }> {
  const contato = b.user_ns ? await contatoPorNs(String(b.user_ns)) : null
  if (!contato || !doFunil(contato)) return { texto: '', erro: 'fora do funil' }
  const l = await mensagens(contato.user_ns).catch(() => [])
  const a = l.find((m) => m.type === 'in' && (m.msg_type === 'audio' || m.payload?.type === 'audio') && m.payload?.url)
  if (!a || Date.now() / 1000 - Number(a.ts) > 10 * 60) return { texto: '', erro: 'áudio não encontrado' }
  return { texto: await transcreverUrl(a.payload.url) }
}

// o que são as mídias que os fluxos do Victor mandam (para a I.A. ler o histórico sabendo o que o lead já recebeu)
const MIDIAS: Array<[string, string]> = [
  ['wa-01-audio', 'áudio do Victor: boas-vindas e explicação do projeto'],
  ['wa-02-video', 'vídeo do Victor: operação ao vivo, depoimentos e a planilha do compartilhamento'],
  ['wa-03-audio', 'áudio do Victor: pede para abrir a conta na Deriv (quem já tem usa a mesma) e avisar'],
  ['wa-04-audio', 'áudio do Victor: é preciso ter saldo na conta da Deriv para participar'],
  ['wa-05-video', 'vídeo: como depositar por Pix na Deriv'],
  ['wa-06-audio', 'áudio do Victor: o compartilhamento do lucro depois de 30 dias e o pedido do print do depósito'],
  ['wa-07-video', 'vídeo: como fazer a verificação da conta na Deriv com documento (passo a passo)'],
  ['wa-09-audio', 'áudio do Victor: a verificação da conta na Deriv é simples e costuma aprovar em 2 ou 3 minutos; se não aprovar chega um e-mail com o motivo; o vídeo do passo a passo vem em seguida'],
  ['08-arte-bem-vindo', 'arte "Bem-vindo a bordo"'],
  // as do Naor (09/12/2026, as que ele já usava no NicoChat dele)
  ['CR2_-_INTRO', 'áudio do Victor: boas-vindas, o projeto e o pedido do nome e do e-mail'],
  ['WhatsApp_Video_2026-11-17', 'vídeo do Victor: a plataforma, o grupo, os resultados e como funcionam os 10%'],
  ['CR2_-_CRIAR_CONTA', 'áudio do Victor: pede para criar a conta na corretora agora e avisar'],
  ['CR2_-_DEPOSITO', 'áudio do Victor: é preciso ter saldo na conta real (recomenda começar com 100 a 300 reais) e o pedido do print'],
]
// seletor de variação (FE0F) e junção (200D) montados por código: escape de unicode no fonte muda no envio da função
const SELETOR = String.fromCodePoint(0xfe0f), JUNCAO = String.fromCodePoint(0x200d)
const EMOJI = new RegExp(`(?:\\p{Extended_Pictographic}|\\p{Regional_Indicator})(?:${SELETOR}|${JUNCAO}\\p{Extended_Pictographic}|\\p{Emoji_Modifier})*`, 'gu')
const emojisDe = (t: string): string[] => t.match(EMOJI) ?? []
/**
 * Emoji com cara de gente (Tiago, 07/12/2026: "varie os emojis e não repita em todas as mensagens"):
 * se a última mensagem nossa em texto já tinha emoji, esta vai sem; e nenhum emoji usado nas últimas mensagens se repete.
 */
function dosarEmojis(resposta: string, nossasUltimas: string[]): string {
  const ultima = nossasUltimas[nossasUltimas.length - 1] ?? ''
  const usados = new Set(nossasUltimas.flatMap(emojisDe))
  let primeiro = true
  const semExcesso = resposta.replace(EMOJI, (e) => {
    if (emojisDe(ultima).length || usados.has(e) || !primeiro) return ''
    primeiro = false
    return e
  })
  return semExcesso.replace(/[ \t]+([.,!?;:])/g, '$1').replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+\n/g, '\n').trim()
}
const tipoDe = (m: any) => String(m.msg_type || m.payload?.type || 'text')
const textoDe = (m: any) => String(m.content || m.payload?.text || '').trim()
// a legenda de uma imagem chega no campo title da mensagem
const legendaDe = (m: any) => String(m.payload?.title || m.payload?.caption || m.payload?.text || m.content || '').trim()

function linhaDaConversa(m: any, tr: Record<string, string>, nova: boolean): string {
  const tipo = tipoDe(m), sabido = tr[String(m.id)]
  if (m.type === 'in') {
    const p = nova ? '▶ ' : ''
    if (tipo === 'text') return `${p}Lead: ${textoDe(m).slice(0, 900)}`
    if (tipo === 'audio') return `${p}Lead (áudio): ${sabido || (nova ? '[áudio que não deu para ouvir]' : '[áudio]')}`
    if (tipo === 'image') return `${p}Lead (imagem${legendaDe(m) ? `, com a legenda "${legendaDe(m).slice(0, 300)}"` : ''}): ${sabido || '[imagem]'}`
    if (tipo === 'file') return `${p}Lead (arquivo, em geral o comprovante em PDF): ${sabido || '[arquivo]'}`
    return `${p}Lead: [mandou ${tipo}]`
  }
  const quem = m.type === 'agent' ? 'Victor (mensagem manual dele ou da equipe)' : 'Victor (você)'
  if (m.type === 'agent' && tipo === 'audio') return `${quem}, em áudio: ${sabido || '[áudio que não deu para ouvir]'}`
  if (tipo === 'text') return `${quem}: ${textoDe(m).slice(0, 700)}`
  const d = MIDIAS.find(([k]) => String(m.payload?.url ?? '').includes(k))
  return `${quem}: [${d ? d[1] : tipo}]`
}

const POPULARES = ['gmail.com', 'hotmail.com', 'outlook.com', 'yahoo.com', 'yahoo.com.br', 'icloud.com', 'live.com', 'uol.com.br', 'bol.com.br', 'terra.com.br', 'outlook.com.br', 'hotmail.com.br', 'msn.com']
function distancia(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return d[a.length][b.length]
}
/** o e-mail que o lead ESCREVEU (o falado em áudio não vale: letra errada cria a conta no e-mail errado) */
function emailNoTexto(t: string): string {
  const m = t.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/)
  return m ? m[0].toLowerCase().replace(/\.+$/, '') : ''
}
/** e-mail com cara de erro de digitação: domínio quase igual a um dos mais usados (gmail.con, gmial.com, hotmal.com) */
function emailSuspeito(email: string): boolean {
  const dominio = email.split('@')[1] ?? ''
  if (POPULARES.includes(dominio)) return false
  return POPULARES.some((p) => distancia(dominio, p) <= 2)
}

/* O nome completo (o Victor pede junto com o print e o e-mail). Só vale o que tem cara de nome: de 2 a 7 palavras, só letras. */
const PARTICULAS = new Set(['de', 'da', 'do', 'dos', 'das', 'e'])
const NAO_E_NOME = new Set(('email mail segue aqui meu minha conta print deposito pronto obrigado obrigada boa bom tarde dia noite oi ola esse este essa esta ta ok feito fiz ja mandei enviei nome completo usei corretora deriv que pra para com por favor sim nao eu voce como qual quando onde abri tenho quero vou um uma o a os as no na em saldo pix valor reais dolares login senha acesso plataforma certo isso tudo bem blz beleza show top opa fala mano irmao cara vlw valeu pode ser vamos nessa entendi muito agora depois ainda hoje amanha fazer consegui deu certinho perfeito legal massa otimo claro verdade ajuda duvida tem ter vai estou to ai la mas so mais menos sem ate espera manda mandar enviar video audio live lives grupo link').split(' '))
function nomeNaLinha(linha: string): string {
  let s = linha.replace(/[A-Za-z0-9._%+-]+@\S+/g, ' ')
  s = s.replace(/^\s*(?:(?:meu\s+)?nome(?:\s+completo)?(?:\s+(?:é|e))?|me\s+chamo|sou\s+(?:o|a))\s*[:-]?\s*/i, '')
  s = s.replace(/[\s.,;:!|/-]+$/g, '').replace(/^[\s.,;:|/-]+/g, '').replace(/\s+/g, ' ').trim()
  if (s.length < 5 || s.length > 70 || !/^[\p{L}' ]+$/u.test(s)) return ''
  const p = s.split(' ')
  if (p.length < 2 || p.length > 7) return ''
  for (const w of p) {
    const k = semAcento(w)
    if (PARTICULAS.has(k)) continue
    if (k.length < 2 || NAO_E_NOME.has(k)) return ''
  }
  return p.map((w) => PARTICULAS.has(w.toLowerCase()) ? w.toLowerCase() : w.toLowerCase().replace(/(^|')\p{L}/gu, (c) => c.toUpperCase())).join(' ')
}
/** o nome que o lead ESCREVEU: numa linha com rótulo ("Nome completo: ...") ou numa mensagem que também traz o e-mail */
function nomeNoTexto(t: string): string {
  const temEmail = !!emailNoTexto(t)
  for (const linha of t.split('\n')) {
    const rotulo = /^\s*(?:(?:meu\s+)?nome|me\s+chamo)\b/i.test(linha)
    if (!temEmail && !rotulo) continue
    const n = nomeNaLinha(linha)
    if (n) return n
  }
  return ''
}
/** o que sobra da mensagem tirando o e-mail, o nome e os rótulos: vazio = a mensagem era só os dados */
function sobraDosDados(t: string): string {
  return t.split('\n').map((l) => (nomeNaLinha(l) ? '' : semAcento(l).replace(/[a-z0-9._%+-]+@\S+/g, ' '))).join(' ')
    .replace(/\b(?:nome completo|meu nome e|me chamo|nome|e-mail|email|segue|aqui esta|ai esta|meu|o|e)\b/g, ' ').replace(/[^a-z]/g, '')
}

/**
 * Print aprovado + e-mail informado = cria o acesso do lead na plataforma (uma vez só).
 * Quem cria a conta é o caminho de sempre da plataforma: aqui só entra o cadastro em leads_capturados, igual ao da página
 * de cadastro; o gatilho abre o pedido, o servidor cria a conta com a senha provisória e manda o e-mail, o cadastro é
 * aprovado e o banco chama de volta a ação "aprovado", que entrega o login e as boas-vindas no WhatsApp.
 */
async function criarAcesso(contato: Contato, tel: string): Promise<string> {
  const reg = (await conversa(tel)) ?? {}
  const email = String(reg.email_informado ?? '')
  if (!reg.print_aprovado_em || !email) return 'falta print ou e-mail'
  if (!(await reservar(tel, 'cadastro_pedido_em=is.null', { cadastro_pedido_em: new Date().toISOString() }))) return 'acesso já pedido'
  try {
    // o e-mail já tem conta na plataforma: não cria outra; libera (se estava restrita) e dá as boas-vindas
    const ja = (await banco(`clientes?marca=eq.globalfly&email=ilike.${encodeURIComponent(email.replace(/[%_*]/g, (c) => '\\' + c))}&select=user_id&limit=1`) as any[])[0]
    if (ja?.user_id) {
      await mandarTexto(contato.user_ns, `Tudo conferido! Vi aqui que o e-mail ${email} já tem acesso na plataforma, então é só entrar com ele e a sua senha. Se não lembrar da senha, toque em "Esqueci a senha" na tela de entrar.`)
      return `e-mail já tinha conta: ${await liberarEMandarEtapa3(contato, ja.user_id, 'print-ia', tel)}`
    }
    const parceiro = String(reg.parceiro || conta().parceiro)
    const nome = String(reg.nome_informado || contato.name || '').replace(/\s+/g, ' ').trim()
    await banco('leads_capturados?on_conflict=marca,email_normalizado', 'POST', {
      marca: 'globalfly', nome: nome.length >= 3 ? nome.slice(0, 120) : email.split('@')[0], email, telefone: `+${tel}`,
      email_normalizado: email, telefone_normalizado: tel, parceiro,
      origem: 'whatsapp', meio: 'atendimento', campanha: `atendimento-${parceiro === 'n' ? 'naor' : 'victor'}`, conteudo: 'print-e-email',
      pagina: `https://globalflytrade.com/${parceiro}/inicio?parceiro=${parceiro}&o=wpp-atendimento&${utm()}&utm_content=print-e-email`,
      tempo_na_pagina: 0, profundidade: 0, visitas: 1, pontuacao: 95, temperatura: 'quente', consentiu_contato: false,
      atualizado_em: new Date().toISOString(), inscricao_recebida_em: new Date().toISOString(),
    }, { Prefer: 'resolution=merge-duplicates,return=minimal' })
    await mandarTexto(contato.user_ns, `Tudo conferido! Estou criando o seu acesso na plataforma com o e-mail ${email}. Em instantes eu te mando aqui o login.`)
    return 'cadastro registrado'
  } catch (e) {
    // não deu para registrar: desfaz a reserva e a equipe assume
    await banco(`wpp_atendimento?telefone=eq.${tel}`, 'PATCH', { cadastro_pedido_em: null }).catch(() => null)
    await etiquetar(contato.user_ns, 'precisa-humano')
    await mandarTexto(contato.user_ns, 'Recebi tudo certinho. Deixa eu finalizar o seu acesso aqui e já te mando o login.')
    throw e
  }
}

/** o print foi aprovado (pela I.A. ou pela equipe): com o e-mail em mãos cria o acesso; sem ele, pede o e-mail */
async function comPrintAprovado(contato: Contato, tel: string, por: string, oque = 'Print'): Promise<string> {
  const reg = (await conversa(tel)) ?? {}
  await guardar(tel, { user_ns: contato.user_ns, ...(reg.print_aprovado_em ? {} : { print_aprovado_em: new Date().toISOString() }) })
  await etiquetar(contato.user_ns, 'print-aprovado')
  // o telefone deste WhatsApp já é de um cliente da plataforma: não precisa de conta nova
  const cliente = reg.teste_sem_conta ? null : ((await rpc('wpp_cliente_por_telefone', { p_tel: tel, p_marca: 'globalfly' }) as any[])[0] ?? null)
  if (cliente?.user_id) {
    await guardar(tel, { user_id: cliente.user_id })
    return `já era cliente: ${await liberarEMandarEtapa3(contato, cliente.user_id, por, tel)}`
  }
  let atual = reg
  if (!atual.email_informado) { await dormir(6000); atual = (await conversa(tel)) ?? {} }      // o e-mail pode estar chegando na mensagem seguinte
  if (atual.email_informado) return criarAcesso(contato, tel)
  await mandarTexto(contato.user_ns, atual.nome_informado
    ? `${oque} conferido ✅ Agora só falta o seu e-mail (o mesmo que você usou na corretora). Escreve ele aqui pra mim que eu já libero o seu acesso.`
    : `${oque} conferido ✅ Agora só falta o seu nome completo e o seu e-mail (o mesmo que você usou na corretora). Escreve aqui pra mim que eu já libero o seu acesso.`)
  return 'pedi o e-mail'
}

/** onde o lead está, pelos dados do sistema (etiquetas do NicoChat + cadastro e Deriv na plataforma) */
async function situacaoDoLead(c: Contato, tel: string): Promise<{ texto: string; etapa2: boolean }> {
  const t = new Set(c.tags)
  const etapa3 = t.has('etapa-3-enviada'), etapa2 = t.has('etapa-2-enviada')
  const reg = (await conversa(tel)) ?? {}
  const cli = reg.teste_sem_conta && !reg.cadastro_pedido_em ? null
    : ((await rpc('wpp_cliente_por_telefone', { p_tel: tel, p_marca: 'globalfly' }).catch(() => [])) as any[])[0] ?? null
  const contas = cli?.user_id
    ? (await banco(`contas_deriv?user_id=eq.${cli.user_id}&marca=eq.globalfly&tipo=eq.real&select=saldo`).catch(() => [])) as any[]
    : []
  const comSaldo = contas.some((x) => Number(x.saldo) > 0)
  const temAcesso = etapa3 || !!cli                       // já recebeu as boas-vindas, ou o telefone já é de um cliente
  const print = !!reg.print_aprovado_em || t.has('print-aprovado'), email = String(reg.email_informado ?? '')
  const l: string[] = []
  l.push(etapa3 ? '- Atendimento: já recebeu o login e a mensagem de boas-vindas (acesso liberado e link da comunidade).'
    : etapa2 && reg.print_veredito?.sem_tutorial ? '- Atendimento: mandou o comprovante do depósito antes de receber o passo do depósito. Esse passo foi dispensado: ele já depositou, não ensine a depositar nem diga que vai mandar o próximo passo.'
    : etapa2 ? '- Atendimento: já avisou que tem conta na Deriv e já recebeu o passo do depósito (áudios, vídeo do Pix) com o pedido do print do saldo, do nome completo e do e-mail.'
    : '- Atendimento: recebeu só o primeiro passo (boas-vindas e o link da corretora). Ainda não recebeu o passo do depósito.')
  // 19/12/2026: o áudio e o vídeo da verificação de conta só saem para quem a Deriv pediu documento, e uma vez só
  if (SUBFLUXO.verificacao) l.push(t.has('verificacao-enviada')
    ? '- Verificação de conta na Deriv: já recebeu o áudio e o vídeo com o passo a passo (não saem de novo; se ainda tiver dúvida, responda pela base).'
    : '- Verificação de conta na Deriv: ainda não recebeu o áudio e o vídeo com o passo a passo (eles só saem se ele disser ou mostrar que a Deriv está pedindo documento ou verificação).')
  if (!temAcesso) {
    l.push(print ? '- Print do saldo: já mandou e foi aprovado.'
      : t.has('print-conferir') ? '- Print do saldo: mandou um print que ainda não deu para confirmar sozinho, e já foi pedido o print que resolve (a tela inicial da Deriv com o saldo da conta real, ou o comprovante do Pix). Se ele perguntar, diga que é só mandar esse print aqui, que a liberação é na hora; não diga que está "em conferência".'
      : reg.print_veredito?.conta_aberta ? '- Print do saldo: mandou um print que mostra a conta na corretora ABERTA, mas ainda sem depósito (conta demo ou saldo zero). Já foi parabenizado pela conta aberta e avisado de que falta o primeiro depósito na conta real.'
      : t.has('print-recebido') ? '- Print do saldo: mandou imagem, mas o depósito ainda não foi confirmado por ela.'
      : '- Print do saldo: ainda não mandou.')
    l.push(email ? `- E-mail da corretora: já informou (${email}).` : '- E-mail da corretora: ainda não informou (precisa escrever aqui na conversa).')
    l.push(reg.nome_informado ? `- Nome completo: já informou (${reg.nome_informado}).` : '- Nome completo: ainda não informou (peça junto com o que falta, sem travar o atendimento por isso).')
    l.push(reg.cadastro_pedido_em ? '- Acesso à plataforma: está sendo criado pelo sistema; o login chega aqui na conversa em instantes.'
      : '- Acesso à plataforma: ainda não foi criado (só é criado depois do print aprovado e do e-mail informado).')
  } else {
    l.push('- Acesso à plataforma: já tem.')
    l.push(!contas.length ? '- Deriv na plataforma: ainda não conectou.'
      : comSaldo ? '- Deriv na plataforma: conectada, com saldo na conta real.'
      : '- Deriv na plataforma: conectada, sem saldo na conta real (ou o saldo ainda não foi transferido para Options).')
  }
  l.push('- Próximo passo dele: ' + (temAcesso
      ? (comSaldo ? 'usar a plataforma e participar das lives.' : 'entrar na plataforma, conectar a conta da Deriv (conta real, com saldo transferido para Options) e participar das lives.')
    : !etapa2 ? 'abrir a conta na Deriv (ou usar a que já tem) e avisar aqui.'
    : reg.cadastro_pedido_em ? 'aguardar o login, que chega aqui em instantes.'
    : !print && !email ? 'depositar na conta real da Deriv e mandar aqui o print do saldo, o nome completo e o e-mail que usou na corretora.'
    : !print ? 'mandar aqui o print do saldo da conta real (o e-mail já chegou).'
    : 'escrever aqui o e-mail que usou na corretora (o print já foi aprovado).'))
  return { texto: l.join('\n'), etapa2 }
}

/* ------------------------------------------------------------------ a primeira mensagem com outra frase */
/*
 * 10/12/2026, Tiago: "as vezes o cliente muda a mensagem de inicio quando chega no wpp… crie uma regra pra qdo o
 * cliente mandar uma mensagem inicial que dê a entender que ele esta querendo fazer parte do projeto, o fluxo seja
 * iniciado mesmo assim". Caso real: "boa noite queria saber sobre a sala" (sem "assisti o vídeo") ficou sem resposta,
 * porque a resposta padrão só atende quem já está no funil.
 * Agora a resposta padrão, para quem NÃO está no funil, chama { acao:'primeira' }. Só segue se o contato é novo de
 * verdade (nenhuma mensagem nossa ou da equipe na conversa e a 1ª mensagem dele de menos de 24 h): assim os contatos
 * pessoais e antigos do número nunca são abordados. A I.A. lê o que ele escreveu e, se é alguém querendo saber do
 * projeto, manda a Etapa 1 (o mesmo fluxo da frase do botão). Senão, não manda nada (a equipe responde).
 */
const ESQUEMA_PRIMEIRA = {
  type: 'object', additionalProperties: false,
  properties: { quer_projeto: { type: 'boolean' }, motivo: { type: 'string' } },
  required: ['quer_projeto', 'motivo'],
}
const sistemaPrimeira = () => `Você lê a PRIMEIRA mensagem (ou as primeiras) que um contato NOVO mandou para o WhatsApp comercial de ${conta().pessoa}, da GlobalFly Trade.
Esse número recebe quem viu um anúncio, um vídeo ou uma live: o projeto de compartilhamento de receita, a sala de operações ao vivo, as I.A. que operam na corretora Deriv, o curso de day trade gratuito.
Responda "quer_projeto": true quando a mensagem mostra interesse, mesmo com outras palavras ou com erros de digitação: querer saber como funciona, participar, entrar, a sala, a live, o ao vivo, operar junto, o projeto, as vagas, o compartilhamento, ganhar em dólar, a corretora, "vi seu vídeo/anúncio/story", "tenho interesse", "quero saber mais", "me explica", "como faço", ou um cumprimento sozinho ("oi", "olá", "boa noite", "oi ${conta().primeiro}") sem outro assunto.
Responda false quando o assunto é outro: pessoal ou de família, cobrança, fornecedor, proposta comercial ou parceria, número errado, propaganda, ou alguém que já é aluno pedindo suporte da conta.
Em "motivo", uma frase curta em português dizendo o que você entendeu.`
async function classificarPrimeira(texto: string): Promise<{ quer_projeto: boolean; motivo: string; modelo: string }> {
  const pedido = `Mensagem do contato:\n${texto.slice(0, 1500)}`
  if (await usaOpenAI()) {
    try {
      const r = await openaiJson(sistemaPrimeira(), [{ type: 'input_text', text: pedido }], ESQUEMA_PRIMEIRA, 'primeira', (await config()).NICOCHAT_OPENAI_MODELO || OPENAI_MODELO)
      if (typeof r?.quer_projeto !== 'boolean') throw new Error('openai: resposta inválida')
      return { quer_projeto: r.quer_projeto, motivo: String(r.motivo ?? ''), modelo: String(r.modelo ?? 'openai') }
    } catch (e) { console.error('openai primeira', e) }
  }
  try {
    const r = await geminiJson(sistemaPrimeira() + '\nResponda só o JSON {"quer_projeto": true|false, "motivo": "..."}.', [{ text: pedido }], await modelosDe('NICOCHAT_MODELOS_CONVERSA'))
    if (typeof r?.quer_projeto !== 'boolean') throw new Error('gemini: resposta inválida')
    return { quer_projeto: r.quer_projeto, motivo: String(r.motivo ?? ''), modelo: String(r.modelo ?? 'gemini') }
  } catch (e) {
    console.error('gemini primeira', e)
    const r = await claudeJson(sistemaPrimeira(), [{ type: 'text', text: pedido }], ESQUEMA_PRIMEIRA, 'low')
    return { quer_projeto: r.quer_projeto === true, motivo: String(r.motivo ?? ''), modelo: MODELO }
  }
}
async function aoPrimeira(b: any) {
  const c = b.user_ns ? await contatoPorNs(String(b.user_ns)) : await contatoPorTelefone(b.telefone)
  const tel = digitos(c?.phone || b.telefone)
  if (!c || !tel) return
  if (doFunil(c) || c.pausado) return                                   // já é do funil, ou a equipe assumiu
  const etapa1 = conta().subfluxo.etapa1
  if (!etapa1) { await registrar('primeira', tel, null, false, { motivo: 'conta sem o fluxo da Etapa 1' }); return }
  await dormir(6000)                                                      // junta as mensagens seguidas
  const todas = await mensagens(c.user_ns, 30)                            // da mais nova para a mais antiga
  if (todas.some((m) => m.type === 'out' || m.type === 'agent')) {
    await registrar('primeira', tel, null, false, { motivo: 'contato que já conversou antes: a equipe responde' }); return
  }
  const entradas = todas.filter((m) => m.type === 'in')
  const agora = Date.now() / 1000
  if (!entradas.length || agora - Number(entradas[entradas.length - 1].ts) > 24 * 3600) {
    await registrar('primeira', tel, null, false, { motivo: 'contato antigo: a equipe responde' }); return
  }
  const texto = [...entradas].reverse().filter((m) => tipoDe(m) === 'text' && textoDe(m)).map(textoDe).join('\n')
  if (!texto) return
  // várias mensagens seguidas chamam a resposta padrão várias vezes: só a primeira chamada decide
  const ts = Math.floor(Number(entradas[0].ts))
  await guardar(tel, { user_ns: c.user_ns })
  if (!(await reservar(tel, `or=(respondido_ts.is.null,respondido_ts.lt.${ts})`, { respondido_ts: ts }))) return
  const r = await classificarPrimeira(texto)
  if (r.quer_projeto) await mandarFluxo(c.user_ns, etapa1)
  await registrar('primeira', tel, null, true, { etapa1: r.quer_projeto, motivo: r.motivo, modelo: r.modelo, texto: texto.slice(0, 300) })
}

/**
 * A conversa (07/12/2026, Tiago: "escutar um áudio e responder do jeito certo com base no conhecimento").
 * Chamada pelo NicoChat em toda mensagem de texto ou de áudio de um lead do funil que não seja gatilho de etapa.
 * Um caminho só: junta as mensagens novas, ouve os áudios, lê a conversa e a situação do lead e responde uma vez.
 * simular:true não envia nem marca nada e devolve o que faria (para conferir).
 */
async function aoConversa(b: any): Promise<Record<string, any>> {
  const inicio = Date.now()
  const simular = b.simular === true, forcar = b.forcar === true
  let c0 = b.user_ns ? await contatoPorNs(String(b.user_ns)) : await contatoPorTelefone(b.telefone)
  const tel = digitos(c0?.phone || b.telefone)
  if (!c0 || !tel || !doFunil(c0)) return { fim: 'fora do funil' }
  if (c0.pausado && !simular) return { fim: 'bot pausado (alguém da equipe assumiu)' }
  // Uma etapa está saindo agora (áudio, vídeo, link, áudio): a resposta espera ela terminar. Sem isso a I.A. respondia no
  // meio dos áudios, ou antes do áudio de boas-vindas falando de "o link que te mandei" (17/12/2026: 14 conversas em 259).
  if (c0.saindo && !simular) {
    const esperou = await esperarAEtapa(c0.user_ns)
    c0 = (await contatoPorNs(c0.user_ns)) ?? c0
    if (c0.pausado) return { fim: 'bot pausado (alguém da equipe assumiu)' }
    console.log('conversa esperou a etapa', c0.user_ns, esperou)
  }
  if (!simular && !b.semEspera) await dormir(7000)                 // junta mensagens seguidas

  const reg = (await conversa(tel)) ?? {}
  // da mais antiga para a mais nova; depois de um #excluir (número de teste) a conversa anterior não conta
  // (a Z-API às vezes entrega a mesma mensagem do lead duas vezes: a repetida, com o mesmo id, não é mensagem nova)
  const vistas = new Set<string>()
  const todas = (await mensagens(c0.user_ns, 30)).filter((m) => ['in', 'out', 'agent'].includes(m.type) && Number(m.ts) > Number(reg.reinicio_ts ?? 0)).reverse()
    .filter((m) => { const k = m.type === 'in' ? String(m.mid ?? '').trim() : ''; if (!k) return true; if (vistas.has(k)) return false; vistas.add(k); return true })
  const tr: Record<string, string> = { ...(reg.transcricoes ?? {}) }
  const agora = Date.now() / 1000
  const deFora = [...todas].reverse().find((m) => m.type !== 'in')
  const daEquipe = [...todas].reverse().find((m) => m.type === 'agent')
  // novas = o que chegou depois da última vez que o assistente respondeu (ou, na 1ª vez, depois da última mensagem nossa)
  const corte = (simular || b.semEquipe === true || b.aposEtapa === true) && b.desde_ts ? Number(b.desde_ts)
    : Math.max(Number(reg.respondido_ts ?? 0) || Number(deFora?.ts ?? 0), Number(daEquipe?.ts ?? 0))
  const novas = todas.filter((m) => m.type === 'in' && Number(m.ts) > corte && (forcar || agora - Number(m.ts) < 15 * 60))
  if (!novas.length) return { fim: 'nada novo para responder' }
  const ts = Math.floor(Number(novas[novas.length - 1].ts))

  // só uma chamada responde cada leva de mensagens
  if (!simular && b.semEquipe !== true) {          // o modo semEquipe vem só da ronda, que já evita repetir (log sem-equipe)
    await guardar(tel, { user_ns: c0.user_ns })
    if (!(await reservar(tel, `or=(respondido_ts.is.null,respondido_ts.lt.${ts})`, { respondido_ts: ts }))) return { fim: 'outra chamada já está respondendo' }
  }

  // ouve os áudios novos
  let ouviu = 0, falhou = 0
  await Promise.all(novas.filter((m) => tipoDe(m) === 'audio' && !tr[String(m.id)] && m.payload?.url).slice(-6).map(async (m) => {
    const t = await transcreverUrl(m.payload.url).catch((e) => { console.error('transcrição', e); return '' })
    if (t) { tr[String(m.id)] = t; ouviu++ } else falhou++
  }))
  // e os áudios que o Victor ou a equipe mandaram por fora (08/12/2026, Tiago: "a I.A. interpretar o áudio que o Victor
  // mesmo mandou e continuar a conversa a partir dali"): sem ouvir, ela responderia sem saber o que foi dito
  await Promise.all(todas.filter((m) => m.type === 'agent' && tipoDe(m) === 'audio' && !tr[String(m.id)] && m.payload?.url && agora - Number(m.ts) < 12 * 3600).slice(-3).map(async (m) => {
    const t = await transcreverUrl(m.payload.url).catch((e) => { console.error('transcrição da equipe', e); return '' })
    if (t) { tr[String(m.id)] = t; ouviu++ }
  }))
  if (ouviu && !simular) {
    const chaves = Object.keys(tr).slice(-60)                      // guarda só as últimas
    await guardar(tel, { transcricoes: Object.fromEntries(chaves.map((k) => [k, tr[k]])) })
  }
  const uteis = novas.filter((m) => (tipoDe(m) === 'text' && textoDe(m)) || tr[String(m.id)])
  if (!uteis.length) {
    if (falhou && !simular) await mandarTexto(c0.user_ns, 'Não consegui ouvir o seu áudio aqui 😕 Consegue me escrever a sua dúvida?')
    return { fim: falhou ? 'áudio que não deu para ouvir: pedi para escrever' : 'nada que peça resposta' }
  }

  // o lead escreveu o e-mail e/ou o nome completo (valem enquanto o acesso dele não foi criado)
  const textosNovos = novas.filter((m) => tipoDe(m) === 'text').map(textoDe)
  const emailNovo = textosNovos.map(emailNoTexto).filter(Boolean).pop() ?? ''
  const nomeNovo = textosNovos.map(nomeNoTexto).filter(Boolean).pop() ?? ''
  const aberto = !reg.cadastro_pedido_em && !c0.tags.includes('etapa-3-enviada')
  if (aberto && (emailNovo || nomeNovo)) {
    if (simular) return { fim: 'simulação: dados detectados', email: emailNovo, nome: nomeNovo, suspeito: !!emailNovo && emailSuspeito(emailNovo), print_aprovado: !!reg.print_aprovado_em }
    if (nomeNovo) await guardar(tel, { nome_informado: nomeNovo })
    if (emailNovo) {
      if (emailSuspeito(emailNovo) && reg.email_duvida !== emailNovo) {
        await guardar(tel, { email_duvida: emailNovo })
        await mandarTexto(c0.user_ns, `Só pra eu não errar: o seu e-mail é ${emailNovo} mesmo? Se tiver alguma letra trocada, me manda ele certinho. Se estiver certo, é só mandar de novo.`)
        return { fim: 'e-mail com cara de erro: pedi para confirmar', email: emailNovo }
      }
      await guardar(tel, { email_informado: emailNovo, email_em: new Date().toISOString(), email_duvida: null })
      if (reg.print_aprovado_em) return { fim: `e-mail recebido: ${await criarAcesso(c0, tel)}`, email: emailNovo, nome: nomeNovo }
    }
    // a mensagem era só os dados (sem pergunta junto): resposta fixa, sem passar pela I.A.
    if (!novas.some((m) => tipoDe(m) !== 'text') && sobraDosDados(textosNovos.join('\n')).length < 4) {
      const temEmail = !!(emailNovo || reg.email_informado)
      // o print acabou de chegar e está sendo conferido: quem responde é a conferência
      const conferindo = !reg.print_aprovado_em && !reg.print_veredito && reg.print_em && Date.now() - Date.parse(reg.print_em) < 120_000
      if (!conferindo) {
        const falta = reg.print_aprovado_em ? (temEmail ? '' : 'o seu e-mail (o mesmo que você usou na corretora)')
          : temEmail ? 'o print do saldo da sua conta real na corretora (pode esconder os dados pessoais)'
          : 'o seu e-mail e o print do saldo da sua conta real na corretora'
        if (falta) await mandarTexto(c0.user_ns, `Anotado! Agora só falta ${falta}.`)
      }
      return { fim: conferindo ? 'dados anotados; print em conferência' : 'dados anotados', email: emailNovo, nome: nomeNovo }
    }
    // veio com pergunta junto: segue para a resposta normal, que responde e lembra o que falta
  }

  const sit = await situacaoDoLead(c0, tel)
  const idsNovas = new Set(novas.map((m) => String(m.id)))
  const linhas = todas.slice(-24).map((m) => linhaDaConversa(m, tr, idsNovas.has(String(m.id)))).join('\n')
  let pedido = `SITUAÇÃO DO LEAD (dados do sistema)\n${sit.texto}\n\nCONVERSA (da mais antiga para a mais nova). As linhas com ▶ são as mensagens novas do lead:\n${linhas}\n\nResponda às mensagens ▶ (e a alguma pergunta do lead logo antes delas que tenha ficado sem resposta), na voz do Victor, sem se apresentar.`
  if (b.semEquipe === true) pedido += `\n\nATENÇÃO: você tinha dito que ia confirmar uma informação e a equipe não respondeu a tempo. Responda AGORA à pergunta do lead com o que a base e o roteiro permitem, sem pedir desculpas longas, sem dizer de novo que vai confirmar ou verificar, e leve ele ao próximo passo dele. Se o assunto for saque que não caiu, conta bloqueada, reclamação, reembolso, jurídico ou imposto, ou se não houver nada na base que responda, use "sem_resposta" (a equipe continua com o caso).`
  // 19/12/2026: chamada do fim da Etapa 2 (ver aoVerificacaoAposEtapa). O passo do depósito já saiu; só falta saber se a
  // mensagem que abriu a etapa também dizia que a Deriv pediu documento.
  if (b.aposEtapa === true) pedido += `\n\nATENÇÃO: o passo do depósito ACABOU de ser enviado a este lead (áudios e vídeo do Pix), em resposta às mensagens ▶. Não responda a elas de novo. Só interessa uma coisa: nas mensagens ▶ ele disse que a Deriv está PEDINDO documento ou verificação da conta? Se disse, use "pede_documento" (resposta vazia). Se não disse (por exemplo, só avisou que abriu a conta, ou contou que JÁ enviou ou JÁ verificou os documentos), use "sem_resposta" com a resposta vazia.`
  if (b.so_pedido === true) return { pedido }

  let r: Resposta
  try {
    r = await responderConversa(pedido)
    // termo proibido na resposta: pede de novo uma vez; se insistir, não envia e passa para a equipe
    let achados = await proibidosEm(r.resposta)
    if (achados.length) {
      r = await responderConversa(`${pedido}\n\nATENÇÃO: a sua resposta anterior usou um termo proibido nas regras de linguagem. Escreva de novo sem falar da modalidade das operações e sem esse termo, respondendo só ao que foi perguntado.`)
      achados = await proibidosEm(r.resposta)
      if (achados.length) r = { intencao: 'precisa_humano', resposta: 'Deixa eu ver isso aqui e já te respondo.', modelo: `${r.modelo} (barrado: termo proibido)` }
    }
    r = respostaDePerda(novas.map((m) => tipoDe(m) === 'text' ? textoDe(m) : tr[String(m.id)] ?? '').join('\n'), r, !!ajustesDaConta(await config()))
  } catch (e) {
    // a I.A. inteira falhou (cota ou Google fora): o lead não fica no vácuo e a equipe é avisada
    if (!simular) {
      await etiquetar(c0.user_ns, 'precisa-humano')
      await mandarTexto(c0.user_ns, 'Recebi a sua mensagem, já te respondo por aqui.')
    }
    return { fim: 'a I.A. falhou: avisei a equipe', erro: String((e as Error)?.message ?? e).slice(0, 300) }
  }
  // as nossas últimas mensagens escritas (as da conversa, não os textos fixos das etapas com links)
  const nossas = todas.filter((m) => m.type !== 'in' && tipoDe(m) === 'text' && !/https?:\/\//.test(textoDe(m))).slice(-4).map(textoDe)
  const resposta = dosarEmojis(r.resposta.trim(), nossas)
  const dataDeposito = r.intencao === 'duvida_respondida' ? dataValida(r.data_deposito) : ''
  const saida = { intencao: r.intencao, modelo: r.modelo, novas: novas.length, audios: ouviu, ms: Date.now() - inicio,
    ouvido: novas.map((m) => tr[String(m.id)]).filter(Boolean).map((x) => x.slice(0, 200)), resposta: resposta.slice(0, 900),
    ...(dataDeposito ? { data_deposito: dataDeposito } : {}) }
  if (simular) return { ...saida, situacao: sit.texto, conversa: linhas }
  if (b.aposEtapa === true && r.intencao !== 'pede_documento') return { ...saida, fim: 'depois da Etapa 2: a mensagem não era pedido de documento (nada enviado)' }
  // a I.A. achou o nome completo numa mensagem sem rótulo: guarda (se ainda não tinha e se tem cara de nome)
  const nomeDaIa = aberto && !nomeNovo && !reg.nome_informado ? nomeNaLinha(String(r.nome ?? '')) : ''
  if (nomeDaIa) await guardar(tel, { nome_informado: nomeDaIa })

  // antes de enviar: alguém assumiu? chegou mensagem mais nova (a chamada dela responde tudo)?
  const c1 = await contatoPorNs(c0.user_ns)
  if (!c1 || c1.pausado) return { ...saida, fim: 'não enviei: bot pausado' }
  const depois = await mensagens(c0.user_ns, 6).catch(() => [])
  if (depois.some((m) => m.type === 'in' && Math.floor(Number(m.ts)) > ts)) return { ...saida, fim: 'não enviei: chegou mensagem mais nova' }

  if (r.intencao === 'abriu_conta') {
    const tinha = c0.tags.includes('etapa-2-enviada'), tem = c1.tags.includes('etapa-2-enviada')
    // já há comprovante (aprovado, em conferência ou acabando de chegar): o passo que ensina a depositar não sai;
    // quem responde é a conferência do comprovante
    const reg1 = (await conversa(tel)) ?? {}
    const printEm = reg1.print_em ? Date.parse(reg1.print_em) / 1000 : 0
    const conferindo = !!printEm && !reg1.print_veredito && Date.now() / 1000 - printEm < 180
    // imagem ou arquivo que acabou de chegar e a conferência ainda não pegou (a que já foi recusada não segura nada)
    const midia = [...todas].reverse().find((m) => m.type === 'in' && ['image', 'file'].includes(tipoDe(m)) && agora - Number(m.ts) < 180)
    const naoPega = !!midia && Number(midia.ts) > printEm
    if (!tem && (reg1.print_aprovado_em || c1.tags.includes('print-aprovado') || c1.tags.includes('print-conferir') || conferindo || naoPega)) {
      return { ...saida, fim: 'não mandei o passo do depósito: o lead já mandou comprovante' }
    }
    // o print dele acabou de mostrar a conta aberta, sem depósito: a conferência do print já respondeu ("Boa! Vi aqui que
    // a sua conta na corretora já está aberta") e está mandando o passo do depósito. Sem isto saíam as duas respostas
    // seguidas (17/12/2026: "Boa! Vi aqui..." e, 1 s depois, "Show, vou te mandar o próximo passo").
    if (reg1.print_veredito?.conta_aberta && printEm && Date.now() / 1000 - printEm < 90) {
      return { ...saida, fim: 'não respondi: a conferência do print já avisou da conta aberta e mandou o passo do depósito' }
    }
    if (!tem) { if (resposta) await mandarTexto(c0.user_ns, resposta); await dormir(2500); await mandarFluxo(c0.user_ns, SUBFLUXO.etapa2) }
    else if (tinha) await mandarTexto(c0.user_ns, 'O passo do depósito está aqui em cima 👆 Se travar em alguma parte, me fala que eu te ajudo.')
    // (se a etiqueta entrou agora, a palavra-chave já disparou a Etapa 2: não mando nada por cima)
  } else if (r.intencao === 'pede_documento') {
    // 19/12/2026 (Victor): a Deriv pediu documento a este lead. Sai o áudio dele e o vídeo do passo a passo, sem texto por cima.
    if (await mandarVerificacao(c0.user_ns)) return { ...saida, fim: 'respondido', verificacao: 'mandei o áudio e o vídeo da verificação de conta' }
    if (b.aposEtapa === true) return { ...saida, fim: 'depois da Etapa 2: o lead já tinha recebido a verificação (nada enviado)' }
    // já recebeu, ou a conta não tem esse fluxo: a resposta sai por texto, com o que a base diz
    let texto = ''
    try {
      const r2 = await responderConversa(`${pedido}\n\nATENÇÃO: o áudio e o vídeo da verificação NÃO vão sair agora (o lead já recebeu, ou não estão disponíveis). Responda por texto com o que a base diz sobre a verificação da conta na Deriv, sem prometer vídeo, e use "duvida_respondida".`)
      if (r2.intencao !== 'pede_documento' && !(await proibidosEm(r2.resposta)).length) texto = dosarEmojis(r2.resposta.trim(), nossas)
    } catch (e) { console.error('pede_documento por texto', e) }
    await mandarTexto(c0.user_ns, texto || 'A verificação é feita dentro da própria Deriv e costuma ser rápida: é só seguir o que a tela pede (documento, selfie e comprovante de endereço). Se algum documento for recusado, a Deriv avisa por e-mail o motivo.\n\nSe travar em alguma parte, me fala que eu te ajudo.')
    return { ...saida, fim: 'respondido (verificação por texto: o lead já tinha recebido o vídeo, ou a conta não tem o fluxo)' }
  } else if (resposta) {
    // 10/12/2026: nunca dois "vou confirmar" seguidos. Se a nossa última mensagem já prometeu um retorno e ninguém da
    // equipe falou depois, outro desvio não sai (a etiqueta e o aviso à equipe continuam); o lead não fica ouvindo a mesma frase.
    const ultima = [...todas].reverse().find((m) => m.type !== 'in')
    const jaDesviou = ultima?.type === 'out' && DESVIO.test(textoDe(ultima))
    if (r.intencao === 'precisa_humano' && jaDesviou) {
      await etiquetar(c0.user_ns, 'precisa-humano')
      return { ...saida, fim: 'não enviei: seria o 2º "vou confirmar" seguido (a equipe já foi avisada)' }
    }
    await mandarTexto(c0.user_ns, resposta)
    // 19/12/2026 (Naor): o lead disse quando vai ter o dinheiro e a vaga ficou segura até lá. O lembrete do NicoChat lê o campo.
    if (dataDeposito) {
      await campo(c0.user_ns, 'data_deposito', dataDeposito).catch((e) => console.error('data_deposito', e))
      await etiquetar(c0.user_ns, 'data-marcada')
      await registrar('data-marcada', tel, null, true, { data: dataDeposito, parceiro: conta().parceiro })
    }
  }
  if (r.intencao === 'precisa_humano') await etiquetar(c0.user_ns, 'precisa-humano')
  else if (b.semEquipe === true && resposta) await tirarEtiqueta(c0.user_ns, 'precisa-humano')     // respondido: sai da fila da equipe
  return { ...saida, fim: 'respondido' }
}

/** Frases de "vou confirmar e te dou retorno" (para não mandar duas seguidas). */
/**
 * 17/12/2026 (Tiago: "às vezes pausa do nada, para de mandar ou manda coisa errada"). Os fluxos da Etapa 1 e da Etapa 2
 * ligam o campo etapa_saindo no começo e desligam no fim. Enquanto está ligado, a conversa espera (até 90 s) para a
 * resposta da I.A. não cair no meio dos áudios. Se o fluxo morreu no meio e o campo ficou ligado, não espera: só vale se um
 * áudio ou vídeo nosso saiu nos últimos 150 s (ou, antes do 1º áudio, se a mensagem do lead é desse tempo).
 * (Quem confere se cada mídia saiu e manda reenviar é a função nicochat-envios, chamada pelos fluxos.)
 */
async function esperarAEtapa(user_ns: string): Promise<string> {
  for (let i = 0; i < 11; i++) {
    const l = await mensagens(user_ns, 8).catch(() => [] as any[])
    // (conta a última MÍDIA nossa: as respostas escritas da I.A. não provam que uma etapa está saindo)
    const nossa = l.find((m) => m.type === 'out' && m.payload?.url), qualquer = l[0]
    const idade = Date.now() / 1000 - Number((nossa ?? qualquer)?.ts ?? 0)
    if (idade > 150) {
      await campo(user_ns, 'etapa_saindo', '0').catch(() => null)          // ficou ligado de uma etapa que morreu no meio
      return `campo ligado sem envio recente (${Math.round(idade)} s): não esperei e desliguei`
    }
    await dormir(8000)
    const c = await contatoPorNs(user_ns)
    if (!c || !c.saindo) return `terminou (${(i + 1) * 8} s)`
  }
  return 'esperei 90 s e a etapa ainda saía'
}

const DESVIO = /(confirmar|conferir|verificar|checar|ver isso).{0,40}(retorno|respondo|te falo|te aviso)|em confer[eê]ncia|deixa eu (ver|confirmar|conferir|verificar)/i

/**
 * A ronda (08/12/2026, Tiago: "toda vez que a gente mandar alguma coisa a I.A. vai ser cortada? Não queria que fosse assim").
 * Qualquer mensagem manual pelo número do atendimento faz o NicoChat pausar a automação daquele contato por 30 minutos,
 * e com a pausa nenhum fluxo roda: o lead responde e fica falando sozinho. De minuto em minuto (pg_cron) esta ronda olha
 * os leads do funil que estão pausados: se o lead escreveu depois da última mensagem da equipe e ninguém voltou em
 * ESPERA_DA_EQUIPE segundos, tira a pausa e a I.A. segue dali (já lendo, e ouvindo, o que a equipe disse).
 * Não retoma quem está com "precisa-humano": esse caso é da equipe.
 */
const ESPERA_DA_EQUIPE = 120
const nomesGravados: Record<string, string> = {}          // a última lista de nomes do WhatsApp que foi para o banco (só regrava quando muda)
/**
 * 19/12/2026. A palavra-chave "abri a conta" do NicoChat dispara a Etapa 2 direto, sem passar pela conversa. Se a mesma
 * mensagem dizia que a Deriv pediu documento ("abri a conta, mas tá pedindo documento"), ninguém lia essa parte. Quando a
 * Etapa 2 termina de sair (a linha "envio" entra no registro e o banco chama aqui, gatilho wpp_verificacao_apos_etapa2), a
 * ponte olha o que o lead ESCREVEU nos últimos 20 minutos: só se alguma mensagem fala de documento ou verificação a I.A.
 * lê e decide. Pedido de documento: saem o áudio e o vídeo da verificação. Qualquer outra coisa: não sai nada.
 */
const FALA_DE_DOCUMENTO = /document|verifica[cç]|verificar|selfie|comprovante de (endere|resid)/i
async function aoVerificacaoAposEtapa(b: any): Promise<Record<string, any>> {
  const contato = await contatoPorNs(String(b.user_ns ?? ''))
  const tel = digitos(contato?.phone)
  if (!contato || !tel || !doFunil(contato)) return { fim: 'fora do funil' }
  if (!SUBFLUXO.verificacao) return { fim: 'conta sem o fluxo da verificação' }
  if (contato.tags.includes('verificacao-enviada')) return { fim: 'já recebeu a verificação' }
  const reg = (await conversa(tel)) ?? {}
  const agora = Date.now() / 1000
  const falas = (await mensagens(contato.user_ns, 30)).filter((m) => m.type === 'in' && tipoDe(m) === 'text'
    && Number(m.ts) > Number(reg.reinicio_ts ?? 0) && agora - Number(m.ts) < 20 * 60 && FALA_DE_DOCUMENTO.test(textoDe(m)))
  if (!falas.length) return { fim: 'nenhuma mensagem recente fala de documento' }
  const desde = Math.min(...falas.map((m) => Number(m.ts))) - 1
  const r = await aoConversa({ user_ns: contato.user_ns, telefone: tel, forcar: true, semEspera: true, aposEtapa: true, desde_ts: desde, simular: b.simular === true })
  return { ...r, leu: true }
}

async function aoRonda(): Promise<Record<string, unknown>> {
  // 09/12/2026: cada conta do NicoChat tem a sua lista e o seu teto de chamadas
  const saida: Record<string, unknown> = {}
  for (const k of await contas()) {
    saida[k.parceiro] = await CONTA.run(k, () => rondaDaConta()).catch((e) => ({ erro: String((e as Error)?.message ?? e).slice(0, 200) }))
  }
  return saida
}
async function rondaDaConta(): Promise<Record<string, unknown>> {
  // UMA chamada por ronda: a API do NicoChat dá 1.000 chamadas por hora para o canal inteiro (atendimento incluído), e
  // olhar contato por contato de minuto em minuto comeria esse teto. A lista já traz pausa, etiquetas e quem falou por último.
  const d = await nico('subscribers?limit=100&is_last_message_in_last_24h=yes')
  const lista = ((d?.data ?? []) as any[]).filter((x) => Number(x.paused_diff_seconds ?? 0) > 0 && x.last_message_type === 'in')
  // 22/12/2026: contato da lista sem número mas que a ponte já conhece com número (o WhatsApp escondeu depois) segue com o
  // telefone guardado, e não com a chave 000…; uma consulta só ao banco, e só quando a lista traz alguém sem número
  const conhecidos = await telefonesConhecidos(((d?.data ?? []) as any[]).filter((x) => !digitos(x?.phone)).map((x) => String(x?.user_ns ?? '')))
  const telDe = (x: any): string | null => digitos(x?.phone) ?? (conhecidos[String(x?.user_ns ?? '')] || telDoContato(x))
  // 09/12/2026: aproveita a mesma lista para guardar o nome que cada contato usa no WhatsApp (wpp_nomes): o Admin › Funil
  // mostra a pessoa pelo nome mesmo antes de ela informar o nome completo. Sem chamada a mais ao NicoChat.
  try {
    const nomes = ((d?.data ?? []) as any[]).map((x) => ({ telefone: telDe(x), user_ns: String(x.user_ns ?? ''), nome: String(x.name ?? '').trim().slice(0, 80) })).filter((n) => n.telefone && n.nome)
    const assinatura = JSON.stringify(nomes)
    if (nomes.length && assinatura !== nomesGravados[conta().canal]) {
      await banco('wpp_nomes?on_conflict=telefone', 'POST', nomes.map((n) => ({ ...n, atualizado_em: new Date().toISOString() })), { Prefer: 'resolution=merge-duplicates,return=minimal' })
      nomesGravados[conta().canal] = assinatura
    }
  } catch (e) { console.error('nomes do whatsapp', e) }
  const retomados: string[] = []
  for (const x of lista) {
    if (retomados.length >= 3) break                                                        // o resto fica para a ronda do minuto seguinte
    const tags = ((x.tags ?? []) as any[]).map((t) => String(t?.name ?? ''))
    const tel = telDe(x), user_ns = String(x.user_ns ?? '')
    if (!tel || !user_ns || !tags.some((t) => ETIQUETAS_DO_FUNIL.includes(t)) || tags.includes('precisa-humano')) continue
    // filtro grosso pela hora da lista (horário de Brasília), para não gastar chamada com quem acabou de escrever nem com
    // conversa velha; se a hora vier estranha (no futuro), não filtra e deixa a conferência fina decidir
    const idade = Date.now() / 1000 - Date.parse(String(x.last_message_at ?? '').replace(' ', 'T') + '-03:00') / 1000
    if (Number.isFinite(idade) && idade > -60 && (idade < ESPERA_DA_EQUIPE - 15 || idade > 6 * 3600 + 600)) continue
    try {
      const ms = await mensagens(user_ns, 12)
      const deNos = ms.find((m) => m.type === 'agent' || m.type === 'out')                 // a nossa mensagem mais nova
      const doLead = ms.filter((m) => m.type === 'in' && Number(m.ts) > Number(deNos?.ts ?? 0))
      if (!doLead.length) continue                                                          // a equipe falou por último: espera o lead
      const maisNova = Math.max(...doLead.map((m) => Number(m.ts))), agora = Date.now() / 1000
      if (agora - maisNova < ESPERA_DA_EQUIPE || agora - maisNova > 6 * 3600) continue      // dá tempo de a equipe responder; mensagem velha demais fica com a equipe
      await nico('subscriber/resume-bot', 'POST', { user_ns })
      const midia = doLead.some((m) => ['image', 'file'].includes(tipoDe(m)))
      await registrar('retomada', tel, null, true, { motivo: 'o lead respondeu a uma mensagem manual e ficou sem retorno', mensagens: doLead.length, midia })
      if (midia) {
        // print ou comprovante mandado durante a pausa: a conferência responde (e marca essas mensagens como atendidas)
        await aoPrint({ user_ns, forcar: true })
        await guardar(tel, { respondido_ts: Math.floor(maisNova) })
      } else {
        const r = await aoConversa({ user_ns, forcar: true, semEspera: true })
        await registrar('conversa', tel, null, r.fim === 'respondido', { ...r, origem: 'ronda' })
      }
      retomados.push(tel)
    } catch (e) {
      await registrar('retomada', tel, null, false, { erro: String((e as Error)?.message ?? e).slice(0, 300) })
    }
  }
  // 11/12/2026 (Tiago: "precisa funcionar tudo de forma fluida"): nenhum caminho fica esperando a equipe sem prazo.
  const fluxo: string[] = []
  const minDuvida = Number((await config()).NICOCHAT_DUVIDA_MINUTOS || 20)
  const minEquipe = Number((await config()).NICOCHAT_EQUIPE_MINUTOS || 15)
  // (a) print em dúvida só de forma: ninguém resolveu em DUVIDA_MINUTOS -> aprova (segue igual à aprovação da equipe)
  try {
    const ate = new Date(Date.now() - minDuvida * 60_000).toISOString(), desde = new Date(Date.now() - 24 * 3600_000).toISOString()
    const presos = await banco(`wpp_atendimento?parceiro=eq.${conta().parceiro}&print_aprovado_em=is.null&etapa3_em=is.null&print_em=lt.${ate}&print_em=gt.${desde}&print_veredito->>veredito=eq.duvida&print_veredito->>auto=eq.true&select=telefone,user_ns,print_em,print_veredito&limit=2`) as any[]
    for (const p of presos ?? []) {
      const contato = p.user_ns ? await contatoPorNs(String(p.user_ns)) : null
      if (!contato || !doFunil(contato) || contato.pausado || contato.tags.includes('print-aprovado')) continue
      // alguém da equipe falou com ele depois do print: a decisão é da equipe (e não volta a tentar)
      const ms = await mensagens(contato.user_ns, 8).catch(() => [])
      if (ms.some((m) => m.type === 'agent' && Number(m.ts) > Date.parse(String(p.print_em)) / 1000)) {
        await guardar(String(p.telefone), { print_veredito: { ...(p.print_veredito ?? {}), auto: false, auto_cancelado: 'a equipe falou depois do print' } })
        continue
      }
      const r = await comPrintAprovado(contato, String(p.telefone), `print-ia-${minDuvida}min`)
      await registrar('print-auto', String(p.telefone), null, true, { r, motivo: `dúvida só de forma e ninguém resolveu em ${minDuvida} min` })
      fluxo.push(`aprovado:${p.telefone}`)
    }
  } catch (e) { console.error('ronda: dúvidas', e) }
  // (b) "vou confirmar" sem resposta da equipe em EQUIPE_MINUTOS -> a I.A. volta e responde o que dá (assunto delicado fica)
  let voltas = 0
  for (const x of (d?.data ?? []) as any[]) {
    if (voltas >= 2) break
    const tags = ((x.tags ?? []) as any[]).map((t) => String(t?.name ?? ''))
    const tel = telDe(x), user_ns = String(x.user_ns ?? '')
    if (!tel || !user_ns || !tags.includes('precisa-humano') || !tags.some((t) => ETIQUETAS_DO_FUNIL.includes(t)) || Number(x.paused_diff_seconds ?? 0) > 0) continue
    const idade = Date.now() / 1000 - Date.parse(String(x.last_message_at ?? '').replace(' ', 'T') + '-03:00') / 1000
    if (Number.isFinite(idade) && (idade < minEquipe * 60 - 30 || idade > 6 * 3600)) continue
    try {
      const ms = await mensagens(user_ns, 12)                                                   // da mais nova para a mais antiga
      const i = ms.findIndex((m) => m.type !== 'in')
      const ultima = ms[i]
      if (!ultima || ultima.type !== 'out' || !DESVIO.test(textoDe(ultima))) continue           // a equipe já falou, ou não foi um desvio
      if (Date.now() / 1000 - Number(ultima.ts) < minEquipe * 60) continue
      const ja = await banco(`wpp_atendimento_log?telefone=eq.${tel}&acao=eq.sem-equipe&em=gt.${new Date(Date.now() - 6 * 3600_000).toISOString()}&select=id&limit=1`).catch(() => []) as any[]
      if (ja?.length) continue
      // a pergunta que ficou sem resposta: as mensagens do lead logo antes do desvio
      const antes = ms.slice(i + 1).find((m) => m.type !== 'in')
      const r = await aoConversa({ user_ns, semEquipe: true, forcar: true, semEspera: true, desde_ts: Number(antes?.ts ?? 0) })
      await registrar('sem-equipe', tel, null, r.fim === 'respondido' && r.intencao !== 'sem_resposta', { ...r, minutos: minEquipe })
      voltas++; fluxo.push(`retomou:${tel}`)
    } catch (e) { await registrar('sem-equipe', tel, null, false, { erro: String((e as Error)?.message ?? e).slice(0, 300) }) }
  }
  return { vistos: ((d?.data ?? []) as any[]).length, pausados_esperando: lista.length, retomados, fluxo }
}

/* ------------------------------------------------------------------ entrada */
Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ erro: 'só POST' }, 405)
  const { NICOCHAT_WEBHOOK_SEGREDO } = await config()
  if (!NICOCHAT_WEBHOOK_SEGREDO || req.headers.get('x-segredo') !== NICOCHAT_WEBHOOK_SEGREDO) return json({ erro: 'não autorizado' }, 401)
  const b = await req.json().catch(() => ({})) as Record<string, any>
  b.recebido_em = Math.floor(Date.now() / 1000)
  const qual = await contaDaChamada(b)
  if (!qual) return json({ erro: 'o canal deste contato ainda não está ligado na ponte' })
  return await CONTA.run(qual, () => tratar(b))
})

/** De qual conta do NicoChat é esta chamada: o canal no user_ns; sem ele, o do lead guardado pelo telefone ou pela conta. */
async function contaDaChamada(b: Record<string, any>): Promise<Conta | null> {
  const lista = await contas()
  const porCanal = (canal: string) => lista.find((k) => k.canal === canal) ?? null
  if (b.canal) return porCanal(String(b.canal))
  const doNs = canalDoNs(b.user_ns)
  if (doNs) return porCanal(doNs)
  const tel = digitos(b.telefone)
  const filtro = tel ? `telefone=eq.${tel}` : b.user_id ? `user_id=eq.${encodeURIComponent(String(b.user_id))}` : ''
  if (filtro) {
    const l = await banco(`wpp_atendimento?${filtro}&select=user_ns&limit=1`).catch(() => []) as Array<{ user_ns: string | null }>
    const c = canalDoNs(l?.[0]?.user_ns)
    if (c) return porCanal(c)
  }
  return VICTOR
}

async function tratar(b: Record<string, any>): Promise<Response> {
  const tarefas: Record<string, (b: any) => Promise<void>> = {
    aprovado: aoAprovar, print: aoPrint, etapa3: aoEtapa3, 'etapa3-enviada': aoEtapa3Enviada, etapa2: aoEtapa2, 'aprovar-print': aoAprovarPrint, 'cadastro-atrasado': aoCadastroAtrasado, reiniciar: aoReiniciar, primeira: aoPrimeira,
  }
  if (b.acao === 'codigo') {
    // síncrono: o fluxo do NicoChat guarda o que volta e cola no fim dos links curtos (vazio = link sem código, que funciona igual)
    const c = await codigoDoLead(String(b.user_ns ?? ''))
    return json({ codigo: c, sufixo: c ? `?${c}` : '' })
  }
  if (b.acao === 'ronda') {
    // chamada pelo pg_cron de minuto em minuto: responde na hora e trabalha em segundo plano (esperar:true devolve o resultado)
    if (b.esperar === true) return json(await aoRonda().catch((e) => ({ erro: String((e as Error)?.message ?? e).slice(0, 300) })))
    const trabalho = aoRonda().catch((e) => { console.error('ronda', e) })
    // @ts-ignore EdgeRuntime existe no Supabase
    if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(trabalho); else await trabalho
    return json({ ok: true })
  }
  if (b.acao === 'teste-conversa') {
    // a resposta da I.A. para mensagens de exemplo (b.mensagens), sem contato e sem mandar nada. b.antes: linhas da conversa
    // antes delas; b.situacao: a SITUAÇÃO DO LEAD; b.base e b.ajustes: ensaiar um texto novo antes de gravar em config_servicos
    const sit = String(b.situacao ?? '- Atendimento: já avisou que tem conta na Deriv e já recebeu o passo do depósito (áudios, vídeo do Pix) com o pedido do print do saldo, do nome completo e do e-mail.\n- Print do saldo: ainda não mandou.\n- E-mail da corretora: ainda não informou (precisa escrever aqui na conversa).\n- Nome completo: ainda não informou (peça junto com o que falta, sem travar o atendimento por isso).\n- Acesso à plataforma: ainda não foi criado (só é criado depois do print aprovado e do e-mail informado).\n- Próximo passo dele: depositar na conta real da Deriv e mandar aqui o print do saldo, o nome completo e o e-mail que usou na corretora.')
    const antes = (Array.isArray(b.antes) ? b.antes : []).map(String)
    const novas = (Array.isArray(b.mensagens) ? b.mensagens : [b.texto]).map((t: unknown) => `▶ Lead: ${String(t ?? '')}`)
    const pedido = `SITUAÇÃO DO LEAD (dados do sistema)\n${sit}\n\nCONVERSA (da mais antiga para a mais nova). As linhas com ▶ são as mensagens novas do lead:\n${[...antes, ...novas].join('\n')}\n\nResponda às mensagens ▶ (e a alguma pergunta do lead logo antes delas que tenha ficado sem resposta), na voz do Victor, sem se apresentar.`
    const e: Ensaio = { ...(typeof b.base === 'string' ? { base: b.base } : {}), ...(typeof b.ajustes === 'string' ? { ajustes: b.ajustes } : {}) }
    try {
      const r = respostaDePerda(novas.join('\n'), await responderConversa(pedido, e), !!ajustesDaConta(await config(), e))
      return json({ ...r, data_valida: dataValida(r.data_deposito), proibidos: await proibidosEm(r.resposta) })
    } catch (x) { return json({ erro: String((x as Error)?.message ?? x).slice(0, 300) }) }
  }
  if (b.acao === 'teste-primeira') {
    // só a leitura da I.A. sobre um texto (b.texto), sem contato e sem mandar nada: para conferir a regra
    try { return json(await classificarPrimeira(String(b.texto ?? ''))) }
    catch (e) { return json({ erro: String((e as Error)?.message ?? e).slice(0, 300) }) }
  }
  if (b.acao === 'teste-retomar') {
    // tira a pausa de um contato (para conferir o endereço da API do NicoChat sem esperar a ronda)
    try { return json({ ok: true, r: await nico('subscriber/resume-bot', 'POST', { user_ns: String(b.user_ns ?? '') }) }) }
    catch (e) { return json({ erro: String((e as Error)?.message ?? e).slice(0, 300) }) }
  }
  if (b.acao === 'arquivar') {
    // guarda um comprovante que já passou (pelo endereço dele), sem conferir de novo e sem mandar nada a ninguém
    try {
      const anexo = await baixarImagem(String(b.url ?? ''), b.arquivo === true)
      const telDoAnexo = digitos(b.telefone)
      if (!telDoAnexo) return json({ erro: 'sem telefone' })
      return json(await arquivarComprovante({ tel: telDoAnexo, user_ns: String(b.user_ns ?? ''), nome: String(b.nome ?? ''), parceiro: String(b.parceiro ?? 'v'),
        mid: String(b.mensagem_id ?? ''), ts: Number(b.ts) || 0, url: String(b.url ?? ''), anexo, veredito: b.veredito ?? null }))
    } catch (e) { return json({ erro: String((e as Error)?.message ?? e).slice(0, 300) }) }
  }
  if (b.acao === 'teste-print') {
    // conferência de um print ou PDF pelo endereço dele, sem tocar em conversa nenhuma (para testar antes de valer)
    try { return json(await conferirPrint(await baixarImagem(String(b.url ?? ''), b.arquivo === true))) }
    catch (e) { return json({ erro: String((e as Error)?.message ?? e).slice(0, 400) }) }
  }
  if (b.acao === 'teste-pedido') {
    // 19/12/2026: a resposta da I.A. para um pedido montado à mão (SITUAÇÃO DO LEAD + CONVERSA, no formato de aoConversa),
    // sem contato e sem mandar nada a ninguém. Serve para ensaiar uma regra nova do roteiro antes de valer.
    try { return json(await responderConversa(String(b.pedido ?? ''))) }
    catch (e) { return json({ erro: String((e as Error)?.message ?? e).slice(0, 400) }) }
  }
  if (b.acao === 'teste-ia') {
    // conferência de saúde: a I.A. responde? (sem mandar nada a ninguém)
    const saida: Record<string, unknown> = {}
    try { saida.claude = await claudeJson(SISTEMA_CONVERSA, [{ type: 'text', text: 'Lead: quanto custa?' }], ESQUEMA_CONVERSA, 'low') } catch (e) { saida.claude_erro = String((e as Error).message).slice(0, 300) }
    try { saida.gemini = await geminiJson(SISTEMA_CONVERSA, [{ text: 'Lead: quanto custa?' }]) } catch (e) { saida.gemini_erro = String((e as Error).message).slice(0, 300) }
    // a OpenAI é testada sempre que a chave existir, mesmo com a troca desligada: é assim que se confere a chave ANTES de ligar
    const c = await config()
    saida.openai_ligada = await usaOpenAI()
    saida.openai_tem_chave = !!c.OPENAI_API_KEY
    if (c.OPENAI_API_KEY) {
      const t0 = Date.now()
      try { saida.openai = await openaiJson(await roteiro(), [{ type: 'input_text', text: 'Lead: quanto custa?' }], ESQUEMA_CONVERSA, 'conversa', c.NICOCHAT_OPENAI_MODELO || OPENAI_MODELO); saida.openai_ms = Date.now() - t0 } catch (e) { saida.openai_erro = String((e as Error).message).slice(0, 300) }
    }
    return json(saida)
  }
  if (b.acao === 'teste-modelos') {
    // quais modelos do Gemini respondem agora com a chave da plataforma, e em quanto tempo (gasta 1 pedido de cada)
    const lista = String(b.modelos ?? '').split(',').map((x: string) => x.trim()).filter(Boolean)
    const saida: Record<string, unknown> = {}
    for (const m of lista.length ? lista : MODELOS_PADRAO) {
      const t0 = Date.now()
      try { await geminiJsonUm(m); saida[m] = `ok ${Date.now() - t0} ms` } catch (e) { saida[m] = `${String((e as Error).message).slice(0, 160)} (${Date.now() - t0} ms)` }
    }
    return json(saida)
  }
  if (b.acao === 'verificacao-apos-etapa') {
    if (b.simular === true) return json(await aoVerificacaoAposEtapa(b).catch((e) => ({ erro: String((e as Error)?.message ?? e).slice(0, 400) })))
    // só anota quando a I.A. chegou a ler (mensagem que fala de documento); o caso comum, que não é nada, não enche o registro
    const trabalho = aoVerificacaoAposEtapa(b)
      .then((r) => r.leu ? registrar('verificacao-apos-etapa', null, null, true, { user_ns: String(b.user_ns ?? ''), intencao: r.intencao, fim: r.fim }) : undefined)
      .catch((e) => registrar('verificacao-apos-etapa', null, null, false, { user_ns: String(b.user_ns ?? ''), erro: String((e as Error)?.message ?? e).slice(0, 400) }))
    // @ts-ignore EdgeRuntime existe no Supabase
    if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(trabalho); else await trabalho
    return json({ ok: true })
  }
  if (['conversa', 'mensagem', 'audio-responder'].includes(String(b.acao))) {
    // simular: responde na hora com o que faria; de verdade: responde ao NicoChat e trabalha em segundo plano
    if (b.simular === true || b.so_pedido === true) return json(await aoConversa(b).catch((e) => ({ erro: String((e as Error)?.message ?? e).slice(0, 400) })))
    const trabalho = aoConversa(b)
      .then((r) => registrar('conversa', digitos(b.telefone), null, r.fim === 'respondido', r))
      .catch((e) => registrar('conversa', digitos(b.telefone), null, false, { erro: String((e as Error)?.message ?? e).slice(0, 400) }))
    // @ts-ignore EdgeRuntime existe no Supabase
    if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(trabalho); else await trabalho
    return json({ ok: true })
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
}
