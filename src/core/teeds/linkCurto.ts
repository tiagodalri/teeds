/*
  Link curto da Divulgação (27/11/2026). Victor: "está horrível esse link para mandar
  para a galera no direct, está muito grande". O link marcado era
  globalflytrade.com/v?utm_source=instagram&utm_medium=bio&utm_campaign=cadastro-planos.

  Agora cada combinação de rede + lugar do post (+ plano) tem um endereço curto de
  verdade, montado no build (vite.config.ts) como página estática:
    globalflytrade.com/v/ib        Instagram, link da bio
    globalflytrade.com/v/id-black  Instagram, direct, direto no Black
  A página curta só encaminha para o mesmo destino do link longo, com as MESMAS
  marcações utm (a central de rastreio, o clique do parceiro e o cadastro leem igual).
  Este arquivo não importa nada: o vite.config usa as mesmas tabelas.
*/

export const CAMPANHA_DO_CADASTRO = 'cadastro-planos'

/** rede = utm_source; letra = 1ª letra do código curto */
export const REDES_DO_LINK = [
  { id: 'instagram', nome: 'Instagram', letra: 'i' },
  { id: 'whatsapp', nome: 'WhatsApp', letra: 'w' },
  { id: 'youtube', nome: 'YouTube', letra: 'y' },
  { id: 'tiktok', nome: 'TikTok', letra: 't' },
  { id: 'telegram', nome: 'Telegram', letra: 'g' },
] as const

/** lugar do post = utm_medium; letra = 2ª letra do código curto */
export const FORMATOS_DO_LINK = [
  { id: 'bio', nome: 'Link da bio', letra: 'b' },
  { id: 'stories', nome: 'Stories', letra: 's' },
  { id: 'post', nome: 'Post ou Reels', letra: 'p' },
  { id: 'direct', nome: 'Direct ou conversa', letra: 'd' },
  { id: 'grupo', nome: 'Grupo ou comunidade', letra: 'g' },
] as const

/** planos com link próprio ("Direto no Gold"); vão no fim do código: /v/id-gold */
export const PLANOS_DO_LINK = ['gold', 'black', 'prestige'] as const

export type CodigoCurto = { codigo: string; utm: Record<string, string>; plano: string | null }

/** Código curto de uma combinação (sem a barra do parceiro), ou null se não houver. */
export function codigoCurto(rede: string, formato: string, plano: string | null = null): string | null {
  const r = REDES_DO_LINK.find((x) => x.id === rede)
  const f = FORMATOS_DO_LINK.find((x) => x.id === formato)
  if (!r || !f) return null
  if (plano && !(PLANOS_DO_LINK as readonly string[]).includes(plano)) return null
  return `${r.letra}${f.letra}${plano ? `-${plano}` : ''}`
}

/** Marcações que o link longo levava; as mesmas que a página curta põe no destino. */
export function marcacoes(rede: string, formato: string, plano: string | null = null): Record<string, string> {
  const m: Record<string, string> = { utm_source: rede, utm_medium: formato, utm_campaign: CAMPANHA_DO_CADASTRO }
  if (plano) m.utm_content = `plano-${plano}`
  return m
}

/** Todas as combinações, para o build gerar uma página por código. */
export function todosOsCodigosCurtos(): CodigoCurto[] {
  const lista: CodigoCurto[] = []
  for (const r of REDES_DO_LINK) for (const f of FORMATOS_DO_LINK) for (const plano of [null, ...PLANOS_DO_LINK]) {
    lista.push({ codigo: codigoCurto(r.id, f.id, plano)!, utm: marcacoes(r.id, f.id, plano), plano })
  }
  return lista
}

/*
  Super Live (27/11/2026, Tiago: "o link da superlive também, vários canais, tudo trackeado,
  interligado com a Divulgação, no formato curto"). Os links de cada canal já existem na Central
  de rastreio (rastreio_links sl-<nome>-<canal>) e o painel da Super Live (Administração › Leads)
  conta por eles. O curto /v/sl-direct só abre /v/superlive/?o=sl-victor-direct: o mesmo código.
*/
export const CANAIS_DA_SUPERLIVE = [
  { id: 'stories', nome: 'Stories' },
  { id: 'bio', nome: 'Bio do Instagram' },
  { id: 'direct', nome: 'Direct do Instagram' },
  { id: 'manychat', nome: 'ManyChat' },
  { id: 'telegram', nome: 'Telegram' },
  { id: 'comunidade', nome: 'Comunidade do WhatsApp' },
  { id: 'whatsapp', nome: 'WhatsApp direto' },
] as const

/** Nome do parceiro nos códigos da Central (sl-victor-…); parceiro fora daqui não tem links da Super Live. */
const NOME_NOS_CODIGOS: Record<string, string> = { v: 'victor', n: 'naor' }

export function temLinksDaSuperLive(parceiro: string): boolean { return parceiro in NOME_NOS_CODIGOS }

/** Código curto (sl-direct) e o ?o= da Central (sl-victor-direct) de cada canal. */
export function linksDaSuperLive(parceiro: string): Array<{ curto: string; o: string; canal: string; nome: string }> {
  const nome = NOME_NOS_CODIGOS[parceiro]
  if (!nome) return []
  return CANAIS_DA_SUPERLIVE.map((c) => ({ curto: `sl-${c.id}`, o: `sl-${nome}-${c.id}`, canal: c.id, nome: c.nome }))
}

/*
  Funil do webinário (01/12/2026, Tiago: "todos os links desse funil trackeados, com utm, na pegada dos
  links curtos; cada link de cada mensagem, de cada e-mail, de cada página").
  1) Divulgação por canal: /n/a-ib abre /n/aula/ com utm_source=instagram&utm_medium=bio&utm_campaign=webinario
     (a = aula; as letras da rede e do lugar do post são as mesmas dos links de cadastro).
  2) Régua de mensagens: cada mensagem tem o seu link, /n/r/vespera, que abre a página certa do funil com
     utm_source = whatsapp ou email, utm_medium = regua, utm_campaign = webinario, utm_content = o código.
     O que vier na barra segue junto (ex.: utm_term com o id da pessoa, posto por quem envia).
  O build (vite.config.ts) gera uma página curta por código, no /n e no /v.
*/
export const CAMPANHA_DO_WEBINARIO = 'webinario'

export type LinkDoWebinario = { curto: string; utm: Record<string, string>; rede: string; formato: string }

/** Os links de divulgação da aula do webinário, um por rede e lugar do post. */
export function linksDoWebinario(): LinkDoWebinario[] {
  const lista: LinkDoWebinario[] = []
  for (const r of REDES_DO_LINK) for (const f of FORMATOS_DO_LINK) {
    lista.push({ curto: `a-${r.letra}${f.letra}`, rede: r.id, formato: f.id, utm: { utm_source: r.id, utm_medium: f.id, utm_campaign: CAMPANHA_DO_WEBINARIO } })
  }
  return lista
}

/** Código curto do link da aula para uma rede e um lugar do post (sem a barra do parceiro). */
export function curtoDoWebinario(rede: string, formato: string): string | null {
  return linksDoWebinario().find((l) => l.rede === rede && l.formato === formato)?.curto ?? null
}

export type PaginaDoWebinario = 'aula' | 'horario' | 'confirmado' | 'sala' | 'planos' | 'ativar' | 'pronto'
export type LinkDaRegua = { codigo: string; nome: string; canal: 'whatsapp' | 'email'; pagina: PaginaDoWebinario }

/** Cada mensagem da régua do webinário, com a página que o link dela abre. */
export const LINKS_DA_REGUA: readonly LinkDaRegua[] = [
  { codigo: 'confirmacao', nome: 'Confirmação da inscrição (trocar o horário)', canal: 'whatsapp', pagina: 'horario' },
  { codigo: 'inscricao', nome: 'E-mail: inscrição confirmada', canal: 'email', pagina: 'confirmado' },
  { codigo: 'horario', nome: 'Falta escolher o seu horário', canal: 'whatsapp', pagina: 'horario' },
  { codigo: 'vespera', nome: 'Lembrete da véspera', canal: 'whatsapp', pagina: 'sala' },
  { codigo: '1h', nome: 'Lembrete 1 hora antes', canal: 'whatsapp', pagina: 'sala' },
  { codigo: '10min', nome: 'Link da aula (10 minutos antes)', canal: 'whatsapp', pagina: 'sala' },
  { codigo: '10min-email', nome: 'E-mail: o link da aula', canal: 'email', pagina: 'sala' },
  { codigo: 'comecou', nome: 'Já começou', canal: 'whatsapp', pagina: 'sala' },
  { codigo: 'perdeu', nome: 'Não conseguiu entrar', canal: 'whatsapp', pagina: 'horario' },
  { codigo: 'saiu', nome: 'Saiu antes da oferta', canal: 'whatsapp', pagina: 'planos' },
  { codigo: 'compra', nome: 'Compra aprovada', canal: 'whatsapp', pagina: 'pronto' },
  { codigo: 'acesso', nome: 'Depois da aula', canal: 'whatsapp', pagina: 'ativar' },
  { codigo: 'acesso-email', nome: 'E-mail: o seu acesso', canal: 'email', pagina: 'ativar' },
  { codigo: 'print', nome: 'Lembrete das 24 h', canal: 'whatsapp', pagina: 'ativar' },
  { codigo: 'liberado', nome: 'Acesso liberado', canal: 'whatsapp', pagina: 'pronto' },
  { codigo: 'liberado-email', nome: 'E-mail: acesso liberado', canal: 'email', pagina: 'pronto' },
  { codigo: 'duvida', nome: 'Ficou alguma dúvida?', canal: 'whatsapp', pagina: 'planos' },
  { codigo: 'resumo', nome: 'E-mail: a aula em 3 pontos', canal: 'email', pagina: 'planos' },
  { codigo: 'de-novo', nome: 'Assistir de novo', canal: 'whatsapp', pagina: 'horario' },
  { codigo: 'ajuda', nome: 'Ajuda para abrir a conta', canal: 'whatsapp', pagina: 'ativar' },
  { codigo: 'ultimo-gold', nome: 'Último lembrete do Gold', canal: 'whatsapp', pagina: 'ativar' },
  { codigo: 'proxima', nome: 'Próxima turma', canal: 'whatsapp', pagina: 'horario' },
  { codigo: 'convite', nome: 'E-mail: último convite', canal: 'email', pagina: 'horario' },
  { codigo: 'pagamento', nome: 'Ficou algo no pagamento?', canal: 'whatsapp', pagina: 'planos' },
] as const

/** As marcações que o link curto de uma mensagem põe no destino. */
export function marcacoesDaRegua(m: LinkDaRegua): Record<string, string> {
  return { utm_source: m.canal, utm_medium: 'regua', utm_campaign: CAMPANHA_DO_WEBINARIO, utm_content: m.codigo }
}

/*
  Atendimento no WhatsApp (08/12/2026, Tiago: "precisa ser tudo trackeado e naquele formato de link mais
  curto, pra não ficar aquele link gigantesco na conversa"). Cada link que o atendimento do parceiro manda
  tem o seu endereço curto:
    globalflytrade.com/v/corretora    abrir a conta na corretora (Etapa 1)
    globalflytrade.com/v/entrar       login do primeiro acesso
    globalflytrade.com/v/acesso       boas-vindas (Etapa 3)
    globalflytrade.com/v/grupo        comunidade do WhatsApp (Etapa 3)
    globalflytrade.com/v/plataforma   o link que a I.A. manda no meio da conversa
    globalflytrade.com/v/conta        para o lead que já tinha conta na plataforma
  Todos levam utm_source=whatsapp, utm_medium=atendimento, utm_campaign=atendimento-<parceiro> e o
  utm_content da mensagem. O que vier depois do "?" sem nome (/v/corretora?1072324143) é o código do lead
  no NicoChat e vira utm_term: é assim que se sabe QUEM clicou.
  Corretora e grupo saem do site: a página curta anota o clique em /publico/visita antes de encaminhar.
  O build (vite.config.ts) gera uma página por código, só para o parceiro que tem atendimento.
*/
export type LinkDoAtendimento = { codigo: string; nome: string; conteudo: string; destino: 'plataforma' | 'corretora' | 'comunidade' }

export const LINKS_DO_ATENDIMENTO: readonly LinkDoAtendimento[] = [
  { codigo: 'corretora', nome: 'Etapa 1: abrir a conta na corretora', conteudo: 'corretora', destino: 'corretora' },
  { codigo: 'entrar', nome: 'Login do primeiro acesso', conteudo: 'credenciais', destino: 'plataforma' },
  { codigo: 'acesso', nome: 'Etapa 3: entrar na plataforma', conteudo: 'etapa-3', destino: 'plataforma' },
  { codigo: 'grupo', nome: 'Etapa 3: comunidade do WhatsApp', conteudo: 'comunidade', destino: 'comunidade' },
  { codigo: 'plataforma', nome: 'Link que a I.A. manda na conversa', conteudo: 'assistente', destino: 'plataforma' },
  { codigo: 'conta', nome: 'Lead que já tinha conta: entrar', conteudo: 'conta-existente', destino: 'plataforma' },
] as const

/** O que muda de um parceiro para o outro: a campanha e os dois endereços de fora do site. */
export type AtendimentoDoParceiro = { campanha: string; corretora: string; comunidade: string }

export const ATENDIMENTO_DOS_PARCEIROS: Record<string, AtendimentoDoParceiro> = {
  // corretora = o link de afiliado da Deriv direto (08/12/2026, Tiago: "pode tirar o bitly"); era bit.ly/aberturadecontaderiv,
  // que só encaminhava para este mesmo endereço
  v: { campanha: 'atendimento-victor', corretora: 'https://t.deriv.link/?t=AYTXZHG2MTKA', comunidade: 'https://chat.whatsapp.com/KWk0g33mPzYL6ZUqU89Xue' },
  // 09/12/2026: o funil do WhatsApp do Naor (11 92706-7387), cópia do do Victor: afiliado e grupo dele (os de marcas.ts)
  n: { campanha: 'atendimento-naor', corretora: 'https://t.deriv.link?t=X8KDME25M85P', comunidade: 'https://chat.whatsapp.com/L3ITpIcORkG57tf1aIYnlp' },
}

/** As marcações que o link curto de uma mensagem do atendimento põe no destino. */
export function marcacoesDoAtendimento(parceiro: string, l: LinkDoAtendimento): Record<string, string> {
  return { utm_source: 'whatsapp', utm_medium: 'atendimento', utm_campaign: ATENDIMENTO_DOS_PARCEIROS[parceiro]?.campanha ?? `atendimento-${parceiro}`, utm_content: l.conteudo }
}
