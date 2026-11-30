import { useCallback, useEffect, useRef, useState } from 'react'
import { contratoAberto, operacaoTerminou } from '../core/som'
import {
  buscarSessaoDoServidor, completeLogin, emAppInstalado, idadeDoPedido, loadSession, loginPendente, voltasPerdidas,
  logout as clearSession, ouvirLoginDeOutraJanela, startLogin, startLoginPeloServidor, type AuthSession,
} from '../core/deriv/auth'

const CHAVE_SAIU = `${MARCA.id}.deriv.saiu`
const saiuDePropósito = () => { try { return !!localStorage.getItem(CHAVE_SAIU) } catch { return false } }
const marcarSaida = () => { try { localStorage.setItem(CHAVE_SAIU, String(Date.now())) } catch { /* sem armazenamento: conecta direto */ } }
const esquecerSaida = () => { try { localStorage.removeItem(CHAVE_SAIU) } catch { /* idem */ } }
/** Faixa enquanto a Deriv não responde: a tela segue tentando sozinha e a faixa some quando ela volta. */
const AVISO_RECONECTANDO = 'A Deriv está instável agora. Estamos reconectando sozinhos; não precisa recarregar a página.'
import { fetchAccounts, fetchTradingSocketUrl, resetDemoBalance, type TradingAccount } from '../core/deriv/account'
import { TeedsSocket } from '../core/deriv/client'
import { buscarNascimentoNaDeriv } from '../core/deriv/nascimento'
import type { ConnectionState } from '../core/deriv/types'
import { acessoSomenteDemo, contasPermitidas, rotulosTrocados as temRotulosTrocados } from '../core/deriv/accountAccess'
import { MARCA } from '../marca'
import { traduzirErro } from '../core/deriv/erros'
import { limparCacheOperacoes } from '../core/deriv/history'
import {
  assinarContratos, fetchPortfolio, subscribeBalance, subscribeTransactions,
  type Balance, type OpenContract,
} from '../core/deriv/trading'

export type AuthStatus = 'deslogado' | 'entrando' | 'logado' | 'erro'

/**
 * Cuida de todo o ciclo de conta: login, escolha da conta,
 * conexao autenticada, saldo e posicoes abertas.
 */
export function useAccount(acesso: { email?: string | null; simulador?: boolean; tokenTeeds?: string | null } = {}) {
  const [status, setStatus] = useState<AuthStatus>('deslogado')
  const [error, setError] = useState<string | null>(null)
  const [session, setSession] = useState<AuthSession | null>(null)
  const [accounts, setAccounts] = useState<TradingAccount[]>([])
  const [chosenAccountId, setChosenAccountId] = useState<string | null>(null)
  const somenteDemo = acessoSomenteDemo(acesso.email, MARCA.id)
  // rótulos trocados: as duas contas, a virtual vestida de real e a real de demo (só na tela)
  const rotulosTrocados = temRotulosTrocados(acesso.email, MARCA.id)
  // quem é somente-demo opera na conta virtual mesmo sem o plano do simulador: senão ficaria sem conta nenhuma
  const permitidas = contasPermitidas(accounts, somenteDemo).filter(c => c.type !== 'demo' || acesso.simulador === true || somenteDemo)
  // Nunca migra automaticamente de dinheiro fictício para dinheiro real.
  const account = permitidas.find(c => c.accountId === chosenAccountId) ?? null
  const accountId = account?.accountId ?? null
  const setAccountId = (id: string) => {
    if (permitidas.some(c => c.accountId === id)) setChosenAccountId(id)
  }
  const [balance, setBalance] = useState<Balance | null>(null)
  const [contracts, setContracts] = useState<Map<number, OpenContract>>(new Map())
  const [connecting, setConnecting] = useState(false)
  /** Sobe a cada transacao na conta — quem depende do historico se atualiza. */
  const [pulso, setPulso] = useState(0)
  /**
   * Ultimas compras vistas no fluxo de transacoes da conta.
   *
   * Serve para a tela reconhecer uma compra sua cuja resposta se perdeu
   * (tempo esgotado, linha caiu depois do envio): o contrato existe, chega
   * por aqui, e a tela precisa saber que foi ela quem comprou.
   */
  const [comprasRecentes, setComprasRecentes] = useState<Array<{ contractId: number; valor: number; quando: number }>>([])
  /** Estado da conexao autenticada — diferente da conexao publica do grafico. */
  const [conexao, setConexao] = useState<ConnectionState>('idle')

  const socketRef = useRef<TeedsSocket | null>(null)
  const socketAccountRef = useRef<string | null>(null)
  const [, setTick] = useState(0)

  // O crachá da Teeds, para o caminho pelo servidor. Em ref: os efeitos de
  // montagem e de visibilidade não devem renascer a cada renovação do crachá.
  const tokenTeedsRef = useRef<string | null>(acesso.tokenTeeds ?? null)
  tokenTeedsRef.current = acesso.tokenTeeds ?? null

  /*
    A DERIV LARGOU A PESSOA NO PAINEL DELA, NO CELULAR (19/10/2026, Victor no
    app instalado do iPhone): ele entrou na Deriv, ela ficou no painel dela e
    ele teve de fechar e reabrir. No computador a plataforma já refazia a
    ligação sozinha (abaixo); no celular e no app instalado, não.

    Agora vale para todos: voltou sem conexão, com UM login começado há mais
    de 15 s (tempo de ter entrado de verdade; quem desiste antes disso não é
    mandado de volta) e só na primeira volta perdida, a plataforma refaz a
    ligação sozinha. A Deriv já reconhece a pessoa e devolve na hora, sem
    pedir senha. Na segunda volta perdida, para: o cartão ensina o caminho.
  */
  const loginRef = useRef<() => void>(() => {})
  const retomouRef = useRef(false)
  const retomarSePrecisar = () => {
    if (retomouRef.current || loadSession()) return false
    const idade = idadeDoPedido()
    if (!loginPendente() || voltasPerdidas() !== 1 || idade === null || idade < 15_000) return false
    retomouRef.current = true
    setStatus('entrando')
    setTimeout(() => loginRef.current(), 450)
    return true
  }

  // --- retorno da Deriv + sessao guardada
  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const fresh = await completeLogin()
        let s = fresh ?? loadSession()
        // App instalado: o login pode ter terminado no Safari e o token
        // estar esperando no cofre do servidor (ver auth.ts).
        if (!s && loginPendente() && tokenTeedsRef.current) {
          s = await buscarSessaoDoServidor(tokenTeedsRef.current).catch(() => null)
        }
        if (!alive) return
        if (s) {
          setSession(s)
          setStatus('logado')
        } else retomarSePrecisar()
      } catch (e) {
        if (!alive) return
        setError((e as Error).message)
        setStatus('erro')
      }
    })()
    return () => { alive = false }
  }, [])

  // --- a Deriv abriu numa janela à parte (computador): quando a janela
  // conclui, ela avisa por aqui e esta página entra conectada sem recarregar.
  useEffect(() => {
    if (session) return
    return ouvirLoginDeOutraJanela(() => {
      const s = loadSession()
      if (s) { setSession(s); setStatus('logado'); setError(null) }
    })
  }, [session])

  // --- a pessoa voltou para a plataforma com a janela da Deriv ainda sem
  // concluir: a Deriv a largou no painel dela (16/10/2026, máquina do teste
  // do Victor Ripardo). Nesse ponto ela JÁ está logada na Deriv, e um pedido
  // novo é aceito na origem, sem tela (conferido no Chrome do Tiago). Então a
  // plataforma não espera clique: refaz a ligação pela própria aba, que vai e
  // volta conectada. `startLogin` sabe que é a segunda vez e não abre janela.
  // Se a conexão chegar pela janela nesse meio-tempo, ninguém sai daqui.
  const [loginNaJanela, setLoginNaJanela] = useState(false)
  useEffect(() => {
    if (!loginNaJanela || session) return
    const aoVoltar = () => {
      if (document.visibilityState !== 'visible') return
      setTimeout(() => {
        if (loadSession()) return
        setLoginNaJanela(false)
        startLogin().catch((e: Error) => {
          setError(e.message)
          setStatus('erro')
        })
      }, 700)
    }
    window.addEventListener('focus', aoVoltar)
    return () => window.removeEventListener('focus', aoVoltar)
  }, [loginNaJanela, session])

  // --- o app voltou à frente com um login pendente: o token já chegou?
  useEffect(() => {
    if (session) return
    const aoVoltar = () => {
      if (document.visibilityState !== 'visible') return
      if (!loginPendente() || !tokenTeedsRef.current) return
      void buscarSessaoDoServidor(tokenTeedsRef.current).then((s) => {
        if (s) { setSession(s); setStatus('logado'); setError(null) }
        else retomarSePrecisar()
      }).catch(() => { /* sem rede agora: a próxima volta tenta de novo */ })
    }
    document.addEventListener('visibilitychange', aoVoltar)
    window.addEventListener('focus', aoVoltar)
    return () => {
      document.removeEventListener('visibilitychange', aoVoltar)
      window.removeEventListener('focus', aoVoltar)
    }
  }, [session])

  // --- lista de contas
  useEffect(() => {
    if (!session) return
    let alive = true
    let espera = 0
    // 06/11/2026: com a Deriv instável, a lista de contas falhava uma vez e a faixa vermelha ficava até
    // recarregar a página. Agora tenta de novo sozinha (8 s, 16 s, 24 s…) e a faixa some quando volta.
    const carregar = (tentativa: number, comecou = Date.now()) => fetchAccounts(session)
      .then((list) => {
        if (!alive) return
        /*
          11/11/2026 (vídeo do Victor, Deriv instável das 10h às 10h53): a lista veio SEM a conta
          virtual ("Account not found"). Sobrava só a real, a tela escolhia ela sozinha (saldo 0,
          e no acesso com rótulos trocados aparecia como "Conta demo") e nada operava. Toda conta
          da Deriv tem a virtual: lista sem ela é a Deriv falhando. Espera e pede de novo
          (5 s, 10 s, 15 s…) em vez de escolher a real; depois de 6 tentativas segue com o que veio.
        */
        if (list.length && !list.some((a) => a.type === 'demo') && tentativa < 6) {
          setError('A Deriv não devolveu a sua conta virtual agora (instabilidade dela). Tentando de novo…')
          espera = window.setTimeout(() => void carregar(tentativa + 1), 5000 * tentativa)
          return
        }
        if (tentativa > 1) setError(null)
        setAccounts(list)
        // comeca sempre pela demo: dinheiro ficticio por padrao
        const demo = list.find((a) => a.type === 'demo')
        setChosenAccountId((prev) => prev ?? (demo?.accountId ?? list[0]?.accountId ?? null))
      })
      .catch((e: Error) => {
        if (!alive) return
        const status = (e as { status?: number }).status ?? 0
        if (/401|token/i.test(e.message) || status === 401) {
          setError(e.message)
          clearSession()
          setSession(null)
          setStatus('deslogado')
          return
        }
        const instavel = status >= 500 || status === 429 || /instável/.test(e.message)
        if (!instavel) { setError(e.message); return }
        /*
          30/11/2026 (print do Tiago, Deriv fora das 12h15 às 12h21): a faixa vermelha aparecia na
          1ª falha e a tela desistia depois de 8 tentativas. Os engasgos da Deriv costumam durar
          segundos ou poucos minutos: a 1ª falha fica em silêncio (a chamada já repetiu uma vez),
          a faixa só aparece se continuar, diz que estamos reconectando, e a tela tenta sem
          desistir (4 s, 8 s… até 30 s; com a aba escondida espera ela voltar; ao voltar ou a rede
          voltar, tenta na hora). Quando a Deriv responde, a faixa some sozinha. Se a 1ª falha já
          demorou (a Deriv calada estoura 12 s duas vezes), a pessoa já esperou: a faixa vem logo.
        */
        if (tentativa >= 2 || Date.now() - comecou >= 5000) setError(AVISO_RECONECTANDO)
        proxima = tentativa + 1
        espera = window.setTimeout(tentarAgora, Math.min(4000 * tentativa, 30_000))
      })
    let proxima = 0
    const tentarAgora = () => {
      if (!alive || !proxima) return
      window.clearTimeout(espera)
      if (document.visibilityState === 'hidden') return // a volta da aba chama de novo
      const n = proxima
      proxima = 0
      void carregar(n)
    }
    const aoVoltar = () => { if (document.visibilityState === 'visible') tentarAgora() }
    document.addEventListener('visibilitychange', aoVoltar)
    window.addEventListener('online', tentarAgora)
    void carregar(1)
    return () => {
      alive = false
      window.clearTimeout(espera)
      document.removeEventListener('visibilitychange', aoVoltar)
      window.removeEventListener('online', tentarAgora)
    }
  }, [session])

  // --- conexao autenticada da conta escolhida
  useEffect(() => {
    if (!session || !accountId) return
    let alive = true
    const paradas: Array<() => void> = []


    setConnecting(true)
    setBalance(null)
    setContracts(new Map())
    // historico de outra conta nao vale para esta
    limparCacheOperacoes()

    /**
     * Guarda um contrato na lista de posicoes abertas.
     *
     * Uma unica assinatura cobre todos os contratos da conta. Antes era uma
     * por contrato, que nunca era cancelada: a Deriv permite 100 por conexao
     * e um robo comprando a cada segundo estourava esse teto em menos de dois
     * minutos — dali em diante nada mais era acompanhado.
     */
    /*
      Um contrato que fecha NAO some na hora.

      Antes, o cartao era apagado no mesmo instante em que o contrato
      vencia — e o estado "Ganhou / Perdeu" desenhado na tela nunca chegava a
      aparecer. A pessoa via a posicao sumir sem saber o resultado. Agora o
      cartao fica alguns segundos mostrando o resultado final e so entao sai.
      Enquanto a Deriv liquida (venceu, mas ainda sem won/lost), ele continua
      na lista como "liquidando", com um prazo de seguranca caso o estado final
      nunca chegue.
    */
    const FINAIS = new Set(['won', 'lost', 'sold', 'cancelled'])
    const remocoes = new Map<number, ReturnType<typeof setTimeout>>()
    const agendarRemocao = (id: number, ms: number) => {
      const antigo = remocoes.get(id)
      if (antigo) clearTimeout(antigo)
      remocoes.set(id, setTimeout(() => {
        remocoes.delete(id)
        if (!alive) return
        setContracts((prev) => {
          if (!prev.has(id)) return prev
          const next = new Map(prev)
          next.delete(id)
          return next
        })
      }, ms))
    }
    paradas.push(() => { remocoes.forEach((t) => clearTimeout(t)); remocoes.clear() })

    const guardar = (c: OpenContract) => {
      if (!alive) return
      const finalizado = FINAIS.has(c.status)
      // o som de ganho (som.ts): só o que esta tela viu aberto e terminou ganhando
      if (finalizado) operacaoTerminou(c.contractId, c.profit)
      else contratoAberto(c.contractId)
      setContracts((prev) => {
        // ja saiu da lista (ou nunca esteve): nao volta
        if (finalizado && !prev.has(c.contractId)) return prev
        const next = new Map(prev)
        next.set(c.contractId, c)
        return next
      })
      if (finalizado) agendarRemocao(c.contractId, 7_000)
      else if (c.isExpired) agendarRemocao(c.contractId, 25_000)
    }

    fetchTradingSocketUrl(session, accountId)
      .then(async (url) => {
        if (!alive) return
        socketRef.current?.disconnect()
        // O OTP da URL e de uso unico: cada reconexao precisa de um novo.
        const sock = new TeedsSocket({
          url,
          renovarUrl: () => fetchTradingSocketUrl(session, accountId),
        })
        socketRef.current = sock
        socketAccountRef.current = accountId
        paradas.push(sock.onStateChange((e) => { if (alive) setConexao(e) }))
        sock.connect()

        paradas.push(subscribeBalance(sock, (b) => alive && setBalance(b)))
        // a data de nascimento da conta Deriv, uma vez por pessoa e aparelho (17/11/2026); nunca atrapalha a conexão
        window.setTimeout(() => { if (alive) void buscarNascimentoNaDeriv(sock, tokenTeedsRef.current) }, 4000)
        /*
          O saldo do topo nunca congela (30/10/2026, Tiago: "precisa ser
          atualizado sempre em tempo real"). A assinatura acima é a fonte
          principal, mas se ela cair ou parar de mandar, o número ficava
          travado. Reforços: o saldo que vem em cada transação (compra e
          venda), uma leitura a cada 15 s com a tela à mostra, e outra ao
          voltar para a aba.
        */
        const lerSaldo = () => {
          if (!alive || document.visibilityState === 'hidden') return
          void sock.send({ balance: 1 }).then((r) => {
            const b = r.balance as Record<string, any> | undefined
            if (alive && b && Number.isFinite(Number(b.balance))) setBalance({ amount: Number(b.balance), currency: b.currency ?? 'USD', loginId: b.loginid ?? accountId })
          }).catch(() => { /* a próxima leitura tenta de novo */ })
        }
        const relogioSaldo = window.setInterval(lerSaldo, 15_000)
        const aoVoltar = () => { if (document.visibilityState === 'visible') lerSaldo() }
        document.addEventListener('visibilitychange', aoVoltar)
        window.addEventListener('focus', lerSaldo)
        paradas.push(() => { window.clearInterval(relogioSaldo); document.removeEventListener('visibilitychange', aoVoltar); window.removeEventListener('focus', lerSaldo) })

        // uma assinatura so, para todos os contratos da conta
        paradas.push(
          assinarContratos(sock, guardar, (msg) => {
            // sem este stream a pessoa compra e nao ve a posicao: melhor dizer
            if (alive) setError(`A Deriv recusou o acompanhamento das posições (${msg}).`)
          }),
        )

        // contratos que ja estavam abertos quando conectamos
        try {
          const abertos = await fetchPortfolio(sock)
          if (!alive) return
          for (const c of abertos) guardar(c)
        } catch { /* portfolio vazio ou indisponivel: o stream cobre daqui */ }

        // qualquer compra nova entra na lista automaticamente
        paradas.push(
          subscribeTransactions(sock, (t) => {
            if (!alive) return
            setPulso((n) => n + 1)
            // a transação já traz o saldo depois dela: o topo muda na mesma hora, e confere de novo logo depois
            if (Number.isFinite(t.balance)) setBalance((b) => (b ? { ...b, amount: t.balance } : b))
            window.setTimeout(lerSaldo, 1500)
            if (t.action === 'buy' && t.contractId !== null) {
              const compra = { contractId: t.contractId, valor: Math.abs(t.amount), quando: Date.now() }
              setComprasRecentes((lista) => [...lista, compra].slice(-20))
            }
          }),
        )

        setConnecting(false)
        setTick((n) => n + 1)
      })
      .catch((e: Error) => {
        if (!alive) return
        setError(e.message)
        setConnecting(false)
      })

    return () => {
      alive = false
      paradas.forEach((p) => p())
      socketRef.current?.disconnect()
      socketRef.current = null
      socketAccountRef.current = null
    }
  }, [session, accountId])

  /*
    Os saldos da LISTA eram uma foto tirada no login: so a conta escolhida
    tinha saldo ao vivo (pela assinatura da propria linha). A conta real
    ficava com o valor velho ate a pessoa sair e entrar. Agora a lista e
    relida quando o menu abre, depois de cada transacao e de minuto em minuto.
  */
  const atualizarContas = useCallback(async () => {
    if (!session) return
    try {
      const lista = await fetchAccounts(session)
      // conta que sumiu da lista na mesma sessão é a Deriv oscilando (11/11/2026): fica a de antes,
      // senão a escolhida some e a tela fica sem conta (ou numa conta que a pessoa não escolheu)
      if (lista.length) setAccounts((antes) => {
        const sumiram = antes.filter((a) => !lista.some((n) => n.accountId === a.accountId))
        return sumiram.length ? [...lista, ...sumiram] : lista
      })
    } catch { /* sem resposta agora: a lista fica como esta e tenta de novo depois */ }
  }, [session])
  useEffect(() => {
    if (!session) return
    const relogio = window.setInterval(() => { void atualizarContas() }, 30_000)
    return () => window.clearInterval(relogio)
  }, [session, atualizarContas])
  useEffect(() => {
    if (!session || pulso === 0) return
    const t = setTimeout(() => { void atualizarContas() }, 1_500)
    return () => clearTimeout(t)
  }, [pulso, session, atualizarContas])

  /*
    Saldo da conta REAL ao vivo mesmo quando ela nao e a escolhida.

    Cada conta da Deriv tem a sua propria linha; a escolhida ja recebe o
    saldo tick a tick. Para a real que ficou de fora (a pessoa esta na demo),
    abre-se uma linha dedicada SO de saldo — nada de operacao passa por ela.
    Se a real passa a ser a escolhida, a linha dedicada fecha (a principal
    assume). No acesso somente-demo a real nem aparece; nao abre nada.
  */
  const chaveDasContas = accounts.map((a) => a.accountId + ':' + a.type).join(',')
  useEffect(() => {
    if (!session || somenteDemo) return
    const alvo = accounts.filter((a) => a.type === 'real' && a.accountId !== accountId)
    if (!alvo.length) return
    let alive = true
    const paradas: Array<() => void> = []
    const linhas: TeedsSocket[] = []
    for (const a of alvo) {
      fetchTradingSocketUrl(session, a.accountId)
        .then((url) => {
          if (!alive) return
          const linha = new TeedsSocket({ url, renovarUrl: () => fetchTradingSocketUrl(session, a.accountId) })
          linhas.push(linha)
          linha.connect()
          paradas.push(subscribeBalance(linha, (b) => {
            if (!alive) return
            setAccounts((prev) => prev.map((x) => (x.accountId === a.accountId ? { ...x, balance: b.amount } : x)))
          }))
        })
        .catch(() => { /* sem linha agora: a releitura periodica cobre */ })
    }
    return () => {
      alive = false
      paradas.forEach((p) => p())
      linhas.forEach((l) => l.disconnect())
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, accountId, somenteDemo, chaveDasContas])

  /*
    TROCAR DE CONTA NA DERIV (04/11/2026, Tiago: "quando desconecta e clica
    para conectar de novo, ele já usa o último acesso e loga automático... tem
    gente que opera com mais de uma conta"). A Deriv guarda a sessão no site
    dela e ignora os pedidos de "mostre o login de novo" (prompt=login e
    max_age=0 foram testados). Então, depois de um "Desconectar" de propósito,
    o próximo Conectar pergunta: continuar na mesma conta ou entrar com outra.
    Para entrar com outra, a pessoa sai no site da Deriv e volta (EscolherContaDeriv).
  */
  const [escolhaDeConta, setEscolhaDeConta] = useState(false)
  const loginDireto = useRef<() => void>(() => undefined)
  const login = useCallback(() => {
    if (saiuDePropósito()) { setEscolhaDeConta(true); return }
    loginDireto.current()
  }, [])
  const continuarConectando = useCallback(() => {
    esquecerSaida(); setEscolhaDeConta(false); loginDireto.current()
  }, [])
  const fecharEscolhaDeConta = useCallback(() => setEscolhaDeConta(false), [])
  const entrar = useCallback(() => {
    setStatus('entrando')
    const ida = (async () => {
      // App instalado abrindo a frio: a sessão da plataforma ainda pode estar
      // renovando. Sem esperar por ela, o login ia pelo caminho do navegador e,
      // no iPhone, o código voltava para o Safari e se perdia.
      for (let i = 0; i < 25 && emAppInstalado() && !tokenTeedsRef.current; i++) await new Promise((ok) => setTimeout(ok, 200))
      const token = tokenTeedsRef.current
      if (!(emAppInstalado() && token)) {
        if (await startLogin() === 'janela') setLoginNaJanela(true)
        return
      }
      // App instalado: antes de ir à Deriv de novo, o token pode já estar no
      // cofre — o login anterior terminou no Safari e o app não soube.
      if (loginPendente()) {
        const s = await buscarSessaoDoServidor(token).catch(() => null)
        if (s) { setSession(s); setStatus('logado'); return }
      }
      return startLoginPeloServidor(token)
    })()
    ida.catch((e: Error) => {
      setError(e.message)
      setStatus('erro')
    })
  }, [])
  loginDireto.current = entrar
  loginRef.current = entrar

  const logout = useCallback(() => {
    socketRef.current?.disconnect()
    socketRef.current = null
    clearSession()
    setSession(null)
    setAccounts([])
    setChosenAccountId(null)
    setBalance(null)
    setContracts(new Map())
    setStatus('deslogado')
    setError(null)
  }, [])
  /** O "Desconectar" do menu e o "Sair" da plataforma: o próximo Conectar pergunta qual conta. */
  const desconectar = useCallback(() => { marcarSaida(); logout() }, [logout])
  // conectou de novo: a escolha já foi feita
  useEffect(() => { if (session) esquecerSaida() }, [session])

  /*
    O aviso da faixa tem tipo (29/10/2026, revisão): falhas ("não deu para ligar a
    conta", "não deu para recarregar") saíam na faixa VERDE de sucesso e sumiam em
    5 s. Agora 'erro' vai na faixa de erro e fica até a pessoa fechar; só o 'ok' some.
    `setAviso(texto)` continua valendo para quem já chamava (tipo 'ok').
  */
  const [aviso, setAvisoTexto] = useState<string | null>(null)
  const [avisoTipo, setAvisoTipo] = useState<'ok' | 'erro'>('ok')
  const setAviso = useCallback((texto: string | null, tipo: 'ok' | 'erro' = 'ok') => { setAvisoTexto(texto); setAvisoTipo(tipo) }, [])

  const recarregarDemo = useCallback(async () => {
    if (!session || !accountId || !acesso.simulador) return
    const conta = accounts.find((a) => a.accountId === accountId)
    if (conta?.type !== 'demo') {
      setAviso('Só a conta virtual pode ser recarregada.', 'erro')
      return
    }
    try {
      const novo = await resetDemoBalance(session, accountId)
      // a assinatura de saldo pode demorar a empurrar o valor novo:
      // usamos o que a propria resposta devolveu
      setBalance((b) => (b ? { ...b, amount: novo } : { amount: novo, currency: conta.currency, loginId: accountId }))
      setAccounts((lista) => lista.map((a) => (a.accountId === accountId ? { ...a, balance: novo } : a)))
      setAviso(`Saldo virtual recarregado: ${novo.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${conta.currency}.`)
    } catch (e) {
      setAviso(`Não deu para recarregar o saldo virtual: ${traduzirErro((e as Error).message)}`, 'erro')
    }
  }, [session, accountId, accounts, acesso.simulador, setAviso])

  useEffect(() => {
    if (!aviso || avisoTipo !== 'ok') return
    const t = setTimeout(() => setAviso(null), 5000)
    return () => clearTimeout(t)
  }, [aviso, avisoTipo, setAviso])

  const isDemo = account?.type === 'demo'
  const conexaoDaConta = accountId !== null && socketAccountRef.current === accountId

  return {
    status, error, setError, session,
    accounts: permitidas, demonstrationAccounts: permitidas, account, accountId, setAccountId, isDemo, somenteDemo, rotulosTrocados,
    balance: conexaoDaConta ? balance : null, contracts: conexaoDaConta ? [...contracts.values()] : [],
    socket: conexaoDaConta ? socketRef.current : null, connecting, aviso, avisoTipo, setAviso, pulso, conexao,
    comprasRecentes: conexaoDaConta ? comprasRecentes : [],
    login, logout, desconectar, escolhaDeConta, continuarConectando, fecharEscolhaDeConta, recarregarDemo, atualizarContas,
    /** Todas as contas do login da Deriv (inclusive as que a tela não oferece), para filtrar as I.A. deste aparelho. */
    todasAsContas: accounts,
  }
}
