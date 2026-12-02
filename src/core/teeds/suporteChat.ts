import { SUPABASE } from './config'
import type { SessaoTeeds } from './conta'
import {
  abrirAnexo, apagarConversa, atualizarConversa, baterPonto, conversasDaMarca, enviarAnexo, ETIQUETAS, historicoDoCliente, lerMensagens,
  mandarMensagem, paraConversa, paraMensagem, apagarResposta, respostasProntas, salvarResposta, trocarEmailPeloSuporte,
  type Conversa, type Mensagem, type Prioridade, type StatusDaConversa,
} from './suporte'
import { assinarMudancas } from './realtime'
import { whatsappDoBanco, type ContatoWpp, type MensagemWpp, type WhatsAppApi } from './whatsapp'
import type { FichaDoContato } from './fichaDoCliente'
import type { ResumoDaTriagem } from './triagem'

/*
  O suporte da plataforma na central do WhatsApp (02/12/2026). Tiago: "deixar o chat do suporte no mesmo estilo
  do whatsapp do assessor, a única diferença é que não vai ser um whats por trás mas sim o chat da própria
  plataforma".

  É a MESMA CentralWhatsApp do Assessor (lista, conversa, ficha do cliente ao lado), com esta fonte de dados:
  cada atendimento (suporte_conversas) vira uma conversa da lista e cada mensagem (suporte_mensagens) um balão.
  Nada muda no banco nem no chat do cliente (SuporteWidget). A ficha ao lado é a mesma da live e do Assessor
  (teeds_ficha_do_membro). Só texto e print: é o que o chat do cliente mostra.
*/

/** O que o atendimento do suporte tem além de uma conversa de WhatsApp. */
export interface SuporteDoContato {
  status: StatusDaConversa
  prioridade: Prioridade
  aguardandoDesde: string | null
  primeiraRespostaEm: string | null
  resolvidaEm: string | null
  criadaEm: string
  avaliacao: number | null
  avaliacaoComentario: string | null
  triagem: ResumoDaTriagem | null
  /** onde a pessoa estava quando escreveu (tela, aparelho, navegador, app) */
  onde: string
  assunto: string | null
  email: string | null
  arquivada: boolean
  naoLidasCliente: number
}

/** As ações que só o suporte tem (a central chama quando existem). */
export interface ApiDoSuporte {
  mudar(id: string, campos: { prioridade?: Prioridade; arquivada?: boolean }): Promise<void>
  apagarConversa(id: string): Promise<void>
  trocarEmail(id: string, email: string): Promise<string>
  /** as outras conversas da mesma pessoa (para abrir pela ficha) */
  historico(id: string): Promise<ContatoWpp[]>
}

export const PERFIL_DO_SUPORTE = {
  suporte: true, semJanela: true, semModelos: true, semNovaConversa: true,
  titulo: 'Suporte GF',
  aviso: 'As mensagens são do chat da plataforma. Só a equipe vê esta conversa e as notas internas.',
  boasVindas: 'Aqui chegam as mensagens que os clientes mandam pelo chat de suporte da plataforma, ao vivo. O que você responde aparece na hora no chat do cliente.',
} as const

interface Pessoa { nome: string; email: string; foto: string | null; telefone: string }

const nomeDaEtiqueta = (id: string) => ETIQUETAS[id] ?? id
const idDaEtiqueta = (nome: string) => Object.entries(ETIQUETAS).find(([, n]) => n.toLowerCase() === nome.toLowerCase())?.[0]
  ?? nome.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24)

function ondeEscreveu(ctx: Record<string, unknown>): string {
  const c = ctx as { tela?: string; aparelho?: string; navegador?: string; app?: boolean }
  const tela = c.tela ? `Tela ${c.tela.replace(/^./, (x) => x.toUpperCase())}` : null
  return [tela, c.aparelho, c.navegador, c.app ? 'app instalado' : c.aparelho ? 'navegador' : null].filter(Boolean).join(' · ')
}

/** O telefone do cadastro no formato do WhatsApp (55 + DDD + número), para a ficha e o "copiar número". */
function numero(tel: string): string {
  const d = (tel ?? '').replace(/\D/g, '')
  if (!d) return ''
  return d.length === 10 || d.length === 11 ? `55${d}` : d
}

export function paraContato(c: Conversa, p: Pessoa | undefined): ContatoWpp {
  const triagem = (c.contexto as { triagem?: ResumoDaTriagem }).triagem ?? null
  return {
    id: c.id, waId: numero(p?.telefone ?? ''), nome: p?.nome || p?.email || 'Cliente', userId: c.userId, leadId: null,
    ultimaEm: c.ultimaEm ?? c.atualizadaEm, ultimaTexto: c.ultimaMensagem || c.assunto || null,
    ultimaDirecao: c.ultimaDe === 'cliente' ? 'entrada' : c.ultimaDe === 'equipe' ? 'saida' : null,
    ultimaEntradaEm: c.ultimaDe === 'cliente' ? c.ultimaEm : null,
    naoLidas: c.naoLidasEquipe, responsavel: c.responsavel, situacao: c.status === 'resolvida' ? 'resolvida' : 'aberta',
    etiquetas: c.etiquetas.map(nomeDaEtiqueta), criadoEm: c.criadaEm, fixada: !!c.fixadaEm,
    suporte: {
      status: c.status, prioridade: c.prioridade, aguardandoDesde: c.aguardandoDesde, primeiraRespostaEm: c.primeiraRespostaEm,
      resolvidaEm: c.resolvidaEm, criadaEm: c.criadaEm, avaliacao: c.avaliacao, avaliacaoComentario: c.avaliacaoComentario,
      triagem, onde: ondeEscreveu(c.contexto), assunto: c.assunto, email: p?.email || null, arquivada: !!c.arquivadaEm,
      naoLidasCliente: c.naoLidasCliente,
    },
  }
}

function paraBalao(m: Mensagem): MensagemWpp {
  return {
    id: m.id, contatoId: m.conversaId, wamid: null,
    direcao: m.autor === 'cliente' ? 'entrada' : m.interna ? 'nota' : 'saida',
    tipo: m.anexo ? 'imagem' : 'texto', texto: m.texto || null,
    midia: m.anexo ? { caminho: m.anexo, mime: 'image/*', nome: 'Print' } : null,
    modelo: null, citando: null, reacao: null, reacaoEquipe: null,
    status: m.autor === 'cliente' ? 'recebida' : 'enviada', erro: null,
    autor: m.autor === 'sistema' ? 'sistema' : m.autorId, criadoEm: m.criadaEm,
  }
}

/** O tique azul: as últimas N respostas da equipe que o cliente ainda não leu ficam "entregue"; as outras, "lida". */
function comLeitura(l: MensagemWpp[], naoLidasCliente: number): MensagemWpp[] {
  const daEquipe = l.filter((m) => m.direcao === 'saida' && m.autor !== 'sistema')
  const entregues = new Set(daEquipe.slice(Math.max(0, daEquipe.length - naoLidasCliente)).map((m) => m.id))
  return l.map((m) => (m.direcao === 'saida' && m.autor !== 'sistema' ? { ...m, status: entregues.has(m.id) ? 'entregue' : 'lida' } : m))
}

export function suporteDaPlataforma(sessao: SessaoTeeds, marca: string, nomeDaEquipe: string): WhatsAppApi {
  const banco = whatsappDoBanco(sessao, marca)
  const cabeca = { apikey: SUPABASE.anonKey, Authorization: `Bearer ${sessao.token}`, 'Content-Type': 'application/json' }
  const pessoas = new Map<string, Pessoa>()
  const conversas = new Map<string, Conversa>()
  const baloes = new Map<string, MensagemWpp[]>()
  const nomesDaEquipe = new Map<string, string>([[sessao.usuario.id, nomeDaEquipe]])

  async function buscarPessoas(ids: string[]): Promise<void> {
    const faltam = [...new Set(ids)].filter((u) => u && !pessoas.has(u))
    if (!faltam.length) return
    for (let i = 0; i < faltam.length; i += 80) {
      const parte = faltam.slice(i, i + 80)
      const l = await fetch(`${SUPABASE.url}/rest/v1/clientes?marca=eq.${marca}&user_id=in.(${parte.join(',')})&select=user_id,nome,email,foto_url,telefone`, { headers: cabeca })
        .then((r) => (r.ok ? r.json() : [])).catch(() => []) as any[]
      for (const u of parte) pessoas.set(u, { nome: '', email: '', foto: null, telefone: '' })
      for (const x of l ?? []) pessoas.set(x.user_id, { nome: x.nome ?? '', email: x.email ?? '', foto: x.foto_url ?? null, telefone: x.telefone ?? '' })
    }
  }
  const guardar = (c: Conversa) => { conversas.set(c.id, c); if (c.responsavel && c.responsavelNome) nomesDaEquipe.set(c.responsavel, c.responsavelNome) }
  const contato = (c: Conversa) => paraContato(c, pessoas.get(c.userId))
  let primeiraCarga: Promise<ContatoWpp[]> | null = null

  async function baloesDe(id: string): Promise<MensagemWpp[]> {
    const l = (await lerMensagens(sessao, id)).map((m) => { if (m.autorId && m.autorNome && m.autor === 'equipe') nomesDaEquipe.set(m.autorId, m.autorNome); return paraBalao(m) })
    const comTique = comLeitura(l, conversas.get(id)?.naoLidasCliente ?? 0)
    baloes.set(id, comTique)
    return comTique
  }

  const suporte: ApiDoSuporte = {
    async mudar(id, campos) {
      const c: Record<string, unknown> = {}
      if (campos.prioridade) c.prioridade = campos.prioridade
      if (campos.arquivada !== undefined) c.arquivada_em = campos.arquivada ? new Date().toISOString() : null
      await atualizarConversa(sessao, id, c)
    },
    apagarConversa: (id) => apagarConversa(sessao, id),
    async trocarEmail(id, email) {
      const c = conversas.get(id)
      if (!c) throw new Error('Conversa não encontrada.')
      const novo = await trocarEmailPeloSuporte(sessao, c.userId, marca, email)
      const p = pessoas.get(c.userId); if (p) p.email = novo
      await mandarMensagem(sessao, id, { texto: `E-mail de acesso trocado para ${novo}.`, autor: 'equipe', interna: true, autorNome: nomeDaEquipe }).catch(() => undefined)
      return novo
    },
    async historico(id) {
      const c = conversas.get(id)
      if (!c) return []
      const l = await historicoDoCliente(sessao, c.userId, marca)
      l.forEach(guardar)
      return l.filter((x) => x.id !== id).map(contato)
    },
  }

  const api: WhatsAppApi = {
    euId: sessao.usuario.id,
    exemplo: false,
    perfil: PERFIL_DO_SUPORTE,
    suporte,
    async estado() {
      return { podeVer: true, podeConectar: null, dono: null, conectado: true, webhook: null, conta: null }
    },
    conectar: () => Promise.reject(new Error('O suporte não tem conexão: é o chat da plataforma.')),
    desconectar: () => Promise.reject(new Error('O suporte não tem conexão: é o chat da plataforma.')),
    atualizar: async () => ({ modelos: 0 }),
    contatos() {
      const p = (async () => {
        const l = await conversasDaMarca(sessao, marca, true)
        l.forEach(guardar)
        await buscarPessoas(l.map((c) => c.userId))
        return l.map(contato)
      })()
      if (!primeiraCarga) primeiraCarga = p.catch(() => [])
      return p
    },
    // o chat do suporte traz a conversa inteira de uma vez (até 500 mensagens): não há "mais antigas"
    async mensagens(id, antesDe) { return antesDe ? [] : baloesDe(id) },
    async enviarTexto(id, texto) { await mandarMensagem(sessao, id, { texto, autor: 'equipe', autorNome: nomeDaEquipe }) },
    async enviarArquivo(id, arquivo, legenda) {
      const c = conversas.get(id)
      if (!c) throw new Error('Conversa não encontrada.')
      if (!arquivo.type.startsWith('image/')) throw new Error('Pelo chat do suporte dá para mandar só imagem (print ou foto).')
      const caminho = await enviarAnexo(sessao, c, arquivo)
      await mandarMensagem(sessao, id, { texto: legenda ?? '', anexo: caminho, autor: 'equipe', autorNome: nomeDaEquipe })
    },
    enviarModelo: () => Promise.reject(new Error('O suporte não usa modelos aprovados.')),
    async nota(id, texto) { return paraBalao(await mandarMensagem(sessao, id, { texto, autor: 'equipe', interna: true, autorNome: nomeDaEquipe })) },
    async ler(id) { await atualizarConversa(sessao, id, { nao_lidas_equipe: 0 }) },
    async mudarContato(id, campos) {
      const c: Record<string, unknown> = {}
      if ('responsavel' in campos) { c.responsavel = campos.responsavel ?? null; c.responsavel_nome = campos.responsavel ? nomesDaEquipe.get(campos.responsavel) ?? null : null }
      if (campos.situacao) Object.assign(c, campos.situacao === 'resolvida' ? { status: 'resolvida' } : { status: 'aberta', aguardando_desde: new Date().toISOString() })
      if (campos.etiquetas) c.etiquetas = [...new Set(campos.etiquetas.map(idDaEtiqueta).filter(Boolean))].sort()
      if (campos.fixada !== undefined) c.fixada_em = campos.fixada ? new Date().toISOString() : null
      if (campos.naoLidas !== undefined) c.nao_lidas_equipe = campos.naoLidas
      if (Object.keys(c).length) await atualizarConversa(sessao, id, c)
    },
    reagir: async () => undefined,
    novo: () => Promise.reject(new Error('No suporte quem começa a conversa é o cliente.')),
    async respostas() {
      // as respostas do suporte não têm atalho: ele sai do título ("Pedir print" → /pedir-print)
      const l = await respostasProntas(sessao, marca).catch(() => [])
      return l.map((r) => ({ id: r.id, titulo: r.titulo, texto: r.texto, atalho: idDaEtiqueta(r.titulo).slice(0, 20) }))
    },
    salvarResposta: (r) => salvarResposta(sessao, marca, { id: r.id, titulo: r.titulo, texto: r.texto }),
    apagarResposta: (id) => apagarResposta(sessao, id),
    modelos: async () => [],
    ficha: async () => ({ cliente: null, lead: null }),
    async arquivos(id) {
      const l = baloes.get(id) ?? await baloesDe(id)
      const fora = l.filter((m) => m.direcao !== 'nota')
      return {
        midias: fora.filter((m) => m.tipo === 'imagem'), docs: [],
        links: fora.filter((m) => /https?:\/\//i.test(m.texto ?? '')),
        notas: l.filter((m) => m.direcao === 'nota'), favoritas: [],
      }
    },
    buscarPessoas: async () => [],
    async buscarMensagens(q) {
      const t = q.replace(/[*,()]/g, ' ').trim()
      if (t.length < 3) return []
      const l = await fetch(`${SUPABASE.url}/rest/v1/suporte_mensagens?marca=eq.${marca}&texto=ilike.*${encodeURIComponent(t)}*&order=criada_em.desc&limit=30&select=id,conversa_id,texto,autor,interna,criada_em`, { headers: cabeca })
        .then((r) => (r.ok ? r.json() : [])).catch(() => []) as any[]
      return (l ?? []).map((m) => ({ id: m.id, contatoId: m.conversa_id, texto: m.texto ?? '', direcao: m.autor === 'cliente' ? 'entrada' : m.interna ? 'nota' : 'saida', criadoEm: m.criada_em }))
    },
    favoritar: async () => undefined,
    async todasMensagens(id) { return baloes.get(id) ?? baloesDe(id) },
    async equipe() {
      await primeiraCarga
      const l = await banco.equipe().catch(() => [])
      const todos = new Map(l.map((p) => [p.id, p.nome]))
      for (const [id, nome] of nomesDaEquipe) if (!todos.has(id)) todos.set(id, nome)
      for (const [id, nome] of todos) nomesDaEquipe.set(id, nome)
      return [...todos].map(([id, nome]) => ({ id, nome }))
    },
    parceiros: async () => [],
    abrirArquivo(m) { return m.caminho ? abrirAnexo(sessao, m.caminho) : Promise.reject(new Error('arquivo')) },
    async fotoDoContato(id) { const c = conversas.get(id); return (c && pessoas.get(c.userId)?.foto) || null },
    async fichaCompleta(id): Promise<FichaDoContato> {
      const c = conversas.get(id)
      if (!c) return { ficha: null, fotoWhatsapp: null, talvez: [] }
      const r = await fetch(`${SUPABASE.url}/rest/v1/rpc/teeds_ficha_do_membro`, { method: 'POST', headers: cabeca, body: JSON.stringify({ p_marca: marca, p_user: c.userId }) })
      if (!r.ok) throw new Error(`ficha ${r.status}`)
      const ficha = await r.json()
      return { ficha: ficha && typeof ficha === 'object' && 'pessoa' in ficha ? ficha : null, fotoWhatsapp: pessoas.get(c.userId)?.foto ?? null, talvez: [] }
    },
    acompanhar(aoMudar, aoEstado) {
      // a caixa aberta bate o ponto: o cliente vê "equipe online" no chat dele (como a tela antiga)
      void baterPonto(sessao, marca)
      const ponto = setInterval(() => void baterPonto(sessao, marca), 60_000)
      const canal = assinarMudancas({
        token: sessao.token, canal: `suporte-central-${marca}`,
        tabelas: [{ tabela: 'suporte_conversas', filtro: `marca=eq.${marca}` }, { tabela: 'suporte_mensagens', filtro: `marca=eq.${marca}`, evento: 'INSERT' }],
        aoEstado: (e) => aoEstado?.(e === 'ao-vivo'),
        aoMudar: (m) => {
          if (m.tabela === 'suporte_conversas') {
            if (m.tipo === 'DELETE' || !m.linha) return
            const c = paraConversa(m.linha)
            const antes = conversas.get(c.id)
            guardar(c)
            void buscarPessoas([c.userId]).then(() => aoMudar({ tipo: 'contato', item: contato(c) }))
            // o cliente leu: os tiques ficam azuis
            const l = baloes.get(c.id)
            if (l && antes && antes.naoLidasCliente !== c.naoLidasCliente) {
              const nova = comLeitura(l, c.naoLidasCliente)
              baloes.set(c.id, nova)
              nova.forEach((x, i) => { if (x.status !== l[i]?.status) aoMudar({ tipo: 'mensagem', item: x, nova: false }) })
            }
            return
          }
          const msg = paraMensagem(m.linha)
          if (msg.autorId && msg.autorNome && msg.autor === 'equipe') nomesDaEquipe.set(msg.autorId, msg.autorNome)
          let b = paraBalao(msg)
          const l = baloes.get(msg.conversaId)
          if (l && !l.some((x) => x.id === b.id)) {
            const nova = comLeitura([...l, b], conversas.get(msg.conversaId)?.naoLidasCliente ?? 0)
            baloes.set(msg.conversaId, nova)
            b = nova[nova.length - 1]
          }
          aoMudar({ tipo: 'mensagem', item: b, nova: true })
        },
      })
      return () => { clearInterval(ponto); canal.fechar() }
    },
  }
  return api
}
