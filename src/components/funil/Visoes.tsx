/**
 * As outras duas visões do editor de funis (30/11/2026, Tiago: "quero métricas, dados,
 * insights de cada etapa, quero URLs, quero visualização por funil, cadê os mockups?"):
 *   - Funil: as etapas em ordem, quem entra e quem sai, conversão contra a meta, custo e a leitura;
 *   - Páginas e mensagens: todos os mockups lado a lado, por etapa, com o endereço e o momento.
 */
import type { Bloco, Numeros } from '../../core/teeds/funil'
import { NOME_DA_SITUACAO } from '../../core/teeds/funil'
import { Mockup } from './Mockups'
import { Conta } from './Vivo'
import { lerEtapa, pct, reais } from './leitura'
import { TIPO, enderecoParaAbrir, txt } from './tipos'
import { Funil3D, type EtapaDoFunil } from '../anuncios/Funil3D'
import './funil3d.css'

const INT = (x: number) => Math.round(x).toLocaleString('pt-BR')
const n = (v: number | null | undefined) => (v == null ? '—' : v.toLocaleString('pt-BR'))
const dentroDe = (e: Bloco, b: Bloco) => b.x >= e.x && b.y >= e.y && b.x < e.x + (e.largura ?? 700) && b.y < e.y + (e.altura ?? 600)

export function TotaisDoFunil({ numeros }: { numeros: Numeros }) {
  const g = numeros.meta_gasto, imp = numeros.meta_impressoes, cl = numeros.meta_cliques, cad = numeros.cadastros, live = numeros.live, lib = numeros.liberados
  const itens: Array<[string, string, string?]> = [
    ['Investido', g == null ? '—' : reais(g)],
    ['Viram o anúncio', n(imp)],
    ['Clicaram', n(cl), imp && cl ? `${pct((cl / imp) * 100)} de cliques` : undefined],
    ['Se inscreveram', n(cad), g && cad ? `${reais(g / cad)} por cadastro` : undefined],
    ['Entraram na aula', n(live), cad && live != null ? `${pct((live / cad) * 100)} dos inscritos` : undefined],
    ['Acesso liberado', n(lib), g && lib ? `${reais(g / lib)} por ativação` : undefined],
  ]
  const vals: Array<[number | null | undefined, (x: number) => string]> = [[g, (x) => reais(x)], [imp, INT], [cl, INT], [cad, INT], [live, INT], [lib, INT]]
  return <div className="fe-totais">{itens.map(([r, , d], i) => <div key={r}><small>{r}</small><b><Conta v={vals[i][0]} fmt={vals[i][1]} dur={1200} /></b>{d && <span>{d}</span>}</div>)}</div>
}

export function VisaoFunil({ blocos, numeros, aoAbrir }: { blocos: Bloco[]; numeros: Numeros; aoAbrir: (b: Bloco) => void }) {
  const etapas = blocos.filter((b) => b.tipo === 'etapa').sort((a, b) => a.x - b.x)
  const leituras = etapas.map((e) => ({ e, l: lerEtapa(e, numeros), dentro: blocos.filter((b) => b.tipo !== 'etapa' && dentroDe(e, b)) }))
  const maior = Math.max(1, ...leituras.map(({ l }) => l?.entrada ?? 0))
  // o funil 3D da aba Anúncios: as bolinhas descem na proporção real e as que não seguem escapam pela parede
  const g = numeros.meta_gasto ?? null
  const passos: Array<[string, string, number | undefined, EtapaDoFunil['fonte'], string]> = [
    ['imp', 'Viram o anúncio', numeros.meta_impressoes, 'Meta', 'Impressões na Meta'],
    ['cli', 'Clicaram', numeros.meta_cliques, 'Meta', 'Cliques no link'],
    ['cad', 'Se inscreveram', numeros.cadastros, 'Plataforma', 'Deixaram os dados'],
    ['aula', 'Entraram na aula', numeros.live, 'Plataforma', 'Na sala'],
    ['conta', 'Abriram a conta', numeros.contas, 'Plataforma', 'Conta na corretora'],
    ['lib', 'Acesso liberado', numeros.liberados, 'Plataforma', 'Ativos'],
  ]
  const etapas3d: EtapaDoFunil[] = passos.filter(([, , v]) => typeof v === 'number').map(([id, nome, v, fonte, dica]) => ({ id, nome, valor: v as number, fonte, dica, custo: g && v ? g / v : null }))
  return <div className="fe-visao fe-visao-funil">
    <TotaisDoFunil numeros={numeros} />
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
            <div className="fe-degrau-pecas">{dentro.filter((b) => b.tipo !== 'nota').map((b) => <button key={b.id} onClick={() => aoAbrir(b)} title={b.subtitulo}><span className="fe-sigla" style={{ background: TIPO[b.tipo].cor }}>{TIPO[b.tipo].sigla}</span>{b.titulo}<em className={`fe-sit ${b.situacao}`} title={NOME_DA_SITUACAO[b.situacao]} /></button>)}</div>
          </div>
        </li>
      })}
    </ol>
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
              <span className="fe-peca-tipo"><span className="fe-sigla" style={{ background: TIPO[b.tipo].cor }}>{TIPO[b.tipo].sigla}</span>{TIPO[b.tipo].nome}<em className={`fe-sit ${b.situacao}`}>{NOME_DA_SITUACAO[b.situacao]}</em></span>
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
