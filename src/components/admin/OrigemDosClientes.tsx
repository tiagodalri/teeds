/**
 * De onde vieram os clientes (11/12/2026). Tiago: "uma coluna a mais com a origem daquele cliente… campanha x,
 * anúncio tal… depois se eu quiser filtrar uma lista de cliente que veio de uma determinada campanha… filtros
 * inteligentes, me surpreenda". Mockup aprovado em 11/12 (Mockups/origem-dos-clientes.html).
 *
 * - PainelDeOrigens: cartões por canal (quantos e quantos conectaram a Deriv), campanha e anúncio em cascata,
 *   filtros inteligentes que se somam, filtros salvos, o resumo do que está filtrado, planilha e telefones.
 * - CelulaDaOrigem: a coluna Origem da tabela; passando o mouse, a jornada (1º contato, último, cadastro).
 * Tudo vem do banco já contado (teeds_clientes_pagina → origens). Prefixo de CSS: odc-.
 */
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { ClienteRegistro, OrigemDoCliente, OrigensDaLista } from '../../core/teeds/clientes'
import { MARCA } from '../../marca'
import { naPagina } from '../../core/escala'
import { AvatarDoParceiro } from '../parceiros/FiltroDeParceiros'
import '../parceiros/selo-do-parceiro.css'
import './origem-dos-clientes.css'

/** 11/12/2026 (Tiago: "uma tagzinha indicando se é do Naor ou do Victor, uma fotinho em miniatura, com a inicial"). */
const NOMES_DOS_PARCEIROS: Record<string, string> = { n: 'Naor Bezerra', v: 'Victor Cordeiro', d: 'Kaique' }

export interface FiltroDeOrigem { canal: string; campanha: string; anuncio: string; inteligente: string; dias: number }
export const SEM_FILTRO_DE_ORIGEM: FiltroDeOrigem = { canal: '', campanha: '', anuncio: '', inteligente: '', dias: 0 }

const CANAIS: Record<string, { nome: string; sigla: string; cor: string }> = {
  'anuncio-meta': { nome: 'Anúncio Meta', sigla: 'f', cor: '#1877F2' },
  direto: { nome: 'Direto', sigla: '↗', cor: '#51607A' },
  instagram: { nome: 'Instagram', sigla: '◎', cor: '#C13584' },
  stories: { nome: 'Stories', sigla: '●', cor: '#E1306C' },
  whatsapp: { nome: 'WhatsApp', sigla: '✆', cor: '#1FA855' },
  email: { nome: 'E-mail', sigla: '@', cor: '#B78D39' },
  busca: { nome: 'Busca e Facebook', sigla: 'G', cor: '#6B7A90' },
  equipe: { nome: 'Equipe', sigla: '✎', cor: '#7A5A1C' },
  'sem-rastro': { nome: 'Sem rastro', sigla: '?', cor: '#A9A497' },
}
const NAVEGADORES: Record<string, string> = { instagram: 'App do Instagram', facebook: 'App do Facebook', whatsapp: 'Dentro do WhatsApp', tiktok: 'App do TikTok', telegram: 'Telegram', chrome: 'Chrome', safari: 'Safari', edge: 'Edge', firefox: 'Firefox' }
const maiuscula = (t: string) => t ? t[0].toUpperCase() + t.slice(1).replace(/-/g, ' ') : t
export const canalDaOrigem = (canal: string) => CANAIS[canal] ?? { nome: maiuscula(canal), sigla: canal.slice(0, 1).toUpperCase(), cor: '#6B7A90' }

const INTELIGENTES: Array<{ id: string; nome: string; cor: string; dica: string }> = [
  { id: 'nunca-entrou', nome: 'Nunca entrou', cor: '#E8A33D', dica: 'Cadastrou e nunca abriu a plataforma' },
  { id: 'sem-deriv', nome: 'Entrou e não conectou a Deriv', cor: '#B4412E', dica: 'Já entrou, mas não ligou nenhuma conta da Deriv' },
  { id: 'sem-saldo', nome: 'Conectou e está sem saldo', cor: '#B78D39', dica: 'Tem conta real ligada com menos de US$ 1' },
  { id: 'com-saldo', nome: 'Com saldo real', cor: '#1D7A4E', dica: 'Conta real com US$ 1 ou mais' },
  { id: 'esfriando', nome: 'Esfriando: 7+ dias sem entrar', cor: '#6E7787', dica: 'Já entrou, mas não volta há mais de 7 dias' },
  { id: 'novos', nome: 'Novos da semana', cor: '#2E6BD8', dica: 'Cadastro nos últimos 7 dias' },
]
export const nomeDoInteligente = (id: string) => INTELIGENTES.find((i) => i.id === id)?.nome ?? id

const PERIODOS: Array<[number, string]> = [[0, 'Todo o período'], [1, 'Cadastro: hoje'], [7, 'Cadastro: 7 dias'], [30, 'Cadastro: 30 dias'], [90, 'Cadastro: 90 dias']]
export const nomeDoPeriodo = (d: number) => PERIODOS.find(([n]) => n === d)?.[1] ?? `Cadastro: ${d} dias`

/** O nome do anúncio sem o prefixo da marca ("GF | NB1 | Quente" → "NB1 · Quente"). */
export const nomeCurtoDoAnuncio = (nome?: string | null) => (nome ?? '').replace(/^\s*GF\s*\|\s*/i, '').split('|').map((p) => p.trim()).filter(Boolean).join(' · ')
/** O nome de um anúncio para mostrar: o da Meta; sem ele, o próprio código quando não é só número (utm_content escrito à mão). */
export const nomeDoAnuncio = (nome: string | null | undefined, id: string) => nomeCurtoDoAnuncio(nome) || (/^\d+$/.test(id) ? `Anúncio ${id}` : nomeCurtoDoAnuncio(id))
const pct = (parte: number, total: number) => (total > 0 ? Math.round((parte / total) * 100) : 0)
const inteiro = (n: number) => n.toLocaleString('pt-BR')
const dinheiro = (n: number) => `US$ ${n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const quando = (iso?: string) => {
  if (!iso) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

/** As duas linhas da coluna Origem: o que é, e o detalhe (campanha, link). */
export function linhasDaOrigem(o: OrigemDoCliente): { titulo: string; detalhe: string } {
  const c = canalDaOrigem(o.canal)
  switch (o.canal) {
    case 'anuncio-meta': {
      const curto = o.anuncioId ? nomeDoAnuncio(o.anuncioNome, o.anuncioId) : nomeCurtoDoAnuncio(o.anuncioNome)
      const titulo = curto ? `Anúncio · ${curto.replace(/^Anúncio /, '')}` : 'Anúncio Meta'
      // anúncio de conversa (Contato): a pessoa chamou no WhatsApp pelo anúncio e o cadastro saiu do atendimento
      if (o.via === 'whatsapp') return { titulo, detalhe: `Pelo WhatsApp${o.campanha ? ` · ${o.campanha}` : ''}` }
      return { titulo, detalhe: o.campanha ?? '' }
    }
    case 'whatsapp': {
      const atendimento = o.link === 'wpp-atendimento' || o.meio === 'atendimento'
      return { titulo: atendimento ? 'WhatsApp · atendimento' : o.linkNome ?? 'WhatsApp · comunidade', detalhe: atendimento ? (o.campanha ?? 'Conversa no WhatsApp') : (o.campanha ?? o.link ?? '') }
    }
    case 'instagram': {
      const bio = o.meio === 'bio' || o.conteudo === 'link_in_bio'
      return { titulo: o.linkNome ?? (bio ? 'Instagram · bio' : o.meio === 'manychat' ? 'Instagram · ManyChat' : 'Instagram'), detalhe: o.campanha && o.campanha !== 'cadastro-planos' ? o.campanha : bio ? 'Link da bio' : 'Veio do Instagram' }
    }
    case 'stories': case 'email':
      return { titulo: o.linkNome ?? c.nome, detalhe: o.campanha ?? o.link ?? '' }
    case 'direto': return { titulo: 'Direto', detalhe: o.linkNome ?? 'Digitou o endereço ou link salvo' }
    case 'busca': return { titulo: o.origem === 'google' || /google/i.test(o.ref ?? '') ? 'Busca do Google' : 'Facebook', detalhe: o.campanha ?? 'Sem campanha' }
    case 'equipe': return { titulo: 'Cadastro da equipe', detalhe: 'Feito pelo painel' }
    case 'sem-rastro': return { titulo: 'Sem rastro', detalhe: 'Cadastro sem marcação' }
    default: return { titulo: o.linkNome ?? c.nome, detalhe: o.campanha ?? o.link ?? '' }
  }
}

function Selo({ canal, pequeno }: { canal: string; pequeno?: boolean }) {
  const c = canalDaOrigem(canal)
  return <span className={`odc-selo${pequeno ? ' peq' : ''}`} style={{ background: c.cor }} aria-hidden>{c.sigla}</span>
}

/** A célula da coluna Origem, com a jornada ao passar o mouse (desenhada fora da tabela, que corta o que vaza). */
export function CelulaDaOrigem({ cliente, filtrar }: { cliente: ClienteRegistro; filtrar: (f: Partial<FiltroDeOrigem>) => void }) {
  const o = cliente.origem
  const ref = useRef<HTMLSpanElement>(null)
  const [aberto, setAberto] = useState<{ x: number; y: number; acima: boolean } | null>(null)
  const fechar = useRef<number>()
  if (!o) return <span className="odc-cel"><span className="odc-txt"><small>—</small></span></span>
  const { titulo, detalhe } = linhasDaOrigem(o)
  const abrir = () => {
    window.clearTimeout(fechar.current)
    const r = ref.current?.getBoundingClientRect()
    if (!r) return
    const acima = r.bottom + 260 > window.innerHeight
    setAberto({ x: naPagina(r.left), y: naPagina(acima ? r.top : r.bottom), acima })
  }
  const sair = () => { fechar.current = window.setTimeout(() => setAberto(null), 160) }
  const parceiro = cliente.parceiro && cliente.parceiro !== 'direto' ? cliente.parceiro : ''
  const nomeDoParceiro = parceiro ? NOMES_DOS_PARCEIROS[parceiro] ?? parceiro : ''
  return <span className="odc-cel" ref={ref} onMouseEnter={abrir} onMouseLeave={sair}>
    <Selo canal={o.canal} />
    <span className="odc-txt"><b>{titulo}</b>{detalhe && <small>{detalhe}</small>}</span>
    {parceiro && <em className={`psl odc-parc c-${parceiro}`} title={`Cliente do ${nomeDoParceiro}`}>
      <AvatarDoParceiro codigo={parceiro} nome={nomeDoParceiro} tamanho={18} /><span className="psl-nome">{nomeDoParceiro.slice(0, 1).toUpperCase()}</span>
    </em>}
    {aberto && createPortal(<Jornada cliente={cliente} origem={o} pos={aberto} manter={() => window.clearTimeout(fechar.current)} sair={sair}
      filtrar={(f) => { setAberto(null); filtrar(f) }} />, document.body)}
  </span>
}

function Jornada({ cliente, origem: o, pos, manter, sair, filtrar }: {
  cliente: ClienteRegistro; origem: OrigemDoCliente; pos: { x: number; y: number; acima: boolean }
  manter: () => void; sair: () => void; filtrar: (f: Partial<FiltroDeOrigem>) => void
}) {
  const { titulo, detalhe } = linhasDaOrigem(o)
  const primeiroNome = (cliente.nome ?? '').trim().split(/\s+/)[0] || 'o cliente'
  const aparelho = [o.dispositivo ? maiuscula(o.dispositivo) : '', o.navegador ? (NAVEGADORES[o.navegador] ?? maiuscula(o.navegador)) : ''].filter(Boolean).join(' · ')
  const u = o.ultimo
  const ultimoDiferente = u && (u.canal !== o.canal || u.campanha !== o.campanha || u.link !== o.link || u.anuncioNome !== o.anuncioNome)
  const ultimoTexto = u ? (u.anuncioNome ? `Anúncio "${nomeCurtoDoAnuncio(u.anuncioNome)}"` : u.link ? `${canalDaOrigem(u.canal ?? '').nome} · link ${u.link}` : `${canalDaOrigem(u.canal ?? '').nome}${u.campanha ? ` · ${u.campanha}` : ''}`) : ''
  let caminho = ''
  try { caminho = o.pagina ? new URL(o.pagina).pathname : '' } catch { caminho = '' }
  // o portal leva os cliques de volta à linha (um botão que abre a ficha): aqui dentro eles param
  return <div className={`odc-jornada${pos.acima ? ' acima' : ''}`} style={{ left: pos.x, top: pos.y }} onMouseEnter={manter} onMouseLeave={sair} onClick={(e) => e.stopPropagation()} role="dialog" aria-label={`Como ${primeiroNome} chegou`}>
    <h4>Como {primeiroNome} chegou</h4>
    <ol>
      {o.via === 'whatsapp'
        ? <li><i /><div><b>Chamou no WhatsApp{o.conversaEm ? ` · ${quando(o.conversaEm)}` : ''}</b><span>Pelo anúncio "{nomeCurtoDoAnuncio(o.anuncioNome) || o.anuncioId}"</span>{o.campanha && <span>Campanha {o.campanha}</span>}{o.conjunto && <span>Público {o.conjunto}</span>}</div></li>
        : <li><i /><div><b>1º contato{o.primeiraEm ? ` · ${quando(o.primeiraEm)}` : ''}</b><span>{titulo}{detalhe ? ` · ${detalhe}` : ''}</span>{aparelho && <span>{aparelho}</span>}</div></li>}
      {ultimoDiferente && <li><i /><div><b>Último contato{o.ultimaEm ? ` · ${quando(o.ultimaEm)}` : ''}</b><span>{ultimoTexto}</span></div></li>}
      <li className="fim"><i /><div><b>Cadastro · {quando(cliente.criadoEm)}</b><span>{[caminho, o.visitas && o.visitas > 1 ? `${o.visitas} visitas` : ''].filter(Boolean).join(' · ') || 'Cadastro na plataforma'}</span></div></li>
    </ol>
    <div className="odc-j-acoes">
      <span role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); filtrar({ canal: o.canal, campanha: '', anuncio: '' }) }}>Todos de {canalDaOrigem(o.canal).nome}</span>
      {o.campanha && <span role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); filtrar({ canal: o.canal, campanha: o.campanha!, anuncio: '' }) }}>Todos desta campanha</span>}
      {o.anuncioId && <span role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); filtrar({ canal: o.canal, campanha: o.campanha ?? '', anuncio: o.anuncioId! }) }}>Todos deste anúncio</span>}
    </div>
  </div>
}

interface FiltroSalvo { nome: string; filtro: FiltroDeOrigem }
const CHAVE_SALVOS = `${MARCA.id}.clientes.filtros-salvos.v1`
const lerSalvos = (): FiltroSalvo[] => { try { return JSON.parse(localStorage.getItem(CHAVE_SALVOS) ?? '[]') } catch { return [] } }

const STATUS: Array<[string, string]> = [['ativo', 'Ativos'], ['suspenso', 'Suspensos'], ['expirado', 'Expirados'], ['cancelado', 'Cancelados']]
const ORDENS: Array<[string, string]> = [['cadastro', 'Mais novos primeiro'], ['cadastro-asc', 'Mais antigos primeiro'], ['acesso', 'Último acesso'], ['saldo', 'Maior saldo real'], ['markup', 'Mais markup'], ['nome', 'Nome (A a Z)'], ['origem', 'Origem']]

/**
 * Os filtros da Base de clientes (2ª versão, 11/12/2026, Tiago: "ficou meio confuso… integrando mais com a base…
 * melhore a ux/ui"). O mesmo desenho dos filtros de Leads (AdminPendentes, pdq-): uma caixa só com a busca, linhas
 * com o rótulo à esquerda (Atalhos, Quando, Origem), "Mais filtros" para o status e o rodapé com a contagem, as
 * etiquetas ligadas, a ordem, limpar, planilha e telefones. A leitura do filtro (Deriv contra a média) fica numa
 * linha logo abaixo do rodapé.
 */
export function FiltrosDaBase({ busca, setBusca, status, setStatus, ordem, setOrdem, total, filtrados, ativos, expirados,
  origens, filtro, mudar, exportar, carregando }: {
  busca: string; setBusca: (v: string) => void
  status: string; setStatus: (v: string) => void
  ordem: string; setOrdem: (v: string) => void
  total: number; filtrados: number; ativos?: number; expirados?: number
  origens?: OrigensDaLista
  filtro: FiltroDeOrigem
  mudar: (f: Partial<FiltroDeOrigem>) => void
  /** Busca a lista inteira do filtro (todas as páginas) para a planilha e os telefones. */
  exportar: () => Promise<ClienteRegistro[]>
  carregando?: boolean
}) {
  const [salvos, setSalvos] = useState<FiltroSalvo[]>(lerSalvos)
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState('')
  const [mais, setMais] = useState(false)
  const campo = useRef<HTMLInputElement>(null)
  useEffect(() => { if (!aviso) return; const t = window.setTimeout(() => setAviso(''), 2600); return () => window.clearTimeout(t) }, [aviso])
  // "/" foca a busca, como nos filtros de Leads
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement | null
      if (e.key !== '/' || e.metaKey || e.ctrlKey || alvo?.closest('input, textarea, select, [contenteditable="true"]')) return
      e.preventDefault(); campo.current?.focus()
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [])
  const guardar = (lista: FiltroSalvo[]) => { setSalvos(lista); try { localStorage.setItem(CHAVE_SALVOS, JSON.stringify(lista)) } catch { /* sem armazenamento */ } }

  const comOrigem = !!origens && origens.canais.some((c) => c.canal !== 'sem-rastro')
  const anuncioEscolhido = origens?.anuncios.find((a) => a.id === filtro.anuncio)
  const ligados: Array<[string, () => void]> = []
  if (busca.trim()) ligados.push([`"${busca.trim()}"`, () => setBusca('')])
  if (filtro.inteligente) ligados.push([nomeDoInteligente(filtro.inteligente), () => mudar({ inteligente: '' })])
  if (filtro.dias) ligados.push([nomeDoPeriodo(filtro.dias), () => mudar({ dias: 0 })])
  if (filtro.canal) ligados.push([canalDaOrigem(filtro.canal).nome, () => mudar({ canal: '', campanha: '', anuncio: '' })])
  if (filtro.campanha) ligados.push([filtro.campanha, () => mudar({ campanha: '', anuncio: '' })])
  if (filtro.anuncio) ligados.push([nomeDoAnuncio(anuncioEscolhido?.nome, filtro.anuncio), () => mudar({ anuncio: '' })])
  if (status !== 'todos') ligados.push([STATUS.find(([v]) => v === status)?.[1] ?? status, () => setStatus('todos')])
  const filtrandoOrigem = Boolean(filtro.canal || filtro.campanha || filtro.anuncio || filtro.inteligente || filtro.dias)
  const filtrando = filtrandoOrigem || !!busca.trim() || status !== 'todos'
  const nomeDoFiltro = ligados.filter(([t]) => !t.startsWith('"')).map(([t]) => t).join(' + ')
  const limpar = () => { mudar(SEM_FILTRO_DE_ORIGEM); setBusca(''); setStatus('todos') }

  const baixar = async () => {
    setOcupado('planilha')
    try {
      const lista = await exportar()
      const cab = ['Nome', 'E-mail', 'Telefone', 'Parceiro', 'Origem', 'Detalhe', 'Campanha', 'Anúncio', 'Link', 'Cadastro', 'Último acesso', 'Acessos', 'Status', 'Markup (US$)']
      const cel = (v: unknown) => { const t = String(v ?? ''); return /[";\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t }
      const linhas = lista.map((c) => {
        const o = c.origem
        const l = o ? linhasDaOrigem(o) : { titulo: '', detalhe: '' }
        return [c.nome, c.email, c.telefone, c.parceiro ? NOMES_DOS_PARCEIROS[c.parceiro] ?? c.parceiro : 'Direto', o ? canalDaOrigem(o.canal).nome : '', l.titulo, o?.campanha, o?.anuncioNome, o?.linkNome ?? o?.link,
          c.criadoEm ? new Date(c.criadoEm).toLocaleString('pt-BR') : '', c.totalAcessos > 0 && c.vistoEm ? new Date(c.vistoEm).toLocaleString('pt-BR') : 'Nunca acessou',
          c.totalAcessos, c.statusAcesso, c.markupTotal == null ? '' : c.markupTotal.toFixed(2).replace('.', ',')].map(cel).join(';')
      })
      const blob = new Blob(['﻿' + [cab.join(';'), ...linhas].join('\n')], { type: 'text/csv;charset=utf-8' })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      const dia = new Date().toLocaleDateString('pt-BR').replace(/\//g, '-')
      a.download = `Clientes${nomeDoFiltro ? ` - ${nomeDoFiltro.replace(/[\\/:*?"<>|]/g, '').slice(0, 80)}` : ''} - ${dia}.csv`
      a.click()
      window.setTimeout(() => URL.revokeObjectURL(a.href), 4000)
      setAviso(`Planilha com ${inteiro(lista.length)} clientes baixada`)
    } catch { setAviso('Não deu para montar a planilha. Tente de novo.') } finally { setOcupado('') }
  }
  const copiarTelefones = async () => {
    setOcupado('telefones')
    try {
      const lista = await exportar()
      const fones = [...new Set(lista.map((c) => (c.telefone ?? '').replace(/[^\d+]/g, '')).filter((t) => t.replace(/\D/g, '').length >= 10))]
      await navigator.clipboard.writeText(fones.join('\n'))
      setAviso(`${inteiro(fones.length)} telefones copiados`)
    } catch { setAviso('Não deu para copiar. Tente de novo.') } finally { setOcupado('') }
  }
  const salvar = () => {
    if (!nomeDoFiltro) return
    if (salvos.some((s) => s.nome === nomeDoFiltro)) { setAviso('Esse filtro já está salvo'); return }
    guardar([...salvos, { nome: nomeDoFiltro, filtro }].slice(-12))
    setAviso('Filtro salvo')
  }

  const r = origens?.resumo
  const mediaDeriv = r ? pct(r.baseDeriv, r.baseTotal) : 0
  const derivAqui = r ? pct(r.deriv, r.total) : 0
  const tom = r && r.total >= 5 ? (derivAqui + 5 < mediaDeriv ? 'ruim' : derivAqui > mediaDeriv + 5 ? 'bom' : '') : ''
  const melhor = origens?.melhorAnuncio && (filtro.canal === 'anuncio-meta' || filtro.campanha) && !filtro.anuncio ? origens.melhorAnuncio : null
  const ordemNaLista = ORDENS.some(([v]) => v === ordem)

  return <div className={`odc${carregando ? ' carregando' : ''}`} role="search" aria-label="Filtrar clientes">
    <div className="odc-busca">
      <input ref={campo} id="clientes-busca" type="search" value={busca} placeholder="Nome, e-mail, telefone, CPF, campanha ou anúncio" aria-label="Buscar cliente"
        onChange={(e) => setBusca(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape' && busca) { e.preventDefault(); setBusca('') } }} />
      {busca ? <button type="button" className="odc-busca-limpar" aria-label="Limpar a busca" onClick={() => { setBusca(''); campo.current?.focus() }}>×</button> : <kbd className="odc-tecla" aria-hidden="true">/</kbd>}
    </div>

    {origens && <div className="odc-grupo">
      <span className="odc-rot">Atalhos</span>
      <div className="odc-pilulas">
        {INTELIGENTES.map((i) => {
          const on = filtro.inteligente === i.id
          const n = origens.inteligentes[i.id] ?? 0
          return <button type="button" key={i.id} className="odc-pilula odc-atalho" aria-pressed={on} disabled={!n && !on} title={i.dica} onClick={() => mudar({ inteligente: on ? '' : i.id })}>
            <i style={{ background: i.cor }} aria-hidden="true" />{i.nome}<b>{inteiro(n)}</b>
          </button>
        })}
        {salvos.map((s) => <span key={s.nome} className="odc-salvo">
          <button type="button" onClick={() => mudar({ ...SEM_FILTRO_DE_ORIGEM, ...s.filtro })} title="Aplicar este filtro salvo">★ {s.nome}</button>
          <button type="button" className="x" onClick={() => guardar(salvos.filter((x) => x.nome !== s.nome))} aria-label={`Apagar o filtro salvo ${s.nome}`}>×</button>
        </span>)}
      </div>
    </div>}

    {origens && <div className="odc-grupo">
      <span className="odc-rot">Quando</span>
      <div className="odc-pilulas" role="group" aria-label="Período do cadastro">
        {PERIODOS.map(([n, t]) => <button type="button" key={n} className="odc-pilula" aria-pressed={filtro.dias === n} onClick={() => mudar({ dias: n })}>{n ? maiuscula(t.replace('Cadastro: ', '')) : 'Qualquer data'}</button>)}
      </div>
    </div>}

    {comOrigem && origens && <div className="odc-grupo">
      <span className="odc-rot">Origem</span>
      <div className="odc-origem">
        <div className="odc-pilulas" role="group" aria-label="Canal de origem">
          {origens.canais.map((c) => {
            const info = canalDaOrigem(c.canal)
            const on = filtro.canal === c.canal
            return <button type="button" key={c.canal} className="odc-pilula odc-canal" aria-pressed={on} style={{ ['--cor' as string]: info.cor }}
              onClick={() => mudar(on ? { canal: '', campanha: '', anuncio: '' } : { canal: c.canal, campanha: '', anuncio: '' })}
              title={`${info.nome}: ${inteiro(c.total)} clientes, ${pct(c.deriv, c.total)}% conectaram a Deriv`}>
              <Selo canal={c.canal} pequeno />{info.nome}<b>{inteiro(c.total)}</b><em className="odc-taxa">{pct(c.deriv, c.total)}%</em>
            </button>
          })}
        </div>
        <div className="odc-selects">
          <select className={filtro.campanha ? 'on' : ''} value={filtro.campanha} onChange={(e) => mudar({ campanha: e.target.value, anuncio: '' })} aria-label="Campanha">
            <option value="">Todas as campanhas</option>
            {filtro.campanha && !origens.campanhas.some((c) => c.campanha === filtro.campanha) && <option value={filtro.campanha}>{filtro.campanha}</option>}
            {origens.campanhas.map((c) => <option key={c.campanha} value={c.campanha}>{c.campanha} · {inteiro(c.total)} · {pct(c.deriv, c.total)}% Deriv</option>)}
          </select>
          <select className={filtro.anuncio ? 'on' : ''} value={filtro.anuncio} onChange={(e) => mudar({ anuncio: e.target.value })} aria-label="Anúncio" disabled={!origens.anuncios.length && !filtro.anuncio}>
            <option value="">Todos os anúncios</option>
            {filtro.anuncio && !anuncioEscolhido && <option value={filtro.anuncio}>{nomeDoAnuncio(null, filtro.anuncio)}</option>}
            {origens.anuncios.map((a) => <option key={a.id} value={a.id}>{nomeDoAnuncio(a.nome, a.id)} · {inteiro(a.total)} · {pct(a.deriv, a.total)}% Deriv</option>)}
          </select>
        </div>
        <small className="odc-legenda">O número é quantos clientes vieram; a porcentagem, quantos deles conectaram a Deriv.</small>
      </div>
    </div>}

    <div className={`odc-mais${mais ? ' aberto' : ''}`}>
      <button type="button" className="odc-mais-botao" aria-expanded={mais} onClick={() => setMais((v) => !v)}>
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4" /></svg>
        Mais filtros{status !== 'todos' && <b>1</b>}<span className="odc-seta" aria-hidden="true" />
      </button>
      {mais && <div className="odc-mais-painel">
        <div className="odc-campo">
          <span className="odc-rot">Status do acesso</span>
          <div className="odc-segmento" role="group" aria-label="Status do acesso">
            <button type="button" aria-pressed={status === 'todos'} onClick={() => setStatus('todos')}>Todos</button>
            {STATUS.map(([v, n]) => <button type="button" key={v} aria-pressed={status === v} onClick={() => setStatus(status === v ? 'todos' : v)}>{n}
              {v === 'ativo' && ativos != null && <b>{inteiro(ativos)}</b>}{v === 'expirado' && expirados != null && <b>{inteiro(expirados)}</b>}</button>)}
          </div>
        </div>
      </div>}
    </div>

    <div className="odc-rodape">
      <span className="odc-contagem" aria-live="polite"><b>{inteiro(filtrados)}</b> {filtrados !== total ? `de ${inteiro(total)} clientes` : filtrados === 1 ? 'cliente' : 'clientes'}</span>
      {ligados.length > 0 && <div className="odc-ligados">{ligados.map(([n, tirar]) => <button type="button" key={n} onClick={tirar} aria-label={`Tirar o filtro ${n}`} title={n}><span>{n}</span><i aria-hidden="true">×</i></button>)}</div>}
      <div className="odc-acoes">
        <label className="odc-ordem"><span>Ordenar</span><select value={ordem} onChange={(e) => setOrdem(e.target.value)}>
          {!ordemNaLista && <option value={ordem}>Pela coluna da tabela</option>}
          {ORDENS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
        </select></label>
        {filtrandoOrigem && nomeDoFiltro && <button type="button" onClick={salvar}>Salvar filtro</button>}
        {filtrando && <button type="button" onClick={limpar}>Limpar filtros</button>}
        <button type="button" onClick={() => void baixar()} disabled={!!ocupado || !filtrados}>{ocupado === 'planilha' ? 'Montando…' : 'Baixar lista'}</button>
        <button type="button" onClick={() => void copiarTelefones()} disabled={!!ocupado || !filtrados}>{ocupado === 'telefones' ? 'Copiando…' : 'Copiar telefones'}</button>
      </div>
    </div>

    {filtrandoOrigem && r && r.total > 0 && <p className="odc-leitura">
      <span>Deste filtro:</span>
      <span><b>{pct(r.acessaram, r.total)}%</b> já entraram</span>
      <span className={tom}><b>{derivAqui}%</b> conectaram a Deriv <small>(média {mediaDeriv}%)</small></span>
      <span><b>{inteiro(r.comSaldo)}</b> com saldo real</span>
      <span><b>{dinheiro(r.markup)}</b> de markup</span>
      {melhor && <span className="bom">Melhor anúncio: <b>{nomeDoAnuncio(melhor.nome, melhor.id)}</b> <small>({pct(melhor.deriv, melhor.total)}% de {inteiro(melhor.total)})</small></span>}
    </p>}
    {aviso && <p className="odc-aviso" role="status">{aviso}</p>}
  </div>
}
