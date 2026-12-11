import type { Anuncio } from '../../core/teeds/anuncios'
import { memo } from 'react'
import type { AnuncioDoFunil, Bloco, DetalhesDoFunil, NumerosDaPagina } from '../../core/teeds/funil'
import { ListaNaMeta, SeloNaMeta } from './NaMeta'
import { txt } from './tipos'
import { Conta } from './Vivo'

/*
  01/12/2026 (Tiago: "métricas de pixels aqui também", "video view também, quantos % assistidos").
  O que cada cartão mostra, tirado dos números detalhados do quadro:
  - anúncio: os anúncios da Meta com o mesmo código no nome (NB1, IRL 2...), somados: impressões, CTR,
    cadastros, custo por cadastro e o vídeo (views de 3 s, ThruPlay e quantos chegaram a 25/50/75/95/100%);
  - página: o nosso rastreio da página (pessoas, rolagem, cliques, formulário, vídeo de 25 a 100%);
  - mensagem: quantas pessoas chegaram pelo link curto dela (utm_content = código da mensagem).
*/

export type PixelDoBloco =
  | { tipo: 'anuncio'; nomes: string[]; m: Record<string, number>; anuncio?: Anuncio; lista: AnuncioDoFunil[] }
  | { tipo: 'pagina'; caminho: string; p: NumerosDaPagina }
  | { tipo: 'mensagem'; codigo: string; pessoas: number }

const semEspaco = (t: string) => t.toUpperCase().replace(/[\s_-]+/g, '')
/** O código que liga o cartão aos anúncios da Meta. 08/12/2026: o cartão pode dizer o código no conteúdo
 *  (`codigo`: "FOFOCA-4", "REACTY"), para nomes com mais de 4 letras ou sem número; sem ele, vale o começo
 *  do título (NB1, IRL 2, FOFOCA-4). */
const codigoDoAnuncio = (b: Bloco) => {
  const dito = txt(b.conteudo, 'codigo').trim()
  if (dito) return semEspaco(dito).replace(/[^A-Z0-9]/g, '')
  const m = /^\s*([A-Za-z]{2,8})\s*-?\s*(\d{1,3})\b/.exec(b.titulo)
  return m ? `${m[1].toUpperCase()}${m[2]}` : ''
}

const reDoCodigo = (cod: string) => new RegExp(`(^|[^A-Z0-9])${cod}($|[^0-9])`)

/** 11/12/2026: cada anúncio da Meta fica com um cartão só. "T14 #P60 | ..." casa com o T14 e com o P60: fica com
 *  o código que vem depois de "#" (a cópia), senão com o que abre o nome ("W2 | T14 ..." é do W2), senão com o
 *  primeiro que casar. Antes ele entrava somado nos dois cartões. */
export function donoDosAnuncios(blocos: Bloco[], d: DetalhesDoFunil | null): Map<string, string> {
  const r = new Map<string, string>()
  if (!d) return r
  const cartoes = blocos.filter((b) => b.tipo === 'anuncio').map((b) => ({ id: b.id, cod: codigoDoAnuncio(b) })).filter((c) => c.cod).map((c) => ({ ...c, re: reDoCodigo(c.cod) }))
  for (const a of d.anuncios) {
    const nome = semEspaco(a.nome)
    let dono = '', nota = 0
    for (const c of cartoes) {
      const m = c.re.exec(nome)
      if (!m) continue
      const i = m.index + m[1].length
      const n = nome[i - 1] === '#' ? 3 : i === 0 ? 2 : 1
      if (n > nota) { nota = n; dono = c.id }
    }
    if (dono) r.set(a.id, dono)
  }
  return r
}

/** O pedaço dos números detalhados que é deste cartão (ou null quando não tem). */
export function pixelDoBloco(b: Bloco, d: DetalhesDoFunil | null, parceiro: string, donos?: Map<string, string>): PixelDoBloco | null {
  if (!d) return null
  if (b.tipo === 'anuncio') {
    const cod = codigoDoAnuncio(b)
    if (!cod) return null
    const re = reDoCodigo(cod)
    const achados = d.anuncios.filter((a) => (donos ? donos.get(a.id) === b.id : re.test(semEspaco(a.nome))))
    if (!achados.length) return null
    const m: Record<string, number> = {}
    for (const a of achados) for (const [k, v] of Object.entries(a.m)) if (typeof v === 'number') m[k] = (m[k] ?? 0) + v
    m.ctrLink = m.impressoes ? (m.cliquesLink / m.impressoes) * 100 : 0
    // o anúncio que mais apareceu é o da prévia da Meta no painel
    const principal = [...achados].sort((x, y) => (y.m.impressoes ?? 0) - (x.m.impressoes ?? 0)).find((a) => a.bruto)?.bruto
    return { tipo: 'anuncio', nomes: achados.map((a) => a.nome), m, anuncio: principal, lista: achados }
  }
  const url = txt(b.conteudo, 'url')
  if (url) {
    const caminho = url.replace(/^https?:\/\//i, '').replace(/^[^/]+/, '').replace(/[?#].*$/, '').replace(/\/+$/, '').replace(/^\/[a-z0-9]+\//i, `/${parceiro}/`)
    const p = d.paginas[caminho]
    return p ? { tipo: 'pagina', caminho, p } : { tipo: 'pagina', caminho, p: VAZIA }
  }
  const link = txt(b.conteudo, 'link')
  const m = /\/r\/([\w-]+)/.exec(link)
  if (m) return { tipo: 'mensagem', codigo: m[1], pessoas: d.mensagens[m[1]] ?? 0 }
  return null
}

const VAZIA: NumerosDaPagina = { pessoas: 0, visitas: 0, r25: 0, r50: 0, r75: 0, r100: 0, cliques: 0, t30: 0, t60: 0, form_comecou: 0, form_enviou: 0, cadastros: 0, video_play: 0, v25: 0, v50: 0, v75: 0, v95: 0, v100: 0, escolheu_plano: 0, checkout: 0 }

const num = (v: number) => v >= 10000 ? `${(v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil` : Math.round(v).toLocaleString('pt-BR')
const pc = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0)
const reais = (v: number) => `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

/** A curva de quanto do vídeo foi visto: uma barra por marco, a altura é o % de quem deu play. */
function Retencao({ base, marcos, rotulo }: { base: number; marcos: Array<[string, number]>; rotulo: string }) {
  // a barra mais alta é a do primeiro marco: dá para ler o formato da queda; o número em cima é o % real
  const topo = Math.max(1, ...marcos.map(([, v]) => v))
  return <div className="fnp-ret" aria-label={rotulo}>
    {marcos.map(([nome, v]) => { const p = pc(v, base); return <div key={nome} className="fnp-ret-col" title={`${num(v)} pessoas viram ${nome} (${p}% de ${num(base)})`}>
      <span className="fnp-ret-pc">{p}%</span>
      <i style={{ ['--h' as string]: `${Math.max(4, Math.round((v / topo) * 100))}%` }} />
      <small>{nome}</small>
    </div> })}
  </div>
}

/** A linha de números no pé do cartão. */
export const PixelDoCartao = memo(function PixelDoCartao({ d }: { d: PixelDoBloco }) {
  if (d.tipo === 'mensagem') return <div className="fnp fnp-msg"><span className="fnp-dot" /><b>{num(d.pessoas)}</b><span>{d.pessoas === 1 ? 'pessoa abriu o link' : 'pessoas abriram o link'}</span></div>
  if (d.tipo === 'anuncio') {
    // 08/12/2026: a ponte da Meta não traz as views de 3 s; aí a base da curva são os plays do vídeo
    const m = d.m, v3 = m.video3s || m.videoPlay || 0, rotuloV = m.video3s ? 'views' : 'plays'
    return <div className="fnp">
      <div className="fnm-no-cartao"><SeloNaMeta lista={d.lista} /></div>
      <div className="fnp-linha">
        <span><b><Conta v={m.impressoes || 0} fmt={num} /></b><small>impressões</small></span>
        <span><b>{(m.ctrLink || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%</b><small>CTR</small></span>
        <span><b><Conta v={m.cadastros || 0} fmt={num} /></b><small>{m.cadastros ? `${reais((m.gasto || 0) / m.cadastros)} cada` : 'cadastros'}</small></span>
      </div>
      {(m.wppBotao || m.wppConversas) ? <div className="fnp-video" title="Do anúncio ao WhatsApp, pela versão da mensagem pronta"><span>→ <b>{num(m.wppBotao || 0)}</b> no botão</span><span><b>{num(m.wppConversas || 0)}</b> no WhatsApp</span><span><b>{num(m.wppLiberados || 0)}</b> acessos</span></div> : null}
      {v3 > 0 && <><div className="fnp-video"><span>▶ <b>{num(v3)}</b> {rotuloV}</span><span><b>{pc(m.thruplay || 0, v3)}%</b> ThruPlay</span></div>
        <Retencao base={v3} rotulo="Quanto do vídeo do anúncio foi visto" marcos={[['25%', m.p25 || 0], ['50%', m.p50 || 0], ['75%', m.p75 || 0], ['95%', m.p95 || 0], ['100%', m.p100 || 0]]} /></>}
    </div>
  }
  const p = d.p
  if (!p.pessoas) return <div className="fnp fnp-vazio"><span className="fnp-dot apagado" />Sem visitas no período</div>
  return <div className="fnp">
    <div className="fnp-linha">
      <span><b><Conta v={p.pessoas} fmt={num} /></b><small>{p.pessoas === 1 ? 'pessoa' : 'pessoas'}</small></span>
      <span><b>{pc(p.r50, p.pessoas)}%</b><small>rolaram metade</small></span>
      {p.form_comecou > 0 ? <span><b>{pc(p.form_enviou, p.form_comecou)}%</b><small>enviaram</small></span> : <span><b>{pc(p.cliques, p.pessoas)}%</b><small>clicaram</small></span>}
    </div>
    {p.video_play > 0 && <><div className="fnp-video"><span>▶ <b>{num(p.video_play)}</b> deram play</span><span><b>{pc(p.video_play, p.pessoas)}%</b> das pessoas</span></div>
      <Retencao base={p.video_play} rotulo="Quanto do vídeo da página foi visto" marcos={[['25%', p.v25], ['50%', p.v50], ['75%', p.v75], ['95%', p.v95], ['100%', p.v100]]} /></>}
  </div>
})

/** Uma barra de funil: o valor, o rótulo e quanto ele é da base. */
function Degrau({ rotulo, v, base, dica }: { rotulo: string; v: number; base: number; dica?: string }) {
  const p = pc(v, base)
  return <div className="fnp-degrau" title={dica}>
    <div className="fnp-degrau-txt"><span>{rotulo}</span><b>{num(v)}</b><em>{base ? `${p}%` : ''}</em></div>
    <div className="fnp-degrau-barra"><i style={{ ['--w' as string]: `${Math.min(100, Math.max(base ? p : 0, v ? 2 : 0))}%` }} /></div>
  </div>
}

/** O detalhe completo no painel do cartão. */
export function PixelDetalhado({ d, pixelMeta }: { d: PixelDoBloco; pixelMeta: Array<{ nome: string; total: number }> }) {
  if (d.tipo === 'mensagem') return <section className="fnp-det">
    <h4>Link da mensagem</h4>
    <p className="fnp-det-nota">Pessoas que abriram o link curto desta mensagem (código <code>{d.codigo}</code>) no período.</p>
    <div className="fnp-grande"><b>{num(d.pessoas)}</b><span>{d.pessoas === 1 ? 'pessoa' : 'pessoas'}</span></div>
  </section>
  if (d.tipo === 'anuncio') {
    // 08/12/2026: a ponte da Meta não traz as views de 3 s; aí a base da curva são os plays do vídeo
    const m = d.m, v3 = m.video3s || m.videoPlay || 0, rotuloV = m.video3s ? 'views' : 'plays'
    return <section className="fnp-det">
      <h4>Na Meta</h4>
      <p className="fnp-det-nota">{d.nomes.length === 1 ? d.nomes[0] : `${d.nomes.length} anúncios com este código, somados`}</p>
      <SeloNaMeta lista={d.lista} />
      <ListaNaMeta lista={d.lista} doWhats={!!(m.wppBotao || m.wppConversas)} />
      <div className="fnp-grade">
        <span><small>Investido</small><b>{reais(m.gasto || 0)}</b></span>
        <span><small>Impressões</small><b>{num(m.impressoes || 0)}</b></span>
        <span><small>Alcance</small><b>{num(m.alcance || 0)}</b></span>
        <span><small>Cliques no link</small><b>{num(m.cliquesLink || 0)}</b></span>
        <span><small>CTR do link</small><b>{(m.ctrLink || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%</b></span>
        <span><small>Custo por clique</small><b>{m.cliquesLink ? reais((m.gasto || 0) / m.cliquesLink) : '—'}</b></span>
        <span><small>Cadastros</small><b>{num(m.cadastros || 0)}</b></span>
        <span><small>Custo por cadastro</small><b>{m.cadastros ? reais((m.gasto || 0) / m.cadastros) : '—'}</b></span>
      </div>
      {(m.wppBotao || m.wppConversas) ? <>
        <h4>Do anúncio ao WhatsApp</h4>
        <Degrau rotulo="Clicaram no botão verde" v={m.wppBotao || 0} base={m.cliquesLink || 0} dica="% dos cliques no link" />
        <Degrau rotulo="Começaram a conversa" v={m.wppConversas || 0} base={m.wppBotao || 0} />
        <Degrau rotulo="Abriram a conta (Etapa 2)" v={m.wppEtapa2 || 0} base={m.wppConversas || 0} />
        <Degrau rotulo="Mandaram o print" v={m.wppPrints || 0} base={m.wppConversas || 0} />
        <Degrau rotulo="Acesso criado" v={m.wppLiberados || 0} base={m.wppConversas || 0} />
      </> : null}
      {v3 > 0 && <>
        <h4>Vídeo</h4>
        <Degrau rotulo={m.video3s ? 'Views de 3 s' : 'Plays do vídeo'} v={v3} base={m.impressoes || 0} dica="% das impressões" />
        <Degrau rotulo="ThruPlay (15 s ou o fim)" v={m.thruplay || 0} base={v3} />
        <Degrau rotulo="Viu 25%" v={m.p25 || 0} base={v3} />
        <Degrau rotulo="Viu 50%" v={m.p50 || 0} base={v3} />
        <Degrau rotulo="Viu 75%" v={m.p75 || 0} base={v3} />
        <Degrau rotulo="Viu 95%" v={m.p95 || 0} base={v3} />
        <Degrau rotulo="Viu até o fim" v={m.p100 || 0} base={v3} />
      </>}
      {pixelMeta.length > 0 && <PixelDaMeta l={pixelMeta} />}
    </section>
  }
  const p = d.p
  return <section className="fnp-det">
    <h4>Pixel da página</h4>
    <p className="fnp-det-nota"><code>{d.caminho}</code> · pessoas únicas no período, pelo nosso rastreio</p>
    {!p.pessoas ? <p className="fnp-det-nota">Ninguém visitou esta página no período.</p> : <>
      <div className="fnp-grande"><b><Conta v={p.pessoas} fmt={num} /></b><span>{p.pessoas === 1 ? 'pessoa' : 'pessoas'} · {num(p.visitas)} {p.visitas === 1 ? 'visita' : 'visitas'}</span></div>
      <Degrau rotulo="Rolou 25%" v={p.r25} base={p.pessoas} />
      <Degrau rotulo="Rolou 50%" v={p.r50} base={p.pessoas} />
      <Degrau rotulo="Rolou 75%" v={p.r75} base={p.pessoas} />
      <Degrau rotulo="Rolou até o fim" v={p.r100} base={p.pessoas} />
      <Degrau rotulo="Ficou 30 s ou mais" v={p.t30} base={p.pessoas} />
      <Degrau rotulo="Ficou 1 min ou mais" v={p.t60} base={p.pessoas} />
      <Degrau rotulo="Clicou em algo" v={p.cliques} base={p.pessoas} />
      {p.form_comecou > 0 && <><h4>Formulário</h4>
        <Degrau rotulo="Começou a preencher" v={p.form_comecou} base={p.pessoas} />
        <Degrau rotulo="Enviou" v={p.form_enviou} base={p.form_comecou} dica="% de quem começou" />
        {p.cadastros > 0 && <Degrau rotulo="Cadastro confirmado" v={p.cadastros} base={p.form_enviou} />}</>}
      {(p.escolheu_plano > 0 || p.checkout > 0) && <><h4>Compra</h4>
        <Degrau rotulo="Escolheu um plano" v={p.escolheu_plano} base={p.pessoas} />
        <Degrau rotulo="Foi para o pagamento" v={p.checkout} base={p.pessoas} /></>}
      {p.video_play > 0 && <><h4>Vídeo da página</h4>
        <Degrau rotulo="Deu play" v={p.video_play} base={p.pessoas} />
        <Degrau rotulo="Viu 25%" v={p.v25} base={p.video_play} />
        <Degrau rotulo="Viu 50%" v={p.v50} base={p.video_play} />
        <Degrau rotulo="Viu 75%" v={p.v75} base={p.video_play} />
        <Degrau rotulo="Viu 95%" v={p.v95} base={p.video_play} />
        <Degrau rotulo="Viu até o fim" v={p.v100} base={p.video_play} /></>}
    </>}
    {pixelMeta.length > 0 && <PixelDaMeta l={pixelMeta} />}
  </section>
}

const NOME_DO_EVENTO: Record<string, string> = {
  PageView: 'Visualização de página', ViewContent: 'Viu conteúdo', Lead: 'Lead', CompleteRegistration: 'Cadastro completo',
  InitiateCheckout: 'Começou o pagamento', Purchase: 'Compra', StartTrial: 'Começou o Gold', Contact: 'Contato', Subscribe: 'Assinatura',
}
function PixelDaMeta({ l }: { l: Array<{ nome: string; total: number }> }) {
  const topo = l[0]?.total || 0
  return <><h4>Pixel da Meta (conta inteira)</h4>
    {l.slice(0, 8).map((e) => <Degrau key={e.nome} rotulo={NOME_DO_EVENTO[e.nome] ?? e.nome} v={e.total} base={topo} />)}</>
}
