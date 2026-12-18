/*
  Financeiro › Reembolso (08/12/2026, Tiago: "quando eu clico nessa opção de reembolso, vai aparecer todos os
  lançamentos de coisas que os sócios pagaram do próprio bolso... vou selecionar alguma despesa dessa e vou colocar um
  reembolso integral, parcial, enfim").

  Janela aberta pelo "Reembolso" do Novo lançamento: as despesas pagas do bolso de cada sócio, com o já reembolsado e o
  que falta, filtro por pessoa; escolhida uma, Integral ou Parcial, data, conta de onde saiu e comprovante. Grava uma
  Retirada do sócio ligada à despesa (financeiro.ts, reembolsosDasDespesas).
*/
import { useMemo, useRef, useState } from 'react'
import {
  FinTrancado, ORIGEM_REEMBOLSO, dataCurta, donoDaDespesa, hoje, pessoasDaPartilha, reais, reembolsosDasDespesas,
  type Anexo, type DadosFin, type FinApi,
} from '../../core/teeds/financeiro'
import { Icone } from '../Icone'
import { SeletorConta } from './SeletorConta'
import { Avatar, Campo, Janela, Segmentado, Vazio, escreverValor, lerValor } from './ui'

const idCurto = () => Math.random().toString(36).slice(2, 10)
const novoId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}`.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*$/, '$1-$2-$3-$4-$5'))

const mesDaDespesa = (d: { competencia?: string | null; pago_em: string | null; vencimento: string }) => (d.competencia ?? d.pago_em ?? d.vencimento).slice(0, 7)

export function Reembolso({ api, dados, despesaInicial, aoFechar, aoSalvar, aoTrancar }: {
  api: FinApi
  dados: DadosFin
  /** já abre com esta despesa escolhida (o "Reembolsar" da lista) */
  despesaInicial?: string | null
  aoFechar: () => void
  aoSalvar: (mensagem: string) => void
  aoTrancar: () => void
}) {
  const hojeDia = hoje()
  const todas = useMemo(() => reembolsosDasDespesas(dados), [dados])
  // sócios e parceiros (18/12/2026: o Naor também) que têm despesa paga do bolso
  const gente = useMemo(() => pessoasDaPartilha(dados), [dados])
  const socios = useMemo(() => [...gente.values()].filter((g) => todas.some((x) => donoDaDespesa(x.despesa) === g.quem)).map((g) => ({ id: g.quem, nome: g.nome, cor: g.cor, socio: g.socio })), [gente, todas])
  const nomeDe = (k: string) => gente.get(k)?.nome ?? ''
  const pro = useMemo(() => new Map(dados.projetos.map((p) => [p.id, p])), [dados.projetos])
  const contas = dados.contas.filter((c) => c.ativo)

  const [quem, setQuem] = useState<string>(() => { const x = todas.find((y) => y.despesa.id === despesaInicial); return x ? donoDaDespesa(x.despesa) : '' })
  const [verPagas, setVerPagas] = useState(false)
  // uma ou várias despesas (várias: só integral; 31 anúncios pequenos se reembolsam num clique)
  const [escolhidas, setEscolhidas] = useState<string[]>(despesaInicial ? [despesaInicial] : [])
  const [modo, setModo] = useState<'integral' | 'parcial'>('integral')
  const [valorTxt, setValorTxt] = useState('')
  const [dia, setDia] = useState(hojeDia)
  const [conta, setConta] = useState(contas[0]?.id ?? '')
  const [arquivos, setArquivos] = useState<File[]>([])
  const [obs, setObs] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const seletor = useRef<HTMLInputElement | null>(null)

  const doFiltro = todas.filter((x) => !quem || donoDaDespesa(x.despesa) === quem)
  const pendentes = doFiltro.filter((x) => x.falta > 0)
  const pagas = doFiltro.filter((x) => x.falta <= 0)
  const totalFalta = pendentes.reduce((s, x) => s + x.falta, 0)
  const itens = todas.filter((x) => escolhidas.includes(x.despesa.id) && x.falta > 0)
  const item = itens.length === 1 ? itens[0] : null
  const varias = itens.length > 1
  const totalEscolhido = Math.round(itens.reduce((t, x) => t + x.falta, 0) * 100) / 100
  const sociosDosItens = [...new Set(itens.map((x) => donoDaDespesa(x.despesa)))]
  const socio = sociosDosItens.length === 1 ? socios.find((s) => s.id === sociosDosItens[0]) ?? null : null
  const valor = varias || modo === 'integral' ? (itens.length ? totalEscolhido : null) : lerValor(valorTxt)

  const escolher = (id: string) => {
    setEscolhidas((l) => l.includes(id) ? l.filter((x) => x !== id) : [...l, id])
    setModo('integral'); setValorTxt(''); setErro(null)
  }
  const todasMarcadas = pendentes.length > 0 && pendentes.every((x) => escolhidas.includes(x.despesa.id))
  const marcarTodas = () => setEscolhidas(todasMarcadas ? [] : pendentes.map((x) => x.despesa.id))

  const salvar = async () => {
    if (!itens.length) { setErro('Escolha a despesa que vai ser reembolsada.'); return }
    if (valor == null || valor <= 0) { setErro('Informe quanto vai ser reembolsado.'); return }
    if (item && valor > item.falta + 0.001) { setErro(`Falta reembolsar só ${reais(item.falta)} desta despesa.`); return }
    if (!dia) { setErro('Informe a data do reembolso.'); return }
    setSalvando(true); setErro(null)
    try {
      // um reembolso por despesa (cada um ligado à sua), todos com a mesma data, conta e comprovante
      const ids = itens.map(() => novoId())
      const anexos: Anexo[] = []
      for (const f of arquivos) anexos.push(await api.enviarAnexo(ids[0], f))
      await api.salvarLancamentos(itens.map((x, i) => {
        const chave = donoDaDespesa(x.despesa), dono = { nome: nomeDe(chave) }
        const quanto = item ? valor : x.falta
        const parcial = quanto < x.falta - 0.001 || x.reembolsado > 0
        return {
          id: ids[i], marca: api.marca, tipo: 'retirada' as const,
          descricao: `Reembolso${parcial ? ' parcial' : ''}: ${x.despesa.descricao}`.slice(0, 150),
          valor: quanto, vencimento: dia, pago_em: dia,
          // reembolso de parceiro: socio_id vazio e pago_por = código dele (entra no "Já tirou" do cartão dele)
          categoria_id: null, conta_id: conta || null, socio_id: x.despesa.socio_id ?? null, projeto_id: x.despesa.projeto_id,
          contraparte: dono.nome, forma: null,
          observacoes: [`Reembolso da despesa de ${dataCurta(x.despesa.pago_em!)} (${reais(x.despesa.valor)}) paga por ${dono.nome}.`, varias ? `Junto com mais ${itens.length - 1} (${reais(totalEscolhido)} no total).` : '', obs.trim()].filter(Boolean).join('\n'),
          grupo: null, parcela: null, parcelas: null, pago_fora: false, pago_por: x.despesa.socio_id ? null : x.despesa.pago_por, anexos: i === 0 ? anexos : [],
          origem: ORIGEM_REEMBOLSO, origem_id: `${x.despesa.id}:${idCurto()}`,
          // 18/12/2026: o reembolso conta no acerto do mês da despesa que ele devolve (pagou em novembro, devolvido em
          // dezembro: os dois ficam no fechamento de novembro e se anulam)
          competencia: mesDaDespesa(x.despesa) < dia.slice(0, 7) ? `${mesDaDespesa(x.despesa)}-01` : null,
        }
      }))
      if (varias) { aoSalvar(`${itens.length} despesas reembolsadas: ${reais(totalEscolhido)}.`); return }
      const sobra = Math.round((item!.falta - valor) * 100) / 100
      aoSalvar(sobra > 0 ? `Reembolso de ${reais(valor)} lançado. Faltam ${reais(sobra)} desta despesa.` : `Reembolso de ${reais(valor)} lançado. Despesa reembolsada.`)
    } catch (x) {
      if (x instanceof FinTrancado) aoTrancar(); else setErro((x as Error).message)
      setSalvando(false)
    }
  }

  const linha = (x: (typeof todas)[number], escolhivel: boolean) => {
    const p = x.despesa.projeto_id ? pro.get(x.despesa.projeto_id) : null
    const s = { nome: nomeDe(donoDaDespesa(x.despesa)) }
    const on = escolhidas.includes(x.despesa.id)
    return <li key={x.despesa.id}>
      <button type="button" className={`fin-rb-item${on ? ' on' : ''}`} disabled={!escolhivel} aria-pressed={on} onClick={() => escolher(x.despesa.id)}>
        <span className="fin-rb-marca" aria-hidden="true">{on ? <Icone nome="certo" /> : null}</span>
        <span className="fin-rb-info">
          <b>{x.despesa.descricao}</b>
          <small>
            <span>{dataCurta(x.despesa.pago_em!)}</span>
            {s.nome && <span>Pago por {s.nome.split(' ')[0]}</span>}
            {p ? <em className="fin-de-projeto" style={{ ['--fin-cor' as string]: p.cor }}>{p.nome}</em> : <span>Custo geral</span>}
          </small>
        </span>
        <span className="fin-rb-valores">
          <b>{x.falta > 0 ? reais(x.falta) : 'Reembolsada'}</b>
          <small>{x.reembolsado > 0 ? `${reais(x.reembolsado)} de ${reais(x.despesa.valor)} já reembolsado` : `de ${reais(x.despesa.valor)}`}</small>
        </span>
      </button>
    </li>
  }

  return <Janela largura={640} tom="socio" titulo="Reembolso" sub="Devolver a um sócio ou parceiro o que ele pagou do próprio bolso." aoFechar={aoFechar}
    rodape={<><span className="fin-rodape-espaco" />
      <button type="button" className="fin-btn" onClick={aoFechar} disabled={salvando}>Cancelar</button>
      <button type="button" className="fin-btn primario" onClick={() => void salvar()} disabled={salvando || !itens.length}>{salvando ? 'Salvando…' : valor ? `Reembolsar ${reais(valor)}` : 'Reembolsar'}</button></>}>
    <form className="fin-form fin-rb" onSubmit={(e) => { e.preventDefault(); void salvar() }}>
      {socios.length > 1 && <div className="fin-rb-pessoas" role="radiogroup" aria-label="De quem">
        <button type="button" role="radio" aria-checked={!quem} className={!quem ? 'on' : ''} onClick={() => setQuem('')}>Todos</button>
        {socios.map((s) => {
          const f = todas.filter((x) => donoDaDespesa(x.despesa) === s.id).reduce((t, x) => t + x.falta, 0)
          return <button key={s.id} type="button" role="radio" aria-checked={quem === s.id} className={quem === s.id ? 'on' : ''} onClick={() => setQuem(s.id)}>
            <Avatar nome={s.nome} cor={s.cor} tamanho={22} /><span>{s.nome.split(' ')[0]}</span><small>{reais(f)}</small></button>
        })}
      </div>}

      <div className="fin-rb-total"><span>Falta reembolsar{quem ? ` a ${nomeDe(quem).split(' ')[0]}` : ''}</span><b>{reais(totalFalta)}</b>
        <small>{pendentes.length} {pendentes.length === 1 ? 'despesa' : 'despesas'}</small>
        {pendentes.length > 1 && <button type="button" className="fin-link" onClick={marcarTodas}>{todasMarcadas ? 'Desmarcar todas' : 'Marcar todas'}</button>}</div>

      {pendentes.length ? <ul className="fin-rb-lista" aria-label="Despesas a reembolsar">{pendentes.map((x) => linha(x, true))}</ul>
        : <Vazio icone={<Icone nome="certo" />} titulo="Nada a reembolsar" texto={todas.length ? 'Tudo o que sócios e parceiros pagaram do próprio bolso já foi reembolsado.' : 'Quando um sócio ou parceiro pagar uma despesa do próprio bolso (Fonte pagadora = ele), ela aparece aqui para reembolsar.'} />}

      {pagas.length > 0 && <>
        <button type="button" className="fin-link fin-rb-ver" onClick={() => setVerPagas((v) => !v)}>{verPagas ? 'Esconder' : 'Ver'} as já reembolsadas ({pagas.length})</button>
        {verPagas && <ul className="fin-rb-lista apagada">{pagas.map((x) => linha(x, false))}</ul>}
      </>}

      {itens.length > 0 && <div className="fin-rb-detalhe">
        {item ? <Segmentado rotulo="Quanto" valor={modo} aoMudar={setModo} opcoes={[
          { id: 'integral', nome: <>Integral <small>{reais(item.falta)}</small></> },
          { id: 'parcial', nome: 'Parcial' },
        ]} /> : <p className="fin-rb-varias"><b>{itens.length} despesas escolhidas</b><span>Integral: {reais(totalEscolhido)}</span><small>Para reembolsar só uma parte, escolha uma despesa de cada vez.</small></p>}
        <div className="fin-form-grade">
          {item && modo === 'parcial' && <Campo rotulo="Valor do reembolso" dica={valor != null && valor > 0 && valor < item.falta ? `Depois deste, faltam ${reais(Math.round((item.falta - valor) * 100) / 100)}.` : `Até ${reais(item.falta)}.`}>
            <span className="fin-input-valor fin-sai"><em>R$</em><input data-foco inputMode="decimal" placeholder="0,00" value={valorTxt}
              onChange={(e) => setValorTxt(e.target.value)} onBlur={() => { const v = lerValor(valorTxt); setValorTxt(escreverValor(v)) }} aria-label="Valor do reembolso" /></span>
          </Campo>}
          <Campo rotulo="Data do reembolso"><input type="date" value={dia} onChange={(e) => setDia(e.target.value)} /></Campo>
          {contas.length > 0 && <SeletorConta dados={dados} valor={conta} aoMudar={setConta} rotulo="Saiu da conta" efeito={valor ? -valor : 0} />}
          <Campo rotulo="Observações" largo><input value={obs} onChange={(e) => setObs(e.target.value)} maxLength={300} placeholder="Opcional. Ex.: Pix para o Tiago" /></Campo>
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
        <p className="fin-aviso-mini">No acerto, entra como dinheiro que {socio?.nome.split(' ')[0] ?? 'cada um'} já recebeu de volta. Não é despesa nem muda o lucro.</p>
      </div>}
      {erro && <p className="fin-erro" role="alert">{erro}</p>}
      <button type="submit" hidden />
    </form>
  </Janela>
}
