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
export interface DetalhesDoFunil {
  paginas: Record<string, NumerosDaPagina>
  /** utm_content da mensagem -> pessoas que chegaram pelo link dela */
  mensagens: Record<string, number>
  /** `bruto` = o anúncio inteiro como a aba Anúncios usa (para a prévia da própria Meta no painel do cartão). */
  anuncios: Array<{ id: string; nome: string; m: Record<string, number>; bruto?: Anuncio }>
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
  numeros: (parceiro: string, de: string, ate: string) => Promise<Numeros>
  /** Os números detalhados de cada cartão (a cada 5 min; a Meta guarda 5 min no servidor). */
  detalhes?: (parceiro: string, de: string, ate: string) => Promise<DetalhesDoFunil>
  /** 04/12/2026: a retenção das VSLs da /<parceiro>/trafego, segundo a segundo (teeds_vsl_retencao). */
  retencao?: (parceiro: string, de: string, ate: string) => Promise<RetencaoDaVsl>
  /** 08/12/2026: os e-mails enviados por tipo (parceiro null = todos) e quem recebeu cada tipo. */
  emails?: (parceiro: string | null, de: string, ate: string) => Promise<EmailsDoFunil>
  pessoasDoEmail?: (parceiro: string | null, tipo: string, de: string, ate: string) => Promise<PessoaDoEmail[]>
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
    async numeros(parceiro, de, ate) {
      const n: Numeros = {}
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
    async retencao(parceiro, de, ate) {
      const r = await rpc<RetencaoDaVsl>('teeds_vsl_retencao', { p_marca: marca, p_parceiro: parceiro, p_de: de, p_ate: ate })
      return { videos: r?.videos ?? [], faixas: r?.faixas ?? {}, chegaram: r?.chegaram ?? {}, desde: r?.desde ?? null }
    },
    async detalhes(parceiro, de, ate) {
      const [pg, meta, wpp] = await Promise.all([
        rpc<any>('teeds_funil_paginas', { p_marca: marca, p_parceiro: parceiro, p_de: de, p_ate: ate }).catch(() => null),
        fetch(`${SUPABASE.url}/functions/v1/meta-ads`, {
          method: 'POST', headers: { apikey: SUPABASE.anonKey, Authorization: `Bearer ${sessao.token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ marca, acao: 'painel', parceiro, de, ate }),
        }).then((x) => x.json()).catch(() => null),
        rpc<any>('teeds_funil_whatsapp', { p_marca: marca, p_parceiro: parceiro, p_de: de, p_ate: ate }).catch(() => null),
      ])
      // 08/12/2026: o que cada anúncio levou ao WhatsApp (pela versão da mensagem pronta), junto dos números da Meta
      const doWpp = new Map<string, any>((Array.isArray(wpp?.por_anuncio) ? wpp.por_anuncio : []).map((p: any) => [String(p.anuncio), p]))
      const comWpp = (id: string, m: Record<string, number>) => {
        const p = doWpp.get(id)
        return p ? { ...m, wppBotao: Number(p.botao) || 0, wppConversas: Number(p.conversas) || 0, wppEtapa2: Number(p.etapa2) || 0, wppPrints: Number(p.prints) || 0, wppLiberados: Number(p.liberados) || 0 } : m
      }
      return {
        paginas: pg?.paginas ?? {}, mensagens: pg?.mensagens ?? {},
        anuncios: Array.isArray(meta?.anuncios) ? meta.anuncios.map((a: any) => ({ id: String(a.id), nome: String(a.nome ?? ''), m: comWpp(String(a.id), a.m ?? {}), bruto: a?.criativo ? a as Anuncio : undefined })) : [],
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
}

/** As fontes que vêm do quiz da /trafego (e não da Meta nem dos cadastros). */
export const FONTES_DO_QUIZ = ['quiz_chegaram', 'quiz_comecaram', 'quiz_aprovados', 'vsl_assistiram', 'vsl_metade', 'vsl_botao', 'quiz_concluiram'] as const
/** 08/12/2026: as fontes do WhatsApp do parceiro (teeds_funil_whatsapp). */
export const FONTES_DO_WHATSAPP = ['wpp_conversas', 'wpp_etapa2', 'wpp_lembrete_2h', 'wpp_lembrete_20h', 'wpp_prints', 'wpp_prints_ok', 'wpp_email', 'wpp_liberados', 'wpp_etapa3', 'wpp_msgs_recebidas', 'wpp_msgs_enviadas', 'wpp_msgs_equipe', 'wpp_com_anuncio'] as const
/** 09/12/2026: o depósito que os prints aprovados mostram, em dólar (teeds_funil_depositos). */
export const FONTES_DOS_DEPOSITOS = ['wpp_depositos_usd', 'wpp_depositantes', 'wpp_ativados'] as const

export const NOME_DA_SITUACAO: Record<Situacao, string> = { existe: 'Já existe', parte: 'Parte pronta', construir: 'A construir', decidir: 'A decidir' }
