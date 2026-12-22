import { useMemo, useState } from 'react'
import { PessoasDoFunil, PASSOS, PASSOS_DO_CADASTRO } from './Pessoas'
import type { DetalheDaPessoa, FunilApi, PessoaDoFunil } from '../../core/teeds/funil'
import './editor-funil.css'

/** Laboratório (?tela=pessoas): a janela das pessoas do funil com gente de mentira. */
const h = (min: number) => new Date(Date.now() - min * 6e4).toISOString()
const NOMES = ['Lucas Fernando Alves', 'Jefferson Maicon de Souza', 'Paulo Oliveira Cavalheiro', 'Fábio Sousa', 'Marcelo', 'Luciene Rodrigues', 'Tales Ziemer', 'Bruno Abreu', 'Leo Chaves', 'Marina', 'Ruan', 'Gabriel Lopes', 'Flavio Marques', 'Renan Peres']
const ANUNCIOS = ['IRL-4 | Victor', 'REACTY | Victor', 'FOFOCA-4 | Victor']
function gente(): PessoaDoFunil[] {
  const l: PessoaDoFunil[] = []
  for (let i = 0; i < 64; i++) {
    // quanto mais adiante, menos gente: 64 chegam, uns 3 terminam
    const ate = i < 3 ? 11 : i < 5 ? 9 : i < 9 ? 7 : i < 14 ? 6 : i < 18 ? 5 : i < 22 ? 4 : i < 30 ? 3 : i < 33 ? 2 : i < 40 ? 1 : 0
    const base = 30 + i * 37
    const t: PessoaDoFunil['t'] = {}
    PASSOS.forEach((p, k) => { if (k <= ate) t[p.id] = h(base - k * (k < 6 ? 2 : 35)) })
    const lead = ate >= 6
    l.push({
      chave: lead ? `55119${String(80000000 + i * 7919).slice(0, 8)}` : `vis${i}`, visitante: `vis${i}`, telefone: lead ? (i === 1 || i === 2 ? `000${123450000000 + i}` : `55119${String(80000000 + i * 7919).slice(0, 8)}`) : null,
      // 21/12/2026: um sem número que já teve o número confirmado e um que ainda está só com o código
      numero: i === 1 ? '5511980007919' : null,
      nome: lead && i < 6 ? NOMES[i] : lead ? NOMES[i % NOMES.length].split(' ')[0] : null, nomeWhatsapp: lead ? NOMES[i % NOMES.length].split(' ')[0] : null,
      email: lead && ate >= 9 ? `${NOMES[i % NOMES.length].split(' ')[0].toLowerCase()}@exemplo.com` : null, userId: null,
      anuncio: '12025118419174008' + (i % 3), anuncioNome: ANUNCIOS[i % 3], conjunto: 'PÚBLICO 4 | FXCM | H 25-55 A+', campanha: 'GF | Victor | VSL /v/trafego | 08/12',
      dispositivo: i % 7 === 0 ? 'computador' : 'celular', navegador: i % 3 === 0 ? 'instagram' : 'chrome', visitas: 1 + (i % 3),
      t, vslPct: ate >= 3 ? [25, 50, 75, 100][i % 4] : null, deposito: ate >= 9 ? [26.26, 12.25, 17.33][i % 3] : null,
      msgsRecebidas: lead ? 2 + (i % 5) : null, msgsEnviadas: lead ? 8 + (i % 6) : null, msgsEquipe: lead && i % 4 === 0 ? 1 : null,
      ultimaEm: t[PASSOS[ate].id] ?? null,
    })
  }
  return l
}
/** ?tela=pessoas&tipo=cadastro: o funil de cadastro (webinário do Naor) */
function genteDoCadastro(): PessoaDoFunil[] {
  const origens = ['meta', 'ig', null, 'email', 'instagram']
  return Array.from({ length: 48 }, (_, i) => {
    const ate = i < 6 ? 4 : i < 10 ? 3 : i < 30 ? 2 : i < 40 ? 1 : 0
    const t: PessoaDoFunil['t'] = {}
    PASSOS_DO_CADASTRO.forEach((p, k) => { if (k <= ate) t[p.id] = h(60 + i * 95 - k * 20) })
    const nome = NOMES[i % NOMES.length]
    return {
      chave: `lead${i}`, visitante: null, telefone: `55119${String(70000000 + i * 6151).slice(0, 8)}`, nome, nomeWhatsapp: null,
      email: `${nome.split(' ')[0].toLowerCase()}${i}@exemplo.com`, userId: null,
      anuncio: i % 5 === 0 ? '120251' : null, anuncioNome: i % 5 === 0 ? 'NB1 · Mil, dois mil' : null, conjunto: null, campanha: i % 5 === 0 ? 'GF | Naor | Cadastro' : null,
      dispositivo: null, navegador: null, visitas: 1 + (i % 2), t, vslPct: null, deposito: null, msgsRecebidas: null, msgsEnviadas: null, msgsEquipe: null,
      ultimaEm: t[PASSOS_DO_CADASTRO[ate].id] ?? null,
      origem: origens[i % origens.length], meio: i % 2 ? 'social' : null, pagina: '/n/inicio', temperatura: ['frio', 'morno', 'quente'][i % 3], pontos: 45 + (i % 4) * 11,
      exCliente: i % 4 === 0 ? true : i % 4 === 1 ? false : null, produtos: i % 4 === 0 ? ['OMNI'] : [], plano: ate >= 2 ? 'treino' : null, vistoEm: ate >= 2 ? h(30 + i) : null, acessos: ate >= 2 ? 1 + (i % 6) : null, notificacoes: i % 9 === 0,
    }
  })
}
const DETALHE: DetalheDaPessoa = {
  respostas: [
    { etapa: 1, pergunta: 'Qual a sua idade?', resposta: '36-50 anos' },
    { etapa: 2, pergunta: 'Você já investe hoje?', resposta: 'Sim' },
    { etapa: 4, pergunta: 'Quanto você teria para começar?', resposta: 'De R$ 2.000 a R$ 10.000' },
    { etapa: 13, pergunta: 'Se for aceito, você promete seguir exatamente o que for ensinado sem inventar moda?', resposta: 'Sim, eu vou seguir tudo à risca.' },
  ],
  primeiraMsg: 'Opa Victor, assisti o vídeo agora e gostaria de participar do projeto!',
  comprovantes: [], visitas: 2, primeiraVisitaEm: h(900), lembrete2h: h(400), lembrete20h: null,
}

export default function LabPessoas() {
  const cadastro = new URLSearchParams(location.search).get('tipo') === 'cadastro'
  const [fonte, setFonte] = useState<string | null>(cadastro ? 'contas' : 'quiz_concluiram')
  const api = useMemo(() => {
    const lista = cadastro ? genteDoCadastro() : gente()
    const espera = <T,>(v: T) => new Promise<T>((r) => setTimeout(() => r(v), 300))
    return { pessoas: () => espera(lista), pessoa: () => espera(DETALHE) } as unknown as FunilApi
  }, [cadastro])
  return <div className="fe" style={{ minHeight: '100vh', padding: 40 }}>
    <button type="button" className="fe-btn" onClick={() => setFonte(cadastro ? 'contas' : 'quiz_concluiram')}>Abrir as pessoas</button>
    {fonte && <PessoasDoFunil api={api} parceiro="v" de="2026-12-08" ate="2026-12-09" periodo="desde 08/12" fonte={fonte} tipo={cadastro ? 'cadastro' : 'quiz'} aoFechar={() => setFonte(null)} />}
  </div>
}
