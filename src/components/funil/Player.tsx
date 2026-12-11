/**
 * O player dos vídeos do funil (30/11/2026, Tiago: "não consigo reproduzir os criativos, as VSLs").
 * Antes era o <video controls> do navegador, e no anúncio o texto do post ficava por cima dos
 * controles. Aqui: botão grande de play, toque no vídeo pausa, barra fina de progresso que deixa
 * pular, som e tela cheia. Só um vídeo toca por vez. Se o navegador barrar o som, começa mudo
 * com o aviso "Toque para ouvir".
 *
 * 11/12/2026 (Tiago: "funil bugando no PWA... rolo a tela e o app atualiza e leva pra página inicial"): o funil do
 * Victor tem 28 anúncios em vídeo e cada um criava um <video> ao aparecer; o iPhone segura poucos e derruba o app.
 * Agora o vídeo só nasce no toque do play: até lá é a capa (uma imagem que carrega quando chega perto da tela).
 */
import { useEffect, useRef, useState, type PointerEvent as PE } from 'react'
import { flushSync } from 'react-dom'

const tempo = (s: number) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00')

export function PlayerDoFunil({ src, capa, auto = false, topo = false, rotulo }: { src: string; capa?: string; auto?: boolean; topo?: boolean; rotulo?: string }) {
  const v = useRef<HTMLVideoElement>(null)
  const caixa = useRef<HTMLDivElement>(null)
  const [tocando, setTocando] = useState(false)
  const [esperando, setEsperando] = useState(false)
  const [mudo, setMudo] = useState(false)
  const eleMutou = useRef(false)
  const [erro, setErro] = useState(false)
  const [agora, setAgora] = useState(0)
  const [total, setTotal] = useState(0)
  // o <video> só existe depois do primeiro play (ou quando o painel pede para tocar sozinho)
  const [ligado, setLigado] = useState(auto)

  const tocar = async () => {
    // primeiro toque: cria o vídeo na hora (flushSync), para o play ainda contar como gesto da pessoa (som no iPhone)
    if (!v.current) flushSync(() => setLigado(true))
    const el = v.current; if (!el) return
    document.querySelectorAll('video').forEach((o) => { if (o !== el && !o.paused) o.pause() })
    setErro(false)
    if (!eleMutou.current) el.muted = false
    try { await el.play() } catch {
      try { el.muted = true; await el.play() } catch { setErro(true) }
    }
  }
  const alternar = () => { const el = v.current; if (!el) return; if (el.paused) void tocar(); else el.pause() }
  useEffect(() => { if (auto) { if (!ligado) setLigado(true); else void tocar() } }, [auto, src, ligado]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { v.current?.pause() }, [])

  const pular = (e: PE<HTMLDivElement>) => {
    const el = v.current; if (!el || !total) return
    const r = e.currentTarget.getBoundingClientRect()
    el.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * total
    setAgora(el.currentTime)
  }
  const telaCheia = () => {
    const el = v.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null
    if (!el) return
    if (document.fullscreenElement) { void document.exitFullscreen(); return }
    if (el.requestFullscreen) void el.requestFullscreen().catch(() => el.webkitEnterFullscreen?.())
    else el.webkitEnterFullscreen?.()
  }
  const p = total ? (agora / total) * 100 : 0

  return <div ref={caixa} className={`fnv ${tocando ? 'tocando' : ''} ${topo ? 'topo' : ''}`} onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
    {!ligado ? (capa ? <img className="fnv-capa" src={capa} alt="" loading="lazy" decoding="async" draggable={false} onClick={() => void tocar()} /> : null) : <video ref={v} src={src} poster={capa || undefined} playsInline preload="metadata"
      onClick={alternar}
      onPlay={() => setTocando(true)} onPause={() => setTocando(false)} onEnded={() => setTocando(false)}
      onWaiting={() => setEsperando(true)} onPlaying={() => setEsperando(false)} onCanPlay={() => setEsperando(false)}
      onLoadedMetadata={(e) => setTotal(e.currentTarget.duration)} onDurationChange={(e) => setTotal(e.currentTarget.duration)}
      onTimeUpdate={(e) => setAgora(e.currentTarget.currentTime)} onVolumeChange={(e) => setMudo(e.currentTarget.muted)} onError={() => setErro(true)} />}
    {!tocando && !erro && <button className="fnv-play" onClick={() => void tocar()} aria-label="Assistir"><span>▶</span>{rotulo && <small>{rotulo}</small>}</button>}
    {tocando && esperando && <span className="fnv-girando" aria-hidden="true" />}
    {erro && <button className="fnv-erro" onClick={() => void tocar()}>Não carregou. Toque para tentar de novo</button>}
    {tocando && mudo && !eleMutou.current && <button className="fnv-som-aviso" onClick={() => { const el = v.current; if (el) el.muted = false }}>🔇 Toque para ouvir</button>}
    {ligado && <div className="fnv-barra">
      <button onClick={alternar} aria-label={tocando ? 'Pausar' : 'Tocar'}>{tocando ? '❚❚' : '▶'}</button>
      <div className="fnv-trilho" onPointerDown={pular} role="slider" aria-label="Posição do vídeo" aria-valuemin={0} aria-valuemax={Math.round(total)} aria-valuenow={Math.round(agora)}><i style={{ width: `${p}%` }} /></div>
      <span className="fnv-tempo">{tempo(agora)} / {tempo(total)}</span>
      <button onClick={() => { const el = v.current; if (el) { el.muted = !el.muted; eleMutou.current = el.muted } }} aria-label={mudo ? 'Ligar o som' : 'Tirar o som'}>{mudo ? '🔇' : '🔊'}</button>
      <button onClick={telaCheia} aria-label="Tela cheia">⤢</button>
    </div>}
  </div>
}
