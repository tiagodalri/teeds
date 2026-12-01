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
      numeros: () => espera({ meta_gasto: 3051, meta_impressoes: 52012, meta_cliques: 2280, meta_cadastros: 542, cadastros: 612, cadastros_anuncio: 542, contas: 180, live: 310, liberados: 96 }),
      ouvir: (_m, f) => { ouvintes.add(f); return () => ouvintes.delete(f) },
    }
  }, [])
  // ?dados=1 (01/12/2026): abre com uma cópia do mapa real (lab-dados/funil-naor.json, fora do git), para
  // medir o quadro com o tamanho de verdade
  const [pronto, setPronto] = useState(!new URLSearchParams(location.search).get('dados'))
  useEffect(() => {
    if (pronto) return
    void fetch('/lab-dados/funil-naor.json').then((r) => r.json()).then((d: { mapa: Mapa; blocos: Bloco[]; ligacoes: Ligacao[] }) => {
      api.semear?.(d)
      setPronto(true)
    }).catch(() => setPronto(true))
  }, [api, pronto])
  if (!pronto) return null
  return <div style={{ padding: 20 }}><EditorDeFunil api={api} parceiros={[{ codigo: 'n', nome: 'Naor (/n)' }, { codigo: 'v', nome: 'Victor (/v)' }]} /></div>
}
