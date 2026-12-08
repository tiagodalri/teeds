/**
 * Funil › Retenção da VSL (04/12/2026, Tiago: "no funil, as métricas certinho como se fosse estilo vturb,
 * bem completo, do Victor e do Naor: a % que viram do vídeo, quantas pessoas saíram em cada parte").
 *
 * Os vídeos da /<parceiro>/trafego (quizDoTrafego.ts), um por vez:
 *  - os números do topo: plays, pessoas, taxa de play, engajamento, tempo médio, com som, botão e clique;
 *  - a curva segundo a segundo (vsl_vistas, desde 04/12), com som, celular e computador, o botão marcado;
 *    passar o mouse mostra o quadro do vídeo, a frase falada e quantos saíram ali; clicar toca dali;
 *  - onde mais gente sai (janelas de 10 s), o roteiro com a % que ouviu cada frase e os cortes por
 *    aparelho, origem e dia;
 *  - os marcos antigos (0/25/50/75/100% e botão, desde 17/11), que valem antes da curva fina existir.
 * Transcrição e miniaturas: public/aulas-globalfly/vsl/retencao/<chave>/dados.json (preparar.py).
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { FunilApi, RetencaoDaVsl, VideoRetencao } from '../../core/teeds/funil'
import { PAGINAS_DE_TRAFEGO, type VideoDoQuiz } from '../../core/teeds/quizDoTrafego'
import { chaveDoVideo } from '../../core/teeds/vslRetencao'
import { nomeDoCanal } from '../../core/teeds/central'
import './retencao.css'

interface DadosDoVideo {
  chave: string; duracao: number; trechos: Array<[number, number, string]>
  miniaturas: { arquivo: string; passo: number; largura: number; altura: number; colunas: number; total: number }
}
interface VideoDaPagina { chave: string; nome: string; etapa: number; video: VideoDoQuiz }

const hojeMenos = (d: number) => { const x = new Date(Date.now() - d * 864e5); return new Date(x.getTime() - x.getTimezoneOffset() * 6e4).toISOString().slice(0, 10) }
const INT = (x: number) => Math.round(x).toLocaleString('pt-BR')
const PCT = (x: number, casas = 1) => `${(Number.isFinite(x) ? x : 0).toLocaleString('pt-BR', { maximumFractionDigits: casas, minimumFractionDigits: 0 })}%`
const div = (a: number, b: number) => (b > 0 ? a / b : 0)
export const relogio = (s: number) => { const t = Math.max(0, Math.round(s)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` }

/** Os vídeos do quiz do parceiro, com a etapa em que tocam (9, 12 e 15 no quiz de 3 vídeos; 15 no de vídeo único). */
function videosDoParceiro(parceiro: string): VideoDaPagina[] {
  const p = PAGINAS_DE_TRAFEGO[parceiro]
  if (p?.quiz) {
    const v = p.quiz.videos
    if (v.length === 1) return [{ chave: chaveDoVideo(v[0].src), nome: 'VSL (no aprovado)', etapa: 15, video: v[0] }]
    const nomes = ['Parte 1 · a história', 'Parte 2 · as lives', 'Parte 3 · o aprovado']
    return v.map((x, i) => ({ chave: chaveDoVideo(x.src), nome: nomes[i] ?? `Vídeo ${i + 1}`, etapa: [9, 12, 15][i] ?? 15, video: x }))
  }
  if (p?.vsl) return [{ chave: chaveDoVideo(p.vsl.src), nome: 'VSL única', etapa: 0, video: p.vsl }]
  return []
}

/** As janelas de 10 s com mais saída (sem sobrepor), antes do botão: o que o roteiro precisa olhar. */
function ondeSaem(curva: number[], botaoAos: number, base: number) {
  const fim = Math.min(curva.length - 1, botaoAos > 0 ? Math.floor(botaoAos) : curva.length - 1)
  const janelas: Array<{ de: number; ate: number; saiu: number }> = []
  for (let t = 0; t + 10 <= fim; t++) janelas.push({ de: t, ate: t + 10, saiu: curva[t] - curva[t + 10] })
  janelas.sort((a, b) => b.saiu - a.saiu)
  const escolhidas: typeof janelas = []
  for (const j of janelas) {
    if (j.saiu <= 0 || escolhidas.length >= 6) break
    if (escolhidas.some((e) => j.de < e.ate && e.de < j.ate)) continue
    escolhidas.push(j)
  }
  return escolhidas.map((j) => ({ ...j, pct: div(j.saiu, base) * 100 }))
}

const fraseEm = (d: DadosDoVideo | null, s: number) => d?.trechos.find(([a, b]) => s >= a && s < b)?.[2] ?? d?.trechos.filter(([a]) => a <= s).pop()?.[2] ?? ''

function Miniatura({ dados, chave, s, largura = 160 }: { dados: DadosDoVideo | null; chave: string; s: number; largura?: number }) {
  if (!dados) return null
  const m = dados.miniaturas
  const i = Math.min(m.total - 1, Math.max(0, Math.round(s / m.passo)))
  const esc = largura / m.largura
  return <span className="rv-mini" style={{
    width: largura, height: Math.round(m.altura * esc),
    backgroundImage: `url(/aulas-globalfly/vsl/retencao/${chave}/${m.arquivo})`,
    backgroundSize: `${m.colunas * m.largura * esc}px auto`,
    backgroundPosition: `-${(i % m.colunas) * m.largura * esc}px -${Math.floor(i / m.colunas) * m.altura * esc}px`,
  }} />
}

/** 04/12/2026: no celular a miniatura dos trechos é menor (o texto ficava numa coluna de 5 palavras) */
const celular = typeof matchMedia !== 'undefined' && matchMedia('(max-width: 760px)').matches

type Serie = 'todos' | 'som' | 'celular' | 'computador'
const SERIES: Array<[Serie, string]> = [['todos', 'Todos'], ['som', 'Com som'], ['celular', 'Celular'], ['computador', 'Computador']]

function Curva({ v, botaoAos, dados, chave, series, aoClicar }: {
  v: VideoRetencao; botaoAos: number; dados: DadosDoVideo | null; chave: string; series: Set<Serie>; aoClicar: (s: number) => void
}) {
  // a largura de verdade do quadro: com viewBox fixo e preserveAspectRatio="none" os números dos eixos esticavam
  const caixa = useRef<HTMLDivElement>(null)
  const [W, setW] = useState(1000)
  useEffect(() => {
    const el = caixa.current; if (!el) return
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, Math.round(e.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const H = 300, PE = 44, PB = 26, PT = 12, PD = 12
  const dur = Math.max(1, v.curva.length - 1)
  const base = v.curva[0] || v.pessoas || 1
  const x = (s: number) => PE + (s / dur) * (W - PE - PD)
  const y = (p: number) => PT + (1 - p / 100) * (H - PT - PB)
  const linhas: Record<Serie, number[]> = { todos: v.curva, som: v.curva_som, celular: v.curva_celular, computador: v.curva_computador }
  const baseDe: Record<Serie, number> = { todos: base, som: v.curva_som[0] || 1, celular: v.curva_celular[0] || 1, computador: v.curva_computador[0] || 1 }
  const caminho = (a: number[], b: number) => a.map((n, s) => `${s ? 'L' : 'M'}${x(s).toFixed(1)},${y(div(n, b) * 100).toFixed(1)}`).join('')
  const area = `${caminho(v.curva, base)}L${x(dur)},${y(0)}L${x(0)},${y(0)}Z`
  const [mira, setMira] = useState<number | null>(null)
  const svg = useRef<SVGSVGElement>(null)
  const mover = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * W
    setMira(Math.round(Math.min(dur, Math.max(0, ((px - PE) / (W - PE - PD)) * dur))))
  }
  // no celular (gráfico estreito) um rótulo de tempo a cada dois: eles se encostavam
  const passo = (dur > 420 ? 60 : dur > 180 ? 30 : 15) * (W < 420 ? 2 : 1)
  const m = mira ?? 0
  const aqui = v.curva[m] ?? 0, antes = v.curva[Math.max(0, m - 10)] ?? aqui
  const somAqui = v.curva_som[m] ?? 0, baseSom = v.curva_som[0] || 0
  return <div className="rv-curva" ref={caixa}>
    <svg ref={svg} viewBox={`0 0 ${W} ${H}`} width={W} height={H} onPointerMove={mover} onPointerDown={mover} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setMira(null) }}
      onClick={() => mira != null && aoClicar(mira)} role="img" aria-label="Retenção do vídeo segundo a segundo">
      <defs><linearGradient id="rv-grad" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#F0C463" stopOpacity=".38" /><stop offset="1" stopColor="#F0C463" stopOpacity="0" /></linearGradient></defs>
      {[0, 25, 50, 75, 100].map((p) => <g key={p}><line x1={PE} x2={W - PD} y1={y(p)} y2={y(p)} className="rv-grade" /><text x={PE - 8} y={y(p) + 4} className="rv-eixo" textAnchor="end">{p}%</text></g>)}
      {Array.from({ length: Math.floor(dur / passo) + 1 }, (_, i) => i * passo).map((s) => <text key={s} x={x(s)} y={H - 6} className="rv-eixo" textAnchor="middle">{relogio(s)}</text>)}
      {botaoAos > 0 && botaoAos <= dur && <g><line x1={x(botaoAos)} x2={x(botaoAos)} y1={PT} y2={H - PB} className="rv-botao" /><text x={x(botaoAos) - 6} y={PT + 12} className="rv-botao-txt" textAnchor="end">botão {relogio(botaoAos)}</text></g>}
      {series.has('todos') && <path d={area} fill="url(#rv-grad)" />}
      {series.has('todos') && <path d={caminho(v.curva, base)} className="rv-l rv-l-todos" />}
      {(['som', 'celular', 'computador'] as Serie[]).filter((k) => series.has(k) && linhas[k]?.[0]).map((k) => <path key={k} d={caminho(linhas[k], baseDe[k])} className={`rv-l rv-l-${k}`} />)}
      {mira != null && <g><line x1={x(m)} x2={x(m)} y1={PT} y2={H - PB} className="rv-mira" /><circle cx={x(m)} cy={y(div(aqui, base) * 100)} r={5} className="rv-ponto" /></g>}
    </svg>
    {mira != null && <div className="rv-dica" style={x(m) / W < 0.62 ? { left: `calc(${(x(m) / W) * 100}% + 14px)` } : { right: `calc(${100 - (x(m) / W) * 100}% + 14px)` }}>
      <Miniatura dados={dados} chave={chave} s={m} />
      <b>{relogio(m)} · {PCT(div(aqui, base) * 100)} ainda assistindo</b>
      <span>{INT(aqui)} de {INT(base)} pessoas{m >= 10 && antes > aqui ? ` · ${INT(antes - aqui)} saíram nos últimos 10 s` : ''}</span>
      {baseSom > 0 && <span className="rv-dica-som">Com som: {PCT(div(somAqui, baseSom) * 100)} ({INT(somAqui)} de {INT(baseSom)})</span>}
      {fraseEm(dados, m) && <q>{fraseEm(dados, m)}</q>}
      <small>Clique para assistir deste ponto</small>
    </div>}
  </div>
}

function Faixas({ f, rotulo }: { f: { p0: number; p25: number; p50: number; p75: number; p100: number; botao: number }; rotulo: string }) {
  const b = f.p0 || 1
  const itens: Array<[string, number]> = [['Deram play', f.p0], ['25%', f.p25], ['50%', f.p50], ['75%', f.p75], ['Botão', f.botao], ['Até o fim', f.p100]]
  return <div className="rv-faixas" aria-label={rotulo}>
    {itens.map(([n, v]) => <div key={n}><i style={{ height: `${Math.max(3, div(v, b) * 100)}%` }} /><b>{PCT(div(v, b) * 100, 0)}</b><small>{n}</small><span>{INT(v)}</span></div>)}
  </div>
}

export function RetencaoDaVsl({ api, parceiro, periodo, desde }: { api: FunilApi; parceiro: string; periodo: number; desde?: string | null }) {
  const lista = useMemo(() => videosDoParceiro(parceiro), [parceiro])
  const [r, setR] = useState<RetencaoDaVsl | null>(null)
  const [erro, setErro] = useState('')
  const [sel, setSel] = useState(0)
  const [series, setSeries] = useState<Set<Serie>>(() => new Set<Serie>(['todos', 'som']))
  const [dados, setDados] = useState<Record<string, DadosDoVideo | null>>({})
  const player = useRef<HTMLVideoElement>(null)
  const [tocando, setTocando] = useState<number | null>(null)
  const [semAcesso, setSemAcesso] = useState(false)

  useEffect(() => { setSel(0) }, [parceiro])
  useEffect(() => {
    if (!api.retencao) return
    let vivo = true, t = 0
    // trocou de parceiro ou de período: some o número velho e aparece o "lendo"
    setR(null); setErro('')
    const de = desde && desde > hojeMenos(periodo - 1) ? desde : hojeMenos(periodo - 1)
    const buscar = () => api.retencao!(parceiro, de, hojeMenos(0))
      .then((x) => { if (vivo) { setR(x); setErro('') } })
      .catch((e) => {
        if (!vivo) return
        const msg = String(e?.message ?? e)
        // o admin do parceiro sem acesso total: a função recusa sempre; não adianta tentar de novo
        if (/administrador geral/i.test(msg)) { setSemAcesso(true); window.clearInterval(t) } else setErro(msg)
      })
    void buscar()
    t = window.setInterval(buscar, 60_000)
    return () => { vivo = false; window.clearInterval(t) }
  }, [api, parceiro, periodo, desde])
  useEffect(() => {
    for (const v of lista) {
      if (v.chave in dados) continue
      setDados((d) => ({ ...d, [v.chave]: null }))
      void fetch(`/aulas-globalfly/vsl/retencao/${v.chave}/dados.json`).then((x) => (x.ok ? x.json() : null)).then((j) => setDados((d) => ({ ...d, [v.chave]: j }))).catch(() => { /* sem transcrição */ })
    }
  }, [lista]) // eslint-disable-line react-hooks/exhaustive-deps

  if (semAcesso) return <div className="fe-visao rv"><p className="rv-vazio">A retenção da VSL é só do administrador geral.</p></div>
  if (!lista.length) return <div className="fe-visao rv"><p className="rv-vazio">Este parceiro ainda não tem VSL na /trafego.</p></div>
  const atual = lista[Math.min(sel, lista.length - 1)]
  const v = r?.videos.find((x) => x.video === atual.chave) ?? null
  const fx = r?.faixas[String(atual.etapa)]
  const d = dados[atual.chave] ?? null
  const botaoAos = atual.video.botaoAos
  // quem podia dar play: quem chegou à etapa do vídeo (9 e 12: o quiz-video; 15: os aprovados), contado só desde o
  // 1º play gravado, para comparar o mesmo período dos plays
  const podiam = atual.etapa > 0 ? r?.chegaram[String(atual.etapa)] ?? 0 : 0
  const rotuloPodiam = atual.etapa === 15 ? 'aprovados no quiz' : `que chegaram a este vídeo`
  const base = v ? v.curva[0] || v.pessoas : 0
  const em = (s: number) => (v ? v.curva[Math.min(v.curva.length - 1, s)] ?? 0 : 0)
  const saidas = v ? ondeSaem(v.curva, botaoAos, base) : []
  const tocarDe = (s: number) => {
    setTocando(s)
    window.setTimeout(() => { const p = player.current; if (p) { p.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); p.currentTime = s; void p.play().catch(() => undefined) } }, 30)
  }
  const previa = atual.video.previa ?? (/\.m3u8/.test(atual.video.src) ? '' : atual.video.src)
  const alternar = (k: Serie) => setSeries((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n })

  return <div className="fe-visao rv">
    <header className="rv-topo">
      <div>
        <span className="rv-rot">Retenção da VSL · /{parceiro}/trafego</span>
        <h3>{PAGINAS_DE_TRAFEGO[parceiro]?.nome ?? parceiro}</h3>
      </div>
      <div className="rv-videos" role="tablist" aria-label="Vídeo">
        {lista.map((x, i) => <button key={x.chave} role="tab" aria-selected={i === sel} className={i === sel ? 'on' : ''} onClick={() => { setSel(i); setTocando(null) }}>
          <img src={x.video.capa} alt="" /><span><b>{x.nome}</b><small>{relogio(x.video.duracao)} · botão {relogio(x.video.botaoAos)}</small></span>
        </button>)}
      </div>
    </header>
    {!r && !erro && <p className="rv-vazio">Lendo os números da VSL…</p>}
    {erro && <p className="rv-erro">Não consegui ler a retenção agora ({erro}). Tento de novo em 1 minuto.</p>}

    <section className="rv-kpis">
      {([
        ['Plays', v ? INT(v.plays) : '—', v && v.plays > v.pessoas ? `${INT(v.plays - v.pessoas)} assistiram de novo` : 'cada vez que o vídeo começou'],
        ['Pessoas únicas', v ? INT(v.pessoas) : '—', v && podiam ? `taxa de play ${PCT(Math.min(100, div(v.pessoas, podiam) * 100))} dos ${INT(podiam)} ${rotuloPodiam}` : podiam ? `${INT(podiam)} ${rotuloPodiam}` : 'quem deu play'],
        ['Engajamento', v ? PCT(div(v.media_seg, v.duracao) * 100) : '—', 'quanto do vídeo, em média, cada pessoa viu'],
        ['Tempo médio', v ? relogio(v.media_seg) : '—', v ? `de ${relogio(v.duracao)} · ${relogio(v.media_tocado)} tocando (com repetições)` : ''],
        ['Com som', v ? PCT(div(v.com_som, v.pessoas) * 100) : '—', v ? `${INT(v.com_som)} ouviram; o resto ficou no mudo` : ''],
        ['Viram o botão', v ? PCT(div(v.botao, v.pessoas) * 100) : '—', v ? `${INT(v.botao)} chegaram a ${relogio(botaoAos)} com som (no mudo o botão não aparece)` : `aparece aos ${relogio(botaoAos)}, com som`],
        ['Clicaram', v ? INT(v.clicou) : '—', v ? `${PCT(div(v.clicou, v.pessoas) * 100)} de quem deu play · ${PCT(div(v.clicou, v.botao) * 100)} de quem viu o botão` : ''],
      ] as Array<[string, string, string]>).map(([n, val, sub]) => <div key={n}><small>{n}</small><b>{val}</b><span>{sub}</span></div>)}
    </section>

    <section className="rv-bloco">
      <header>
        <div><span className="rv-rot">Segundo a segundo</span><h4>Quantos ainda estão assistindo em cada momento</h4></div>
        <div className="rv-series">{SERIES.map(([k, n]) => <button key={k} className={`rv-chip rv-c-${k} ${series.has(k) ? 'on' : ''}`} onClick={() => alternar(k)}><i />{n}</button>)}</div>
      </header>
      {v ? <Curva v={v} botaoAos={botaoAos} dados={d} chave={atual.chave} series={series} aoClicar={tocarDe} />
        : r && <p className="rv-vazio">{r.desde ? `Nenhum play deste vídeo no período escolhido. A curva segundo a segundo grava desde ${new Date(r.desde).toLocaleDateString('pt-BR')}.` : 'A curva segundo a segundo aparece com o primeiro play gravado.'} Os marcos abaixo mostram o histórico.</p>}
      {v && <div className="rv-marcos">
        {([[3, 'Ficaram 3 s'], [30, '30 s'], [60, '1 min'], [Math.round(v.duracao * 0.5), 'Metade']] as Array<[number, string]>).map(([s, n]) =>
          <div key={n}><small>{n} <em>{relogio(s)}</em></small><b>{PCT(div(em(s), base) * 100)}</b></div>)}
        <div><small>Viram o botão <em>{relogio(botaoAos)}</em></small><b>{PCT(div(v.botao, base) * 100)}</b></div>
        <div><small>Até o fim <em>{relogio(Math.floor(v.duracao))}</em></small><b>{PCT(div(em(Math.floor(v.duracao)), base) * 100)}</b></div>
      </div>}
    </section>

    {(tocando != null || saidas.length > 0) && <div className="rv-duas">
      <section className="rv-bloco">
        <header><div><span className="rv-rot">Onde mais gente sai</span><h4>Os trechos de 10 s com mais saída antes do botão</h4></div></header>
        {saidas.length ? <ol className="rv-saidas">
          {saidas.map((j) => <li key={j.de}>
            <button onClick={() => tocarDe(j.de)} title="Assistir este trecho"><Miniatura dados={d} chave={atual.chave} s={j.de + 5} largura={celular ? 88 : 128} /></button>
            <div><b>{relogio(j.de)} – {relogio(j.ate)}{j.de < 10 ? <small className="rv-gancho"> · gancho</small> : null}</b><span className="rv-perda">−{PCT(j.pct)} · {INT(j.saiu)} {j.saiu === 1 ? 'pessoa saiu' : 'pessoas saíram'}</span>
              {fraseEm(d, j.de + 3) && <q>{fraseEm(d, j.de + 3)}</q>}</div>
          </li>)}
        </ol> : <p className="rv-vazio">Ainda sem saída antes do botão no período.</p>}
      </section>
      <section className="rv-bloco rv-tocador">
        <header><div><span className="rv-rot">Assistir</span><h4>{tocando != null ? `A partir de ${relogio(tocando)}` : 'Clique na curva ou num trecho'}</h4></div></header>
        {previa ? <video ref={player} src={previa} poster={atual.video.capa} controls playsInline preload="metadata" /> : <p className="rv-vazio">Este vídeo só existe em HLS; falta a cópia leve para tocar aqui.</p>}
      </section>
    </div>}

    {d && v && <section className="rv-bloco">
      <header><div><span className="rv-rot">Roteiro com retenção</span><h4>A % que ainda estava assistindo em cada frase</h4></div>
        <small className="rv-nota">Vermelho: frase em que saíram 3% ou mais até a próxima. Clique no tempo para assistir.</small></header>
      <ol className="rv-roteiro">
        {d.trechos.map(([a, , t], i) => {
          const p = div(em(Math.floor(a)), base) * 100
          const prox = d.trechos[i + 1]?.[0] ?? v.duracao
          const perdeu = div(em(Math.floor(a)) - em(Math.floor(prox)), base) * 100
          return <li key={i} className={perdeu >= 3 ? 'forte' : perdeu >= 1.5 ? 'medio' : ''}>
            <button onClick={() => tocarDe(a)}>{relogio(a)}</button>
            <i style={{ width: `${p}%` }} /><b>{PCT(p, 0)}</b><span>{t}</span>{perdeu >= 0.5 && <em>−{PCT(perdeu)}</em>}
          </li>
        })}
      </ol>
    </section>}

    {v && <div className="rv-duas">
      <section className="rv-bloco">
        <header><div><span className="rv-rot">Por aparelho</span><h4>Celular x computador</h4></div></header>
        <table className="rv-tab"><thead><tr><th>Aparelho</th><th>Pessoas</th><th>Tempo médio</th><th>Viram o botão</th><th>Clicaram</th></tr></thead>
          <tbody>{(v.por_aparelho ?? []).map((a) => <tr key={a.nome}><td>{a.nome === 'celular' ? 'Celular' : a.nome === 'computador' ? 'Computador' : a.nome === 'tablet' ? 'Tablet' : 'Outro'}</td><td>{INT(a.pessoas)}</td><td>{relogio(a.media_seg)}</td><td>{PCT(div(a.botao, a.pessoas) * 100)}</td><td>{INT(a.clicou)}</td></tr>)}</tbody></table>
      </section>
      <section className="rv-bloco">
        <header><div><span className="rv-rot">Por origem</span><h4>De onde veio quem assistiu</h4></div></header>
        <table className="rv-tab"><thead><tr><th>Origem</th><th>Pessoas</th><th>Tempo médio</th><th>Viram o botão</th><th>Clicaram</th></tr></thead>
          <tbody>{(v.por_origem ?? []).map((o) => <tr key={`${o.canal}|${o.conteudo}`}><td>{nomeDoCanal(o.canal)}{o.conteudo ? <small> · {o.conteudo}</small> : null}</td><td>{INT(o.pessoas)}</td><td>{relogio(o.media_seg)}</td><td>{PCT(div(o.botao, o.pessoas) * 100)}</td><td>{INT(o.clicou)}</td></tr>)}</tbody></table>
      </section>
    </div>}

    {v && (v.por_dia?.length ?? 0) > 1 && <section className="rv-bloco">
      <header><div><span className="rv-rot">Por dia</span><h4>Pessoas e tempo médio</h4></div></header>
      <div className="rv-dias">{(v.por_dia ?? []).map((x) => { const maior = Math.max(...(v.por_dia ?? []).map((y) => y.pessoas), 1); return <div key={x.dia} title={`${x.pessoas} pessoas · ${relogio(x.media_seg)} em média`}><i style={{ height: `${Math.max(4, (x.pessoas / maior) * 100)}%` }} /><b>{INT(x.pessoas)}</b><small>{x.dia.slice(8, 10)}/{x.dia.slice(5, 7)}</small></div> })}</div>
    </section>}

    {fx && fx.p0 > 0 && <section className="rv-bloco">
      <header><div><span className="rv-rot">Histórico em marcos</span><h4>Até onde chegaram (25/50/75%), no período escolhido</h4></div>
        <small className="rv-nota">Contado pelos marcos que o player grava desde 17/11. É mais grosso que a curva, mas cobre o período todo.</small></header>
      <Faixas f={fx} rotulo="Marcos do vídeo" />
    </section>}
  </div>
}
