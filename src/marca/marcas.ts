/**
 * As marcas.
 *
 * A plataforma é uma só. O motor, as estratégias, o gráfico, os painéis, o
 * cofre, o chat e o servidor não sabem que existe marca nenhuma — e é por
 * isso que um conserto feito uma vez vale para todas.
 *
 * O que muda de marca para marca está aqui, e só aqui. Marca nova é um
 * objeto neste arquivo, não um projeto novo.
 *
 * Este arquivo não lê variável de ambiente nem toca no navegador de
 * propósito: assim ele pode ser importado pelo app, pelo servidor em Node e
 * pelo próprio `vite.config.ts`, que precisa saber o endereço do site antes
 * de o app existir.
 */

export interface Marca {
  id: string
  /**
   * A família de funções da marca (24/11/2026, Legacy Pro).
   *
   * A GlobalFly ganhou um conjunto grande de funções só dela (WhatsApp
   * oficial, anúncios, notificações, subplanos, I.A., gráfico, simulado...).
   * A Legacy Pro nasce com tudo isso: ela é da família 'globalfly'. O código
   * pergunta pela família (`ehFamiliaGF`), não pelo id, para a marca nova
   * herdar sem copiar. O que é negócio só da GlobalFly (Naor, Victor, Stark,
   * a live de 09/11) continua perguntando pelo id 'globalfly'.
   * Sem família, a marca é a sua própria família.
   */
  familia?: string
  /** O endereço do servidor (motor) desta marca. Sem ele, o da Teeds. */
  motor?: string
  /** Como a marca aparece no logotipo, em caixa alta. */
  nome: string
  /** Como a marca aparece no meio de uma frase: "A Teeds opera pela...". */
  prosa: string
  /** A frase da marca na cena da tela de entrada (25/11/2026, Legacy Pro). Sem isto, vale a da GlobalFly. */
  lema?: { titulo: string; apoio: string }
  /** O nome curto nos textos ("abra a GlobalFly pelo ícone"). Sem ele, a prosa. */
  nomeCurto?: string
  /** A sigla (botões curtos, prefixo das I.A.): GF, LP. Sem ela, o nome curto. */
  sigla?: string
  /** O nome do plano de membro da família GF (GF Member, Legacy Pro Member). */
  membro?: string
  /**
   * O que vai na frente do nome de cada robô.
   *
   * Os robôs se chamam "Teeds - AG7" e "Teeds Smart 03" — com e sem hífen,
   * porque foi assim que nasceram. O prefixo é só a palavra; o resto do
   * nome mora em `strategies.ts`, num lugar só.
   */
  prefixoRobo: string
  /**
   * A app registrada no painel da Deriv.
   *
   * É ESTE número que separa o dinheiro: o markup de 3% de cada operação é
   * creditado na app que originou a operação. Duas marcas, duas apps, dois
   * relatórios de comissão.
   */
  appId: string
  /** Precisa bater exatamente com uma das URLs cadastradas naquela app. */
  redirectUri: string
  /** Quem abre conta por este link fica ligado à parceria desta marca. */
  afiliado: string
  /** O caminho em que o site é servido. Vira o `base` do build. */
  base: string
  /** Arquivo do emblema, dentro de `public/`. */
  emblema: string
  /**
   * A assinatura completa como IMAGEM oficial, quando o manual da marca
   * proíbe recompor o nome com fonte (GlobalFly, 16/10/2026). `escura` é a
   * versão para fundo escuro (reversa); `clara`, para fundo claro. Sem isto,
   * a marca segue com emblema + nome em texto, como a Teeds e a OMNI.
   */
  assinatura?: { escura: string; clara: string }
  /** Monograma para fundo claro, quando o emblema é a versão reversa. */
  monogramaClaro?: string
  /** O monograma recortado (só o desenho, sem margem): nítido em tamanho pequeno, nos títulos e selos. */
  monogramaRecorte?: { escuro: string; claro: string }
  /**
   * A imagem do herói da tela de Aulas, dentro de `public/`.
   * Era um arquivo só, o touro dourado — e a OMNI abria as aulas com a cara
   * da Teeds. Cada marca aponta a sua: principal (webp), reserva e a do celular.
   */
  heroAulas: { principal: string; reserva: string; celular: string; /** recorte (background-position); padrao 'center right' */ posicao?: string }
  /**
   * Quais robôs esta plataforma oferece, e em que ordem.
   *
   * O catálogo inteiro continua em `branding.ts` — é ele que permite ler o
   * histórico de um robô que saiu de oferta. O que a marca decide é a
   * vitrine: quais aparecem para ligar. Uma marca pode ter robô exclusivo,
   * e pode esconder um que a outra mostra.
   */
  robos: string[]
  /**
   * Nomes próprios desta marca para robôs específicos, por id.
   *
   * O padrão é o molde do catálogo ("{marca} - AG7" vira "OMNI - AG7").
   * Quando a marca quer um nome de verdade — "OMNI Over" em vez de
   * "OMNI - AG7" — ele entra aqui. Só o nome muda: o id, o motor, o
   * histórico e os produtos comprados continuam amarrados ao mesmo robô.
   */
  nomesDosRobos?: Record<string, string>
  /**
   * Desenho próprio desta marca para robôs específicos, por id: cor, fundo
   * do ícone e emblema. Sem isto vale o desenho do catálogo. Serve a uma
   * marca com manual que restringe a paleta (a GlobalFly não usa verde nem
   * coral fora de ganho e perda, nem setas literais).
   */
  desenhoDosRobos?: Record<string, { cor?: string; corSuave?: string; emblema?: string }>
  /**
   * Linha de I.A. com símbolo próprio (25/11/2026: Dealer, na Legacy Pro). O logotipo
   * de cada I.A. vira o símbolo da linha com os dígitos dela acesos, no material dela
   * (components/marca/LogotipoDealer.tsx). Sem isto vale o logotipo da GF.
   */
  linhaDasIas?: { nome: string; ias: Record<string, { variante: string; digitos: number[]; material: string; cor: string; brilho: string; tinta: string }> }
  /**
   * App instalável com cara de nativo: atalhos no ícone, botão "Instalar o
   * app", voltar do Android entre as telas, aviso de sem conexão e
   * acabamento de tela cheia. Ligado só onde a marca pediu (GlobalFly).
   */
  appNativo?: boolean
  /**
   * Transmissão ao vivo dentro da plataforma (menu "Ao vivo", estúdio do
   * admin, player flutuante e chat). Ligado só onde a marca pediu.
   */
  aoVivo?: boolean
  /**
   * As lives de verdade (aba "Transmissão ao vivo", estúdio, convite, player).
   * Com `false`, a área "Ao vivo" é só a sala de treino (simulação) e o menu
   * aparece só para admin e GF Member. Desligadas na GlobalFly em 20/10/2026,
   * a pedido do Tiago, para focar na sala de simulação; religar = tirar a linha.
   */
  livesAoVivo?: boolean
  /**
   * A home ("Início", 20/10/2026): primeira tela de quem entra, com saldo,
   * jornada, o dia em números, as I.A.s ligadas, atalhos, mercado e aulas.
   */
  inicio?: boolean
  /**
   * Suporte dentro da plataforma (20/10/2026): o chat flutuante do cliente,
   * a página de Ajuda (FAQ) e a caixa de entrada no painel admin.
   */
  suporte?: boolean
  /** Tela de entrada com a cena (foto escurecida + frase + mercado). Ver CenaDoLogin.tsx. */
  cenaLogin?: 'nuvens' | 'rastro'
  /** Ao entrar, o avião decola do botão e leva até o início; o carregando vira a rota. Ver Decolagem.tsx. */
  decolagem?: boolean
  /** Link do grupo (comunidade) no WhatsApp: vira banner em Aulas. */
  comunidade?: string
  /** Link da apostila (PDF): quando existir, vira banner em Aulas e o cartão "Baixar Apostila" no Início. */
  apostila?: string
  /**
   * Nome dos ativos sem a palavra "Volatility" ("75 Index", "10 (1s) Index").
   * Pedido do Tiago em 19/10/2026 para a GlobalFly; as outras marcas mostram
   * o nome da Deriv como sempre.
   */
  ativosSemVolatility?: boolean
  /** Ícone redondo em cada ativo (moedas, metais, índices), como nas corretoras. */
  iconesDeAtivos?: boolean
  /** Manual com todos os índices de volatilidade (10, 25, 50, 75, 100), além dos de 1 s. */
  indicesCompletos?: boolean
  /** Aba Notícias em Explore: cotações e notícias de fontes grátis (MercadoPanel.tsx, servidor/src/mercado.ts). */
  noticias?: boolean
  /** Mostra o monograma da marca no lugar do prefixo "GF" dos nomes dos robôs (NomeDoRobo.tsx). */
  monogramaNosRobos?: boolean
  /**
   * Gráfico profissional no Manual (KLineChart: 30+ indicadores e ferramentas
   * de desenho). 'admin' = só administradores veem, para testar (19/10/2026);
   * 'todos' = libera para os clientes.
   */
  graficoPro?: 'admin' | 'todos'
  /**
   * Selo da categoria do cliente (Silver/Gold) no topo, entre o "Conectado" e
   * as iniciais (GlobalFly, 23/10/2026). Vem da coluna `clientes.categoria`.
   */
  seloCategoria?: boolean
  /** Cadastro com a escolha do plano antes do formulário (GlobalFly, 11/11/2026): Gold, Black e Prestige. */
  planosNoCadastro?: boolean
  /** Laboratório de IA (26/10/2026): os admins da marca montam e testam robôs por receita. */
  laboratorioIA?: boolean
  /** A palavra "robô" vira "I.A." em toda a tela, com a concordância (ver vocabularioIA.ts). */
  vocabularioIA?: boolean
  /**
   * Parceiros de divulgação (27/10/2026): os códigos dos links (/n, /v). Só o
   * código fica no site; nome e números estão no banco (tabela parceiros),
   * e só o admin geral vê. Ver supabase/migracoes/20261027120000_parceiros_de_divulgacao.sql.
   */
  parceiros?: string[]
  /**
   * Link de afiliado da Deriv de cada parceiro (27/10/2026). Quem é do parceiro
   * (pela vitrine: /n, /v) abre a Deriv por este link; o resto, por `afiliado`.
   */
  afiliadosDosParceiros?: Record<string, string>
  /** A comunidade no WhatsApp de cada parceiro (29/10/2026): na vitrine dele (/n), os botões de comunidade levam a ela. */
  comunidadesDosParceiros?: Record<string, string>
  /** 03/11/2026: a comunidade no Instagram (canal). Com ela, o botão Comunidade abre a escolha WhatsApp ou Instagram. */
  comunidadeInstagram?: string
  comunidadesInstagramDosParceiros?: Record<string, string>
  /**
   * O app da Deriv de cada parceiro que tem app próprio liberado (27/10/2026).
   * Na vitrine dele (/n), a conexão com a Deriv e as operações saem por este
   * app: é ele que a Deriv credita no markup. Sem app aqui, vale `appId`.
   * Precisa bater com parceiros.deriv_app_id no banco (o servidor confere).
   */
  appsDosParceiros?: Record<string, string>
  /**
   * Termos de uso e políticas (27/10/2026): no primeiro acesso a pessoa aceita
   * antes de entrar (obrigatório). Os documentos ficam em src/termos/<marca>/;
   * o aceite, na tabela termos_aceites. Ver src/core/teeds/termos.ts.
   */
  termos?: boolean
  /** Relatórios (27/10/2026): a aba de relatórios do cliente, com os números da corretora. */
  relatorios?: boolean
  /** Notificações no celular (Web Push) ligadas para esta plataforma (27/10/2026). */
  notificacoes?: boolean
  /** Stories no topo da Início, publicados pela equipe (08/11/2026). */
  stories?: boolean
  /** Entrar com Face ID / digital (chaves de acesso) nesta plataforma (27/10/2026). */
  biometria?: boolean
  /** Entrar com Google (17/11/2026): o ID do cliente OAuth desta plataforma (público). */
  googleClientId?: string
  /** O compartilhamento de receita sobre o lucro do mês (0.10 = 10%); aparece nos Relatórios. */
  compartilhamento?: number
  /**
   * Nome e ícone de itens do menu lateral, por marca (19/10/2026: na
   * GlobalFly, "Robôs" virou "I.A." com o símbolo de brilhos, e o Assistente
   * ganhou um balão de conversa para não confundir os dois).
   * Ícone = caminho SVG em 24x24, traço.
   */
  /**
   * `ordemDoCliente` (03/11/2026, GlobalFly): a ordem do menu para os clientes (Ferramentas: Ao vivo, Aulas,
   * Gerenciamento, Relatórios; Explorar: Notícias, Marketplace, Ajuda e o Assistente por último, com cadeado).
   * Os administradores seguem com a ordem de sempre.
   */
  menu?: { nomes?: Record<string, string>; icones?: Record<string, string>; ordemDoCliente?: boolean }
  /**
   * Vitrine dos robôs na tela Robôs (19/10/2026, GlobalFly): no lugar do
   * quadro vazio, um cartão por robô com a foto (public/robos-<marca>/<id>.webp)
   * e a aeronave que inspirou o nome. Sem isto, a tela fica como sempre.
   * Fotos do Wikimedia Commons (19/10/2026): as da Força Aérea dos EUA são de
   * domínio público; as CC BY-SA pedem o crédito, que aparece na vitrine.
   */
  vitrineDosRobos?: Record<string, {
    aeronave: string
    /** Uma linha: o jeito da aeronave que o robô imita. */
    gancho?: string
    /** O "por que esse nome": a aeronave e o robô lado a lado, sem números (os números vêm da regra viva). */
    historia?: string
    credito?: string
    fonte?: string
  }>
  /**
   * A cor da marca, uma por tema.
   *
   * Duas porque uma só não serve: um azul-marinho profundo desaparece sobre
   * o fundo quase preto do tema escuro, e um tom claro se perde no branco.
   * É a mesma identidade em luminosidades diferentes — como a marca de um
   * banco entre o papel e o letreiro noturno.
   */
  cor: { claro: string; escuro: string }
  /**
   * Como a marca se apresenta num e-mail.
   *
   * E-mail não é site: não há tema claro e escuro, não há CSS externo e
   * metade dos programas de e-mail recorta o que não entende. Então a
   * identidade tem que caber em quatro cores e uma fonte — e ser decidida
   * aqui, uma vez, em vez de espalhada por cinco arquivos que envelhecem
   * em ritmos diferentes.
   */
  email: {
    /** A faixa do topo, onde fica o emblema. */
    faixa: string
    /** A cor do nome escrito sobre a faixa. */
    letreiro: string
    /** O botão de ação — a única coisa que a pessoa precisa clicar. */
    botao: string
    /** O texto dentro do botão. Ouro pede tinta escura; marinho pede branca. */
    tintaDoBotao: string
    /** A família do letreiro. A Teeds assina em serifa; a OMNI, em bastão. */
    fonteDoLetreiro: string
    /**
     * A chapa atrás do emblema, ou `null` para ele ficar solto na faixa.
     *
     * O emblema da OMNI é azul-marinho, a mesma cor da faixa — sem uma chapa
     * clara por trás ele simplesmente some. O touro da Teeds é dourado sobre
     * quase-preto e não precisa de nada: uma chapa ali só atrapalharia.
     */
    chapaDoEmblema: string | null
    /** O fundo da página, atrás do cartão branco. */
    fundo: string
    /** Uma linha só, no rodapé, dizendo o que é a plataforma. */
    rodape: string
    /**
     * De quem o e-mail sai — nome e endereço, no formato `Nome <caixa@dominio>`.
     *
     * O domínio precisa estar verificado no serviço de envio. Não é
     * burocracia: é o que impede qualquer um de mandar e-mail se passando
     * pela marca. Enquanto o domínio de uma marca não existir, o valor fica
     * `null` — e o servidor se recusa a mandar por ela, em vez de mandar
     * com o remetente errado. Errar aqui é pior que não mandar: um e-mail
     * com remetente que não bate com a marca vai direto para o lixo
     * eletrônico e queima a reputação do domínio junto.
     */
    remetente: string | null
    /**
     * O vão, em pixels, entre o emblema e o nome na faixa do e-mail.
     *
     * É por marca porque os dois emblemas não são iguais por dentro: o touro
     * da Teeds tem 16% do PNG em ar embaixo do desenho, e esse ar entra no
     * vão sem ninguém ver — com 14px o nome parecia solto do símbolo. O da
     * OMNI fica sobre uma chapa clara, cuja borda é visível: ali o vão é o
     * que se vê, e precisa ser maior.
     */
    vaoDoLetreiro: number
    /** Imagem da assinatura completa no topo do e-mail, no lugar de emblema + nome. */
    assinatura?: string
  }
  /**
   * O canal oficial no Telegram.
   *
   * É onde a marca conversa com quem já é cliente — avisos, novidades, e as
   * campanhas que não cabem num e-mail. Fica aqui, e não solto em cada
   * arquivo, porque o link aparece na página de obrigado, no e-mail de
   * convite e onde mais precisar: um endereço trocado em um lugar só.
   */
  telegram: string
}

export const MARCAS: Record<string, Marca> = {
  teeds: {
    id: 'teeds',
    nome: 'TEEDS',
    prosa: 'Teeds',
    prefixoRobo: 'Teeds',
    appId: '34gMUQCaYNX1M93Q7aq5R',
    redirectUri: 'https://teedscompany.com/',
    afiliado: 'https://t.deriv.link?t=W7L5WVEEQGHY',
    // O Smart 03 saiu da vitrine em 02/10/2026 (Tiago): ele perde nos dois
    // lados — a escada mais rápida de todas e a menor comissão por dólar
    // apostado. A estratégia continua no código de propósito: uma sessão
    // antiga ainda precisa saber o nome dela, e voltar é recolocar o id aqui.
    robos: ['superior5', 'ag2', 'goreme', 'firstblock', 'secondblock', 'thepalm'],
    base: '/',
    emblema: 'teeds-marca.png',
    heroAulas: { principal: 'aulas-hero.webp', reserva: 'aulas-hero.png', celular: 'aulas-hero-mobile.webp' },
    cor: { claro: '#4c6fff', escuro: '#d0aa52' },
    email: {
      faixa: '#12151c',
      letreiro: '#d9b465',
      botao: '#c9a24a',
      tintaDoBotao: '#1a1408',
      fonteDoLetreiro: "Georgia,'Times New Roman',serif",
      chapaDoEmblema: null,
      fundo: '#f6f4ef',
      rodape:
        'A Teeds é uma plataforma de operações que funciona com a sua própria conta na Deriv. ' +
        'Negociar envolve risco de perda.',
      // Mesmo domínio do site. O e-mail sai de onde a plataforma mora.
      remetente: 'Teeds <nao-responda@teedscompany.com>',
      vaoDoLetreiro: 4,
    },
    telegram: 'https://t.me/+gl3NHpZRSCwyYjgx',
  },

  omni: {
    id: 'omni',
    nome: 'OMNI',
    prosa: 'OMNI',
    prefixoRobo: 'OMNI',
    appId: '34kKoxRsAd3xEcyFNw7v5',
    redirectUri: 'https://omnifinanc.com/',
    afiliado: 'https://t.deriv.link?t=2HFMXE246P62',
    // Quatro robôs, com nomes da casa. Under/Over pelos dígitos que ganham;
    // Bull/Bear pelas metades da dezena. O motor é o mesmo da Teeds.
    // Desde 21/09/2026 os três últimos são versões OMNI com análise antes de
    // entrar (ver OMNI_OVER / OMNI_BULL / OMNI_BEAR em strategies.ts). Os ids
    // antigos continuam com nome da casa para o histórico das sessões antigas.
    robos: ['ag2', 'omniover', 'omnibull', 'omnibear'],
    nomesDosRobos: {
      ag2: 'OMNI Under',
      omniover: 'OMNI Over',
      omnibull: 'OMNI Bull',
      omnibear: 'OMNI Bear',
      superior5: 'OMNI Over',
      firstblock: 'OMNI Bull',
      secondblock: 'OMNI Bear',
    },
    base: '/',
    emblema: 'omni-marca.png',
    heroAulas: { principal: 'aulas-especialista/boas-vindas.webp', reserva: 'aulas-especialista/boas-vindas.jpg', celular: 'aulas-especialista/boas-vindas-mobile.webp', posicao: 'right 18%' },
    cor: { claro: '#0E2A4E', escuro: '#6C93C6' },
    email: {
      faixa: '#0E2A4E',
      letreiro: '#dce6f2',
      botao: '#0E2A4E',
      tintaDoBotao: '#ffffff',
      fonteDoLetreiro: "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif",
      chapaDoEmblema: '#ffffff',
      fundo: '#f2f5f9',
      rodape:
        'A OMNI é uma plataforma de operações que funciona com a sua própria conta na Deriv. ' +
        'Negociar envolve risco de perda.',
      remetente: 'OMNI <nao-responda@omnifinanc.com>',
      vaoDoLetreiro: 10,
    },
    telegram: 'https://t.me/oarthurlessa',
  },

  /*
    GlobalFly Trade (16/10/2026): a volta da Starkbot, com o Victor Cordeiro.
    Marca SEPARADA da Teeds de propósito: nada aqui pode levar o nome Teeds
    nem o do Victor (ver a memória do projeto). Os robôs são os da Teeds com
    nomes de aviação; a escolha final dos sócios ainda pode trocar.
  */
  globalfly: {
    id: 'globalfly',
    nome: 'GLOBALFLY',
    prosa: 'GlobalFly Trade',
    nomeCurto: 'GlobalFly',
    sigla: 'GF',
    membro: 'GF Member',
    prefixoRobo: 'GlobalFly',
    familia: 'globalfly',
    motor: 'https://motor.globalflytrade.com',
    appId: '34H1Zr9Gp5fdho00X5BZT',
    redirectUri: 'https://globalflytrade.com/',
    // Link de abertura de conta da GlobalFly na Deriv (19/10/2026, enviado pelo Tiago).
    afiliado: 'https://t.deriv.link?t=AYTXZHG2MTKA',
    // 19/10/2026: os cinco robôs da lista final do Tiago, nesta ordem.
    // Raptor é o mesmo robô do Göreme da Teeds (pedido dele); os outros
    // ficaram com AG7 (superior5), The Palm, AG2 e First Block. Gulf e
    // Phenom continuam nas estratégias de antes (eram Gulfstream e Phenom),
    // e o H160 herda o First Block (era Cirrus): o histórico não se perde.
    // O id é o que amarra motor, histórico e aula.
    // 19/10/2026 (tarde): Falcon e Legacy (antes H160) viraram robôs próprios
    // da GlobalFly, de seis dígitos e entrada direta: o Falcon ganha de 0 a 5
    // e o Legacy de 4 a 9. The Palm e First Block saem só da vitrine daqui
    // (seguem no catálogo, para o histórico de quem já operou com eles).
    // 19/10/2026 (noite): ordem final do Tiago: Raptor, Falcon, Legacy, Gulf, Phenom.
    // Gulf e Phenom entram após 5 loss virtuais SÓ na GlobalFly: isso está
    // publicado no banco (robos_parametros, marca globalfly), não no padrão
    // do código, que é o do AG7/AG2 da Teeds (4).
    robos: ['goreme', 'falcon', 'legacy', 'superior5', 'ag2'],
    // 19/10/2026: "GlobalFly" abreviado para GF (pedido do Victor: o nome
    // ficava grande na tela de operações). Onde dá, a tela troca o "GF"
    // escrito pelo monograma oficial (`monogramaNosRobos`, NomeDoRobo.tsx).
    nomesDosRobos: {
      goreme: 'GF Raptor',
      superior5: 'GF Gulf',
      falcon: 'GF Falcon',
      ag2: 'GF Phenom',
      legacy: 'GF Legacy',
      // nomes antigos, para o histórico
      thepalm: 'GF Falcon (anterior)',
      firstblock: 'GF H160',
    },
    monogramaNosRobos: true,
    noticias: true,
    // Manual, pág. 24: "Azul organiza superfícies… Verde e coral são
    // exclusivamente funcionais." Os robôs ficam todos no aço da casa
    // (texto branco passa por cima, e aparece sobre o Azul GF); quem os
    // distingue é o emblema. Sem setas literais (pág. 18 e 20).
    appNativo: true,
    aoVivo: true,
    livesAoVivo: false,
    inicio: true,
    suporte: true,
    cenaLogin: 'nuvens',
    decolagem: true,
    // 21/10/2026: a comunidade oficial (enviado pelo Tiago)
    comunidade: 'https://chat.whatsapp.com/CPBJlfpTpZy7u2N5VF9Drq',
    // 26/10/2026: provisória (o brandbook), até a apostila do aluno ficar pronta
    apostila: '/globalfly-apostila.pdf',
    ativosSemVolatility: true,
    iconesDeAtivos: true,
    indicesCompletos: true,
    // 23/10/2026 (Tiago: "tem que ser um gráfico só"): o gráfico profissional para todos
    graficoPro: 'todos',
    seloCategoria: true,
    // 11/11/2026 (Tiago): o cadastro abre com a escolha do plano, como no ChatGPT
    planosNoCadastro: true,
    // 26/10/2026 (Tiago): "todos admins da GF devem poder criar"
    laboratorioIA: true,
    // 26/10/2026 (Tiago): "evite sempre a palavra Robôs, vamos trocar tudo por I.A."
    vocabularioIA: true,
    // 27/10/2026: /n (Naor) e /v (Victor). Cada cliente fica com o parceiro do primeiro link.
    // 04/11/2026 (Tiago): /d para o terceiro expert, separado igual aos outros dois. 11/12/2026: o Douglas não começou e o /d passou para o Kaique.
    parceiros: ['n', 'v', 'd'],
    // 27/10/2026 (Tiago): o afiliado do Naor; o Victor e o Direto seguem no da GF
    afiliadosDosParceiros: { n: 'https://t.deriv.link?t=X8KDME25M85P' },
    // 29/10/2026 (Tiago): a comunidade de cada parceiro (Naor no /n, Victor Cordeiro no /v); o Direto segue na da GF
    comunidadesDosParceiros: { n: 'https://chat.whatsapp.com/L3ITpIcORkG57tf1aIYnlp', v: 'https://chat.whatsapp.com/KWk0g33mPzYL6ZUqU89Xue' },
    // 03/11/2026 (Tiago): os canais de comunidade no Instagram. O do Victor Cordeiro vale no /v e no Direto;
    // o do Naor, no /n. Com os dois links (WhatsApp e Instagram), o botão Comunidade abre a escolha.
    comunidadeInstagram: 'https://www.instagram.com/channel/mUZkEI4Aa-CZN1AU/',
    comunidadesInstagramDosParceiros: { n: 'https://www.instagram.com/channel/AbZq0nybGPyVvFxU/', v: 'https://www.instagram.com/channel/mUZkEI4Aa-CZN1AU/' },
    // 04/11/2026: GlobalFly Trade D, o app da Deriv do Kaique (/d), ligado depois do reinício do servidor
    appsDosParceiros: { n: '34MLTOJu0MDBoED7yEczz', d: '34RW7SdJ3nEG1sBRwnuRa' },
    termos: true,
    relatorios: true,
    notificacoes: true,
    stories: true,
    biometria: true,
    googleClientId: '102239518654-4n3jnce409u3mn5p2l2cvsv5vh3h8pnt.apps.googleusercontent.com',
    compartilhamento: 0.10,
    menu: {
      nomes: { robos: 'I.A.' },
      // 03/11/2026 (Tiago): a ordem do menu dos clientes (GF Member, com ou sem simulador)
      ordemDoCliente: true,
      icones: {
        // brilhos: uma estrela grande e duas pequenas (o símbolo usual de IA)
        robos: 'M10 4l1.8 4.9L16.7 10.7l-4.9 1.8L10 17.4l-1.8-4.9L3.3 10.7l4.9-1.8z M18 3v4 M16 5h4 M18.5 15.5v4 M16.5 17.5h4',
        // assistente: balão de conversa com reticências
        assistente: 'M4 5h16v11H10l-4.5 3.5V16H4z M8.5 10.5h.01 M12 10.5h.01 M15.5 10.5h.01',
      },
    },
    vitrineDosRobos: {
      goreme: { aeronave: 'Caça F-22 Raptor', credito: 'Força Aérea dos EUA, domínio público', fonte: 'https://commons.wikimedia.org/wiki/File:A_U.S._Air_Force_F-22_Raptor_from_the_1st_Fighter_Wing_flies_over_Western_Virginia%2C_June_12%2C_2018.jpg',
        gancho: 'Domina o espaço aéreo e muda de direção no ar.',
        historia: 'O F-22 é o caça de superioridade aérea: ocupa quase todo o céu e, com o vetoramento de empuxo, vira o nariz para o lado oposto em pleno voo. O Raptor faz o mesmo no painel de dígitos: cobre quase todos os resultados e, quando uma operação perde, troca de lado para recuperar nos dígitos altos, voltando à rota logo em seguida.' },
      superior5: { aeronave: 'Inspirado no Gulfstream', credito: 'Bene Riobó, CC BY-SA 4.0', fonte: 'https://commons.wikimedia.org/wiki/File:EC-MLR_Gulfstream_G650_SCQ_03.jpg',
        gancho: 'Longo alcance: só decola com a janela certa.',
        historia: 'Um Gulfstream não sai do hangar com o tempo fechado: espera a janela, decola e cruza o oceano sem desviar da rota. O Gulf observa o mercado até ver uma sequência de dígitos que teriam perdido, entra mirando os dígitos altos e segue a viagem até fechar a sequência.' },
      falcon: { aeronave: 'Caça F-16 Fighting Falcon', credito: 'Força Aérea dos EUA, domínio público', fonte: 'https://commons.wikimedia.org/wiki/File:Fighting_Falcons_patrol_skies_over_USCENTCOM_AOR_(8875996).jpg',
        gancho: 'Ágil e direto: decola e entra em ação.',
        historia: 'O F-16 nasceu para não perder tempo: decola rápido, cumpre a missão e volta pronto para a próxima. O Falcon voa na parte baixa do painel, nos dígitos de 0 a 5, e entra direto em cada operação. Se uma entrada não vem, a seguinte já sai calculada para recuperar a anterior e fechar no lucro.' },
      ag2: { aeronave: 'Embraer Phenom 300', credito: 'Alan Wilson, CC BY-SA 2.0', fonte: 'https://commons.wikimedia.org/wiki/File:Embraer_Phenom_300_%E2%80%98OK-STS%E2%80%99_(54361263003).jpg',
        gancho: 'Jato leve, pouso preciso em pista curta.',
        historia: 'O Phenom 300 é o jato leve que pousa onde os grandes não cabem, com precisão e economia. O Phenom trabalha no extremo baixo do painel, nos menores dígitos: espera a sequência que teria perdido, entra e segue até fechá-la. É o espelho do Gulf, do outro lado do céu.' },
      legacy: { aeronave: 'Embraer Legacy 600', credito: 'Duncan Kirk, CC BY 4.0', fonte: 'https://commons.wikimedia.org/wiki/File:XA-RWS_Legacy_600,_Toluca_03-05-26_(55168117487).jpg',
        gancho: 'Cabine ampla, alcance longo, rota firme.',
        historia: 'O Legacy é o jato executivo da Embraer feito para ir longe com conforto e constância. O Legacy voa na parte alta do painel, nos dígitos de 4 a 9, e entra direto em cada operação. Se uma entrada não vem, a seguinte já sai calculada para recuperar a anterior e fechar no lucro. É o espelho do Falcon, do outro lado do painel.' },
    },
    desenhoDosRobos: {
      goreme: { cor: '#5B7C9D', corSuave: '#E6ECF2' },
      superior5: { cor: '#5B7C9D', corSuave: '#E6ECF2' },
      ag2: { cor: '#5B7C9D', corSuave: '#E6ECF2', emblema: 'M8 20 h24 M12 14 h16 M12 26 h16 M17 32 h6 M17 8 h6' },
      firstblock: { cor: '#5B7C9D', corSuave: '#E6ECF2' },
      secondblock: { cor: '#5B7C9D', corSuave: '#E6ECF2' },
      thepalm: { cor: '#5B7C9D', corSuave: '#E6ECF2', emblema: 'M8 30 a12 12 0 0 1 24 0 M14 30 a6 6 0 0 1 12 0 M20 30 L28 18 M6 30 h28' },
      falcon: { cor: '#5B7C9D', corSuave: '#E6ECF2' },
      legacy: { cor: '#5B7C9D', corSuave: '#E6ECF2' },
    },
    base: '/',
    // Manual da marca (16/10/2026): monograma e assinatura OFICIAIS, em
    // imagem. O nome nunca é redigitado com fonte.
    emblema: 'globalfly-marca.png',
    monogramaClaro: 'globalfly-monograma-claro.png',
    monogramaRecorte: { escuro: 'globalfly-gf-escuro.png', claro: 'globalfly-gf-claro.png' },
    assinatura: { escura: 'globalfly-assinatura.png', clara: 'globalfly-assinatura-clara.png' },
    heroAulas: { principal: 'aulas-globalfly/boas-vindas.webp', reserva: 'aulas-globalfly/boas-vindas.jpg', celular: 'aulas-globalfly/boas-vindas-mobile.webp', posicao: 'center 40%' },
    // Azul GF organiza, ouro indica seleção (manual, pág. 24). No claro a cor
    // de ação é o azul (ouro sobre marfim não passa no contraste: 2,7:1).
    cor: { claro: '#051528', escuro: '#B78D39' },
    email: {
      faixa: '#051528',
      letreiro: '#F3F0E9',
      botao: '#B78D39',
      tintaDoBotao: '#051528',
      fonteDoLetreiro: "Arimo,'Liberation Sans',Arial,Helvetica,sans-serif",
      chapaDoEmblema: null,
      fundo: '#F3F0E9',
      rodape:
        'A GlobalFly é uma plataforma de operações que funciona com a sua própria conta na Deriv. ' +
        'Negociar envolve risco de perda.',
      remetente: 'GlobalFly <nao-responda@globalflytrade.com>',
      vaoDoLetreiro: 8,
      assinatura: 'globalfly-assinatura.png',
    },
    // PENDENTE: link do canal do Victor (Telegram da antiga Stark).
    telegram: '',
  },
}

/*
  Legacy Pro (24/11/2026): a quarta marca, da família da GlobalFly.
  Nasce com todas as funções da GF (ver `familia`), mas é uma plataforma à
  parte: domínio próprio (legacyprotrade.com, registrado na GoDaddy), app
  própria na Deriv, contas próprias (ana+marca-legacypro@...). Nada do
  negócio só da GF vem junto: sem os parceiros /n /v /d, sem o afiliado,
  as comunidades e os apps da Deriv deles.

  Identidade própria desde 25/11/2026 (manual da marca v1.0: chumbo e ouro,
  monograma LP). As peças têm o MESMO nome das da GlobalFly e entram por cima
  no site dela (sobrepor-legacypro/, ver vite.config.ts); as cores da casca são
  traduzidas no build (TRADUCOES). Aqui ficam só as cores que o código lê da ficha.
  PENDENTE: nomes e fotos das I.A. (ainda os voos da GF), afiliado, comunidade
  e termos. Cuidado: "Legacy" já é o nome de uma I.A. da GF.
*/
MARCAS.legacypro = {
  ...MARCAS.globalfly,
  id: 'legacypro',
  nome: 'LEGACY PRO',
  prosa: 'Legacy Pro',
  nomeCurto: 'Legacy Pro',
  sigla: 'LP',
  membro: 'Legacy Pro Member',
  prefixoRobo: 'Legacy Pro',
  familia: 'globalfly',
  motor: 'https://motor.legacyprotrade.com',
  // App "LegacyPro Trade" na Deriv (criada em 25/11/2026).
  appId: '353JqAIgSM9V2lHxXSIzx',
  redirectUri: 'https://legacyprotrade.com/',
  // Provisório (25/11/2026, Tiago): o mesmo afiliado da Teeds até a Legacy Pro ter o seu.
  afiliado: 'https://t.deriv.link?t=W7L5WVEEQGHY',
  // 25/11/2026 (Tiago): a linha Dealer. Cada nome casa com a lógica da I.A.:
  // Speed cobre 0 a 8 e opera muito (o Raptor); Under ganha embaixo, 0 a 5 (o Falcon);
  // Over ganha em cima, 4 a 9 (o Legacy); Fraction só a fração de baixo, 0 a 2,
  // esperando a janela (o Phenom); Gold só o topo, 7 a 9, esperando a janela (o Gulf).
  nomesDosRobos: {
    goreme: 'Dealer Speed',
    falcon: 'Dealer Under',
    legacy: 'Dealer Over',
    ag2: 'Dealer Fraction',
    superior5: 'Dealer Gold',
    thepalm: 'Dealer Under (anterior)',
    firstblock: 'Dealer Classic',
  },
  // Cada I.A. é um material da casa; o arco do D acende os dígitos com que ela ganha.
  linhaDasIas: {
    nome: 'Dealer',
    ias: {
      goreme: { variante: 'Speed', digitos: [0, 1, 2, 3, 4, 5, 6, 7, 8], material: 'Titânio', cor: '#8FB3D9', brilho: '#DCE8F4', tinta: '#4D7395' },
      falcon: { variante: 'Under', digitos: [0, 1, 2, 3, 4, 5], material: 'Cobre', cor: '#C8794A', brilho: '#EDB892', tinta: '#A0582C' },
      legacy: { variante: 'Over', digitos: [4, 5, 6, 7, 8, 9], material: 'Platina', cor: '#B9BEC6', brilho: '#F6F7F9', tinta: '#5E646D' },
      ag2: { variante: 'Fraction', digitos: [0, 1, 2], material: 'Rubi', cor: '#B3263E', brilho: '#E8768A', tinta: '#A11E36' },
      superior5: { variante: 'Gold', digitos: [7, 8, 9], material: 'Ouro', cor: '#C9A24A', brilho: '#EED9A3', tinta: '#94742A' },
    },
  },
  vitrineDosRobos: {
    goreme: { aeronave: 'Titânio · dígitos 0 a 8',
      gancho: 'Leve, rápida e quase sem pontos cegos.',
      historia: 'O titânio é o metal da velocidade: leve, resistente e frio sob pressão. A Dealer Speed acende quase todo o painel, do 0 ao 8, e entra em ritmo alto, operação atrás de operação. Quando uma entrada não vem, ela troca de lado para recuperar e volta à rota em seguida.' },
    falcon: { aeronave: 'Cobre · dígitos 0 a 5',
      gancho: 'A base do painel, firme e direta.',
      historia: 'O cobre é o metal da base: conduz, sustenta e não se deixa abalar. A Dealer Under trabalha na metade de baixo do painel, nos dígitos de 0 a 5, e entra direto em cada operação. Se uma entrada não vem, a seguinte já sai calculada para recuperar a anterior e fechar no lucro.' },
    legacy: { aeronave: 'Platina · dígitos 4 a 9',
      gancho: 'A metade alta do painel, com constância.',
      historia: 'A platina é o metal que não perde o brilho: raro, estável e feito para durar. A Dealer Over trabalha na metade de cima do painel, nos dígitos de 4 a 9, e entra direto em cada operação, recuperando no passo seguinte quando uma entrada não vem. É o espelho da Under, do outro lado do painel.' },
    ag2: { aeronave: 'Rubi · dígitos 0 a 2',
      gancho: 'Só a fração mais rara, no momento exato.',
      historia: 'O rubi vale pelo que é raro: uma fração pequena, lapidada com precisão. A Dealer Fraction trabalha no extremo baixo do painel, só nos dígitos 0, 1 e 2: observa o mercado, espera a sequência que teria perdido e só então entra, seguindo até fechá-la. É o espelho da Gold.' },
    superior5: { aeronave: 'Ouro · dígitos 7 a 9',
      gancho: 'O topo do painel, só com a janela certa.',
      historia: 'O ouro fica no topo e não se apressa. A Dealer Gold trabalha só nos dígitos mais altos, 7, 8 e 9: observa o mercado até ver a sequência que teria perdido, entra na janela certa e segue até fechar a sequência. É o espelho da Fraction, no alto do painel.' },
  },
  // A comunidade, a apostila e os canais são da Legacy Pro: começam vazios.
  comunidade: undefined,
  comunidadeInstagram: undefined,
  apostila: undefined,
  // Os parceiros (/n Naor, /v Victor, /d Kaique) são da GlobalFly.
  parceiros: undefined,
  afiliadosDosParceiros: undefined,
  comunidadesDosParceiros: undefined,
  comunidadesInstagramDosParceiros: undefined,
  appsDosParceiros: undefined,
  // PENDENTE: os termos e políticas da Legacy Pro (empresa, CNPJ, foro). Os da GF
  // (src/termos/globalfly) citam a GlobalFly e não podem aparecer aqui.
  termos: false,
  // Chumbo organiza, ouro indica seleção (manual da Legacy Pro, pág. 33).
  cor: { claro: '#17181B', escuro: '#C9A24A' },
  lema: { titulo: 'Construído para permanecer.', apoio: 'Tecnologia, método e gestão de risco.' },
  desenhoDosRobos: {
    ...Object.fromEntries(Object.entries(MARCAS.globalfly.desenhoDosRobos ?? {})
      .map(([id, d]) => [id, { ...d, cor: '#7B8089', corSuave: '#E9EAEC' }])),
    goreme: { cor: '#4D7395', corSuave: '#E6EEF6' },
    falcon: { cor: '#A0582C', corSuave: '#F5E7DD' },
    legacy: { cor: '#5E646D', corSuave: '#ECEEF1' },
    ag2: { cor: '#A11E36', corSuave: '#F6E2E6' },
    superior5: { cor: '#94742A', corSuave: '#F3EBD6' },
  },
  email: {
    ...MARCAS.globalfly.email,
    faixa: '#08080A',
    letreiro: '#F3EFE6',
    botao: '#C9A24A',
    tintaDoBotao: '#08080A',
    fundo: '#F3EFE6',
    rodape:
      'A Legacy Pro é uma plataforma de operações que funciona com a sua própria conta na Deriv. ' +
      'Negociar envolve risco de perda.',
    remetente: 'Legacy Pro <nao-responda@legacyprotrade.com>',
  },
  telegram: '',
}

/** A marca padrão, quando ninguém disser qual. */
export const MARCA_PADRAO = 'teeds'

export function marcaPorId(id: string | undefined): Marca {
  return MARCAS[id ?? ''] ?? MARCAS[MARCA_PADRAO]
}

/** O endereço padrão do servidor, quando a marca não tem o seu. */
export const MOTOR_PADRAO = 'https://motor.teedscompany.com'

/** O servidor (motor) da marca. */
export const motorDaMarca = (id: string | null | undefined): string => MARCAS[id ?? '']?.motor ?? MOTOR_PADRAO

/** A família da marca: a própria marca, quando ela não declara outra. */
export const familiaDa = (id: string | null | undefined): string => MARCAS[id ?? '']?.familia ?? id ?? ''

/**
 * A marca é da família GlobalFly? (GlobalFly e Legacy Pro.)
 * Use para as FUNÇÕES que nasceram na GF. Para o negócio só da GlobalFly
 * (parceiros Naor/Victor/Kaique, clientes Stark, live de 09/11), compare o id.
 */
export const ehFamiliaGF = (id: string | null | undefined): boolean => familiaDa(id) === 'globalfly'
