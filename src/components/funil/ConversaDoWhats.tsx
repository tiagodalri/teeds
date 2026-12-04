/**
 * A conversa do WhatsApp no editor de funis (04/12/2026, Tiago: "construir o fluxo de atendimento dele no
 * wpp… quero já ir visualizando o funil certinho todo detalhado"). O atendimento do Victor é feito de áudio,
 * vídeo, imagem e link, então cada mensagem tem um tipo e aparece como no WhatsApp de verdade:
 * - texto: *negrito*, _itálico_, links clicáveis em azul e a prévia do link (título e site) em cima;
 * - audio: o balão de áudio com a onda, a duração e a foto do Victor; toca de verdade no painel;
 * - video: a capa com o play e a duração; no painel, toca ali mesmo;
 * - imagem: a imagem com a hora por cima.
 * No cartão do quadro (mini) nada toca e nada carrega além das capas.
 */
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import './conversa-whats.css'

export type MensagemDoWhats = Record<string, unknown>
const txt = (o: MensagemDoWhats, k: string) => (typeof o[k] === 'string' ? (o[k] as string) : '')

/** Só um áudio ou vídeo toca por vez na conversa inteira. */
let tocandoAgora: HTMLMediaElement | null = null
function soEste(el: HTMLMediaElement) { if (tocandoAgora && tocandoAgora !== el) tocandoAgora.pause(); tocandoAgora = el }

const URL_RE = /((?:https?:\/\/|www\.)[^\s]+|(?:[a-z0-9-]+\.)+(?:com|com\.br|ly|io)(?:\/[^\s]*)?)/gi

/** Texto com *negrito*, _itálico_ e links clicáveis. */
function comLinks(t: string, formatar: (s: string) => ReactNode): ReactNode {
  const partes = t.split(URL_RE)
  return partes.map((p, i) => {
    if (i % 2 === 0) return <Fragment key={i}>{formatar(p)}</Fragment>
    const href = /^https?:\/\//i.test(p) ? p : `https://${p}`
    return <a key={i} className="fw-link" href={href} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>{p}</a>
  })
}

/** A onda do áudio: barras fixas para cada arquivo (não muda a cada desenho). */
function ondaDe(semente: string, n = 34) {
  let h = 2166136261
  for (const c of semente) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  const r: number[] = []
  for (let i = 0; i < n; i++) { h = Math.imul(h ^ (h >>> 13), 1274126177); r.push(28 + (((h >>> 0) % 1000) / 1000) * 72) }
  return r
}
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

function BolhaDeAudio({ m, mini, foto, hora }: { m: MensagemDoWhats; mini?: boolean; foto?: string; hora: string }) {
  const el = useRef<HTMLAudioElement>(null)
  const [tocando, setTocando] = useState(false)
  const [pos, setPos] = useState(0)
  const [total, setTotal] = useState(0)
  const onda = ondaDe(txt(m, 'midia') || txt(m, 'duracao'))
  const encaminhada = txt(m, 'encaminhada') === 'sim'
  const parte = total > 0 ? pos / total : 0
  useEffect(() => () => { el.current?.pause() }, [])
  const alternar = (e: React.MouseEvent) => {
    e.stopPropagation()
    const a = el.current; if (!a) return
    if (a.paused) { soEste(a); void a.play().catch(() => setTocando(false)) } else a.pause()
  }
  return <div className="fw-audio">
    <button type="button" className="fw-audio-play" onClick={mini ? undefined : alternar} aria-label={tocando ? 'Pausar o áudio' : 'Ouvir o áudio'} tabIndex={mini ? -1 : 0}>
      {tocando ? <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
        : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" /></svg>}
    </button>
    <div className="fw-audio-meio">
      <div className="fw-onda" aria-hidden="true">
        {onda.map((h, i) => <i key={i} style={{ height: `${h}%` }} className={i / onda.length < parte ? 'ouvida' : ''} />)}
        <b className="fw-onda-bola" style={{ left: `${Math.min(100, parte * 100)}%` }} />
      </div>
      <div className="fw-audio-pe"><span>{tocando || pos > 0 ? mmss(pos) : txt(m, 'duracao') || (total ? mmss(total) : '0:00')}</span><span>{hora}</span></div>
    </div>
    {encaminhada
      ? <span className="fw-audio-mic encaminhada" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.9V21h2v-2.1A7 7 0 0 0 19 12z" /></svg></span>
      : <span className="fw-audio-foto" aria-hidden="true">{foto && <img src={foto} alt="" loading="lazy" decoding="async" draggable={false} />}<em><svg viewBox="0 0 24 24"><path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.9V21h2v-2.1A7 7 0 0 0 19 12z" /></svg></em></span>}
    {!mini && txt(m, 'midia') && <audio ref={el} src={txt(m, 'midia')} preload="metadata"
      onPlay={() => setTocando(true)} onPause={() => setTocando(false)} onEnded={() => { setTocando(false); setPos(0) }}
      onLoadedMetadata={(e) => setTotal(e.currentTarget.duration || 0)} onTimeUpdate={(e) => setPos(e.currentTarget.currentTime)} />}
  </div>
}

function BolhaDeVideo({ m, mini }: { m: MensagemDoWhats; mini?: boolean }) {
  const [aberto, setAberto] = useState(false)
  const v = useRef<HTMLVideoElement>(null)
  const deitado = txt(m, 'formato') === 'deitado'
  useEffect(() => () => { v.current?.pause() }, [])
  return <div className={`fw-video ${deitado ? 'deitado' : ''}`}>
    {aberto && !mini && txt(m, 'midia')
      ? <video ref={v} src={txt(m, 'midia')} poster={txt(m, 'capa') || undefined} controls autoPlay playsInline onPlay={(e) => soEste(e.currentTarget)} onClick={(e) => e.stopPropagation()} />
      : <button type="button" className="fw-video-capa" onClick={mini ? undefined : (e) => { e.stopPropagation(); setAberto(true) }} tabIndex={mini ? -1 : 0} aria-label="Ver o vídeo">
        {txt(m, 'capa') ? <img src={txt(m, 'capa')} alt="" loading="lazy" decoding="async" draggable={false} /> : <span className="fw-video-vazio">Vídeo</span>}
        <span className="fw-video-play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z" /></svg></span>
        <span className="fw-video-dur"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v2.5l4-2.5v10l-4-2.5V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></svg>{txt(m, 'duracao')}</span>
      </button>}
  </div>
}

export function ConversaDoWhats({ mensagens, mini, foto, formatar }: { mensagens: MensagemDoWhats[]; mini?: boolean; foto?: string; formatar: (s: string) => ReactNode }) {
  return <>{mensagens.map((m, i) => {
    const eu = txt(m, 'de') === 'cliente'
    const tipo = txt(m, 'tipo') || 'texto'
    const hora = txt(m, 'hora') || `19:${String(i).padStart(2, '0')}`
    const encaminhada = txt(m, 'encaminhada') === 'sim'
    const texto = txt(m, 'texto')
    const previa = txt(m, 'previa').split('|').map((s) => s.trim()).filter(Boolean)
    const midia = tipo === 'video' || tipo === 'imagem'
    return <div key={i} className={`fm-bolha fw-bolha ${eu ? 'eu' : 'gf'} t-${tipo}`}>
      {encaminhada && <span className="fw-encaminhada"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 5l7 7-7 7v-4c-5 0-8.5 1.5-11 5 1-5 4-10 11-11z" /></svg>Encaminhada</span>}
      {tipo === 'audio' && <BolhaDeAudio m={m} mini={mini} foto={foto} hora={hora} />}
      {tipo === 'video' && <BolhaDeVideo m={m} mini={mini} />}
      {tipo === 'imagem' && txt(m, 'midia') && <img className="fw-imagem" src={txt(m, 'midia')} alt="" loading="lazy" decoding="async" draggable={false} />}
      {previa.length > 0 && <div className="fw-previa"><b>{previa[0]}</b>{previa[1] && <small><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>{previa[1]}</small>}</div>}
      {texto && <div className="fw-texto">{texto.split('\n').map((l, j) => <p key={j}>{l ? comLinks(l, formatar) : '\u00a0'}</p>)}</div>}
      {tipo !== 'audio' && <small className={`fw-hora ${midia && !texto ? 'sobre' : ''}`}>{txt(m, 'editada') === 'sim' && 'Editada '}{hora}{eu && <span className="fw-tiques" aria-hidden="true">✓✓</span>}</small>}
    </div>
  })}</>
}
