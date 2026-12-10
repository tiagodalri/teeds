/**
 * O período dos números do Funil (10/12/2026, pedido do Victor: "tem que ter hoje e ontem, igual no gerenciador,
 * e personalizado pra definir as datas"). Antes era só "os últimos N dias até hoje"; agora é uma janela de/até,
 * com Ontem (o dia vira à meia-noite e a madrugada é a base do dia anterior) e datas escolhidas.
 */
import './periodo.css'

export type IdDoPeriodo = 'hoje' | 'ontem' | '7' | '30' | '90' | 'personalizado'
export interface Janela { de: string; ate: string }

/** A data local (do aparelho) de n dias atrás, AAAA-MM-DD. */
export const diaMenos = (n: number) => {
  const t = new Date(); t.setDate(t.getDate() - n)
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`
}

export const PERIODOS: ReadonlyArray<{ id: IdDoPeriodo; nome: string }> = [
  { id: 'hoje', nome: 'Hoje' }, { id: 'ontem', nome: 'Ontem' },
  { id: '7', nome: 'Últimos 7 dias' }, { id: '30', nome: 'Últimos 30 dias' }, { id: '90', nome: 'Últimos 90 dias' },
  { id: 'personalizado', nome: 'Personalizado' },
]

/** De/até do período escolhido ("Últimos 7 dias" conta hoje, como sempre contou aqui). */
export function janelaDo(id: IdDoPeriodo, escolha: Janela): Janela {
  if (id === 'hoje') return { de: diaMenos(0), ate: diaMenos(0) }
  if (id === 'ontem') return { de: diaMenos(1), ate: diaMenos(1) }
  if (id === 'personalizado') return escolha.de <= escolha.ate ? escolha : { de: escolha.ate, ate: escolha.de }
  return { de: diaMenos(Number(id) - 1), ate: diaMenos(0) }
}

/** O que estava guardado no aparelho (antes era o número de dias: 1, 7, 30, 90). */
export function periodoGuardado(v: string | null): IdDoPeriodo {
  if (v === '1') return 'hoje'
  return PERIODOS.some((p) => p.id === v) ? v as IdDoPeriodo : '30'
}

const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`
/** "10/12", "09/12" ou "01/12 a 10/12": o período em palavras curtas. */
export const rotuloDaJanela = (j: Janela) => (j.de === j.ate ? ddmm(j.de) : `${ddmm(j.de)} a ${ddmm(j.ate)}`)

/** O seletor: a lista de sempre e, em Personalizado, as duas datas logo ao lado. */
export function SeletorDePeriodo({ periodo, escolha, aoMudar, aoEscolher }: {
  periodo: IdDoPeriodo; escolha: Janela; aoMudar: (p: IdDoPeriodo) => void; aoEscolher: (j: Janela) => void
}) {
  const hoje = diaMenos(0)
  return <div className={`fjp ${periodo === 'personalizado' ? 'com-datas' : ''}`}>
    <select className="fe-sel fjp-sel" value={periodo} onChange={(e) => aoMudar(e.target.value as IdDoPeriodo)} aria-label="Período dos números">
      {PERIODOS.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
    </select>
    {periodo === 'personalizado' && <div className="fjp-datas">
      <label><span>De</span><input type="date" value={escolha.de} max={escolha.ate < hoje ? escolha.ate : hoje} onChange={(e) => e.target.value && aoEscolher({ ...escolha, de: e.target.value })} /></label>
      <label><span>Até</span><input type="date" value={escolha.ate} min={escolha.de} max={hoje} onChange={(e) => e.target.value && aoEscolher({ ...escolha, ate: e.target.value })} /></label>
    </div>}
  </div>
}
