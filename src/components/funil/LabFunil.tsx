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
      // o React do laboratório roda o efeito duas vezes: o mesmo mapa não entra de novo
      semear: (d: { mapa: Mapa; blocos: Bloco[]; ligacoes: Ligacao[] }) => { if (mapas.some((m) => m.id === d.mapa.id)) return; mapas.push({ ...d.mapa, fonte: d.mapa.fonte ?? 'instagram' }); for (const b of d.blocos) blocos.set(b.id, b); for (const l of d.ligacoes) ligacoes.set(l.id, l) },
      listarMapas: () => espera([...mapas]),
      criarMapa: (nome, parceiro, fonte) => { const m = { id: id(), nome, parceiro, fonte: fonte ?? 'instagram', descricao: '', atualizadoEm: agora() }; mapas.push(m); return espera(m) },
      mudarFonte: (i, fonte) => { const m = mapas.find((x) => x.id === i)!; m.fonte = fonte; return espera({ ...m }) },
      contarBlocos: () => { const r: Record<string, { etapas: number; cartoes: number }> = {}; for (const b of blocos.values()) { const c = (r[b.mapaId] ??= { etapas: 0, cartoes: 0 }); if (b.tipo === 'etapa') c.etapas++; else if (b.tipo !== 'nota') c.cartoes++ } return espera(r) },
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
        quiz_chegaram: 904, quiz_comecaram: 409, quiz_aprovados: 204, vsl_assistiram: 203, vsl_metade: 189, vsl_botao: 158, quiz_concluiram: 135,
        wpp_conversas: 135, wpp_etapa2: 41, wpp_liberados: 12, wpp_depositos_usd: 58.51, wpp_depositantes: 2, wpp_markup_usd: 129.6, wpp_markup_clientes: 9 }),
      // 01/12/2026: números detalhados de exemplo (pixel das páginas, vídeo, anúncios)
      detalhes: (p) => {
        const pg = (pessoas: number, video = 0) => ({ pessoas, visitas: Math.round(pessoas * 1.3), r25: Math.round(pessoas * .7), r50: Math.round(pessoas * .52), r75: Math.round(pessoas * .3), r100: Math.round(pessoas * .18), cliques: Math.round(pessoas * .41), t30: Math.round(pessoas * .46), t60: Math.round(pessoas * .27), form_comecou: Math.round(pessoas * .38), form_enviou: Math.round(pessoas * .29), cadastros: Math.round(pessoas * .28), video_play: video, v25: Math.round(video * .62), v50: Math.round(video * .41), v75: Math.round(video * .27), v95: Math.round(video * .16), v100: Math.round(video * .12), escolheu_plano: 0, checkout: 0 })
        // 11/12/2026: com a situação na Meta (no ar, em análise, reprovado ligado e pausado) e o conjunto de cada um
        const ad = (nome: string, imp: number, status = 'ACTIVE', noAr = true, orcDia = 20) => ({ id: nome, nome, status, noAr, conjuntoId: `c-${nome}`, conjunto: `${nome} | H 25-55 | R$${orcDia}`, orcDia, campanha: 'GF | Exemplo | Teste', compra: nome === 'NB1 copia',
          m: { compras: nome === 'NB1 copia' ? 3 : 0, gasto: imp * .058, impressoes: imp, alcance: imp * .7, cliquesLink: imp * .044, cadastros: imp * .01, video3s: imp * .31, thruplay: imp * .09, p25: imp * .2, p50: imp * .12, p75: imp * .07, p95: imp * .04, p100: imp * .03 } })
        return espera({
          paginas: { [`/${p}/aula`]: pg(2280, 1310), [`/${p}/horario`]: pg(640), [`/${p}/confirmado`]: pg(590), [`/${p}/sala`]: pg(330, 310), [`/${p}/planos`]: { ...pg(250), escolheu_plano: 120, checkout: 44 }, [`/${p}/ativar`]: pg(180, 140), [`/${p}/pronto`]: pg(96) },
          mensagens: { confirmacao: 412, vespera: 233, '1h': 301, '10min': 268, comecou: 120, saiu: 64, compra: 38 },
          anuncios: [ad('NB1 · Mil, dois mil', 21000, 'ACTIVE', true, 24), ad('NB1 copia', 6000, 'PENDING_REVIEW', true, 22), ad('NB2 · Compartilha 10%', 14000, 'DISAPPROVED', true), ad('NB4 aluno', 7012, 'PAUSED', false), ad('IRL 2', 4000), ad('ZZ9 sem cartão', 900, 'IN_PROCESS', true, 18)],
          metaEm: agora(),
          pixel: [{ nome: 'PageView', total: 9120 }, { nome: 'ViewContent', total: 4210 }, { nome: 'Lead', total: 612 }, { nome: 'CompleteRegistration', total: 590 }, { nome: 'InitiateCheckout', total: 44 }],
          em: agora(),
        })
      },
      // 16/12/2026: markup por campanha, clientes e campanhas de exemplo
      markup: (_p, _d, _a, c) => {
        const linhas = [
          { campanhaId: '111', campanha: 'GF | Victor | VSL /v/trafego | Teste 14 criativos | ABO R$20 cada | 09/12', leads: 185, contas: 21, ativados: 21, depositosUsd: 412.81, markupUsd: 115.38, clientes: 6, operacoes: 4128 },
          { campanhaId: '222', campanha: 'GF | Victor | VSL /v/trafego | Benz | ABO | Públicos 4 e 2 | 08/12', leads: 35, contas: 4, ativados: 4, depositosUsd: 76.72, markupUsd: 14.22, clientes: 3, operacoes: 447 },
          { campanhaId: null, campanha: null, leads: 3, contas: 0, ativados: 0, depositosUsd: 0, markupUsd: 0, clientes: 0, operacoes: 0 },
        ].filter((l) => !c || l.campanhaId === c)
        return espera({ total: linhas.reduce((s, l) => s + l.markupUsd, 0), clientes: linhas.reduce((s, l) => s + l.clientes, 0), operacoes: linhas.reduce((s, l) => s + l.operacoes, 0), porCampanha: linhas })
      },
      markupClientes: () => espera([
        { nome: 'Cliente de exemplo', email: 'exemplo@globalfly.test', telefone: '5511999990001', campanha: 'Teste 14 criativos', conjunto: null, anuncio: 'Criativo campeão 2000', entrouEm: new Date(Date.now() - 5 * 864e5).toISOString(), ativadoEm: new Date(Date.now() - 4 * 864e5).toISOString(), depositoUsd: 50, markupUsd: 61.2, operacoes: 2210, ultimaOperacao: new Date().toISOString() },
        { nome: null, email: null, telefone: '5511999990002', campanha: 'Teste 14 criativos', conjunto: null, anuncio: null, entrouEm: new Date(Date.now() - 3 * 864e5).toISOString(), ativadoEm: null, depositoUsd: null, markupUsd: 0, operacoes: 0, ultimaOperacao: null },
      ]),
      campanhas: () => espera([
        { id: '111', nome: 'GF | Victor | VSL /v/trafego | Teste 14 criativos | ABO R$20 cada | 09/12', gasto: 2105.4, impressoes: 60000, cliquesLink: 1200, ligada: true },
        { id: '222', nome: 'GF | Victor | VSL /v/trafego | Benz | ABO | Públicos 4 e 2 | 08/12', gasto: 765.9, impressoes: 16000, cliquesLink: 294, ligada: true },
      ]),
      // 10/12/2026: o "agora" de exemplo, mexendo a cada busca
      agora: () => {
        const r = (n: number) => Math.max(0, Math.round(n + (Math.random() - 0.5) * n))
        return espera({ em: agora(), paginas: { '/n/aula': r(6), '/n/horario': r(2), '/n/confirmado': r(1), '/n/sala': r(14), '/n/planos': r(3), '/n/ativar': r(1), '/v/entrar': 1 },
          quiz: r(4), vsl: r(5), vsl_tocando: 3, vsl_pessoas: [{ seg: 252, dur: 610, video: 'victor-v2' }, { seg: 390, dur: 610, video: 'victor-v2' }, { seg: 41, dur: 610, video: 'victor-v2' }],
          wpp_conversa: r(3), wpp_ativacao: r(2), wpp_liberado: 0, plataforma: r(11) })
      },
      // 08/12/2026: e-mails de exemplo (os tipos do webinário e do acesso)
      emails: () => {
        const h = (min: number) => new Date(Date.now() - min * 6e4).toISOString()
        const t = (tipo: string, enviados: number, ab: number, cl: number, volt: number, ult: number) => ({ tipo, enviados, entregues: enviados - volt, abertos: Math.round(enviados * ab), clicaram: Math.round(enviados * cl), voltaram: volt, primeiro: h(600), ultimo: h(ult) })
        return espera({ desde: h(620), tipos: [
          t('Seu acesso está liberado', 38, .71, .42, 0, 4),
          t('Sua vaga na aula das {horario} está garantida', 212, .58, .21, 3, 11),
          t('Seu acesso está criado: veja como entrar', 64, .66, .38, 1, 26),
          t('O seu acesso ao GF Member Gold', 41, .52, .17, 0, 95),
          t('Começa em 10 minutos: o seu link', 160, .47, .29, 2, 140),
          t('Recuperação de senha', 9, .88, .77, 0, 180),
        ] })
      },
      pessoasDoEmail: (_p, tipo) => {
        const h = (min: number) => new Date(Date.now() - min * 6e4).toISOString()
        const nomes = ['Marcos Lima', 'Carla Souza', 'João Pedro', 'Ana Beatriz', 'Rafael Costa', 'Juliana Alves', 'Diego Martins', 'Patrícia Rocha']
        return espera(nomes.map((nome, i) => ({ nome, para: `${nome.split(' ')[0].toLowerCase()}.${i}@exemplo.com`, parceiro: 'v', enviado_em: h(5 + i * 17),
          entregue_em: i === 7 ? null : h(5 + i * 17), aberto_em: i % 3 === 2 || i === 7 ? null : h(3 + i * 15), clicado_em: i % 2 === 0 && i !== 6 ? h(2 + i * 15) : null, voltou: i === 7 && tipo.length > 0 })))
      },
      // 04/12/2026: retenção de exemplo (curvas que caem com degraus, como as de verdade)
      retencao: (p) => {
        const vid = (video: string, duracao: number, etapa: number, pessoas: number, botaoAos: number, quedas: Array<[number, number]>) => {
          const n = Math.ceil(duracao)
          const curva = Array.from({ length: n + 1 }, (_, s) => {
            let f = s < 8 ? 1 - s * 0.012 : 0.904 * Math.exp(-(s - 8) / (duracao * 2.4))
            for (const [em, q] of quedas) if (s >= em) f *= 1 - q
            if (s > botaoAos) f *= Math.exp(-(s - botaoAos) / 25)
            return Math.round(pessoas * f)
          })
          const k = (x: number) => curva.map((c) => Math.round(c * x))
          return { video, duracao, etapa, pessoas, plays: Math.round(pessoas * 1.12), com_som: Math.round(pessoas * 0.86), botao: curva[Math.floor(botaoAos)],
            clicou: Math.round(curva[Math.floor(botaoAos)] * 0.81), media_seg: Math.round(curva.reduce((a, b) => a + b, 0) / pessoas), media_tocado: Math.round(curva.reduce((a, b) => a + b, 0) / pessoas * 1.08),
            primeira: agora(), ultima: agora(), curva, curva_som: k(0.86), curva_celular: k(0.78), curva_computador: k(0.22),
            por_aparelho: [{ nome: 'celular', pessoas: Math.round(pessoas * 0.78), media_seg: 140, botao: 60, clicou: 48 }, { nome: 'computador', pessoas: Math.round(pessoas * 0.22), media_seg: 190, botao: 25, clicou: 21 }],
            por_origem: [{ canal: 'anuncio-meta', conteudo: 'NB1 · Mil, dois mil', pessoas: Math.round(pessoas * 0.6), media_seg: 150, botao: 50, clicou: 41 }, { canal: 'instagram', conteudo: '', pessoas: Math.round(pessoas * 0.25), media_seg: 170, botao: 22, clicou: 18 }, { canal: 'direto', conteudo: '', pessoas: Math.round(pessoas * 0.15), media_seg: 120, botao: 9, clicou: 7 }],
            por_dia: Array.from({ length: 7 }, (_, i) => ({ dia: new Date(Date.now() - (6 - i) * 864e5).toISOString().slice(0, 10), pessoas: Math.round(pessoas / 7 * (0.7 + (i % 3) * 0.2)), media_seg: 130 + i * 6 })) }
        }
        const videos = p === 'v' ? [vid('victor-v2', 553.1, 15, 180, 488, [[42, 0.06], [137, 0.08], [376, 0.1]])]
          : [vid('naor-1-v1', 258.6, 9, 377, 250, [[22, 0.05], [96, 0.07]]), vid('naor-2-v1', 166, 12, 264, 157, [[30, 0.04]]), vid('naor-3-v1', 314.8, 15, 204, 301, [[60, 0.05], [200, 0.06]])]
        return espera({ videos, desde: agora(), chegaram: (p === 'v' ? { 15: 205 } : { 9: 390, 12: 280, 15: 205 }) as Record<string, number>,
          faixas: { 9: { p0: 377, p25: 312, p50: 298, p75: 288, p100: 179, som: 377, botao: 279 }, 12: { p0: 264, p25: 242, p50: 229, p75: 211, p100: 40, som: 264, botao: 209 }, 15: { p0: 204, p25: 199, p50: 189, p75: 182, p100: 66, som: 204, botao: 158 } } })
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
    // ?dados=tiktok (04/12/2026): o funil orgânico do TikTok (lab-dados/funil-tiktok.json)
    const d0 = new URLSearchParams(location.search).get('dados'), qual = d0 === 'victor' || d0 === 'tiktok' ? d0 : 'naor'
    void fetch(`/lab-dados/funil-${qual}.json`).then((r) => r.json()).then((d: { mapa: Mapa; blocos: Bloco[]; ligacoes: Ligacao[] }) => {
      api.semear?.(d)
      setPronto(true)
    }).catch(() => setPronto(true))
  }, [api, pronto])
  if (!pronto) return null
  return <div style={{ padding: 20 }}><EditorDeFunil api={api} parceiros={[{ codigo: 'n', nome: 'Naor (/n)' }, { codigo: 'v', nome: 'Victor (/v)' }]} /></div>
}
