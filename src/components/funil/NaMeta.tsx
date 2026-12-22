import type { AnuncioDoFunil, Bloco, DetalhesDoFunil } from '../../core/teeds/funil'
import type { PixelDoBloco } from './Pixel'
import { reais } from './leitura'
import './na-meta.css'

/*
  11/12/2026, Tiago: "lá precisa mostrar certinho todas as campanhas que estão ativas, tudo alinhado nos cards...
  os que estão em aprovação, em processamento, em análise, ativo, etc. deve sempre mostrar o status também.
  Só não deve mostrar os que estão INATIVOS! Se tiver algum ativo mas parado porque foi reprovado deve aparecer
  lá também dizendo que está ativo mas uma tag vermelha de reprovado pra nos alertar. A ideia é acompanhar tudo
  pela plataforma sem ter que ficar entrando no gerenciador."

  - selo no cartão do quadro: quantos estão no ar, em análise, reprovados (vermelho) ou "Pausado";
  - na visão Funil, a etapa dos anúncios vira "Na Meta agora": cada cartão com as cópias dele (conjunto,
    situação, orçamento por dia, gasto, cliques e conversas), os no ar sem cartão no quadro (para nada ficar
    escondido) e, recolhidos, os pausados que ainda gastaram no período.
*/

type Tom = 'ok' | 'espera' | 'alerta' | 'erro' | 'off'
const SITUACAO: Record<string, [string, Tom]> = {
  ACTIVE: ['No ar', 'ok'],
  PENDING_REVIEW: ['Em análise', 'espera'],
  IN_PROCESS: ['Processando', 'espera'],
  PREAPPROVED: ['Pré-aprovado', 'espera'],
  WITH_ISSUES: ['Com problema', 'alerta'],
  PENDING_BILLING_INFO: ['Falta pagamento', 'alerta'],
  DISAPPROVED: ['Reprovado', 'erro'],
}
/** O rótulo e a cor da situação de um anúncio. Fora do ar é sempre "Pausado", seja qual for o motivo. */
export const situacaoDe = (a: AnuncioDoFunil): [string, Tom] => (a.noAr ? SITUACAO[a.status] ?? ['No ar', 'ok'] : ['Pausado', 'off'])

const INT = (x: number) => Math.round(x).toLocaleString('pt-BR')
const ORDEM: Tom[] = ['erro', 'alerta', 'espera', 'ok']

/** As etiquetas de um grupo de anúncios: uma por situação, com a contagem (as de alerta primeiro). */
export function SeloNaMeta({ lista, curto }: { lista: AnuncioDoFunil[]; curto?: boolean }) {
  if (!lista.length) return null
  const noAr = lista.filter((a) => a.noAr)
  if (!noAr.length) return <span className="fnm-selos"><span className="fnm-tag off">Pausado</span></span>
  const porRotulo = new Map<string, { n: number; tom: Tom }>()
  for (const a of noAr) { const [r, tom] = situacaoDe(a); const x = porRotulo.get(r) ?? { n: 0, tom }; x.n++; porRotulo.set(r, x) }
  const itens = [...porRotulo].sort((a, b) => ORDEM.indexOf(a[1].tom) - ORDEM.indexOf(b[1].tom))
  return <span className="fnm-selos">{itens.map(([r, { n, tom }]) => <span key={r} className={`fnm-tag ${tom}`} title={`${n} ${n === 1 ? 'anúncio' : 'anúncios'}: ${r.toLowerCase()}`}>
    {noAr.length > 1 || !curto ? `${n} ${r.toLowerCase()}` : r}</span>)}</span>
}

/** O orçamento por dia somado, contando cada conjunto uma vez (dois anúncios no mesmo conjunto dividem o orçamento). */
export const orcamentoDoDia = (lista: AnuncioDoFunil[]) => {
  const vistos = new Map<string, number>()
  for (const a of lista) if (a.noAr) vistos.set(a.conjuntoId || a.id, a.orcDia)
  return [...vistos.values()].reduce((s, v) => s + v, 0)
}

const conversas = (m: Record<string, number>, doWhats: boolean) => (doWhats ? m.wppConversas ?? 0 : m.cadastros ?? 0)

/** As cópias de um cartão, uma por linha: o conjunto, a situação, o orçamento e o que já fez no período. */
export function ListaNaMeta({ lista, doWhats }: { lista: AnuncioDoFunil[]; doWhats: boolean }) {
  const linhas = [...lista].sort((a, b) => Number(b.noAr) - Number(a.noAr) || (b.m.gasto ?? 0) - (a.m.gasto ?? 0) || a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }))
  return <ul className="fnm-lista">{linhas.map((a) => {
    const [rotulo, tom] = situacaoDe(a), g = a.m.gasto ?? 0, cl = a.m.cliquesLink ?? 0, cv = conversas(a.m, doWhats)
    return <li key={a.id} className={`fnm-linha ${tom}`}>
      <span className={`fnm-tag ${tom}`}>{rotulo}</span>
      <span className="fnm-nome"><b title={a.conjunto || a.nome}>{a.conjunto || a.nome}</b>
        <small>{a.orcDia ? `${reais(a.orcDia)}/dia` : 'sem orçamento por dia'}{a.campanha ? ` · ${a.campanha.replace(/^GF \| [^|]+\| /, '')}` : ''}</small></span>
      <span className="fnm-num"><b>{reais(g)}</b>
        <small>{INT(cl)} {cl === 1 ? 'clique' : 'cliques'} · {INT(cv)} {doWhats ? (cv === 1 ? 'conversa' : 'conversas') : cv === 1 ? 'cadastro' : 'cadastros'}{cv ? ` · ${reais(g / cv)} cada` : ''}</small>
        {a.compra && <small className="fnm-dep">{depositos([a])}</small>}</span>
    </li>
  })}</ul>
}

/** 22/12/2026 (Tiago: "mostrar depósitos na campanha de Compra"): o que a campanha de Compra trouxe; nada quando não há conjunto de Compra. */
const depositos = (lista: AnuncioDoFunil[]) => {
  const c = lista.filter((a) => a.compra)
  if (!c.length) return null
  const n = c.reduce((s, a) => s + (a.m.compras ?? 0), 0), g = c.reduce((s, a) => s + (a.m.gasto ?? 0), 0)
  return `${INT(n)} ${n === 1 ? 'depósito' : 'depósitos'}${n ? ` · ${reais(g / n)} cada` : ''}`
}

const hora = (iso?: string | null) => (iso ? new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '')

/** A etapa dos anúncios na visão Funil: tudo o que está no ar na Meta, cartão por cartão. */
export function NaMetaAgora({ anuncios, detalhes, pixels, aoAbrir }: {
  anuncios: Bloco[]; detalhes: DetalhesDoFunil; pixels: Record<string, PixelDoBloco | null>; aoAbrir: (b: Bloco) => void
}) {
  const grupos = anuncios.map((b) => { const p = pixels[b.id]; const lista = p?.tipo === 'anuncio' ? p.lista : []; return { b, lista, m: p?.tipo === 'anuncio' ? p.m : {} } })
  const comCartao = new Set(grupos.flatMap((g) => g.lista.map((a) => a.id)))
  const soltos = detalhes.anuncios.filter((a) => !comCartao.has(a.id) && (a.noAr || (a.m.gasto ?? 0) > 0))
  const todos = detalhes.anuncios
  const doWhats = todos.some((a) => (a.m.wppConversas ?? 0) > 0 || (a.m.wppBotao ?? 0) > 0)
  const noAr = grupos.filter((g) => g.lista.some((a) => a.noAr)).sort((a, b) => (b.m.gasto ?? 0) - (a.m.gasto ?? 0) || orcamentoDoDia(b.lista) - orcamentoDoDia(a.lista))
  const pausadosComGasto = grupos.filter((g) => !g.lista.some((a) => a.noAr) && (g.m.gasto ?? 0) > 0).sort((a, b) => (b.m.gasto ?? 0) - (a.m.gasto ?? 0))
  const resto = grupos.filter((g) => !noAr.includes(g) && !pausadosComGasto.includes(g))
  const vivos = todos.filter((a) => a.noAr)
  const reprovados = vivos.filter((a) => a.status === 'DISAPPROVED').length, problemas = vivos.filter((a) => situacaoDe(a)[1] === 'alerta').length
  const esperando = vivos.filter((a) => situacaoDe(a)[1] === 'espera').length
  const maior = Math.max(1, ...noAr.map((g) => g.m.gasto ?? 0))

  return <div className="fnm">
    <div className="fnm-topo">
      <span><b>{INT(vivos.length)}</b> {vivos.length === 1 ? 'anúncio no ar' : 'anúncios no ar'}</span>
      <span><b>{reais(orcamentoDoDia(vivos))}</b> por dia</span>
      {esperando > 0 && <span className="fnm-tag espera">{esperando} em análise</span>}
      {problemas > 0 && <span className="fnm-tag alerta">{problemas} com problema</span>}
      {reprovados > 0 && <span className="fnm-tag erro">{reprovados} {reprovados === 1 ? 'reprovado ligado' : 'reprovados ligados'}</span>}
      {detalhes.metaEm && <small>Meta lida às {hora(detalhes.metaEm)}</small>}
    </div>

    {noAr.length ? <ol className="fnm-cartoes">{noAr.map((g, i) => {
      const gasto = g.m.gasto ?? 0, cv = conversas(g.m, doWhats), cl = g.m.cliquesLink ?? 0
      const vivosDele = g.lista.filter((a) => a.noAr)
      return <li key={g.b.id} className={g.lista.some((a) => a.noAr && a.status === 'DISAPPROVED') ? 'com-erro' : ''}>
        <details>
          <summary>
            <span className="fnm-pos">{i + 1}</span>
            <span className="fnm-nome"><b>{g.b.titulo}</b>
              <SeloNaMeta lista={g.lista} curto />
              <small>{vivosDele.length} {vivosDele.length === 1 ? 'conjunto' : 'conjuntos'} · {reais(orcamentoDoDia(g.lista))}/dia · {INT(cl)} {cl === 1 ? 'clique' : 'cliques'} · {INT(cv)} {doWhats ? 'no WhatsApp' : cv === 1 ? 'cadastro' : 'cadastros'}</small>
              {depositos(g.lista) && <small className="fnm-dep">Campanha de Compra: {depositos(g.lista)}</small>}
              <i className="fnm-barra" style={{ width: `${Math.max(4, (gasto / maior) * 100)}%` }} aria-hidden="true" />
            </span>
            <span className="fnm-num"><b>{reais(gasto)}</b><small>{cv ? `${reais(gasto / cv)} por ${doWhats ? 'conversa' : 'cadastro'}` : cl ? `${reais(gasto / cl)} por clique` : 'sem clique ainda'}</small></span>
          </summary>
          <ListaNaMeta lista={g.lista.filter((a) => a.noAr || (a.m.gasto ?? 0) > 0)} doWhats={doWhats} />
          <button type="button" className="fnm-abrir" onClick={() => aoAbrir(g.b)}>Ver o cartão no quadro</button>
        </details>
      </li>
    })}</ol> : <p className="fnm-vazio">Nenhum anúncio no ar na Meta agora.</p>}

    {soltos.length > 0 && <details className="fnm-grupo fnm-soltos" open={soltos.some((a) => a.noAr)}>
      <summary>{soltos.length} sem cartão no quadro <small>crie um cartão de anúncio com o código no título para entrarem no funil</small></summary>
      <ListaNaMeta lista={soltos} doWhats={doWhats} />
    </details>}
    {pausadosComGasto.length > 0 && <details className="fnm-grupo">
      <summary>{pausadosComGasto.length} {pausadosComGasto.length === 1 ? 'pausado que gastou' : 'pausados que gastaram'} no período <small>fora do ar agora</small></summary>
      <ul className="fnm-lista">{pausadosComGasto.map((g) => <li key={g.b.id} className="fnm-linha off">
        <span className="fnm-tag off">Pausado</span>
        <span className="fnm-nome"><button type="button" className="fnm-link" onClick={() => aoAbrir(g.b)}>{g.b.titulo}</button></span>
        <span className="fnm-num"><b>{reais(g.m.gasto ?? 0)}</b><small>{INT(conversas(g.m, doWhats))} {doWhats ? 'no WhatsApp' : 'cadastros'}</small></span>
      </li>)}</ul>
    </details>}
    {resto.length > 0 && <details className="fnm-grupo">
      <summary>{resto.length} {resto.length === 1 ? 'cartão' : 'cartões'} sem anúncio no ar <small>pausados ou sem anúncio na Meta</small></summary>
      <div className="fnm-pecas">{resto.map((g) => <button key={g.b.id} type="button" onClick={() => aoAbrir(g.b)}>{g.b.titulo}</button>)}</div>
    </details>}
  </div>
}
