/**
 * Funil › E-mails (08/12/2026, Tiago: "deixar o fluxo dos emails integrado naquela parte de funil por email…
 * pra gente acompanhar tudo, todos os emails que foram enviados… a partir de hoje").
 *
 * Os e-mails que o motor enviou desde 08/12 (emails_enviados, gravado no aviso do Resend), um cartão por tipo
 * (o assunto com {nome} no lugar do nome): enviados → entregues → abertos → clicaram, quem voltou, e a lista
 * de quem recebeu com o que aconteceu com cada um. O tipo que tem um cartão de e-mail no quadro (mesmo
 * assunto) leva até ele. Os mesmos números aparecem no cartão do quadro (EmailNoCartao) e no painel
 * (EmailDoPainel).
 * Abertura conta a mais (o Mail do iPhone abre sozinho); o clique é o número confiável.
 */
import { useEffect, useMemo, useState } from 'react'
import { normalizarAssunto, type Bloco, type EmailsDoFunil, type FunilApi, type PessoaDoEmail, type TipoDeEmail } from '../../core/teeds/funil'
import { LogoDaRede } from './SeloDoBloco'
import { txt } from './tipos'
import './visao-emails.css'

const hojeMenos = (d: number) => { const x = new Date(Date.now() - d * 864e5); return new Date(x.getTime() - x.getTimezoneOffset() * 6e4).toISOString().slice(0, 10) }
const INT = (x: number) => Math.round(x).toLocaleString('pt-BR')
const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : '—')
const hora = (s: string | null) => {
  if (!s) return ''
  const d = new Date(s), hoje = new Date()
  const h = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  return d.toDateString() === hoje.toDateString() ? h : `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${h}`
}

/** O assunto com os campos ({nome}, {horario}) em destaque. */
function Assunto({ t }: { t: string }) {
  return <>{t.split(/(\{\w+\})/g).map((p, i) => (/^\{\w+\}$/.test(p) ? <i key={i} className="fem-campo">{p.slice(1, -1)}</i> : <span key={i}>{p}</span>))}</>
}

/** Os 4 degraus do e-mail: enviados, entregues, abertos e clicaram (as barras são proporcionais aos enviados). */
function Degraus({ t, compacto }: { t: Pick<TipoDeEmail, 'enviados' | 'entregues' | 'abertos' | 'clicaram' | 'voltaram'>; compacto?: boolean }) {
  const passos = [
    { nome: 'Enviados', v: t.enviados, de: '', cls: 'env' },
    { nome: 'Entregues', v: t.entregues, de: pct(t.entregues, t.enviados), cls: 'ent' },
    { nome: 'Abertos', v: t.abertos, de: pct(t.abertos, t.entregues), cls: 'abr' },
    { nome: 'Clicaram', v: t.clicaram, de: pct(t.clicaram, t.entregues), cls: 'cli' },
  ]
  return <div className={`fem-degraus ${compacto ? 'compacto' : ''}`}>
    {passos.map((p) => <div key={p.nome} className={`fem-degrau ${p.cls}`}>
      <div className="fem-barra"><i style={{ width: `${t.enviados ? Math.max(3, (p.v / t.enviados) * 100) : 0}%` }} /></div>
      <b>{INT(p.v)}</b><small>{p.nome}{p.de && <em>{p.de}</em>}</small>
    </div>)}
    {t.voltaram > 0 && <span className="fem-voltaram" title="Endereço errado, caixa cheia, bloqueado ou marcado como spam">{INT(t.voltaram)} voltaram</span>}
  </div>
}

/** Quem recebeu um tipo de e-mail. */
function Pessoas({ api, parceiro, tipo, periodo }: { api: FunilApi; parceiro: string | null; tipo: string; periodo: number }) {
  const [lista, setLista] = useState<PessoaDoEmail[] | null>(null)
  const [erro, setErro] = useState('')
  useEffect(() => {
    if (!api.pessoasDoEmail) return
    let vivo = true
    setLista(null); setErro('')
    api.pessoasDoEmail(parceiro, tipo, hojeMenos(periodo - 1), hojeMenos(0)).then((l) => { if (vivo) setLista(l) }).catch((e) => { if (vivo) setErro(e instanceof Error ? e.message : 'Não consegui buscar agora.') })
    return () => { vivo = false }
  }, [api, parceiro, tipo, periodo])
  if (erro) return <p className="fem-nota">{erro}</p>
  if (!lista) return <p className="fem-nota">Buscando quem recebeu…</p>
  if (!lista.length) return <p className="fem-nota">Ninguém recebeu este e-mail no período.</p>
  return <div className="fem-pessoas">
    <div className="fem-pessoa cab"><span>Pessoa</span><span>Enviado</span><span>O que aconteceu</span></div>
    {lista.map((p, i) => <div key={i} className="fem-pessoa">
      <span><b>{p.nome || 'Sem cadastro'}</b><small>{p.para}</small></span>
      <span>{hora(p.enviado_em)}</span>
      <span className="fem-sinais">
        {p.voltou ? <em className="voltou">Voltou</em> : p.entregue_em ? <em className="ok">Entregue</em> : <em>Enviando</em>}
        {p.aberto_em && <em className="ok">Abriu {hora(p.aberto_em)}</em>}
        {p.clicado_em && <em className="cli">Clicou {hora(p.clicado_em)}</em>}
      </span>
    </div>)}
    {lista.length >= 300 && <p className="fem-nota">Mostrando os 300 mais recentes.</p>}
  </div>
}

export function VisaoEmails({ api, parceiro, nomeDoParceiro, periodo, blocos, aoAbrir }: {
  api: FunilApi; parceiro: string; nomeDoParceiro: string; periodo: number; blocos: Bloco[]; aoAbrir: (b: Bloco) => void
}) {
  const [todos, setTodos] = useState(false)
  const [dados, setDados] = useState<EmailsDoFunil | null>(null)
  const [erro, setErro] = useState('')
  const [aberto, setAberto] = useState<string | null>(null)
  const quem = todos ? null : parceiro
  useEffect(() => {
    if (!api.emails) return
    let vivo = true
    setDados(null); setErro('')
    const buscar = () => api.emails!(quem, hojeMenos(periodo - 1), hojeMenos(0)).then((d) => { if (vivo) { setDados(d); setErro('') } }).catch((e) => { if (vivo) setErro(e instanceof Error ? e.message : 'Não consegui buscar os e-mails agora.') })
    void buscar()
    const t = window.setInterval(() => { if (document.visibilityState === 'visible') void buscar() }, 60000)
    return () => { vivo = false; window.clearInterval(t) }
  }, [api, quem, periodo])

  // o cartão de e-mail do quadro com o mesmo assunto
  const noQuadro = useMemo(() => {
    const m = new Map<string, Bloco>()
    for (const b of blocos) if (b.tipo === 'email' && txt(b.conteudo, 'assunto')) m.set(normalizarAssunto(txt(b.conteudo, 'assunto')), b)
    return m
  }, [blocos])

  const tipos = dados?.tipos ?? []
  const soma = tipos.reduce((a, t) => ({ enviados: a.enviados + t.enviados, entregues: a.entregues + t.entregues, abertos: a.abertos + t.abertos, clicaram: a.clicaram + t.clicaram, voltaram: a.voltaram + t.voltaram }), { enviados: 0, entregues: 0, abertos: 0, clicaram: 0, voltaram: 0 })

  return <section className="fem">
    <header className="fem-topo">
      <div className="fem-titulo"><LogoDaRede rede="email" className="fem-logo" /><div>
        <b>E-mails enviados</b>
        <small>{dados?.desde ? `Contando desde ${new Date(dados.desde).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} · atualiza a cada minuto` : 'Contando a partir de agora · atualiza a cada minuto'}</small>
      </div></div>
      <div className="fem-quem" role="group" aria-label="De quem">
        <button className={!todos ? 'on' : ''} onClick={() => setTodos(false)}>Só do {nomeDoParceiro}</button>
        <button className={todos ? 'on' : ''} onClick={() => setTodos(true)}>Todos</button>
      </div>
    </header>

    {erro && <p className="fem-nota alerta">{erro}</p>}
    {!dados && !erro && <p className="fem-nota">Buscando os e-mails…</p>}

    {dados && <>
      <div className="fem-totais">
        <div><small>Enviados</small><b>{INT(soma.enviados)}</b><span>{tipos.length} {tipos.length === 1 ? 'tipo de e-mail' : 'tipos de e-mail'}</span></div>
        <div><small>Entregues</small><b>{INT(soma.entregues)}</b><span>{pct(soma.entregues, soma.enviados)} dos enviados</span></div>
        <div><small>Abertos</small><b>{INT(soma.abertos)}</b><span>{pct(soma.abertos, soma.entregues)} dos entregues</span></div>
        <div className="cli"><small>Clicaram</small><b>{INT(soma.clicaram)}</b><span>{pct(soma.clicaram, soma.entregues)} dos entregues</span></div>
        <div className={soma.voltaram ? 'ruim' : ''}><small>Voltaram</small><b>{INT(soma.voltaram)}</b><span>endereço errado, cheio ou spam</span></div>
      </div>
      <p className="fem-nota">A abertura conta um pouco a mais: o Mail do iPhone abre os e-mails sozinho para proteger a privacidade. O clique é o número mais confiável.</p>

      {!tipos.length
        ? <div className="fem-vazio"><LogoDaRede rede="email" className="fem-logo grande" /><b>Nenhum e-mail enviado no período</b>
          <span>Cada e-mail que a plataforma enviar a partir de agora aparece aqui em até um minuto, com quem recebeu, abriu e clicou.</span></div>
        : <div className="fem-lista">
          {tipos.map((t) => {
            const b = noQuadro.get(normalizarAssunto(t.tipo)), abertoAqui = aberto === t.tipo
            return <article key={t.tipo} className={`fem-tipo ${abertoAqui ? 'aberto' : ''}`}>
              <div className="fem-tipo-cab">
                <div className="fem-assunto"><b><Assunto t={t.tipo} /></b><small>Último envio {hora(t.ultimo)}{b ? ` · no quadro: ${b.titulo}` : ''}</small></div>
                <div className="fem-acoes">
                  {b && <button className="fem-btn" onClick={() => aoAbrir(b)}>Ver no quadro</button>}
                  <button className="fem-btn ouro" aria-expanded={abertoAqui} onClick={() => setAberto(abertoAqui ? null : t.tipo)}>{abertoAqui ? 'Fechar' : 'Quem recebeu'}</button>
                </div>
              </div>
              <Degraus t={t} />
              {abertoAqui && <Pessoas api={api} parceiro={quem} tipo={t.tipo} periodo={periodo} />}
            </article>
          })}
        </div>}
    </>}
  </section>
}

/** Os números do e-mail no cartão do quadro (o cartão de e-mail cujo assunto casa com um tipo enviado). */
export function EmailNoCartao({ t }: { t: TipoDeEmail }) {
  return <div className="fem-cartao" title="Enviados de verdade no período">
    <span><b>{INT(t.enviados)}</b> enviados</span>
    <span><b>{pct(t.abertos, t.entregues)}</b> abriram</span>
    <span className="cli"><b>{pct(t.clicaram, t.entregues)}</b> clicaram</span>
  </div>
}

/** No painel do cartão de e-mail: os degraus e quem recebeu. */
export function EmailDoPainel({ t, api, parceiro, periodo }: { t: TipoDeEmail; api: FunilApi; parceiro: string; periodo: number }) {
  return <div className="fem-painel">
    <small className="fem-painel-rot">Enviado de verdade · no período</small>
    <Degraus t={t} compacto />
    <Pessoas api={api} parceiro={parceiro} tipo={t.tipo} periodo={periodo} />
  </div>
}
