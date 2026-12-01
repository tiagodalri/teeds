/**
 * Aviso "acesso liberado gratuitamente até 31/12/2026" (01/12/2026, pedido do Tiago).
 *
 * Em 25/11 a trava do Gold sem saldo foi desligada na GlobalFly (trava_sem_saldo_desligada).
 * Este e-mail avisa quem estava travado que o acesso está liberado de graça até 31/12/2026.
 *
 *   node dist/aviso-liberado-ate-31-12.mjs previa <arquivo.html>   (só desenha, não envia nada)
 *   node dist/aviso-liberado-ate-31-12.mjs ensaio | enviar
 *
 * Público (aprovado pelo Tiago em 01/12: "aprovado pode enviar"): os Gold da GF que estavam
 * travados quando a trava foi desligada (25/11 18:38 UTC) e que SEGUEM sem saldo real. É a mesma
 * regra do teeds_conta_travada: cliente da GF criado antes do corte, não admin, sem a exceção
 * liberado_sem_saldo, subplano gold (sem gf-black/gf-prestige ativo nem categoria black/prestige);
 * travado = nunca depositou antes do corte, ou está sem saldo real e não depositou depois.
 * Fica fora quem já tem saldo real ou depositou depois do corte (já está livre de qualquer jeito).
 *
 * Travas de sempre: quem pediu para sair não recebe; cada envio vira uma linha em
 * lancamento_emails (etapa 'liberado-ate-31-12') ANTES de sair, então rodar de novo não manda
 * duas vezes; chave única no Resend; 3 recusas seguidas do Resend param tudo.
 */
import './ambiente'
import { writeFileSync } from 'node:fs'
import { marcaPorId } from '../../src/marca/marcas'
import { montarEmail } from './emails'
import { jaSairam, linkDeDescadastro } from './descadastro'
import { banco, despachar, EnderecoInvalido } from './aprovacao-leads'

const MARCA = 'globalfly'
export const ETAPA = 'liberado-ate-31-12'
interface Cliente { user_id?: string; email: string; nome: string | null; parceiro: string | null }
const CORTE = '2026-11-25T18:38:26Z'
const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms))
const capitalizado = (s: string) => s ? s[0].toLocaleUpperCase('pt-BR') + s.slice(1).toLocaleLowerCase('pt-BR') : ''

export function emailDoLiberado(p: Cliente) {
  const marca = marcaPorId(MARCA)
  const nome = capitalizado((p.nome ?? '').trim().split(/\s+/)[0] || '')
  const parceiro = ['n', 'v', 'd'].includes(p.parceiro ?? '') ? p.parceiro : ''
  /*
    01/12/2026, REGRA do Tiago: "qualquer link precisa ser trackeado com UTM. JAMAIS nada deve sair
    sem trackeamento." utm_source/medium = email, utm_campaign = a etapa, utm_content = o parceiro
    e utm_term = os 8 primeiros caracteres do id da pessoa: a visita registrada (visitas.ts) diz
    QUEM clicou, não só quantos. (Os 689 primeiros deste disparo saíram antes da regra, sem UTM.)
  */
  const utm = new URLSearchParams({ utm_source: 'email', utm_medium: 'email', utm_campaign: ETAPA, utm_content: parceiro || 'direto', utm_term: (p.user_id ?? '').slice(0, 8) })
  if (!p.user_id) utm.delete('utm_term')
  const link = `https://globalflytrade.com/${parceiro ? `${parceiro}/inicio/` : ''}?${utm}`
  return montarEmail(marca, 'convite', link, {
    assunto: 'Seu acesso à GlobalFly está liberado até 31/12',
    titulo: 'Seu acesso está liberado',
    espia: 'Presente de fim de ano: a GlobalFly liberada para você, sem pagar nada, até 31/12/2026.',
    corpo:
      `${nome ? `${nome}, temos` : 'Temos'} uma boa notícia: o seu acesso à ${marca.prosa} foi **liberado gratuitamente até 31/12/2026**.\n\n` +
      'Até lá, você entra na plataforma sem precisar depositar e sem pagar nada: conhece as I.A. na conta demo, assiste às aulas e usa as ferramentas do seu jeito.\n\n' +
      'É só entrar com o seu e-mail e a sua senha de sempre e aproveitar.',
    botao: 'Entrar na GlobalFly',
    descadastrar: linkDeDescadastro(MARCA, p.email),
    motivo: `Você recebeu este e-mail porque tem uma conta na ${marca.prosa}.`,
  })
}

/** Todas as linhas de uma consulta (o banco devolve no máximo 1000 por vez). */
async function todas<T>(caminho: string): Promise<T[]> {
  const saida: T[] = []
  for (let offset = 0; ; offset += 1000) {
    const pagina: T[] = (await banco(`${caminho}&limit=1000&offset=${offset}`)) ?? []
    saida.push(...pagina)
    if (pagina.length < 1000) return saida
  }
}

/** O endereço de verdade: a conta de acesso pode vir como nome+marca-globalfly@… */
const enderecoReal = (e: string) => e.trim().toLowerCase().replace(/\+marca-[a-z]+@/, '@')

export async function publico(): Promise<Cliente[]> {
  const clientes = await todas<Cliente & { user_id: string; categoria: string | null; liberado_sem_saldo: boolean | null; criado_em: string }>(
    `/rest/v1/clientes?marca=eq.${MARCA}&criado_em=lt.${CORTE}&select=user_id,email,nome,parceiro,categoria,liberado_sem_saldo,criado_em&order=user_id`)
  const admins = new Set((await todas<{ user_id: string }>(`/rest/v1/administradores?marca=eq.${MARCA}&select=user_id&order=user_id`)).map((a) => a.user_id))
  const agora = Date.now()
  const pagantes = new Set((await todas<{ user_id: string; expira_em: string | null }>(
    `/rest/v1/cliente_produtos?marca=eq.${MARCA}&ativo=is.true&produto_id=in.(gf-black,gf-prestige)&select=user_id,expira_em&order=user_id`))
    .filter((p) => !p.expira_em || Date.parse(p.expira_em) > agora).map((p) => p.user_id))
  const depositos = await todas<{ user_id: string; ocorrida_em: string }>(
    `/rest/v1/movimentacoes_deriv?marca=eq.${MARCA}&demo=is.false&tipo=eq.deposit&select=user_id,ocorrida_em&order=transacao_id`)
  const antes = new Set<string>(), depois = new Set<string>()
  for (const d of depositos) (Date.parse(d.ocorrida_em) < Date.parse(CORTE) ? antes : depois).add(d.user_id)
  const comSaldo = new Set((await todas<{ user_id: string }>(`/rest/v1/contas_deriv?marca=eq.${MARCA}&tipo=eq.real&saldo=gt.0&select=user_id&order=user_id`)).map((c) => c.user_id))
  return clientes.filter((c) =>
    !c.liberado_sem_saldo && !admins.has(c.user_id) && !pagantes.has(c.user_id) && !['black', 'prestige'].includes(c.categoria ?? '')
    && (!antes.has(c.user_id) || (!comSaldo.has(c.user_id) && !depois.has(c.user_id)))
    && !comSaldo.has(c.user_id) && !depois.has(c.user_id))
}

const [modo, arquivo] = process.argv.slice(2)
if (modo === 'previa') {
  const e = emailDoLiberado({ email: 'exemplo@gmail.com', nome: 'MARIA SILVA', parceiro: 'v' })
  writeFileSync(arquivo || 'previa-liberado.html', e.html)
  console.log(`Assunto: ${e.assunto}\n\n${e.texto}`)
} else if (modo === 'ensaio' || modo === 'enviar') {
  const marca = marcaPorId(MARCA)
  if (!marca.email.remetente) throw new Error('A GlobalFly está sem remetente de e-mail.')
  const lista = await publico()
  const sairam = await jaSairam(MARCA)
  const ja = new Set((await todas<{ email: string }>(`/rest/v1/lancamento_emails?marca=eq.${MARCA}&etapa=eq.${ETAPA}&select=email&order=email`)).map((x) => x.email.toLowerCase()))
  const vistos = new Set<string>()
  const fila: Cliente[] = []
  let semEmail = 0, pediramParaSair = 0, jaRecebeu = 0, repetido = 0
  for (const c of lista) {
    const email = enderecoReal(c.email ?? '')
    if (!email.includes('@')) { semEmail++; continue }
    if (sairam.has(email)) { pediramParaSair++; continue }
    if (ja.has(email)) { jaRecebeu++; continue }
    if (vistos.has(email)) { repetido++; continue }
    vistos.add(email)
    fila.push({ ...c, email })
  }
  const porParceiro = (p: string) => fila.filter((f) => (f.parceiro ?? '') === p).length
  console.log(`Público: ${lista.length} · sem e-mail: ${semEmail} · pediram para sair: ${pediramParaSair} · já receberam: ${jaRecebeu} · e-mail repetido: ${repetido} · na fila: ${fila.length} (Victor ${porParceiro('v')}, Naor ${porParceiro('n')}, outros ${fila.length - porParceiro('v') - porParceiro('n')})`)
  if (modo === 'ensaio') {
    const e = emailDoLiberado({ user_id: '1234abcd-0000', email: 'exemplo@gmail.com', nome: 'Maria', parceiro: 'v' })
    console.log(`\nAssunto: ${e.assunto}\nRemetente: ${marca.email.remetente}\n\n${e.texto.split('Para não receber')[0]}`)
  } else {
    let mandados = 0, falhas = 0, seguidas = 0, invalidos = 0
    for (const p of fila) {
      try { await banco('/rest/v1/lancamento_emails', 'POST', { marca: MARCA, email: p.email, etapa: ETAPA }) } catch { jaRecebeu++; continue }
      try {
        await despachar(marca, p.email, emailDoLiberado(p), `${ETAPA}-${p.email}`, linkDeDescadastro(MARCA, p.email))
        mandados++; seguidas = 0
      } catch (e) {
        const invalido = e instanceof EnderecoInvalido
        if (invalido) { invalidos++; continue }
        falhas++; seguidas++
        console.warn(`falhou ${p.email}: ${(e as Error).message}`)
        await banco(`/rest/v1/lancamento_emails?marca=eq.${MARCA}&etapa=eq.${ETAPA}&email=eq.${encodeURIComponent(p.email)}`, 'DELETE').catch(() => undefined)
        if (seguidas >= 3) { console.warn('O Resend recusou 3 vezes seguidas; parei.'); break }
      }
      if ((mandados + falhas) % 100 === 0) console.log(`… ${mandados} enviados`)
      await pausa(250)
    }
    console.log(`Enviados: ${mandados} · endereços inválidos: ${invalidos} · falhas: ${falhas}`)
  }
} else if (modo) {
  console.error('Use: previa <arquivo.html> | ensaio | enviar')
  process.exit(1)
}
