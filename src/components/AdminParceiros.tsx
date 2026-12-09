import { useEffect, useMemo, useState } from 'react'
import type { SessaoTeeds } from '../core/teeds/conta'
import { MARCA } from '../marca'
import { relatorioDosParceiros, trocarParceiro, situacaoDoPixel, salvarChaveDoPixel, situacaoDoTiktok, salvarChaveDoTiktok, type LinhaDoParceiro, type SituacaoDoPixel, type SituacaoDoTiktok } from '../core/teeds/parceiro'
import { pixelDoParceiro } from '../core/teeds/pixelDoParceiro'
import { pixelTiktokDoParceiro } from '../core/teeds/pixelTiktok'
import { AfiliadoDaDeriv } from './AfiliadoDaDeriv'
import type { ApiDeAfiliados } from '../core/teeds/afiliados'
import './admin-parceiros.css'

/*
  Admin > Parceiros (27/10/2026). Tiago: "separação completa dos clientes de
  cada um... rastrear quanto gerou de comissão de markup dos clientes dele de
  forma separada... não pode ter mistura".

  Só o admin geral abre (o banco recusa os outros, inclusive o Victor, que é
  admin da GF e parceiro). Cada parceiro e o "Direto" lado a lado: o funil do
  link até a operação e o markup das operações dos clientes dele (conta real;
  demonstração fica fora). Embaixo, os clientes de cada um, com a troca manual
  (motivo obrigatório, fica registrada).
*/

const usd = (v: number) => `US$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const int = (v: number) => v.toLocaleString('pt-BR')
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const diasAtras = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d) }
const INICIO = '2026-10-27'
const PERIODOS = [
  { id: 'hoje', nome: 'Hoje', de: () => iso(new Date()) },
  { id: '7', nome: '7 dias', de: () => diasAtras(6) },
  { id: '30', nome: '30 dias', de: () => diasAtras(29) },
  { id: 'tudo', nome: 'Desde o início', de: () => INICIO },
] as const
const FONTE: Record<string, string> = { cadastro: 'Cadastro pelo link', navegador: 'Entrou com o link guardado', manual: 'Ajuste manual' }
const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : '—')

/** `api` existe para o laboratório (?tela=parceiros) trocar o banco por números de exemplo. */
export interface ApiParceiros { relatorio: typeof relatorioDosParceiros; trocar: typeof trocarParceiro; pixel: typeof situacaoDoPixel; salvarChave: typeof salvarChaveDoPixel; tiktok?: typeof situacaoDoTiktok; salvarChaveTiktok?: typeof salvarChaveDoTiktok }
const DO_BANCO: ApiParceiros = { relatorio: relatorioDosParceiros, trocar: trocarParceiro, pixel: situacaoDoPixel, salvarChave: salvarChaveDoPixel, tiktok: situacaoDoTiktok, salvarChaveTiktok: salvarChaveDoTiktok }
const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', ' às')

/*
  O pixel da Meta do parceiro (02/11/2026, Tiago: "termine a configuração completa do pixel").
  No site ele já está ligado (captura.js e pixelDoParceiro.ts). Aqui o admin geral cola a chave
  da API de Conversões que o dono do pixel gera; com ela, os cadastros vão também pelo servidor.
*/
function PixelDaMeta({ sessao, marca, codigo, nome, api }: { sessao: SessaoTeeds; marca: string; codigo: string; nome: string; api: ApiParceiros }) {
  const id = pixelDoParceiro(marca, codigo)
  const [sit, setSit] = useState<SituacaoDoPixel | null>(null)
  const [chave, setChave] = useState('')
  const [estado, setEstado] = useState<{ salvando: boolean; erro: string | null; ok: string | null }>({ salvando: false, erro: null, ok: null })
  const [rodada, setRodada] = useState(0)
  const [trocando, setTrocando] = useState(false)
  useEffect(() => {
    if (!id) return
    let vivo = true
    api.pixel(sessao, codigo, marca).then((s) => vivo && setSit(s)).catch((e) => vivo && setEstado((x) => ({ ...x, erro: (e as Error).message })))
    return () => { vivo = false }
  }, [id, codigo, marca, rodada, sessao.token]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!id) return null
  const salvar = async (valor: string) => {
    setEstado({ salvando: true, erro: null, ok: null })
    try {
      await api.salvarChave(sessao, codigo, valor, marca)
      setChave(''); setTrocando(false); setEstado({ salvando: false, erro: null, ok: valor ? 'Chave salva. Os próximos cadastros já vão pelo servidor também.' : 'Chave removida.' }); setRodada((n) => n + 1)
    } catch (e) { setEstado({ salvando: false, erro: (e as Error).message, ok: null }) }
  }
  const primeiro = nome.split(' ')[0]
  // 08/11/2026, Tiago: "se fica esse campo pra preencher a chave eu acho que tem algo pendente". Com a chave ligada,
  // o cartão diz "Tudo certo", conta de onde vem a chave e esconde o campo atrás de "Trocar chave".
  const comErro = !!(sit?.temChave && sit.ultimoErro && (!sit.ultimoEnvio || sit.ultimoErro.em > sit.ultimoEnvio))
  const selo = !sit ? null : !sit.temChave ? { classe: 'falta', texto: 'Falta a chave' } : comErro ? { classe: 'erro', texto: 'Erro no envio' } : { classe: 'ok', texto: 'Tudo certo' }
  const mostrarCampo = !sit?.temChave || trocando
  const hora = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  const deOnde = sit?.origemChave === 'conta'
    ? `Usa a chave da conta de anúncios do ${primeiro} (a mesma de Administração › Anúncios), que tem acesso a este pixel. Não precisa de outra.`
    : 'Usa a chave da API de Conversões deste pixel.'
  const envios = !sit ? '' : sit.enviados > 0
    ? `${sit.enviados.toLocaleString('pt-BR')} ${sit.enviados === 1 ? 'cadastro enviado' : 'cadastros enviados'} à Meta em 7 dias${sit.ultimoEnvio ? `, o último às ${hora(sit.ultimoEnvio)}` : ''}.`
    : `Pronto: o próximo cadastro do /${codigo} já vai à Meta pelo servidor.`
  return (
    <div className="ap-pixel">
      <header>
        <h3>Pixel da Meta do {primeiro}</h3>
        <span className="ap-pixel-topo">
          {selo && <em className={`ap-selo ${selo.classe}`}>{selo.texto}</em>}
          <small>{id}</small>
        </span>
      </header>
      <ul className="ap-pixel-itens">
        <li className="ok"><b>No site</b><span>Ligado em todas as páginas do /{codigo}: visita, formulário, cadastro, inscrição, cada passo do obrigado e a plataforma.</span></li>
        <li className={!sit ? '' : comErro ? 'erro' : sit.temChave ? 'ok' : 'falta'}>
          <b>Pelo servidor</b>
          <span>{!sit ? 'Conferindo…' : sit.temChave
            ? <>Ligado desde {quando(sit.chaveEm!)}. {envios}<small>{deOnde}</small></>
            : `Falta a chave do ${primeiro}. Até ela chegar, os cadastros contam só pelo navegador${sit.semChave ? ` (${sit.semChave.toLocaleString('pt-BR')} em 7 dias)` : ''}.`}</span>
        </li>
      </ul>
      {comErro && <div className="ap-erro">A Meta recusou o último envio ({quando(sit!.ultimoErro!.em)}): {sit!.ultimoErro!.detalhe ?? 'sem detalhe'}. Confira a chave.</div>}
      {sit?.temChave && !trocando && <div className="ap-pixel-acoes"><button type="button" className="ap-trocar" onClick={() => { setTrocando(true); setEstado({ salvando: false, erro: null, ok: null }) }}>Trocar chave</button></div>}
      {mostrarCampo && sit && <>
        <form className="ap-pixel-chave" onSubmit={(e) => { e.preventDefault(); if (chave.trim()) void salvar(chave) }}>
          <label htmlFor={`ap-pixel-${codigo}`}>{sit.temChave ? 'Nova chave da API de Conversões' : 'Chave da API de Conversões'}</label>
          <div>
            <input id={`ap-pixel-${codigo}`} type="password" autoComplete="off" spellCheck={false} value={chave} onChange={(e) => setChave(e.target.value)}
              placeholder="Cole a chave que começa com EA" autoFocus={trocando} />
            <button type="submit" className="principal" disabled={estado.salvando || !chave.trim()}>{estado.salvando ? 'Salvando…' : 'Salvar chave'}</button>
            {sit.origemChave === 'propria' && <button type="button" disabled={estado.salvando} onClick={() => void salvar('')}>Remover</button>}
            {trocando && <button type="button" disabled={estado.salvando} onClick={() => { setTrocando(false); setChave('') }}>Cancelar</button>}
          </div>
        </form>
        <p className="ap-nota">Onde o {primeiro} pega a chave: Gerenciador de Eventos › o pixel acima › Configurações › API de Conversões › Gerar token de acesso. A chave fica guardada no servidor e não aparece de novo nem para quem salvou.</p>
      </>}
      {estado.erro && <div className="ap-erro">{estado.erro}</div>}
      {estado.ok && <p className="ap-pixel-ok">{estado.ok}</p>}
    </div>
  )
}

/*
  O pixel do TikTok do parceiro (10/12/2026). No site ele já está ligado (captura.js e pixelTiktok.ts); aqui o
  admin geral cola o token de acesso da Events API que o Gerenciador de Eventos do TikTok gera.
*/
function PixelDoTiktok({ sessao, marca, codigo, nome, api }: { sessao: SessaoTeeds; marca: string; codigo: string; nome: string; api: ApiParceiros }) {
  const id = pixelTiktokDoParceiro(marca, codigo)
  const [sit, setSit] = useState<SituacaoDoTiktok | null>(null)
  const [chave, setChave] = useState('')
  const [estado, setEstado] = useState<{ salvando: boolean; erro: string | null; ok: string | null }>({ salvando: false, erro: null, ok: null })
  const [rodada, setRodada] = useState(0)
  const [trocando, setTrocando] = useState(false)
  useEffect(() => {
    if (!id || !api.tiktok) return
    let vivo = true
    api.tiktok(sessao, codigo, marca).then((s) => vivo && setSit(s)).catch((e) => vivo && setEstado((x) => ({ ...x, erro: (e as Error).message })))
    return () => { vivo = false }
  }, [id, codigo, marca, rodada, sessao.token]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!id || !api.tiktok || !api.salvarChaveTiktok) return null
  const salvarNoBanco = api.salvarChaveTiktok
  const salvar = async (valor: string) => {
    setEstado({ salvando: true, erro: null, ok: null })
    try {
      await salvarNoBanco(sessao, codigo, valor, marca)
      setChave(''); setTrocando(false); setEstado({ salvando: false, erro: null, ok: valor ? 'Chave salva. Os próximos cadastros já vão ao TikTok pelo servidor também.' : 'Chave removida.' }); setRodada((n) => n + 1)
    } catch (e) { setEstado({ salvando: false, erro: (e as Error).message, ok: null }) }
  }
  const primeiro = nome.split(' ')[0]
  const comErro = !!(sit?.temChave && sit.ultimoErro && (!sit.ultimoEnvio || sit.ultimoErro.em > sit.ultimoEnvio))
  const selo = !sit ? null : !sit.temChave ? { classe: 'falta', texto: 'Falta a chave' } : comErro ? { classe: 'erro', texto: 'Erro no envio' } : { classe: 'ok', texto: 'Tudo certo' }
  const mostrarCampo = !sit?.temChave || trocando
  const hora = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  const envios = !sit ? '' : sit.enviados > 0
    ? `${sit.enviados.toLocaleString('pt-BR')} ${sit.enviados === 1 ? 'evento enviado' : 'eventos enviados'} ao TikTok em 7 dias${sit.ultimoEnvio ? `, o último às ${hora(sit.ultimoEnvio)}` : ''}.`
    : `Pronto: o próximo cadastro do /${codigo} já vai ao TikTok pelo servidor.`
  return (
    <div className="ap-pixel">
      <header>
        <h3>Pixel do TikTok do {primeiro}</h3>
        <span className="ap-pixel-topo">
          {selo && <em className={`ap-selo ${selo.classe}`}>{selo.texto}</em>}
          <small>{id}</small>
        </span>
      </header>
      <ul className="ap-pixel-itens">
        <li className="ok"><b>No site</b><span>Ligado em todas as páginas do /{codigo}: visita, quiz, cadastro, planos, obrigado e a plataforma.</span></li>
        <li className={!sit ? '' : comErro ? 'erro' : sit.temChave ? 'ok' : 'falta'}>
          <b>Pelo servidor</b>
          <span>{!sit ? 'Conferindo…' : sit.temChave
            ? <>Ligado desde {quando(sit.chaveEm!)}. {envios}</>
            : `Falta a chave. Até ela chegar, os eventos contam só pelo navegador${sit.semChave ? ` (${sit.semChave.toLocaleString('pt-BR')} em 7 dias)` : ''}.`}</span>
        </li>
      </ul>
      {comErro && <div className="ap-erro">O TikTok recusou o último envio ({quando(sit!.ultimoErro!.em)}): {sit!.ultimoErro!.detalhe ?? 'sem detalhe'}. Confira a chave.</div>}
      {sit?.temChave && !trocando && <div className="ap-pixel-acoes"><button type="button" className="ap-trocar" onClick={() => { setTrocando(true); setEstado({ salvando: false, erro: null, ok: null }) }}>Trocar chave</button></div>}
      {mostrarCampo && sit && <>
        <form className="ap-pixel-chave" onSubmit={(e) => { e.preventDefault(); if (chave.trim()) void salvar(chave) }}>
          <label htmlFor={`ap-tiktok-${codigo}`}>{sit.temChave ? 'Novo token de acesso do TikTok' : 'Token de acesso do TikTok'}</label>
          <div>
            <input id={`ap-tiktok-${codigo}`} type="password" autoComplete="off" spellCheck={false} value={chave} onChange={(e) => setChave(e.target.value)}
              placeholder="Cole o token de acesso" autoFocus={trocando} />
            <button type="submit" className="principal" disabled={estado.salvando || !chave.trim()}>{estado.salvando ? 'Salvando…' : 'Salvar chave'}</button>
            {sit.temChave && <button type="button" disabled={estado.salvando} onClick={() => void salvar('')}>Remover</button>}
            {trocando && <button type="button" disabled={estado.salvando} onClick={() => { setTrocando(false); setChave('') }}>Cancelar</button>}
          </div>
        </form>
        <p className="ap-nota">Onde pegar o token: TikTok Ads Manager › Ferramentas › Gerenciador de Eventos › o pixel acima › Configurações › Events API › Gerar token de acesso. Ele fica guardado no servidor e não aparece de novo nem para quem salvou.</p>
      </>}
      {estado.erro && <div className="ap-erro">{estado.erro}</div>}
      {estado.ok && <p className="ap-pixel-ok">{estado.ok}</p>}
    </div>
  )
}

/** podeTrocar: só o admin geral muda um cliente de parceiro; o admin do parceiro com acesso total vê só a linha dele (05/11/2026). */
export function AdminParceiros({ sessao, marca = MARCA.id, api = DO_BANCO, podeTrocar = true, afiliados }: { sessao: SessaoTeeds; marca?: string; api?: ApiParceiros; podeTrocar?: boolean; afiliados?: ApiDeAfiliados }) {
  const [periodo, setPeriodo] = useState<(typeof PERIODOS)[number]['id']>('tudo')
  const [linhas, setLinhas] = useState<LinhaDoParceiro[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [aberto, setAberto] = useState<string | null>(null)
  const [rodada, setRodada] = useState(0)
  const [copiado, setCopiado] = useState<string | null>(null)
  const [troca, setTroca] = useState<{ userId: string; nome: string; para: string; motivo: string; enviando: boolean; erro: string | null } | null>(null)

  useEffect(() => {
    let vivo = true
    setErro(null)
    const p = PERIODOS.find((x) => x.id === periodo)!
    api.relatorio(sessao, p.de(), iso(new Date()), marca)
      .then((l) => { if (!vivo) return; setLinhas(l); setAberto((a) => a ?? l[0]?.codigo ?? null) })
      .catch((e) => vivo && setErro((e as Error).message))
    return () => { vivo = false }
  }, [sessao.token, periodo, marca, rodada]) // eslint-disable-line react-hooks/exhaustive-deps

  const parceiros = useMemo(() => (linhas ?? []).filter((l) => l.codigo), [linhas])
  const grupo = linhas?.find((l) => l.codigo === aberto) ?? null
  const site = new URL(MARCA.redirectUri).host
  const copiar = (texto: string) => { void navigator.clipboard?.writeText(texto).then(() => { setCopiado(texto); setTimeout(() => setCopiado(null), 1600) }) }

  const salvarTroca = async () => {
    if (!troca) return
    setTroca({ ...troca, enviando: true, erro: null })
    try {
      await api.trocar(sessao, troca.userId, troca.para || null, troca.motivo, marca)
      setTroca(null); setRodada((n) => n + 1)
    } catch (e) { setTroca({ ...troca, enviando: false, erro: (e as Error).message }) }
  }

  return (
    <section className="ap">
      <div className="ap-topo">
        <div className="ap-links">
          {parceiros.map((p) => {
            const link = `${site}/${p.codigo}`
            return (
              <div key={p.codigo} className="ap-link">
                <span><small>Link de {p.nome.split(' ')[0]}</small><b>{link}</b></span>
                <button type="button" onClick={() => copiar(`https://${link}`)}>{copiado === `https://${link}` ? 'Copiado' : 'Copiar'}</button>
              </div>
            )
          })}
        </div>
        <div className="ap-periodo" role="tablist" aria-label="Período">
          {PERIODOS.map((p) => <button key={p.id} type="button" role="tab" aria-selected={periodo === p.id} className={periodo === p.id ? 'on' : ''} onClick={() => setPeriodo(p.id)}>{p.nome}</button>)}
        </div>
      </div>
      <p className="ap-dica">Para saber de qual rede veio, o parceiro pode acrescentar <b>?utm_source=instagram</b> ao próprio link (ou youtube, whatsapp…), por exemplo <b>{site}/código-do-parceiro?utm_source=instagram</b>. Continua contando para ele.</p>

      {erro && <div className="ap-erro">{erro} <button type="button" onClick={() => setRodada((n) => n + 1)}>Tentar de novo</button></div>}
      {!linhas && !erro && <div className="ap-carregando">Carregando os números…</div>}

      {linhas && (
        <>
          <div className="ap-cartoes">
            {linhas.map((l) => (
              <button key={l.codigo || 'direto'} type="button" className={`ap-cartao ${aberto === l.codigo ? 'on' : ''} ${l.codigo ? '' : 'direto'}`} onClick={() => setAberto(l.codigo)} aria-pressed={aberto === l.codigo}>
                <div className="ap-cab"><b>{l.nome}</b>{l.codigo && <small>/{l.codigo}</small>}</div>
                <div className="ap-markup"><small>Markup gerado</small><strong>{usd(l.markup)}</strong></div>
                <dl className="ap-funil">
                  {l.codigo && <div><dt>Cliques</dt><dd>{int(l.cliques)}</dd></div>}
                  <div><dt>Cadastros</dt><dd>{int(l.leads)}</dd></div>
                  <div><dt>Contas</dt><dd>{int(l.contasNovas)}</dd></div>
                  <div><dt>Operaram</dt><dd>{int(l.operaram)}</dd></div>
                </dl>
                <div className="ap-rodape">
                  <span>{int(l.operacoes)} operações · volume {usd(l.volume)}</span>
                  <span>{int(l.clientes)} clientes no total · {int(l.ativos)} ativos{l.codigo && l.cliques > 0 ? ` · ${pct(l.leads, l.cliques)} dos cliques viram cadastro` : ''}</span>
                </div>
              </button>
            ))}
          </div>
          <p className="ap-nota">Markup = o das operações em conta real dos clientes de cada grupo, no período (I.A. e manuais). Demonstração fica fora. Cada cliente pertence a um grupo só: o do primeiro link que usou.</p>

          {parceiros.map((p) => <PixelDaMeta key={`pixel-${p.codigo}`} sessao={sessao} marca={marca} codigo={p.codigo} nome={p.nome} api={api} />)}
          {parceiros.map((p) => <PixelDoTiktok key={`tiktok-${p.codigo}`} sessao={sessao} marca={marca} codigo={p.codigo} nome={p.nome} api={api} />)}

          <AfiliadoDaDeriv sessao={sessao} marca={marca} de={PERIODOS.find((x) => x.id === periodo)!.de()} ate={iso(new Date())} api={afiliados} />

          {grupo && (
            <div className="ap-lista">
              <header><h3>Clientes de {grupo.codigo ? grupo.nome : 'Direto (sem link)'}</h3><small>{int(grupo.clientes)} no total{grupo.lista.length < grupo.clientes ? ` · mostrando os ${grupo.lista.length} que mais geraram` : ''}</small></header>
              {grupo.lista.length === 0 ? <p className="ap-vazio">Nenhum cliente ainda.</p> : (
                <div className="ap-tabela">
                  <table>
                    <thead><tr><th>Cliente</th><th>Conta criada</th><th>Como entrou</th><th className="num">Operações</th><th className="num">Markup</th>{podeTrocar && <th />}</tr></thead>
                    <tbody>
                      {grupo.lista.map((c) => (
                        <tr key={c.userId}>
                          <td><b>{c.nome || 'Sem nome'}</b><small>{c.email}</small></td>
                          <td>{new Date(c.criadoEm).toLocaleDateString('pt-BR')}<small>{c.status ? c.status[0].toUpperCase() + c.status.slice(1) : ''}</small></td>
                          <td>{c.fonte ? FONTE[c.fonte] ?? c.fonte : '—'}</td>
                          <td className="num">{int(c.operacoes)}</td>
                          <td className="num"><b>{usd(c.markup)}</b></td>
                          {podeTrocar && <td className="num"><button type="button" className="ap-trocar" onClick={() => setTroca({ userId: c.userId, nome: c.nome || c.email, para: grupo.codigo === parceiros[0]?.codigo ? parceiros[1]?.codigo ?? '' : parceiros[0]?.codigo ?? '', motivo: '', enviando: false, erro: null })}>Trocar</button></td>}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {troca && (
        <div className="ap-modal-fundo" onMouseDown={() => !troca.enviando && setTroca(null)}>
          <div className="ap-modal" role="dialog" aria-modal="true" aria-labelledby="ap-troca-titulo" onMouseDown={(e) => e.stopPropagation()}>
            <h3 id="ap-troca-titulo">Trocar o parceiro de {troca.nome}</h3>
            <p>Use só para corrigir um erro. A troca fica registrada com o seu nome e o motivo.</p>
            <label htmlFor="ap-troca-para">Passa a ser de</label>
            <select id="ap-troca-para" value={troca.para} onChange={(e) => setTroca({ ...troca, para: e.target.value })}>
              {parceiros.map((p) => <option key={p.codigo} value={p.codigo}>{p.nome} (/{p.codigo})</option>)}
              <option value="">Direto (sem parceiro)</option>
            </select>
            <label htmlFor="ap-troca-motivo">Motivo</label>
            <textarea id="ap-troca-motivo" rows={3} value={troca.motivo} placeholder="Ex.: veio pela live do parceiro e se cadastrou sem o link" onChange={(e) => setTroca({ ...troca, motivo: e.target.value })} />
            {troca.erro && <div className="ap-erro">{troca.erro}</div>}
            <div className="ap-modal-acoes">
              <button type="button" onClick={() => setTroca(null)} disabled={troca.enviando}>Cancelar</button>
              <button type="button" className="principal" onClick={() => void salvarTroca()} disabled={troca.enviando || troca.motivo.trim().length < 3}>{troca.enviando ? 'Salvando…' : 'Trocar parceiro'}</button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
