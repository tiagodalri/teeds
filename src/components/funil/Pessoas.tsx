/**
 * Funil › Pessoas (09/12/2026). Abre ao clicar em qualquer número do funil de quiz + WhatsApp.
 *
 * Pedido do Tiago: "assim como transformamos a parte do depósito em clicável… fazer o mesmo com todas essas
 * outras métricas. Eu sempre poder clicar e ver a lista dos leads, quem chegou até qual etapa, dados, nome,
 * e-mail, telefone, todos os dados pertinentes."
 *
 * Uma linha por pessoa, com a hora em que ela passou por cada passo. Quem só fez o quiz aparece como
 * visitante (anúncio, aparelho, respostas); quem chegou ao WhatsApp ganha nome, telefone e e-mail.
 * Quem viu ou clicou no anúncio não aparece: a Meta não informa a identidade.
 * Prefixo das classes: fpe-. Cores: as variáveis --fk-* do editor (vale nos dois temas).
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FunilApi, PessoaDoFunil, DetalheDaPessoa, PassoDaPessoa, TipoDeFunilDePessoas } from '../../core/teeds/funil'
import { codigoDoLead, NUMERO_OCULTO, numeroDoLead, whatsappDoLead } from './numeroDoLead'
import './pessoas.css'

/** Os passos, na ordem do funil. `curto` vai na trilha; `fez` na frase da pessoa. */
type Passo = { id: PassoDaPessoa; curto: string; nome: string; fez: string; bloco: 'quiz' | 'whats' }
export const PASSOS: Passo[] = [
  { id: 'chegou', curto: 'Chegaram', nome: 'Chegaram na página', fez: 'Chegou na página', bloco: 'quiz' },
  { id: 'comecou', curto: 'Começaram', nome: 'Começaram o quiz', fez: 'Começou o quiz', bloco: 'quiz' },
  { id: 'aprovado', curto: 'Aprovados', nome: 'Aprovados no quiz', fez: 'Foi aprovado no quiz', bloco: 'quiz' },
  { id: 'vsl', curto: 'VSL', nome: 'Começaram a VSL', fez: 'Começou a VSL', bloco: 'quiz' },
  { id: 'botao', curto: 'Botão', nome: 'Viram o botão da VSL', fez: 'Viu o botão da VSL', bloco: 'quiz' },
  { id: 'clicou', curto: 'Clicaram', nome: 'Clicaram no botão do WhatsApp', fez: 'Clicou no botão do WhatsApp', bloco: 'quiz' },
  { id: 'conversa', curto: 'Conversa', nome: 'Começaram a conversa', fez: 'Começou a conversa', bloco: 'whats' },
  { id: 'conta', curto: 'Conta', nome: 'Abriram a conta na corretora', fez: 'Avisou que abriu a conta', bloco: 'whats' },
  { id: 'print', curto: 'Print', nome: 'Mandaram o print ou comprovante', fez: 'Mandou o comprovante', bloco: 'whats' },
  { id: 'print_ok', curto: 'Aprovado', nome: 'Comprovante aprovado', fez: 'Teve o comprovante aprovado', bloco: 'whats' },
  { id: 'acesso', curto: 'Acesso', nome: 'Tiveram o acesso criado', fez: 'Teve o acesso criado', bloco: 'whats' },
  { id: 'boasvindas', curto: 'Boas-vindas', nome: 'Receberam as boas-vindas', fez: 'Recebeu as boas-vindas', bloco: 'whats' },
]
/** 09/12/2026: o funil de cadastro (webinário do Naor): quem deixou os dados e até onde foi. */
export const PASSOS_DO_CADASTRO: Passo[] = [
  { id: 'cadastro', curto: 'Cadastro', nome: 'Deixaram os dados', fez: 'Deixou os dados', bloco: 'quiz' },
  { id: 'questionario', curto: 'Questionário', nome: 'Responderam o questionário', fez: 'Respondeu o questionário', bloco: 'quiz' },
  { id: 'contaGf', curto: 'Conta', nome: 'Criaram a conta na plataforma', fez: 'Criou a conta na plataforma', bloco: 'whats' },
  { id: 'aula', curto: 'Aula', nome: 'Entraram na aula', fez: 'Entrou na aula', bloco: 'whats' },
  { id: 'liberado', curto: 'Liberado', nome: 'Tiveram o acesso liberado', fez: 'Teve o acesso liberado', bloco: 'whats' },
]
export const passosDo = (tipo: TipoDeFunilDePessoas): Passo[] => (tipo === 'cadastro' ? PASSOS_DO_CADASTRO : PASSOS)

/** De qual número da tela para qual passo. Os da Meta abrem em "Chegaram" com o aviso de que a Meta não diz quem é. */
export const PASSO_DA_FONTE: Record<string, PassoDaPessoa> = {
  meta_gasto: 'chegou', meta_impressoes: 'chegou', meta_cliques: 'chegou',
  quiz_chegaram: 'chegou', quiz_comecaram: 'comecou', quiz_aprovados: 'aprovado', vsl_assistiram: 'vsl', vsl_metade: 'vsl', vsl_botao: 'botao', quiz_concluiram: 'clicou',
  wpp_conversas: 'conversa', wpp_etapa2: 'conta', wpp_prints: 'print', wpp_prints_ok: 'print_ok', wpp_email: 'conversa', wpp_liberados: 'acesso', wpp_etapa3: 'boasvindas',
  wpp_ativados: 'acesso', wpp_depositantes: 'print_ok',
  // funil de cadastro (Naor)
  cadastros: 'cadastro', cadastros_anuncio: 'cadastro', meta_cadastros: 'cadastro', contas: 'contaGf', live: 'aula', liberados: 'liberado',
}

const quando = (iso?: string | null) => (iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', ' ·') : '—')
const dolar = (v: number) => `US$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const iniciais = (n: string) => n.trim().split(/\s+/).slice(0, 2).map((p) => [...p][0]?.toUpperCase() ?? '').join('') || '?'
const haQuanto = (iso?: string | null) => {
  if (!iso) return ''
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000)
  if (s < 90) return 'agora'
  if (s < 3600) return `há ${Math.round(s / 60)} min`
  if (s < 86400) return `há ${Math.round(s / 3600)} h`
  const d = Math.round(s / 86400)
  return `há ${d} dia${d === 1 ? '' : 's'}`
}
const entre = (a?: string | null, b?: string | null) => {
  if (!a || !b) return ''
  const s = Math.max(0, (Date.parse(b) - Date.parse(a)) / 1000)
  if (s < 60) return `${Math.round(s)} s depois`
  if (s < 3600) return `${Math.round(s / 60)} min depois`
  if (s < 86400) return `${(s / 3600).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} h depois`
  return `${Math.round(s / 86400)} dia(s) depois`
}
/** O passo mais adiantado em que a pessoa chegou. */
const ultimoPasso = (p: PessoaDoFunil, passos: Passo[]): number => { let u = -1; for (let i = 0; i < passos.length; i++) if (p.t[passos[i].id]) u = i; return u }
const ORIGEM: Record<string, string> = { meta: 'Anúncio (Meta)', ig: 'Instagram', instagram: 'Instagram', facebook: 'Facebook', fb: 'Facebook', email: 'E-mail', google: 'Google', whatsapp: 'WhatsApp', manychat: 'ManyChat', tiktok: 'TikTok', youtube: 'YouTube' }
const origemLegivel = (p: PessoaDoFunil) => (p.anuncioNome ? p.anuncioNome : p.origem ? (ORIGEM[p.origem] ?? p.origem[0].toUpperCase() + p.origem.slice(1)) : 'Direto')
const nomeDe = (p: PessoaDoFunil) => p.nome || (p.telefone ? (numeroDoLead(p) ? whatsappDoLead(p) : p.nomeWhatsapp || NUMERO_OCULTO) : 'Visitante anônimo')
const aparelho = (p: PessoaDoFunil) => [p.dispositivo ? p.dispositivo[0].toUpperCase() + p.dispositivo.slice(1) : '', p.navegador ? p.navegador[0].toUpperCase() + p.navegador.slice(1) : ''].filter(Boolean).join(' · ')

const Fechar = () => <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
const Baixar = () => <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 4v11m0 0-4-4m4 4 4-4M5 19h14" /></svg>

function Copiar({ texto }: { texto: string }) {
  const [ok, setOk] = useState(false)
  return <button type="button" className={`fpe-copiar ${ok ? 'feito' : ''}`} onClick={(e) => { e.stopPropagation(); void navigator.clipboard?.writeText(texto).then(() => { setOk(true); window.setTimeout(() => setOk(false), 1400) }).catch(() => { /* sem permissão */ }) }}>{ok ? 'Copiado' : 'Copiar'}</button>
}

export function PessoasDoFunil({ api, parceiro, de, ate, periodo, fonte, tipo = 'quiz', aoFechar }: {
  api: FunilApi; parceiro: string; de: string; ate: string; periodo?: string; fonte: string; tipo?: TipoDeFunilDePessoas; aoFechar: () => void
}) {
  const PASSOS = passosDo(tipo)          // os passos deste funil (encobre a lista do quiz)
  const ORDEM = PASSOS.map((p) => p.id)
  const cadastro = tipo === 'cadastro'
  const [lista, setLista] = useState<PessoaDoFunil[] | null>(null)
  const [erro, setErro] = useState('')
  const [passo, setPasso] = useState<PassoDaPessoa>(() => { const q = PASSO_DA_FONTE[fonte]; return q && passosDo(tipo).some((x) => x.id === q) ? q : passosDo(tipo)[0].id })
  const [modo, setModo] = useState<'chegou' | 'parou'>('chegou')
  const [busca, setBusca] = useState('')
  const [soContato, setSoContato] = useState(false)
  const [anuncio, setAnuncio] = useState('')
  const [aberta, setAberta] = useState<string | null>(null)
  const [mostrar, setMostrar] = useState(60)
  const daMeta = fonte.startsWith('meta_')

  useEffect(() => {
    if (!api.pessoas) return
    let vivo = true
    api.pessoas(parceiro, de, ate, tipo).then((l) => { if (vivo) { setLista(l); setErro('') } }).catch((e) => { if (vivo) setErro(e instanceof Error ? e.message : 'Não consegui carregar as pessoas.') })
    return () => { vivo = false }
  }, [api, parceiro, de, ate, tipo])

  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') { if (aberta) setAberta(null); else aoFechar() } }
    window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f)
  }, [aberta, aoFechar])
  useEffect(() => { setMostrar(60) }, [passo, modo, busca, soContato, anuncio])

  const contagem = useMemo(() => {
    const c: Record<string, number> = {}
    for (const p of PASSOS) c[p.id] = 0
    for (const x of lista ?? []) for (const p of PASSOS) if (x.t[p.id]) c[p.id]++
    return c
  }, [lista, tipo]) // eslint-disable-line react-hooks/exhaustive-deps
  const rotuloDaOrigem = (x: PessoaDoFunil) => (cadastro ? origemLegivel(x) : x.anuncioNome || (x.anuncio ? `Anúncio ${x.anuncio.slice(-6)}` : ''))
  const anuncios = useMemo(() => {
    const m = new Map<string, { nome: string; n: number }>()
    for (const x of lista ?? []) { const k = rotuloDaOrigem(x); if (!k) continue; const a = m.get(k) ?? { nome: k, n: 0 }; a.n++; m.set(k, a) }
    return [...m.values()].sort((a, b) => b.n - a.n)
  }, [lista, tipo]) // eslint-disable-line react-hooks/exhaustive-deps

  const indice = ORDEM.indexOf(passo)
  const visiveis = useMemo(() => {
    const q = busca.trim().toLowerCase(), qd = q.replace(/\D/g, '')
    return (lista ?? []).filter((x) => {
      if (!x.t[passo]) return false
      // "pararam aqui": passou por este passo e não foi a nenhum dos seguintes
      if (modo === 'parou' && ultimoPasso(x, PASSOS) > indice) return false
      if (soContato && !x.telefone) return false
      if (anuncio && rotuloDaOrigem(x) !== anuncio) return false
      if (!q) return true
      return [x.nome, x.nomeWhatsapp, x.email, x.anuncioNome].some((v) => (v ?? '').toLowerCase().includes(q)) || (qd.length >= 3 && [x.telefone, x.numero, x.codigo].some((v) => (v ?? '').includes(qd)))
    }).sort((a, b) => Date.parse(b.t[passo] ?? '') - Date.parse(a.t[passo] ?? ''))
  }, [lista, passo, modo, busca, soContato, anuncio, indice, tipo]) // eslint-disable-line react-hooks/exhaustive-deps

  const comContato = visiveis.filter((x) => x.telefone).length
  const noPasso = PASSOS[indice]
  const proximo = PASSOS[indice + 1]
  const pararam = useMemo(() => (lista ?? []).filter((x) => x.t[passo] && ultimoPasso(x, PASSOS) <= indice).length, [lista, passo, indice, tipo]) // eslint-disable-line react-hooks/exhaustive-deps

  const baixar = useCallback(() => {
    const cab = ['Nome', 'WhatsApp', 'Código do contato', 'E-mail', 'Chegou até', 'Quando', cadastro ? 'Origem' : 'Anúncio', 'Conjunto', 'Campanha', cadastro ? 'Temperatura' : 'Aparelho', cadastro ? 'Plano' : 'Depósito (US$)', ...PASSOS.map((p) => p.nome)]
    const linhas = visiveis.map((x) => [
      x.nome ?? '', numeroDoLead(x) ? `+${numeroDoLead(x)}` : '', codigoDoLead(x) ?? '', x.email ?? '', PASSOS[ultimoPasso(x, PASSOS)]?.fez ?? '', quando(x.ultimaEm), cadastro ? origemLegivel(x) : x.anuncioNome ?? x.anuncio ?? '', x.conjunto ?? '', x.campanha ?? '', cadastro ? x.temperatura ?? '' : aparelho(x),
      cadastro ? x.plano ?? '' : x.deposito != null ? String(x.deposito).replace('.', ',') : '', ...PASSOS.map((p) => (x.t[p.id] ? quando(x.t[p.id]) : '')),
    ])
    const csv = [cab, ...linhas].map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }))
    a.download = `funil-${noPasso.id}-${modo === 'parou' ? 'pararam' : 'chegaram'}-${ate}.csv`
    a.click(); window.setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  }, [visiveis, noPasso, modo, ate, tipo]) // eslint-disable-line react-hooks/exhaustive-deps

  const pessoaAberta = aberta ? (lista ?? []).find((x) => x.chave === aberta) ?? null : null

  return <div className="fpe-fundo" role="dialog" aria-modal="true" aria-label="Pessoas do funil" onPointerDown={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) aoFechar() }} onWheel={(e) => e.stopPropagation()}>
    <div className={`fpe ${pessoaAberta ? 'com-ficha' : ''}`}>
      <header className="fpe-topo">
        <div>
          <small>Pessoas do funil{periodo ? ` · ${periodo}` : ''}</small>
          <h3>{noPasso.nome}</h3>
          <p>{daMeta
            ? `A Meta não informa quem viu ou clicou no anúncio. A lista começa em quem ${cadastro ? 'deixou os dados' : 'chegou na página'}: dali em diante dá para ver cada pessoa e até onde ela foi.`
            : cadastro ? 'Cada pessoa que deixou os dados, com a origem, o contato e até onde foi no funil.'
              : 'Cada pessoa que passou por este passo, com o anúncio de onde veio e até onde foi. Quem chegou ao WhatsApp aparece com nome, telefone e e-mail.'}</p>
        </div>
        <button type="button" className="fpe-x" onClick={aoFechar} aria-label="Fechar"><Fechar /></button>
      </header>

      <nav className="fpe-trilha" aria-label="Passos do funil" style={{ ['--fpe-n' as string]: PASSOS.length }}>
        {PASSOS.map((p, i) => {
          const n = contagem[p.id] ?? 0, antes = i > 0 ? contagem[PASSOS[i - 1].id] ?? 0 : 0
          const taxa = i > 0 && antes > 0 ? Math.round((n / antes) * 100) : null
          return <button key={p.id} type="button" className={`${p.id === passo ? 'aqui' : ''} ${p.bloco === 'whats' ? 'fpe-w' : 'fpe-q'} ${!cadastro && i === 6 ? 'fpe-virada' : ''}`} onClick={() => setPasso(p.id)} title={p.nome}>
            <b>{lista ? n.toLocaleString('pt-BR') : '·'}</b><span>{p.curto}</span>{taxa != null && <em>{taxa}%</em>}
          </button>
        })}
      </nav>

      <div className="fpe-acoes">
        <div className="fpe-modo" role="tablist" aria-label="Quem mostrar">
          <button type="button" role="tab" aria-selected={modo === 'chegou'} className={modo === 'chegou' ? 'on' : ''} onClick={() => setModo('chegou')}>Chegaram até aqui<em>{contagem[passo] ?? 0}</em></button>
          <button type="button" role="tab" aria-selected={modo === 'parou'} className={modo === 'parou' ? 'on' : ''} onClick={() => setModo('parou')}>Pararam aqui<em>{pararam}</em></button>
        </div>
        {anuncios.length > 1 && <select className="fpe-sel" value={anuncio} onChange={(e) => setAnuncio(e.target.value)} aria-label="Filtrar por anúncio">
          <option value="">{cadastro ? 'Todas as origens' : 'Todos os anúncios'}</option>
          {anuncios.map((a) => <option key={a.nome} value={a.nome}>{a.nome} ({a.n})</option>)}
        </select>}
        {!cadastro && <label className="fpe-chave"><input type="checkbox" checked={soContato} onChange={(e) => setSoContato(e.target.checked)} /><span>Só com WhatsApp</span></label>}
        <input className="fpe-busca" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome, WhatsApp ou e-mail" aria-label="Buscar pessoa" />
        <button type="button" className="fpe-baixar" onClick={baixar} disabled={!visiveis.length} title="Baixar esta lista em planilha (CSV)"><Baixar />Baixar lista</button>
      </div>

      <p className="fpe-leitura">
        {lista ? <>
          <b>{visiveis.length.toLocaleString('pt-BR')}</b> {visiveis.length === 1 ? 'pessoa' : 'pessoas'}{modo === 'parou' ? ' pararam neste passo' : ''} · <b>{comContato}</b> com {cadastro ? 'telefone' : 'WhatsApp'}
          {modo === 'chegou' && proximo && (contagem[passo] ?? 0) > 0 && <> · <b>{pararam}</b> não {proximo.id === 'conversa' ? 'começaram a conversa' : 'seguiram adiante'} ({Math.round((pararam / (contagem[passo] || 1)) * 100)}%)</>}
        </> : 'Carregando as pessoas…'}
      </p>

      <div className="fpe-corpo">
        <div className="fpe-lista">
          {erro && <p className="fpe-aviso">{erro}</p>}
          {lista && visiveis.length === 0 && !erro && <p className="fpe-aviso">Ninguém aqui com esse filtro.</p>}
          {visiveis.slice(0, mostrar).map((x) => <Linha key={x.chave} p={x} passo={passo} passos={PASSOS} cadastro={cadastro} aberta={aberta === x.chave} aoAbrir={() => setAberta(aberta === x.chave ? null : x.chave)} />)}
          {visiveis.length > mostrar && <button type="button" className="fpe-mais" onClick={() => setMostrar((n) => n + 120)}>Mostrar mais {Math.min(120, visiveis.length - mostrar)} de {visiveis.length - mostrar}</button>}
        </div>
        {pessoaAberta && <Ficha api={api} parceiro={parceiro} p={pessoaAberta} passos={PASSOS} cadastro={cadastro} aoFechar={() => setAberta(null)} />}
      </div>
    </div>
  </div>
}

/** A régua de 12 pontos: até onde a pessoa foi. */
function Regua({ p, passos }: { p: PessoaDoFunil; passos: Passo[] }) {
  const u = ultimoPasso(p, passos)
  return <span className="fpe-regua" aria-hidden="true">{passos.map((s, i) => <i key={s.id} className={`${p.t[s.id] ? 'fez' : ''} ${i === u ? 'fim' : ''} ${s.bloco === 'whats' ? 'fpe-w' : ''}`} />)}</span>
}

function Linha({ p, passo, passos, cadastro, aberta, aoAbrir }: { p: PessoaDoFunil; passo: PassoDaPessoa; passos: Passo[]; cadastro: boolean; aberta: boolean; aoAbrir: () => void }) {
  const PASSOS = passos
  const u = ultimoPasso(p, passos), nome = nomeDe(p), anonimo = !p.telefone && !p.email
  return <button type="button" className={`fpe-linha ${aberta ? 'aberta' : ''} ${anonimo ? 'anonimo' : ''}`} onClick={aoAbrir}>
    <span className="fpe-avatar" aria-hidden="true">{anonimo ? '·' : iniciais(p.nome || p.nomeWhatsapp || '?')}</span>
    <span className="fpe-quem">
      <b>{nome}</b>
      <small>{anonimo ? (aparelho(p) || 'Sem contato ainda') : [p.nome && p.telefone ? whatsappDoLead(p) : '', p.email].filter(Boolean).join(' · ') || 'Sem e-mail ainda'}</small>
    </span>
    <span className="fpe-origem" title={[p.campanha, p.conjunto, p.anuncioNome].filter(Boolean).join(' › ')}>{cadastro ? origemLegivel(p) : p.anuncioNome || (p.anuncio ? `Anúncio ${p.anuncio.slice(-6)}` : 'Sem anúncio')}</span>
    <span className="fpe-ate"><Regua p={p} passos={passos} /><small>{PASSOS[u]?.fez ?? '—'}{p.deposito != null ? ` · ${dolar(p.deposito)}` : ''}</small></span>
    <span className="fpe-hora"><b>{quando(p.t[passo])}</b><small>{haQuanto(p.ultimaEm)}</small></span>
  </button>
}

function Ficha({ api, parceiro, p, passos, cadastro, aoFechar }: { api: FunilApi; parceiro: string; p: PessoaDoFunil; passos: Passo[]; cadastro: boolean; aoFechar: () => void }) {
  const PASSOS = passos
  const [d, setD] = useState<DetalheDaPessoa | null>(null)
  const [urls, setUrls] = useState<Record<string, string>>({})
  useEffect(() => {
    setD(null); setUrls({})
    if (!api.pessoa || cadastro) return
    let vivo = true
    api.pessoa(parceiro, p.visitante ?? null, p.telefone ?? null).then((x) => {
      if (!vivo) return
      setD(x)
      for (const c of x.comprovantes) if (c.caminho && c.mime !== 'application/pdf' && api.arquivoDoComprovante) {
        const caminho = c.caminho
        api.arquivoDoComprovante(caminho).then((u) => { if (vivo) setUrls((m) => ({ ...m, [caminho]: u })) }).catch(() => { /* sem miniatura */ })
      }
    }).catch(() => { if (vivo) setD({ respostas: [], primeiraMsg: null, comprovantes: [], visitas: null, primeiraVisitaEm: null, lembrete2h: null, lembrete20h: null }) })
    return () => { vivo = false }
  }, [api, parceiro, p.chave, p.visitante, p.telefone, cadastro])

  const u = ultimoPasso(p, passos), nome = nomeDe(p)
  const feitos = PASSOS.filter((s) => p.t[s.id])
  const falta = PASSOS[u + 1]
  return <aside className="fpe-ficha">
    <header>
      <span className="fpe-avatar grande" aria-hidden="true">{p.telefone ? iniciais(p.nome || p.nomeWhatsapp || '?') : '·'}</span>
      <div><b>{nome}</b><small>{cadastro ? [p.temperatura ? `Lead ${p.temperatura}` : 'Lead do cadastro', p.pontos != null ? `${p.pontos} pontos` : ''].filter(Boolean).join(' · ') : p.telefone ? (p.nomeWhatsapp && p.nomeWhatsapp !== p.nome ? `No WhatsApp: ${p.nomeWhatsapp}` : 'Lead do WhatsApp') : 'Visitante do quiz, ainda sem contato'}</small></div>
      <button type="button" className="fpe-x pequeno" onClick={aoFechar} aria-label="Fechar a ficha"><Fechar /></button>
    </header>

    <dl className="fpe-dados">
      {p.telefone && <div><dt>WhatsApp</dt><dd>{numeroDoLead(p) ? <><a href={`https://wa.me/${numeroDoLead(p)}`} target="_blank" rel="noreferrer">{whatsappDoLead(p)}</a><Copiar texto={numeroDoLead(p)!} /></> : <span className="fpe-vazio">{NUMERO_OCULTO}</span>}</dd></div>}
      {codigoDoLead(p) && <div><dt>Código do contato</dt><dd><span>{codigoDoLead(p)}</span><Copiar texto={codigoDoLead(p)!} /></dd></div>}
      {(p.telefone || cadastro) && <div><dt>E-mail</dt><dd>{p.email ? <><span>{p.email}</span><Copiar texto={p.email} /></> : <span className="fpe-vazio">Não informou</span>}</dd></div>}
      {cadastro && <div><dt>Origem</dt><dd>{origemLegivel(p)}{p.meio ? ` · ${p.meio}` : ''}</dd></div>}
      {cadastro && p.pagina && <div><dt>Página</dt><dd>{p.pagina}</dd></div>}
      {cadastro && p.exCliente != null && <div><dt>Já foi cliente</dt><dd>{p.exCliente ? `Sim${p.produtos?.length ? `: ${p.produtos.join(', ')}` : ''}` : 'Não'}</dd></div>}
      {cadastro && p.plano && <div><dt>Plano</dt><dd>{p.plano[0].toUpperCase() + p.plano.slice(1)}</dd></div>}
      {cadastro && p.acessos != null && <div><dt>Acessos</dt><dd>{p.acessos} {p.acessos === 1 ? 'acesso' : 'acessos'}{p.vistoEm ? ` · último ${haQuanto(p.vistoEm)}` : ''}</dd></div>}
      {cadastro && p.notificacoes && <div><dt>Avisos</dt><dd>Ativou as notificações</dd></div>}
      {(p.anuncioNome || p.anuncio) && <div><dt>Anúncio</dt><dd>{p.anuncioNome || `Anúncio ${p.anuncio?.slice(-6)}`}</dd></div>}
      {p.conjunto && <div><dt>Conjunto</dt><dd>{p.conjunto}</dd></div>}
      {p.campanha && <div><dt>Campanha</dt><dd>{p.campanha}</dd></div>}
      {aparelho(p) && <div><dt>Aparelho</dt><dd>{aparelho(p)}{p.visitas && p.visitas > 1 ? ` · ${p.visitas} visitas` : ''}</dd></div>}
      {p.vslPct != null && p.t.vsl && <div><dt>VSL</dt><dd>Assistiu até {Math.round(p.vslPct)}%</dd></div>}
      {p.telefone && (p.msgsRecebidas != null || p.msgsEnviadas != null) && <div><dt>Mensagens</dt><dd>{p.msgsRecebidas ?? 0} dele · {p.msgsEnviadas ?? 0} da I.A.{p.msgsEquipe ? ` · ${p.msgsEquipe} da equipe` : ''}</dd></div>}
      {p.deposito != null && <div><dt>Depósito</dt><dd className="fpe-verde">{dolar(p.deposito)}</dd></div>}
    </dl>

    <section>
      <h4>O caminho até aqui</h4>
      <ol className="fpe-caminho">
        {feitos.map((s, i) => <li key={s.id} className={s.bloco === 'whats' ? 'fpe-w' : ''}><b>{s.fez}</b><span>{quando(p.t[s.id])}</span>{i > 0 && <small>{entre(p.t[feitos[i - 1].id], p.t[s.id])}</small>}</li>)}
        {falta && <li className="falta"><b>Não chegou em: {falta.nome.toLowerCase()}</b><span>{haQuanto(p.ultimaEm) ? `parou ${haQuanto(p.ultimaEm)}` : ''}</span></li>}
      </ol>
      {d && (d.lembrete2h || d.lembrete20h) && <p className="fpe-nota">Lembretes enviados: {[d.lembrete2h ? `2 h (${quando(d.lembrete2h)})` : '', d.lembrete20h ? `20 h (${quando(d.lembrete20h)})` : ''].filter(Boolean).join(' e ')}.</p>}
    </section>

    {d?.primeiraMsg && <section><h4>Primeira mensagem</h4><p className="fpe-balao">{d.primeiraMsg}</p></section>}

    {d && d.comprovantes.length > 0 && <section>
      <h4>Comprovantes enviados</h4>
      <div className="fpe-anexos">{d.comprovantes.map((c) => <button key={c.id} type="button" className={`fpe-anexo ${c.situacao ?? ''}`} title="Abrir os comprovantes de depósito" onClick={() => window.dispatchEvent(new CustomEvent('funil:comprovantes'))}>
        {c.mime === 'application/pdf' ? <span>PDF</span> : c.caminho && urls[c.caminho] ? <img src={urls[c.caminho]} alt="" draggable={false} /> : <span>…</span>}
        <small>{c.situacao === 'aprovado' ? 'Aprovado' : c.situacao === 'recusado' ? 'Recusado' : 'Em dúvida'}</small>
      </button>)}</div>
    </section>}

    {!cadastro && <section>
      <h4>Respostas do quiz</h4>
      {!d ? <p className="fpe-nota">Carregando…</p>
        : d.respostas.length === 0 ? <p className="fpe-nota">{p.visitante ? 'Não respondeu nenhuma pergunta.' : 'Esta conversa não veio ligada a um visitante do quiz.'}</p>
          : <ol className="fpe-respostas">{d.respostas.map((r) => <li key={r.etapa}><small>{r.pergunta}</small><b>{r.resposta}</b></li>)}</ol>}
    </section>}
  </aside>
}
