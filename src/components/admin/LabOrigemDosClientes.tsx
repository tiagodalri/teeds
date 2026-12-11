/**
 * Laboratório (?tela=origem-clientes): a Base de clientes com a coluna Origem e o painel de origens (11/12/2026).
 * Os números do painel são os do banco em 11/12 (GlobalFly, só agregados); os clientes são de exemplo.
 */
import { useState } from 'react'
import type { ClienteRegistro, OrigensDaLista } from '../../core/teeds/clientes'
import { CelulaDaOrigem, FiltrosDaBase, SEM_FILTRO_DE_ORIGEM, type FiltroDeOrigem } from './OrigemDosClientes'
import '../admin-base-clientes.css'

const CANAIS = [['direto', 414, 229], ['instagram', 358, 121], ['anuncio-meta', 352, 59], ['sem-rastro', 143, 52], ['stories', 58, 12], ['whatsapp', 17, 10], ['busca', 17, 9], ['email', 15, 7], ['equipe', 1, 1]] as const
const ANUNCIOS: OrigensDaLista['anuncios'] = [
  { id: '52543678172676', nome: 'GF | ESCALA | NB1 | iPhone | post do campeão', campanha: 'GF | Naor | Cadastro 09/11', total: 73, deriv: 14 },
  { id: '52543678166476', nome: 'GF | ESCALA | NB1 | Android | post do campeão', campanha: 'GF | Naor | Cadastro 09/11', total: 26, deriv: 4 },
  { id: '52544572149276', nome: 'GF | ESCALA 2 | NB1 Presente (post 2) | Semelhante perfil IG', campanha: 'GF | Naor | Cadastro 09/11', total: 25, deriv: 3 },
  { id: '52543357190676', nome: 'GF | NB2 | Quente', campanha: 'GF | Naor | Cadastro 09/11', total: 22, deriv: 2 },
  { id: '52543376361876', nome: 'GF | NB1 | Aberto 20+', campanha: 'GF | Naor | Cadastro 09/11', total: 12, deriv: 4 },
  { id: 'link_in_bio', nome: null, campanha: 'GF | Naor | Cadastro 09/11', total: 1, deriv: 0 },
]
const TUDO: OrigensDaLista = {
  canais: CANAIS.map(([canal, total, deriv]) => ({ canal, total, deriv })),
  campanhas: [['(sem campanha)', 892, 393], ['GF | Naor | Cadastro 09/11', 262, 45], ['superlive-29-11', 76, 21], ['GF | Victor | Cadastro 09/11', 53, 11], ['cadastro-planos', 27, 14], ['GF | Naor | Assinatura · Público aberto | 19/11', 26, 2], ['atendimento-victor', 8, 6]]
    .map(([campanha, total, deriv]) => ({ campanha: campanha as string, total: total as number, deriv: deriv as number })),
  anuncios: ANUNCIOS,
  inteligentes: { 'nunca-entrou': 590, 'sem-deriv': 287, 'sem-saldo': 265, 'com-saldo': 132, esfriando: 573, novos: 36 },
  resumo: { total: 1375, acessaram: 785, deriv: 500, comSaldo: 132, markup: 8737.40, baseTotal: 1375, baseDeriv: 500 },
  melhorAnuncio: { id: '52543376361876', nome: 'GF | NB1 | Aberto 20+', total: 12, deriv: 4 },
}
const CAMPANHA: OrigensDaLista = {
  ...TUDO,
  campanhas: TUDO.campanhas.filter((c) => c.campanha.startsWith('GF |')),
  inteligentes: { 'nunca-entrou': 176, 'sem-deriv': 41, 'sem-saldo': 26, 'com-saldo': 8, esfriando: 69, novos: 0 },
  resumo: { total: 262, acessaram: 86, deriv: 45, comSaldo: 8, markup: 284.33, baseTotal: 1375, baseDeriv: 500 },
}

const hoje = Date.now()
const dias = (n: number, h = 0) => new Date(hoje - n * 864e5 - h * 36e5).toISOString()
const base = (i: number, nome: string, parceiro: string | null, acessos: number): ClienteRegistro => ({
  userId: `u${i}`, nome, email: `${nome.split(' ')[0].toLowerCase()}.exemplo@gmail.com`, telefone: `+55119${String(80000000 + i * 1371).slice(0, 8)}`, cpf: null,
  criadoEm: dias(i % 4, i), vistoEm: dias(i % 3), planoId: 'gf-member', statusAcesso: 'ativo', acessoInicio: null, acessoExpiraEm: null, observacoes: null,
  totalAcessos: acessos, tempoTotalSegundos: acessos * 400, fusoHorario: null, idioma: null, categoria: 'gold', parceiro, markupTotal: i % 3 ? null : 1.25 * i,
})
const CLIENTES: ClienteRegistro[] = [
  { ...base(1, 'Rafael Moura', 'n', 0), origem: { canal: 'anuncio-meta', campanha: 'GF | Naor | Cadastro 09/11', anuncioId: '52543678172676', anuncioNome: 'GF | ESCALA | NB1 | iPhone | post do campeão', primeiraEm: dias(3, 5), dispositivo: 'celular', navegador: 'instagram', visitas: 2, pagina: 'https://globalflytrade.com/n/trafego/?utm_source=meta' } },
  { ...base(2, 'Juliana Prado', 'n', 0), origem: { canal: 'anuncio-meta', campanha: 'GF | Naor | Cadastro 09/11', anuncioId: '52543678166476', anuncioNome: 'GF | ESCALA | NB1 | Android | post do campeão', primeiraEm: dias(4, 2), ultimaEm: dias(2, 9), dispositivo: 'celular', navegador: 'instagram', visitas: 3, pagina: 'https://globalflytrade.com/n/trafego/', ultimo: { canal: 'stories', link: 'sl-naor-stories' } } },
  { ...base(3, 'Bruno Tavares', 'v', 5), origem: { canal: 'stories', campanha: 'superlive-29-11', link: 'sl-victor-stories', linkNome: 'Stories do Victor', primeiraEm: dias(9), dispositivo: 'celular', navegador: 'instagram', visitas: 1, pagina: 'https://globalflytrade.com/v/superlive/' } },
  { ...base(4, 'Carla Nogueira', 'v', 11), origem: { canal: 'anuncio-meta', via: 'whatsapp', campanha: 'GF | Victor | VSL /v/trafego | Benz | ABO | Públicos 4 e 2 | 08/12', anuncioId: '120251184694700083', anuncioNome: 'REACTY | Victor', conjunto: 'PÚBLICO 4 | FXCM | H 25-55 A+ | Contato | R$100', conversaEm: dias(2, 3), primeiraEm: dias(2, 3), link: 'wpp-atendimento', pagina: 'https://globalflytrade.com/v/inicio?o=wpp-atendimento' } },
  { ...base(5, 'Diego Fernandes', 'n', 3), origem: { canal: 'instagram', origem: 'ig', meio: 'social', conteudo: 'link_in_bio', primeiraEm: dias(6), dispositivo: 'celular', navegador: 'instagram' } },
  { ...base(6, 'Érica Lima', null, 8), origem: { canal: 'direto', primeiraEm: dias(12), dispositivo: 'computador', navegador: 'chrome', visitas: 4 } },
  { ...base(7, 'Fábio Rocha', 'v', 2), origem: { canal: 'email', campanha: 'superlive-29-11', link: 'sl-victor-email-4', linkNome: 'E-mail 4 da Super Live (Victor)' } },
  { ...base(8, 'Gabriela Souza', 'n', 1), origem: { canal: 'sem-rastro' } },
]

export default function LabOrigemDosClientes() {
  const [filtro, setFiltro] = useState<FiltroDeOrigem>(SEM_FILTRO_DE_ORIGEM)
  const [busca, setBusca] = useState('')
  const [status, setStatus] = useState('todos')
  const [ordem, setOrdem] = useState('cadastro')
  const mudar = (f: Partial<FiltroDeOrigem>) => setFiltro((a) => ({ ...a, ...f }))
  const origens = filtro.campanha ? CAMPANHA : TUDO
  const linhas = CLIENTES.filter((c) => (!filtro.canal || c.origem?.canal === filtro.canal) && (!filtro.campanha || c.origem?.campanha === filtro.campanha)
    && (!filtro.anuncio || c.origem?.anuncioId === filtro.anuncio) && (filtro.inteligente !== 'nunca-entrou' || c.totalAcessos === 0))
  return <div style={{ padding: 24, maxWidth: 1440, margin: '0 auto' }}>
    <section className="admin-card full adm-base-clientes">
      <header><div><span className="rot">Base completa</span><h3>1.375 clientes cadastrados</h3></div></header>
      <FiltrosDaBase busca={busca} setBusca={setBusca} status={status} setStatus={setStatus} ordem={ordem} setOrdem={setOrdem} total={1375} filtrados={filtro.canal || filtro.campanha || filtro.inteligente ? origens.resumo.total : 1375}
        ativos={1290} expirados={12} origens={origens} filtro={filtro} mudar={mudar} exportar={async () => linhas} />
      <div className="adm-tabela">
        <div className="adm-linha cab adm-cab-ordem">{['Cliente', 'Origem', 'Plano', 'Status', 'Último acesso', 'Saldo real Deriv', 'Markup gerado', 'Cadastro'].map((t) => <span key={t}><button type="button">{t}<i aria-hidden>↕</i></button></span>)}<span /></div>
        {linhas.map((c) => <button className="adm-linha" key={c.userId} type="button">
          <span className="adm-pessoa"><i>{(c.nome ?? '?')[0]}</i><b>{c.nome}<small>{c.email}</small></b></span>
          <span className="adm-origem"><CelulaDaOrigem cliente={c} filtrar={mudar} /></span>
          <span>GF Member</span><span><em className="adm-status ativo">ativo</em></span>
          <span className="adm-acesso">{c.totalAcessos > 0 ? <><b>{new Date(c.vistoEm).toLocaleString('pt-BR').slice(0, 17)}</b><small>{c.totalAcessos} acessos</small></> : <em className="adm-nunca">Nunca acessou</em>}</span>
          <span>Não conectada</span><span>{c.markupTotal ? `US$ ${c.markupTotal.toFixed(2)}` : '—'}</span><span>{new Date(c.criadoEm).toLocaleDateString('pt-BR')}</span><span className="adm-seta">›</span>
        </button>)}
      </div>
    </section>
  </div>
}
