/*
  Financeiro › A receber (08/12/2026, Tiago: "preciso de um lugar no financeiro pra clicar em ok quando um valor
  em específico for pago pela deriv, pela cakto, etc... pra dar baixa nos valores a receber").

  Tudo o que ainda não caiu, sem depender do período do topo: totais (a receber, atrasado, próximos 7 dias), a lista
  agrupada pela origem (a categoria: Markup da Deriv, que a Deriv paga no dia 15 do mês seguinte, Comissão de
  afiliado, Vendas de planos…) e, em cada linha,
  "Dar baixa": data em que caiu, valor que caiu de verdade, conta e comprovante. Valor diferente do previsto fica
  anotado nas observações (e volta se desfizer). Embaixo, os recebidos dos últimos 30 dias, com Desfazer.
*/
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  FinTrancado, dataCurta, diasEntre, hoje, reais, somarDias,
  type DadosFin, type FinApi, type Lancamento, dolares, emDolar, parteEmDolar,
} from '../../core/teeds/financeiro'
import { Icone } from '../Icone'
import { Campo, Janela, NotaDolar, ValorDoLancamento, Vazio, escreverValor, lerValor } from './ui'

// vendas da Cakto entram sozinhas já recebidas: ninguém deu baixa, então não aparecem em "recebidos"
// (o markup da Deriv entra a receber, com o dia 15 do mês seguinte, e a baixa é aqui: 08/12/2026)
const AUTOMATICAS = new Set(['cakto'])
// a anotação que a baixa deixa quando o valor que caiu é diferente do previsto (o Desfazer lê de volta)
const MARCA = /\n?Valor previsto: R\$ ([\d.,]+) \(caiu [^)]*\)\.?/

const receita = (l: Lancamento) => l.tipo === 'receita'

export function AReceber({ api, dados, podeEditar, aoMudar, aoTrancar, aoAbrir, aoNova }: {
  api: FinApi
  dados: DadosFin
  podeEditar: boolean
  aoMudar: (mensagem: string) => void
  aoTrancar: () => void
  aoAbrir: (l: Lancamento) => void
  aoNova: () => void
}) {
  const hojeDia = hoje()
  const [baixa, setBaixa] = useState<Lancamento | null>(null)
  const [desfazendo, setDesfazendo] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  const cat = useMemo(() => new Map(dados.categorias.map((c) => [c.id, c])), [dados.categorias])
  const pro = useMemo(() => new Map(dados.projetos.map((p) => [p.id, p])), [dados.projetos])

  const abertos = useMemo(() => dados.lancamentos.filter((l) => receita(l) && !l.pago_em).sort((a, b) => a.vencimento.localeCompare(b.vencimento)), [dados.lancamentos])
  const total = abertos.reduce((s, l) => s + l.valor, 0)
  const atrasados = abertos.filter((l) => l.vencimento < hojeDia)
  const em7 = abertos.filter((l) => l.vencimento >= hojeDia && l.vencimento <= somarDias(hojeDia, 7))

  // agrupado pela origem (a categoria), o grupo maior primeiro
  const grupos = useMemo(() => {
    const m = new Map<string, { id: string; nome: string; cor: string; itens: Lancamento[]; soma: number }>()
    for (const l of abertos) {
      const c = l.categoria_id ? cat.get(l.categoria_id) : null
      const id = c?.id ?? 'sem'
      const g = m.get(id) ?? { id, nome: c?.nome ?? 'Sem categoria', cor: c?.cor ?? 'var(--muted)', itens: [], soma: 0 }
      g.itens.push(l); g.soma += l.valor
      m.set(id, g)
    }
    return [...m.values()].sort((a, b) => b.soma - a.soma)
  }, [abertos, cat])

  const recentes = useMemo(() => dados.lancamentos
    .filter((l) => receita(l) && l.pago_em && l.pago_em >= somarDias(hojeDia, -30) && !AUTOMATICAS.has(l.origem ?? ''))
    .sort((a, b) => (b.pago_em ?? '').localeCompare(a.pago_em ?? '') || b.atualizado_em.localeCompare(a.atualizado_em))
    .slice(0, 12), [dados.lancamentos, hojeDia])

  const prazo = (l: Lancamento) => {
    const d = diasEntre(hojeDia, l.vencimento)
    return d < 0 ? `Atrasado há ${-d} ${d === -1 ? 'dia' : 'dias'}` : d === 0 ? 'Previsto para hoje' : d === 1 ? 'Previsto para amanhã' : `Previsto para ${dataCurta(l.vencimento)}`
  }
  const projetoDe = (l: Lancamento) => l.projeto_id ? pro.get(l.projeto_id) ?? null : null

  const desfazer = async (l: Lancamento) => {
    setDesfazendo(l.id); setErro(null)
    try {
      const m = l.observacoes?.match(MARCA)
      const previsto = m ? lerValor(m[1]) : null
      const usdPrevisto = m ? m[0].match(/previsto US\$ ([\d.,]+)/)?.[1] : undefined
      await api.atualizarLancamento(l.id, {
        pago_em: null,
        ...(previsto != null ? { valor: previsto, observacoes: l.observacoes!.replace(MARCA, '').trim() || null } : {}),
        ...(usdPrevisto ? { valor_usd: lerValor(usdPrevisto) } : {}),
      })
      aoMudar('Baixa desfeita: voltou para a receber.')
    } catch (x) { if (x instanceof FinTrancado) aoTrancar(); else setErro((x as Error).message) }
    finally { setDesfazendo(null) }
  }

  return <div className="fin-ar">
    <div className="fin-ar-kpis">
      <article className="fin-kpi fin-entra"><span>A receber</span><strong>{reais(total)}</strong><NotaDolar parte={parteEmDolar(abertos)} />
        <small>{abertos.length ? `${abertos.length} ${abertos.length === 1 ? 'valor em aberto' : 'valores em aberto'}` : 'Nada em aberto'}</small></article>
      <article className={`fin-kpi${atrasados.length ? ' alerta' : ''}`}><span>Atrasado</span><strong className={atrasados.length ? 'fin-sai' : ''}>{reais(atrasados.reduce((s, l) => s + l.valor, 0))}</strong>
        <small>{atrasados.length ? `${atrasados.length} ${atrasados.length === 1 ? 'passou' : 'passaram'} da data prevista` : 'Nada atrasado'}</small></article>
      <article className="fin-kpi"><span>Próximos 7 dias</span><strong>{reais(em7.reduce((s, l) => s + l.valor, 0))}</strong>
        <small>{em7.length ? `${em7.length} ${em7.length === 1 ? 'previsto' : 'previstos'} até ${dataCurta(somarDias(hojeDia, 7))}` : 'Nada previsto na semana'}</small></article>
    </div>

    {erro && <p className="fin-alerta erro" role="alert"><Icone nome="info" /><span>{erro}</span></p>}

    <section className="fin-cartao">
      <header><div><span className="fin-rot">Em aberto</span><h3>O que ainda não caiu</h3></div>
        {podeEditar && <button type="button" className="fin-btn pequeno" onClick={aoNova}><Icone nome="mais" />Lançar valor a receber</button>}</header>
      {grupos.length ? <div className="fin-ar-grupos">
        {grupos.map((g) => <div key={g.id} className="fin-ar-grupo" style={{ ['--fin-cor' as string]: g.cor }}>
          <div className="fin-ar-grupo-cab"><span><i className="fin-ponto" />{g.nome}</span><small>{g.itens.length} {g.itens.length === 1 ? 'valor' : 'valores'} · <b>{reais(g.soma)}</b></small></div>
          <ul>
            {g.itens.map((l) => {
              const p = projetoDe(l)
              const atrasado = l.vencimento < hojeDia
              return <li key={l.id} className={atrasado ? 'atrasado' : ''}>
                <button type="button" className="fin-ar-info" onClick={() => aoAbrir(l)} title="Abrir o lançamento">
                  <b>{l.descricao}</b>
                  <small>
                    <span className={atrasado ? 'fin-ar-atraso' : ''}>{prazo(l)}</span>
                    {l.contraparte && <span>{l.contraparte}</span>}
                    {p && <em className="fin-de-projeto" style={{ ['--fin-cor' as string]: p.cor }}>{p.nome}</em>}
                  </small>
                </button>
                <ValorDoLancamento l={l} className="fin-ar-valor fin-entra" />
                {podeEditar && <button type="button" className="fin-btn pequeno primario" onClick={() => setBaixa(l)}><Icone nome="certo" />Dar baixa</button>}
              </li>
            })}
          </ul>
        </div>)}
      </div> : <Vazio icone={<Icone nome="certo" />} titulo="Nada a receber"
        texto={<>Lance como receita, sem marcar recebido, tudo o que você espera receber: o afiliado da Deriv do mês, uma venda da Cakto que ainda não caiu. Quando o dinheiro cair, é aqui que se dá baixa.</>}
        acoes={podeEditar ? <button type="button" className="fin-btn primario" onClick={aoNova}><Icone nome="mais" />Lançar valor a receber</button> : undefined} />}
    </section>

    <section className="fin-cartao">
      <header><div><span className="fin-rot">Últimos 30 dias</span><h3>Recebidos recentemente</h3></div><small>Vendas da Cakto entram já recebidas e não aparecem aqui</small></header>
      {recentes.length ? <ul className="fin-ar-recentes">
        {recentes.map((l) => {
          const m = l.observacoes?.match(MARCA)
          return <li key={l.id}>
            <span className="fin-ar-ok" aria-hidden="true"><Icone nome="certo" /></span>
            <button type="button" className="fin-ar-info" onClick={() => aoAbrir(l)} title="Abrir o lançamento">
              <b>{l.descricao}</b>
              <small><span>Caiu em {dataCurta(l.pago_em!)}</span>{m && <span>Previsto {`R$ ${m[1]}`}</span>}</small>
            </button>
            <ValorDoLancamento l={l} className="fin-ar-valor fin-entra" />
            {podeEditar && <button type="button" className="fin-btn pequeno texto" disabled={desfazendo === l.id} onClick={() => void desfazer(l)}>{desfazendo === l.id ? 'Desfazendo…' : 'Desfazer'}</button>}
          </li>
        })}
      </ul> : <p className="fin-cartao-vazio">Nenhuma baixa nos últimos 30 dias.</p>}
    </section>

    {baixa && <DarBaixa api={api} dados={dados} l={baixa} aoFechar={() => setBaixa(null)} aoTrancar={aoTrancar}
      aoFeito={(msg) => { setBaixa(null); aoMudar(msg) }} />}
  </div>
}

/** A janelinha do "Dar baixa": data, valor que caiu, conta e comprovante, e o OK. */
function DarBaixa({ api, dados, l, aoFechar, aoFeito, aoTrancar }: {
  api: FinApi; dados: DadosFin; l: Lancamento
  aoFechar: () => void; aoFeito: (mensagem: string) => void; aoTrancar: () => void
}) {
  const hojeDia = hoje()
  const contas = dados.contas.filter((c) => c.ativo || c.id === l.conta_id)
  const socio = l.socio_id ? dados.socios.find((s) => s.id === l.socio_id) ?? null : null
  const [dia, setDia] = useState(hojeDia)
  const [valorTxt, setValorTxt] = useState(escreverValor(l.valor))
  // em dólar (markup e afiliado da Deriv): digita os US$ que caíram e a cotação; os R$ saem da conta (17/12/2026)
  const usdPrev = emDolar(l)
  const [usdTxt, setUsdTxt] = useState(usdPrev != null ? escreverValor(usdPrev) : '')
  const [cotTxt, setCotTxt] = useState(usdPrev != null ? (l.valor / usdPrev).toLocaleString('pt-BR', { minimumFractionDigits: 4, maximumFractionDigits: 4 }) : '')
  useEffect(() => {
    if (usdPrev == null) return
    let vivo = true
    void api.cotacao().then((c) => { if (vivo && c) setCotTxt(c.toLocaleString('pt-BR', { minimumFractionDigits: 4, maximumFractionDigits: 4 })) }).catch(() => undefined)
    return () => { vivo = false }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const [conta, setConta] = useState(l.conta_id ?? contas[0]?.id ?? '')
  const [arquivos, setArquivos] = useState<File[]>([])
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const seletor = useRef<HTMLInputElement | null>(null)

  const usd = usdPrev != null ? lerValor(usdTxt) : null
  const cot = usdPrev != null ? Number(cotTxt.replace(/\./g, '').replace(',', '.')) : null
  const valor = usdPrev != null ? (usd != null && cot && cot > 1 ? Math.round(usd * cot * 100) / 100 : null) : lerValor(valorTxt)
  const diferenca = usdPrev != null ? (usd != null ? Math.round((usd - usdPrev) * 100) / 100 : 0) : valor != null ? Math.round((valor - l.valor) * 100) / 100 : 0
  const projeto = l.projeto_id ? dados.projetos.find((p) => p.id === l.projeto_id) ?? null : null

  const confirmar = async () => {
    if (usdPrev != null && (usd == null || usd <= 0)) { setErro('Informe quantos dólares caíram.'); return }
    if (usdPrev != null && (!cot || cot <= 1 || cot >= 50)) { setErro('Informe a cotação do dólar.'); return }
    if (valor == null || valor <= 0) { setErro('Informe o valor que caiu.'); return }
    if (!dia) { setErro('Informe a data em que caiu.'); return }
    if (dia > hojeDia) { setErro('A data em que caiu não pode ser depois de hoje.'); return }
    setSalvando(true); setErro(null)
    try {
      const novos = []
      for (const f of arquivos) novos.push(await api.enviarAnexo(l.id, f))
      const anotacao = usdPrev != null
        ? (diferenca !== 0 || Math.abs(valor - l.valor) >= 0.01 ? `Valor previsto: R$ ${escreverValor(l.valor)} (caiu US$ ${escreverValor(usd)} × R$ ${cotTxt} = R$ ${escreverValor(valor)} em ${dataCurta(dia)}, previsto US$ ${escreverValor(usdPrev)}).` : null)
        : diferenca !== 0 ? `Valor previsto: R$ ${escreverValor(l.valor)} (caiu ${escreverValor(valor)} em ${dataCurta(dia)}).` : null
      const obs = anotacao ? [l.observacoes?.replace(MARCA, '').trim(), anotacao].filter(Boolean).join('\n') : l.observacoes
      await api.atualizarLancamento(l.id, {
        pago_em: dia, valor,
        ...(usdPrev != null ? { valor_usd: usd } : {}),
        ...(socio ? {} : { conta_id: conta || null }),
        observacoes: obs,
        ...(novos.length ? { anexos: [...l.anexos, ...novos] } : {}),
      })
      aoFeito(dia === hojeDia ? 'Baixa feita: recebido hoje.' : `Baixa feita: recebido em ${dataCurta(dia)}.`)
    } catch (x) {
      if (x instanceof FinTrancado) aoTrancar(); else setErro((x as Error).message)
      setSalvando(false)
    }
  }

  return <Janela largura={460} tom="entrada" titulo="Dar baixa" sub={<>{l.descricao}{projeto ? ` · ${projeto.nome}` : ''}</>} aoFechar={aoFechar}
    rodape={<><span className="fin-rodape-espaco" />
      <button type="button" className="fin-btn" onClick={aoFechar} disabled={salvando}>Cancelar</button>
      <button type="button" className="fin-btn primario" onClick={() => void confirmar()} disabled={salvando}><Icone nome="certo" />{salvando ? 'Salvando…' : 'OK, recebido'}</button></>}>
    <form className="fin-form" onSubmit={(e) => { e.preventDefault(); void confirmar() }}>
      <div className="fin-ar-previsto"><span>Previsto</span><b>{usdPrev != null ? <>{dolares(usdPrev)} <small>≈ {reais(l.valor)}</small></> : reais(l.valor)}</b><small>{dataCurta(l.vencimento)}{l.contraparte ? ` · ${l.contraparte}` : ''}</small></div>
      <div className="fin-form-grade">
        <Campo rotulo="Data em que caiu">
          <input type="date" value={dia} max={hojeDia} onChange={(e) => setDia(e.target.value)} />
        </Campo>
        {usdPrev != null ? <>
          <Campo rotulo="Dólares que caíram" dica={diferenca !== 0 ? <>{diferenca > 0 ? 'Caiu' : 'Faltou'} {dolares(Math.abs(diferenca))} {diferenca > 0 ? 'a mais' : ''} do que o previsto. Fica anotado no lançamento.</> : 'Corrija se caiu diferente do previsto.'}>
            <span className="fin-input-valor fin-entra"><em>US$</em><input data-foco inputMode="decimal" value={usdTxt} onChange={(e) => setUsdTxt(e.target.value)} onBlur={() => { if (usd != null) setUsdTxt(escreverValor(usd)) }} aria-label="Dólares que caíram" /></span>
          </Campo>
          <Campo rotulo="Cotação do dólar" dica={valor != null ? <>Em reais: <b>{reais(valor)}</b> (só de referência)</> : 'R$ por US$ 1'}>
            <span className="fin-input-valor"><em>R$</em><input inputMode="decimal" value={cotTxt} onChange={(e) => setCotTxt(e.target.value)} aria-label="Cotação do dólar" /></span>
          </Campo>
        </> : <Campo rotulo="Valor que caiu" dica={diferenca !== 0 && valor != null ? <>{diferenca > 0 ? 'Caiu' : 'Faltou'} {reais(Math.abs(diferenca))} {diferenca > 0 ? 'a mais' : ''} do que o previsto. Fica anotado no lançamento.</> : 'Corrija se caiu diferente do previsto.'}>
          <span className="fin-input-valor fin-entra"><em>R$</em><input data-foco inputMode="decimal" value={valorTxt} onChange={(e) => setValorTxt(e.target.value)} onBlur={() => { if (valor != null) setValorTxt(escreverValor(valor)) }} aria-label="Valor que caiu" /></span>
        </Campo>}
        {socio ? <p className="fin-aviso-mini">Caiu na conta pessoal de {socio.nome}.</p>
          : contas.length > 0 && <Campo rotulo="Conta onde caiu" largo>
            <select value={conta} onChange={(e) => setConta(e.target.value)}>
              {contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </Campo>}
        <div className="fin-campo largo">
          <span className="fin-campo-rot">Comprovante <small>(opcional)</small></span>
          {arquivos.length > 0 && <ul className="fin-ar-arquivos">
            {arquivos.map((f, i) => <li key={`${f.name}-${i}`}><span>{f.name}</span>
              <button type="button" className="fin-btn pequeno texto" onClick={() => setArquivos((a) => a.filter((_, j) => j !== i))}>Tirar</button></li>)}
          </ul>}
          <button type="button" className="fin-btn" onClick={() => seletor.current?.click()}><Icone nome="mais" />Anexar comprovante</button>
          <input ref={seletor} type="file" hidden multiple accept="application/pdf,image/*,.heic,.heif"
            onChange={(e) => { const lista = [...(e.target.files ?? [])].filter((f) => f.size <= 10e6); setArquivos((a) => [...a, ...lista]); e.target.value = '' }} />
        </div>
      </div>
      {erro && <p className="fin-erro" role="alert">{erro}</p>}
      <button type="submit" hidden />
    </form>
  </Janela>
}
