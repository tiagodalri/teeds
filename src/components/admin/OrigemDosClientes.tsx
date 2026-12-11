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
import { escalaDaPagina, naPagina } from '../../core/escala'
import { AvatarDoParceiro } from '../parceiros/FiltroDeParceiros'
import '../parceiros/selo-do-parceiro.css'
import './origem-dos-clientes.css'

/** 11/12/2026 (Tiago: "uma tagzinha indicando se é do Naor ou do Victor, uma fotinho em miniatura, com a inicial"). */
const NOMES_DOS_PARCEIROS: Record<string, string> = { n: 'Naor Bezerra', v: 'Victor Cordeiro', d: 'Kaique' }

export interface FiltroDeOrigem { canal: string; campanha: string; anuncio: string; inteligente: string; dias: number; de: string; ate: string }
export const SEM_FILTRO_DE_ORIGEM: FiltroDeOrigem = { canal: '', campanha: '', anuncio: '', inteligente: '', dias: 0, de: '', ate: '' }
const ddmm = (iso: string) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '')
/** "01/12 a 10/12", "desde 01/12", "até 10/12" ou "11/12" (um dia só). */
export const rotuloDasDatas = (de: string, ate: string) => (de && ate ? (de === ate ? ddmm(de) : `${ddmm(de)} a ${ddmm(ate)}`) : de ? `desde ${ddmm(de)}` : ate ? `até ${ddmm(ate)}` : '')
const hojeISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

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
/** As visões prontas, em abas no topo da tabela (são os filtros inteligentes). */
const VISOES: Array<[string, string]> = [['', 'Todos'], ['nunca-entrou', 'Nunca entraram'], ['sem-deriv', 'Sem Deriv'], ['sem-saldo', 'Sem saldo'], ['com-saldo', 'Com saldo'], ['esfriando', 'Esfriando'], ['novos', 'Novos da semana']]

/** Um botão da barra que abre uma janelinha (desenhada no body: o cartão da tabela corta o que vaza). */
function Menu({ rotulo, valor, ativo, limpar, largura = 300, alinhar = 'esquerda', icone, children }: {
  rotulo: string; valor?: string; ativo?: boolean; limpar?: () => void; largura?: number; alinhar?: 'esquerda' | 'direita'
  icone?: React.ReactNode; children: (fechar: () => void) => React.ReactNode
}) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)
  const botao = useRef<HTMLButtonElement>(null)
  const caixa = useRef<HTMLDivElement>(null)
  const fechar = () => setPos(null)
  const abrir = () => {
    const r = botao.current?.getBoundingClientRect()
    if (!r) return
    const larg = largura * escalaDaPagina() // a janelinha mede `largura` px da página; na tela, com a escala de 90%
    const x = alinhar === 'direita' ? r.right - larg : Math.min(r.left, window.innerWidth - larg - 12)
    setPos({ x: naPagina(Math.max(8, x)), y: naPagina(r.bottom + 6) })
  }
  useEffect(() => {
    if (!pos) return
    const fora = (e: MouseEvent) => { const t = e.target as Node; if (!caixa.current?.contains(t) && !botao.current?.contains(t)) fechar() }
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') fechar() }
    const rolar = () => fechar()
    document.addEventListener('mousedown', fora); document.addEventListener('keydown', tecla); window.addEventListener('scroll', rolar, true)
    return () => { document.removeEventListener('mousedown', fora); document.removeEventListener('keydown', tecla); window.removeEventListener('scroll', rolar, true) }
  }, [pos])
  return <span className={`odc-menu${ativo ? ' ativo' : ''}${pos ? ' aberto' : ''}`}>
    <button ref={botao} type="button" className="odc-menu-botao" aria-expanded={!!pos} aria-haspopup="dialog" title={valor ? `${rotulo}: ${valor}` : rotulo} onClick={() => (pos ? fechar() : abrir())}>
      {icone}<span className="odc-menu-rot">{rotulo}</span>{valor && <b title={valor}>{valor}</b>}{!ativo && <i className="odc-seta" aria-hidden="true" />}
    </button>
    {ativo && limpar && <button type="button" className="odc-menu-x" aria-label={`Tirar o filtro ${rotulo}`} onClick={limpar}>×</button>}
    {pos && createPortal(<div ref={caixa} className="odc-pop" style={{ left: pos.x, top: pos.y, width: largura }} role="dialog" aria-label={rotulo}>{children(fechar)}</div>, document.body)}
  </span>
}

/** Uma linha de opção numa janelinha: nome, quantos e a barrinha de quantos conectaram a Deriv. */
function Opcao({ on, nome, sub, total, deriv, selo, onClick }: { on: boolean; nome: string; sub?: string; total?: number; deriv?: number; selo?: React.ReactNode; onClick: () => void }) {
  return <button type="button" className={`odc-op${on ? ' on' : ''}`} aria-pressed={on} onClick={onClick}>
    {selo}<span className="odc-op-nome"><span>{nome}</span>{sub && <small>{sub}</small>}</span>
    {total != null && <span className="odc-op-num"><b>{inteiro(total)}</b>{deriv != null && <span className="odc-op-taxa" title={`${pct(deriv, total)}% conectaram a Deriv`}><i style={{ width: `${pct(deriv, total)}%` }} /><em>{pct(deriv, total)}%</em></span>}</span>}
  </button>
}

/**
 * Os filtros da Base de clientes (3ª versão, 11/12/2026, Tiago: "esse card separado com filtros não tá legal… tá
 * zuado"). Tudo dentro da tabela: abas de visão no topo (os filtros inteligentes, com a contagem) e uma barra de
 * ferramentas colada no cabeçalho, com busca e botões que abrem janelinhas (Origem, Campanha, Anúncio, Cadastro,
 * Status). O botão mostra o filtro escolhido e tem o × para tirar. À direita: contagem, ordem e o "⋯" com planilha,
 * telefones e filtros salvos. Com filtro ligado, uma linha fina diz como está o grupo (Deriv contra a média).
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
  const [procuraCampanha, setProcuraCampanha] = useState('')
  const campo = useRef<HTMLInputElement>(null)
  useEffect(() => { if (!aviso) return; const t = window.setTimeout(() => setAviso(''), 2600); return () => window.clearTimeout(t) }, [aviso])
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
  const filtrandoOrigem = Boolean(filtro.canal || filtro.campanha || filtro.anuncio || filtro.inteligente || filtro.dias || filtro.de || filtro.ate)
  const datas = rotuloDasDatas(filtro.de, filtro.ate)
  const [de, setDe] = useState(filtro.de)
  const [ate, setAte] = useState(filtro.ate)
  // "Limpar" e os filtros salvos mudam as datas por fora: os campos acompanham
  useEffect(() => { setDe(filtro.de); setAte(filtro.ate) }, [filtro.de, filtro.ate])
  const filtrando = filtrandoOrigem || !!busca.trim() || status !== 'todos'
  const partes = [filtro.inteligente && nomeDoInteligente(filtro.inteligente), filtro.dias && nomeDoPeriodo(filtro.dias), datas && `Cadastro: ${datas}`, filtro.canal && canalDaOrigem(filtro.canal).nome,
    filtro.campanha, filtro.anuncio && nomeDoAnuncio(anuncioEscolhido?.nome, filtro.anuncio)].filter(Boolean) as string[]
  const nomeDoFiltro = partes.join(' + ')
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
  const campanhas = (origens?.campanhas ?? []).filter((c) => !procuraCampanha.trim() || c.campanha.toLowerCase().includes(procuraCampanha.trim().toLowerCase()))
  const totalVisao = (id: string) => (id ? origens?.inteligentes[id] ?? 0 : null)

  return <div className={`odc${carregando ? ' carregando' : ''}`} role="search" aria-label="Filtrar clientes">
    {origens && <div className="odc-visoes" role="tablist" aria-label="Visões">
      {VISOES.map(([id, nome]) => {
        const on = filtro.inteligente === id
        const n = totalVisao(id)
        return <button type="button" role="tab" key={id || 'todos'} aria-selected={on} className={on ? 'on' : ''} disabled={n === 0 && !on}
          title={INTELIGENTES.find((i) => i.id === id)?.dica} onClick={() => mudar({ inteligente: id })}>{nome}{n != null && <b>{inteiro(n)}</b>}</button>
      })}
    </div>}

    <div className="odc-barra">
      <label className="odc-busca">
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <input ref={campo} id="clientes-busca" type="search" value={busca} placeholder="Buscar cliente, campanha ou anúncio" aria-label="Buscar cliente"
          onChange={(e) => setBusca(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape' && busca) { e.preventDefault(); setBusca('') } }} />
        {busca ? <button type="button" className="odc-busca-x" aria-label="Limpar a busca" onClick={() => { setBusca(''); campo.current?.focus() }}>×</button> : <kbd aria-hidden="true">/</kbd>}
      </label>

      {comOrigem && origens && <Menu rotulo="Origem" valor={filtro.canal ? canalDaOrigem(filtro.canal).nome : undefined} ativo={!!filtro.canal} limpar={() => mudar({ canal: '', campanha: '', anuncio: '' })} largura={330}
        icone={filtro.canal ? <Selo canal={filtro.canal} pequeno /> : undefined}>
        {(fechar) => <>
          <p className="odc-pop-tit">De onde vieram <small>quantos · conectaram a Deriv</small></p>
          {origens.canais.map((c) => <Opcao key={c.canal} on={filtro.canal === c.canal} nome={canalDaOrigem(c.canal).nome} total={c.total} deriv={c.deriv} selo={<Selo canal={c.canal} pequeno />}
            onClick={() => { mudar(filtro.canal === c.canal ? { canal: '', campanha: '', anuncio: '' } : { canal: c.canal, campanha: '', anuncio: '' }); fechar() }} />)}
        </>}
      </Menu>}

      {comOrigem && origens && <Menu rotulo="Campanha" valor={filtro.campanha || undefined} ativo={!!filtro.campanha} limpar={() => mudar({ campanha: '', anuncio: '' })} largura={420}>
        {(fechar) => <>
          {origens.campanhas.length > 6 && <input className="odc-pop-busca" autoFocus placeholder="Procurar campanha" value={procuraCampanha} onChange={(e) => setProcuraCampanha(e.target.value)} aria-label="Procurar campanha" />}
          <div className="odc-pop-lista">
            {campanhas.map((c) => <Opcao key={c.campanha} on={filtro.campanha === c.campanha} nome={c.campanha} total={c.total} deriv={c.deriv}
              onClick={() => { mudar({ campanha: filtro.campanha === c.campanha ? '' : c.campanha, anuncio: '' }); setProcuraCampanha(''); fechar() }} />)}
            {!campanhas.length && <p className="odc-pop-vazio">Nenhuma campanha com esse nome.</p>}
          </div>
        </>}
      </Menu>}

      {comOrigem && origens && (origens.anuncios.length > 0 || filtro.anuncio) && <Menu rotulo="Anúncio" valor={filtro.anuncio ? nomeDoAnuncio(anuncioEscolhido?.nome, filtro.anuncio) : undefined} ativo={!!filtro.anuncio} limpar={() => mudar({ anuncio: '' })} largura={420}>
        {(fechar) => <div className="odc-pop-lista">
          {origens.anuncios.map((a) => <Opcao key={a.id} on={filtro.anuncio === a.id} nome={nomeDoAnuncio(a.nome, a.id)} sub={filtro.campanha ? undefined : a.campanha ?? undefined} total={a.total} deriv={a.deriv}
            onClick={() => { mudar({ anuncio: filtro.anuncio === a.id ? '' : a.id }); fechar() }} />)}
        </div>}
      </Menu>}

      {origens && <Menu rotulo="Cadastro" valor={filtro.dias ? nomeDoPeriodo(filtro.dias).replace('Cadastro: ', '') : datas || undefined} ativo={!!filtro.dias || !!datas}
        limpar={() => { mudar({ dias: 0, de: '', ate: '' }); setDe(''); setAte('') }} largura={260}>
        {(fechar) => <>
          {PERIODOS.map(([n, t]) => <Opcao key={n} on={!datas && filtro.dias === n} nome={n ? maiuscula(t.replace('Cadastro: ', '')) : 'Qualquer data'} onClick={() => { mudar({ dias: n, de: '', ate: '' }); setDe(''); setAte(''); fechar() }} />)}
          <p className="odc-pop-tit">Escolher datas</p>
          <form className="odc-datas" onSubmit={(e) => { e.preventDefault(); if (!de && !ate) return; const [a, b] = de && ate && de > ate ? [ate, de] : [de, ate]; mudar({ dias: 0, de: a, ate: b }); setDe(a); setAte(b); fechar() }}>
            <label><span>De</span><input id="clientes-cadastro-de" type="date" value={de} max={ate || hojeISO()} onChange={(e) => setDe(e.target.value)} /></label>
            <label><span>Até</span><input id="clientes-cadastro-ate" type="date" value={ate} min={de || undefined} max={hojeISO()} onChange={(e) => setAte(e.target.value)} /></label>
            <button type="submit" disabled={!de && !ate}>Aplicar</button>
          </form>
        </>}
      </Menu>}

      <Menu rotulo="Status" valor={status !== 'todos' ? STATUS.find(([v]) => v === status)?.[1] : undefined} ativo={status !== 'todos'} limpar={() => setStatus('todos')} largura={210}>
        {(fechar) => <>
          <Opcao on={status === 'todos'} nome="Todos" onClick={() => { setStatus('todos'); fechar() }} />
          {STATUS.map(([v, n]) => <Opcao key={v} on={status === v} nome={n} total={v === 'ativo' ? ativos : v === 'expirado' ? expirados : undefined} onClick={() => { setStatus(v); fechar() }} />)}
        </>}
      </Menu>

      {filtrando && <button type="button" className="odc-limpar" onClick={limpar}>Limpar</button>}

      <span className="odc-direita">
        <span className="odc-contagem" aria-live="polite"><b>{inteiro(filtrados)}</b>{filtrados !== total ? ` de ${inteiro(total)}` : ''} {total === 1 ? 'cliente' : 'clientes'}</span>
        <Menu rotulo="Ordem" valor={ordem === 'cadastro' ? undefined : ORDENS.find(([v]) => v === ordem)?.[1] ?? 'Pela coluna'} largura={220} alinhar="direita"
          icone={<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4" /></svg>}>
          {(fechar) => ORDENS.map(([v, n]) => <Opcao key={v} on={ordem === v} nome={n} onClick={() => { setOrdem(v); fechar() }} />)}
        </Menu>
        <Menu rotulo="Mais ações" largura={260} alinhar="direita" icone={<span className="odc-tres" aria-hidden="true">⋯</span>}>
          {(fechar) => <>
            <Opcao on={false} nome={ocupado === 'planilha' ? 'Montando a planilha…' : 'Baixar lista em planilha'} sub={`${inteiro(filtrados)} clientes deste filtro`} onClick={() => { fechar(); void baixar() }} />
            <Opcao on={false} nome={ocupado === 'telefones' ? 'Copiando…' : 'Copiar telefones'} sub="Um por linha, sem repetidos" onClick={() => { fechar(); void copiarTelefones() }} />
            {filtrandoOrigem && <Opcao on={false} nome="Salvar este filtro" sub={nomeDoFiltro} onClick={() => { salvar(); fechar() }} />}
            {salvos.length > 0 && <p className="odc-pop-tit">Filtros salvos</p>}
            {salvos.map((s) => <span key={s.nome} className="odc-salvo">
              <Opcao on={false} nome={`★ ${s.nome}`} onClick={() => { mudar({ ...SEM_FILTRO_DE_ORIGEM, ...s.filtro }); fechar() }} />
              <button type="button" className="x" onClick={() => guardar(salvos.filter((x) => x.nome !== s.nome))} aria-label={`Apagar o filtro salvo ${s.nome}`}>×</button>
            </span>)}
          </>}
        </Menu>
      </span>
    </div>

    {filtrandoOrigem && r && r.total > 0 && <p className="odc-leitura">
      <span><b>{pct(r.acessaram, r.total)}%</b> já entraram</span>
      <span className={tom}><b>{derivAqui}%</b> conectaram a Deriv <small>(média {mediaDeriv}%)</small></span>
      <span><b>{inteiro(r.comSaldo)}</b> com saldo real</span>
      <span><b>{dinheiro(r.markup)}</b> de markup</span>
      {melhor && <span className="bom">Melhor anúncio: <b>{nomeDoAnuncio(melhor.nome, melhor.id)}</b> <small>({pct(melhor.deriv, melhor.total)}% de {inteiro(melhor.total)})</small></span>}
    </p>}
    {aviso && <p className="odc-aviso" role="status">{aviso}</p>}
  </div>
}
