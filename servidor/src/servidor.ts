import { mercado } from './mercado'
import './ambiente'
import { enviarEmailsDoLancamento } from './lancamento-emails'
import { contaComSenhaPropria, decidirLead, listarPendentes, enviarAprovacoes, enviarCadastros, marcaAdministrada, enderecoValido } from './aprovacao-leads'
import { trocarEmailDoCliente } from './trocar-email'
import { abrirBilhete, registrarDescadastro, paginaDeSaida } from './descadastro'
import { catalogo, alterarRobo } from './catalogo'
import { administradorDaMarca, adminPlenoDaMarca, clienteNoEscopo, emailsDoParceiro, papelDoAdmin } from './supabase'
import { listarEmailsAdmin } from './admin-emails'
import { receberEventoResend } from './eventos-resend'
import { lugarDoEndereco } from './regiao'

import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { createHash, randomBytes } from 'node:crypto'
import { writeFileSync, chmodSync, existsSync, readFileSync } from 'node:fs'
import { DERIV } from '../../src/core/deriv/config'
import { MARCAS, marcaPorId } from '../../src/marca/marcas'
import { emailDaConta } from '../../src/core/teeds/emailDaConta'
import { atender, autorizacao } from './mcp'
import { contasDoUsuarioParaLigar, esvaziarOperacoes, roboLiberado, simuladorPermitido } from './supabase'
import { contasDoUsuario, emailEntregue, emailFalhou, emailsPendentes, limitesDoCliente, limparSessoesOrfas, salvarLeadCapturado, salvarRegiaoDoCliente, salvarVisita, supabaseConfigurado, usuarioDoToken } from './supabase'
import { aplicarNasSessoesVivas, aquecerSala, contas, iniciar, montarConfig, parar, sessoesVivasPorVersao, todas, ver } from './sessoes'
import {
  ErroDeValidacao, carregarParametros, descartarTeste, emTesteNoDemo, historico as historicoDeParametros, ligarAtualizacaoDeParametros,
  linhaDe, promoverDemo, publicar, restaurarPadrao, restaurarVersao, salvarRascunho, testarNoDemo, vigente,
} from './parametros'
import { nomeDoUsuario, sessoesGravadasPorVersao } from './supabase'
import { parametrosPadrao } from '../../src/core/deriv/parametros'
import { ESTRATEGIAS_LOCAIS, nomeDoRoboNaMarca } from '../../src/core/deriv/strategies'
import { PADRAO, conferir } from './limites'
import { conversar, trocarChaveDaIA, type Anexos } from './chat'
import { autorizacaoDoCliente, autorizacaoParaOperar, guardar } from './cofre'
import { concluirLoginDoCliente, iniciarLoginDoCliente, type PedidoDoCliente } from './login-cliente'
import { appDaVitrine, appValido, vitrineDoPedido } from './apps-parceiros'
import type { ConfigEstrategia } from '../../src/core/deriv/engine'
import { anotarMarcaPedida, ligarCarteiro, tratarGanchoDeEmail } from './gancho-email'
import { somenteDemoDoUsuario } from './supabase'
import { ligarColetorDeExtrato } from './extrato'
import { ligarSincronizadorDeComissoes } from './comissoes'
import { ligarFechamentoDasManuais } from './manuais-vencidas'
import { coletarTudo, dataOuPadrao, desvincular, diaUtc, ligarColetorDeAfiliados, painelDeAfiliados, podeVincular, RecusaDeAfiliado, somarDiasA, vincular } from './afiliados'
import { ligarFaxinaDoEspelho } from './espelho'
import { ligarVigiaDaDeriv } from './saude-deriv'
import { aplicarNoBanco, assinaturaConfere, ehOSimulador, lerAviso, tokenDoGancho } from './kiwify'
import { apagarPelaEquipe, arquivoPelaEquipe, bloquearContato, contatoPelaEquipe, localizacaoPelaEquipe, editarPelaEquipe, encaminharPelaEquipe, enviarPelaEquipe, fotoDoWhatsapp, marcarLidaPelaEquipe, numeroNoWhatsapp, pausarAssessorGeral, postarStatus, presencasRecentes, reagirPelaEquipe, sugerirResposta } from './zapi'
import { fichaCompleta, talvezSeja } from './ficha-cliente'
import * as chatDoAssessor from './assessor-chat'
import { assessorLiberado, assessorLiberadoPara, avisoRecebido, codigoDoPerfil, desligarZapi, desvincularPerfil, estadoDaConexao, estadoDoPerfil, ligarZapi, MARCA_DO_ASSESSOR, segredoConfere } from './zapi'
import { aplicarNoBanco as aplicarNoBancoCakto, contaDoAviso, guardarLiquido as guardarLiquidoCakto, guardarOrigem as guardarOrigemCakto, lerAviso as lerAvisoCakto, origemDoAviso as origemDoAvisoCakto, produtoDaCaktoNoBanco, segredosDoGancho } from './cakto'
import { ehFamiliaGF } from '../../src/marca/marcas'

/**
 * O login da Deriv, feito pelo servidor.
 *
 * Substitui o token colado à mão — que foi como a gente tentou primeiro, e
 * que deu errado três vezes seguidas por motivos diferentes: token do tipo
 * errado, erro de digitação, e a área de transferência sendo sobrescrita no
 * meio do caminho. Nada disso é culpa de quem digita; é o processo que
 * estava errado.
 *
 * Aqui a pessoa abre uma página, clica em um botão, autoriza na tela da
 * própria Deriv e pronto. O token nasce dentro do servidor e nunca aparece
 * em tela nenhuma — que é exatamente o que a Deriv exigiu por escrito para
 * o MCP: "o token do cliente nunca deve passar pelo contexto do LLM".
 *
 * Segurança do fluxo (OAuth 2.0 + PKCE, como a doc da Deriv manda):
 *  - `code_verifier` aleatório por tentativa, nunca reaproveitado
 *  - `state` para impedir que alguém injete um retorno forjado
 *  - a troca do código por token acontece aqui no servidor, não no navegador
 */


/**
 * Um engasgo da Deriv não pode virar um play perdido.
 *
 * A API dela trava de vez em quando: em 24/09/2026 o play falhou em 49,6 s
 * com "a Deriv não respondeu a tempo" e o clique seguinte ligou em 14,2 s.
 * Quem estava na frente da tela só via "Iniciando…" e depois um erro. Então
 * o servidor repete sozinho, uma vez, quando o motivo é tempo — e só nesse
 * caso: saldo insuficiente, limite e conta errada continuam voltando na hora.
 *
 * Repetir é seguro porque todo engasgo acontece ANTES de a sessão existir:
 * lista de contas, endereço de operação e lista de ativos. Nada foi criado
 * quando o erro chega aqui.
 */
/** Soma do markup por array de histórico (ver `enxuto`). */
const markupPorHistorico = new WeakMap<object, number>()
const ENGASGO_DA_DERIV = /não respondeu a tempo|não abriu a conexão|instável/i
async function ligarInsistindo(quem: string, auth: Parameters<typeof iniciar>[0], p: Parameters<typeof iniciar>[1]) {
  try {
    return await iniciar(auth, p)
  } catch (e) {
    const motivo = (e as Error).message
    if (!ENGASGO_DA_DERIV.test(motivo)) throw e
    console.warn(`[ligar] ${quem} engasgou na Deriv (${motivo}) — repetindo uma vez`)
    return await iniciar(auth, p)
  }
}

const PORTA = Number(process.env.PORTA ?? 8080)
/**
 * O caminho secreto do MCP.
 *
 * Quem souber esta URL comanda os robos desta conta Deriv — entao ela e uma
 * senha, e mora num arquivo com permissao 600, nunca no repositorio. Isto e
 * suficiente para o dono testar; para clientes de verdade cada um vai ter a
 * propria autorizacao, e ai o segredo compartilhado sai de cena.
 */
const ARQ_SEGREDO = new URL('../.mcp-segredo', import.meta.url)
function segredoMcp(): string {
  if (existsSync(ARQ_SEGREDO)) return readFileSync(ARQ_SEGREDO, 'utf8').trim()
  const novo = base64url(randomBytes(24))
  writeFileSync(ARQ_SEGREDO, novo + '\n')
  chmodSync(ARQ_SEGREDO, 0o600)
  return novo
}
const RETORNO = process.env.RETORNO ?? 'https://motor.teedscompany.com/callback'
const DESTINO = new URL('../.env', import.meta.url)

const base64url = (b: Buffer) => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

/**
 * Uma tentativa de login em andamento. Vive poucos minutos, na memória.
 *
 * Duas portas usam o mesmo mapa: o login da CASA (sem `userId`, grava o
 * DERIV_TOKEN do servidor) e o login de um CLIENTE pelo app instalado (com
 * `userId`, grava no cofre da pessoa — ver `login-cliente.ts`). O `state`
 * diz qual é; sem `state` conhecido, nada é trocado.
 */
interface Tentativa { verifier: string; criadaEm: number }
const tentativas = new Map<string, Tentativa | PedidoDoCliente>()
const deCliente = (t: Tentativa | PedidoDoCliente): t is PedidoDoCliente => 'userId' in t
const tentativasLead = new Map<string, { inicio: number; total: number }>()
/* O mesmo freio, para as visitas. O IP entra só aqui e morre aqui: ele
   nunca vai para o banco (ver o comentário da migração das visitas). */
const tentativasVisita = new Map<string, { inicio: number; total: number }>()

/*
  Os sites das marcas, para as portas públicas (/cliente/regiao,
  /publico/visita, /publico/leads). Saem de MARCAS, como as `liberadas` da
  /api/: marca nova entra sozinha, em vez de ficar de fora sem erro nenhum.
*/
const dominioDaMarca = (m: { redirectUri: string }) => new URL(m.redirectUri).hostname
const SITES_DAS_MARCAS = Object.values(MARCAS).map((m) => new URL(m.redirectUri).origin)
const CADASTROS_DAS_MARCAS = Object.values(MARCAS).map((m) => `https://cadastro.${dominioDaMarca(m)}`)
/** A marca dona do site de onde veio o pedido (o domínio ou um subdomínio dele); null fora deles. */
function marcaDoSite(origem: string): string | null {
  let host = ''
  try { host = new URL(origem).hostname } catch { return null }
  return Object.values(MARCAS).find((m) => host === dominioDaMarca(m) || host.endsWith(`.${dominioDaMarca(m)}`))?.id ?? null
}
/** Só um id que existe em MARCAS. `in` não serve: 'toString' in MARCAS é true. */
const marcaConhecida = (v: unknown): string | null => typeof v === 'string' && marcaPorId(v).id === v ? v : null

/** Descarta tentativas velhas: um `state` que sobra é superfície de ataque. */
function limpar() {
  const agora = Date.now()
  for (const [state, t] of tentativas) {
    if (agora - t.criadaEm > 10 * 60_000) tentativas.delete(state)
  }
}

function pagina(titulo: string, corpo: string, cor = '#0ea5e9'): string {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${titulo} · Teeds</title><style>
:root{color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;
background:#0b0f14;color:#e6edf3;font:16px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
.cartao{width:min(460px,100%);padding:36px;border:1px solid #1e2936;border-radius:18px;background:#111820;text-align:center}
h1{margin:0 0 6px;font-size:22px;letter-spacing:-.01em}
p{margin:0 0 22px;color:#8b9bb0;font-size:14px}
a.botao{display:block;padding:15px;border-radius:12px;background:${cor};color:#04121c;
font-weight:800;text-decoration:none;font-size:15px}
code{padding:2px 6px;border-radius:5px;background:#1a2330;color:#7dd3fc;font-size:12.5px}
.ok{color:#4ade80;font-size:44px;line-height:1;margin-bottom:10px}
.erro{color:#f87171;font-size:44px;line-height:1;margin-bottom:10px}
</style></head><body><div class="cartao">${corpo}</div></body></html>`
}

/**
 * A página da volta da Deriv para um CLIENTE, com a marca dele (19/10/2026).
 * Antes era a página da casa ("· Teeds" no título) até para quem vinha da
 * GlobalFly. No app instalado do iPhone ela aparece na janela por cima do
 * app, e a única saída é o ✕ no alto: a página diz isso com todas as letras.
 */
function paginaDaMarca(m: ReturnType<typeof marcaPorId>, titulo: string, corpo: string, tom: 'ok' | 'erro' = 'ok'): string {
  const site = new URL(m.redirectUri).origin
  const logo = `${site}/${m.assinatura?.escura ?? m.emblema}`
  const fundo = m.email.faixa
  const acao = m.email.botao.toLowerCase() === fundo.toLowerCase() ? '#ffffff' : m.email.botao
  const tinta = acao === '#ffffff' ? fundo : (m.email.tintaDoBotao ?? '#000')
  const sinal = tom === 'ok' ? '#3fbf8f' : '#e0605e'
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="${fundo}">
<title>${titulo} · ${m.prosa}</title><style>
:root{color-scheme:dark}*{box-sizing:border-box}
body{margin:0;min-height:100vh;min-height:100dvh;display:grid;place-items:center;padding:max(24px,env(safe-area-inset-top)) 20px max(24px,env(safe-area-inset-bottom));
background:radial-gradient(120% 80% at 50% 0%,color-mix(in srgb,${acao} 14%,transparent),transparent 60%),${fundo};color:#f3f0e9;font:16px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;text-align:center}
.cartao{width:min(420px,100%);padding:32px 26px;border:1px solid rgba(255,255,255,.08);border-radius:22px;background:rgba(255,255,255,.03);backdrop-filter:blur(8px)}
.logo{height:34px;width:auto;margin:0 auto 26px;display:block}
.selo{width:64px;height:64px;margin:0 auto 14px;border-radius:50%;display:grid;place-items:center;background:color-mix(in srgb,${sinal} 18%,transparent);border:1.5px solid ${sinal};color:${sinal};font-size:30px;font-weight:700;animation:surge .5s cubic-bezier(.2,.9,.3,1.3)}
@keyframes surge{from{transform:scale(.6);opacity:0}}
h1{margin:0 0 8px;font-size:23px;letter-spacing:-.01em}
p{margin:0 0 20px;color:rgba(243,240,233,.72);font-size:14.5px}
.volta{display:flex;align-items:center;gap:12px;margin:0 0 18px;padding:14px 16px;border-radius:14px;background:rgba(255,255,255,.06);text-align:left;font-size:14px}
.volta b{display:grid;place-items:center;flex:none;width:34px;height:34px;border-radius:50%;background:#fff;color:${fundo};font-size:16px}
a.botao{display:block;padding:15px;border-radius:13px;background:${acao};color:${tinta};font-weight:800;text-decoration:none;font-size:15px}
code{padding:2px 6px;border-radius:5px;background:rgba(255,255,255,.08);font-size:12.5px}
@media (prefers-reduced-motion:reduce){.selo{animation:none}}
</style></head><body><div class="cartao"><img class="logo" src="${logo}" alt="${m.prosa}">${corpo}</div></body></html>`
}

const SEGREDO = segredoMcp()

/**
 * Uma sessão é sua quando ela roda numa conta Deriv que está no seu login
 * da Teeds. Vale para as duas portas de entrada: a que o chat abriu e a
 * que o botão da tela abriu. Sem esta regra, bastaria chutar o número de
 * uma sessão para desligar o robô de outra pessoa.
 */
/** Pedidos de ligar robô em andamento, por login, conta e robô. */
const ligandoAgora = new Set<string>()
/** Começa uma consulta antes da hora sem deixar a recusa dela solta (o Node derruba o processo por rejeição sem dono). */
function adiantar<T>(p: Promise<T>): Promise<T> {
  p.catch(() => undefined)
  return p
}

async function minhaSessao(userId: string, id: string) {
  const s = ver(id)
  if (!s) return null
  // A sessão sabe quem a abriu: não precisa ir ao banco para responder a
  // quem clicou em Desligar. 10/11/2026: e é SÓ quem a abriu. A mesma conta da
  // Deriv chegou a ficar registrada para várias pessoas (logins em computador
  // compartilhado) e uma via e desligava a I.A. da outra. O banco fica só para
  // sessões antigas sem dono registrado.
  if (s.parametros.userId) return s.parametros.userId === userId ? s : null
  const minhas = await contasDoUsuario(userId)
  return minhas.includes(s.contaId) ? s : null
}

/** Freio do pedido de nova senha: 1 por e-mail por minuto, 8 por endereço em 10 minutos. */
const pedidosDeSenha = new Map<string, number[]>()
function permitirPedidoDeSenha(email: string, ip: string): boolean {
  const agora = Date.now()
  const conta = (chave: string, janela: number, maximo: number) => {
    const lista = (pedidosDeSenha.get(chave) ?? []).filter((t) => agora - t < janela)
    if (lista.length >= maximo) { pedidosDeSenha.set(chave, lista); return false }
    lista.push(agora); pedidosDeSenha.set(chave, lista); return true
  }
  if (pedidosDeSenha.size > 5000) pedidosDeSenha.clear()
  return conta(`e:${email}`, 60e3, 1) && conta(`i:${ip}`, 10 * 60e3, 8)
}

/*
  Um pedido que dá errado não pode derrubar o motor (29/10/2026). Quando o
  aparelho do cliente fecha a conexão no meio do envio, ler o corpo do pedido
  lança "Error: aborted"; sem ninguém para pegar, o Node encerrava o processo
  inteiro e todas as I.A.s ligadas de todos os clientes paravam ("o servidor
  foi reiniciado"). Aconteceu 9 vezes no dia 29. Agora o erro fica neste pedido.
*/
const servidor = createServer((req, res) => {
  atenderPedido(req, res).catch((erro) => {
    const abortado = req.destroyed || (erro as { code?: string })?.code === 'ECONNRESET' || (erro as Error)?.message === 'aborted'
    if (!abortado) console.error(`pedido ${req.method} ${(req.url ?? '').split('?')[0]} falhou:`, erro)
    try {
      if (!res.headersSent && !res.destroyed) { res.writeHead(500, { 'content-type': 'application/json' }); res.end('{"erro":"falha interna"}') }
      else if (!res.writableEnded) res.end()
    } catch { /* a conexão já se foi */ }
  })
})

/*
  As contas Deriv de cada pessoa, guardadas por 30 s SÓ para a lista "o que
  está no ar" (GET /api/sessoes). Essa lista é consultada por toda tela
  aberta, e cada consulta ia ao banco (teste de carga de 08/11/2026: era a
  leitura mais frequente da noite da live). Quem liga, para ou autoriza
  operação continua conferindo no banco, sempre — uma conta recém-conectada
  nunca é recusada por causa desta cópia.
*/
/*
  A resposta da cabine, já em texto, presa ao estado do motor (09/11/2026).
  O motor troca o objeto de estado a cada mudança (tick, operação) e reusa o
  mesmo entre elas; a tela pergunta a cada 1,2 s e o tick do R_75 vem a cada
  2 s, então boa parte das perguntas acha o mesmo estado — e montar de novo
  um resumo com 200 operações e 300 pontos de curva era trabalho jogado fora
  no mesmo processo que roda os robôs. Config e erro entram na conferência:
  publicar parâmetros ou registrar erro muda a resposta na hora.
*/
const respostaPronta = new WeakMap<object, { config: unknown; erro: unknown; texto: string }>()
function resumoEmTexto(s: any, resumo: (s: any) => unknown): string {
  const chave = s.estado
  if (chave && typeof chave === 'object') {
    const pronta = respostaPronta.get(chave)
    if (pronta && pronta.config === s.config && pronta.erro === (s.erro ?? null)) return pronta.texto
    const texto = JSON.stringify(resumo(s))
    respostaPronta.set(chave, { config: s.config, erro: s.erro ?? null, texto })
    return texto
  }
  return JSON.stringify(resumo(s))
}

const contasGuardadas = new Map<string, { quando: number; contas: string[] }>()
async function contasParaListar(userId: string, marca: string): Promise<string[]> {
  const chave = `${userId}|${marca}`
  const agora = Date.now()
  const g = contasGuardadas.get(chave)
  if (g && agora - g.quando < 30_000) return g.contas
  const contas = await contasDoUsuario(userId, marca)
  if (contasGuardadas.size > 20_000) contasGuardadas.clear()
  contasGuardadas.set(chave, { quando: agora, contas })
  return contas
}

async function atenderPedido(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? '/', `http://${req.headers.host}`)
  const responder = (status: number, html: string) => {
    res.writeHead(status, { 'content-type': 'text/html; charset=utf-8' })
    res.end(html)
  }

  // ------------------------------------------------------------- a porta
  if (url.pathname === '/') {
    // A conta Deriv do servidor só se troca de dentro da máquina (túnel SSH
    // para localhost:8080). Pela internet, qualquer visitante conseguia
    // concluir o login e trocar o .env do motor.
    const daMaquina = /^(::1|127\.0\.0\.1|::ffff:127\.0\.0\.1)$/.test(req.socket.remoteAddress ?? '')
    if (!daMaquina || req.headers['x-forwarded-for']) {
      return responder(404, pagina('Não encontrado', `<h1>Não encontrado</h1>`, '#f87171'))
    }
    limpar()
    const verifier = base64url(randomBytes(48))
    const challenge = base64url(createHash('sha256').update(verifier).digest())
    const state = base64url(randomBytes(16))
    tentativas.set(state, { verifier, criadaEm: Date.now() })

    const ida = new URL(DERIV.oauth.authorize)
    ida.searchParams.set('response_type', 'code')
    ida.searchParams.set('client_id', marcaPorId(process.env.MARCA).appId)
    ida.searchParams.set('redirect_uri', RETORNO)
    ida.searchParams.set('scope', DERIV.scopes.join(' '))
    ida.searchParams.set('state', state)
    ida.searchParams.set('code_challenge', challenge)
    ida.searchParams.set('code_challenge_method', 'S256')

    return responder(200, pagina('Conectar', `
      <h1>Motor da Teeds</h1>
      <p>Autorize a sua conta Deriv para o servidor poder operar por você.<br>
      O acesso fica guardado aqui e nunca aparece em tela nenhuma.</p>
      <a class="botao" href="${ida.toString()}">Conectar Deriv</a>`))
  }

  // ---------------------------------------------------------- a volta
  if (url.pathname === '/callback') {
    const erro = url.searchParams.get('error')
    if (erro) {
      return responder(400, pagina('Recusado', `
        <div class="erro">✕</div><h1>A Deriv recusou</h1>
        <p><code>${erro}</code><br>${url.searchParams.get('error_description') ?? ''}</p>
        <a class="botao" href="/">Tentar de novo</a>`, '#f87171'))
    }

    const code = url.searchParams.get('code')
    const state = url.searchParams.get('state')
    const tentativa = state ? tentativas.get(state) : undefined
    if (!code || !tentativa) {
      // sem `state` conhecido isto não veio do nosso botão: não se troca nada
      return responder(400, pagina('Inválido', `
        <div class="erro">✕</div><h1>Retorno não reconhecido</h1>
        <p>Este endereço não veio de uma tentativa de login recente.</p>
        <a class="botao" href="/">Começar de novo</a>`, '#f87171'))
    }
    tentativas.delete(state!)

    // ---- a volta de um CLIENTE (app instalado): guarda no cofre dele
    if (deCliente(tentativa)) {
      const m = marcaPorId(tentativa.marca)
      try {
        await concluirLoginDoCliente(tentativa, code, RETORNO,
          (u, corpo) => fetch(u, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: corpo.toString() }),
          guardar)
        console.log(`[login] cliente ${tentativa.userId.slice(0, 8)}… conectou a Deriv pelo servidor (${m.id})`)
        return responder(200, paginaDaMarca(m, 'Deriv conectada', `
          <div class="selo">✓</div><h1>Deriv conectada</h1>
          <p>Sua conta está ligada à ${m.prosa}. Agora é só voltar para o app: ele já encontra a sua conta.</p>
          <div class="volta"><b>✕</b><span>Toque no <strong>✕</strong>, no alto da tela, para fechar esta janela e voltar ao app.</span></div>
          <a class="botao" href="${m.redirectUri}">Abrir no navegador</a>`))
      } catch (e) {
        console.error(`[login] cliente ${tentativa.userId.slice(0, 8)}… falhou: ${(e as Error).message}`)
        return responder(500, paginaDaMarca(m, 'Não concluiu', `
          <div class="selo">!</div><h1>Não deu para concluir</h1>
          <p>A Deriv respondeu, mas a ligação não fechou: <code>${(e as Error).message}</code></p>
          <div class="volta"><b>✕</b><span>Feche esta janela no <strong>✕</strong> do alto e toque em <strong>Conectar</strong> de novo no app.</span></div>
          <a class="botao" href="${m.redirectUri}">Abrir a ${m.prosa}</a>`, 'erro'))
      }
    }

    try {
      const corpo = new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: marcaPorId(process.env.MARCA).appId,
        code,
        redirect_uri: RETORNO,
        code_verifier: tentativa.verifier,
      })
      const troca = await fetch(DERIV.oauth.token, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: corpo.toString(),
      })
      const dados = await troca.json().catch(() => ({} as any))
      if (!troca.ok || !dados?.access_token) {
        const motivo = dados?.error_description || dados?.error || `HTTP ${troca.status}`
        throw new Error(String(motivo))
      }

      // Troca só as linhas da Deriv: o mesmo .env guarda Supabase, Resend,
      // Kiwify, Cakto e Anthropic, e reescrever o arquivo inteiro apagava tudo.
      const anteriores = existsSync(DESTINO)
        ? readFileSync(DESTINO, 'utf8').split('\n').filter((l) => l.trim() && !/^DERIV_(TOKEN|REFRESH|EXPIRA_EM)=/.test(l))
        : []
      const linhas = [...anteriores, `DERIV_TOKEN=${dados.access_token}`]
      if (dados.refresh_token) linhas.push(`DERIV_REFRESH=${dados.refresh_token}`)
      if (dados.expires_in) linhas.push(`DERIV_EXPIRA_EM=${Date.now() + Number(dados.expires_in) * 1000}`)
      writeFileSync(DESTINO, linhas.join('\n') + '\n')
      chmodSync(DESTINO, 0o600)

      console.log(`[login] conta autorizada · token de ${String(dados.access_token).length} caracteres guardado`)
      return responder(200, pagina('Conectado', `
        <div class="ok">✓</div><h1>Conta conectada</h1>
        <p>O servidor já pode operar por você.<br>
        Pode fechar esta página — o robô é ligado pelo terminal.</p>`, '#4ade80'))
    } catch (e) {
      console.error(`[login] falhou: ${(e as Error).message}`)
      return responder(500, pagina('Falhou', `
        <div class="erro">✕</div><h1>Não consegui trocar o código</h1>
        <p><code>${(e as Error).message}</code></p>
        <a class="botao" href="/">Tentar de novo</a>`, '#f87171'))
    }
  }

  // ------------------------------------------------------- a tela da Teeds
  //
  // O botão "Ligar robô" da plataforma cai aqui. A diferença para o chat é
  // só quem aperta: o robô continua nascendo e morrendo dentro deste
  // servidor, com os mesmos freios e o mesmo espelho no banco. Antes, o
  // botão ligava um motor dentro do navegador — que morria junto com a aba
  // e não deixava rastro nenhum no histórico.
  //
  // Quem manda o pedido se identifica com o mesmo crachá que já usa para
  // falar com o banco. O servidor confere esse crachá com o Supabase e
  // depois confere se a conta Deriv pedida é mesmo daquela pessoa: um
  // crachá válido de alguém não pode ligar robô na conta de outro.
  // ------------------------------------------------- os e-mails de acesso
  // Fica ANTES do bloco /api porque não tem como carregar crachá: quem bate
  // aqui é o Supabase, não uma pessoa logada. Quem prova quem é, aqui, é a
  // assinatura no cabeçalho — conferida lá dentro, antes de qualquer coisa.
  if (url.pathname === '/gancho/resend-eventos') {
    if (req.method !== 'POST') { res.writeHead(405); return res.end() }
    const pedacos:Buffer[]=[]; let tamanho=0
    for await (const parte of req) {
      tamanho+=Buffer.byteLength(parte)
      if(tamanho>65536){res.writeHead(413);return res.end()}
      pedacos.push(Buffer.from(parte))
    }
    const {status,corpo}=await receberEventoResend(Buffer.concat(pedacos).toString('utf8'),req.headers)
    res.writeHead(status,{'content-type':'application/json; charset=utf-8'})
    return res.end(JSON.stringify(corpo))
  }
  if (url.pathname === '/gancho/email') {
    if (req.method !== 'POST') { res.writeHead(405); return res.end() }
    const pedacos = await lerCorpoComTeto(req, 256_000)
    if (!pedacos) { res.writeHead(413); return res.end() }
    const { status, corpo } = await tratarGanchoDeEmail(
      Buffer.concat(pedacos).toString('utf8'),
      req.headers as Record<string, string | string[] | undefined>,
    )
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' })
    return res.end(JSON.stringify(corpo))
  }

  // Landing pages publicas. Fica fora do /api autenticado, mas aceita apenas
  // origens das duas marcas, limita repeticoes e possui campo-armadilha.
  /*
    Sair da lista. Duas portas para o mesmo lugar:

      POST — o "Cancelar inscrição" que o Gmail desenha ao lado do remetente
             (RFC 8058). A pessoa nem sai da caixa de entrada.
      GET  — o link do rodapé, para o cliente que não desenha o botão.

    Sem sessão, sem login: quem chega aqui veio de um link de e-mail. O que
    autoriza é a assinatura dentro do bilhete.
  */
  /*
    A Kiwify avisa que alguém comprou o Simulador.

    Porta pública, então a autorização é a assinatura: HMAC-SHA1 do corpo CRU
    com o token do gancho. O corpo precisa ser o texto exato que chegou —
    reserializar o JSON muda um byte e a conta não fecha.

    Responde 200 em quase tudo de propósito. Um 500 faz a Kiwify repetir o
    aviso por horas, e o que ela repetiria é justamente o que já falhou. O que
    deu errado fica no log e na tabela `compras_kiwify`, que é onde dá para
    olhar depois sem depender de ninguém estar vendo o terminal.
  */
  /*
    O aviso da Z-API a cada mensagem que chega no WhatsApp do Assessor GF (19/11/2026). Sem login: quem prova
    que é a Z-API é o segredo no caminho, gerado ao colar os códigos no ADM. Responde 200 na hora; o atendimento
    (conferir o número, o Assistente, a resposta) segue por fora e nunca derruba o motor.
  */
  const avisoZapi = url.pathname.match(/^\/zapi\/([a-z]+)\/([a-f0-9]{20,80})$/)
  if (avisoZapi && req.method === 'POST') {
    const pedacos = await lerCorpoComTeto(req, 300_000)
    res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"ok":true}')
    if (!pedacos || avisoZapi[1] !== MARCA_DO_ASSESSOR || !(await segredoConfere(avisoZapi[2]).catch(() => false))) return
    try { avisoRecebido(JSON.parse(Buffer.concat(pedacos).toString('utf8'))) } catch (e) { console.warn(`[assessor] aviso ilegível: ${(e as Error).message}`) }
    return
  }

  if (url.pathname === '/kiwify/compra') {
    const tipo = { 'content-type': 'application/json; charset=utf-8' }
    if (req.method !== 'POST') { res.writeHead(405, tipo); return res.end(JSON.stringify({ erro: 'use POST' })) }
    if (!tokenDoGancho()) {
      console.error('[kiwify] chegou aviso e o servidor não tem KIWIFY_TOKEN — nada foi aplicado')
      res.writeHead(503, tipo); return res.end(JSON.stringify({ erro: 'gancho não configurado' }))
    }

    const pedacos: Buffer[] = []; let bytes = 0
    for await (const parte of req) {
      bytes += (parte as Buffer).length
      if (bytes > 256_000) { res.writeHead(413, tipo); return res.end(JSON.stringify({ erro: 'corpo grande demais' })) }
      pedacos.push(parte as Buffer)
    }
    const cru = Buffer.concat(pedacos).toString('utf8')
    const assinatura = url.searchParams.get('signature') ?? String(req.headers['x-kiwify-signature'] ?? '')

    if (!assinaturaConfere(cru, assinatura)) {
      console.warn('[kiwify] assinatura não confere — aviso descartado')
      res.writeHead(401, tipo); return res.end(JSON.stringify({ erro: 'assinatura inválida' }))
    }

    let aviso = null
    try { aviso = lerAviso(JSON.parse(cru)) } catch { /* corpo que não é JSON cai no mesmo lugar */ }
    if (!aviso) {
      console.warn('[kiwify] aviso sem pedido, evento ou e-mail — ignorado')
      res.writeHead(200, tipo); return res.end(JSON.stringify({ ok: true, acao: 'ignorado' }))
    }
    if (!ehOSimulador(aviso)) {
      console.log(`[kiwify] ${aviso.pedido} é de outro produto (${aviso.produtoNome ?? 'sem nome'}) — ignorado`)
      res.writeHead(200, tipo); return res.end(JSON.stringify({ ok: true, acao: 'outro-produto' }))
    }

    try {
      const r = await aplicarNoBanco(aviso)
      const quem = aviso.email.replace(/(.{2}).*(@.*)/, '$1***$2')
      if (r.repetido) console.log(`[kiwify] ${aviso.pedido}/${aviso.evento} já tinha sido aplicado — nada a fazer`)
      else if (r.achou === false) console.warn(`[kiwify] ${aviso.pedido}: ${quem} pagou e NÃO tem cadastro na Teeds — liberar à mão`)
      else console.log(`[kiwify] ${aviso.pedido}/${aviso.evento}: ${r.acao} para ${quem}`)
      res.writeHead(200, tipo); return res.end(JSON.stringify({ ok: true, ...r }))
    } catch (e) {
      // Aqui sim vale pedir para repetir: o banco pode ter engasgado por um
      // instante, e a compra não pode se perder por causa disso.
      console.error(`[kiwify] ${aviso.pedido}: não consegui aplicar — ${(e as Error).message}`)
      res.writeHead(500, tipo); return res.end(JSON.stringify({ erro: 'tente de novo' }))
    }
  }

  /*
    O aviso de compra da Cakto, que libera os robôs avulsos da GlobalFly
    (gf-gulf, gf-phenom, gf-pack) sozinho. Mesma forma da rota da Kiwify: confere
    a assinatura sobre o corpo cru, confere o produto e deixa o banco decidir e
    guardar. O que der errado fica no log e na tabela compras_cakto.
  */
  if (url.pathname === '/cakto/compra') {
    const tipo = { 'content-type': 'application/json; charset=utf-8' }
    if (req.method !== 'POST') { res.writeHead(405, tipo); return res.end(JSON.stringify({ erro: 'use POST' })) }
    if (!segredosDoGancho().length) {
      console.error('[cakto] chegou aviso e o servidor não tem CAKTO_WEBHOOK_SECRET(_NAOR) — nada foi aplicado')
      res.writeHead(503, tipo); return res.end(JSON.stringify({ erro: 'gancho não configurado' }))
    }

    const pedacos: Buffer[] = []; let bytes = 0
    for await (const parte of req) {
      bytes += (parte as Buffer).length
      if (bytes > 256_000) { res.writeHead(413, tipo); return res.end(JSON.stringify({ erro: 'corpo grande demais' })) }
      pedacos.push(parte as Buffer)
    }
    const cru = Buffer.concat(pedacos).toString('utf8')
    const assinatura = String(req.headers['x-cakto-signature'] ?? '')
    const timestamp = String(req.headers['x-cakto-timestamp'] ?? '')

    let aviso = null
    // 01/12/2026: de onde veio a venda (utm e src que o checkout recebeu dos links do site)
    let origem: Record<string, string> | null = null
    try { const corpo = JSON.parse(cru); aviso = lerAvisoCakto(corpo); origem = origemDoAvisoCakto(corpo) } catch { /* corpo que não é JSON cai no mesmo lugar */ }

    // Assinatura pelo cabeçalho; sem ela, aceita só se o `secret` do corpo bate.
    // Vale o segredo de qualquer conta da Cakto que vende a GF (Victor, Naor).
    const conta = contaDoAviso(cru, assinatura, timestamp, aviso?.segredoNoCorpo ?? null)
    if (!conta) {
      console.warn('[cakto] assinatura não confere — aviso descartado')
      res.writeHead(401, tipo); return res.end(JSON.stringify({ erro: 'assinatura inválida' }))
    }

    if (!aviso) {
      console.warn('[cakto] aviso sem pedido, evento ou e-mail — ignorado')
      res.writeHead(200, tipo); return res.end(JSON.stringify({ ok: true, acao: 'ignorado' }))
    }
    const produtoId = await produtoDaCaktoNoBanco(aviso.produtoCaktoId)
    if (!produtoId) {
      console.log(`[cakto] ${aviso.pedido} é de outro produto (${aviso.produtoNome ?? aviso.produtoCaktoId ?? 'sem id'}) — ignorado`)
      res.writeHead(200, tipo); return res.end(JSON.stringify({ ok: true, acao: 'outro-produto' }))
    }

    try {
      const r = await aplicarNoBancoCakto(aviso, produtoId)
      const quem = aviso.email.replace(/(.{2}).*(@.*)/, '$1***$2')
      if (r.repetido) console.log(`[cakto] ${aviso.pedido}/${aviso.evento} já tinha sido aplicado — nada a fazer`)
      else if (r.achou === false) console.warn(`[cakto] ${aviso.pedido}: ${quem} pagou e NÃO tem cadastro na GlobalFly — liberar à mão`)
      else console.log(`[cakto:${conta}] ${aviso.pedido}/${aviso.evento}: ${r.acao} ${r.produto} para ${quem}`)
      // Só guarda a origem depois de a compra estar aplicada; não espera nem muda a resposta.
      if (origem && !r.repetido) {
        const desta = aviso
        void guardarOrigemCakto(desta, origem).catch((e) => console.warn(`[cakto] ${desta.pedido}: origem não guardada — ${(e as Error).message}`))
      }
      // 08/12/2026: o que entrou de verdade (sem a taxa e sem os juros do parcelamento), para o Financeiro
      if (!r.repetido) {
        const desta = aviso
        void guardarLiquidoCakto(desta).catch((e) => console.warn(`[cakto] ${desta.pedido}: líquido não guardado — ${(e as Error).message}`))
      }
      res.writeHead(200, tipo); return res.end(JSON.stringify({ ok: true, ...r }))
    } catch (e) {
      console.error(`[cakto] ${aviso.pedido}: não consegui aplicar — ${(e as Error).message}`)
      res.writeHead(500, tipo); return res.end(JSON.stringify({ erro: 'tente de novo' }))
    }
  }

  if (url.pathname === '/publico/descadastrar') {
    const tipo = { 'content-type': 'text/html; charset=utf-8' }
    if (req.method !== 'POST' && req.method !== 'GET') { res.writeHead(405, tipo); return res.end() }
    // O POST de um clique manda o bilhete no corpo OU na query, conforme o cliente.
    let t = url.searchParams.get('t') ?? ''
    if (req.method === 'POST' && !t) {
      const partes: Buffer[] = []; let tamanho = 0
      for await (const p of req) { tamanho += (p as Buffer).length; if (tamanho > 8_192) break; partes.push(p as Buffer) }
      t = new URLSearchParams(Buffer.concat(partes).toString('utf8')).get('t') ?? ''
    }
    const aberto = abrirBilhete(t)
    if (!aberto) {
      // O Gmail só repete o POST se ele falhar; um bilhete inválido não melhora
      // com repetição. Responde 200 e explica na página.
      res.writeHead(200, tipo)
      return res.end(paginaDeSaida('', '', false))
    }
    const ok = await registrarDescadastro(aberto.marca, aberto.email, req.method === 'POST' ? 'um-clique' : 'pagina')
    console.log(`[descadastro] ${aberto.marca} · ${ok ? 'anotado' : 'FALHOU'} · ${req.method}`)
    if (req.method === 'POST') { res.writeHead(ok ? 200 : 500, { 'content-type': 'text/plain' }); return res.end(ok ? 'ok' : 'erro') }
    res.writeHead(200, tipo)
    return res.end(paginaDeSaida(marcaPorId(aberto.marca).prosa, aberto.email, ok))
  }

  if (url.pathname === '/publico/recuperar-senha') {
    /*
      Pedido de nova senha (19/10/2026). Passa por aqui e não direto na
      Supabase para o e-mail sair com a marca do site de onde a pessoa pediu
      (ver anotarMarcaPedida em gancho-email.ts). Responde "ok" sempre, exista
      ou não a conta: ninguém descobre por aqui quem tem cadastro.
    */
    const origem = String(req.headers.origin ?? '')
    const deDesenvolvimento = /^http:\/\/localhost:\d+$/.test(origem)
    const headers: Record<string, string> = { 'content-type': 'application/json; charset=utf-8', vary: 'Origin' }
    if (marcaDoSite(origem) || deDesenvolvimento) headers['access-control-allow-origin'] = origem
    if (req.method === 'OPTIONS') { headers['access-control-allow-methods'] = 'POST, OPTIONS'; headers['access-control-allow-headers'] = 'content-type'; res.writeHead(204, headers); return res.end() }
    if (req.method !== 'POST') { res.writeHead(405, headers); return res.end('{}') }
    const pedacos: Buffer[] = []; let bytes = 0
    for await (const parte of req) { bytes += (parte as Buffer).length; if (bytes > 2_048) break; pedacos.push(parte as Buffer) }
    let corpo: { email?: unknown; marca?: unknown } = {}
    try { corpo = JSON.parse(Buffer.concat(pedacos).toString('utf8')) } catch { /* corpo torto */ }
    const email = String(corpo.email ?? '').trim().toLowerCase()
    const marcaId = marcaDoSite(origem) ?? (deDesenvolvimento ? marcaConhecida(String(corpo.marca ?? '')) : null)
    if (!marcaId || !enderecoValido(email) || email.length > 200) { res.writeHead(400, headers); return res.end(JSON.stringify({ erro: 'Confira o e-mail.' })) }
    const ip = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? '').split(',')[0].trim()
    if (!permitirPedidoDeSenha(email, ip)) { res.writeHead(429, headers); return res.end(JSON.stringify({ erro: 'Muitos pedidos seguidos. Espere um minuto e tente de novo.' })) }
    const marca = marcaPorId(marcaId)
    anotarMarcaPedida(email, marca.id)
    try {
      const base = (process.env.SUPABASE_URL ?? '').replace(/\/+$/, '')
      const chave = process.env.SUPABASE_SECRET ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? ''
      const r = await fetch(`${base}/auth/v1/recover?redirect_to=${encodeURIComponent(marca.redirectUri)}`, {
        // a conta DESTA marca (emailDaConta.ts): pedir na GlobalFly nunca mexe na senha da Teeds
        method: 'POST', headers: { apikey: chave, 'content-type': 'application/json' }, body: JSON.stringify({ email: emailDaConta(email, marca.id) }), signal: AbortSignal.timeout(10_000),
      })
      if (r.status === 429) { res.writeHead(429, headers); return res.end(JSON.stringify({ erro: 'Muitos pedidos seguidos. Espere um minuto e tente de novo.' })) }
      if (!r.ok) console.warn(`[senha] a Supabase respondeu ${r.status} ao pedido da ${marca.prosa}`)
    } catch (e) { console.warn('[senha] pedido não chegou à Supabase:', (e as Error).message) }
    res.writeHead(200, headers)
    return res.end(JSON.stringify({ ok: true }))
  }

  if (url.pathname === '/publico/mercado') {
    /*
      A aba Mercado (19/10/2026): notícias e cotações de fontes grátis, já
      organizadas (mercado.ts). Público e só leitura; responde só aos sites
      das marcas. Nada roda em segundo plano: a busca acontece quando alguém
      abre a aba, e a resposta fica guardada alguns minutos.
    */
    const origem = String(req.headers.origin ?? '')
    const permitidas = [...SITES_DAS_MARCAS, 'http://localhost:5173', 'http://localhost:5180', 'http://localhost:5181', 'http://localhost:5182', 'http://localhost:5195']
    const headers: Record<string, string> = { 'content-type': 'application/json; charset=utf-8', vary: 'Origin', 'cache-control': 'public, max-age=30' }
    if (permitidas.includes(origem)) headers['access-control-allow-origin'] = origem
    if (req.method === 'OPTIONS') { headers['access-control-allow-methods'] = 'GET, OPTIONS'; res.writeHead(204, headers); return res.end() }
    if (req.method !== 'GET') { res.writeHead(405, headers); return res.end('{}') }
    try {
      res.writeHead(200, headers)
      return res.end(JSON.stringify(await mercado()))
    } catch (e) {
      console.error('[mercado]', (e as Error).message)
      res.writeHead(502, headers)
      return res.end(JSON.stringify({ erro: 'As fontes de mercado não responderam agora.' }))
    }
  }

  if (url.pathname === '/cliente/regiao') {
    /*
      De que cidade este cliente está acessando.

      O IP só existe aqui dentro: o motor lê o endereço da requisição,
      resolve cidade e estado, grava os dois e descarta o endereço. Ele não
      vai para o banco, não volta na resposta e não entra em log. Foi a opção
      escolhida pelo Tiago em 02/10/2026 entre guardar o IP ou não guardar.

      Precisa de sessão: é dado de um cliente identificado, não de visita.
    */
    const origem = String(req.headers.origin ?? '')
    const permitidas = [...SITES_DAS_MARCAS, 'http://localhost:5173', 'http://localhost:4173']
    const headers: Record<string, string> = { 'content-type': 'application/json; charset=utf-8', vary: 'Origin' }
    if (permitidas.includes(origem)) headers['access-control-allow-origin'] = origem
    headers['access-control-allow-headers'] = 'content-type, authorization'
    headers['access-control-allow-methods'] = 'POST, OPTIONS'
    if (req.method === 'OPTIONS') { res.writeHead(204, headers); return res.end() }
    if (req.method !== 'POST' || !permitidas.includes(origem)) { res.writeHead(403, headers); return res.end(JSON.stringify({ erro: 'Origem não autorizada.' })) }

    const cracha = String(req.headers.authorization ?? '').replace(/^Bearer\s+/i, '')
    const dono = await usuarioDoToken(cracha, { lembrar: true })
    if (!dono) { res.writeHead(401, headers); return res.end(JSON.stringify({ erro: 'Sessão inválida.' })) }

    const pedacos: Buffer[] = []; let bytes = 0
    for await (const parte of req) { bytes += (parte as Buffer).length; if (bytes > 2_048) break; pedacos.push(parte as Buffer) }
    let marcaPedida = ''
    try { marcaPedida = String(JSON.parse(Buffer.concat(pedacos).toString('utf8'))?.marca ?? '') } catch { /* corpo vazio */ }
    const marca = marcaConhecida(marcaPedida)
    const daOrigem = marcaDoSite(origem) ?? marca
    if (!marca || marca !== daOrigem) { res.writeHead(200, headers); return res.end(JSON.stringify({ ok: true })) }

    const endereco = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? '').split(',')[0].trim()
    const lugar = await lugarDoEndereco(endereco)
    if (lugar) await salvarRegiaoDoCliente(dono.id, marca, lugar)
    // A resposta devolve o que foi guardado, nunca o endereço.
    res.writeHead(200, headers)
    return res.end(JSON.stringify({ ok: true, cidade: lugar?.cidade ?? null, regiao: lugar?.regiao ?? null }))
  }

  if (url.pathname === '/publico/visita') {
    /*
      Alguém abriu o site. Uma linha, sem login e sem dado pessoal.

      Por que passa pelo motor em vez de ir direto ao banco: a tabela não tem
      política de escrita, então a chave de serviço (que mora aqui) é a única
      caneta. Do lado de fora, inflar as visitas da campanha seria um laço de
      `fetch` num console aberto.
    */
    const origem = String(req.headers.origin ?? '')
    const permitidas = [...SITES_DAS_MARCAS, 'http://localhost:5173', 'http://localhost:4173']
    const headers: Record<string, string> = { 'content-type': 'application/json; charset=utf-8', vary: 'Origin' }
    if (permitidas.includes(origem)) headers['access-control-allow-origin'] = origem
    headers['access-control-allow-headers'] = 'content-type'
    headers['access-control-allow-methods'] = 'POST, OPTIONS'
    if (req.method === 'OPTIONS') { res.writeHead(204, headers); return res.end() }
    if (req.method !== 'POST' || !permitidas.includes(origem)) { res.writeHead(403, headers); return res.end(JSON.stringify({ erro: 'Origem não autorizada.' })) }

    const ipVisita = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? '').split(',')[0].trim()
    const agoraVisita = Date.now(), faixaVisita = tentativasVisita.get(ipVisita)
    const usoVisita = !faixaVisita || agoraVisita - faixaVisita.inicio > 3600_000
      ? { inicio: agoraVisita, total: 1 }
      : { ...faixaVisita, total: faixaVisita.total + 1 }
    tentativasVisita.set(ipVisita, usoVisita)
    // 60 por hora: quem recarrega a página o dia todo cabe; quem está contando
    // visita no laço, não. Responde 200 para não virar sinal de que há freio.
    if (usoVisita.total > 60) { res.writeHead(200, headers); return res.end(JSON.stringify({ ok: true })) }

    const pedacos: Buffer[] = []; let bytes = 0
    for await (const parte of req) { bytes += (parte as Buffer).length; if (bytes > 4_096) break; pedacos.push(parte as Buffer) }
    try {
      const d = JSON.parse(Buffer.concat(pedacos).toString('utf8'))
      const marca = marcaConhecida(d.marca)
      // A marca tem de bater com o domínio de onde veio: senão a Teeds
      // conseguiria escrever visita na conta da OMNI e vice-versa.
      const daOrigem = marcaDoSite(origem) ?? marca
      if (!marca || marca !== daOrigem) throw new Error('Marca incompatível com a origem.')
      const curto = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n)
      const visitante = curto(d.visitante, 40).replace(/[^a-zA-Z0-9_-]/g, '')
      if (visitante.length < 8) throw new Error('Visitante inválido.')
      await salvarVisita({
        marca, visitante,
        origem: curto(d.origem, 60).toLowerCase(), meio: curto(d.meio, 60).toLowerCase(),
        campanha: curto(d.campanha, 80).toLowerCase(), referencia: curto(d.referencia, 100).toLowerCase(),
        conteudo: curto(d.conteudo, 80).toLowerCase(), termo: curto(d.termo, 60).toLowerCase(),
        dispositivo: curto(d.dispositivo, 20), idioma: curto(d.idioma, 20), fuso: curto(d.fuso, 60),
        caminho: curto(d.caminho, 120),
      })
      res.writeHead(201, headers); return res.end(JSON.stringify({ ok: true }))
    } catch {
      // Nunca conta o problema: é porta pública e o site não depende dela.
      res.writeHead(200, headers); return res.end(JSON.stringify({ ok: true }))
    }
  }

  if (url.pathname === '/publico/leads') {
    const origem = String(req.headers.origin ?? '')
    const permitidas = [...CADASTROS_DAS_MARCAS, ...SITES_DAS_MARCAS, 'http://localhost:4174']
    const headers: Record<string,string> = { 'content-type': 'application/json; charset=utf-8', vary: 'Origin' }
    if (permitidas.includes(origem)) headers['access-control-allow-origin'] = origem
    headers['access-control-allow-headers'] = 'content-type'
    headers['access-control-allow-methods'] = 'POST, OPTIONS'
    if (req.method === 'OPTIONS') { res.writeHead(204, headers); return res.end() }
    if (req.method !== 'POST' || !permitidas.includes(origem)) { res.writeHead(403, headers); return res.end(JSON.stringify({ erro: 'Origem não autorizada.' })) }
    const ip = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? '').split(',')[0].trim()
    const agora = Date.now(), faixa = tentativasLead.get(ip)
    const uso = !faixa || agora - faixa.inicio > 3600_000 ? { inicio: agora, total: 1 } : { ...faixa, total: faixa.total + 1 }
    tentativasLead.set(ip, uso)
    if (uso.total > 12) { res.writeHead(429, headers); return res.end(JSON.stringify({ erro: 'Muitas tentativas. Aguarde um pouco.' })) }
    const partes: Buffer[] = []; let tamanho = 0
    for await (const p of req) { tamanho += (p as Buffer).length; if (tamanho > 16_384) break; partes.push(p as Buffer) }
    if (tamanho > 16_384) { res.writeHead(413, headers); return res.end(JSON.stringify({ erro: 'Pedido muito grande.' })) }
    try {
      const d = JSON.parse(Buffer.concat(partes).toString('utf8'))
      if (d.empresa) { res.writeHead(200, headers); return res.end(JSON.stringify({ ok: true })) }
      const marca = marcaConhecida(d.marca)
      const marcaDaLanding = marcaDoSite(origem) ?? marca
      if (marca !== marcaDaLanding) throw new Error('Marca incompatível com a página de cadastro.')
      const nome = String(d.nome ?? '').trim().replace(/\s+/g, ' ').slice(0, 120)
      const email = String(d.email ?? '').trim().toLowerCase().slice(0, 180)
      const telefone = String(d.telefone ?? '').trim().slice(0, 32)
      if (!marca || nome.length < 3 || !enderecoValido(email) || telefone.replace(/\D/g,'').length < 10 || typeof d.consentiu !== 'boolean') throw new Error('Revise nome, e-mail e celular.')
      // Senha criada no cadastro (28/10/2026). Opcional: sem ela, vale o fluxo da senha provisória.
      // Nunca vai para tabela nem para log; só para a Auth, e só se a conta ainda não existir.
      const senha = typeof d.senha === 'string' ? d.senha : ''
      if (senha && (senha.length < 8 || senha.length > 72 || !senha.trim())) { res.writeHead(400, headers); return res.end(JSON.stringify({ erro: 'A senha precisa ter de 8 a 72 caracteres.' })) }
      const tempo = Math.max(0, Math.min(86400, Number(d.tempo) || 0))
      const profundidade = Math.max(0, Math.min(100, Number(d.profundidade) || 0))
      const visitas = Math.max(1, Math.min(1000, Number(d.visitas) || 1))
      const pontuacao = Math.min(100, 45 + Math.min(20, Math.floor(tempo / 6)) + (profundidade >= 75 ? 20 : profundidade >= 40 ? 10 : 0) + Math.min(15, (visitas - 1) * 5))
      await salvarLeadCapturado({ marca, nome, email, telefone, consentiu: d.consentiu, tempo, profundidade, visitas, pontuacao, temperatura: pontuacao >= 75 ? 'quente' : pontuacao >= 55 ? 'morno' : 'frio', campanha: String(d.campanha ?? '').slice(0,100), origem: String(d.origem ?? '').slice(0,100), meio: String(d.meio ?? '').slice(0,100), conteudo: String(d.conteudo ?? '').slice(0,100), termo: String(d.termo ?? '').slice(0,100), pagina: String(d.pagina ?? '').slice(0,300) })
      const conta = senha ? await contaComSenhaPropria(marca, email, nome, telefone, senha) : 'provisoria'
      res.writeHead(201, headers); return res.end(JSON.stringify({ ok: true, conta }))
    } catch (e) { console.error('[leads] cadastro recusado:', (e as Error).message); res.writeHead(400, headers); return res.end(JSON.stringify({ erro: 'Não foi possível enviar agora. Tente novamente em instantes.' })) }
  }

  if (url.pathname.startsWith('/api/')) {
    // O estado inteiro do motor a cada consulta seria um exagero: a tela
    // mostra as últimas operações, não as mil. Cortar aqui deixa a consulta
    // barata mesmo numa sessão de horas.
    // Tudo que a tela precisa para desenhar o painel ao vivo — inclusive
    // qual robô e com que ajustes, senão ela não sabe montar a régua do
    // stop nem dizer com quais dígitos aquele robô ganha.
    const resumo = (s: any) => ({
      id: s.id,
      roboId: s.roboId,
      roboNome: s.roboNome,
      contaId: s.contaId,
      demo: s.demo,
      moeda: s.moeda,
      origem: s.parametros?.origem ?? 'chat',
      marca: s.parametros?.marca ?? 'teeds',
      // A config viva do motor (a mesma que o painel atualiza ao publicar), e não uma recalculada agora.
      config: s.config ?? montarConfig(s.parametros),
      erro: s.erro ?? null,
      estado: enxuto(s.estado),
    })
    // O motor troca o array do histórico a cada operação e reusa entre os
    // ticks: a soma fica guardada por array, uma conta por operação.
    const markupDoHistoricoInteiro = (h: any[] | undefined) => {
      if (!h || h.length === 0) return 0
      const guardado = markupPorHistorico.get(h)
      if (guardado !== undefined) return guardado
      const total = h.reduce((t: number, o: any) => t + (o.markupDeriv ?? (o.payout ? o.payout * 0.03 : 0)), 0)
      markupPorHistorico.set(h, total)
      return total
    }
    const enxuto = (e: any) => !e ? e : ({
      ...e,
      // A telemetria interna da estratégia é do espelho administrativo; a
      // tela do cliente não a usa e continua recebendo o mesmo de sempre.
      estrategia: undefined,
      historico: (e.historico ?? []).slice(0, 200),
      // A lista vai cortada em 200; a soma do markup (Modo CEO) é da sessão
      // inteira, pela mesma conta de cada linha da cabine.
      markupDaSessao: markupDoHistoricoInteiro(e.historico),
      registros: (e.registros ?? []).slice(0, 60),
      curva: (e.curva ?? []).slice(-300),
      digitos: (e.digitos ?? []).slice(-60),
    })
    const origem = req.headers.origin ?? ''
    /*
      Os endereços que podem falar com este servidor.
      
      Sai da lista de marcas, e não de uma lista escrita à mão: marca nova
      entra sozinha. Enquanto estava fixo, a OMNI subiu e o navegador dela
      levava "não consegui falar com o servidor" em toda tentativa de ligar
      robô — sem nenhum erro do lado de cá, porque o pedido morria no
      navegador antes de chegar.
    */
    const liberadas = [
      ...Object.values(MARCAS).flatMap((m) => {
        const u = new URL(m.redirectUri)
        return [u.origin, `${u.protocol}//www.${u.hostname}`]
      }),
      'http://localhost:5173', 'http://127.0.0.1:5173',
      'http://localhost:5180', 'http://127.0.0.1:5180',
    ]
    /*
      De qual plataforma veio o pedido, pelo endereço do site.

      O servidor é um só para as duas marcas, então texto de erro com nome
      fixo vaza: em 13/09/2026 o cliente da OMNI levava "Faça login na Teeds
      de novo" na cara. O corpo do pedido só é lido mais abaixo (e GET nem
      tem corpo), então quem responde por aqui é a origem.
    */
    const marcaDaOrigem = Object.values(MARCAS).find((m) => {
      const u = new URL(m.redirectUri)
      return origem === u.origin || origem === `${u.protocol}//www.${u.hostname}`
    }) ?? marcaPorId(process.env.MARCA)
    const cabecalhos: Record<string, string> = {
      'content-type': 'application/json; charset=utf-8',
      vary: 'Origin',
    }
    if (liberadas.includes(origem)) {
      cabecalhos['access-control-allow-origin'] = origem
      cabecalhos['access-control-allow-headers'] = 'authorization, content-type'
      cabecalhos['access-control-allow-methods'] = 'GET, POST, OPTIONS'
      cabecalhos['access-control-max-age'] = '86400'
    }
    const json = (status: number, corpo: unknown) => {
      res.writeHead(status, cabecalhos)
      res.end(JSON.stringify(corpo))
    }

    if (req.method === 'OPTIONS') { res.writeHead(204, cabecalhos); return res.end() }

    const cracha = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '').trim()
    // Leitura (GET) aceita o crachá conferido no último minuto; o que muda algo confere sempre.
    const dono = cracha ? await usuarioDoToken(cracha, { lembrar: req.method === 'GET' }) : null
    if (!dono) return json(401, { erro: `Faça login na ${marcaDaOrigem.prosa} de novo — sua sessão expirou.` })
    // Qualquer POST pode ter mudado as contas (conectou a Deriv, ligou um robô): a lista volta a ler do banco.
    if (req.method === 'POST') for (const chave of contasGuardadas.keys()) if (chave.startsWith(`${dono.id}|`)) contasGuardadas.delete(chave)

    let corpo: any = {}
    if (req.method === 'POST') {
      // o chat leva áudio e imagens (19/11/2026): 1,9 MB só nele, abaixo do teto de 2 MB do Caddy
      const grande = url.pathname === '/api/chat' || url.pathname === '/api/admin/assessor/arquivo' || url.pathname === '/api/admin/assessor/status'
      const pedacos = await lerCorpoComTeto(req, grande ? 1_900_000 : 1_000_000)
      if (!pedacos) return json(413, { erro: url.pathname === '/api/chat' ? 'O anexo passou do tamanho máximo. Mande um áudio mais curto ou menos imagens.' : 'Pedido grande demais.' })
      const cru = Buffer.concat(pedacos).toString('utf8')
      if (cru) { try { corpo = JSON.parse(cru) } catch { return json(400, { erro: 'Pedido malformado.' }) } }
    }

    try {
      if (url.pathname === '/api/clientes-pendentes') {
        /*
          A marca vem do SELETOR do painel (?marca= no GET, corpo.marca no
          POST), e só cai na marca da origem quando ninguém pediu.

          Antes era sempre a marca da origem, e o seletor do topo não chegava
          aqui: com o painel aberto na Teeds e o seletor em OMNI, a lista de
          aprovações mostrava os cadastros da Teeds sob o título "OMNI Admin"
          (Tiago, 06/10/2026). Ler era só confuso; aprovar seria pior — a conta
          nasceria na marca errada, com o e-mail errado, e desfazer isso é
          trabalho manual.

          A marca é conferida contra a tabela de marcas em vez de passar por
          `marcaPorId`, que normaliza desconhecido para a marca padrão: numa
          rota que cria conta e dispara e-mail, um id errado tem de dar erro,
          não virar Teeds em silêncio.

          Permissão: admin daquela marca, ou admin da Teeds, que é a master e
          administra as whitelabels — a mesma regra de `/api/admin/emails`.
        */
        let marca: string
        try { marca = marcaAdministrada(url.searchParams.get('marca') ?? (req.method === 'POST' ? corpo.marca : null), marcaDaOrigem.id) }
        catch { return json(400, { erro: 'Plataforma inválida.' }) }
        // 27/10/2026: o admin do parceiro vê e decide só os cadastros do parceiro dele (o banco confere de novo);
        // o admin geral pode filtrar por parceiro (?parceiro=n | v | direto).
        const papel = await papelDoAdmin(dono.id, marca)
        if (!papel) return json(403, { erro: 'Somente administradores desta plataforma.' })
        const filtro = url.searchParams.get('parceiro')
        const escopo = !papel.geral ? (filtro && papel.ve.includes(filtro) ? filtro : papel.parceiro ?? '#') : filtro === 'direto' ? '' : filtro && /^[a-z0-9]{1,20}$/.test(filtro) ? filtro : undefined
        if (req.method === 'GET') return json(200, await listarPendentes(marca, url.searchParams.get('status') || 'pendente', Number(url.searchParams.get('pagina')) || 0, escopo))
        if (req.method === 'POST') return json(200, await decidirLead(String(corpo.id || ''), marca, dono.id, String(corpo.acao || ''), String(corpo.plano || 'essencial')))
        return json(405, { erro: 'Método não permitido.' })
      }
      if (url.pathname === '/api/admin/trocar-email') {
        // A troca de e-mail é do suporte (20/10/2026): admin da marca, ou da Teeds (master).
        if (req.method !== 'POST') return json(405, { erro: 'Método não permitido.' })
        let marca: string
        try { marca = marcaAdministrada(corpo.marca, marcaDaOrigem.id) } catch { return json(400, { erro: 'Plataforma inválida.' }) }
        const papelTroca = await papelDoAdmin(dono.id, marca)
        if (!papelTroca) return json(403, { erro: 'Somente administradores desta plataforma.' })
        // o admin do parceiro troca o e-mail só de cliente dele
        if (!papelTroca.geral && !(await Promise.all((papelTroca.ve.length ? papelTroca.ve : [papelTroca.parceiro ?? '#']).map((c) => clienteNoEscopo(marca, String(corpo.user_id || ''), c)))).some(Boolean)) return json(403, { erro: 'Este cliente não é do seu parceiro.' })
        try { return json(200, await trocarEmailDoCliente(String(corpo.user_id || ''), marca, String(corpo.email || ''))) }
        catch (e) { return json(400, { erro: (e as Error).message }) }
      }
      if (url.pathname === '/api/admin/emails') {
        const marca = url.searchParams.get('marca') || marcaDaOrigem.id
        if (!marcaConhecida(marca)) return json(400, { erro: 'Plataforma inválida.' })
        // 05/11/2026: o admin do parceiro com acesso total vê só os e-mails que foram para os clientes e leads dele
        const plenoEmails = await adminPlenoDaMarca(dono.id, marca)
        if (!plenoEmails) return json(403, { erro: 'Somente administradores desta plataforma.' })
        if (req.method !== 'GET') return json(405, { erro: 'Método não permitido.' })
        res.setHeader('Cache-Control', 'no-store')
        const lidos = await listarEmailsAdmin(marca, url.searchParams.get('cursor') || '')
        if (plenoEmails.geral) return json(200, lidos)
        const dele = await emailsDoParceiro(marca, plenoEmails.parceiro!)
        const limpo = (e: string) => (e.match(/<([^<>]+)>/)?.[1] || e).trim().toLowerCase().replace(/\+marca-[a-z]+@/, '@')
        return json(200, { ...lidos, emails: lidos.emails.filter((e) => e.destinatarios.some((d) => dele.has(limpo(d)))) })
      }
      // ---- conta de afiliado da Deriv por parceiro (09/11/2026, afiliados.ts)
      if (url.pathname.startsWith('/api/afiliados')) {
        let marca: string
        try { marca = marcaAdministrada(url.searchParams.get('marca') ?? (req.method === 'POST' ? corpo.marca : null), marcaDaOrigem.id) }
        catch { return json(400, { erro: 'Plataforma inválida.' }) }
        const papelAf = await papelDoAdmin(dono.id, marca)
        if (!papelAf) return json(403, { erro: 'Somente administradores desta plataforma.' })
        // a mesma regra das outras abas: o geral vê todos (e o Direto); o admin do parceiro, os dele
        const codigosAf = papelAf.geral ? null : papelAf.ve
        if (url.pathname === '/api/afiliados' && req.method === 'GET') {
          res.setHeader('Cache-Control', 'no-store')
          const ate = dataOuPadrao(url.searchParams.get('ate'), diaUtc())
          const de = dataOuPadrao(url.searchParams.get('de'), somarDiasA(ate, -29))
          if (de > ate || Date.parse(ate) - Date.parse(de) > 730 * 86_400_000) return json(400, { erro: 'Período inválido.' })
          return json(200, { cartoes: await painelDeAfiliados(marca, codigosAf, de, ate, dono.id), geral: papelAf.geral, meuCodigo: papelAf.parceiro })
        }
        if (req.method !== 'POST') return json(405, { erro: 'Método não permitido.' })
        const codigoAf = typeof corpo.parceiro === 'string' && /^[a-z0-9]{0,20}$/.test(corpo.parceiro) ? corpo.parceiro : null
        if (url.pathname === '/api/afiliados/vincular') {
          if (codigoAf === null || !podeVincular(papelAf, codigoAf)) return json(403, { erro: 'Você só pode ligar a conta de afiliado do seu próprio link.' })
          try { return json(200, { ok: true, resumo: await vincular(marca, codigoAf, dono.id) }) }
          catch (e) { return json(e instanceof RecusaDeAfiliado ? 400 : 500, { erro: (e as Error).message }) }
        }
        if (url.pathname === '/api/afiliados/desvincular') {
          if (codigoAf === null || !podeVincular(papelAf, codigoAf)) return json(403, { erro: 'Você só pode desligar a conta de afiliado do seu próprio link.' })
          await desvincular(marca, codigoAf)
          return json(200, { ok: true })
        }
        if (url.pathname === '/api/afiliados/atualizar') {
          const r = await coletarTudo(marca, codigosAf ?? undefined)
          return json(200, { ok: true, ...r })
        }
        return json(404, { erro: 'Rota desconhecida.' })
      }
      // ---- ligar
      if (url.pathname === '/api/catalogo-robos') {
        const marca = marcaDaOrigem.id
        // Junto com o ligado/desligado vão os parâmetros vigentes de cada robô:
        // é o que a tela de preparo, o Gerenciamento e a cabine usam para
        // descrever o robô do jeito que ele está hoje. Mesmo poll de sempre.
        if (req.method === 'GET') return json(200, catalogo(marca).map((r) => {
          const v = vigente(marca, r.id, false)
          // lossVirtualAjustavel: este servidor aceita a escolha do cliente (a tela só oferece quando vê o campo)
          const lossVirtualAjustavel = !!ESTRATEGIAS_LOCAIS.find((e) => e.id === r.id)?.lossVirtualAjustavel
          return { ...r, parametros: v.parametros, parametrosVersao: v.versao, testeDemo: emTesteNoDemo(marca, r.id), lossVirtualAjustavel }
        }))
        if (req.method === 'POST') {
          if (!await adminPlenoDaMarca(dono.id, marca)) return json(403, { erro: 'Somente administradores desta plataforma.' })
          if (typeof corpo.ativo !== 'boolean' || typeof corpo.id !== 'string') return json(400, { erro: 'Dados inválidos.' })
          return json(200, alterarRobo(marca, corpo.id, corpo.ativo))
        }
        return json(405, { erro: 'Método não permitido.' })
      }
      // ---- o painel de controle dos robôs (admin)
      const rotaParametros = url.pathname.match(/^\/api\/parametros-robos\/([a-z0-9]+)(?:\/(rascunho|publicar|testar-demo|promover-demo|descartar-teste|restaurar|historico))?$/)
      if (rotaParametros) {
        const [, roboId, acao] = rotaParametros
        /*
          A marca administrada: a do seletor do painel (?marca=), senão a da
          origem. A Teeds é a plataforma master — o admin dela administra
          qualquer marca; o admin de uma whitelabel, só a dele.
        */
        const marcaPedida = url.searchParams.get('marca')
        const marca = marcaPedida ? marcaPorId(marcaPedida).id : marcaDaOrigem.id
        if (!(await adminPlenoDaMarca(dono.id, marca))) return json(403, { erro: 'Somente administradores desta plataforma.' })
        const m = marcaPorId(marca)
        const estrategia = ESTRATEGIAS_LOCAIS.find((e) => e.id === roboId)
        if (!estrategia || !m.robos.includes(roboId)) return json(404, { erro: 'Este robô não pertence a esta plataforma.' })
        const nomeNaMarca = nomeDoRoboNaMarca(estrategia, m)
        const detalhe = async () => {
          const linha = linhaDe(marca, roboId)
          const publicado = vigente(marca, roboId, false)
          return {
            padrao: parametrosPadrao(roboId),
            publicado: publicado.parametros,
            testeDemo: emTesteNoDemo(marca, roboId),
            rascunho: linha?.rascunho ?? null,
            rascunhoEm: linha?.rascunhoEm ?? null,
            versao: linha?.versao ?? null,
            ultimaAcao: linha?.ultimaAcao ?? null,
            observacao: linha?.observacao ?? null,
            publicadoEm: linha?.publicadoEm ?? null,
            atualizadoEm: linha?.atualizadoEm ?? null,
            atualizadoPor: linha?.atualizadoPor ? { id: linha.atualizadoPor, nome: await nomeDoUsuario(linha.atualizadoPor).catch(() => null) } : null,
            sessoesVivas: sessoesVivasPorVersao(marca, roboId),
            nomeNaMarca,
          }
        }
        try {
          if (!acao && req.method === 'GET') return json(200, await detalhe())
          if (acao === 'historico' && req.method === 'GET') {
            const limite = Number(url.searchParams.get('limite')) || 50
            const [itens, rodaram] = await Promise.all([historicoDeParametros(marca, roboId, limite), sessoesGravadasPorVersao(marca, roboId).catch(() => ({} as Record<string, number>))])
            return json(200, { itens: itens.map((i) => ({ ...i, sessoesQueRodaram: rodaram[String(i.versao)] ?? 0 })), sessoesPorVersao: rodaram })
          }
          if (req.method !== 'POST' || !acao) return json(405, { erro: 'Método não permitido.' })
          const observacao = String(corpo.observacao ?? '').trim()
          const confirmacao = String(corpo.confirmacao ?? '').trim()
          // Publicar para todos, promover e restaurar mexem em dinheiro real de
          // todo cliente da marca: exigem o nome do robô digitado e o motivo.
          const exigirConfirmacao = () => {
            if (confirmacao !== nomeNaMarca) throw new ErroDeValidacao([`Digite "${nomeNaMarca}" para confirmar.`])
          }
          const exigirObservacao = () => { if (!observacao) throw new ErroDeValidacao(['Diga por que mudou: a observação é obrigatória.']) }
          const comSessoes = (linha: unknown) => ({ ...(linha as object), sessoesAtualizadas: aplicarNasSessoesVivas(marca, roboId), sessoesVivas: sessoesVivasPorVersao(marca, roboId) })
          switch (acao) {
            case 'rascunho': { const linha = await salvarRascunho(marca, roboId, corpo.rascunho, dono.id); return json(200, { salvoEm: linha.rascunhoEm, versao: linha.versao }) }
            case 'publicar': { exigirObservacao(); exigirConfirmacao(); const linha = await publicar(marca, roboId, corpo.parametros, observacao, corpo.simulacao ?? null, dono.id); return json(200, comSessoes(linha)) }
            case 'testar-demo': { exigirObservacao(); const linha = await testarNoDemo(marca, roboId, corpo.parametros, observacao, dono.id); return json(200, comSessoes(linha)) }
            case 'promover-demo': { exigirObservacao(); exigirConfirmacao(); const linha = await promoverDemo(marca, roboId, observacao, dono.id); return json(200, comSessoes(linha)) }
            case 'descartar-teste': { const linha = await descartarTeste(marca, roboId, dono.id); return json(200, comSessoes(linha)) }
            case 'restaurar': {
              exigirConfirmacao()
              if (corpo.versao === 'padrao') { await restaurarPadrao(marca, roboId, dono.id); return json(200, comSessoes({ versao: null, restauradoPadrao: true })) }
              const versao = Number(corpo.versao)
              if (!Number.isInteger(versao) || versao < 1) throw new ErroDeValidacao(['Informe a versão para restaurar (um número) ou "padrao".'])
              const linha = await restaurarVersao(marca, roboId, versao, dono.id)
              return json(200, comSessoes(linha))
            }
          }
          return json(404, { erro: 'Ação desconhecida.' })
        } catch (e) {
          if (e instanceof ErroDeValidacao) return json(400, { erro: e.message, erros: e.erros })
          throw e
        }
      }

      if (url.pathname === '/api/sessao' && req.method === 'POST') {
        const contaId = String(corpo.contaId ?? '').trim()
        if (!contaId) return json(400, { erro: 'Diga em qual conta o robô deve operar.' })
        // Um pedido por robô e conta de cada vez. Se a Deriv demora e a pessoa
        // clica de novo, o segundo clique não liga um robô em dobro.
        const chaveDoPedido = `${dono.id}:${contaId}:${String(corpo.roboId ?? '')}`
        if (ligandoAgora.has(chaveDoPedido)) {
          return json(409, { erro: 'Este robô já está sendo ligado. Aguarde alguns segundos: se ele ligar, aparece na sua lista.' })
        }
        ligandoAgora.add(chaveDoPedido)
        const inicio = Date.now()
        let etapa = 'conferindo o login'
        const quem = `${dono.id.slice(0, 8)}… ${String(corpo.roboId ?? '?')} ${contaId}`
        try {

        // A conta precisa estar ligada a este login NESTA plataforma. A mesma
        // pessoa pode usar a mesma conta da Deriv nas duas, mas cada ficha é
        // separada — e é a ficha desta marca que autoriza aqui.
        const marcaDoPedido = typeof corpo.marca === 'string' ? corpo.marca : 'teeds'
        if (marcaDoPedido !== marcaDaOrigem.id) return json(403, { erro: 'A plataforma do pedido não corresponde ao acesso atual.' })
        // Tudo que não depende de resposta anterior sai junto (13/11/2026: na
        // live, com o banco lento, o play fazia ~7 consultas em fila e levou
        // até 24 s). `adiantar` só impede que uma recusa precoce deixe uma
        // promessa sem dono — quem der `await` depois ainda recebe o erro.
        const vitrine = vitrineDoPedido(marcaDoPedido, corpo.parceiro)
        const roboPedido = String(corpo.roboId ?? '')
        const pCofre = adiantar((async () => {
          const appDoPedido = vitrine === undefined ? undefined : await appDaVitrine(marcaDoPedido, vitrine)
          return autorizacaoParaOperar(dono.id, autorizacao, appDoPedido)
        })())
        const pLimites = adiantar(limitesDoCliente(dono.id))
        // aquece o que o motor confere logo antes de ligar (sessoes.ts › iniciar)
        adiantar(roboLiberado(dono.id, marcaPorId(marcaDoPedido).id, roboPedido))
        adiantar(simuladorPermitido(dono.id, marcaDoPedido))

        etapa = 'lendo as contas do login'
        const minhas = await contasDoUsuarioParaLigar(dono.id, marcaDoPedido, contaId)
        if (!minhas.includes(contaId)) {
          // Recusa silenciosa custa horas de investigação: fica registrada.
          console.warn(
            `[api] recusei ${contaId} para o cliente ${dono.id.slice(0, 8)}… em ${marcaDoPedido}: ` +
            `as contas dele aqui sao [${minhas.join(', ') || 'nenhuma'}]`)
          return json(403, {
            erro: `A conta ${contaId} não está ligada ao seu login na ${marcaPorId(marcaDoPedido).prosa}. ` +
              'Conecte a Deriv por aqui uma vez e tente de novo.',
          })
        }

        const config = corpo.config as ConfigEstrategia | undefined
        const valorInicial = Number(config?.valorInicial ?? corpo.valorInicial ?? 0)
        const stopLoss = Number(config?.stopLoss ?? corpo.stopLoss ?? 0)
        const takeProfit = Number(config?.takeProfit ?? corpo.takeProfit ?? 0)

        // ---- as travas ----
        //
        // Elas moram aqui, e não na proposta que o chat monta, porque esta é
        // a porta por onde TUDO passa: o botao da tela, o cartao do chat e o
        // que vier depois. O cartao do chat tem campos editaveis de
        // proposito — se a trava vivesse la, ela seria um pedido educado
        // para o cliente nao digitar um numero maior antes de clicar.
        //
        // Efeito colateral desejado: o botao da tela Robos passa a ter
        // freio. Ate agora dava para digitar stop de 5000 numa conta de
        // 2000, e o servidor obedecia.
        // A autorizacao e a do proprio cliente, guardada no cofre quando ele
        // clicou em "Conectar Deriv" na plataforma. A do servidor entra so
        // quando o cofre esta vazio — nunca para encobrir defeito.
        etapa = 'lendo a autorização guardada'
        // O parceiro vale pela URL (27/10/2026): no /n opera pelo app do Naor, no /v e no direto pelo da marca.
        // Pedido de site antigo (sem vitrine) segue como antes: a autorização mais recente.
        const cofre = await pCofre
        if (!cofre.ok) return json(403, { erro: cofre.motivo })
        const auth = cofre.sessao
        etapa = 'listando as contas na Deriv'
        const conta = (await contas(auth)).find((c) => c.accountId === contaId)
        if (!conta) {
          return json(403, {
            erro: `A ${marcaPorId(marcaDoPedido).prosa} nao tem autorizacao para operar nesta conta. ` +
              'Clique em Conectar Deriv na plataforma e autorize de novo.',
          })
        }

        if (conta.type !== 'demo' && somenteDemoDoUsuario(dono)) {
          return json(403, { erro: 'Este acesso está limitado à conta demo. Operações reais não estão disponíveis.' })
        }

        etapa = 'conferindo os limites'
        const limites = { ...PADRAO, ...(await pLimites ?? {}) }
        const veredito = conferir({
          entrada: valorInicial, stopLoss, takeProfit,
          saldo: conta.balance, demo: conta.type === 'demo', moeda: conta.currency,
          robosAtivos: todas().filter((s) => minhas.includes(s.contaId) && s.estado?.rodando).length,
        }, limites)
        if (!veredito.ok) return json(422, { erro: veredito.motivo })

        // De onde veio o comando. O cartao do chat usa esta mesma rota que o
        // botao da tela — sem isto, um robo ligado pela conversa se rotularia
        // "ligado por aqui", e o rotulo existe justamente para responder
        // "como esse robo foi ligado?". Vem do cliente, entao so dois valores
        // sao aceitos: qualquer outra coisa vira 'navegador'.
        const origem = corpo.origem === 'chat' ? 'chat' as const : 'navegador' as const
        // De qual marca veio o pedido — muda só o nome do robô no histórico.
        const marca = typeof corpo.marca === 'string' ? corpo.marca : undefined
        etapa = 'ligando o motor na Deriv'
        const s = await ligarInsistindo(quem, auth, {
          continuarId: typeof corpo.continuarId === 'string' ? corpo.continuarId : undefined,
          roboId: String(corpo.roboId ?? ''),
          contaId,
          valorInicial, stopLoss, takeProfit,
          config,
          origem, marca,
          userId: dono.id,
          parceiro: vitrine,
        })
        console.log(`[ligar] ${quem} ligou em ${((Date.now() - inicio) / 1000).toFixed(1)}s → sessão ${s.id}`)
        return json(200, resumo(s))
        } catch (e) {
          console.warn(`[ligar] ${quem} falhou em ${((Date.now() - inicio) / 1000).toFixed(1)}s, ${etapa}: ${(e as Error).message}`)
          throw e
        } finally {
          ligandoAgora.delete(chaveDoPedido)
        }
      }

      // ---- guardar a autorizacao da Deriv
      //
      // O cliente ja autorizou a Teeds na pagina oficial da Deriv; o que
      // chega aqui e o resultado disso, que ate agora vivia so no navegador
      // dele. O robo roda em Nova York com o navegador fechado, entao sem
      // esta rota ele nao teria como operar na conta de ninguem.
      //
      // Nada volta na resposta. Uma rota que devolve a autorizacao que
      // acabou de receber e uma rota que vaza autorizacao.
      /*
        Aquecer a sala: a tela avisa que a pessoa abriu o preparo do robô e o
        servidor já deixa a conexão de operação pronta para aquela conta.
        Quando ela clicar no play, não haverá REST da Deriv no caminho.

        Responde na hora: quem pediu não espera a Deriv, e falha aqui não é
        erro para ninguém — o play sabe abrir a conexão sozinho.
      */
      if (url.pathname === '/api/aquecer' && req.method === 'POST') {
        const contaId = String(corpo.contaId ?? '').trim()
        if (!contaId) return json(400, { erro: 'Diga a conta.' })
        const marcaDoPedido = marcaPorId(typeof corpo.marca === 'string' ? corpo.marca : undefined).id
        // a lista lembrada do play (60 s): abrir o preparo do robô não precisa ir ao banco toda vez
        const minhas = await contasDoUsuarioParaLigar(dono.id, marcaDoPedido, contaId)
        if (!minhas.includes(contaId)) return json(200, { ok: false })
        const vitrineAq = vitrineDoPedido(marcaDoPedido, corpo.parceiro)
        const cofre = await autorizacaoParaOperar(dono.id, autorizacao, vitrineAq === undefined ? undefined : await appDaVitrine(marcaDoPedido, vitrineAq))
        if (!cofre.ok) return json(200, { ok: false })
        void aquecerSala(cofre.sessao, contaId)
        return json(200, { ok: true })
      }

      // ---- login na Deriv pelo servidor (app instalado no iPhone)
      //
      // O app começa aqui, vai para a Deriv, e a Deriv devolve o código ao
      // /callback deste servidor. Quando o app volta à frente, pergunta em
      // /api/deriv/sessao se o token já chegou. Ver `login-cliente.ts`.
      if (url.pathname === '/api/deriv/iniciar' && req.method === 'POST') {
        limpar()
        const marcaPedida = typeof corpo.marca === 'string' ? corpo.marca : marcaDaOrigem.id
        // o app da vitrine em que o cliente está (/n: o do Naor; /v e direto: o da marca)
        const vitrineIni = vitrineDoPedido(marcaPedida, corpo.parceiro)
        const { state, url: ida, pedido } = iniciarLoginDoCliente(dono.id, marcaPedida, RETORNO, Date.now(), await appDaVitrine(marcaPedida, vitrineIni))
        tentativas.set(state, pedido)
        return json(200, { url: ida })
      }
      if (url.pathname === '/api/deriv/sessao' && req.method === 'GET') {
        const marcaSes = url.searchParams.get('marca') || marcaDaOrigem.id
        const vitrineSes = vitrineDoPedido(marcaSes, url.searchParams.get('parceiro') ?? undefined)
        const cofre = await autorizacaoDoCliente(dono.id, vitrineSes === undefined ? undefined : await appDaVitrine(marcaSes, vitrineSes))
        if (cofre.tipo !== 'ok') return json(200, { sessao: null, motivo: cofre.tipo })
        const { accessToken, refreshToken, expiresAt, appId } = cofre.sessao
        return json(200, { sessao: { accessToken, refreshToken, expiresAt, appId } })
      }

      if (url.pathname === '/api/deriv' && req.method === 'POST') {
        const accessToken = String(corpo.accessToken ?? '').trim()
        if (!accessToken) return json(400, { erro: 'Autorizacao vazia.' })
        const marcaDoCofre = typeof corpo.marca === 'string' ? corpo.marca : 'teeds'
        await guardar(dono.id, {
          accessToken,
          refreshToken: corpo.refreshToken ? String(corpo.refreshToken) : undefined,
          expiresAt: corpo.expiresAt ? Number(corpo.expiresAt) : undefined,
          // o app que emitiu (o do parceiro, quando há): só se for conhecido
          appId: appValido(marcaDoCofre, typeof corpo.appId === 'string' ? corpo.appId : undefined),
        }, marcaDoCofre)
        return json(200, { guardado: true })
      }

      // ---- Assessor GF no WhatsApp (19/11/2026): o número do perfil confirmado vira o login no WhatsApp.
      // Desde 25/11/2026 todos os administradores da GF (assessorLiberadoPara); o resto recebe { liberado: false } e a tela não mostra nada.
      if (url.pathname.startsWith('/api/assessor/whatsapp')) {
        if ((dono.marca ?? 'teeds') !== MARCA_DO_ASSESSOR || !(await assessorLiberadoPara(dono.id))) return json(200, { liberado: false })
        if (url.pathname === '/api/assessor/whatsapp' && req.method === 'GET') return json(200, { liberado: true, ...(await estadoDoPerfil(dono.id)) })
        if (url.pathname === '/api/assessor/whatsapp/codigo' && req.method === 'POST') return json(200, { liberado: true, ...(await codigoDoPerfil(dono.id)) })
        if (url.pathname === '/api/assessor/whatsapp/desvincular' && req.method === 'POST') { await desvincularPerfil(dono.id); return json(200, { liberado: true, ok: true }) }
      }
      if (url.pathname.startsWith('/api/admin/zapi')) {
        if (!assessorLiberado(dono.email) || !(await administradorDaMarca(dono.id, MARCA_DO_ASSESSOR).catch(() => false))) return json(403, { erro: 'Só a administração geral liga o WhatsApp do assessor.' })
        const publico = RETORNO.replace(/\/callback$/, '')
        if (url.pathname === '/api/admin/zapi' && req.method === 'GET') return json(200, await estadoDaConexao())
        if (url.pathname === '/api/admin/zapi' && req.method === 'POST') return json(200, await ligarZapi(corpo, publico))
        if (url.pathname === '/api/admin/zapi/desligar' && req.method === 'POST') { await desligarZapi(); return json(200, await estadoDaConexao()) }
      }

      // ---- o chat do Assessor no ADM (25/11/2026): conversas, resposta manual, assumir/devolver; só a administração geral da GF
      if (url.pathname.startsWith('/api/admin/assessor/')) {
        if (!(await administradorDaMarca(dono.id, MARCA_DO_ASSESSOR).catch(() => false))) return json(403, { erro: 'Só a administração geral vê as conversas do Assessor.' })
        const q = url.searchParams
        const r = url.pathname.slice('/api/admin/assessor/'.length)
        if (req.method === 'GET') {
          if (r === 'conversas') return json(200, { conversas: await chatDoAssessor.conversas() })
          if (r === 'mensagens') return json(200, { mensagens: await chatDoAssessor.mensagens(q.get('numero'), q.get('antes') ?? undefined) })
          if (r === 'todas') return json(200, { mensagens: await chatDoAssessor.todasAsMensagens(q.get('numero')) })
          if (r === 'mudancas') return json(200, { ...(await chatDoAssessor.mudancas(q.get('desde'))), presencas: presencasRecentes() })
          if (r === 'ficha') return json(200, await chatDoAssessor.ficha(q.get('numero')))
          if (r === 'arquivos') return json(200, await chatDoAssessor.arquivos(q.get('numero')))
          if (r === 'buscar') return json(200, { achados: await chatDoAssessor.buscar(q.get('q')) })
          if (r === 'pessoas') return json(200, { pessoas: await chatDoAssessor.clientesComCelular(q.get('q')) })
          if (r === 'arquivo') return json(200, { url: await chatDoAssessor.linkDoArquivo(q.get('caminho')) })
          if (r === 'foto') {
            const numero = chatDoAssessor.numeroValido(q.get('numero'))
            const whats = await fotoDoWhatsapp(numero).catch(() => null)
            if (whats) return json(200, { url: whats })
            const userId = await chatDoAssessor.usuarioDaConversa(numero)
            const plataforma = userId ? await chatDoAssessor.fotoDaPlataforma(userId) : null
            return json(200, { url: plataforma })
          }
          // a ficha completa da lateral (25/11/2026): o cliente inteiro, a foto do WhatsApp (ou da plataforma) e, sem dono, quem pode ser
          if (r === 'ficha-completa') {
            const numero = chatDoAssessor.numeroValido(q.get('numero'))
            const userId = await chatDoAssessor.usuarioDaConversa(numero)
            const [ficha, foto, talvez] = await Promise.all([
              userId ? fichaCompleta(userId, numero) : Promise.resolve(null),
              fotoDoWhatsapp(numero).catch(() => null),
              userId ? Promise.resolve([]) : talvezSeja(numero),
            ])
            return json(200, { ficha, fotoWhatsapp: foto, talvez })
          }
        }
        if (req.method === 'POST') {
          if (r === 'enviar') return json(200, { mensagem: await enviarPelaEquipe(dono.id, corpo.numero, corpo.texto, corpo.citando) })
          if (r === 'arquivo') return json(200, { mensagem: await arquivoPelaEquipe(dono.id, corpo) })
          if (r === 'nota') {
            const t = String(corpo.texto ?? '').trim().slice(0, 4000)
            if (!t) return json(400, { erro: 'Escreva a nota.' })
            return json(200, { mensagem: await chatDoAssessor.guardarDaEquipe({ numero: chatDoAssessor.numeroValido(corpo.numero), papel: 'nota', texto: t, autor: dono.id }) })
          }
          if (r === 'conversa') { await chatDoAssessor.mudarConversa(corpo.numero, corpo.campos ?? {}, dono.id); return json(200, { ok: true }) }
          if (r === 'ler') { await chatDoAssessor.lerConversa(corpo.numero); void marcarLidaPelaEquipe(chatDoAssessor.numeroValido(corpo.numero)).catch(() => null); return json(200, { ok: true }) }
          if (r === 'reagir') { await reagirPelaEquipe(corpo.numero, corpo.wamid, corpo.emoji); return json(200, { ok: true }) }
          if (r === 'favoritar') { await chatDoAssessor.favoritar(corpo.id, corpo.sim); return json(200, { ok: true }) }
          if (r === 'sugerir') return json(200, { texto: await sugerirResposta(corpo.numero) })
          if (r === 'nova') {
            let numero = String(corpo.numero ?? '').replace(/\D/g, '')
            if (numero.length === 10 || numero.length === 11) numero = `55${numero}`
            if (/^\d{12,15}$/.test(numero)) numero = await numeroNoWhatsapp(numero)
            return json(200, { numero: await chatDoAssessor.novaConversa(dono.id, numero, corpo.nome) })
          }
          if (r === 'encaminhar') return json(200, { enviados: await encaminharPelaEquipe(dono.id, corpo.numero, corpo.id, corpo.destinos) })
          if (r === 'subir') return json(200, await chatDoAssessor.urlParaSubir(corpo.numero, corpo.nome, corpo.mime, corpo.tamanho))
          if (r === 'localizacao') return json(200, { mensagem: await localizacaoPelaEquipe(dono.id, corpo) })
          if (r === 'contato') return json(200, { mensagem: await contatoPelaEquipe(dono.id, corpo) })
          if (r === 'apagar') { await apagarPelaEquipe(corpo.numero, corpo.id); return json(200, { ok: true }) }
          if (r === 'editar') { await editarPelaEquipe(corpo.numero, corpo.id, corpo.texto); return json(200, { ok: true }) }
          if (r === 'status') { await postarStatus(corpo); return json(200, { ok: true }) }
          if (r === 'bloquear') { await bloquearContato(corpo.numero, corpo.sim !== false); return json(200, { ok: true }) }
          if (r === 'geral') return json(200, await pausarAssessorGeral(!!corpo.pausado, dono.id))
        }
        return json(404, { erro: 'Rota do chat do Assessor não encontrada.' })
      }

      // ---- a chave da I.A. do Assistente (19/11/2026): só o admin geral troca; testada antes de guardar
      if (url.pathname === '/api/chat/chave' && req.method === 'POST') {
        const marcaDaChave = typeof corpo.marca === 'string' ? corpo.marca : 'teeds'
        if (!(await administradorDaMarca(dono.id, marcaDaChave).catch(() => false))) return json(403, { erro: 'Só o administrador geral troca a chave da I.A.' })
        const r = await trocarChaveDaIA(String(corpo.valor ?? ''))
        return r.ok ? json(200, { ok: true }) : json(400, { erro: r.erro })
      }

      // ---- conversar
      //
      // A chave da IA fica deste lado. O navegador manda a pergunta e recebe
      // texto — nunca a credencial, que nem chega a existir por la.
      if (url.pathname === '/api/chat' && req.method === 'POST') {
        const pergunta = String(corpo.pergunta ?? '').trim()
        const anexos = anexosDoChat(corpo)
        if (typeof anexos === 'string') return json(400, { erro: anexos })
        if (!pergunta && !anexos.audio && !anexos.imagens?.length) return json(400, { erro: 'Escreva alguma coisa.' })
        if (pergunta.length > 2000) return json(400, { erro: 'Mensagem longa demais.' })
        const historico = Array.isArray(corpo.historico) ? corpo.historico.slice(-12) : []
        const marcaDoChat = typeof corpo.marca === 'string' ? corpo.marca : 'teeds'
        // GlobalFly (19/11/2026, Tiago: "só administradores"): o Assistente é da equipe por enquanto.
        // A tela já esconde dos outros; aqui é a trava de verdade (cada mensagem custa na conta da Anthropic).
        if (ehFamiliaGF(marcaDoChat) && !(await papelDoAdmin(dono.id, marcaDoChat).catch(() => null))) {
          return json(403, { erro: 'O assistente ainda não está disponível para a sua conta.' })
        }
        const somenteDemo = somenteDemoDoUsuario(dono)
        // 19/11/2026: o chat liga a I.A. direto; o parceiro do endereço (/n, /v) e o app dele valem como no botão
        const vitrineDoChat = vitrineDoPedido(marcaDoChat, corpo.parceiro)
        const appDoChat = vitrineDoChat === undefined ? undefined : await appDaVitrine(marcaDoChat, vitrineDoChat)
        return json(200, await conversar({ id: dono.id, somenteDemo, vitrine: vitrineDoChat, app: appDoChat }, historico, pergunta, marcaDoChat, anexos))
      }

      // ---- acompanhar
      const acompanhar = url.pathname.match(/^\/api\/sessao\/([a-f0-9]{6,32})$/)
      if (acompanhar && req.method === 'GET') {
        const s = await minhaSessao(dono.id, acompanhar[1])
        if (!s) return json(404, { erro: 'Sessão não encontrada.' })
        res.writeHead(200, cabecalhos)
        return res.end(resumoEmTexto(s, resumo))
      }

      // ---- o que está no ar agora, tenha sido ligado por onde for
      //
      // É isto que faz o robô ligado pelo chat aparecer na tela com o mesmo
      // painel ao vivo do robô ligado no botão. Quem opera é o mesmo
      // servidor; não faria sentido a Teeds mostrar dois mundos diferentes
      // dependendo de onde a pessoa apertou.
      if (url.pathname === '/api/sessoes' && req.method === 'GET') {
        /*
          So as sessoes DA PLATAFORMA que pergunta. A mesma conta da Deriv
          pode estar ligada a Teeds e OMNI; um robo ligado na Teeds nao pode
          aparecer operando na OMNI. Sessao antiga sem marca conta como Teeds.
        */
        const marcaDaTela = marcaPorId(url.searchParams.get('marca') ?? 'teeds').id
        const minhas = await contasParaListar(dono.id, marcaDaTela)
        const lista = todas()
          // 10/11/2026: só as I.A. que ESTA pessoa ligou (a conta registrada vale só para sessões antigas sem dono)
          .filter((s) => (s.parametros?.userId ? s.parametros.userId === dono.id : minhas.includes(s.contaId)) && s.estado?.rodando && (s.parametros?.marca ?? 'teeds') === marcaDaTela)
          .map((s) => resumoEmTexto(s, resumo))
        res.writeHead(200, cabecalhos)
        return res.end(`{"sessoes":[${lista.join(',')}]}`)
      }

      // ---- desligar
      const desligar = url.pathname.match(/^\/api\/sessao\/([a-f0-9]{6,32})\/parar$/)
      if (desligar && req.method === 'POST') {
        const s = await minhaSessao(dono.id, desligar[1])
        if (!s) return json(404, { erro: 'Sessão não encontrada.' })
        parar(s.id)
        return json(200, resumo(s))
      }

      return json(404, { erro: 'Endereço desconhecido.' })
    } catch (e) {
      return json(400, { erro: (e as Error).message })
    }
  }

  // ------------------------------------------------------------- o MCP
  if (url.pathname === `/mcp/${SEGREDO}`) {
    if (req.method === 'GET') {
      // alguns clientes abrem um stream antes de falar; nao usamos
      res.writeHead(405, { 'content-type': 'text/plain' })
      return res.end('Use POST com JSON-RPC.')
    }
    if (req.method !== 'POST') {
      res.writeHead(405); return res.end()
    }
    const pedacos = await lerCorpoComTeto(req, 1_000_000)
    if (!pedacos) { res.writeHead(413); return res.end() }
    let corpo: any
    try {
      corpo = JSON.parse(Buffer.concat(pedacos).toString('utf8'))
    } catch {
      res.writeHead(400, { 'content-type': 'application/json' })
      return res.end(JSON.stringify({ jsonrpc: '2.0', error: { code: -32700, message: 'JSON invalido' } }))
    }

    const lote = Array.isArray(corpo) ? corpo : [corpo]
    const saidas = (await Promise.all(lote.map(atender))).filter((r) => r !== null)
    if (!saidas.length) { res.writeHead(202); return res.end() }
    res.writeHead(200, { 'content-type': 'application/json' })
    return res.end(JSON.stringify(Array.isArray(corpo) ? saidas : saidas[0]))
  }

  responder(404, pagina('Nada aqui', '<h1>404</h1><p>Endereço desconhecido.</p><a class="botao" href="/">Ir para o login</a>'))
}

// Rede de segurança: uma promessa esquecida em qualquer canto vira registro, não
// queda do motor com as sessões de todos os clientes no ar.
process.on('unhandledRejection', (erro) => { console.error('promessa sem tratamento (o motor segue):', erro) })
/*
  Desligamento (systemctl restart manda SIGTERM): as operações ainda no pacote
  (fila-operacoes.ts, no máximo ~0,5 s de operações) gravam antes de sair.
  Espera no máximo 5 s; o systemd daria 90.
*/
let saindo = false
for (const sinal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(sinal, () => {
    if (saindo) return
    saindo = true
    void esvaziarOperacoes(null, 5000).then((ok) => { console.log(`[saida] ${sinal}: operações guardadas ${ok ? 'gravadas' : 'NÃO gravadas em 5 s'}`); process.exit(0) })
  })
}

// Sessao que ficou "rodando" depois de um reinicio e tela mentindo para o
// cliente: o robo nao existe mais, mas a Teeds diz que sim.
void limparSessoesOrfas()
// Os parâmetros dos robôs (painel de controle): lidos no boot e a cada minuto.
void carregarParametros().then(() => console.log('Parâmetros dos robôs: lidos do banco (o painel pode publicar sem reiniciar)'))
ligarAtualizacaoDeParametros()

// Os e-mails de acesso saem daqui, com a marca certa. Sem a chave do
// Resend o carteiro nem liga — e o Supabase segue mandando o padrao dele.
if (process.env.RESEND_CHAVE && supabaseConfigurado()) {
  ligarCarteiro({ pendentes: emailsPendentes, entregue: emailEntregue, falhou: emailFalhou })
  void enviarCadastros()
  void enviarAprovacoes()
  void enviarEmailsDoLancamento()
  setInterval(() => { void enviarCadastros(); void enviarAprovacoes(); void enviarEmailsDoLancamento() }, 30_000).unref()
  console.log('E-mails: o servidor manda, um por marca (Resend)')
} else {
  console.log('E-mails: sem RESEND_CHAVE — o Supabase continua mandando o padrao dele')
}

// Coleta somente leitura do extrato das contas reais já autorizadas pelos
// clientes. Uma conta por vez, a cada 30 minutos, sem disputar conexão com
// os robôs. EXTRATO_DESLIGADO=1 permite suspender sem alterar o código.
if (supabaseConfigurado() && process.env.EXTRATO_DESLIGADO !== '1') {
  const minutos = Math.max(5, Number(process.env.EXTRATO_INTERVALO_MIN) || 30)
  ligarColetorDeExtrato(minutos * 60_000)
  console.log(`Extrato: depósitos e saques coletados a cada ${minutos} min`)
} else {
  console.log('Extrato: coleta de depósitos e saques desligada')
}

// Números das contas de afiliado da Deriv de cada parceiro (09/11/2026): a cada 3 h.
if (supabaseConfigurado() && process.env.AFILIADOS_DESLIGADO !== '1') {
  ligarColetorDeAfiliados(3 * 60 * 60_000)
  console.log('Afiliados: números da Deriv de cada parceiro a cada 3 h')
}

// Comissão calculada (3% do pagamento) e saldo de cada conta real, lidos da
// Deriv pelo servidor a cada poucos minutos — é o que alimenta os números da
// Administração sem depender de alguém abrir a tela de Gestão.
if (supabaseConfigurado() && process.env.COMISSOES_DESLIGADO !== '1') {
  const minutos = Math.max(2, Number(process.env.COMISSOES_INTERVALO_MIN) || 5)
  ligarSincronizadorDeComissoes(minutos * 60_000)
  console.log(`Comissões: calculadas e saldos atualizados a cada ${minutos} min`)
} else {
  console.log('Comissões: sincronia desligada')
}

// Operações manuais que ficaram "abertas" depois do vencimento (o app do cliente fechou antes do fim):
// o resultado verdadeiro vem da Deriv, com a autorização do próprio cliente. A cada 5 min, poucas por vez.
if (supabaseConfigurado() && process.env.MANUAIS_VENCIDAS_DESLIGADO !== '1') {
  ligarFechamentoDasManuais(5 * 60_000)
  console.log('Manuais vencidas: resultado buscado na Deriv a cada 5 min')
}

// O espelho operacional guarda eventos por 30 dias e fotos/pulsos de sessões
// encerradas por 30 (LIMITES em src/core/teeds/espelho.ts). A faxina roda uma vez por dia, com a chave do servidor.
if (supabaseConfigurado() && process.env.ESPELHO_DESLIGADO !== '1') {
  ligarFaxinaDoEspelho()
  console.log('Espelho operacional: ligado (eventos 30 dias, fotos 30 dias, auditoria 365)')
} else {
  console.log('Espelho operacional: desligado')
}

// Diário das quedas da Deriv (30/11/2026): uma leitura por minuto, sem login, e cada queda anotada
// com começo, fim e duração em /var/lib/teeds/quedas-deriv.jsonl. SAUDE_DERIV_DESLIGADA=1 desliga.
if (process.env.SAUDE_DERIV_DESLIGADA !== '1') {
  ligarVigiaDaDeriv()
  console.log('Saúde da Deriv: conferida a cada 1 min, quedas anotadas')
}

// Só a própria máquina: quem vem de fora passa pelo Caddy (HTTPS).
servidor.listen(PORTA, '127.0.0.1', () => {
  const publico = RETORNO.replace(/\/callback$/, '')
  console.log(`\nServidor da Teeds no ar na porta ${PORTA}`)
  console.log(`Login:  ${publico}`)
  console.log(`MCP:    ${publico}/mcp/${SEGREDO}`)
  console.log(`Supabase: ${supabaseConfigurado() ? 'ligado — as sessoes aparecem na tela do cliente' : 'nao configurado (rode servidor/chave.sh)'}`)
  console.log(`\nO endereco do MCP e uma senha: quem tiver ele comanda os robos.\n`)
})

/**
 * Os anexos do chat (19/11/2026): um áudio, até 12 imagens (ou quadros de um vídeo), a conta aberta na tela e
 * se os rótulos estão trocados. Tipo errado ou tamanho fora volta como texto de erro.
 */
function anexosDoChat(corpo: any): Anexos | string {
  const base64 = /^[A-Za-z0-9+/]+={0,2}$/
  const anexos: Anexos = {}
  if (corpo.audio) {
    const mime = String(corpo.audio.mime ?? '').split(';')[0].trim().toLowerCase()
    const dados = String(corpo.audio.dados ?? '')
    if (!/^audio\/(webm|mp4|ogg|mpeg|mp3|wav|x-wav|aac|x-m4a|m4a|flac|aiff)$/.test(mime)) return 'Formato de áudio não aceito.'
    if (!dados || dados.length > 1_800_000 || !base64.test(dados)) return 'Áudio grande demais ou corrompido.'
    anexos.audio = { mime, dados }
  }
  if (Array.isArray(corpo.imagens) && corpo.imagens.length) {
    if (corpo.imagens.length > 12) return 'Mande até 12 imagens por vez.'
    const imagens = corpo.imagens.map((i: any) => ({ mime: String(i?.mime ?? '').toLowerCase(), dados: String(i?.dados ?? '') }))
    if (imagens.some((i: { mime: string; dados: string }) => !/^image\/(jpeg|png|webp)$/.test(i.mime) || !i.dados || !base64.test(i.dados))) return 'Formato de imagem não aceito.'
    anexos.imagens = imagens
    anexos.video = corpo.video === true
  }
  if (typeof corpo.contaAtual === 'string' && /^[A-Za-z0-9]{3,20}$/.test(corpo.contaAtual)) anexos.contaAtual = corpo.contaAtual
  if (corpo.trocados === true) anexos.trocados = true
  return anexos
}

/**
 * Lê o corpo do pedido com teto de tamanho (09/11/2026). Passou do teto: para de ler e devolve null
 * (quem chama responde 413). Sem isso, um único pedido gigante, mesmo sem login, estourava a memória
 * do motor (1 GB) e derrubava todos os robôs. O Caddy também barra acima de 2 MB.
 */
async function lerCorpoComTeto(req: AsyncIterable<unknown>, teto: number): Promise<Buffer[] | null> {
  const pedacos: Buffer[] = []
  let total = 0
  for await (const p of req) {
    total += (p as Buffer).length
    if (total > teto) return null
    pedacos.push(p as Buffer)
  }
  return pedacos
}
