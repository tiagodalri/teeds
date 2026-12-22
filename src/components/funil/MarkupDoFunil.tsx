/**
 * O markup do funil por campanha (16/12/2026, Tiago: "um cardzinho depois do de depósito, com o valor de markup
 * gerado por esse funil... a somatória do markup gerado pelos clientes que se cadastraram através das campanhas...
 * quero poder filtrar por campanha também, tudo certinho").
 *
 * Abre no cartão "Markup" da faixa dos totais. Uma linha por campanha: leads, contas, depósitos, markup, quanto a
 * campanha gastou na Meta e o retorno (markup em reais ÷ investido). Tocar na linha abre os clientes; o botão
 * "Filtrar o funil" liga o filtro de campanha do topo. Prefixo CSS fmk-.
 */
import { useEffect, useMemo, useState } from 'react'
import type { CampanhaDoFunil, ClienteDoMarkup, FunilApi, MarkupDoFunil } from '../../core/teeds/funil'
import { Reais, useDolar } from '../admin/EmReais'
import { codigoDoLead, whatsappDoLead } from './numeroDoLead'
import './markup-do-funil.css'

const usd = (v: number) => `US$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const brl = (v: number) => `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const int = (v: number) => v.toLocaleString('pt-BR')
const dia = (s: string | null) => (s ? new Date(s).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '—')
const quando = (s: string | null) => (s ? new Date(s).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—')
const SEM = '-'

export function MarkupDoFunilJanela({ api, parceiro, de, ate, periodo, campanhaAtual, aoFechar, aoFiltrar }: {
  api: FunilApi; parceiro: string; de: string; ate: string; periodo?: string; campanhaAtual: string | null
  aoFechar: () => void; aoFiltrar: (campanha: string | null) => void
}) {
  const [dados, setDados] = useState<MarkupDoFunil | null>(null)
  const [campanhas, setCampanhas] = useState<CampanhaDoFunil[]>([])
  const [erro, setErro] = useState('')
  const [aberta, setAberta] = useState<string | null>(null)
  const [clientes, setClientes] = useState<Record<string, ClienteDoMarkup[] | 'carregando'>>({})
  const dolar = useDolar()

  useEffect(() => {
    let vivo = true
    api.markup?.(parceiro, de, ate).then((d) => { if (vivo) setDados(d) }).catch((e) => { if (vivo) setErro(e instanceof Error ? e.message : 'Não consegui carregar o markup.') })
    api.campanhas?.(parceiro, de, ate).then((c) => { if (vivo) setCampanhas(c) }).catch(() => { /* sem a Meta: sem o investido */ })
    return () => { vivo = false }
  }, [api, parceiro, de, ate])
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') aoFechar() }
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [aoFechar])

  const gastoDe = useMemo(() => new Map(campanhas.map((c) => [c.id, c.gasto])), [campanhas])
  const linhas = dados?.porCampanha ?? []
  const investido = linhas.reduce((s, l) => s + (l.campanhaId ? gastoDe.get(l.campanhaId) ?? 0 : 0), 0)
  const contas = linhas.reduce((s, l) => s + l.contas, 0)
  const retorno = (mk: number, gasto: number) => (dolar && gasto > 0 ? (mk * dolar) / gasto : null)

  const abrir = (id: string) => {
    if (aberta === id) { setAberta(null); return }
    setAberta(id)
    if (clientes[id] || !api.markupClientes) return
    setClientes((c) => ({ ...c, [id]: 'carregando' }))
    void api.markupClientes(parceiro, de, ate, id).then((l) => setClientes((c) => ({ ...c, [id]: l }))).catch(() => setClientes((c) => ({ ...c, [id]: [] })))
  }

  const r = dados ? retorno(dados.total, investido) : null
  return <div className="fmk-fundo" role="dialog" aria-modal="true" aria-label="Markup do funil" onPointerDown={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) aoFechar() }} onWheel={(e) => e.stopPropagation()}>
    <div className="fmk">
      <header className="fmk-topo">
        <div>
          <small>Markup do funil{periodo ? ` · ${periodo}` : ''}</small>
          <h3>{dados ? <>{usd(dados.total)} gerados pelos clientes deste funil</> : 'Carregando o markup…'}</h3>
          <p>Clientes que chegaram pelo WhatsApp no período. Conta o markup de cada operação real (I.A. e manual) desde que a pessoa chegou, a mesma conta da Visão geral. O que ela operava antes não entra.</p>
        </div>
        <button type="button" className="fmk-x" onClick={aoFechar} aria-label="Fechar">✕</button>
      </header>

      {erro && <p className="fmk-erro">{erro}</p>}
      {dados && <div className="fmk-resumo">
        <div className="fmk-total"><small>Markup gerado</small><b>{usd(dados.total)}</b><i className="fmk-brl"><Reais v={dados.total} /></i></div>
        <div><small>Clientes que geraram</small><b>{int(dados.clientes)}</b><span>de {int(contas)} {contas === 1 ? 'conta criada' : 'contas criadas'}</span></div>
        <div><small>Operações reais</small><b>{int(dados.operacoes)}</b><span>{dados.clientes ? `${usd(dados.total / dados.clientes)} por cliente` : 'nenhuma ainda'}</span></div>
        <div><small>Retorno sobre o investido</small><b>{r == null ? '—' : `${(r * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`}</b><span>{investido > 0 ? `${brl(investido)} investidos nas campanhas` : 'sem o gasto da Meta'}</span></div>
      </div>}

      <div className="fmk-lista">
        {dados && !linhas.length && <p className="fmk-vazio">Nenhum lead do WhatsApp entrou neste período.</p>}
        {linhas.map((l) => {
          const id = l.campanhaId ?? SEM, gasto = l.campanhaId ? gastoDe.get(l.campanhaId) ?? null : null, ret = gasto ? retorno(l.markupUsd, gasto) : null
          const lista = clientes[id], filtrada = campanhaAtual === l.campanhaId && !!l.campanhaId
          return <section key={id} className={`fmk-camp ${aberta === id ? 'fmk-aberta' : ''} ${filtrada ? 'fmk-filtrada' : ''}`}>
            <button type="button" className="fmk-camp-linha" onClick={() => abrir(id)} aria-expanded={aberta === id}>
              <span className="fmk-camp-nome"><b>{l.campanha ?? (l.campanhaId ? `Campanha ${l.campanhaId}` : 'Sem campanha identificada')}</b>
                <small>{int(l.leads)} {l.leads === 1 ? 'lead' : 'leads'} · {int(l.contas)} {l.contas === 1 ? 'conta' : 'contas'} · {usd(l.depositosUsd)} em depósitos</small></span>
              <span className="fmk-camp-num"><small>Markup</small><b>{usd(l.markupUsd)}</b><i className="fmk-brl"><Reais v={l.markupUsd} /></i></span>
              <span className="fmk-camp-num"><small>Investido</small><b>{gasto == null ? '—' : brl(gasto)}</b><em className={ret != null && ret >= 1 ? 'fmk-bom' : ''}>{ret == null ? '' : `retorno ${(ret * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`}</em></span>
              <span className="fmk-seta" aria-hidden="true">{aberta === id ? '▴' : '▾'}</span>
            </button>
            {aberta === id && <div className="fmk-clientes">
              {l.campanhaId && <button type="button" className="fmk-filtrar" onClick={() => { aoFiltrar(filtrada ? null : l.campanhaId); aoFechar() }}>
                {filtrada ? 'Tirar o filtro desta campanha' : 'Ver o funil só desta campanha'}</button>}
              {lista === 'carregando' || lista === undefined ? <p className="fmk-vazio">Carregando os clientes…</p>
                : !lista.length ? <p className="fmk-vazio">Nenhum lead desta campanha criou conta ainda.</p>
                : <table>
                  <thead><tr><th>Cliente</th><th>Chegou</th><th>Ativado</th><th>Depósito</th><th>Operações</th><th>Markup</th></tr></thead>
                  <tbody>{lista.map((c) => <tr key={c.telefone}>
                    <td><b>{c.nome || whatsappDoLead(c)}</b><small>{[c.email, whatsappDoLead(c), codigoDoLead(c) ? `Código ${codigoDoLead(c)}` : ''].filter(Boolean).join(' · ')}</small>{c.anuncio && <small className="fmk-ad">{c.anuncio}</small>}</td>
                    <td data-r="Chegou">{dia(c.entrouEm)}</td><td data-r="Ativado">{dia(c.ativadoEm)}</td>
                    <td data-r="Depósito">{c.depositoUsd == null ? '—' : usd(c.depositoUsd)}</td>
                    <td data-r="Operações">{int(c.operacoes)}{c.ultimaOperacao && <small>última {quando(c.ultimaOperacao)}</small>}</td>
                    <td className="fmk-mk" data-r="Markup">{usd(c.markupUsd)}</td>
                  </tr>)}</tbody>
                </table>}
            </div>}
          </section>
        })}
      </div>
    </div>
  </div>
}
