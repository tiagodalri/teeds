import { createContext, useContext, useEffect, useRef, useState, type CSSProperties, type PointerEvent as PEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { Track } from 'livekit-client'
import {
  definirCantoDoPlayer, definirModoDoTreino, definirTamanhoDoTreino, mandarNoTreino, sairDoTreino, treinoTrocouDeTela, useTreino,
  cantoDoTreino, liberarSomDoTreino, type EstadoDoTreino, type ModoDoTreino,
} from '../../core/live/treino'
import { falarComoApresentador, useSimulacao, type MensagemSimulada } from '../../core/live/simulacao'
import { Icone, abrirPorCima, podeAbrirPorCima, useCelular, useLargo } from './AoVivo'
import './aovivo.css'
import { naPagina as emPxDaPagina } from '../../core/escala'
import { alternarMudoDoTreino, definirVolumeDoTreino, religarSomDoTreino, useVolumeDoTreino, volumeAjustavel } from '../../core/live/volumeDoTreino'
import { FAMILIA_GF } from '../../marca'
import { PalcoLadoALado } from './PalcoLadoALado'
import { BotaoDeEmoji, PainelDeEmoji, useEmojiNoCampo } from '../emoji/SeletorDeEmoji'

/**
 * A sala de treino fora da página "Ao vivo" (20/10/2026, pedido do Tiago:
 * "tudo o que a live tem"): janela flutuante que se arrasta e gruda no
 * canto, miniatura no celular (com o chat numa folha), ao lado do gráfico
 * no computador largo, só o áudio, e janela por cima de outros apps.
 *
 * Vale para os dois lados: o GF Member continua assistindo enquanto opera,
 * e o admin continua no ar enquanto navega pela plataforma (a câmera, a tela
 * e a simulação ficam no módulo `treino.ts`, não na página).
 */

const fmt = (n: number) => n.toLocaleString('pt-BR')

/**
 * Modo aluno da equipe (26/11/2026): a tela do aluno de verdade (AssistirTreino), alimentada com o
 * estado de quem comanda visto como aluno. Fora do modo aluno, cada tela lê o treino normalmente.
 */
export interface VisaoDeAluno { estado: EstadoDoTreino; nome: string }
const VisaoDoTreino = createContext<VisaoDeAluno | null>(null)
export const VisaoDoTreinoProvider = VisaoDoTreino.Provider
/** O treino como esta tela mostra: o real, ou o "como o aluno vê" do modo aluno. */
export function useTreinoNaTela(): EstadoDoTreino {
  const real = useTreino()
  return useContext(VisaoDoTreino)?.estado ?? real
}
const useModoAluno = () => useContext(VisaoDoTreino)
const hora = (ms: number) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

/** Liga uma faixa recebida a um <video>. */
export function VideoDaFaixa({ faixa, className }: { faixa: Track | null; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!faixa || !el) return
    faixa.attach(el)
    return () => { faixa.detach(el) }
  }, [faixa])
  if (!faixa) return null
  return <video ref={ref} className={className} autoPlay playsInline muted />
}
/** A câmera ou a tela do próprio admin (a câmera em espelho, como ele se vê). */
function VideoLocal({ fluxo, className, espelhar = false }: { fluxo: MediaStream | null; className: string; espelhar?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => { if (ref.current) ref.current.srcObject = fluxo }, [fluxo])
  if (!fluxo) return null
  return <video ref={ref} className={className} autoPlay playsInline muted style={espelhar ? { transform: 'scaleX(-1)' } : undefined} />
}
function AudioDaFaixa({ faixa, abafar = false }: { faixa: Track; abafar?: boolean }) {
  const ref = useRef<HTMLAudioElement>(null)
  const { nivel, mudo } = useVolumeDoTreino()
  // a voz de outro administrador abaixa (sem sumir) enquanto esta pessoa fala no palco: evita microfonia e eco
  // 23/12/2026: de 18% para 50%: com um microfone que capta barulho, a voz do outro ficava quase inaudível o tempo todo
  const alvo = abafar ? nivel * 0.5 : nivel
  useEffect(() => { const el = ref.current; if (!el) return; faixa.attach(el); return () => { faixa.detach(el) } }, [faixa])
  // o volume escolhido por quem assiste (26/11/2026); reaplicado a cada troca de faixa
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (!FAMILIA_GF && !abafar) return
    el.muted = mudo
    try { el.volume = Math.max(0, Math.min(1, alvo)) } catch { /* iOS: só leitura */ }
  }, [faixa, alvo, mudo, abafar])
  return <audio ref={ref} autoPlay />
}

const ICONE_SOM = {
  base: 'M4 10v4h4l5 4V6L8 10z',
  baixo: 'M16.5 9.5a3.5 3.5 0 010 5',
  alto: 'M16.5 9.5a3.5 3.5 0 010 5M19 7a7 7 0 010 10',
  mudo: 'M16 9.5l5 5M21 9.5l-5 5',
}

/**
 * Aumentar, diminuir e tirar o som (26/11/2026, pedido do Naor). O botão do
 * alto-falante liga e desliga; a barra ajusta o nível. Onde o navegador não
 * deixa mudar o volume (iPhone), fica só o botão.
 */
export function ControleDeVolume({ barra = true, className = '' }: { barra?: boolean; className?: string }) {
  const { nivel, mudo } = useVolumeDoTreino()
  if (!FAMILIA_GF) return null
  const semSom = mudo || nivel === 0
  const rotulo = semSom ? 'Ativar o som' : 'Tirar o som'
  const icone = semSom ? ICONE_SOM.mudo : nivel < 0.5 ? ICONE_SOM.baixo : ICONE_SOM.alto
  const pct = Math.round((semSom ? 0 : nivel) * 100)
  return (
    <div className={`tr-volume ${className}`} role="group" aria-label="Volume">
      <button type="button" onClick={alternarMudoDoTreino} aria-label={rotulo} title={rotulo} aria-pressed={semSom}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONE_SOM.base} /><path d={icone} /></svg>
      </button>
      {barra && volumeAjustavel && (
        <input type="range" min={0} max={100} step={5} value={pct} aria-label="Volume" aria-valuetext={`${pct}%`}
          style={{ '--tr-vol': `${pct}%` } as CSSProperties}
          onChange={(e) => definirVolumeDoTreino(Number(e.target.value) / 100)}
          onPointerDown={(e) => e.stopPropagation()} />
      )}
    </div>
  )
}

/**
 * O som de quem acompanha a live pela Central (23/12/2026). O Naor não ouvia o Victor: o "sem som"
 * escolhido um dia como aluno fica guardado, valia também na Central e lá não havia botão para voltar.
 */
export function SomDaCentral() {
  const t = useTreinoNaTela()
  const { nivel, mudo } = useVolumeDoTreino()
  if (!FAMILIA_GF) return null
  return (
    <>
      <div className="av-botoes-palco pos-inf-dir" style={{ opacity: 1 }}><ControleDeVolume className="tr-volume-palco" /></div>
      {(mudo || nivel === 0) && !t.somBloqueado && <button type="button" className="av-som" onClick={religarSomDoTreino}>Você está sem som. Clique para ouvir</button>}
    </>
  )
}

/** Quantas pessoas estão ao vivo, em destaque em cima do chat (26/11/2026, pedido do Naor). */
function ContadorAoVivo() {
  const t = useTreinoNaTela()
  const sim = useSimulacao()
  const eu = t.apresentador
  const ativa = eu ? sim.ativa : t.sim.ativa
  const publico = eu ? sim.publicoAgora : t.sim.publico
  if (!FAMILIA_GF || !ativa) return null
  return (
    <div className="tr-contador" role="status" aria-live="off">
      <i aria-hidden />
      <b>{fmt(publico)}</b>
      <span>{publico === 1 ? 'pessoa ao vivo' : 'pessoas ao vivo'}</span>
    </div>
  )
}
/** O som do ensaio: fica montado em qualquer modo (inclusive no "só o áudio"). */
export function SomDoTreino() {
  const t = useTreino()
  // 26/11/2026: a equipe também ouve (a voz dos outros administradores no palco)
  if (t.fase === 'fora') return null
  return <>{t.audios.map((a) => { const id = a.sid ?? a.mediaStreamTrack.id; return <AudioDaFaixa key={id} faixa={a} abafar={t.euFalando && t.vozesDaEquipe.includes(id)} /> })}</>
}

/** A imagem do ensaio, com o selo "GF Streaming" sempre por cima. */
export function PalcoDoTreino({ compacto = false, filhos }: { compacto?: boolean; filhos?: ReactNode }) {
  const t = useTreinoNaTela()
  const sim = useSimulacao()
  // quem comanda vê a própria imagem; o administrador no espelho vê o que os alunos veem
  const eu = t.apresentador && !t.coApresentando
  const { tela, camera } = t.local
  const temImagem = t.grade || (eu ? !!tela || !!camera : !!t.tela || !!t.camera)
  const publico = t.apresentador ? sim.publicoAgora : t.sim.publico
  const ativa = t.apresentador ? sim.ativa : t.sim.ativa
  return (
    <div className={`av-palco ${compacto ? 'compacto' : ''} ${t.grade ? 'com-palco' : ''}`}>
      {t.grade ? <PalcoLadoALado compacto={compacto} /> : eu ? (
        <>
          {tela ? <VideoLocal fluxo={tela} className="av-tela" /> : camera ? <VideoLocal fluxo={camera} className="av-tela av-so-camera" espelhar /> : null}
          {tela && camera && <VideoLocal fluxo={camera} className={`av-camera canto-${cantoDoTreino()}`} espelhar />}
        </>
      ) : (
        <>
          {t.tela ? <VideoDaFaixa faixa={t.tela} className="av-tela" /> : t.camera ? <VideoDaFaixa faixa={t.camera} className="av-tela av-so-camera" /> : null}
          {t.tela && t.camera && <VideoDaFaixa faixa={t.camera} className={`av-camera canto-${t.canto}`} />}
        </>
      )}
      {!temImagem && (
        <div className="av-espera tr-espera">
          {t.fase === 'conectando' ? <><i className="av-girando" aria-hidden />Entrando na transmissão…</>
            : t.fase === 'reconectando' ? <><i className="av-girando" aria-hidden />Reconectando…</>
              : eu ? <><b>Sua imagem aparece aqui</b>{!compacto && <span>Ligue a câmera ou a tela na sala de treino.</span>}</>
                : t.encerrada ? <><b>A transmissão terminou</b>{!compacto && <span>Obrigado por assistir. Quando a próxima começar, você recebe o aviso.</span>}</>
                  : t.presente ? <><b>A transmissão começa em instantes</b>{!compacto && <span>O apresentador está na sala se preparando.</span>}</>
                  : <><b>A transmissão ainda não começou</b></>}
        </div>
      )}
      {/* o selo da sala (20/10/2026: "GF Streaming", antes "Simulação"; sem o "(simulado)": quem assiste é GF Member, na sala de treino) */}
      <span className="tr-selo"><i aria-hidden />GF Streaming{ativa && <> · {fmt(publico)}{compacto ? '' : ' na sala'}</>}</span>
      {!eu && t.somBloqueado && <button className="av-som" onClick={() => void liberarSomDoTreino()}>Toque para ativar o som</button>}
      {filhos}
    </div>
  )
}

/** As mensagens que esta pessoa vê: o membro, as que chegam; o admin, as da simulação. */
function useMensagens(): MensagemSimulada[] {
  const t = useTreinoNaTela()
  const sim = useSimulacao()
  return t.apresentador ? sim.mensagens : t.mensagens
}

/** O chat do ensaio. O membro escreve só para o apresentador; o admin responde como apresentador. */
export function ChatDoTreino({ titulo = true, comoAluno = false }: { titulo?: boolean; comoAluno?: boolean }) {
  const t = useTreinoNaTela()
  const modoAluno = useModoAluno()
  const todas = useMensagens()
  // modo aluno da equipe (26/11/2026): o chat como o aluno vê (sem as mensagens dos membros, que só a equipe recebe)
  const mensagens = comoAluno ? todas.filter((m) => !m.membro) : todas
  const [texto, setTexto] = useState('')
  const lista = useRef<HTMLDivElement>(null)
  const campo = useRef<HTMLInputElement>(null)
  const emoji = useEmojiNoCampo(campo, texto, setTexto)
  useEffect(() => {
    const l = lista.current
    if (l && l.scrollHeight - l.scrollTop - l.clientHeight < 140) l.scrollTop = l.scrollHeight
  }, [mensagens.length])
  // o painel encolhe a lista: quem estava no fim continua vendo a última mensagem
  useEffect(() => { const l = lista.current; if (l && emoji.aberto) l.scrollTop = l.scrollHeight }, [emoji.aberto])
  useEffect(() => { const l = lista.current; if (l) l.scrollTop = l.scrollHeight }, [])
  const eu = t.apresentador
  const fechado = !eu && !t.sim.chatAberto
  const pode = eu || (t.fase === 'conectada' && t.presente && !fechado)
  const enviar = async () => {
    if (!texto.trim()) return
    // no modo aluno, a equipe escreve como equipe (o aluno não escreve no chat público)
    if (modoAluno) falarComoApresentador(texto, modoAluno.nome)
    else if (eu) falarComoApresentador(texto); else await mandarNoTreino(texto)
    setTexto('')
  }
  return (
    <section className={`av-chat tr-chat ${FAMILIA_GF ? 'tr-chat-destaque' : ''}`} aria-label="Chat ao vivo">
      <ContadorAoVivo />
      {titulo && <div className="tr-chat-topo"><h2>Chat ao vivo</h2></div>}
      <div className="av-mensagens" ref={lista} role="log" aria-live="off">
        {mensagens.length === 0 && <p className="av-chat-vazio">{(eu ? true : t.sim.ativa) ? 'O chat está começando…' : 'As mensagens aparecem aqui quando a transmissão começar.'}</p>}
        {mensagens.map((m) => m.sistema ? (
          <p key={m.id} className="tr-sistema" role="status">{m.texto}</p>
        ) : m.entrada ? (
          <p key={m.id} className="tr-entrada">{m.nome} {m.saida ? 'saiu' : 'entrou'}</p>
        ) : (
          <div key={m.id} className={`av-msg ${m.apresentador ? 'mod' : ''} ${m.minha ? 'tr-minha' : ''}`}>
            <p><b>{m.nome}{m.apresentador && <em>{eu ? 'Você' : 'Apresentador'}</em>}{m.minha && <em className="tr-tag-membro">Você</em>}{eu && m.membro && <em className="tr-tag-membro">Membro</em>}</b> {m.texto}</p>
            <time>{hora(m.hora)}</time>
          </div>
        ))}
      </div>
      {emoji.aberto && pode && <PainelDeEmoji aoEscolher={emoji.inserir} aoFechar={() => emoji.setAberto(false)} />}
      <form className="av-escrever" onSubmit={(e) => { e.preventDefault(); void enviar() }}>
        <BotaoDeEmoji aberto={emoji.aberto && pode} alternar={emoji.alternar} desligado={!pode} />
        <label htmlFor={`tr-chat-campo-${titulo ? 'p' : 'm'}`} className="av-oculto">Mensagem</label>
        <input ref={campo} onFocus={emoji.aoFocarCampo} id={`tr-chat-campo-${titulo ? 'p' : 'm'}`} value={texto} maxLength={500} autoComplete="off" enterKeyHint="send"
          placeholder={eu ? 'Responda como apresentador' : fechado ? 'O chat está fechado agora' : pode ? 'Escreva para o apresentador' : 'O chat abre quando a transmissão começar'}
          disabled={!pode} onChange={(e) => setTexto(e.target.value)} />
        <button type="submit" disabled={!pode || !texto.trim()}>Enviar</button>
      </form>
    </section>
  )
}

/** Mensagens novas com o chat fechado (o número no botão "Chat"). */
function useNaoLidas(aberto: boolean): number {
  const mensagens = useMensagens()
  const ultimaVista = useRef<string | null>(mensagens[mensagens.length - 1]?.id ?? null)
  if (aberto) { ultimaVista.current = mensagens[mensagens.length - 1]?.id ?? null; return 0 }
  const i = mensagens.findIndex((m) => m.id === ultimaVista.current)
  return mensagens.slice(i + 1).filter((m) => !m.entrada).length
}

const LARGURA = { P: 260, M: 380, G: 540 } as const

/** Fora da página "Ao vivo": o ensaio acompanha a pessoa pelas telas. */
export default function PlayerDoTreino(props: { naPagina: boolean; abrirPagina: () => void }) {
  return createPortal(<Conteudo {...props} />, document.body)
}

function Conteudo({ naPagina, abrirPagina }: { naPagina: boolean; abrirPagina: () => void }) {
  const t = useTreino()
  const [chat, setChat] = useState(false)
  // na página o chat está à vista: o que foi lido lá não conta como novo no player
  const naoLidas = useNaoLidas(chat || naPagina)
  const [arrasto, setArrasto] = useState<{ x: number; y: number } | null>(null)
  const inicio = useRef<{ px: number; py: number; x: number; y: number } | null>(null)
  const caixa = useRef<HTMLDivElement>(null)
  const largo = useLargo()
  const celular = useCelular()
  const eu = t.apresentador

  useEffect(() => { treinoTrocouDeTela(naPagina) }, [naPagina])
  const modo: ModoDoTreino = t.modo === 'lado' && !largo ? 'flutuante' : t.modo
  useEffect(() => {
    document.body.classList.toggle('aovivo-lado', !naPagina && modo === 'lado' && t.fase !== 'fora')
    return () => document.body.classList.remove('aovivo-lado')
  }, [naPagina, modo, t.fase])
  // fora da página, a transmissão encerrada fecha o player na hora
  useEffect(() => { if (!naPagina && !eu && t.encerrada) void sairDoTreino() }, [naPagina, eu, t.encerrada])
  // o membro saiu da página e o apresentador foi embora: fecha sozinho em 20 s
  useEffect(() => {
    if (naPagina || eu || t.presente || t.fase === 'conectando') return
    const id = window.setTimeout(() => void sairDoTreino(), 20_000)
    return () => window.clearTimeout(id)
  }, [naPagina, eu, t.presente, t.fase])

  // Grudada embaixo à direita, a miniatura mora no canto do botão do suporte: mede quanto ela
  // ocupa da borda de baixo para o suporte (e o chat da equipe) subirem para cima dela (29/10/2026).
  const noCantoDoSuporte = !naPagina && t.fase !== 'fora' && modo === 'flutuante' && t.cantoPlayer === 'inf-dir'
  useEffect(() => {
    const raiz = document.documentElement
    if (!noCantoDoSuporte) { raiz.style.removeProperty('--av-livre-embaixo'); return }
    const el = caixa.current
    if (!el) return
    const medir = () => {
      const r = el.getBoundingClientRect()
      raiz.style.setProperty('--av-livre-embaixo', `${Math.round(emPxDaPagina(window.innerHeight - r.top) + 10)}px`)
    }
    medir()
    const obs = new ResizeObserver(medir)
    obs.observe(el)
    el.addEventListener('transitionend', medir)
    window.addEventListener('resize', medir)
    return () => { obs.disconnect(); el.removeEventListener('transitionend', medir); window.removeEventListener('resize', medir); raiz.style.removeProperty('--av-livre-embaixo') }
  }, [noCantoDoSuporte, t.tamanho, celular, chat])

  if (naPagina || t.fase === 'fora') return <SomDoTreino />

  const fechar = () => { void sairDoTreino() }
  const pip = () => abrirPorCima(caixa.current)
  const temImagem = eu ? !!t.local.tela || !!t.local.camera : !!t.tela || !!t.camera
  const rotuloFechar = eu ? 'Encerrar a sala de treino' : 'Sair da transmissão'
  const descricao = eu ? `Sala de treino · ${t.membros} ${t.membros === 1 ? 'membro' : 'membros'}` : 'Sala de treino · Ao vivo'

  if (modo === 'pilula') {
    return (
      <>
        <SomDoTreino />
        <div className="av-pilula" role="region" aria-label="Sala de treino minimizada">
          <i className="av-ponto" aria-hidden />
          <span onClick={() => definirModoDoTreino('flutuante', false)} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') definirModoDoTreino('flutuante', false) }}>{descricao}</span>
          {!eu && <ControleDeVolume className="tr-volume-pilula" />}
          <button onClick={() => definirModoDoTreino('flutuante', false)} aria-label="Mostrar o vídeo" title="Mostrar o vídeo"><Icone nome="video" /></button>
          <button onClick={fechar} aria-label={rotuloFechar} title={rotuloFechar}><Icone nome="fechar" /></button>
        </div>
      </>
    )
  }

  const controles = (
    <div className="av-controles">
      {!eu && <ControleDeVolume className="tr-volume-compacto" />}
      {modo === 'flutuante' && (['P', 'M', 'G'] as const).map((tm) => (
        <button key={tm} className={t.tamanho === tm ? 'on' : ''} onClick={() => definirTamanhoDoTreino(tm)} aria-label={`Tamanho ${tm === 'P' ? 'pequeno' : tm === 'M' ? 'médio' : 'grande'}`}>{tm}</button>
      ))}
      {largo && <button onClick={() => definirModoDoTreino(modo === 'lado' ? 'flutuante' : 'lado', false)} title={modo === 'lado' ? 'Soltar como janela flutuante' : 'Encaixar ao lado do gráfico'} aria-label={modo === 'lado' ? 'Soltar como janela flutuante' : 'Encaixar ao lado do gráfico'}><Icone nome={modo === 'lado' ? 'solto' : 'lado'} /></button>}
      {podeAbrirPorCima() && temImagem && <button onClick={() => void pip()} title="Janela fora do navegador" aria-label="Janela fora do navegador"><Icone nome="pip" /></button>}
      <button onClick={abrirPagina} title="Abrir em tela grande" aria-label="Abrir em tela grande"><Icone nome="grande" /></button>
      <button onClick={() => definirModoDoTreino('pilula', false)} title={eu ? 'Minimizar' : 'Só o áudio'} aria-label={eu ? 'Minimizar' : 'Minimizar para só o áudio'}><Icone nome="audio" /></button>
      <button onClick={fechar} title={rotuloFechar} aria-label={rotuloFechar}><Icone nome="fechar" /></button>
    </div>
  )

  if (modo === 'lado') {
    return (
      <aside className="av-lado" aria-label="Sala de treino" ref={caixa}>
        <SomDoTreino />
        <div className="av-lado-video"><PalcoDoTreino compacto />{controles}</div>
        <div className="av-lado-info"><b>Sala de treino</b><span>{eu ? `${t.membros} ${t.membros === 1 ? 'membro assistindo' : 'membros assistindo'}` : 'Ao vivo'}</span></div>
        <ChatDoTreino titulo={false} />
      </aside>
    )
  }

  // flutuante: arrasta pela imagem, solta e gruda no canto mais perto. No
  // celular é uma miniatura; o chat abre numa folha por baixo.
  const largura = celular
    ? Math.round(emPxDaPagina(window.innerWidth) * ({ P: 0.38, M: 0.48, G: 0.62 }[t.tamanho]))
    : Math.min(LARGURA[t.tamanho], emPxDaPagina(window.innerWidth) - 24)
  const margem = celular ? 10 : 16
  const posicao: CSSProperties = arrasto
    ? { left: arrasto.x, top: arrasto.y, width: largura }
    : {
      width: largura,
      ...(t.cantoPlayer.startsWith('sup') ? { top: `calc(var(--topo-h, 76px) + ${margem}px)` } : { bottom: `calc(${margem}px + var(--sab, 0px) + var(--av-barra-h, 0px))` }),
      ...(t.cantoPlayer.endsWith('esq') ? { left: `calc(${margem}px + var(--sal, 0px))` } : { right: `calc(${margem}px + var(--sar, 0px))` }),
    }
  const descer = (e: PEvent) => {
    if ((e.target as HTMLElement).closest('button')) return
    const r = caixa.current!.getBoundingClientRect()
    inicio.current = { px: e.clientX, py: e.clientY, x: r.left, y: r.top }
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }
  const mover = (e: PEvent) => {
    if (!inicio.current) return
    const i = inicio.current
    // posição medida na tela → px da página (escala do computador: core/escala.ts)
    setArrasto({ x: emPxDaPagina(i.x + e.clientX - i.px), y: emPxDaPagina(i.y + e.clientY - i.py) })
  }
  const soltar = () => {
    if (!inicio.current) return
    inicio.current = null
    const r = caixa.current!.getBoundingClientRect()
    const meioX = r.left + r.width / 2, meioY = r.top + r.height / 2
    definirCantoDoPlayer(`${meioY < window.innerHeight / 2 ? 'sup' : 'inf'}-${meioX < window.innerWidth / 2 ? 'esq' : 'dir'}`)
    setArrasto(null)
  }
  const botaoChat = (
    <button className="av-chat-botao" onClick={() => setChat(!chat)} aria-expanded={chat}>
      Chat{naoLidas > 0 && !chat && <span className="av-badge">{naoLidas > 99 ? '99+' : naoLidas}</span>}
    </button>
  )
  const proximoTamanho = { P: 'M', M: 'G', G: 'P' } as const
  const barraMini = (
    <div className="av-mini-barra">
      {botaoChat}
      {!eu && <ControleDeVolume barra={false} className="tr-volume-mini" />}
      <button onClick={() => definirTamanhoDoTreino(proximoTamanho[t.tamanho])} aria-label="Mudar o tamanho da miniatura" title="Tamanho">{t.tamanho}</button>
      {podeAbrirPorCima() && temImagem && <button onClick={() => void pip()} aria-label="Janela fora do navegador" title="Janela fora do navegador"><Icone nome="pip" /></button>}
      <button onClick={abrirPagina} aria-label="Abrir em tela grande" title="Abrir em tela grande"><Icone nome="grande" /></button>
      <button onClick={() => definirModoDoTreino('pilula', false)} aria-label={eu ? 'Minimizar' : 'Minimizar para só o áudio'} title={eu ? 'Minimizar' : 'Só o áudio'}><Icone nome="audio" /></button>
      <button onClick={fechar} aria-label={rotuloFechar} title={rotuloFechar}><Icone nome="fechar" /></button>
    </div>
  )
  return (
    <>
      <div className={`av-flutuante ${t.cantoPlayer.startsWith('inf') ? 'embaixo' : ''} ${arrasto ? 'arrastando' : ''} ${celular ? `mini lado-${t.cantoPlayer.endsWith('esq') ? 'esq' : 'dir'}` : ''}`} style={posicao} ref={caixa} data-canto={t.cantoPlayer} role="region" aria-label="Sala de treino">
        <SomDoTreino />
        <div className="av-flutuante-video" onPointerDown={descer} onPointerMove={mover} onPointerUp={soltar} onPointerCancel={soltar}>
          <PalcoDoTreino compacto />
          {!celular && controles}
        </div>
        {celular ? barraMini : botaoChat}
        {chat && !celular && <div className="av-flutuante-chat"><ChatDoTreino titulo={false} /></div>}
      </div>
      {chat && celular && (
        <div className="av-folha-fundo" onClick={() => setChat(false)}>
          <div className="av-folha" role="dialog" aria-label="Chat da sala de treino" onClick={(e) => e.stopPropagation()}>
            <button className="av-folha-alca" aria-label="Fechar o chat" onClick={() => setChat(false)}><i aria-hidden /></button>
            <div className="av-folha-cabeca"><b>Sala de treino</b><span>{eu ? `${t.membros} ${t.membros === 1 ? 'membro' : 'membros'}` : 'Ao vivo'}</span></div>
            <ChatDoTreino titulo={false} />
          </div>
        </div>
      )}
    </>
  )
}
