import { useEffect, useState } from 'react'
import { infoDoConvite, type Live } from '../../core/live/api'
import { useLinkPublico } from '../../core/live/config'
import { entrarComoConvidado, useSala } from '../../core/live/sala'
import { Brand } from '../Brand'
import { Contagem, Cronometro, SalaConectada, Som, quando } from './AoVivo'
import { MARCA, GF_MEMBRO } from '../../marca'
import { SUPABASE } from '../../core/teeds/config'
import { vitrine } from '../../core/teeds/parceiro'
import './aovivo.css'

/**
 * A porta de quem chegou pelo link e não tem conta (fase de testes,
 * 18/10/2026): vê o que é a live, diz como quer ser chamado e entra. Com o
 * link público ligado. Nada dele fica gravado. Com o link público ligado,
 * o link da sala de treino (?treino=1) também cai aqui, mas desde 20/10/2026
 * a sala de treino é só para GF Member: sem conta, a tela pede para entrar.
 *
 * Quando a chave "link público" é desligada no estúdio, esta tela só mostra
 * o caminho para entrar na conta.
 */

const CHAVE_NOME = `${MARCA.id}.aovivo.convidado.nome`
const nomeGuardado = () => { try { return localStorage.getItem(CHAVE_NOME) ?? '' } catch { return '' } }

// Super Live 29/11/2026 (Tiago): nesta noite, quem chega pelo link da sala sem conta entra só com o e-mail.
const SUPERLIVE_ABERTA = () => { const t = Date.now(); return t >= Date.parse('2026-11-29T22:00:00Z') && t < Date.parse('2026-11-30T06:00:00Z') }

export function Convidado({ codigo, aoEntrarNaConta, aoEntrarComSenha }: { codigo: string | null; treino?: boolean; aoEntrarNaConta: () => void; aoEntrarComSenha?: (email: string, senha: string) => Promise<unknown> }) {
  const s = useSala()
  const [info, setInfo] = useState<{ live: Live; publico: boolean } | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [nome, setNome] = useState(nomeGuardado)
  const [entrando, setEntrando] = useState(false)
  const linkPublico = useLinkPublico()

  // A live pode começar enquanto a pessoa espera: confere de novo a cada 15 s.
  useEffect(() => {
    if (!codigo) return
    let vivo = true
    const ver = () => infoDoConvite(codigo).then((i) => { if (vivo) { setInfo(i); setErro(null) } }).catch((e) => { if (vivo) setErro(e instanceof Error ? e.message : 'Não consegui abrir este convite.') })
    ver()
    const t = window.setInterval(() => { if (s.fase === 'fora') ver() }, 15000)
    return () => { vivo = false; window.clearInterval(t) }
  }, [codigo, s.fase])

  const entrar = async () => {
    const limpo = nome.replace(/\s+/g, ' ').trim()
    if (!limpo) { setErro('Diga como quer ser chamado no chat.'); return }
    try { localStorage.setItem(CHAVE_NOME, limpo) } catch { /* só agora */ }
    setEntrando(true); setErro(null)
    await entrarComoConvidado(codigo!, limpo)
    setEntrando(false)
  }

  // O link da sala de treino (sem live): só GF Member entra, com a conta (20/10/2026).
  if (!codigo && SUPERLIVE_ABERTA() && aoEntrarComSenha) return <EntrarComEmail aoEntrarNaConta={aoEntrarNaConta} aoEntrarComSenha={aoEntrarComSenha} />
  if (!codigo) {
    return (
      <div className="cv-pagina">
        <div className="cv-aurora" aria-hidden />
        <header className="cv-topo">
          <Brand tamanho={40} />
          <span className="cv-topo-rotulo">Sala de treino</span>
        </header>
        <main className="cv-caixa">
          <section className="cv-cartao">
            <span className="av-sobretitulo">Sala de treino da {MARCA.prosa}</span>
            <h1>Entre na sua conta para assistir à transmissão</h1>
            <p>A sala de treino é exclusiva do <b>{GF_MEMBRO}</b>. Entre com a sua conta e a transmissão abre direto.</p>
            <button className="av-botao-principal" onClick={aoEntrarNaConta}>Entrar na conta</button>
          </section>
        </main>
      </div>
    )
  }

  // Dentro da sala: a mesma tela do aluno (o som vai junto, já que aqui não há player global).
  if (s.fase !== 'fora' && s.live) {
    return (
      <div className="cv-pagina cv-sala">
        <Som faixas={s.audios} />
        <SalaConectada s={s} sessao={null} aoMudar={() => undefined} convidado />
      </div>
    )
  }

  const live = info?.live ?? null
  const publico = info?.publico ?? true
  const noAr = live?.status === 'ao_vivo'
  const encerrada = live?.status === 'encerrada'

  return (
    <div className="cv-pagina">
      <div className="cv-aurora" aria-hidden />
      <header className="cv-topo">
        <Brand tamanho={40} />
        <span className="cv-topo-rotulo">Transmissão ao vivo</span>
      </header>

      <main className="cv-caixa">
        {!info && !erro && <p className="av-vazio">Abrindo o convite…</p>}
        {erro && !info && <p className="av-erro" role="alert">{erro}</p>}

        {info && !publico && (
          <section className="cv-cartao">
            <span className="av-sobretitulo">Transmissão da {MARCA.prosa}</span>
            <h1>{live!.titulo}</h1>
            <p>Esta live é para quem tem conta na plataforma. Entre na sua conta para assistir.</p>
            <button className="av-botao-principal" onClick={aoEntrarNaConta}>Entrar na conta</button>
          </section>
        )}

        {info && publico && live && (
          <>
            <section className={`cv-cartao ${noAr ? 'no-ar' : ''}`}>
              <span className="av-sobretitulo">Você foi convidado</span>
              <h1>{live.titulo}</h1>
              {noAr && <span className="av-chip-vivo"><i aria-hidden />Ao vivo agora <Cronometro desde={live.iniciadaEm} /></span>}
              {!noAr && !encerrada && (
                <p className="cv-quando">{live.inicioPrevisto ? <>Começa {quando(live.inicioPrevisto)}, em <Contagem alvo={live.inicioPrevisto} /></> : 'A transmissão ainda não começou. Esta página se atualiza sozinha.'}</p>
              )}
              {encerrada && <p className="cv-quando">Esta transmissão já terminou. Obrigado pelo interesse.</p>}
              {live.descricao && <p>{live.descricao}</p>}
              {s.erro && <p className="av-recado" role="status">{s.erro}</p>}

              {!encerrada && (
                <form className="cv-form" onSubmit={(e) => { e.preventDefault(); void entrar() }}>
                  <label htmlFor="cv-nome">Como quer ser chamado no chat?</label>
                  <input id="cv-nome" value={nome} maxLength={30} autoComplete="given-name" placeholder="Seu primeiro nome"
                    onChange={(e) => { setNome(e.target.value); setErro(null) }} />
                  {erro && <p className="av-erro" role="alert">{erro}</p>}
                  <button type="submit" className="av-botao-principal" disabled={entrando || !noAr}>
                    {entrando ? 'Entrando…' : noAr ? 'Assistir agora' : 'Aguardando o início'}
                  </button>
                  <small className="cv-nota">Você assiste e conversa no chat. Suas mensagens aparecem ao vivo para todos, mas não ficam gravadas.</small>
                </form>
              )}
            </section>

          </>
        )}

        <footer className="cv-rodape">
          <span>Já é aluno da {MARCA.prosa}?</span>
          <button className="av-link" onClick={aoEntrarNaConta}>Entrar na minha conta</button>
        </footer>
      </main>
    </div>
  )
}

/** Super Live 29/11/2026: digita o e-mail, a conta nasce na hora (função aovivo-entrar) e a sala abre. */
function EntrarComEmail({ aoEntrarNaConta, aoEntrarComSenha }: { aoEntrarNaConta: () => void; aoEntrarComSenha: (email: string, senha: string) => Promise<unknown> }) {
  const [email, setEmail] = useState('')
  const [nome, setNome] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [jaTem, setJaTem] = useState(false)
  const [indo, setIndo] = useState(false)
  const enviar = async (e: React.FormEvent) => {
    e.preventDefault()
    const limpo = email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(limpo)) { setErro('Confira o seu e-mail.'); return }
    setIndo(true); setErro(null); setJaTem(false)
    try {
      const r = await fetch(`${SUPABASE.url}/functions/v1/aovivo-entrar`, {
        method: 'POST', headers: { apikey: SUPABASE.anonKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: limpo, nome: nome.trim(), parceiro: vitrine() }),
      })
      const d = await r.json().catch(() => ({}))
      if (d?.existe) { setJaTem(true); setIndo(false); return }
      if (!r.ok || !d?.senha) throw new Error(d?.erro || 'Não consegui abrir agora. Tente de novo.')
      await aoEntrarComSenha(limpo, d.senha)
    } catch (x) { setErro(x instanceof Error ? x.message : 'Não consegui abrir agora. Tente de novo.'); setIndo(false) }
  }
  return (
    <div className="cv-pagina">
      <div className="cv-aurora" aria-hidden />
      <header className="cv-topo"><Brand tamanho={40} /><span className="cv-topo-rotulo">Super Live</span></header>
      <main className="cv-caixa">
        <form className="cv-cartao" onSubmit={enviar}>
          <span className="av-sobretitulo">Super Live da {MARCA.prosa} · ao vivo</span>
          <h1>Digite o seu e-mail para assistir</h1>
          <p>É só o e-mail e a transmissão abre na hora.</p>
          <input className="cv-campo" type="email" inputMode="email" autoComplete="email" placeholder="Seu e-mail" value={email} onChange={(e) => setEmail(e.target.value)} style={{ width: '100%', boxSizing: 'border-box', height: 52, padding: '0 14px', borderRadius: 12, fontSize: 16, marginBottom: 10 }} required />
          <input className="cv-campo" type="text" autoComplete="name" placeholder="Seu nome (opcional)" value={nome} onChange={(e) => setNome(e.target.value)} style={{ width: '100%', boxSizing: 'border-box', height: 52, padding: '0 14px', borderRadius: 12, fontSize: 16, marginBottom: 14 }} />
          <button className="av-botao-principal" type="submit" disabled={indo}>{indo ? 'Abrindo a live…' : 'Assistir à live'}</button>
          {erro && <p role="alert" style={{ color: '#ef5a64', marginTop: 12 }}>{erro}</p>}
          {jaTem && <p role="alert" style={{ marginTop: 12 }}>Este e-mail já tem conta na {MARCA.prosa}. Entre com a sua senha e a live abre direto. <button type="button" className="av-botao-principal" style={{ marginTop: 10 }} onClick={aoEntrarNaConta}>Entrar com a minha senha</button></p>}
        </form>
      </main>
    </div>
  )
}
