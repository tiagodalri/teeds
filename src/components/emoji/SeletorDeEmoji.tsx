/**
 * O botão e o painel de emoji do chat ao vivo (04/12/2026, Tiago: "tem que ter esse campinho de
 * emoji pra clicar e colocar emoji, igual no whatsapp").
 *
 * Como no WhatsApp: o painel abre entre as mensagens e o campo (a lista encolhe, nada fica por cima),
 * com busca, abas por grupo no topo (a aba acompanha a rolagem), "Recentes" primeiro e o painel
 * fica aberto enquanto a pessoa escolhe vários. O emoji entra onde está o cursor.
 * No celular, abrir o painel baixa o teclado e tocar no campo fecha o painel (o teclado volta).
 */
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { GRUPOS_DE_EMOJI, RECENTES_DE_SAIDA, buscarEmojis } from './emojis'
import './seletor-de-emoji.css'

const CHAVE_RECENTES = 'chat.emojisRecentes'
const toque = () => typeof window !== 'undefined' && window.matchMedia?.('(hover: none)').matches

function lerRecentes(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE_RECENTES) ?? '[]')
    // os que a pessoa usou primeiro; o resto completa com os que mais saem numa live
    const usados: string[] = Array.isArray(v) ? v : []
    return [...usados, ...RECENTES_DE_SAIDA.filter((e) => !usados.includes(e))].slice(0, 24)
  } catch { return RECENTES_DE_SAIDA }
}
function guardarRecente(e: string) {
  try {
    const atuais = (() => { const v = JSON.parse(localStorage.getItem(CHAVE_RECENTES) ?? '[]'); return Array.isArray(v) ? v : [] })()
    localStorage.setItem(CHAVE_RECENTES, JSON.stringify([e, ...atuais.filter((x: string) => x !== e)].slice(0, 24)))
  } catch { /* sem armazenamento */ }
}

/** Liga o painel a um campo de texto: põe o emoji no cursor e respeita o limite de caracteres. */
export function useEmojiNoCampo(campo: RefObject<HTMLInputElement | null>, texto: string, setTexto: (v: string) => void, limite = 500) {
  const [aberto, setAberto] = useState(false)
  const ultimo = useRef(texto)
  ultimo.current = texto
  const inserir = useCallback((e: string) => {
    const c = campo.current
    const atual = ultimo.current
    // fora de foco o campo guarda onde o cursor estava; sem isso, vai no fim
    const ini = Math.min(c?.selectionStart ?? atual.length, atual.length)
    const fim = Math.min(c?.selectionEnd ?? atual.length, atual.length)
    const novo = atual.slice(0, ini) + e + atual.slice(fim)
    if (novo.length > limite) return
    ultimo.current = novo
    setTexto(novo)
    const pos = ini + e.length
    requestAnimationFrame(() => {
      if (!c) return
      if (!toque()) c.focus({ preventScroll: true })
      try { c.setSelectionRange(pos, pos) } catch { /* campo sem cursor */ }
    })
  }, [campo, setTexto, limite])
  const alternar = useCallback(() => {
    setAberto((v) => {
      // no celular, abrir o painel baixa o teclado (como no WhatsApp)
      if (!v && toque()) campo.current?.blur()
      return !v
    })
  }, [campo])
  /** Ponha no onFocus do campo: no celular, o teclado volta e o painel sai. */
  const aoFocarCampo = useCallback(() => { if (toque()) setAberto(false) }, [])
  return { aberto, setAberto, inserir, alternar, aoFocarCampo }
}

export function BotaoDeEmoji({ aberto, alternar, desligado }: { aberto: boolean; alternar: () => void; desligado?: boolean }) {
  return (
    <button type="button" className={`emj-botao ${aberto ? 'ativo' : ''}`} disabled={desligado}
      onPointerDown={(e) => { if (!toque()) e.preventDefault() }} onClick={alternar}
      aria-label={aberto ? 'Fechar os emojis' : 'Emojis'} aria-expanded={aberto} title={aberto ? 'Fechar os emojis' : 'Emojis'}>
      {aberto ? (
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
      ) : (
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M8.2 14.2a4.6 4.6 0 007.6 0" /><path d="M9 9.6h.01M15 9.6h.01" strokeWidth="2.6" /></svg>
      )}
    </button>
  )
}

const ICONE_RECENTES = <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.2 2" /></svg>

export function PainelDeEmoji({ aoEscolher, aoFechar }: { aoEscolher: (e: string) => void; aoFechar: () => void }) {
  const [busca, setBusca] = useState('')
  // "Recentes" fica parado enquanto o painel está aberto (senão o emoji foge do dedo); o novo entra na próxima vez
  const [recentes] = useState(lerRecentes)
  const [ativo, setAtivo] = useState('recentes')
  const [estourou, setEstourou] = useState<string | null>(null)
  const rolagem = useRef<HTMLDivElement>(null)
  const grupos = useMemo(() => [{ id: 'recentes', nome: 'Recentes', icone: '', lista: recentes }, ...GRUPOS_DE_EMOJI], [recentes])
  const achados = useMemo(() => buscarEmojis(busca), [busca])

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); aoFechar() } }
    document.addEventListener('keydown', esc, true)
    return () => document.removeEventListener('keydown', esc, true)
  }, [aoFechar])

  const aoRolar = () => {
    const r = rolagem.current
    if (!r || busca) return
    let atual = 'recentes'
    for (const s of Array.from(r.querySelectorAll<HTMLElement>('[data-grupo]'))) if (s.offsetTop <= r.scrollTop + 12) atual = s.dataset.grupo!
    setAtivo(atual)
  }
  const irPara = (id: string) => {
    setBusca('')
    requestAnimationFrame(() => {
      const r = rolagem.current
      const s = r?.querySelector<HTMLElement>(`[data-grupo="${id}"]`)
      if (r && s) r.scrollTo({ top: s.offsetTop, behavior: 'smooth' })
      setAtivo(id)
    })
  }
  const escolher = (e: string) => {
    guardarRecente(e)
    setEstourou(e)
    window.setTimeout(() => setEstourou((x) => (x === e ? null : x)), 260)
    aoEscolher(e)
  }
  const botao = (e: string, chave: string) => (
    <button key={chave} type="button" className={estourou === e ? 'pulou' : ''} onPointerDown={(x) => { if (!toque()) x.preventDefault() }} onClick={() => escolher(e)} aria-label={e}>{e}</button>
  )

  return (
    <div className="emj-painel" role="dialog" aria-label="Emojis">
      <nav className="emj-abas" aria-label="Grupos de emoji">
        {grupos.map((gr) => (
          <button key={gr.id} type="button" className={!busca && ativo === gr.id ? 'ativa' : ''} onPointerDown={(x) => { if (!toque()) x.preventDefault() }}
            onClick={() => irPara(gr.id)} aria-label={gr.nome} title={gr.nome}>
            {gr.id === 'recentes' ? ICONE_RECENTES : <span aria-hidden="true">{gr.icone}</span>}
          </button>
        ))}
      </nav>
      <div className="emj-busca">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4 4" /></svg>
        <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Pesquisar emoji" aria-label="Pesquisar emoji" autoComplete="off" enterKeyHint="search" />
        {busca && <button type="button" onClick={() => setBusca('')} aria-label="Limpar a busca">✕</button>}
      </div>
      <div className="emj-lista" ref={rolagem} onScroll={aoRolar}>
        {busca ? (
          achados.length ? (
            <section><b>Resultados</b><div className="emj-grade">{achados.map((e) => botao(e, 'b' + e))}</div></section>
          ) : <p className="emj-vazio">Nenhum emoji encontrado</p>
        ) : grupos.map((gr) => (
          <section key={gr.id} data-grupo={gr.id}>
            <b>{gr.nome}</b>
            <div className="emj-grade">{gr.lista.map((e, i) => botao(e, gr.id + i))}</div>
          </section>
        ))}
      </div>
    </div>
  )
}
