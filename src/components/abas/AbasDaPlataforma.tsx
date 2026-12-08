/**
 * A barra de abas da plataforma (08/12/2026, ver core/abas.ts).
 *
 * - O "+" (BotaoNovaAba) fica discreto no topo, junto dos outros ícones; a barra só aparece quando há
 *   uma segunda aba. Quem nunca abrir aba nova não vê diferença nenhuma na tela.
 * - A primeira aba é esta janela; cada aba nova é a plataforma num quadro, com tudo rodando por conta própria.
 * - A aba do painel do ao vivo leva o cadeado "Só você vê" e, enquanto ela está na frente, a imagem da
 *   tela compartilhada pela plataforma fica parada (motor.ts). A aba que os alunos estão vendo leva o ponto vermelho.
 * - As abas ficam guardadas neste computador: fechou e abriu o app, elas voltam onde estavam.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { MARCA } from '../../marca'
import { PAGE_NAMES, type WorkspacePage } from '../WorkspaceNav'
import { EM_ABA, ID_DA_ABA, anunciarAbas, infoDestaAba, ouvirAsAbas, podeTerAbas, relatarAba, type InfoDaAba } from '../../core/abas'
import './abas.css'

interface Aba { id: string; tela: WorkspacePage; protegida?: boolean; compartilhando?: InfoDaAba['compartilhando'] }

const CHAVE = `${MARCA.id}.abas.v1`
const MAXIMO = 8
const novoId = () => `a${Math.random().toString(36).slice(2, 9)}`
const ehTela = (t: unknown): t is WorkspacePage => typeof t === 'string' && t in PAGE_NAMES

function lerGuardadas(): { abas: Aba[]; ativa: string } {
  try {
    const g = JSON.parse(localStorage.getItem(CHAVE) || 'null') as { abas?: Array<{ id?: unknown; tela?: unknown }>; ativa?: unknown } | null
    const abas = (g?.abas ?? []).filter((a) => typeof a.id === 'string' && /^[a-z0-9-]{4,40}$/.test(a.id) && a.id !== 'principal')
      .slice(0, MAXIMO - 1).map((a) => ({ id: a.id as string, tela: ehTela(a.tela) ? a.tela : 'inicio' as WorkspacePage }))
    const ativa = typeof g?.ativa === 'string' && abas.some((a) => a.id === g.ativa) ? g.ativa : 'principal'
    return { abas, ativa }
  } catch { return { abas: [], ativa: 'principal' } }
}

// o "+" de qualquer aba (a de cima ou um quadro) chega aqui
let abrirNaBarra: (() => void) | null = null
/** Abre uma aba nova (da janela de cima, ou pedindo para a barra quando esta página é um quadro). */
export function abrirNovaAba(): void {
  if (EM_ABA) { try { window.parent.postMessage({ tipo: 'gf-aba', aba: ID_DA_ABA, pedido: 'nova' }, location.origin) } catch { /* sem barra */ } return }
  abrirNaBarra?.()
}
/** O "+" aparece na janela de cima do computador e dentro das abas. */
export const temNovaAba = (): boolean => EM_ABA || podeTerAbas()

export function BotaoNovaAba({ classe = 'tema-btn' }: { classe?: string }) {
  if (!temNovaAba()) return null
  return (
    <button type="button" className={`${classe} abp-mais-topo`} onClick={abrirNovaAba} title="Nova aba dentro da plataforma" aria-label="Abrir uma nova aba">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
    </button>
  )
}

/** O ícone de cada tela na aba (traço fino, como os do menu). */
const ICONE_DA_TELA: Partial<Record<WorkspacePage, string>> = {
  inicio: 'M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z',
  operar: 'M4 17l5-5 4 3 7-8M15 7h5v5',
  multiplicadores: 'M4 17l5-5 4 3 7-8M15 7h5v5',
  robos: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM18.5 15.5l.8 2 .7.7-.7.6-.8 2-.8-2-.7-.6.7-.7z',
  aovivo: 'M12 13.2a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4M8.2 8.2a5.4 5.4 0 0 0 0 7.6M15.8 8.2a5.4 5.4 0 0 1 0 7.6M5.4 5.4a9.3 9.3 0 0 0 0 13.2M18.6 5.4a9.3 9.3 0 0 1 0 13.2',
  aulas: 'M9 7.5v9l7-4.5z',
  gestao: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  monitoramento: 'M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6zM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5',
  insights: 'M5 19V11M10 19V5M15 19v-6M20 19V9',
  relatorios: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5',
  noticias: 'M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2M8 9h5M8 13h5',
  gerenciamento: 'M12 3v18M5 8h14M5 16h14',
  perfil: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4.5 20a7.5 7.5 0 0 1 15 0',
}
const IconeDaTela = ({ tela }: { tela: WorkspacePage }) => (
  <svg className="abp-icone" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={ICONE_DA_TELA[tela] ?? 'M5 5h14v14H5z'} />
  </svg>
)

const Cadeado = () => <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 11h12v9H6zM8 11V7a4 4 0 018 0v4" /></svg>

export function AbasDaPlataforma({ telaPrincipal, fonte }: { telaPrincipal: WorkspacePage; /** Só o laboratório: o endereço de cada quadro. */ fonte?: (id: string, tela: WorkspacePage) => string }) {
  const inicial = useRef(lerGuardadas())
  const [extras, setExtras] = useState<Aba[]>(inicial.current.abas)
  const [ativa, setAtiva] = useState<string>(inicial.current.ativa)
  const [indo, setIndo] = useState<string | null>(null)
  const [info, setInfo] = useState<Record<string, Partial<InfoDaAba>>>(() => ({ principal: infoDestaAba() }))
  const [confirmarFechar, setConfirmarFechar] = useState<string | null>(null)
  const quadros = useRef(new Map<string, HTMLIFrameElement>())
  // a última aba (não protegida) que esteve na frente: é a que os alunos continuam vendo com o painel aberto
  const ultimaVista = useRef<string>(inicial.current.ativa)

  const abas: Aba[] = [{ id: 'principal', tela: (info.principal?.tela as WorkspacePage) ?? telaPrincipal }, ...extras.map((a) => ({ ...a, tela: (info[a.id]?.tela as WorkspacePage) ?? a.tela }))]
  const protegida = (id: string | null) => !!id && !!info[id]?.protegida
  const quantas = abas.length
  const compartilhandoPropria = Object.entries(info).some(([id, i]) => (id === 'principal' || extras.some((a) => a.id === id)) && (i.compartilhando === 'propria' || (i.compartilhando === 'janela' && quantas > 1)))
  const frente = indo ?? ativa
  if (!protegida(frente)) ultimaVista.current = frente

  // guarda as abas (e a tela de cada uma) neste computador
  useEffect(() => {
    try { localStorage.setItem(CHAVE, JSON.stringify({ abas: extras.map((a) => ({ id: a.id, tela: info[a.id]?.tela ?? a.tela })), ativa })) } catch { /* sem armazenamento */ }
  }, [extras, ativa, info])

  // conta para todas as abas quem está na frente (o motor da live decide se congela a imagem)
  const anunciar = useCallback(() => {
    anunciarAbas({ ativa, indo, quantas, frenteProtegida: protegida(frente), compartilhandoPropria }, [...quadros.current.values()].map((q) => q.contentWindow))
  }, [ativa, indo, quantas, frente, compartilhandoPropria, info]) // eslint-disable-line react-hooks/exhaustive-deps
  // antes da pintura: a aba que vai mostrar o painel congela a imagem antes de aparecer
  useLayoutEffect(() => { anunciar() }, [anunciar])

  // o que cada aba conta (tela, protegida, compartilhando) e o "+" de dentro dos quadros
  const abrir = useCallback(() => {
    setExtras((l) => {
      if (l.length >= MAXIMO - 1) return l
      const id = novoId()
      window.setTimeout(() => irPara.current(id), 0)
      return [...l, { id, tela: 'inicio' }]
    })
  }, [])
  useEffect(() => {
    abrirNaBarra = abrir
    const parar = ouvirAsAbas((aba, i) => {
      if ((i as { pedido?: string }).pedido === 'nova') { abrir(); return }
      setInfo((s) => ({ ...s, [aba]: { ...s[aba], ...i } }))
    })
    // a principal conta a tela dela agora (ela já tinha contado antes de a barra existir)
    setInfo((s) => ({ ...s, principal: { ...s.principal, ...infoDestaAba() } }))
    return () => { parar(); if (abrirNaBarra === abrir) abrirNaBarra = null }
  }, [abrir])

  const irPara = useRef<(id: string) => void>(() => undefined)
  irPara.current = (id: string) => {
    setConfirmarFechar(null)
    if (id === ativa && !indo) return
    // indo para o painel com a janela na transmissão: a imagem congela primeiro, o painel aparece depois
    if (protegida(id) && compartilhandoPropria) {
      setIndo(id)
      window.setTimeout(() => { setAtiva(id); setIndo(null) }, 160)
    } else { setIndo(null); setAtiva(id) }
    window.setTimeout(() => { try { quadros.current.get(id)?.contentWindow?.focus() } catch { /* quadro carregando */ } }, 30)
  }

  const fechar = (id: string) => {
    const i = info[id]
    // a aba que transmite (ou o painel) pede confirmação: fechar derruba o que ela está fazendo
    if ((i?.protegida || i?.compartilhando) && confirmarFechar !== id) { setConfirmarFechar(id); window.setTimeout(() => setConfirmarFechar((c) => (c === id ? null : c)), 4000); return }
    setConfirmarFechar(null)
    const pos = extras.findIndex((a) => a.id === id)
    const resto = extras.filter((a) => a.id !== id)
    setExtras(resto)
    quadros.current.delete(id)
    setInfo((s) => { const n = { ...s }; delete n[id]; return n })
    if (ativa === id || indo === id) { setIndo(null); setAtiva(resto[Math.max(0, pos - 1)]?.id ?? 'principal') }
  }

  // o corpo da página desce para dar lugar à barra só quando ela existe
  const comBarra = extras.length > 0
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('com-abas', comBarra)
    return () => document.documentElement.classList.remove('com-abas')
  }, [comBarra])

  // teclado: Ctrl+Tab / Ctrl+Shift+Tab trocam de aba (o Chrome deixa a página usar dentro do app instalado)
  useEffect(() => {
    if (!comBarra) return
    const tecla = (e: KeyboardEvent) => {
      if (!e.ctrlKey || e.key !== 'Tab') return
      e.preventDefault()
      const ids = abas.map((a) => a.id), i = ids.indexOf(ativa)
      irPara.current(ids[(i + (e.shiftKey ? -1 : 1) + ids.length) % ids.length])
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  })

  if (!podeTerAbas()) return null
  const naTransmissao = compartilhandoPropria ? ultimaVista.current : null
  const nome = (a: Aba) => PAGE_NAMES[a.tela] ?? 'Nova aba'

  return createPortal(
    <>
      {comBarra && (
        <div className="abp-barra" role="tablist" aria-label="Abas da plataforma">
          {abas.map((a) => {
            const on = a.id === frente
            const prot = protegida(a.id)
            return (
              <div key={a.id} className={`abp-aba${on ? ' on' : ''}${prot ? ' protegida' : ''}`} role="presentation">
                <button type="button" role="tab" aria-selected={on} className="abp-rotulo" onClick={() => irPara.current(a.id)}
                  title={prot ? `${nome(a)}: só você vê. Esta aba nunca vai para a transmissão.` : naTransmissao === a.id ? `${nome(a)}: é esta aba que os alunos estão vendo` : nome(a)}>
                  {naTransmissao === a.id && <i className="abp-vivo" aria-label="Na transmissão" />}
                  <IconeDaTela tela={a.tela} />
                  <span className="abp-nome">{nome(a)}</span>
                  {prot && <span className="abp-cadeado"><Cadeado />Só você vê</span>}
                </button>
                {a.id !== 'principal' && (
                  <button type="button" className={`abp-fechar${confirmarFechar === a.id ? ' armado' : ''}`} onClick={() => fechar(a.id)}
                    aria-label={confirmarFechar === a.id ? `Confirmar: fechar a aba ${nome(a)}` : `Fechar a aba ${nome(a)}`}
                    title={confirmarFechar === a.id ? 'Clique de novo para fechar (o que ela está fazendo para)' : 'Fechar a aba'}>
                    {confirmarFechar === a.id ? 'Fechar?' : <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>}
                  </button>
                )}
              </div>
            )
          })}
          {quantas < MAXIMO && (
            <button type="button" className="abp-mais" onClick={abrir} title="Nova aba" aria-label="Abrir uma nova aba">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
            </button>
          )}
          {naTransmissao && <span className="abp-dica"><i className="abp-vivo" aria-hidden />É a aba que os alunos estão vendo</span>}
        </div>
      )}
      {extras.map((a) => {
        // a que aparece é a ativa: indo para o painel, a aba de antes fica na tela até a imagem congelar
        const on = a.id === ativa
        // de trás: some (economiza o computador), menos a que transmite, que segue desenhando por baixo
        const transmite = !!info[a.id]?.compartilhando
        return (
          <iframe key={a.id} ref={(el) => { if (el) quadros.current.set(a.id, el) }} className={`abp-quadro${on ? ' on' : transmite ? ' por-baixo' : ''}`}
            src={fonte ? fonte(a.id, a.tela) : `/?aba=${a.id}&tela=${encodeURIComponent(a.tela)}`} title={`Aba: ${nome(a)}`}
            allow="fullscreen; display-capture; camera; microphone; autoplay; clipboard-read; clipboard-write; screen-wake-lock; window-management"
            onLoad={anunciar} />
        )
      })}
    </>,
    document.body,
  )
}

/** Toda aba (a de cima e os quadros) conta à barra a tela em que está. */
export function useContarTelaDaAba(tela: WorkspacePage): void {
  useEffect(() => { relatarAba({ tela }) }, [tela])
}
