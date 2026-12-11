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
const NOMES_DOS_PARCEIROS: Record<string, string> = { n: 'Naor Bezerra', v: 'Victor Cordeiro', d: 'Douglas' }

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
      return { titulo: curto ? `Anúncio · ${curto.replace(/^Anúncio /, '')}` : 'Anúncio Meta', detalhe: o.campanha ?? '' }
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
      <li><i /><div><b>1º contato{o.primeiraEm ? ` · ${quando(o.primeiraEm)}` : ''}</b><span>{titulo}{detalhe ? ` · ${detalhe}` : ''}</span>{aparelho && <span>{aparelho}</span>}</div></li>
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

export function PainelDeOrigens({ origens, filtro, mudar, exportar, carregando }: {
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
  useEffect(() => { if (!aviso) return; const t = window.setTimeout(() => setAviso(''), 2600); return () => window.clearTimeout(t) }, [aviso])
  const guardar = (lista: FiltroSalvo[]) => { setSalvos(lista); try { localStorage.setItem(CHAVE_SALVOS, JSON.stringify(lista)) } catch { /* sem armazenamento */ } }
  if (!origens) return null
  const algumRastro = origens.canais.some((c) => c.canal !== 'sem-rastro')
  if (!algumRastro && !filtro.canal && !filtro.inteligente) return null

  const ativo = Boolean(filtro.canal || filtro.campanha || filtro.anuncio || filtro.inteligente || filtro.dias)
  const anuncioEscolhido = origens.anuncios.find((a) => a.id === filtro.anuncio)
  const etiquetas: Array<[string, () => void]> = []
  if (filtro.dias) etiquetas.push([nomeDoPeriodo(filtro.dias), () => mudar({ dias: 0 })])
  if (filtro.canal) etiquetas.push([canalDaOrigem(filtro.canal).nome, () => mudar({ canal: '', campanha: '', anuncio: '' })])
  if (filtro.campanha) etiquetas.push([filtro.campanha, () => mudar({ campanha: '', anuncio: '' })])
  if (filtro.anuncio) etiquetas.push([nomeDoAnuncio(anuncioEscolhido?.nome, filtro.anuncio), () => mudar({ anuncio: '' })])
  if (filtro.inteligente) etiquetas.push([nomeDoInteligente(filtro.inteligente), () => mudar({ inteligente: '' })])
  const nomeDoFiltro = etiquetas.map(([t]) => t).join(' + ')
  const r = origens.resumo
  const mediaDeriv = pct(r.baseDeriv, r.baseTotal)
  const derivAqui = pct(r.deriv, r.total)
  const comparacao = ativo && r.total >= 5 ? (derivAqui + 5 < mediaDeriv ? 'ruim' : derivAqui > mediaDeriv + 5 ? 'bom' : '') : ''

  const baixar = async () => {
    setOcupado('planilha')
    try {
      const lista = await exportar()
      const cab = ['Nome', 'E-mail', 'Telefone', 'Parceiro', 'Origem', 'Detalhe', 'Campanha', 'Anúncio', 'Link', 'Cadastro', 'Último acesso', 'Acessos', 'Status', 'Markup (US$)']
      const cel = (v: unknown) => { const t = String(v ?? ''); return /[";\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t }
      const linhas = lista.map((c) => {
        const o = c.origem
        const l = o ? linhasDaOrigem(o) : { titulo: '', detalhe: '' }
        return [c.nome, c.email, c.telefone, c.parceiro ? `/${c.parceiro}` : 'Direto', o ? canalDaOrigem(o.canal).nome : '', l.titulo, o?.campanha, o?.anuncioNome, o?.linkNome ?? o?.link,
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
  const totalCanais = origens.canais.reduce((s, c) => s + c.total, 0)

  return <div className={`odc${carregando ? ' carregando' : ''}`}>
    <div className="odc-rot">De onde vieram <span>· clique para filtrar · a barra mostra quantos conectaram a Deriv</span></div>
    <div className="odc-canais" role="list">
      {origens.canais.map((c) => {
        const info = canalDaOrigem(c.canal)
        const on = filtro.canal === c.canal
        return <button type="button" role="listitem" key={c.canal} className={`odc-canal${on ? ' on' : ''}`} aria-pressed={on}
          onClick={() => mudar(on ? { canal: '', campanha: '', anuncio: '' } : { canal: c.canal, campanha: '', anuncio: '' })}
          title={`${info.nome}: ${inteiro(c.total)} clientes (${pct(c.total, totalCanais)}% da lista), ${pct(c.deriv, c.total)}% conectaram a Deriv`}>
          <span className="odc-canal-t"><Selo canal={c.canal} pequeno />{info.nome}</span>
          <b>{inteiro(c.total)}</b>
          <span className="odc-barra"><i style={{ width: `${pct(c.deriv, c.total)}%` }} /></span>
          <small>{pct(c.deriv, c.total)}% conectaram</small>
        </button>
      })}
    </div>

    <div className="odc-linha">
      <select value={filtro.dias} onChange={(e) => mudar({ dias: Number(e.target.value) })} aria-label="Período do cadastro">
        {PERIODOS.map(([n, t]) => <option key={n} value={n}>{t}</option>)}
      </select>
      <select className={filtro.campanha ? 'on' : ''} value={filtro.campanha} onChange={(e) => mudar({ campanha: e.target.value, anuncio: '' })} aria-label="Campanha">
        <option value="">Campanha: todas</option>
        {filtro.campanha && !origens.campanhas.some((c) => c.campanha === filtro.campanha) && <option value={filtro.campanha}>{filtro.campanha}</option>}
        {origens.campanhas.map((c) => <option key={c.campanha} value={c.campanha}>{c.campanha} · {inteiro(c.total)} ({pct(c.deriv, c.total)}% Deriv)</option>)}
      </select>
      {(origens.anuncios.length > 0 || filtro.anuncio) && <select className={filtro.anuncio ? 'on' : ''} value={filtro.anuncio} onChange={(e) => mudar({ anuncio: e.target.value })} aria-label="Anúncio">
        <option value="">Anúncio: todos</option>
        {filtro.anuncio && !anuncioEscolhido && <option value={filtro.anuncio}>{nomeDoAnuncio(null, filtro.anuncio)}</option>}
        {origens.anuncios.map((a) => <option key={a.id} value={a.id}>{nomeDoAnuncio(a.nome, a.id)} · {inteiro(a.total)} ({pct(a.deriv, a.total)}% Deriv)</option>)}
      </select>}
    </div>

    <div className="odc-rot">Filtros inteligentes</div>
    <div className="odc-intel">
      {INTELIGENTES.map((i) => {
        const on = filtro.inteligente === i.id
        return <button type="button" key={i.id} className={`odc-pilula${on ? ' on' : ''}`} aria-pressed={on} title={i.dica} onClick={() => mudar({ inteligente: on ? '' : i.id })}>
          <i style={{ background: i.cor }} />{i.nome}<b>{inteiro(origens.inteligentes[i.id] ?? 0)}</b>
        </button>
      })}
      {salvos.map((s) => <span key={s.nome} className="odc-salvo">
        <button type="button" onClick={() => mudar({ ...SEM_FILTRO_DE_ORIGEM, ...s.filtro })} title="Aplicar este filtro salvo">★ {s.nome}</button>
        <button type="button" className="x" onClick={() => guardar(salvos.filter((x) => x.nome !== s.nome))} aria-label={`Apagar o filtro salvo ${s.nome}`}>✕</button>
      </span>)}
      {ativo && <button type="button" className="odc-pilula tracejada" onClick={salvar}>＋ Salvar este filtro</button>}
    </div>

    {ativo && <>
      <div className="odc-ativos">
        {etiquetas.map(([t, tirar]) => <span key={t} className="odc-tag">{t}<button type="button" onClick={tirar} aria-label={`Tirar o filtro ${t}`}>✕</button></span>)}
        <button type="button" className="odc-limpar" onClick={() => mudar(SEM_FILTRO_DE_ORIGEM)}>Limpar tudo</button>
      </div>
      <div className="odc-resumo">
        <div><span>Clientes neste filtro</span><b>{inteiro(r.total)}<small>de {inteiro(r.baseTotal)}</small></b></div>
        <div><span>Já entraram</span><b>{pct(r.acessaram, r.total)}%<small>{inteiro(r.acessaram)} pessoas</small></b></div>
        <div><span>Conectaram a Deriv</span><b className={comparacao}>{derivAqui}%<small>média: {mediaDeriv}%</small></b></div>
        <div><span>Com saldo real</span><b>{inteiro(r.comSaldo)}<small>{pct(r.comSaldo, r.total)}%</small></b></div>
        <div><span>Markup gerado</span><b>{dinheiro(r.markup)}</b></div>
        {origens.melhorAnuncio && (filtro.canal === 'anuncio-meta' || filtro.campanha) && !filtro.anuncio
          ? <div><span>Anúncio que mais converte</span><b className="bom peq" title={origens.melhorAnuncio.nome ?? ''}>{nomeDoAnuncio(origens.melhorAnuncio.nome, origens.melhorAnuncio.id)}<small>{pct(origens.melhorAnuncio.deriv, origens.melhorAnuncio.total)}% de {inteiro(origens.melhorAnuncio.total)} conectaram</small></b></div>
          : null}
        <div className="odc-acoes">
          <button type="button" onClick={() => void baixar()} disabled={!!ocupado}>{ocupado === 'planilha' ? 'Montando…' : '⇩ Planilha'}</button>
          <button type="button" onClick={() => void copiarTelefones()} disabled={!!ocupado}>{ocupado === 'telefones' ? 'Copiando…' : '⧉ Copiar telefones'}</button>
        </div>
      </div>
    </>}
    {aviso && <p className="odc-aviso" role="status">{aviso}</p>}
  </div>
}
