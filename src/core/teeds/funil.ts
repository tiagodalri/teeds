/**
 * Editor de funis (Administração > Funil), 30/11/2026.
 *
 * Pedido do Tiago: "mapa mental editável... como se fosse um Miro / n8n: ligar as
 * coisas uma na outra, clicar numa etapa e abrir o mockup da página, da mensagem
 * do WhatsApp, do e-mail". Um funil é um quadro com blocos e setas; cada bloco tem
 * o tipo, a situação (já existe, parte pronta, a construir, a decidir), o conteúdo
 * que o mockup desenha e, quando houver, a fonte do número real (Meta ou banco).
 *
 * Fase 1 (esta): desenhar, editar, ver e medir. Os blocos de WhatsApp e e-mail
 * guardam o texto e o momento do envio, mas NÃO disparam nada: disparo de verdade
 * é a fase 2, só com o OK do Tiago (manda mensagem para cliente real).
 *
 * A tela fala com `FunilApi`: o site usa o banco (`funilDoBanco`); o laboratório
 * usa dados em memória.
 */
import type { Anuncio } from './anuncios'
import { SUPABASE } from './config'
import type { SessaoTeeds } from './conta'
import { assinarMudancas } from './realtime'
import { MARCA } from '../../marca'

export type TipoBloco = 'etapa' | 'anuncio' | 'pagina' | 'formulario' | 'agenda' | 'whatsapp' | 'email' | 'aula' | 'oferta' | 'checkout' | 'espera' | 'condicao' | 'acao' | 'nota'
export type Situacao = 'existe' | 'parte' | 'construir' | 'decidir'

/** De onde vem o número do bloco. `manual` = digitado; o resto é lido no período escolhido. */
export type FonteDaMetrica =
  | 'manual'
  | 'meta_gasto' | 'meta_impressoes' | 'meta_cliques' | 'meta_cadastros'
  | 'cadastros' | 'cadastros_anuncio' | 'contas' | 'live' | 'liberados'
  | 'quiz_chegaram' | 'quiz_comecaram' | 'quiz_aprovados' | 'vsl_assistiram' | 'vsl_metade' | 'vsl_botao' | 'quiz_concluiram'
  | 'wpp_conversas' | 'wpp_etapa2' | 'wpp_lembrete_2h' | 'wpp_lembrete_20h' | 'wpp_prints' | 'wpp_prints_ok' | 'wpp_email' | 'wpp_liberados' | 'wpp_etapa3'
  | 'wpp_msgs_recebidas' | 'wpp_msgs_enviadas' | 'wpp_msgs_equipe' | 'wpp_com_anuncio'
  | 'wpp_depositos_usd' | 'wpp_depositantes' | 'wpp_ativados'
  | 'wpp_markup_usd' | 'wpp_markup_clientes'
export interface Metrica { fonte: FonteDaMetrica; parceiro?: string; valor?: number; rotulo?: string }

export interface Bloco {
  id: string
  mapaId: string
  tipo: TipoBloco
  titulo: string
  subtitulo: string
  situacao: Situacao
  x: number
  y: number
  largura: number | null
  altura: number | null
  conteudo: Record<string, unknown>
  metrica: Metrica | null
  atualizadoEm: string
}
export interface Ligacao { id: string; mapaId: string; de: string; para: string; rotulo: string }
/** `fonte` (04/12/2026): a fonte de tráfego em que o funil se baseia (instagram, tiktok, google…), ver funil/fontes.ts. */
/** `metricasDesde` (08/12/2026): os números do funil só contam a partir deste dia (AAAA-MM-DD), para começar do zero com campanhas novas. */
export interface Mapa { id: string; nome: string; descricao: string; parceiro: string | null; fonte: string; atualizadoEm: string; metricasDesde?: string | null }

export type MudancaDoFunil =
  | { tipo: 'bloco'; acao: 'salvou'; item: Bloco } | { tipo: 'bloco'; acao: 'apagou'; id: string }
  | { tipo: 'ligacao'; acao: 'salvou'; item: Ligacao } | { tipo: 'ligacao'; acao: 'apagou'; id: string }
  | { tipo: 'mapa'; acao: 'salvou'; item: Mapa } | { tipo: 'mapa'; acao: 'apagou'; id: string }

export type NovoBloco = Omit<Bloco, 'id' | 'mapaId' | 'atualizadoEm'> & { id?: string }

/** Os números do período, na forma que os blocos leem. */
export type Numeros = Partial<Record<Exclude<FonteDaMetrica, 'manual'>, number>>

/** 01/12/2026: o "pixel" de cada página (rastreio próprio, teeds_funil_paginas): pessoas únicas por evento. */
export interface NumerosDaPagina {
  pessoas: number; visitas: number; r25: number; r50: number; r75: number; r100: number; cliques: number; t30: number; t60: number
  form_comecou: number; form_enviou: number; cadastros: number; video_play: number; v25: number; v50: number; v75: number; v95: number; v100: number
  escolheu_plano: number; checkout: number
}
/** 08/12/2026: os e-mails enviados (emails_enviados + eventos do Resend), um item por tipo de e-mail. */
export interface TipoDeEmail { tipo: string; enviados: number; entregues: number; abertos: number; clicaram: number; voltaram: number; primeiro: string; ultimo: string }
export interface EmailsDoFunil { desde: string | null; tipos: TipoDeEmail[] }
export interface PessoaDoEmail { nome: string | null; para: string; parceiro: string | null; enviado_em: string; entregue_em: string | null; aberto_em: string | null; clicado_em: string | null; voltou: boolean }
/** O tipo do e-mail como o banco agrupa, para casar com o assunto dos cartões ({nome} no lugar do nome). */
export const normalizarAssunto = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

/** Os números detalhados do quadro: páginas e mensagens (nosso rastreio), anúncios e pixel (Meta). */
export interface AnuncioDoFunil {
  id: string; nome: string; m: Record<string, number>; bruto?: Anuncio
  status: string; noAr: boolean; conjuntoId: string; conjunto: string; orcDia: number; campanha: string
  /** 22/12/2026: o conjunto otimiza para Compra; o resultado dele é o 1º depósito (m.compras) */
  compra: boolean
}

export interface DetalhesDoFunil {
  paginas: Record<string, NumerosDaPagina>
  /** utm_content da mensagem -> pessoas que chegaram pelo link dela */
  mensagens: Record<string, number>
  /** `bruto` = o anúncio inteiro como a aba Anúncios usa (para a prévia da própria Meta no painel do cartão).
   *  11/12/2026: a situação na Meta (status = effective_status), `noAr` (ligado, entregando ou não; reprovado só
   *  com o conjunto ligado) e o conjunto com o orçamento por dia, para o Funil mostrar tudo o que está no ar. */
  anuncios: Array<AnuncioDoFunil>
  /** quando a Meta foi lida (a ponte grava de 30 em 30 min; com a chave, na hora) */
  metaEm?: string | null
  pixel: Array<{ nome: string; total: number }>
  em: string
}

/** 04/12/2026: a retenção de uma VSL. curva[s] = pessoas únicas que chegaram ao segundo s. */
export interface VideoRetencao {
  video: string; duracao: number; etapa: number | null; pessoas: number; plays: number; com_som: number; botao: number; clicou: number
  media_seg: number; media_tocado: number; primeira: string; ultima: string
  curva: number[]; curva_som: number[]; curva_celular: number[]; curva_computador: number[]
  por_aparelho: Array<{ nome: string; pessoas: number; media_seg: number; botao: number; clicou: number }> | null
  por_origem: Array<{ canal: string; conteudo: string; pessoas: number; media_seg: number; botao: number; clicou: number }> | null
  por_dia: Array<{ dia: string; pessoas: number; media_seg: number }> | null
}
/** Os marcos antigos (desde 17/11) por etapa do quiz: pessoas que chegaram a 0/25/50/75/100% e ao botão. */
export interface FaixasDaVsl { p0: number; p25: number; p50: number; p75: number; p100: number; som: number; botao: number }
export interface RetencaoDaVsl {
  videos: VideoRetencao[]
  faixas: Record<string, FaixasDaVsl>
  /** Quantos chegaram a cada vídeo (pela etapa: 9, 12, 15), contado só desde o 1º play gravado: a base da taxa de play. */
  chegaram: Record<string, number>
  desde: string | null
}

/**
 * 16/12/2026 (Tiago: "um cardzinho depois do de depósito com o markup gerado por esse funil... filtrar por campanha"):
 * o markup dos clientes que entraram pelo WhatsApp no período, contado só depois que chegaram (teeds_funil_markup).
 */
export interface MarkupPorCampanha { campanhaId: string | null; campanha: string | null; leads: number; contas: number; ativados: number; depositosUsd: number; markupUsd: number; clientes: number; operacoes: number }
export interface MarkupDoFunil { total: number; clientes: number; operacoes: number; porCampanha: MarkupPorCampanha[] }
export interface ClienteDoMarkup { nome: string | null; email: string | null; telefone: string; numero?: string | null; codigo?: string | null; campanha: string | null; conjunto: string | null; anuncio: string | null; entrouEm: string; ativadoEm: string | null; depositoUsd: number | null; markupUsd: number; operacoes: number; ultimaOperacao: string | null }
/** Uma campanha da Meta do parceiro, com o que gastou no período (o filtro "Campanha" do topo). */
export interface CampanhaDoFunil { id: string; nome: string; gasto: number; impressoes: number; cliquesLink: number; ligada: boolean }

/**
 * 10/12/2026: quem está no funil NESTE momento (teeds_funil_agora, lido a cada 10 s): pessoas por página
 * (sinal de presença das páginas), no quiz, na VSL (e quem está com o vídeo tocando, com o segundo),
 * conversando no WhatsApp nos últimos 5 min e online na plataforma.
 */
export interface AgoraDoFunil {
  em: string
  paginas: Record<string, number>
  quiz: number; vsl: number; vsl_tocando: number
  vsl_pessoas: Array<{ seg: number; dur: number; video: string }>
  wpp_conversa: number; wpp_ativacao: number; wpp_liberado: number
  plataforma: number
}

/**
 * 09/12/2026: um anexo (print ou PDF) que um lead mandou no atendimento do WhatsApp para provar o depósito,
 * com o que a I.A. leu e, quando é ele que vale como depósito do lead, o valor que entra na soma.
 */
export interface ComprovanteDoFunil {
  id: string; telefone: string; numero?: string | null; codigo?: string | null; nome: string | null; nomeWhatsapp: string | null; email: string | null; userId: string | null
  campanha: string | null; conjunto: string | null; anuncio: string | null
  recebidoEm: string; caminho: string | null; mime: string | null; bytes: number | null
  situacao: 'aprovado' | 'duvida' | 'recusado' | null
  ia: { tipo: string | null; valor: number | null; moeda: string | null; motivo: string | null; descricao: string | null; contaDemo: boolean | null }
  /** este é o comprovante que prova o depósito marcado no lead */
  doDeposito: boolean
  ativadoEm: string | null; contaNova: boolean | null
  deposito: null | {
    conta: boolean; valor: number | null; moeda: string | null; usd: number | null; cotacao: number | null; tipo: string | null
    em: string | null; nota: string | null; lidoValor: number | null; lidoMoeda: string | null; revisadoEm: string | null; revisadoPor: string | null
  }
}
export type AcaoNoComprovante = 'desconsiderar' | 'contar' | 'corrigir'

/** 09/12/2026: os passos do funil de quiz + WhatsApp por onde uma pessoa passa (a janela Pessoas do funil). */
export type PassoDaPessoa = 'chegou' | 'comecou' | 'aprovado' | 'vsl' | 'botao' | 'clicou' | 'conversa' | 'conta' | 'print' | 'print_ok' | 'acesso' | 'boasvindas'
  // o funil de cadastro (webinário do Naor): quem deixou os dados e até onde foi
  | 'cadastro' | 'questionario' | 'contaGf' | 'aula' | 'liberado'
/** Qual lista de pessoas o funil tem: quiz + WhatsApp (Victor) ou cadastro (Naor). */
export type TipoDeFunilDePessoas = 'quiz' | 'cadastro'
/** Uma pessoa do funil: visitante do quiz e/ou lead do WhatsApp, com a hora de cada passo (teeds_funil_pessoas). */
export interface PessoaDoFunil {
  chave: string; visitante: string | null; telefone: string | null
  /** 21/12/2026: o número de verdade e o código de quem o WhatsApp mostrou sem número (ver components/funil/numeroDoLead.ts) */
  numero?: string | null; codigo?: string | null
  nome: string | null; nomeWhatsapp: string | null; email: string | null; userId: string | null
  anuncio: string | null; anuncioNome: string | null; conjunto: string | null; campanha: string | null
  dispositivo: string | null; navegador: string | null; visitas: number | null
  t: Partial<Record<PassoDaPessoa | 'email', string>>
  vslPct: number | null; deposito: number | null
  msgsRecebidas: number | null; msgsEnviadas: number | null; msgsEquipe: number | null
  ultimaEm: string | null
  /** só no funil de cadastro: de onde o lead veio e o perfil dele */
  origem?: string | null; meio?: string | null; pagina?: string | null; temperatura?: string | null; pontos?: number | null
  exCliente?: boolean | null; produtos?: string[]; plano?: string | null; vistoEm?: string | null; acessos?: number | null; notificacoes?: boolean
}
export interface DetalheDaPessoa {
  respostas: Array<{ etapa: number; pergunta: string; resposta: string }>
  primeiraMsg: string | null
  comprovantes: Array<{ id: string; caminho: string | null; mime: string | null; situacao: string | null; recebidoEm: string | null }>
  visitas: number | null; primeiraVisitaEm: string | null; lembrete2h: string | null; lembrete20h: string | null
}

export interface FunilApi {
  listarMapas: () => Promise<Mapa[]>
  criarMapa: (nome: string, parceiro: string | null, fonte?: string) => Promise<Mapa>
  renomearMapa: (id: string, nome: string) => Promise<Mapa>
  /** 04/12/2026: muda a fonte de tráfego do funil (o seletor de fontes). */
  mudarFonte: (id: string, fonte: string) => Promise<Mapa>
  /** 04/12/2026: quantas etapas e cartões tem cada funil (o cartão que aparece com o mouse no seletor). */
  contarBlocos?: () => Promise<Record<string, { etapas: number; cartoes: number }>>
  apagarMapa: (id: string) => Promise<void>
  carregar: (mapaId: string) => Promise<{ blocos: Bloco[]; ligacoes: Ligacao[] }>
  criarBloco: (mapaId: string, b: NovoBloco) => Promise<Bloco>
  /** Vários de uma vez (o modelo pronto e o duplicar): os ids vêm do próprio pedido. */
  criarBlocos: (mapaId: string, b: NovoBloco[]) => Promise<Bloco[]>
  alterarBloco: (id: string, campos: Partial<NovoBloco>) => Promise<Bloco>
  apagarBloco: (id: string) => Promise<void>
  ligar: (mapaId: string, de: string, para: string, rotulo?: string) => Promise<Ligacao>
  criarLigacoes: (mapaId: string, l: Array<{ de: string; para: string; rotulo?: string }>) => Promise<Ligacao[]>
  alterarLigacao: (id: string, rotulo: string) => Promise<Ligacao>
  desligar: (id: string) => Promise<void>
  /** `campanha` (16/12/2026): só os números de uma campanha da Meta (quiz, WhatsApp, depósitos, markup e o gasto dela). */
  numeros: (parceiro: string, de: string, ate: string, campanha?: string | null) => Promise<Numeros>
  /** 16/12/2026: o markup do funil por campanha (`campanha` '-' = sem campanha) e os clientes por trás dele. */
  markup?: (parceiro: string, de: string, ate: string, campanha?: string | null) => Promise<MarkupDoFunil>
  markupClientes?: (parceiro: string, de: string, ate: string, campanha?: string | null) => Promise<ClienteDoMarkup[]>
  /** As campanhas da Meta do parceiro no período, para o filtro. */
  campanhas?: (parceiro: string, de: string, ate: string) => Promise<CampanhaDoFunil[]>
  /** Os números detalhados de cada cartão (a cada 5 min; a Meta guarda 5 min no servidor). */
  detalhes?: (parceiro: string, de: string, ate: string) => Promise<DetalhesDoFunil>
  /** 04/12/2026: a retenção das VSLs da /<parceiro>/trafego, segundo a segundo (teeds_vsl_retencao). */
  retencao?: (parceiro: string, de: string, ate: string) => Promise<RetencaoDaVsl>
  /** 08/12/2026: os e-mails enviados por tipo (parceiro null = todos) e quem recebeu cada tipo. */
  emails?: (parceiro: string | null, de: string, ate: string) => Promise<EmailsDoFunil>
  /** 10/12/2026: o "agora" do quadro (quem está em cada página/etapa neste momento). */
  agora?: (parceiro: string | null) => Promise<AgoraDoFunil>
  pessoasDoEmail?: (parceiro: string | null, tipo: string, de: string, ate: string) => Promise<PessoaDoEmail[]>
  /** 09/12/2026: os anexos de depósito do WhatsApp (janela que abre no número "em depósitos" da etapa). */
  comprovantes?: (parceiro: string, de: string, ate: string) => Promise<ComprovanteDoFunil[]>
  /** Endereço temporário (1 h) do arquivo guardado, para mostrar a imagem ou o PDF. */
  arquivoDoComprovante?: (caminho: string) => Promise<string>
  /** A revisão humana: tirar da soma, voltar a contar ou corrigir o valor. */
  revisarComprovante?: (id: string, acao: AcaoNoComprovante, dados?: { valor?: number; moeda?: 'USD' | 'BRL'; nota?: string }) => Promise<void>
  /** 09/12/2026: as pessoas por trás dos números do funil de quiz + WhatsApp, e o detalhe de uma delas. */
  pessoas?: (parceiro: string, de: string, ate: string, tipo?: TipoDeFunilDePessoas) => Promise<PessoaDoFunil[]>
  pessoa?: (parceiro: string, visitante: string | null, telefone: string | null) => Promise<DetalheDaPessoa>
  /** A sessão de quem está olhando: o painel do anúncio pede a prévia da própria Meta com ela. */
  sessao?: SessaoTeeds
  /** Ao vivo: o que outra pessoa muda chega aqui. Devolve a função que fecha. */
  ouvir: (mapaId: string, aoMudar: (m: MudancaDoFunil) => void) => () => void
}

const doBloco = (r: any): Bloco => ({
  id: r.id, mapaId: r.mapa_id, tipo: r.tipo, titulo: r.titulo ?? '', subtitulo: r.subtitulo ?? '', situacao: r.situacao ?? 'construir',
  x: Number(r.x) || 0, y: Number(r.y) || 0, largura: r.largura == null ? null : Number(r.largura), altura: r.altura == null ? null : Number(r.altura),
  conteudo: r.conteudo && typeof r.conteudo === 'object' ? r.conteudo : {}, metrica: r.metrica ?? null, atualizadoEm: r.atualizado_em ?? '',
})
const paraBloco = (b: Partial<NovoBloco>) => {
  const o: Record<string, unknown> = {}
  if (b.id !== undefined) o.id = b.id
  if (b.tipo !== undefined) o.tipo = b.tipo
  if (b.titulo !== undefined) o.titulo = b.titulo.slice(0, 200)
  if (b.subtitulo !== undefined) o.subtitulo = b.subtitulo.slice(0, 300)
  if (b.situacao !== undefined) o.situacao = b.situacao
  if (b.x !== undefined) o.x = Math.round(b.x)
  if (b.y !== undefined) o.y = Math.round(b.y)
  if (b.largura !== undefined) o.largura = b.largura
  if (b.altura !== undefined) o.altura = b.altura
  if (b.conteudo !== undefined) o.conteudo = b.conteudo
  if (b.metrica !== undefined) o.metrica = b.metrica
  return o
}
const daLigacao = (r: any): Ligacao => ({ id: r.id, mapaId: r.mapa_id, de: r.de, para: r.para, rotulo: r.rotulo ?? '' })
const doMapa = (r: any): Mapa => ({ id: r.id, nome: r.nome, descricao: r.descricao ?? '', parceiro: r.parceiro ?? null, fonte: r.fonte ?? 'instagram', atualizadoEm: r.atualizado_em ?? '', metricasDesde: r.metricas_desde ?? null })

export function funilDoBanco(sessao: SessaoTeeds, marca: string = MARCA.id): FunilApi {
  const rest = async <T>(caminho: string, init: RequestInit = {}): Promise<T> => {
    const r = await fetch(`${SUPABASE.url}/rest/v1${caminho}`, {
      ...init,
      headers: { apikey: SUPABASE.anonKey, Authorization: `Bearer ${sessao.token}`, 'Content-Type': 'application/json', ...(init.headers as Record<string, string> ?? {}) },
    })
    if (!r.ok) {
      const c = await r.json().catch(() => ({}))
      throw new Error(String(c?.message || `Não consegui salvar agora (${r.status}). Tente de novo.`))
    }
    return r.status === 204 ? (undefined as T) : ((await r.json().catch(() => undefined)) as T)
  }
  const rpc = <T>(nome: string, corpo: unknown) => rest<T>(`/rpc/${nome}`, { method: 'POST', body: JSON.stringify(corpo) })
  // 16/12/2026: o painel da Meta (campanhas com gasto) guardado 2 min: o filtro de campanha relê os números a cada 30 s
  const painelGuardado = new Map<string, { em: number; p: Promise<any> }>()
  const painelDaMeta = (parceiro: string, de: string, ate: string): Promise<any> => {
    const chave = `${parceiro}|${de}|${ate}`, g = painelGuardado.get(chave)
    if (g && Date.now() - g.em < 120_000) return g.p
    const p = fetch(`${SUPABASE.url}/functions/v1/meta-ads`, {
      method: 'POST', headers: { apikey: SUPABASE.anonKey, Authorization: `Bearer ${sessao.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ marca, acao: 'painel', parceiro, de, ate }),
    }).then((x) => x.json()).catch(() => null)
    painelGuardado.set(chave, { em: Date.now(), p })
    return p
  }
  const devolver = { Prefer: 'return=representation' }
  const um = <T>(l: T[] | undefined) => {
    if (!l || !l.length) throw new Error('Não encontrei esse item. Ele pode ter sido apagado por outra pessoa.')
    return l[0]
  }
  return {
    sessao,
    async listarMapas() { return ((await rest<any[]>(`/funil_mapas?marca=eq.${marca}&select=*&order=criado_em.asc`)) ?? []).map(doMapa) },
    async criarMapa(nome, parceiro, fonte) { return doMapa(um(await rest<any[]>('/funil_mapas', { method: 'POST', headers: devolver, body: JSON.stringify({ nome, parceiro, marca, ...(fonte ? { fonte } : {}) }) }))) },
    async mudarFonte(id, fonte) { return doMapa(um(await rest<any[]>(`/funil_mapas?id=eq.${id}`, { method: 'PATCH', headers: devolver, body: JSON.stringify({ fonte }) }))) },
    async contarBlocos() {
      const r: Record<string, { etapas: number; cartoes: number }> = {}
      for (const b of (await rest<any[]>(`/funil_blocos?marca=eq.${marca}&select=mapa_id,tipo`)) ?? []) {
        const c = (r[b.mapa_id] ??= { etapas: 0, cartoes: 0 })
        if (b.tipo === 'etapa') c.etapas++; else if (b.tipo !== 'nota') c.cartoes++
      }
      return r
    },
    async renomearMapa(id, nome) { return doMapa(um(await rest<any[]>(`/funil_mapas?id=eq.${id}`, { method: 'PATCH', headers: devolver, body: JSON.stringify({ nome }) }))) },
    async apagarMapa(id) { await rest(`/funil_mapas?id=eq.${id}`, { method: 'DELETE' }) },
    async carregar(mapaId) {
      const [b, l] = await Promise.all([
        rest<any[]>(`/funil_blocos?mapa_id=eq.${mapaId}&select=*`),
        rest<any[]>(`/funil_ligacoes?mapa_id=eq.${mapaId}&select=*`),
      ])
      return { blocos: (b ?? []).map(doBloco), ligacoes: (l ?? []).map(daLigacao) }
    },
    async criarBloco(mapaId, b) { return doBloco(um(await rest<any[]>('/funil_blocos', { method: 'POST', headers: devolver, body: JSON.stringify({ ...paraBloco(b), mapa_id: mapaId, marca }) }))) },
    async criarBlocos(mapaId, lista) {
      if (!lista.length) return []
      return ((await rest<any[]>('/funil_blocos', { method: 'POST', headers: devolver, body: JSON.stringify(lista.map((b) => ({ ...paraBloco(b), mapa_id: mapaId, marca }))) })) ?? []).map(doBloco)
    },
    async alterarBloco(id, campos) { return doBloco(um(await rest<any[]>(`/funil_blocos?id=eq.${id}`, { method: 'PATCH', headers: devolver, body: JSON.stringify(paraBloco(campos)) }))) },
    async apagarBloco(id) { await rest(`/funil_blocos?id=eq.${id}`, { method: 'DELETE' }) },
    async ligar(mapaId, de, para, rotulo = '') { return daLigacao(um(await rest<any[]>('/funil_ligacoes', { method: 'POST', headers: devolver, body: JSON.stringify({ mapa_id: mapaId, marca, de, para, rotulo }) }))) },
    async criarLigacoes(mapaId, lista) {
      if (!lista.length) return []
      return ((await rest<any[]>('/funil_ligacoes', { method: 'POST', headers: devolver, body: JSON.stringify(lista.map((l) => ({ mapa_id: mapaId, marca, de: l.de, para: l.para, rotulo: l.rotulo ?? '' }))) })) ?? []).map(daLigacao)
    },
    async alterarLigacao(id, rotulo) { return daLigacao(um(await rest<any[]>(`/funil_ligacoes?id=eq.${id}`, { method: 'PATCH', headers: devolver, body: JSON.stringify({ rotulo: rotulo.slice(0, 80) }) }))) },
    async desligar(id) { await rest(`/funil_ligacoes?id=eq.${id}`, { method: 'DELETE' }) },
    async numeros(parceiro, de, ate, campanha) {
      const n: Numeros = {}
      // 16/12/2026: só uma campanha. Quiz, WhatsApp e depósitos pela marcação do anúncio; a Meta pelo painel da campanha.
      if (campanha) {
        const [c, mk, meta] = await Promise.all([
          rpc<any>('teeds_funil_campanha', { p_marca: marca, p_parceiro: parceiro, p_de: de, p_ate: ate, p_campanha: campanha }).catch(() => null),
          rpc<any>('teeds_funil_markup', { p_marca: marca, p_parceiro: parceiro, p_de: de, p_ate: ate, p_campanha: campanha }).catch(() => null),
          painelDaMeta(parceiro, de, ate),
        ])
        if (c) for (const k of [...FONTES_DO_QUIZ, ...FONTES_DO_WHATSAPP, ...FONTES_DOS_DEPOSITOS]) if (c[k] != null) n[k] = Number(c[k]) || 0
        if (mk) for (const k of FONTES_DO_MARKUP) if (mk[k] != null) n[k] = Number(mk[k]) || 0
        const cm = Array.isArray(meta?.campanhas) ? meta.campanhas.find((x: any) => String(x.id) === campanha) : null
        if (meta) {
          n.meta_gasto = Number(cm?.m?.gasto) || 0
          n.meta_impressoes = Number(cm?.m?.impressoes) || 0
          n.meta_cliques = Number(cm?.m?.cliquesLink) || 0
          n.meta_cadastros = Number(cm?.m?.cadastros) || 0
        }
        return n
      }
      const markupP = rpc<any>('teeds_funil_markup', { p_marca: marca, p_parceiro: parceiro, p_de: de, p_ate: ate }).catch(() => null)
      // o caminho dos cadastros (banco): cadastros, contas, live, liberados; e só os que vieram de anúncio
      const quizP = rpc<any>('teeds_funil_quiz', { p_marca: marca, p_parceiro: parceiro, p_de: de, p_ate: ate }).catch(() => null)
      const depositosP = rpc<any>('teeds_funil_depositos', { p_marca: marca, p_parceiro: parceiro, p_de: de, p_ate: ate }).catch(() => null)
      const f = await rpc<any>('teeds_meta_funil', { p_marca: marca, p_parceiro: parceiro, p_de: de, p_ate: ate }).catch(() => null)
      if (f?.total) {
        n.cadastros = Number(f.total.cadastros) || 0
        n.contas = Number(f.total.contas) || 0
        n.live = Number(f.total.live) || 0
        n.liberados = Number(f.total.liberados) || 0
      }
      if (f?.anuncio) n.cadastros_anuncio = Number(f.anuncio.cadastros) || 0
      // 03/12/2026: o quiz da /<parceiro>/trafego (teeds_funil_quiz): pessoas únicas por passo, sem robô
      const q = await quizP
      if (q) for (const k of FONTES_DO_QUIZ) if (q[k] != null) n[k] = Number(q[k]) || 0
      // 08/12/2026: o WhatsApp (marcos do NicoChat em wpp_funil + o atendimento): conversas, etapas, prints, mensagens
      const w = await rpc<any>('teeds_funil_whatsapp', { p_marca: marca, p_parceiro: parceiro, p_de: de, p_ate: ate }).catch(() => null)
      if (w) for (const k of FONTES_DO_WHATSAPP) if (w[k] != null) n[k] = Number(w[k]) || 0
      // 09/12/2026: o que os prints aprovados mostram de depósito, em dólar (marcação de cada lead, wpp_marcacoes)
      const dep = await depositosP
      if (dep) for (const k of FONTES_DOS_DEPOSITOS) if (dep[k] != null) n[k] = Number(dep[k]) || 0
      // 16/12/2026: o markup que os clientes do WhatsApp geraram depois de chegar
      const mk = await markupP
      if (mk) for (const k of FONTES_DO_MARKUP) if (mk[k] != null) n[k] = Number(mk[k]) || 0
      // a Meta (mesma função da aba Anúncios; sem chave, os números da Meta ficam em branco)
      const r = await fetch(`${SUPABASE.url}/functions/v1/meta-ads`, {
        method: 'POST', headers: { apikey: SUPABASE.anonKey, Authorization: `Bearer ${sessao.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ marca, acao: 'resumo', parceiro, de, ate }),
      }).then((x) => x.json()).catch(() => null)
      const t = r?.total
      if (t) {
        n.meta_gasto = Number(t.gasto) || 0
        n.meta_impressoes = Number(t.impressoes) || 0
        n.meta_cliques = Number(t.cliquesLink) || 0
        n.meta_cadastros = Number(t.cadastros) || 0
      }
      return n
    },
    async emails(parceiro, de, ate) {
      const r = await rpc<any>('teeds_funil_emails', { p_marca: marca, p_parceiro: parceiro, p_de: de, p_ate: ate })
      const n = (x: unknown) => Number(x) || 0
      return { desde: r?.desde ?? null, tipos: (Array.isArray(r?.tipos) ? r.tipos : []).map((t: any) => ({ tipo: String(t.tipo ?? ''), enviados: n(t.enviados), entregues: n(t.entregues), abertos: n(t.abertos), clicaram: n(t.clicaram), voltaram: n(t.voltaram), primeiro: String(t.primeiro ?? ''), ultimo: String(t.ultimo ?? '') })) }
    },
    async pessoasDoEmail(parceiro, tipo, de, ate) {
      const r = await rpc<any>('teeds_funil_emails_pessoas', { p_marca: marca, p_parceiro: parceiro, p_tipo: tipo, p_de: de, p_ate: ate })
      return Array.isArray(r) ? r as PessoaDoEmail[] : []
    },
    async comprovantes(parceiro, de, ate) {
      const r = await rpc<any[]>('teeds_funil_comprovantes', { p_marca: marca, p_parceiro: parceiro, p_de: de, p_ate: ate })
      const num = (v: unknown) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v))
      return (Array.isArray(r) ? r : []).map((x): ComprovanteDoFunil => ({
        id: String(x.id), telefone: String(x.telefone ?? ''), numero: x.numero ?? null, codigo: x.codigo ?? null, nome: x.nome ?? null, nomeWhatsapp: x.nome_whatsapp ?? null, email: x.email ?? null, userId: x.user_id ?? null,
        campanha: x.campanha ?? null, conjunto: x.conjunto ?? null, anuncio: x.anuncio ?? null,
        recebidoEm: String(x.recebido_em ?? ''), caminho: x.caminho ?? null, mime: x.mime ?? null, bytes: num(x.bytes),
        situacao: ['aprovado', 'duvida', 'recusado'].includes(x.situacao) ? x.situacao : null,
        ia: { tipo: x.ia?.tipo ?? null, valor: num(x.ia?.valor), moeda: x.ia?.moeda ?? null, motivo: x.ia?.motivo ?? null, descricao: x.ia?.descricao ?? null, contaDemo: x.ia?.conta_demo ?? null },
        doDeposito: x.do_deposito === true, ativadoEm: x.ativado_em ?? null, contaNova: x.conta_nova ?? null,
        deposito: x.deposito ? {
          conta: x.deposito.conta !== false, valor: num(x.deposito.valor), moeda: x.deposito.moeda ?? null, usd: num(x.deposito.usd), cotacao: num(x.deposito.cotacao), tipo: x.deposito.tipo ?? null,
          em: x.deposito.em ?? null, nota: x.deposito.nota ?? null, lidoValor: num(x.deposito.lido_valor), lidoMoeda: x.deposito.lido_moeda ?? null,
          revisadoEm: x.deposito.revisado_em ?? null, revisadoPor: x.deposito.revisado_por ?? null,
        } : null,
      }))
    },
    async arquivoDoComprovante(caminho) {
      const r = await fetch(`${SUPABASE.url}/storage/v1/object/sign/wpp-comprovantes/${caminho.split('/').map(encodeURIComponent).join('/')}`, {
        method: 'POST', headers: { apikey: SUPABASE.anonKey, Authorization: `Bearer ${sessao.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ expiresIn: 3600 }),
      })
      const d = await r.json().catch(() => null)
      const assinado = d?.signedURL ?? d?.signedUrl
      if (!r.ok || !assinado) throw new Error('Não consegui abrir o arquivo guardado.')
      return `${SUPABASE.url}/storage/v1${assinado}`
    },
    async revisarComprovante(id, acao, dados) {
      await rpc('teeds_funil_comprovante_revisar', { p_id: id, p_acao: acao, p_valor: dados?.valor ?? null, p_moeda: dados?.moeda ?? null, p_nota: dados?.nota ?? null })
    },
    async pessoas(parceiro, de, ate, tipo = 'quiz') {
      const r = await rpc<any[]>(tipo === 'cadastro' ? 'teeds_funil_pessoas_cadastro' : 'teeds_funil_pessoas', { p_marca: marca, p_parceiro: parceiro, p_de: de, p_ate: ate })
      const num = (v: unknown) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v))
      return (Array.isArray(r) ? r : []).map((x): PessoaDoFunil => ({
        chave: String(x.k ?? ''), visitante: x.vis ?? null, telefone: x.tel ?? null, numero: x.num ?? null, codigo: x.cod ?? null,
        nome: x.nome ?? null, nomeWhatsapp: x.nome_wpp ?? null, email: x.email ?? null, userId: x.uid ?? null,
        anuncio: x.an ?? null, anuncioNome: x.an_nome ?? null, conjunto: x.conj ?? null, campanha: x.camp ?? null,
        dispositivo: x.disp ?? null, navegador: x.nav ?? null, visitas: num(x.visitas),
        t: x.t && typeof x.t === 'object' ? x.t : {},
        vslPct: num(x.vsl_pct), deposito: num(x.dep),
        msgsRecebidas: num(x.m_in), msgsEnviadas: num(x.m_out), msgsEquipe: num(x.m_eq), ultimaEm: x.ult ?? null,
        origem: x.origem ?? null, meio: x.meio ?? null, pagina: x.pagina ?? null, temperatura: x.temp ?? null, pontos: num(x.pontos),
        exCliente: x.ex ?? null, produtos: Array.isArray(x.produtos) ? x.produtos.map(String) : [], plano: x.plano ?? null, vistoEm: x.visto ?? null, acessos: num(x.acessos), notificacoes: x.notif === true,
      }))
    },
    async pessoa(parceiro, visitante, telefone) {
      const r = await rpc<any>('teeds_funil_pessoa', { p_marca: marca, p_parceiro: parceiro, p_visitante: visitante, p_telefone: telefone })
      const lista = (v: unknown): any[] => (Array.isArray(v) ? v : [])
      return {
        respostas: lista(r?.respostas).map((x) => ({ etapa: Number(x.etapa) || 0, pergunta: String(x.pergunta ?? ''), resposta: String(x.resposta ?? '') })),
        primeiraMsg: r?.primeira_msg ?? null,
        comprovantes: lista(r?.comprovantes).map((x) => ({ id: String(x.id), caminho: x.caminho ?? null, mime: x.mime ?? null, situacao: x.situacao ?? null, recebidoEm: x.recebido_em ?? null })),
        visitas: r?.visitante?.visitas ?? null, primeiraVisitaEm: r?.visitante?.primeira_em ?? null,
        lembrete2h: r?.lembretes?.h2 ?? null, lembrete20h: r?.lembretes?.h20 ?? null,
      }
    },
    async agora(parceiro) {
      const r = await rpc<AgoraDoFunil>('teeds_funil_agora', { p_marca: marca, p_parceiro: parceiro })
      return { em: r?.em ?? new Date().toISOString(), paginas: r?.paginas ?? {}, quiz: Number(r?.quiz) || 0, vsl: Number(r?.vsl) || 0, vsl_tocando: Number(r?.vsl_tocando) || 0,
        vsl_pessoas: Array.isArray(r?.vsl_pessoas) ? r.vsl_pessoas : [], wpp_conversa: Number(r?.wpp_conversa) || 0, wpp_ativacao: Number(r?.wpp_ativacao) || 0,
        wpp_liberado: Number(r?.wpp_liberado) || 0, plataforma: Number(r?.plataforma) || 0 }
    },
    async markup(parceiro, de, ate, campanha) {
      const r = await rpc<any>('teeds_funil_markup', { p_marca: marca, p_parceiro: parceiro, p_de: de, p_ate: ate, p_campanha: campanha ?? null })
      return {
        total: Number(r?.wpp_markup_usd) || 0, clientes: Number(r?.wpp_markup_clientes) || 0, operacoes: Number(r?.wpp_markup_operacoes) || 0,
        porCampanha: (Array.isArray(r?.por_campanha) ? r.por_campanha : []).map((x: any) => ({
          campanhaId: x.campanha_id ?? null, campanha: x.campanha ?? null, leads: Number(x.leads) || 0, contas: Number(x.contas) || 0, ativados: Number(x.ativados) || 0,
          depositosUsd: Number(x.depositos_usd) || 0, markupUsd: Number(x.markup_usd) || 0, clientes: Number(x.clientes) || 0, operacoes: Number(x.operacoes) || 0,
        })),
      }
    },
    async markupClientes(parceiro, de, ate, campanha) {
      const r = await rpc<any[]>('teeds_funil_markup_clientes', { p_marca: marca, p_parceiro: parceiro, p_de: de, p_ate: ate, p_campanha: campanha ?? null })
      return (Array.isArray(r) ? r : []).map((x: any) => ({
        nome: x.nome ?? null, email: x.email ?? null, telefone: String(x.telefone ?? ''), numero: x.numero ?? null, codigo: x.codigo ?? null, campanha: x.campanha ?? null, conjunto: x.conjunto ?? null, anuncio: x.anuncio ?? null,
        entrouEm: x.entrou_em, ativadoEm: x.ativado_em ?? null, depositoUsd: x.deposito_usd == null ? null : Number(x.deposito_usd), markupUsd: Number(x.markup_usd) || 0,
        operacoes: Number(x.operacoes) || 0, ultimaOperacao: x.ultima_operacao ?? null,
      }))
    },
    async campanhas(parceiro, de, ate) {
      const meta = await painelDaMeta(parceiro, de, ate)
      return (Array.isArray(meta?.campanhas) ? meta.campanhas : []).map((c: any) => ({
        id: String(c.id), nome: String(c.nome ?? ''), gasto: Number(c?.m?.gasto) || 0, impressoes: Number(c?.m?.impressoes) || 0,
        cliquesLink: Number(c?.m?.cliquesLink) || 0, ligada: c.ligado === true || c.status === 'ACTIVE',
      }))
    },
    async retencao(parceiro, de, ate) {
      const r = await rpc<RetencaoDaVsl>('teeds_vsl_retencao', { p_marca: marca, p_parceiro: parceiro, p_de: de, p_ate: ate })
      return { videos: r?.videos ?? [], faixas: r?.faixas ?? {}, chegaram: r?.chegaram ?? {}, desde: r?.desde ?? null }
    },
    async detalhes(parceiro, de, ate) {
      const [pg, meta, wpp] = await Promise.all([
        rpc<any>('teeds_funil_paginas', { p_marca: marca, p_parceiro: parceiro, p_de: de, p_ate: ate }).catch(() => null),
        painelDaMeta(parceiro, de, ate),
        rpc<any>('teeds_funil_whatsapp', { p_marca: marca, p_parceiro: parceiro, p_de: de, p_ate: ate }).catch(() => null),
      ])
      // 08/12/2026: o que cada anúncio levou ao WhatsApp (pela versão da mensagem pronta), junto dos números da Meta
      const doWpp = new Map<string, any>((Array.isArray(wpp?.por_anuncio) ? wpp.por_anuncio : []).map((p: any) => [String(p.anuncio), p]))
      const conjuntos = new Map<string, any>((Array.isArray(meta?.conjuntos) ? meta.conjuntos : []).map((c: any) => [String(c.id), c]))
      const campanhas = new Map<string, any>((Array.isArray(meta?.campanhas) ? meta.campanhas : []).map((c: any) => [String(c.id), c]))
      const comWpp = (id: string, m: Record<string, number>) => {
        const p = doWpp.get(id)
        return p ? { ...m, wppBotao: Number(p.botao) || 0, wppConversas: Number(p.conversas) || 0, wppEtapa2: Number(p.etapa2) || 0, wppPrints: Number(p.prints) || 0, wppLiberados: Number(p.liberados) || 0 } : m
      }
      return {
        paginas: pg?.paginas ?? {}, mensagens: pg?.mensagens ?? {},
        anuncios: Array.isArray(meta?.anuncios) ? meta.anuncios.map((a: any): AnuncioDoFunil => {
          const cj = conjuntos.get(String(a.conjuntoId ?? '')), cp = campanhas.get(String(a.campanhaId ?? ''))
          const status = String(a.status ?? '')
          return {
            id: String(a.id), nome: String(a.nome ?? ''), m: comWpp(String(a.id), a.m ?? {}), bruto: a?.criativo ? a as Anuncio : undefined,
            // a função antiga não mandava `noAr`: aí vale só o ativo
            status, noAr: typeof a.noAr === 'boolean' ? a.noAr : status === 'ACTIVE',
            conjuntoId: String(a.conjuntoId ?? ''), conjunto: String(cj?.nome ?? ''), orcDia: Number(cj?.orcDia) || Number(cp?.orcDia) || 0, campanha: String(cp?.nome ?? ''), compra: a.resultado === 'compra',
          }
        }) : [],
        metaEm: typeof meta?.em === 'string' ? meta.em : null,
        pixel: Array.isArray(meta?.pixel?.eventos) ? meta.pixel.eventos : [],
        em: new Date().toISOString(),
      }
    },
    ouvir(mapaId, aoMudar) {
      const a = assinarMudancas({
        token: sessao.token,
        canal: `funil-${mapaId.slice(0, 8)}-${Math.random().toString(36).slice(2, 8)}`,
        tabelas: [
          ...['funil_blocos', 'funil_ligacoes'].flatMap((tabela) => [
            { tabela, filtro: `mapa_id=eq.${mapaId}`, evento: 'INSERT' as const },
            { tabela, filtro: `mapa_id=eq.${mapaId}`, evento: 'UPDATE' as const },
            { tabela, evento: 'DELETE' as const },
          ]),
          { tabela: 'funil_mapas', filtro: `marca=eq.${marca}`, evento: '*' as const },
        ],
        aoMudar: (m) => {
          const apagou = m.tipo === 'DELETE'
          const id = (apagou ? m.antiga?.id : m.linha?.id) as string | undefined
          if (!id) return
          if (m.tabela === 'funil_blocos') aoMudar(apagou ? { tipo: 'bloco', acao: 'apagou', id } : { tipo: 'bloco', acao: 'salvou', item: doBloco(m.linha) })
          else if (m.tabela === 'funil_ligacoes') aoMudar(apagou ? { tipo: 'ligacao', acao: 'apagou', id } : { tipo: 'ligacao', acao: 'salvou', item: daLigacao(m.linha) })
          else if (m.tabela === 'funil_mapas') aoMudar(apagou ? { tipo: 'mapa', acao: 'apagou', id } : { tipo: 'mapa', acao: 'salvou', item: doMapa(m.linha) })
        },
      })
      return () => a.fechar()
    },
  }
}

/** Rótulos da fonte do número, como aparecem no bloco. */
export const NOME_DA_FONTE: Record<FonteDaMetrica, string> = {
  manual: 'Digitado',
  meta_gasto: 'Investido na Meta (R$)',
  meta_impressoes: 'Impressões na Meta',
  meta_cliques: 'Cliques no link',
  meta_cadastros: 'Cadastros pela Meta',
  cadastros: 'Cadastros na plataforma',
  cadastros_anuncio: 'Cadastros vindos de anúncio',
  contas: 'Contas na corretora',
  live: 'Assistiram à aula',
  liberados: 'Acessos liberados',
  quiz_chegaram: 'Quiz: chegaram na página',
  quiz_comecaram: 'Quiz: começaram',
  quiz_aprovados: 'Quiz: aprovados',
  vsl_assistiram: 'VSL do aprovado: começaram',
  vsl_metade: 'VSL do aprovado: viram metade',
  vsl_botao: 'VSL do aprovado: viram o botão',
  quiz_concluiram: 'Clicaram no botão verde',
  wpp_conversas: 'WhatsApp: começaram a conversa',
  wpp_etapa2: 'WhatsApp: abriram a conta (Etapa 2)',
  wpp_lembrete_2h: 'WhatsApp: lembrete de 2 h enviado',
  wpp_lembrete_20h: 'WhatsApp: lembrete de 20 h enviado',
  wpp_prints: 'WhatsApp: mandaram o print',
  wpp_prints_ok: 'WhatsApp: print aprovado',
  wpp_email: 'WhatsApp: mandaram o e-mail',
  wpp_liberados: 'WhatsApp: acesso criado',
  wpp_etapa3: 'WhatsApp: receberam as boas-vindas',
  wpp_msgs_recebidas: 'WhatsApp: mensagens recebidas',
  wpp_msgs_enviadas: 'WhatsApp: mensagens enviadas (robô)',
  wpp_msgs_equipe: 'WhatsApp: mensagens da equipe',
  wpp_com_anuncio: 'WhatsApp: conversas com anúncio identificado',
  wpp_depositos_usd: 'WhatsApp: depósitos nos prints aprovados (US$)',
  wpp_depositantes: 'WhatsApp: prints aprovados com valor',
  wpp_ativados: 'WhatsApp: contas ativadas',
  wpp_markup_usd: 'Markup gerado pelos clientes do funil (US$)',
  wpp_markup_clientes: 'Clientes do funil que geraram markup',
}

/** As fontes que vêm do quiz da /trafego (e não da Meta nem dos cadastros). */
export const FONTES_DO_QUIZ = ['quiz_chegaram', 'quiz_comecaram', 'quiz_aprovados', 'vsl_assistiram', 'vsl_metade', 'vsl_botao', 'quiz_concluiram'] as const
/** 08/12/2026: as fontes do WhatsApp do parceiro (teeds_funil_whatsapp). */
export const FONTES_DO_WHATSAPP = ['wpp_conversas', 'wpp_etapa2', 'wpp_lembrete_2h', 'wpp_lembrete_20h', 'wpp_prints', 'wpp_prints_ok', 'wpp_email', 'wpp_liberados', 'wpp_etapa3', 'wpp_msgs_recebidas', 'wpp_msgs_enviadas', 'wpp_msgs_equipe', 'wpp_com_anuncio'] as const
/** 09/12/2026: o depósito que os prints aprovados mostram, em dólar (teeds_funil_depositos). */
export const FONTES_DOS_DEPOSITOS = ['wpp_depositos_usd', 'wpp_depositantes', 'wpp_ativados'] as const
/** 16/12/2026: o markup dos clientes do WhatsApp do funil (teeds_funil_markup). */
export const FONTES_DO_MARKUP = ['wpp_markup_usd', 'wpp_markup_clientes'] as const

export const NOME_DA_SITUACAO: Record<Situacao, string> = { existe: 'Já existe', parte: 'Parte pronta', construir: 'A construir', decidir: 'A decidir' }
