/*
  Seletor de conta com o saldo de cada uma (17/12/2026, Tiago: "quero que mostre o saldo atualizado de cada conta aqui,
  pra gente não se confundir... mudar o estilo dos seletores, pra ter o número ali certinho do saldo, com layout bem
  legalzinho"). Fechado mostra a conta escolhida e o saldo; aberto, a lista de contas em cartões, cada uma com o saldo
  atual em R$ (e em US$ quando a conta mexe com dólar) e, na escolhida, como fica depois deste lançamento.
  Abre na própria janela (sem flutuar), para funcionar igual dentro da gaveta e no celular.
*/
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { dolares, reais, saldosDasContas, type DadosFin } from '../../core/teeds/financeiro'

const TIPO: Record<string, string> = { banco: 'Banco', caixa: 'Caixa', cartao: 'Cartão', plataforma: 'Plataforma', outro: 'Outro' }

export function SeletorConta({ dados, valor, aoMudar, rotulo, efeito = 0, efeitoUsd = 0, incluir, nenhuma = false, largo = true }: {
  dados: DadosFin
  valor: string
  aoMudar: (id: string) => void
  rotulo: string
  /** quanto este lançamento muda a conta escolhida (+ entra, − sai), para mostrar como fica */
  efeito?: number
  efeitoUsd?: number
  /** mostra também esta conta mesmo arquivada (o lançamento que já está nela) */
  incluir?: string | null
  /** oferece "Nenhuma conta" */
  nenhuma?: boolean
  largo?: boolean
}) {
  const id = useId()
  const [aberto, setAberto] = useState(false)
  const caixa = useRef<HTMLDivElement | null>(null)
  const linhas = useMemo(() => saldosDasContas(dados).filter((x) => x.conta.ativo || x.conta.id === valor || x.conta.id === incluir)
    .sort((a, b) => a.conta.ordem - b.conta.ordem || a.conta.nome.localeCompare(b.conta.nome)), [dados, valor, incluir])
  const atual = linhas.find((x) => x.conta.id === valor) ?? null
  // lançamento só em reais numa conta em dólar: o dólar que sai é o valor pela cotação da conta
  const usdDoEfeito = efeitoUsd !== 0 ? efeitoUsd : atual?.cotacao ? efeito / atual.cotacao : 0

  useEffect(() => {
    if (!aberto) return
    const fora = (e: PointerEvent) => { if (!caixa.current?.contains(e.target as Node)) setAberto(false) }
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setAberto(false) } }
    window.addEventListener('pointerdown', fora)
    window.addEventListener('keydown', tecla, true)
    return () => { window.removeEventListener('pointerdown', fora); window.removeEventListener('keydown', tecla, true) }
  }, [aberto])

  const saldoTxt = (x: (typeof linhas)[number]) => x.temUsd
    ? <><b className={x.saldoUsd < 0 ? 'neg' : ''}>{dolares(x.saldoUsd)}</b><small>≈ {reais(x.saldo)}</small></>
    : <><b className={x.saldo < 0 ? 'neg' : ''}>{reais(x.saldo)}</b><small>Saldo atual</small></>

  return <div className={`fin-campo fin-sc${largo ? ' largo' : ''}${aberto ? ' aberto' : ''}`} ref={caixa}>
    <span className="fin-campo-rot" id={`${id}-rot`}>{rotulo}</span>
    <button type="button" className="fin-sc-atual" aria-haspopup="listbox" aria-expanded={aberto} aria-labelledby={`${id}-rot`} onClick={() => setAberto((v) => !v)}>
      {atual ? <>
        <i className="fin-sc-cor" style={{ ['--fin-cor' as string]: atual.conta.cor }} aria-hidden="true" />
        <span className="fin-sc-nome"><b>{atual.conta.nome}</b><small>{TIPO[atual.conta.tipo] ?? 'Conta'}</small></span>
        <span className="fin-sc-saldo">{saldoTxt(atual)}</span>
      </> : <span className="fin-sc-nome"><b>{nenhuma ? 'Nenhuma conta' : 'Escolha a conta'}</b>{nenhuma && <small>Sem conta: não mexe em saldo</small>}</span>}
      <svg className="fin-sc-seta" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
    </button>
    {atual && (efeito !== 0 || efeitoUsd !== 0) && !aberto && <small className="fin-sc-depois">
      Depois deste lançamento: <b className={(atual.temUsd ? atual.saldoUsd + usdDoEfeito : atual.saldo + efeito) < 0 ? 'neg' : ''}>
        {atual.temUsd ? `${dolares(Math.round((atual.saldoUsd + usdDoEfeito) * 100) / 100)} ≈ ${reais(Math.round((atual.saldo + efeito) * 100) / 100)}` : reais(Math.round((atual.saldo + efeito) * 100) / 100)}</b>
    </small>}
    {aberto && <ul className="fin-sc-lista" role="listbox" aria-labelledby={`${id}-rot`}>
      {nenhuma && <li><button type="button" role="option" aria-selected={!valor} className={!valor ? 'on' : ''} onClick={() => { aoMudar(''); setAberto(false) }}>
        <i className="fin-sc-cor vazio" aria-hidden="true" /><span className="fin-sc-nome"><b>Nenhuma conta</b><small>Não mexe em saldo</small></span><span className="fin-sc-saldo" />
        <svg className="fin-sc-ok" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></button></li>}
      {linhas.map((x) => {
        const on = x.conta.id === valor
        return <li key={x.conta.id}>
          <button type="button" role="option" aria-selected={on} className={on ? 'on' : ''} onClick={() => { aoMudar(x.conta.id); setAberto(false) }}>
            <i className="fin-sc-cor" style={{ ['--fin-cor' as string]: x.conta.cor }} aria-hidden="true" />
            <span className="fin-sc-nome"><b>{x.conta.nome}</b><small>{TIPO[x.conta.tipo] ?? 'Conta'}{!x.conta.ativo ? ' · arquivada' : ''}</small></span>
            <span className="fin-sc-saldo">{saldoTxt(x)}</span>
            <svg className="fin-sc-ok" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
          </button>
        </li>
      })}
    </ul>}
  </div>
}
