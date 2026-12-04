import { LINKS_DA_REGUA } from '../../core/teeds/linkCurto'
/**
 * O catálogo dos blocos do editor de funis: nome, cor, a frase que explica e os campos
 * que o painel de edição mostra. Os campos são declarados aqui para o painel e o mockup
 * falarem a mesma língua (o mockup lê exatamente estas chaves de `conteudo`).
 */
import type { TipoBloco } from '../../core/teeds/funil'
import { NOME_DA_REDE, REDES_DE_ANUNCIO } from './logosDasRedes'

export type TipoDeCampo = 'texto' | 'area' | 'numero' | 'link' | 'lista' | 'opcoes'
export interface Campo {
  chave: string
  rotulo: string
  tipo: TipoDeCampo
  dica?: string
  /** Para `lista`: os campos de cada item. */
  itens?: Campo[]
  /** Para `lista`: o nome de um item ("Seção", "Mensagem"). */
  item?: string
  /** Para `opcoes`: os valores e os nomes da escolha. */
  opcoes?: Array<[string, string]>
}
export interface TipoDoCatalogo {
  id: TipoBloco
  nome: string
  /** Cor de destaque do bloco (token da paleta do editor). */
  cor: string
  /** Sigla curta desenhada no bloco. */
  sigla: string
  explica: string
  campos: Campo[]
  /** Largura padrão no quadro. */
  largura?: number
}

const QUANDO: Campo = { chave: 'quando', rotulo: 'Quando sai', tipo: 'texto', dica: 'Ex.: 10 min antes da aula, logo após o cadastro' }
/** 01/12/2026: o link curto e rastreado da mensagem (Admin › Divulgação › Mensagens da régua). O {link} do texto é ele. */
const LINK_RASTREADO: Campo = { chave: 'link', rotulo: 'Link rastreado', tipo: 'link', dica: 'globalflytrade.com/n/r/… (utm da régua)' }

export const TIPOS: TipoDoCatalogo[] = [
  { id: 'etapa', nome: 'Etapa (moldura)', cor: 'var(--fe-etapa)', sigla: '▦', explica: 'Uma faixa que agrupa os blocos de uma etapa do funil.', largura: 900,
    campos: [{ chave: 'descricao', rotulo: 'O que acontece nesta etapa', tipo: 'area' }] },
  { id: 'anuncio', nome: 'Anúncio', cor: 'var(--fe-anuncio)', sigla: 'AD', explica: 'O criativo que traz a pessoa: vídeo, texto e botão.',
    campos: [
      { chave: 'rede', rotulo: 'Rede', tipo: 'opcoes', opcoes: REDES_DE_ANUNCIO.map((r) => [r, NOME_DA_REDE[r]] as [string, string]) },
      { chave: 'formato', rotulo: 'Formato', tipo: 'opcoes', opcoes: [['pago', 'Anúncio pago'], ['organico', 'Vídeo orgânico'], ['live', 'Live']] },
      { chave: 'conta', rotulo: 'Conta (@)', tipo: 'texto', dica: 'Vídeo orgânico e live: o @ da conta que posta' },
      { chave: 'comentarios', rotulo: 'Comentários da live', tipo: 'lista', item: 'Comentário', itens: [
        { chave: 'nome', rotulo: 'Nome', tipo: 'texto' },
        { chave: 'texto', rotulo: 'Comentário', tipo: 'texto' },
      ] },
      { chave: 'video', rotulo: 'Link do vídeo', tipo: 'link', dica: 'MP4 público ou caminho no site (/funil/...)' },
      { chave: 'capa', rotulo: 'Capa', tipo: 'link' },
      { chave: 'texto', rotulo: 'Texto do anúncio', tipo: 'area' },
      { chave: 'botao', rotulo: 'Botão', tipo: 'texto', dica: 'Ex.: Cadastre-se' },
      { chave: 'publico', rotulo: 'Público', tipo: 'texto' },
      { chave: 'notas', rotulo: 'Notas da edição', tipo: 'area' },
    ] },
  { id: 'pagina', nome: 'Página', cor: 'var(--fe-pagina)', sigla: 'PG', explica: 'Uma página do site, com as seções na ordem.',
    campos: [
      { chave: 'url', rotulo: 'Endereço', tipo: 'texto', dica: 'Ex.: globalflytrade.com/n/aula' },
      { chave: 'retrato', rotulo: 'Foto da página real (a primeira tela)', tipo: 'link', dica: '/aulas-globalfly/funil/paginas/… .webp' },
      { chave: 'retratoInteiro', rotulo: 'Foto da página inteira', tipo: 'link', dica: '/aulas-globalfly/funil/paginas/…-inteira.webp' },
      { chave: 'secoes', rotulo: 'Seções', tipo: 'lista', item: 'Seção', itens: [
        { chave: 'titulo', rotulo: 'Título', tipo: 'texto' },
        { chave: 'texto', rotulo: 'Texto', tipo: 'area' },
        { chave: 'botao', rotulo: 'Botão (opcional)', tipo: 'texto' },
        { chave: 'midia', rotulo: 'Mídia (opcional)', tipo: 'texto', dica: 'vsl, cabine, fotos, depoimentos ou um link de imagem' },
        { chave: 'video', rotulo: 'Vídeo da VSL (link .mp4)', tipo: 'texto', dica: 'https://... .mp4 (com mídia = vsl)' },
        { chave: 'capa', rotulo: 'Capa do vídeo (link de imagem)', tipo: 'texto' },
        { chave: 'rotuloVideo', rotulo: 'Legenda do vídeo', tipo: 'texto', dica: 'Ex.: VSL curta · 2 min' },
      ] },
    ] },
  { id: 'formulario', nome: 'Formulário', cor: 'var(--fe-pagina)', sigla: 'FM', explica: 'Os dados que a pessoa deixa.',
    campos: [
      { chave: 'titulo', rotulo: 'Título', tipo: 'texto' },
      { chave: 'campos', rotulo: 'Campos', tipo: 'lista', item: 'Campo', itens: [{ chave: 'nome', rotulo: 'Nome do campo', tipo: 'texto' }] },
      { chave: 'botao', rotulo: 'Botão', tipo: 'texto' },
      { chave: 'rodape', rotulo: 'Frase embaixo do botão', tipo: 'texto' },
    ] },
  { id: 'agenda', nome: 'Agenda', cor: 'var(--fe-pagina)', sigla: 'AG', explica: 'A pessoa escolhe o horário da aula.',
    campos: [
      { chave: 'titulo', rotulo: 'Título', tipo: 'texto' },
      { chave: 'horarios', rotulo: 'Horários (separados por vírgula)', tipo: 'texto', dica: 'Ex.: 17h, 19h, 21h' },
      { chave: 'regra', rotulo: 'Regra do encaixe', tipo: 'area' },
      { chave: 'botao', rotulo: 'Botão', tipo: 'texto' },
    ] },
  { id: 'whatsapp', nome: 'WhatsApp', cor: 'var(--fe-whats)', sigla: 'WA', explica: 'Mensagens no WhatsApp (pela Z-API).',
    campos: [
      QUANDO,
      { chave: 'mensagens', rotulo: 'Conversa', tipo: 'lista', item: 'Mensagem', itens: [
        { chave: 'de', rotulo: 'Quem manda (gf ou cliente)', tipo: 'texto' },
        { chave: 'tipo', rotulo: 'Tipo (texto, audio, video ou imagem)', tipo: 'texto', dica: 'texto' },
        { chave: 'texto', rotulo: 'Texto (ou legenda)', tipo: 'area', dica: '*negrito*, {nome}, {horario}, {link}' },
        { chave: 'midia', rotulo: 'Arquivo do áudio, vídeo ou imagem', tipo: 'link', dica: '/aulas-globalfly/funil/…' },
        { chave: 'capa', rotulo: 'Capa do vídeo', tipo: 'link' },
        { chave: 'duracao', rotulo: 'Duração', tipo: 'texto', dica: '0:59' },
        { chave: 'previa', rotulo: 'Prévia do link (título | site)', tipo: 'texto', dica: 'GlobalFly | globalflytrade.com' },
        { chave: 'hora', rotulo: 'Hora', tipo: 'texto', dica: '16:08' },
      ] },
      LINK_RASTREADO,
    ] },
  { id: 'email', nome: 'E-mail', cor: 'var(--fe-email)', sigla: '@', explica: 'Um e-mail (pelo Resend).',
    campos: [
      QUANDO,
      { chave: 'assunto', rotulo: 'Assunto', tipo: 'texto' },
      { chave: 'espia', rotulo: 'Prévia na caixa de entrada', tipo: 'texto' },
      { chave: 'titulo', rotulo: 'Título', tipo: 'texto' },
      { chave: 'corpo', rotulo: 'Texto', tipo: 'area', dica: 'Um parágrafo por linha. {nome}, {horario}' },
      { chave: 'botao', rotulo: 'Botão', tipo: 'texto' },
      LINK_RASTREADO,
    ] },
  { id: 'aula', nome: 'Aula', cor: 'var(--fe-aula)', sigla: '▶', explica: 'A sala da aula gravada, com chat e oferta.', largura: 300,
    campos: [
      { chave: 'duracao', rotulo: 'Duração', tipo: 'texto' },
      { chave: 'apresentam', rotulo: 'Quem apresenta', tipo: 'texto' },
      { chave: 'blocos', rotulo: 'Roteiro', tipo: 'lista', item: 'Bloco', itens: [
        { chave: 'titulo', rotulo: 'Bloco', tipo: 'texto' },
        { chave: 'tempo', rotulo: 'Tempo', tipo: 'texto' },
      ] },
      { chave: 'chat', rotulo: 'Chat da sala', tipo: 'lista', item: 'Comentário', itens: [
        { chave: 'nome', rotulo: 'Nome', tipo: 'texto' },
        { chave: 'texto', rotulo: 'Comentário', tipo: 'texto' },
      ] },
    ] },
  { id: 'oferta', nome: 'Oferta', cor: 'var(--fe-oferta)', sigla: '$', explica: 'Os planos apresentados no fim.',
    campos: [
      { chave: 'planos', rotulo: 'Planos', tipo: 'lista', item: 'Plano', itens: [
        { chave: 'nome', rotulo: 'Nome', tipo: 'texto' },
        { chave: 'preco', rotulo: 'Preço', tipo: 'texto' },
        { chave: 'detalhe', rotulo: 'Detalhe', tipo: 'texto' },
        { chave: 'botao', rotulo: 'Botão', tipo: 'texto' },
      ] },
    ] },
  { id: 'checkout', nome: 'Checkout', cor: 'var(--fe-oferta)', sigla: 'CK', explica: 'Onde a compra acontece.',
    campos: [
      { chave: 'produto', rotulo: 'Produto', tipo: 'texto' },
      { chave: 'preco', rotulo: 'Preço', tipo: 'texto' },
      { chave: 'onde', rotulo: 'Onde (Cakto...)', tipo: 'texto' },
      { chave: 'link', rotulo: 'Link', tipo: 'link' },
    ] },
  { id: 'espera', nome: 'Espera', cor: 'var(--fe-logica)', sigla: '⏱', explica: 'Um tempo antes do próximo passo.',
    campos: [{ chave: 'duracao', rotulo: 'Quanto tempo', tipo: 'texto' }] },
  { id: 'condicao', nome: 'Condição', cor: 'var(--fe-logica)', sigla: '?', explica: 'Divide o caminho: sim ou não.',
    campos: [{ chave: 'pergunta', rotulo: 'Pergunta', tipo: 'texto', dica: 'Ex.: Mandou o print em 24 h?' }] },
  { id: 'acao', nome: 'Ação da equipe', cor: 'var(--fe-logica)', sigla: '✓', explica: 'Algo que alguém da equipe faz.',
    campos: [{ chave: 'quem', rotulo: 'Quem faz', tipo: 'texto' }, { chave: 'oque', rotulo: 'O que faz', tipo: 'area' }] },
  { id: 'nota', nome: 'Nota', cor: 'var(--fe-nota)', sigla: '✎', explica: 'Um lembrete solto no quadro.',
    campos: [{ chave: 'texto', rotulo: 'Texto', tipo: 'area' }] },
]
export const TIPO: Record<TipoBloco, TipoDoCatalogo> = Object.fromEntries(TIPOS.map((t) => [t.id, t])) as Record<TipoBloco, TipoDoCatalogo>

/** Lê um texto do conteúdo sem quebrar quando o campo não existe ou não é texto. */
export const txt = (c: Record<string, unknown>, k: string): string => (typeof c[k] === 'string' ? (c[k] as string) : c[k] == null ? '' : String(c[k]))
export const lista = (c: Record<string, unknown>, k: string): Array<Record<string, unknown>> => (Array.isArray(c[k]) ? (c[k] as Array<Record<string, unknown>>).filter((x) => x && typeof x === 'object') : [])

/**
 * 01/12/2026 (Tiago: "quero um botão: abrir página"). O endereço que o botão Abrir página abre: o da
 * página (campo url) ou, numa mensagem, a página para onde o link curto dela leva (/n/r/<código> ->
 * /n/<página>/), sem passar pelo link curto, que contaria um clique. Vai com ?previa=admin: a página
 * abre normal, mas não conta visita, não manda evento ao pixel e não envia formulário.
 */
export function enderecoParaAbrir(b: { conteudo: Record<string, unknown> }): string {
  const ajeita = (u: string) => (/^https?:\/\//i.test(u) ? u : `https://${u.replace(/^\/+/, '')}`)
  let u = txt(b.conteudo, 'url').trim()
  if (!u) {
    const l = txt(b.conteudo, 'link').trim()
    const m = /^(https?:\/\/[^/]+)\/([a-z])\/r\/([\w-]+)/i.exec(l)
    const destino = m && LINKS_DA_REGUA.find((x) => x.codigo === m[3])
    u = destino ? `${m![1]}/${m![2]}/${destino.pagina}/` : l
  }
  if (!u) return ''
  const url = new URL(ajeita(u))
  url.searchParams.set('previa', 'admin')
  return url.toString()
}
