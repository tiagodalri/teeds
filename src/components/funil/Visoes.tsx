/**
 * As outras duas visões do editor de funis (30/11/2026, Tiago: "quero métricas, dados,
 * insights de cada etapa, quero URLs, quero visualização por funil, cadê os mockups?"):
 *   - Funil: as etapas em ordem, quem entra e quem sai, conversão contra a meta, custo e a leitura;
 *   - Páginas e mensagens: todos os mockups lado a lado, por etapa, com o endereço e o momento.
 */
import type { Bloco, DetalhesDoFunil, Numeros } from '../../core/teeds/funil'
import { NaMetaAgora } from './NaMeta'
import { FONTES_DO_QUIZ, NOME_DA_SITUACAO } from '../../core/teeds/funil'
import { Mockup } from './Mockups'
import { SeloDoBloco, nomeDoTipo } from './SeloDoBloco'
import { Conta } from './Vivo'
import { lerEtapa, pct, reais, dolares } from './leitura'
import { TIPO, enderecoParaAbrir, txt } from './tipos'
import { Funil3D, type EtapaDoFunil } from '../anuncios/Funil3D'
import type { PixelDoBloco } from './Pixel'
import './funil3d.css'
import { Reais } from '../admin/EmReais'

const INT = (x: number) => Math.round(x).toLocaleString('pt-BR')
const n = (v: number | null | undefined) => (v == null ? '—' : v.toLocaleString('pt-BR'))
const dentroDe = (e: Bloco, b: Bloco) => b.x >= e.x && b.y >= e.y && b.x < e.x + (e.largura ?? 700) && b.y < e.y + (e.altura ?? 600)

/** 03/12/2026: o funil do Victor (quiz → VSL → WhatsApp) não tem aula nem cadastro no site. O tipo sai das
 *  etapas do mapa: se alguma etapa lê os números do quiz e nenhum bloco é de aula, é um funil de quiz. */
const DO_QUIZ = new Set<string>(FONTES_DO_QUIZ)
export function funilDeQuiz(blocos: Bloco[]) {
  const etapas = blocos.filter((b) => b.tipo === 'etapa')
  const usaQuiz = etapas.some((e) => DO_QUIZ.has(String(e.conteudo.entrada ?? '')) || DO_QUIZ.has(String(e.conteudo.saida ?? '')))
  const temAula = blocos.some((b) => b.tipo === 'aula') || etapas.some((e) => e.conteudo.entrada === 'live' || e.conteudo.saida === 'live')
  return usaQuiz && !temAula
}
const vaiAoWhatsApp = (blocos: Bloco[]) => blocos.some((b) => b.tipo === 'etapa' && /whatsapp/i.test(b.titulo))
/** O WhatsApp do funil já é medido (marcos do NicoChat)? Então os passos da conversa entram no funil 3D e nos totais. */
const whatsMedido = (numeros: Numeros, blocos: Bloco[]) => funilDeQuiz(blocos) && vaiAoWhatsApp(blocos) && (numeros.wpp_conversas ?? 0) > 0
const liberadosDoFunil = (numeros: Numeros, blocos: Bloco[]) => (whatsMedido(numeros, blocos) ? numeros.wpp_liberados : numeros.liberados)

export function TotaisDoFunil({ numeros, blocos }: { numeros: Numeros; blocos: Bloco[] }) {
  const quiz = funilDeQuiz(blocos)
  // 08/12/2026: funil que termina no WhatsApp medido (wpp_funil): o acesso liberado é o que saiu da conversa
  const g = numeros.meta_gasto, imp = numeros.meta_impressoes, cl = numeros.meta_cliques, cad = numeros.cadastros, live = numeros.live, lib = liberadosDoFunil(numeros, blocos)
  const chegou = numeros.quiz_chegaram, apr = numeros.quiz_aprovados, foi = numeros.quiz_concluiram
  const itens: Array<[string, string, string?]> = [
    ['Investido', g == null ? '—' : reais(g)],
    ['Viram o anúncio', n(imp)],
    ['Clicaram', n(cl), imp && cl ? `${pct((cl / imp) * 100)} de cliques` : undefined],
    ...(quiz ? [
      ['Aprovados no quiz', n(apr), chegou && apr != null ? `${pct((apr / chegou) * 100)} de quem chegou` : undefined],
      [vaiAoWhatsApp(blocos) ? 'Foram ao WhatsApp' : 'Clicaram no botão', n(foi), g && foi ? `${reais(g / foi)} por contato` : apr && foi != null ? `${pct((foi / apr) * 100)} dos aprovados` : undefined],
    ] as Array<[string, string, string?]> : [
      ['Se inscreveram', n(cad), g && cad ? `${reais(g / cad)} por cadastro` : undefined],
      ['Entraram na aula', n(live), cad && live != null ? `${pct((live / cad) * 100)} dos inscritos` : undefined],
    ] as Array<[string, string, string?]>),
    ['Acesso liberado', n(lib), g && lib ? `${reais(g / lib)} por ativação` : undefined],
  ]
  const vals: Array<[number | null | undefined, (x: number) => string]> = [[g, (x) => reais(x)], [imp, INT], [cl, INT], [quiz ? apr : cad, INT], [quiz ? foi : live, INT], [lib, INT]]
  // 09/12/2026: o que os prints aprovados somam de depósito (só o funil com o WhatsApp medido); o cartão abre os comprovantes
  const dep = whatsMedido(numeros, blocos) ? numeros.wpp_depositos_usd : undefined, depN = numeros.wpp_depositantes ?? 0
  const comDeposito = dep != null
  const iDeposito = comDeposito ? itens.length : -1
  if (comDeposito) { itens.push(['Depósitos', '', `${depN} ${depN === 1 ? 'comprovante' : 'comprovantes'} · ver`]); vals.push([dep, dolares]) }
  // 16/12/2026: o markup que os clientes do funil geraram depois de chegar pelo WhatsApp; o cartão abre o resultado por campanha
  const mk = whatsMedido(numeros, blocos) ? numeros.wpp_markup_usd : undefined, mkN = numeros.wpp_markup_clientes ?? 0
  const iMarkup = mk != null ? itens.length : -1
  if (mk != null) { itens.push(['Markup', '', `${mkN} ${mkN === 1 ? 'cliente' : 'clientes'} · ver`]); vals.push([mk, dolares]) }
  // 09/12/2026: cada cartão abre a lista das pessoas daquele passo (quiz + WhatsApp do Victor, cadastro do Naor)
  const fontes: Array<string | null> = quiz ? ['meta_gasto', 'meta_impressoes', 'meta_cliques', 'quiz_aprovados', 'quiz_concluiram', whatsMedido(numeros, blocos) ? 'wpp_liberados' : null]
    : ['meta_gasto', 'meta_impressoes', 'meta_cliques', 'cadastros', 'live', 'liberados']       // funil de cadastro (Naor)
  const abrir = (i: number) => {
    if (i === iDeposito) window.dispatchEvent(new CustomEvent('funil:comprovantes'))
    else if (i === iMarkup) window.dispatchEvent(new CustomEvent('funil:markup'))
    else if (fontes[i]) window.dispatchEvent(new CustomEvent('funil:pessoas', { detail: { fonte: fontes[i] } }))
  }
  return <div className="fe-totais" style={itens.length > 6 ? { ['--fe-colunas' as string]: itens.length } : undefined}>{itens.map(([r, , d], i) => {
    const deposito = i === iDeposito || i === iMarkup
    // 11/12/2026 (Tiago: "colocar menorzinho a conversão pra reais nos valores depositados"): os reais na cotação do dia, embaixo
    const miolo = <><small>{r}</small><b><Conta v={vals[i][0]} fmt={vals[i][1]} dur={1200} /></b>{d && <span>{d}</span>}{deposito && vals[i][0] ? <i className="fe-total-brl"><Reais v={vals[i][0] as number} animado /></i> : null}</>
    return deposito || fontes[i]
      ? <div key={r} role="button" tabIndex={0} className={deposito ? 'fe-total-abre' : 'fe-kpi-pessoas'} title={i === iMarkup ? 'Ver o markup por campanha e os clientes' : deposito ? 'Ver cada comprovante de depósito' : 'Ver as pessoas deste número'}
          onPointerDown={(e) => e.stopPropagation()} onClick={() => abrir(i)}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrir(i) } }}>{miolo}</div>
      : <div key={r}>{miolo}</div>
  })}</div>
}

export function VisaoFunil({ blocos, numeros, aoAbrir, pixels, detalhes }: { blocos: Bloco[]; numeros: Numeros; aoAbrir: (b: Bloco) => void
  /** Os números de cada cartão (já chegaram da Meta): a etapa de anúncios vira um ranking. Sem eles, os nomes soltos. */
  pixels?: Record<string, PixelDoBloco | null>
  /** 11/12/2026: com os detalhes, a etapa dos anúncios mostra tudo o que está no ar na Meta, com a situação */
  detalhes?: DetalhesDoFunil | null }) {
  const etapas = blocos.filter((b) => b.tipo === 'etapa').sort((a, b) => a.x - b.x)
  const leituras = etapas.map((e) => ({ e, l: lerEtapa(e, numeros), dentro: blocos.filter((b) => b.tipo !== 'etapa' && dentroDe(e, b)) }))
  const maior = Math.max(1, ...leituras.map(({ l }) => l?.entrada ?? 0))
  // o funil 3D da aba Anúncios: as bolinhas descem na proporção real e as que não seguem escapam pela parede
  const g = numeros.meta_gasto ?? null
  const passos: Array<[string, string, number | undefined, EtapaDoFunil['fonte'], string]> = funilDeQuiz(blocos) ? [
    ['imp', 'Viram o anúncio', numeros.meta_impressoes, 'Meta', 'Impressões na Meta'],
    ['cli', 'Clicaram', numeros.meta_cliques, 'Meta', 'Cliques no link'],
    ['qch', 'Chegaram no quiz', numeros.quiz_chegaram, 'Plataforma', 'Entraram na /trafego'],
    ['qap', 'Aprovados no quiz', numeros.quiz_aprovados, 'Plataforma', 'Terminaram as perguntas'],
    ['vbt', 'Viram o botão', numeros.vsl_botao, 'Plataforma', 'Assistiram a VSL até o botão verde'],
    ['qok', vaiAoWhatsApp(blocos) ? 'Foram ao WhatsApp' : 'Clicaram no botão', numeros.quiz_concluiram, 'Plataforma', 'Clicaram no botão verde'],
    ...(whatsMedido(numeros, blocos) ? [
      ['wpp', 'Conversaram', numeros.wpp_conversas, 'Plataforma', 'Mandaram a 1ª mensagem no WhatsApp'],
      ['wp2', 'Abriram a conta', numeros.wpp_etapa2, 'Plataforma', 'Avisaram que abriram a conta na corretora'],
      ['prt', 'Mandaram o print', numeros.wpp_prints, 'Plataforma', 'Print do depósito'],
    ] as Array<[string, string, number | undefined, EtapaDoFunil['fonte'], string]> : []),
    ['lib', 'Acesso liberado', liberadosDoFunil(numeros, blocos), 'Plataforma', 'Ativos'],
  ] : [
    ['imp', 'Viram o anúncio', numeros.meta_impressoes, 'Meta', 'Impressões na Meta'],
    ['cli', 'Clicaram', numeros.meta_cliques, 'Meta', 'Cliques no link'],
    ['cad', 'Se inscreveram', numeros.cadastros, 'Plataforma', 'Deixaram os dados'],
    ['aula', 'Entraram na aula', numeros.live, 'Plataforma', 'Na sala'],
    ['conta', 'Abriram a conta', numeros.contas, 'Plataforma', 'Conta na corretora'],
    ['lib', 'Acesso liberado', numeros.liberados, 'Plataforma', 'Ativos'],
  ]
  const etapas3d: EtapaDoFunil[] = passos.filter(([, , v]) => typeof v === 'number').map(([id, nome, v, fonte, dica]) => ({ id, nome, valor: v as number, fonte, dica, custo: g && v ? g / v : null }))
  return <div className="fe-visao fe-visao-funil">
    <TotaisDoFunil numeros={numeros} blocos={blocos} />
    {etapas3d.length >= 2 && <div className="fe-funil3d"><Funil3D etapas={etapas3d} mostrarCusto={g != null} /></div>}
    <ol className="fe-degraus">
      {leituras.map(({ e, l, dentro }, i) => {
        const larg = l?.entrada ? Math.max(8, Math.sqrt(l.entrada / maior) * 100) : 8
        const largSaida = l?.saida && l.entrada ? Math.max(4, larg * Math.min(1, l.saida / l.entrada)) : 0
        return <li key={e.id} className={`fe-degrau tom-${l?.tom ?? 'sem'}`}>
          <div className="fe-degrau-n">{i + 1}</div>
          <div className="fe-degrau-corpo">
            <header><button className="fe-link" onClick={() => aoAbrir(e)}>{e.titulo.replace(/^\d+\s*·\s*/, '')}</button><small>{e.subtitulo}</small></header>
            <div className="fe-barras" aria-hidden="true"><i style={{ width: `${larg}%` }} /><i className="sai" style={{ width: `${largSaida}%` }} /></div>
            <div className="fe-degrau-nums">
              <span><b>{n(l?.entrada)}</b> {l?.rotuloEntrada ?? 'entraram'}</span>
              {!l?.mesmaFonte && <span><b>{n(l?.saida)}</b> {l?.rotuloSaida ?? 'seguiram'}</span>}
              {l?.conversao != null && <span className={`fe-conv tom-${l.tom}`}>{pct(l.conversao)}{l.meta != null ? ` · meta ${pct(l.meta)}` : ''}</span>}
              {l?.custo != null && <span>{reais(l.custo)} cada</span>}
            </div>
            <p className="fe-degrau-leitura">{l?.frase ?? (typeof e.conteudo.descricao === 'string' ? e.conteudo.descricao : 'Sem indicador definido para esta etapa.')}</p>
            {(() => {
              const pecas = dentro.filter((b) => b.tipo !== 'nota')
              const anuncios = pecas.filter((b) => b.tipo === 'anuncio')
              if (!pixels || !anuncios.length) return <Pecas pecas={pecas} aoAbrir={aoAbrir} />
              return <>
                {detalhes ? <NaMetaAgora anuncios={anuncios} detalhes={detalhes} pixels={pixels} aoAbrir={aoAbrir} /> : <RankingDeAnuncios anuncios={anuncios} pixels={pixels} aoAbrir={aoAbrir} />}
                {pecas.length > anuncios.length && <Pecas pecas={pecas.filter((b) => b.tipo !== 'anuncio')} aoAbrir={aoAbrir} />}
              </>
            })()}
          </div>
        </li>
      })}
    </ol>
  </div>
}

function Pecas({ pecas, aoAbrir }: { pecas: Bloco[]; aoAbrir: (b: Bloco) => void }) {
  return <div className="fe-degrau-pecas">{pecas.map((b) => <button key={b.id} onClick={() => aoAbrir(b)} title={b.subtitulo}><SeloDoBloco tipo={b.tipo} conteudo={b.conteudo} />{b.titulo}<em className={`fe-sit ${b.situacao}`} title={NOME_DA_SITUACAO[b.situacao]} /></button>)}</div>
}

/** 10/12/2026 (Tiago: "melhorar a parte dos anúncios no celular"): a etapa de anúncios era uma fila de 20+ nomes,
 *  reprovados juntos, sem nenhum número. Agora: os que gastaram no período, do que mais gastou ao que menos, com
 *  cliques, conversas e o custo de cada uma; os sem gasto (desligados ou reprovados) ficam recolhidos embaixo. */
function RankingDeAnuncios({ anuncios, pixels, aoAbrir }: { anuncios: Bloco[]; pixels: Record<string, PixelDoBloco | null>; aoAbrir: (b: Bloco) => void }) {
  const linhas = anuncios.map((b) => { const p = pixels[b.id]; const m = p?.tipo === 'anuncio' ? p.m : null; return { b, m, gasto: m?.gasto ?? 0 } })
  const gastaram = linhas.filter((l) => l.gasto > 0).sort((a, b) => b.gasto - a.gasto)
  const parados = linhas.filter((l) => !(l.gasto > 0))
  // funil que termina no WhatsApp conta conversas; o de cadastro (Naor), cadastros
  const doWhats = gastaram.some((l) => (l.m?.wppConversas ?? 0) > 0 || (l.m?.wppBotao ?? 0) > 0)
  const maior = gastaram[0]?.gasto ?? 1
  return <div className="fe-rk">
    {gastaram.length ? <ol className="fe-rk-lista">{gastaram.map((l, i) => {
      const m = l.m ?? {}, cliques = m.cliquesLink ?? 0, conv = doWhats ? m.wppConversas ?? 0 : m.cadastros ?? 0
      return <li key={l.b.id}><button type="button" onClick={() => aoAbrir(l.b)} title="Ver o anúncio no quadro">
        <span className="fe-rk-pos">{i + 1}</span>
        <span className="fe-rk-nome"><b>{l.b.titulo}</b>
          <small>{INT(cliques)} {cliques === 1 ? 'clique' : 'cliques'} · {INT(conv)} {doWhats ? 'no WhatsApp' : conv === 1 ? 'cadastro' : 'cadastros'}</small>
          <i className="fe-rk-barra" style={{ width: `${Math.max(4, (l.gasto / maior) * 100)}%` }} aria-hidden="true" />
        </span>
        <span className="fe-rk-num"><b>{reais(l.gasto)}</b><small>{conv ? `${reais(l.gasto / conv)} por ${doWhats ? 'conversa' : 'cadastro'}` : cliques ? `${reais(l.gasto / cliques)} por clique` : 'sem clique ainda'}</small></span>
      </button></li>
    })}</ol> : <p className="fe-rk-vazio">Nenhum anúncio gastou neste período.</p>}
    {parados.length > 0 && <details className="fe-rk-parados">
      <summary>{parados.length} sem gasto no período <small>desligados, reprovados ou esperando</small></summary>
      <Pecas pecas={parados.map((l) => l.b)} aoAbrir={aoAbrir} />
    </details>}
  </div>
}

const COM_MOCKUP = new Set(['pagina', 'formulario', 'agenda', 'whatsapp', 'email', 'aula', 'oferta', 'anuncio', 'checkout'])

export function VisaoPaginas({ blocos, aoAbrir }: { blocos: Bloco[]; aoAbrir: (b: Bloco) => void }) {
  const etapas = blocos.filter((b) => b.tipo === 'etapa').sort((a, b) => a.x - b.x)
  return <div className="fe-visao fe-visao-paginas">
    {etapas.map((e) => {
      const pecas = blocos.filter((b) => COM_MOCKUP.has(b.tipo) && dentroDe(e, b)).sort((a, b) => a.x - b.x || a.y - b.y)
      if (!pecas.length) return null
      return <section key={e.id}>
        <h3>{e.titulo}<small>{e.subtitulo}</small></h3>
        <div className="fe-galeria">{pecas.map((b) => {
          const url = txt(b.conteudo, 'url'), quando = txt(b.conteudo, 'quando')
          return <article key={b.id} className="fe-peca">
            <div className="fe-peca-tela"><Mockup bloco={b} /></div>
            <div className="fe-peca-info">
              <span className="fe-peca-tipo"><SeloDoBloco tipo={b.tipo} conteudo={b.conteudo} />{nomeDoTipo(b.tipo, b.conteudo)}<em className={`fe-sit ${b.situacao}`}>{NOME_DA_SITUACAO[b.situacao]}</em></span>
              <b>{b.titulo}</b>
              {url && <span className="fe-url" title={b.situacao === 'existe' ? 'Abrir' : 'Página ainda não está no ar'}>🔗 {url}</span>}
              {quando && <span className="fe-quando">⏱ {quando}</span>}
              <div className="fe-peca-botoes">{enderecoParaAbrir(b) && <a className="fe-btn ouro" href={enderecoParaAbrir(b)} target="_blank" rel="noopener" title="Prévia: não conta visita">Abrir página ↗</a>}<button className="fe-btn" onClick={() => aoAbrir(b)}>Ver no quadro e editar</button></div>
            </div>
          </article>
        })}</div>
      </section>
    })}
  </div>
}
