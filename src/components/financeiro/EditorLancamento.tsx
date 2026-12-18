/*
  Lançar ou editar: despesa, receita, aporte ou retirada de sócio. Num lançamento novo dá para repetir
  todo mês ou parcelar. Comprovantes (PDF ou imagem, até 10 MB) sobem junto.
*/
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  FORMAS, ROTULO_TIPO, dataCurta, ehEntrada, ehOperacional, fonteDe, fontesPagadoras, hoje, partesDe, pessoasDaPartilha, reais, regraDoPagamento, somarMeses,
  type Anexo, type DadosFin, type FinApi, type Lancamento, type NovoLancamento, type TipoLancamento,
} from '../../core/teeds/financeiro'
import { Campo, Interruptor, Janela, Segmentado, escreverValor, lerValor } from './ui'
import { Comprovantes, type ItemComprovante } from './Comprovantes'
import { SeletorConta } from './SeletorConta'

export interface Rascunho { tipo?: TipoLancamento; /** abre como ainda não pago/recebido ("Lançar valor a receber") */ emAberto?: boolean; socio_id?: string | null; valor?: number; descricao?: string; projeto_id?: string | null; pago_por?: string | null }
type Repeticao = 'nao' | 'mensal' | 'parcelado'

const novoId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}`.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*$/, '$1-$2-$3-$4-$5'))

export function EditorLancamento({ api, dados, lancamento, rascunho, podeEditar, limitado = false, aoFechar, aoSalvar, aoReembolso, nomeDoCaixa = 'Caixa da plataforma' }: {
  api: FinApi; dados: DadosFin
  /** "Caixa da GlobalFly": o nome do caixa na lista de fontes pagadoras */
  nomeDoCaixa?: string
  /** Editando um que já existe. */
  lancamento?: Lancamento | null
  /** Lançamento novo com alguns campos já escolhidos (Registrar retirada, Nova receita…). */
  rascunho?: Rascunho
  podeEditar: boolean
  /** parceiro que vê só o projeto dele (30/11/2026): lança só despesa do projeto, paga por ele, e mexe só no que ele lançou */
  limitado?: boolean
  aoFechar: () => void
  aoSalvar: (mensagem: string) => void
  /** "Reembolso" no seletor do lançamento novo (08/12/2026): troca para a janela de reembolso */
  aoReembolso?: () => void
}) {
  const l = lancamento
  const [tipo, setTipo] = useState<TipoLancamento>(l?.tipo ?? (limitado ? 'despesa' : rascunho?.tipo) ?? 'despesa')
  const [valorTxt, setValorTxt] = useState(escreverValor(l?.valor ?? rascunho?.valor ?? null))
  const [descricao, setDescricao] = useState(l?.descricao ?? rascunho?.descricao ?? '')
  const [vencimento, setVencimento] = useState(l?.vencimento ?? hoje())
  const [pago, setPago] = useState(l ? !!l.pago_em : !rascunho?.emAberto)
  const [pagoEm, setPagoEm] = useState(l?.pago_em ?? hoje())
  const [categoria, setCategoria] = useState(l?.categoria_id ?? '')
  const [projeto, setProjeto] = useState(l?.projeto_id ?? rascunho?.projeto_id ?? (limitado ? dados.projetos.find((p) => p.ativo)?.id ?? '' : ''))
  const contasAtivas = dados.contas.filter((c) => c.ativo || c.id === l?.conta_id)
  const [conta, setConta] = useState(l?.conta_id ?? contasAtivas[0]?.id ?? '')
  const [socio, setSocio] = useState<string>(l?.socio_id ?? rascunho?.socio_id ?? '')
  // 18/12/2026: aporte/retirada de parceiro que não é sócio (o Naor): socio_id vazio e pago_por = código dele
  const [parceiro, setParceiro] = useState<string>((l && (l.tipo === 'aporte' || l.tipo === 'retirada') ? l.pago_por : !l && (rascunho?.tipo === 'aporte' || rascunho?.tipo === 'retirada') ? rascunho?.pago_por : '') ?? '')
  const parceirosDoAcerto = useMemo(() => [...pessoasDaPartilha(dados).values()].filter((x) => !x.socio).map((x) => ({ codigo: x.quem.slice(2), nome: x.nome, cor: x.cor })), [dados])
  // fonte pagadora da despesa: 'caixa', 's:<sócio>' ou 'p:<parceiro>' (as regras estão em regraDoPagamento)
  const [fonte, setFonte] = useState(l && l.tipo === 'despesa' ? fonteDe(l) : 'caixa')
  // devolução: o parceiro que devolveu
  const [devolveu, setDevolveu] = useState(l?.pago_por ?? rascunho?.pago_por ?? '')
  const [contraparte, setContraparte] = useState(l?.contraparte ?? '')
  const [forma, setForma] = useState(l?.forma ?? '')
  const [obs, setObs] = useState(l?.observacoes ?? '')
  // quanto foi em dólar (markup e afiliado da Deriv): vira o destaque na tela, o R$ fica de referência (17/12/2026)
  const [usdTxt, setUsdTxt] = useState(l?.valor_usd != null ? escreverValor(l.valor_usd) : '')
  const [competencia, setCompetencia] = useState(l?.competencia ? l.competencia.slice(0, 7) : '')
  const [repeticao, setRepeticao] = useState<Repeticao>('nao')
  const [vezes, setVezes] = useState(12)
  const [anexos, setAnexos] = useState<Anexo[]>(l?.anexos ?? [])
  const [novos, setNovos] = useState<File[]>([])
  const [removidos, setRemovidos] = useState<Anexo[]>([])
  const [alcance, setAlcance] = useState<'este' | 'proximos'>('este')
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [confirmarApagar, setConfirmarApagar] = useState(false)
  const arquivo = useRef<HTMLInputElement | null>(null)
  const idNovo = useRef(novoId())

  const novo = !l
  const valor = lerValor(valorTxt)
  /** Lançamento novo já pago: a data que vale é a do pagamento (o vencimento fica igual). */
  const base = novo && pago ? pagoEm : vencimento
  const entrada = ehEntrada(tipo)
  const operacional = ehOperacional(tipo)
  const sociosAtivos = dados.socios.filter((s) => s.ativo || s.id === socio)
  const categorias = dados.categorias.filter((c) => c.tipo === (entrada ? 'entrada' : 'saida') && (c.ativo || c.id === categoria))
  const fontes = useMemo(() => fontesPagadoras(dados, nomeDoCaixa), [dados, nomeDoCaixa])
  // o parceiro limitado só mexe no que ele mesmo lançou; no que ele lança, quem pagou é sempre ele (o parceiro do projeto)
  const daEquipe = limitado && !!l && l.criado_por !== api.meuId
  const fixo = limitado && !daEquipe
  const parceiroDoProjetoEscolhido = dados.projetos.find((x) => x.id === projeto)?.parceiro ?? null
  const fonteUsada = fixo ? (parceiroDoProjetoEscolhido ? `p:${parceiroDoProjetoEscolhido}` : 'caixa') : fonte
  const regra = regraDoPagamento(dados, fonteUsada, projeto || null)
  const nomeDaFonte = fixo ? dados.projetos.find((x) => x.id === projeto)?.responsavel ?? 'Você'
    : fontes.find((f) => f.id === fonteUsada)?.nome ?? (fonteUsada === 'caixa' ? nomeDoCaixa : 'Equipe da plataforma')
  const parceirosQueDevolvem = fontes.filter((f) => f.tipo === 'parceiro')
  // despesa: quem pagou decide; receita: sócio = caiu na conta pessoal
  const noBolso = tipo === 'despesa' ? regra.efeito === 'plataforma-devolve' : tipo === 'receita' && !!socio
  const fora = tipo === 'despesa' ? regra.pago_fora : tipo === 'devolucao'
  const contrapartes = useMemo(() => [...new Set(dados.lancamentos.map((x) => x.contraparte).filter((x): x is string => !!x))].sort().slice(0, 300), [dados.lancamentos])
  const doGrupo = l?.grupo ? dados.lancamentos.filter((x) => x.grupo === l.grupo && x.vencimento >= l.vencimento) : []

  const trocarTipo = (t: TipoLancamento) => {
    setTipo(t)
    if (ehEntrada(t) !== entrada) setCategoria('')
    if (!ehOperacional(t) && !socio && !parceiro && sociosAtivos[0]) setSocio(sociosAtivos[0].id)
    if (ehOperacional(t) && !ehOperacional(tipo)) setSocio('')
    if (t !== 'aporte' && t !== 'retirada' && parceiro) { setParceiro(''); if (!ehOperacional(t) && sociosAtivos[0]) setSocio(sociosAtivos[0].id) }
  }

  // o que a repetição vai criar, para a pessoa ver antes de salvar
  const serie = useMemo(() => {
    if (!novo || repeticao === 'nao' || !valor) return null
    const n = Math.max(2, Math.min(60, vezes))
    const parcela = repeticao === 'parcelado' ? Math.floor(valor / n * 100) / 100 : valor
    const ultima = repeticao === 'parcelado' ? Math.round((valor - parcela * (n - 1)) * 100) / 100 : valor
    return { n, parcela, ultima, fim: somarMeses(base, n - 1) }
  }, [novo, repeticao, valor, vezes, base])

  const parceiroNoAcerto = (tipo === 'aporte' || tipo === 'retirada') && !!parceiro
  const partesDoParceiro = (codigo: string) => dados.projetos.filter((x) => x.ativo).flatMap((pr) => {
    const pct = partesDe(dados, pr.id).find((x) => x.quem === `p:${codigo}`)?.percentual
    return pct ? [`${pct.toLocaleString('pt-BR')}% do ${pr.nome}`] : []
  }).join(' · ')

  const validar = (): string | null => {
    if (!valor || valor <= 0) return 'Informe o valor.'
    if (!descricao.trim()) return 'Escreva uma descrição.'
    if (!base) return 'Informe a data.'
    if (pago && !pagoEm) return 'Informe a data do pagamento.'
    if (!operacional && !socio && !(parceiro && (tipo === 'aporte' || tipo === 'retirada'))) return tipo === 'aporte' || tipo === 'retirada' ? 'Escolha quem.' : 'Escolha o sócio.'
    if (tipo === 'devolucao' && !devolveu) return 'Escolha quem devolveu.'
    if (fixo && !parceiroDoProjetoEscolhido) return 'Escolha o projeto.'
    return null
  }

  const salvar = async () => {
    const e = validar(); if (e) { setErro(e); return }
    setSalvando(true); setErro(null)
    try {
      const id = l?.id ?? idNovo.current
      const enviados: Anexo[] = []
      for (const f of novos) enviados.push(await api.enviarAnexo(id, f))
      const todosAnexos = [...anexos, ...enviados]
      const comum = {
        tipo, descricao: descricao.trim(),
        categoria_id: operacional ? categoria || null : null,
        projeto_id: projeto || null,
        conta_id: noBolso || fora ? null : conta || null,
        socio_id: tipo === 'despesa' ? regra.socio_id : parceiroNoAcerto ? null : socio || null,
        pago_fora: fora,
        pago_por: tipo === 'despesa' ? regra.pago_por : tipo === 'devolucao' ? devolveu || null : parceiroNoAcerto ? parceiro : null,
        contraparte: contraparte.trim() || null, forma: forma || null, observacoes: obs.trim() || null,
        valor_usd: usdTxt.trim() ? lerValor(usdTxt) : null,
        competencia: tipo !== 'devolucao' && competencia ? `${competencia}-01` : null,
      }
      if (l) {
        const campos: Partial<NovoLancamento> = { ...comum, valor: valor!, vencimento: base, pago_em: pago ? pagoEm : null, anexos: todosAnexos }
        await api.atualizarLancamento(l.id, campos)
        // "este e os próximos": copia o que não é data, valor de parcela nem pagamento
        if (alcance === 'proximos' && l.grupo && doGrupo.length > 1) {
          // parcelado: cada parcela tem o próprio valor e o "(3/12)" na descrição, então esses dois ficam
          const { valor: _v, pago_em: _p, anexos: _a, vencimento: _d, descricao: _t, ...resto } = campos
          void _v; void _p; void _a; void _d; void _t
          await api.atualizarGrupo(l.grupo, l.vencimento, l.parcelas ? resto : { ...resto, descricao: descricao.trim(), valor: valor! })
        }
        for (const a of removidos) await api.apagarAnexo(a).catch(() => undefined)
        aoSalvar('Lançamento atualizado.')
      } else if (serie) {
        const grupo = novoId()
        const lista: NovoLancamento[] = Array.from({ length: serie.n }, (_, i) => {
          const dia = somarMeses(base, i)
          return {
            ...comum, id: i === 0 ? id : novoId(), marca: api.marca, valor: i === serie.n - 1 ? serie.ultima : serie.parcela,
            descricao: repeticao === 'parcelado' ? `${descricao.trim()} (${i + 1}/${serie.n})` : descricao.trim(),
            vencimento: dia, pago_em: i === 0 && pago ? pagoEm : null, anexos: i === 0 ? todosAnexos : [],
            grupo, parcela: i + 1, parcelas: repeticao === 'parcelado' ? serie.n : null, origem: null, origem_id: null,
          }
        })
        // todas as linhas com os mesmos campos (o banco recusa um lote misturado)
        await api.salvarLancamentos(lista)
        aoSalvar(`${serie.n} lançamentos criados.`)
      } else {
        await api.salvarLancamentos([{ ...comum, id, marca: api.marca, valor: valor!, vencimento: base, pago_em: pago ? pagoEm : null, anexos: todosAnexos, grupo: null, parcela: null, parcelas: null, origem: null, origem_id: null }])
        aoSalvar(`${ROTULO_TIPO[tipo]} lançada.`)
      }
    } catch (x) { setErro((x as Error).message) } finally { setSalvando(false) }
  }

  const apagar = async () => {
    if (!l) return
    setSalvando(true); setErro(null)
    try {
      const ids = alcance === 'proximos' && doGrupo.length > 1 ? doGrupo.map((x) => x.id) : [l.id]
      const todos = dados.lancamentos.filter((x) => ids.includes(x.id))
      await api.apagarLancamentos(ids)
      for (const x of todos) for (const a of x.anexos) await api.apagarAnexo(a).catch(() => undefined)
      aoSalvar(ids.length > 1 ? `${ids.length} lançamentos apagados.` : 'Lançamento apagado.')
    } catch (x) { setErro((x as Error).message); setSalvando(false) }
  }

  // links assinados valem 5 min: guarda por 4 e pede outro depois
  const links = useRef(new Map<string, { url: string; em: number }>())
  const linkDe = async (a: Anexo) => {
    const g = links.current.get(a.path)
    if (g && Date.now() - g.em < 240_000) return g.url
    const url = await api.linkDoAnexo(a)
    links.current.set(a.path, { url, em: Date.now() })
    return url
  }
  const locais = useMemo(() => novos.map((f) => URL.createObjectURL(f)), [novos])
  useEffect(() => () => locais.forEach((u) => URL.revokeObjectURL(u)), [locais])
  const itensDosComprovantes: ItemComprovante[] = [
    ...anexos.map((a) => ({ chave: a.path, nome: a.nome, tipo: a.tipo, tamanho: a.tamanho, novo: false, url: () => linkDe(a) })),
    ...novos.map((f, i) => ({ chave: `novo:${i}:${f.name}:${f.size}:${f.lastModified}`, nome: f.name, tipo: f.type, tamanho: f.size, novo: true, url: async () => locais[i] })),
  ]
  const tirarComprovante = (chave: string) => {
    const a = anexos.find((x) => x.path === chave)
    if (a) { setAnexos((x) => x.filter((y) => y !== a)); setRemovidos((x) => [...x, a]); return }
    const i = itensDosComprovantes.findIndex((x) => x.chave === chave) - anexos.length
    if (i >= 0) setNovos((x) => x.filter((_, j) => j !== i))
  }
  const escolherArquivos = (fs: FileList | null) => {
    if (!fs) return
    const ok: File[] = []
    for (const f of Array.from(fs)) {
      if (f.size > 10 * 1024 * 1024) { setErro(`"${f.name}" passa de 10 MB.`); continue }
      ok.push(f)
    }
    setNovos((n) => [...n, ...ok])
  }

  const tom = !operacional ? 'socio' : entrada ? 'entrada' : 'saida'
  const titulo = novo ? (tipo === 'despesa' ? 'Nova despesa' : tipo === 'receita' ? 'Nova receita' : tipo === 'aporte' ? 'Novo aporte de sócio' : tipo === 'devolucao' ? 'Nova devolução de parceiro' : 'Nova retirada de sócio') : 'Editar lançamento'
  const v = valor ? reais(valor) : 'o valor'
  const nomeDoProjeto = projeto ? dados.projetos.find((x) => x.id === projeto)?.nome ?? null : null
  const efeito = tipo !== 'despesa' ? null
    : regra.efeito === 'caixa' ? <>Sai do caixa da plataforma, pela conta escolhida abaixo.</>
    : <>{nomeDoProjeto ? <>O <b>{nomeDoProjeto}</b></> : <>A plataforma</>} devolve <b>{v}</b> a <b>{nomeDaFonte}</b> antes de dividir o lucro. Entra nas despesas{nomeDoProjeto ? ' do projeto' : ''}, sem mexer no saldo das contas.</>
  const somenteLeitura = !podeEditar || daEquipe

  return (
    <Janela titulo={titulo} tom={tom} aoFechar={aoFechar}
      sub={l ? `${ROTULO_TIPO[l.tipo]}${l.parcelas ? ` · parcela ${l.parcela} de ${l.parcelas}` : l.grupo ? ' · repete todo mês' : ''}` : 'Preencha o que souber; o resto dá para completar depois.'}
      rodape={somenteLeitura ? <button type="button" className="fin-btn" onClick={aoFechar}>Fechar</button> : confirmarApagar
        ? <><span className="fin-rodape-pergunta">{alcance === 'proximos' && doGrupo.length > 1 ? `Apagar ${doGrupo.length} lançamentos?` : 'Apagar este lançamento?'} Não dá para desfazer.</span>
          <button type="button" className="fin-btn" onClick={() => setConfirmarApagar(false)} disabled={salvando}>Voltar</button>
          <button type="button" className="fin-btn perigo" onClick={() => void apagar()} disabled={salvando}>{salvando ? 'Apagando…' : 'Apagar'}</button></>
        : <>{l && <button type="button" className="fin-btn texto perigo" onClick={() => setConfirmarApagar(true)} disabled={salvando}>Apagar</button>}
          <span className="fin-rodape-espaco" />
          <button type="button" className="fin-btn" onClick={aoFechar} disabled={salvando}>Cancelar</button>
          <button type="button" className="fin-btn primario" onClick={() => void salvar()} disabled={salvando}>{salvando ? 'Salvando…' : serie ? `Criar ${serie.n} lançamentos` : 'Salvar'}</button></>}>
      <fieldset className="fin-form" disabled={somenteLeitura || salvando}>
        {daEquipe && <p className="fin-aviso-mini fin-aviso-equipe">Este lançamento foi feito pela equipe da plataforma. Só quem lançou pode mudar.</p>}
        {!limitado && <Segmentado<TipoLancamento | 'reembolso'> rotulo="Tipo" className={`fin-seg-tipo${novo && aoReembolso ? ' com-reembolso' : ''}`} valor={tipo} aoMudar={(t) => { if (t === 'reembolso') aoReembolso?.(); else trocarTipo(t) }} opcoes={[
          { id: 'despesa', nome: 'Despesa', tom: 'saida' }, { id: 'receita', nome: 'Receita', tom: 'entrada' },
          { id: 'retirada', nome: 'Retirada', tom: 'socio', dica: 'Dinheiro que um sócio tirou do projeto' }, { id: 'aporte', nome: 'Aporte', tom: 'socio', dica: 'Dinheiro que um sócio colocou no projeto' },
          ...(tipo === 'devolucao' ? [{ id: 'devolucao' as TipoLancamento, nome: 'Devolução', tom: 'socio', dica: 'Um parceiro devolveu a um sócio o que o sócio pagou pelo projeto dele' }] : []),
          ...(novo && aoReembolso ? [{ id: 'reembolso' as const, nome: 'Reembolso', tom: 'socio', dica: 'Devolver a um sócio o que ele pagou do próprio bolso' }] : []),
        ]} />}

        <div className="fin-form-grade">
          <Campo rotulo="Valor" className="fin-campo-valor">
            <span className={`fin-input-valor ${entrada ? 'fin-entra' : 'fin-sai'}`}><em>R$</em>
              <input data-foco inputMode="decimal" placeholder="0,00" value={valorTxt} onChange={(e) => setValorTxt(e.target.value)}
                onBlur={() => { const v = lerValor(valorTxt); setValorTxt(escreverValor(v)) }} aria-label="Valor em reais" /></span>
          </Campo>
          <Campo rotulo="Descrição" largo>
            <input value={descricao} onChange={(e) => setDescricao(e.target.value)} maxLength={150}
              placeholder={tipo === 'despesa' ? 'Ex.: Anúncios do Facebook' : tipo === 'receita' ? 'Ex.: Markup de novembro' : tipo === 'aporte' ? 'Ex.: Aporte para os anúncios' : 'Ex.: Distribuição de lucro de outubro'} />
          </Campo>

          <div className="fin-campo fin-campo-pago">
            <span className="fin-campo-rot">Situação</span>
            <Interruptor ligado={pago} aoMudar={(v) => { setPago(v); if (v && !pagoEm) setPagoEm(hoje()); if (!v && novo && pagoEm) setVencimento(pagoEm) }}
              rotulo={pago ? (entrada ? 'Já recebido' : 'Já pago') : (entrada ? 'A receber' : 'A pagar')} />
          </div>
          {pago
            ? <Campo rotulo={entrada ? 'Recebido em' : 'Pago em'}><input type="date" value={pagoEm} onChange={(e) => setPagoEm(e.target.value)} required /></Campo>
            : <Campo rotulo={entrada ? 'Data para receber' : 'Vencimento'}><input type="date" value={vencimento} onChange={(e) => setVencimento(e.target.value)} required /></Campo>}
          {/* editando um que já foi pago: o vencimento original continua à vista */}
          {pago && !novo && <Campo rotulo="Vencimento"><input type="date" value={vencimento} onChange={(e) => setVencimento(e.target.value)} required /></Campo>}

          {operacional && <Campo rotulo="Categoria">
            <select value={categoria} onChange={(e) => setCategoria(e.target.value)}>
              <option value="">Sem categoria</option>
              {categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </Campo>}
          {tipo !== 'devolucao' && <Campo rotulo="Projeto">
            <select value={projeto} onChange={(e) => setProjeto(e.target.value)}>
              {!limitado && <option value="">Custo geral (sem projeto)</option>}
              {dados.projetos.filter((p) => p.ativo || p.id === projeto).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </select>
          </Campo>}
          <Campo rotulo="Forma de pagamento" largo={((pago && !novo ? 1 : 0) + (operacional ? 1 : 0) + (tipo === 'devolucao' ? 0 : 1)) % 2 === 0}>
            <select value={forma} onChange={(e) => setForma(e.target.value)}>
              <option value="">Não informada</option>
              {FORMAS.map((f) => <option key={f} value={f}>{f}</option>)}
              {forma && !(FORMAS as readonly string[]).includes(forma) && <option value={forma}>{forma}</option>}
            </select>
          </Campo>

          {tipo === 'despesa' && limitado && <div className="fin-campo largo">
            <span className="fin-campo-rot">Quem pagou</span>
            <p className="fin-pagou-fixo"><i className="fin-ponto" style={{ ['--fin-cor' as string]: dados.projetos.find((x) => x.id === projeto)?.cor }} /><b>{nomeDaFonte}</b>{fixo && <small>Do próprio bolso</small>}</p>
            <p className={`fin-efeito ${regra.efeito}`}>{efeito}</p>
          </div>}
          {tipo === 'despesa' && !limitado && <div className="fin-campo largo">
            <Campo rotulo="Fonte pagadora">
              <select value={fonte} onChange={(e) => {
                const f = e.target.value
                setFonte(f)
                // o parceiro pagou: o lançamento é do projeto dele (se ainda não tem projeto)
                if (f.startsWith('p:') && !projeto) { const p = dados.projetos.find((x) => x.parceiro === f.slice(2) && x.ativo); if (p) setProjeto(p.id) }
              }}>
                {fontes.filter((f) => f.tipo === 'caixa').map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
                {fontes.some((f) => f.tipo === 'socio') && <optgroup label="Sócios">{fontes.filter((f) => f.tipo === 'socio').map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}</optgroup>}
                {parceirosQueDevolvem.length > 0 && <optgroup label="Parceiros">{parceirosQueDevolvem.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}</optgroup>}
                {!fontes.some((f) => f.id === fonte) && <option value={fonte}>Fonte arquivada</option>}
              </select>
            </Campo>
            <p className={`fin-efeito ${regra.efeito}`}>{efeito}</p>
          </div>}

          {tipo === 'devolucao' && <Campo rotulo="Parceiro que devolveu" largo>
            <select value={devolveu} onChange={(e) => setDevolveu(e.target.value)}>
              <option value="">Escolha o parceiro</option>
              {parceirosQueDevolvem.map((f) => <option key={f.id} value={f.parceiro}>{f.nome}</option>)}
            </select>
          </Campo>}

          {tipo !== 'despesa' && <div className="fin-campo largo">
            <span className="fin-campo-rot">{tipo === 'receita' ? 'Onde o dinheiro caiu' : tipo === 'aporte' ? (parceirosDoAcerto.length ? 'Quem colocou' : 'Sócio que colocou') : tipo === 'devolucao' ? 'Sócio que recebeu' : parceirosDoAcerto.length ? 'Quem tirou' : 'Sócio que tirou'}</span>
            <div className="fin-escolha">
              {operacional && <button type="button" className={!socio ? 'on' : ''} onClick={() => setSocio('')}>
                <b>Conta do projeto</b><small>Entrou no caixa do projeto</small></button>}
              {sociosAtivos.map((s) => <button key={s.id} type="button" className={socio === s.id && !parceiroNoAcerto ? 'on' : ''} onClick={() => { setSocio(s.id); setParceiro('') }} style={{ ['--fin-cor' as string]: s.cor }}>
                <b><i className="fin-ponto" />{s.nome}</b><small>{tipo === 'receita' ? 'Caiu na conta pessoal' : tipo === 'devolucao' ? 'Recebeu a devolução' : `${s.percentual.toLocaleString('pt-BR')}% do resultado`}</small></button>)}
              {(tipo === 'aporte' || tipo === 'retirada') && parceirosDoAcerto.map((p) => <button key={p.codigo} type="button" className={parceiro === p.codigo ? 'on' : ''} onClick={() => { setParceiro(p.codigo); setSocio('') }} style={{ ['--fin-cor' as string]: p.cor }}>
                <b><i className="fin-ponto" />{p.nome}</b><small>{partesDoParceiro(p.codigo) ? `Parceiro · ${partesDoParceiro(p.codigo)}` : 'Parceiro'}</small></button>)}
              {!sociosAtivos.length && !operacional && <p className="fin-aviso-mini">Cadastre os sócios em Cadastros.</p>}
            </div>
            {noBolso && <small className="fin-campo-dica">Entra no resultado e no acerto entre os sócios, sem mexer no saldo das contas.</small>}
            {tipo === 'devolucao' && <small className="fin-campo-dica">Abate o que o parceiro deve ao sócio. Fica fora do caixa e do resultado da plataforma.</small>}
          </div>}

          {!noBolso && !fora && !limitado && <SeletorConta dados={dados} valor={conta} aoMudar={setConta} nenhuma incluir={l?.conta_id}
            rotulo={entrada ? 'Conta que recebeu' : 'Conta que pagou'}
            efeito={pago && valor && (!l || !l.pago_em || l.conta_id !== conta) ? (entrada ? valor : -valor) : 0}
            efeitoUsd={pago && lerValor(usdTxt) && (!l || !l.pago_em || l.conta_id !== conta) ? (entrada ? lerValor(usdTxt)! : -lerValor(usdTxt)!) : 0} />}
          {operacional && <Campo rotulo={entrada ? 'Cliente ou origem' : 'Fornecedor'} largo={noBolso || fora}>
            <input value={contraparte} onChange={(e) => setContraparte(e.target.value)} list="fin-contrapartes" maxLength={120} placeholder={entrada ? 'Ex.: Deriv' : 'Ex.: Meta Platforms'} />
            <datalist id="fin-contrapartes">{contrapartes.map((c) => <option key={c} value={c} />)}</datalist>
          </Campo>}

          {novo && <div className="fin-campo largo">
            <span className="fin-campo-rot">Repetição</span>
            <Segmentado rotulo="Repetição" valor={repeticao} aoMudar={setRepeticao} opcoes={[{ id: 'nao', nome: 'Não repete' }, { id: 'mensal', nome: 'Todo mês' }, { id: 'parcelado', nome: 'Parcelado' }]} />
            {repeticao !== 'nao' && <div className="fin-repetir">
              <label><span>{repeticao === 'parcelado' ? 'Parcelas' : 'Por quantos meses'}</span>
                <input type="number" min={2} max={60} value={vezes} onChange={(e) => setVezes(Math.max(2, Math.min(60, Number(e.target.value) || 2)))} /></label>
              {serie && <p>{repeticao === 'parcelado'
                ? <>{serie.n}x de <b>{reais(serie.parcela)}</b>{serie.ultima !== serie.parcela ? <> (a última de {reais(serie.ultima)})</> : null}, de {dataCurta(base)} a {dataCurta(serie.fim)}.</>
                : <>{serie.n} lançamentos de <b>{reais(serie.parcela)}</b>, de {dataCurta(base)} a {dataCurta(serie.fim)}.</>}
                {pago ? ' Só o primeiro entra como pago.' : ''}</p>}
            </div>}
          </div>}

          <Campo rotulo="Em dólar (opcional)" dica="Quando foi em US$ (Deriv, wallet): o dólar aparece em destaque e o R$ acima fica de referência.">
            <span className="fin-input-valor"><em>US$</em><input inputMode="decimal" placeholder="0,00" value={usdTxt} onChange={(e) => setUsdTxt(e.target.value)}
              onBlur={() => { const v = lerValor(usdTxt); setUsdTxt(v != null ? escreverValor(v) : '') }} aria-label="Valor em dólar" /></span>
          </Campo>
          {tipo !== 'devolucao' && <Campo rotulo="Mês de referência (opcional)" dica={operacional ? 'De que mês é: o markup de novembro que cai em dezembro entra no fechamento de novembro.' : 'De que mês é: a retirada feita em dezembro do lucro de novembro entra no acerto de novembro.'}>
            <input type="month" value={competencia} onChange={(e) => setCompetencia(e.target.value)} aria-label="Mês de referência" />
          </Campo>}
          <Campo rotulo="Observações" largo>
            <textarea rows={3} value={obs} onChange={(e) => setObs(e.target.value)} maxLength={2000} placeholder="Opcional" />
          </Campo>

          <div className="fin-campo largo">
            <span className="fin-campo-rot">Comprovantes</span>
            <Comprovantes itens={itensDosComprovantes} aoErro={setErro}
              aoTirar={somenteLeitura ? undefined : tirarComprovante}
              aoAnexar={somenteLeitura ? undefined : () => arquivo.current?.click()} />
            <input ref={arquivo} type="file" hidden multiple accept="application/pdf,image/*,.heic,.heif" onChange={(e) => { escolherArquivos(e.target.files); e.target.value = '' }} />
          </div>

          {l?.grupo && doGrupo.length > 1 && !somenteLeitura && <div className="fin-campo largo">
            <span className="fin-campo-rot">Aplicar a</span>
            <Segmentado rotulo="Aplicar a" valor={alcance} aoMudar={setAlcance} opcoes={[{ id: 'este', nome: 'Só este' }, { id: 'proximos', nome: `Este e os próximos (${doGrupo.length})` }]} />
            {alcance === 'proximos' && <small className="fin-campo-dica">{l.parcelas ? 'Categoria, conta, sócio, fornecedor e forma valem para todas as parcelas. Valor, descrição, datas e pagamentos de cada uma não mudam.' : 'Descrição, valor, categoria, conta, sócio, fornecedor e forma valem para todos. Datas e pagamentos de cada um não mudam.'}</small>}
          </div>}
        </div>
        {erro && <p className="fin-erro" role="alert">{erro}</p>}
      </fieldset>
    </Janela>
  )
}
