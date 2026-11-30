/**
 * Os ícones de traço, em vetor, com o mesmo desenho do menu lateral
 * (WorkspaceNav): 24x24, traço de 1,7, pontas redondas, cor do texto.
 *
 * Nasceu em 18/10/2026, na revisão visual da GlobalFly. A Administração
 * usava caracteres soltos como ícone ("▣", "◇", "↻", "✉", "⌕"...): cada
 * fonte desenha um de um jeito, alguns viram emoji colorido no iPhone, e o
 * "▣" dentro de um quadrado cinza parecia ícone quebrado. Um vetor fica igual
 * em qualquer fonte, tema ou marca.
 *
 * O tamanho vem do CSS (`.icone-traco` mede 1.15em; quem está dentro de uma
 * caixinha de ícone ganha medida própria). Sempre decorativo: o texto ao
 * lado é quem diz o que o botão faz.
 */
const TRACOS = {
  inicio: 'M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6',
  estudo: 'M2 9l10-5 10 5-10 5zM6 11v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5M22 9v6',
  psicologia: 'M9 3a4 4 0 00-4 4 3.5 3.5 0 00-2 3.2A3.5 3.5 0 005 13.4V15a4 4 0 004 4h1V3zM14 3a4 4 0 014 4 3.5 3.5 0 012 3.2 3.5 3.5 0 01-2 3.2V15a4 4 0 01-4 4h-1V3zM10 9H7M10 14H7.5M13 9h3M13 14h2.5',
  inteligencia: 'M11 3.05A9 9 0 1020.95 13H11zM14 3.5A7 7 0 0120.5 10H14z',
  leads: 'M3 4h18l-7 8v6l-4 2v-8z',
  parceiros: 'M8 11a3 3 0 100-6 3 3 0 000 6zM2 20c0-3 2.7-5 6-5s6 2 6 5M16 11a3 3 0 100-6M18 15c2.3.4 4 2.2 4 5',
  emails: 'M3 6h18v12H3zM3 7l9 6 9-6',
  clientes: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21v-1a6 6 0 0112 0v1M16 3.5a4 4 0 010 7.5M22 21v-1a6 6 0 00-4-5.6',
  resultados: 'M3 17l5-6 4 3 9-11M16 3h5v5',
  movimentacoes: 'M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4',
  acesso: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21v-1a6 6 0 0112 0v1M19 8v6M16 11h6',
  aulas: 'M3 5h7l2 2 2-2h7v15h-7l-2 1-2-1H3zM12 7v14',
  robos: 'M5 7h14v13H5zM12 3v4M8 12h1m6 0h1M9 16h6',
  planos: 'M12 3l9 4.5-9 4.5-9-4.5zM3 12l9 4.5 9-4.5M3 16.5l9 4.5 9-4.5',
  produtos: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9',
  comissoes: 'M12 3v18M17 7H9.5a3 3 0 000 6h5a3 3 0 010 6H6',
  // a fatura do compartilhamento de receita (11/11/2026): um recibo com o picote embaixo
  fatura: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3',
  monitoramento: 'M3 5h18v11H3zM8 20h8M12 16v4M6 13l3-3 2 2 4-5 3 3',
  // a Central ao vivo: a antena transmitindo (um ponto com duas ondas de cada lado)
  aovivo: 'M12 12h.01M8.5 15.5a5 5 0 010-7M15.5 8.5a5 5 0 010 7M5.6 18.4a9 9 0 010-12.8M18.4 5.6a9 9 0 010 12.8',
  insights: 'M4 19h16M6 16V10m4 6V6m4 10v-4m4 4V8',
  organizacao: 'M4 4h4.5v16H4zM9.75 4h4.5v11h-4.5zM15.5 4H20v7h-4.5z',
  // o editor de funis (30/11/2026): três blocos ligados
  funil: 'M3 5h6v4H3zM15 10h6v4h-6zM3 15h6v4H3zM9 7h2.5a1.5 1.5 0 0 1 1.5 1.5v6A1.5 1.5 0 0 1 11.5 16H9M13 12h2',
  atualizar: 'M20 12a8 8 0 11-2.34-5.66M20 4v5h-5',
  buscar: 'M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4',
  mais: 'M12 5v14M5 12h14',
  certo: 'M5 12.5l4.5 4.5L19 7',
  info: 'M12 3a9 9 0 110 18 9 9 0 010-18zM12 11v5M12 8h.01',
  play: 'M8 5.5v13l10.5-6.5z',
  relogio: 'M12 3a9 9 0 110 18 9 9 0 010-18zM12 7v5l3 2',
  escada: 'M4 20h4v-4h4v-4h4V8h4',
  entrada: 'M12 3a9 9 0 110 18 9 9 0 010-18zM12 12V3M12 12l6.4 6.4',
  simulacao: 'M3 12c3-6 6-6 9 0s6 6 9 0',
  estrela: 'M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z',
  suporte: 'M4 5h16v11H9l-5 4zM8 9.5h8M8 12.5h5',
  // Administração › Anúncios (02/11/2026): o megafone
  megafone: 'M4 10.5v3a1 1 0 0 0 1 1h2l5.5 4V5.5L7 9.5H5a1 1 0 0 0-1 1zM16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11',
  // Administração › Notificações (02/11/2026): o sino
  sino: 'M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.6 2H4.9l1.6-2zM10 20.5a2 2 0 0 0 4 0',
  // stories: o anel tracejado com o play dentro (08/11/2026)
  stories: 'M12 3a9 9 0 0 1 9 9M21 12a9 9 0 0 1-9 9M12 21a9 9 0 0 1-9-9M3 12a9 9 0 0 1 9-9M10.2 8.8l5 3.2-5 3.2z',
  // Administração › Central de rastreio (04/11/2026): o radar
  radar: 'M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5M12 12l6.5-6.5M12 11a1 1 0 1 0 0 2',
  // Administração › WhatsApp (05/11/2026): o balão com o fone, como o do aplicativo
  whatsapp: 'M4.2 19.8l1.2-3.9A8.2 8.2 0 1 1 8.4 18.7zM9.2 8.4c.2-.5.9-.6 1.2-.1l.8 1.4c.2.3.1.7-.2.9l-.5.4c.5 1.1 1.3 1.9 2.4 2.4l.4-.5c.2-.3.6-.4.9-.2l1.4.8c.5.3.4 1-.1 1.2-2.9 1.3-7.6-3.4-6.3-6.3z',
  // Administração › Financeiro (11/11/2026): a carteira e o cadeado da senha do financeiro
  financeiro: 'M4 7.5A2.5 2.5 0 0 1 6.5 5H17v3M4 7.5V17a2 2 0 0 0 2 2h14V8H6.5A2.5 2.5 0 0 1 4 5.5M16 13.5h.01',
  cadeado: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3M12 14.5v2.5',
} as const

/** Os que se desenham cheios: um "play" vazado parece botão desligado. */
const CHEIOS: ReadonlySet<string> = new Set(['play'])

export type NomeIcone = keyof typeof TRACOS

export function Icone({ nome, className = '' }: { nome: NomeIcone; className?: string }) {
  return (
    <svg className={`icone-traco ${className}`.trim()} viewBox="0 0 24 24" aria-hidden="true" focusable="false"
      fill={CHEIOS.has(nome) ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d={TRACOS[nome]} />
    </svg>
  )
}
