import { useEffect, useMemo, useState } from 'react'
import { EditorDeFunil } from './EditorDeFunil'
import type { Bloco, FunilApi, Ligacao, Mapa, MudancaDoFunil } from '../../core/teeds/funil'

/** Laboratório: o editor de funis com dados em memória (?tela=funil). Começa vazio: o botão cria o modelo do Naor. */
export default function LabFunil() {
  const api = useMemo<FunilApi & { semear?: (d: { mapa: Mapa; blocos: Bloco[]; ligacoes: Ligacao[] }) => void }>(() => {
    const mapas: Mapa[] = []
    const blocos = new Map<string, Bloco>()
    const ligacoes = new Map<string, Ligacao>()
    const ouvintes = new Set<(m: MudancaDoFunil) => void>()
    let n = 0
    const id = () => `lab-${++n}`
    const agora = () => new Date().toISOString()
    const espera = <T,>(v: T) => new Promise<T>((r) => setTimeout(() => r(v), 60))
    return {
      semear: (d: { mapa: Mapa; blocos: Bloco[]; ligacoes: Ligacao[] }) => { mapas.push(d.mapa); for (const b of d.blocos) blocos.set(b.id, b); for (const l of d.ligacoes) ligacoes.set(l.id, l) },
      listarMapas: () => espera([...mapas]),
      criarMapa: (nome, parceiro) => { const m = { id: id(), nome, parceiro, descricao: '', atualizadoEm: agora() }; mapas.push(m); return espera(m) },
      renomearMapa: (i, nome) => { const m = mapas.find((x) => x.id === i)!; m.nome = nome; return espera({ ...m }) },
      apagarMapa: (i) => { mapas.splice(mapas.findIndex((x) => x.id === i), 1); return espera(undefined) },
      carregar: (mapaId) => espera({ blocos: [...blocos.values()].filter((b) => b.mapaId === mapaId), ligacoes: [...ligacoes.values()].filter((l) => l.mapaId === mapaId) }),
      criarBloco: (mapaId, b) => { const x: Bloco = { ...b, id: b.id ?? id(), mapaId, atualizadoEm: agora() }; blocos.set(x.id, x); return espera(x) },
      criarBlocos: (mapaId, l) => espera(l.map((b) => { const x: Bloco = { ...b, id: b.id ?? id(), mapaId, atualizadoEm: agora() }; blocos.set(x.id, x); return x })),
      alterarBloco: (i, c) => { const x = { ...blocos.get(i)!, ...c, atualizadoEm: agora() } as Bloco; blocos.set(i, x); return espera(x) },
      apagarBloco: (i) => { blocos.delete(i); for (const [k, l] of ligacoes) if (l.de === i || l.para === i) ligacoes.delete(k); return espera(undefined) },
      ligar: (mapaId, de, para, rotulo = '') => { const l = { id: id(), mapaId, de, para, rotulo }; ligacoes.set(l.id, l); return espera(l) },
      criarLigacoes: (mapaId, lista) => espera(lista.map((x) => { const l = { id: id(), mapaId, de: x.de, para: x.para, rotulo: x.rotulo ?? '' }; ligacoes.set(l.id, l); return l })),
      alterarLigacao: (i, rotulo) => { const l = { ...ligacoes.get(i)!, rotulo }; ligacoes.set(i, l); return espera(l) },
      desligar: (i) => { ligacoes.delete(i); return espera(undefined) },
      numeros: () => espera({ meta_gasto: 3051, meta_impressoes: 52012, meta_cliques: 2280, meta_cadastros: 542, cadastros: 612, cadastros_anuncio: 542, contas: 180, live: 310, liberados: 96,
        quiz_chegaram: 904, quiz_comecaram: 409, quiz_aprovados: 204, vsl_assistiram: 203, vsl_metade: 189, vsl_botao: 158, quiz_concluiram: 135 }),
      // 01/12/2026: números detalhados de exemplo (pixel das páginas, vídeo, anúncios)
      detalhes: (p) => {
        const pg = (pessoas: number, video = 0) => ({ pessoas, visitas: Math.round(pessoas * 1.3), r25: Math.round(pessoas * .7), r50: Math.round(pessoas * .52), r75: Math.round(pessoas * .3), r100: Math.round(pessoas * .18), cliques: Math.round(pessoas * .41), t30: Math.round(pessoas * .46), t60: Math.round(pessoas * .27), form_comecou: Math.round(pessoas * .38), form_enviou: Math.round(pessoas * .29), cadastros: Math.round(pessoas * .28), video_play: video, v25: Math.round(video * .62), v50: Math.round(video * .41), v75: Math.round(video * .27), v95: Math.round(video * .16), v100: Math.round(video * .12), escolheu_plano: 0, checkout: 0 })
        const ad = (nome: string, imp: number) => ({ id: nome, nome, m: { gasto: imp * .058, impressoes: imp, alcance: imp * .7, cliquesLink: imp * .044, cadastros: imp * .01, video3s: imp * .31, thruplay: imp * .09, p25: imp * .2, p50: imp * .12, p75: imp * .07, p95: imp * .04, p100: imp * .03 } })
        return espera({
          paginas: { [`/${p}/aula`]: pg(2280, 1310), [`/${p}/horario`]: pg(640), [`/${p}/confirmado`]: pg(590), [`/${p}/sala`]: pg(330, 310), [`/${p}/planos`]: { ...pg(250), escolheu_plano: 120, checkout: 44 }, [`/${p}/ativar`]: pg(180, 140), [`/${p}/pronto`]: pg(96) },
          mensagens: { confirmacao: 412, vespera: 233, '1h': 301, '10min': 268, comecou: 120, saiu: 64, compra: 38 },
          anuncios: [ad('NB1 · Mil, dois mil', 21000), ad('NB1 copia', 6000), ad('NB2 · Compartilha 10%', 14000), ad('NB4 aluno', 7012), ad('IRL 2', 4000)],
          pixel: [{ nome: 'PageView', total: 9120 }, { nome: 'ViewContent', total: 4210 }, { nome: 'Lead', total: 612 }, { nome: 'CompleteRegistration', total: 590 }, { nome: 'InitiateCheckout', total: 44 }],
          em: agora(),
        })
      },
      ouvir: (_m, f) => { ouvintes.add(f); return () => ouvintes.delete(f) },
    }
  }, [])
  // ?dados=1 (01/12/2026): abre com uma cópia do mapa real (lab-dados/funil-naor.json, fora do git), para
  // medir o quadro com o tamanho de verdade
  const [pronto, setPronto] = useState(!new URLSearchParams(location.search).get('dados'))
  useEffect(() => {
    if (pronto) return
    // ?dados=victor (03/12/2026): o mapa do Victor (lab-dados/funil-victor.json), funil de quiz sem aula
    const qual = new URLSearchParams(location.search).get('dados') === 'victor' ? 'victor' : 'naor'
    void fetch(`/lab-dados/funil-${qual}.json`).then((r) => r.json()).then((d: { mapa: Mapa; blocos: Bloco[]; ligacoes: Ligacao[] }) => {
      api.semear?.(d)
      setPronto(true)
    }).catch(() => setPronto(true))
  }, [api, pronto])
  if (!pronto) return null
  return <div style={{ padding: 20 }}><EditorDeFunil api={api} parceiros={[{ codigo: 'n', nome: 'Naor (/n)' }, { codigo: 'v', nome: 'Victor (/v)' }]} /></div>
}
