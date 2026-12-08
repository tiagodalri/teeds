import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { dirname, join, relative, resolve } from 'node:path'
import { MARCAS, marcaPorId, familiaDa, motorDaMarca } from './src/marca/marcas'
import { paletaDaMarca, traduzir, type Paleta, type Traducao } from './scripts/paleta-da-marca'
import { paginaDosTermos } from './scripts/pagina-dos-termos'
import { ATENDIMENTO_DOS_PARCEIROS, LINKS_DA_REGUA, LINKS_DO_ATENDIMENTO, linksDaSuperLive, linksDoWebinario, marcacoesDaRegua, marcacoesDoAtendimento, todosOsCodigosCurtos } from './src/core/teeds/linkCurto'

/**
 * Qual marca este build monta.
 *
 *   npm run build              → Teeds, em docs/
 *   MARCA=omni npm run build   → OMNI,  em docs-omni/
 *
 * Um código, dois sites. Conserto feito uma vez vale para os dois.
 */
const MARCA = marcaPorId(process.env.MARCA)
/** A família da marca (Legacy Pro → globalfly): onde ela não tem peça própria, usa a da família. */
const FAMILIA = familiaDa(MARCA.id)
const SAIDA = MARCA.id === 'teeds' ? 'docs' : `docs-${MARCA.id}`

const RAIZ = resolve(__dirname)
const SRC = join(RAIZ, 'src')
const CASCA = join(SRC, 'casca')

/**
 * A casca por marca.
 *
 * Todo arquivo de tela mora em src/. Se existir uma copia dele em
 * src/casca/<marca>/<mesmo caminho>, o build DAQUELA marca usa a copia e o
 * das outras nem fica sabendo. E o que permite "muda a tela inicial da OMNI"
 * sem encostar na Teeds: copia o arquivo para a pasta da OMNI e altera so la.
 *
 * O motor (src/core, servidor, banco) tambem passaria por aqui se alguem
 * copiasse — nao faca isso. Casca e tela; motor e um so. Ver src/casca/LEIA-ME.md.
 *
 * `@padrao/...` e a saida de emergencia: dentro de uma copia, importa o
 * arquivo compartilhado original, ignorando a propria copia. Serve para
 * "e a tela padrao, mais um detalhe".
 */
const EXTENSOES = ['', '.tsx', '.ts', '.css', '/index.tsx', '/index.ts']
function arquivoExistente(base: string): string | null {
  for (const ext of EXTENSOES) {
    const f = base + ext
    if (existsSync(f) && statSync(f).isFile()) return f
  }
  return null
}
function cascaPorMarca() {
  // A marca sem casca própria usa a da família (Legacy Pro → casca/globalfly, 24/11/2026).
  const pastaDaMarca = existsSync(join(CASCA, MARCA.id)) ? join(CASCA, MARCA.id) : join(CASCA, FAMILIA)
  return {
    name: 'teeds:casca-por-marca',
    enforce: 'pre' as const,
    resolveId(origem: string, importador: string | undefined) {
      if (origem.startsWith('@padrao/')) return arquivoExistente(join(SRC, origem.slice('@padrao/'.length)))
      if (!importador || !origem.startsWith('.')) return null

      // Quem importa? Se for uma copia dentro da casca, finge que esta no
      // lugar do original — assim os imports relativos da copia continuam
      // valendo sem precisar reescrever nenhum.
      let deOnde = importador.split('?')[0]
      const dentroDaCasca = relative(pastaDaMarca, deOnde)
      if (!dentroDaCasca.startsWith('..') && !dentroDaCasca.startsWith('/')) deOnde = join(SRC, dentroDaCasca)

      const alvo = resolve(dirname(deOnde), origem)
      const rel = relative(SRC, alvo)
      if (rel.startsWith('..') || rel.startsWith('casca/') || rel.startsWith('casca')) return null

      const copia = arquivoExistente(join(pastaDaMarca, rel))
      if (copia) return copia
      // Sem copia: se o importador era uma copia, aponta para o original
      // compartilhado explicitamente (o Vite nao acharia a partir da casca).
      if (deOnde !== importador.split('?')[0]) return arquivoExistente(alvo)
      return null
    },
  }
}

// A pasta do projeto fica num volume que nao permite remover arquivos,
// entao usamos nomes fixos (sobrescreve em vez de recriar) e desligamos a
// limpeza da pasta de saida. O cache do navegador e resolvido por uma
// versao anexada no index.html a cada build (ver scripts/versao.mjs).
/* Cor de fundo do app instalado e nome curto na tela inicial, por marca.
   Antes eram ternarios de duas marcas: a GlobalFly sairia instalada como
   "OMNI" (16/10/2026). */
const FUNDO_DA_MARCA: Record<string, string> = { teeds: '#090a0d', omni: '#081525', globalfly: '#051528', legacypro: '#08080A' }
/* Paleta do manual da GlobalFly (Brand Book v1.0): toda cor herdada da base
   vira a família equivalente — vermelho → Alerta, quentes → Ouro GF,
   verdes → Positivo, frios → Aço/Ardósia. Ver scripts/paleta-da-marca.ts. */
const PALETAS: Record<string, Paleta> = {
  globalfly: {
    manter: ['#051528', '#B78D39', '#9CB1C7', '#F3F0E9', '#29445F',
      // o degradê dos Stories (08/11/2026, Tiago: "use o degradê do Instagram mas com a id visual da GF"):
      // champanhe → ouro → bronze → aço → azul-céu; o anel visto; o vermelho da bolinha Ao vivo; o Telegram
      '#FBE6A6', '#F0C463', '#D6A042', '#8FA8C8', '#5E8FC8', '#3B6FB0',
      // o estúdio de stories (09/11/2026): a paleta livre do texto e do desenho, os fundos do modo Texto e o azul do link
      '#E040A0', '#8B5CF6', '#2563EB', '#8A6420', '#E5E7EB', '#1A1A1A', '#E0DBD0', '#FF6B74', '#02070F', '#F7E3A1', '#EBC46B', '#C99A3E', '#7F9AB8', '#CFC8BA', '#2A3D55', '#FF8A3D', '#C8102E', '#2AABEE', '#0B0D12',
      // verde e vermelho vivos (21/10/2026, pedido do Tiago): escuro/painel azul, claro e velas
      '#22D66A', '#FF3B47', '#0B9E4A', '#DC1F2E', '#16C784', '#EA3943',
      // marinho profundo (21/10/2026, estilo banco privado): página, painel GF, cartões, bordas
      '#030A16', '#040D1A', '#051528', '#08172B', '#0C1D33', '#1A2D45', '#172C47', '#4F6179', '#93A6BD', '#1E3D6E',
      // a Deriv é marca de terceiro: o vermelho dela não se mexe
      '#ff444f', '#ff5a63',
      // o vermelho do "ao vivo" (20/10/2026, pedido do Tiago: mais vivo que o Alerta)
      '#E5383B',
      // Organização (só admins, 23/10/2026): a cor de cada área e de cada tipo de marco é
      // informação (separa Marketing de Desenvolvimento no quadro e no calendário), não enfeite
      '#A78BFA', '#F472B6', '#38BDF8', '#34D399', '#FBBF24', '#FB923C', '#94A3B8',
      '#D4A64A', '#F43F5E', '#64748B', '#7C8BA1',
      // o gráfico do TradingView (30/10/2026, Tiago: "fundo preto, para diferenciar do
      // tradicional"): os cinzas dele ficam cinzas, sem virar o marinho da GF
      '#000000', '#0F0F0F', '#1C1C1C', '#2A2A2A', '#2E2E2E', '#8C8C8C', '#DBDBDB',
      // marcas de terceiros (03/11/2026): o verde do WhatsApp, o rosa e o degradê do Instagram e o azul
      // do Facebook (janela da comunidade e prévia do Estúdio), e os cinzas das telas do Instagram e do
      // Facebook na prévia: são a cara dos aplicativos, não enfeite da GF
      '#25D366', '#D6249F', '#1877F2', '#F9CE34', '#EE2A7B', '#6228D7',
      '#050505', '#65676B', '#E4E6EB', '#F0F2F5', '#EFF3FA', '#F1F1F1', '#E6E6E6',
      // subplanos do GF Member (05/11/2026, Tiago: "o black não está black, está azul"): o Black é
      // preto de verdade e o Prestige é champanhe; sem isto a paleta puxava os dois para o marinho
      '#3B3B3E', '#151516', '#2C2A26', '#4A4A4D', '#1C1C1E', '#060606',
      '#FBF5E8', '#E3D3AE', '#A98D5C', '#FFFAF0', '#E6D6B2', '#F7F0E1', '#DCCAA2', '#6B5430',
      '#2A1F10', '#3A2B16', '#8A6A2A', '#D9B465', '#E7C77A', '#FFFDF7', '#ECE3CF', '#BFAE8C',
      // a central do WhatsApp (05/11/2026, Tiago: "layout semelhante ao do whatsapp oficial"): as cores do
      // aplicativo (papel de parede, balões, tique azul, verde) para a equipe se sentir em casa
      '#FFFFFE', '#E9EDEF', '#111B21', '#667781', '#EFEAE2', '#D9FDD3', '#00A884', '#53BDEB', '#F5F6F6', '#54656F',
      '#202C33', '#222D34', '#8696A0', '#0B141A', '#005C4B', '#2A3942', '#AEBAC1', '#FFF5C4', '#3B3420', '#D1D7DB',
      '#06CF9C', '#E7FCE3', '#182229', '#F7F8FA', '#E2E5E8', '#FCE9A8', '#7A5C00', '#F2D27A', '#027EB5'],
    // 21/10/2026: vermelho e verde vivos, sem o tom exato (antes #C95F5F e #2F8F72,
    // que apagavam até o gráfico); cada cor herdada mantém a luz e ganha a saturação
    vermelho: { h: 356, s: 0.82 },
    quente: { h: 40, s: 0.53, exata: [183 / 255, 141 / 255, 57 / 255] }, // Ouro GF #B78D39
    verde: { h: 143, s: 0.74 },
    frio: { h: 218, s: 0.55 },
    neutroEscuro: 220,
    neutroClaro: 43,
    // marinho vivo (19/10/2026): #020E24, #0A1C40, #0F234D, #203765, #576B94
    superficies: [[0.075, 0.88], [0.145, 0.72], [0.18, 0.68], [0.26, 0.52], [0.46, 0.26]],
  },
}
/* Legacy Pro (25/11/2026, manual da marca v1.0): monta com a paleta da GlobalFly e traduz o
   resultado: marinho e aço viram chumbo e platina, o Ouro GF vira o Ouro Legacy (#C9A24A).
   As cores de terceiros ficam. Ver `Traducao` em scripts/paleta-da-marca.ts. */
const TRADUCOES: Record<string, Traducao> = {
  legacypro: {
    manter: ['#1877F2', '#2AABEE', '#53BDEB', '#027EB5', '#38BDF8', '#2563EB', '#A78BFA', '#8B5CF6', '#6228D7', '#F9CE34'],
    frio: { de: 188, ate: 252, h: 225, sEscuro: 0.055, sClaro: 0.07 },
    ouro: { de: 26, ate: 54, origem: [183 / 255, 141 / 255, 57 / 255], destino: [201 / 255, 162 / 255, 74 / 255] },
  },
}
const TRADUCAO = TRADUCOES[MARCA.id]
/** A cor de destaque da abertura do app (a barrinha): o ouro de cada marca. */
const OURO_DA_MARCA: Record<string, [string, string]> = { legacypro: ['rgba(201,162,74,.22)', '#C9A24A'] }
/* Telas de abertura do iPhone/iPad: só a marca que gerou a pasta
   (scripts/pwa-globalfly.mjs) recebe os <link>. Sem elas o iOS abre o app
   instalado numa tela branca. */
function telasDeAbertura(): string {
  const lista = join(__dirname, 'public', `pwa-${MARCA.id}`, 'splash', 'telas.json')
  if (!existsSync(lista)) return ''
  const telas = JSON.parse(readFileSync(lista, 'utf8')) as [number, number, number][]
  // iPad (167 e 152) usa o ícone do tamanho dele: ampliar o de 180 borra.
  const extras = [167, 152].filter((t) => existsSync(join(__dirname, 'public', `pwa-${MARCA.id}`, `icon-${t}.png`)))
    .map((t) => `    <link rel="apple-touch-icon" sizes="${t}x${t}" href="${MARCA.base}pwa-${MARCA.id}/icon-${t}.png" />\n`).join('')
  return extras + telas.map(([w, h, e]) =>
    `    <link rel="apple-touch-startup-image" media="screen and (device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${e}) and (orientation: portrait)" href="${MARCA.base}pwa-${MARCA.id}/splash/${w * e}x${h * e}.png" />\n`,
  ).join('') + '  '
}
/* A abertura do app instalado (marcas com `appNativo`), 19/10/2026.
   O iPhone mostra a tela de abertura (a imagem acima) só até a página
   nascer; depois vinha um vazio azul até o React montar. Agora a página
   nasce com a MESMA imagem, no mesmo lugar, e ela se dissolve quando o app
   está pronto (main.tsx). Só no app instalado: no navegador não aparece.
   A barrinha dourada só surge se o carregamento passar de 0,7 s. */
function aberturaDoApp(): string {
  const img = join(__dirname, 'public', `pwa-${MARCA.id}`, 'abertura.png')
  if (!MARCA.appNativo || !existsSync(img)) return ''
  const fundo = FUNDO_DA_MARCA[MARCA.id] ?? '#090a0d'
  const [ouroSuave, ouro] = OURO_DA_MARCA[MARCA.id] ?? ['rgba(183,141,57,.22)', '#B78D39']
  return `<div id="app-abertura" aria-hidden="true"><img src="${MARCA.base}pwa-${MARCA.id}/abertura.png" alt="" /><i></i></div>
    <style>
      #app-abertura{position:fixed;inset:0;z-index:2147483000;display:none;place-items:center;background:${fundo};transition:opacity .5s cubic-bezier(.4,0,.2,1),visibility .5s}
      @media (display-mode: standalone){#app-abertura{display:grid}html{background:${fundo}}}
      #app-abertura img{width:58vw;height:auto;transition:transform .5s cubic-bezier(.4,0,.2,1)}
      @media (min-width:700px){#app-abertura img{width:36vw}}
      #app-abertura i{position:absolute;left:50%;bottom:calc(72px + env(safe-area-inset-bottom));width:48px;height:2px;margin-left:-24px;border-radius:2px;background:${ouroSuave};overflow:hidden;opacity:0;animation:abre-surge .3s .7s forwards}
      #app-abertura i::after{content:'';position:absolute;top:0;bottom:0;width:40%;background:${ouro};animation:abre-corre 1.1s ease-in-out infinite}
      #app-abertura.saindo{opacity:0;visibility:hidden}
      #app-abertura.saindo img{transform:scale(1.04)}
      @keyframes abre-surge{to{opacity:1}}
      @keyframes abre-corre{from{transform:translateX(-100%)}to{transform:translateX(250%)}}
      @media (prefers-reduced-motion:reduce){#app-abertura,#app-abertura img{transition:none}#app-abertura i::after{animation:none}}
    </style>`
}
/* Legenda das telas que o Android mostra antes de instalar (pwa-<marca>/telas/).
   Só telas sem resultado de operação: nada de sessão de exemplo com ganho. */
const ROTULO_DA_TELA: Record<string, string> = { entrar: 'Entrar na plataforma', robos: 'Escolha o seu robô e inicie as operações', 'sala-de-aula': 'Sala de aula com o treinamento completo' }
const NOME_CURTO: Record<string, string> = { teeds: 'Teeds', omni: 'OMNI', globalfly: 'GlobalFly', legacypro: 'Legacy Pro' }
// As fontes de cada marca entram direto no <head>, junto com o HTML: antes a
// da GlobalFly e a da OMNI vinham por @import de dentro do CSS principal, e o
// navegador só as descobria depois de baixar os 580 KB de estilo. A Cinzel
// (assinatura da Teeds) não vai para a GlobalFly, que não a usa.
const fonte = (familias: string) => `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?${familias}&display=swap" />`
const FONTES_DA_MARCA: Record<string, string> = {
  teeds: fonte('family=Cinzel:wght@500;600'),
  omni: fonte('family=Cinzel:wght@500;600&family=Manrope:wght@400;500;600;700;800&family=Sora:wght@500;600;700'),
  // 31/10/2026: a da GlobalFly não segura mais a primeira pintura. A Arimo tem
  // as mesmas medidas da Arial (a reserva), então a troca não mexe em nada na tela.
  globalfly: `<link rel="preload" as="style" href="https://fonts.googleapis.com/css2?family=Arimo:wght@400;500;600;700&display=swap" />
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Arimo:wght@400;500;600;700&display=swap" media="print" onload="this.media='all'" />
    <noscript>${fonte('family=Arimo:wght@400;500;600;700')}</noscript>`,
}

/**
 * Prova de dono do domínio para a Deriv (08/11/2026): sem ela o painel de
 * desenvolvedor avisa que a comissão de markup não é paga. Cada app da Deriv
 * tem o seu código; o site da GlobalFly atende três apps (GlobalFly Trade, N e D),
 * então leva os três. Os códigos ficam em developers.deriv.com > Apps > lápis >
 * Verify domains > HTML file. A raiz do servidor (motor.* e nip.io) leva todos,
 * no Caddyfile.
 */
const VERIFICACAO_DERIV: Record<string, string[]> = {
  teeds: ['a22f88cd7d3dbdb629f8f4d8b92f660f6268ddda18dd76ab50d58d3f3102a298'],
  omni: ['0a461757aa7560bbbf63da14fcbab70740bee2a93acb173c20897b36f7d81e06'],
  globalfly: [
    '1c7983b806cdbfd072d845ea92fa94a48f81c1b2cedea1440a8fee81c8f89392', // GlobalFly Trade
    '5ebed82f7b63e2f2296ae5624ccce66d4b562fa99047176960b8da7835474e44', // GlobalFly Trade N
    '527ccbae0953ab8d835b0e74e86ba18d96fb9fbee9ca7cdc8595a81884cf8faf', // GlobalFly Trade D
  ],
  legacypro: ['0a26fa1a1f70390288a10ce7c6582e54ac3c519f4ce85f7d7d82a5be30c8b84e'], // LegacyPro Trade
}
const verificacaoDeriv = () =>
  (VERIFICACAO_DERIV[MARCA.id] ?? []).map((c) => `<meta name="deriv-site-verification" content="${c}" />`).join('\n    ')

/**
 * A escala do computador (src/core/escala.ts) deixa a página em 90%. As
 * medidas pela tela (vh, dvh, vw...) não acompanham: um bloco de 100dvh
 * ficaria com 90% da altura e sobraria uma faixa vazia embaixo. Aqui toda
 * medida pela tela do CSS vira "medida / --escala-pagina" (1 no celular e enquanto
 * o JS não carrega), e a página ocupa a tela inteira em qualquer escala.
 */
const UNIDADE_DA_TELA = /(-?(?:\d+\.?\d*|\.\d+))(dvh|svh|lvh|vh|dvw|svw|lvw|vw|vmin|vmax)\b/g
const medidasPelaTela = {
  postcssPlugin: 'teeds:medidas-pela-tela-na-escala',
  Declaration(decl: { value: string }) {
    if (decl.value.includes('--escala-pagina') || !/\d(?:dvh|svh|lvh|vh|dvw|svw|lvw|vw|vmin|vmax)\b/.test(decl.value)) return
    decl.value = decl.value.replace(UNIDADE_DA_TELA, 'calc($1$2 / var(--escala-pagina, 1))')
  },
}

/**
 * Safari (27/10/2026, revisão geral do celular). O projeto não tem autoprefixer:
 *  - o Safari anterior ao 18 só entende o vidro fosco, as máscaras e o
 *    user-select com o prefixo -webkit-; sem ele o efeito some no iPhone;
 *  - o texto com degradê precisa de -webkit-background-clip;
 *  - no iPhone 100vh conta a área por baixo da barra do navegador: uma janela
 *    com max-height: calc(100vh - 44px) tinha o pé escondido. Na altura máxima
 *    vale a altura visível de verdade (svh), com o vh antes para quem não tem.
 */
const PREFIXADAS = new Set(['backdrop-filter', 'user-select', 'mask', 'mask-image', 'mask-size', 'mask-position', 'mask-repeat', 'mask-mode'])
const paraSafari = {
  postcssPlugin: 'teeds:safari',
  Declaration(decl: any) {
    const irmaos = (prop: string) => decl.parent?.some?.((n: any) => n.type === 'decl' && n.prop === prop)
    if (PREFIXADAS.has(decl.prop) && !irmaos(`-webkit-${decl.prop}`)) decl.cloneBefore({ prop: `-webkit-${decl.prop}` })
    if (decl.prop === 'background-clip' && /\btext\b/.test(decl.value) && !irmaos('-webkit-background-clip')) decl.cloneBefore({ prop: '-webkit-background-clip' })
    if (decl.prop === 'max-height' && /\d(?:\.\d+)?vh\b/.test(decl.value) && !decl.value.includes('svh') && !decl._safari) {
      const visivel = decl.cloneAfter({ value: decl.value.replace(/(\d(?:\.\d+)?)vh\b/g, '$1svh') })
      visivel._safari = true; decl._safari = true
    }
  },
}

/**
 * Celular deitado é celular (11/11/2026, print do Victor no iPhone Pro Max deitado: o app abria
 * com a casca do computador, porque deitado ele tem 932 px de largura, e a tela das I.A. "cabia
 * na altura do monitor" — 430 px —, cortada e sem rolar). A casca do celular inteira (menu ☰,
 * topo fixo, barra de baixo) é escrita como `@media (max-width: 900px)`; aqui cada uma dessas
 * consultas ganha uma irmã que vale também para tela de toque baixa (celular deitado), e as de
 * computador (`min-width: 901px`) deixam de valer nela. Computador com mouse não muda nada.
 * A mesma consulta, para o JS: CONSULTA_CELULAR em src/core/celular.ts.
 */
const DEITADO = '(max-height: 500px) and (pointer: coarse)'
const ATE_900 = /\(\s*max-width:\s*900px\s*\)/
const DESDE_901 = /\(\s*min-width:\s*90[01]px\s*\)/
const dividirConsultas = (params: string): string[] => {
  const partes: string[] = []; let nivel = 0, atual = ''
  for (const c of params) {
    if (c === '(') nivel++
    if (c === ')') nivel--
    if (c === ',' && nivel === 0) { partes.push(atual.trim()); atual = ''; continue }
    atual += c
  }
  if (atual.trim()) partes.push(atual.trim())
  return partes
}
const celularDeitado = {
  postcssPlugin: 'teeds:celular-deitado',
  AtRule: {
    media(regra: { params: string; _deitado?: boolean }) {
      if (regra._deitado || !(ATE_900.test(regra.params) || DESDE_901.test(regra.params))) return
      regra._deitado = true
      regra.params = dividirConsultas(regra.params).flatMap((q) => {
        if (ATE_900.test(q)) return [q, q.replace(ATE_900, DEITADO)]
        if (DESDE_901.test(q)) return [q.replace(DESDE_901, '(min-width: 901px) and (min-height: 501px)'), q.replace(DESDE_901, '(min-width: 901px) and (pointer: fine)')]
        return [q]
      }).join(', ')
    },
  },
}

export default defineConfig({
  base: MARCA.base,
  // paraSafari antes: o svh que ele cria também passa pela escala do computador
  css: { postcss: { plugins: [celularDeitado, paraSafari, medidasPelaTela] } },
  plugins: [
    cascaPorMarca(),
    paletaDaMarca(PALETAS[MARCA.id] ?? PALETAS[FAMILIA], TRADUCAO),
    {
      // No servidor de desenvolvimento, as peças próprias da marca (sobrepor-<marca>/ e os
      // ícones dela no lugar dos da família) entram por cima como no site montado (25/11/2026).
      name: 'teeds:sobrepor-no-dev',
      apply: 'serve' as const,
      configureServer(servidor: { middlewares: { use: (f: (req: { url?: string }, res: { setHeader: (a: string, b: string) => void; end: (c: Buffer) => void }, next: () => void) => void) => void } }) {
        if (MARCA.id === FAMILIA) return
        const TIPOS: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', ico: 'image/x-icon', json: 'application/json' }
        servidor.middlewares.use((req, res, next) => {
          const caminho = decodeURIComponent((req.url ?? '').split('?')[0])
          if (caminho.includes('..')) return next()
          const candidatos = [join(RAIZ, `sobrepor-${MARCA.id}`, caminho)]
          if (caminho.startsWith(`/pwa-${FAMILIA}/`)) candidatos.push(join(RAIZ, 'public', `pwa-${MARCA.id}`, caminho.slice(`/pwa-${FAMILIA}/`.length)))
          const achado = candidatos.find((f) => existsSync(f) && statSync(f).isFile())
          if (!achado) return next()
          res.setHeader('Content-Type', TIPOS[achado.split('.').pop() ?? ''] ?? 'application/octet-stream')
          res.setHeader('Cache-Control', 'no-store')
          res.end(readFileSync(achado))
        })
      },
    },
    react(),
    {
      // O nome e o emblema entram no index.html na hora do build. O titulo da
      // aba e o icone tambem sao marca — se ficassem fixos, a OMNI abriria
      // com o touro da Teeds no favicon.
      name: 'teeds:marca-no-html',
      // 'pre' porque o Vite tenta resolver o href de cada <link> como
      // arquivo: se ele vir o marcador antes da troca, quebra o build.
      transformIndexHtml: {
        order: 'pre' as const,
        handler: (html: string) =>
          html
            .replaceAll('%BASE%', MARCA.base)
            .replaceAll('%EMBLEMA%', MARCA.emblema)
            .replaceAll('%MARCA%', MARCA.id)
            .replaceAll('%THEME%', FUNDO_DA_MARCA[MARCA.id] ?? '#090a0d')
            .replaceAll('%NOME%', NOME_CURTO[MARCA.id] ?? MARCA.nome)
            .replace('%FONTES%', FONTES_DA_MARCA[MARCA.id] ?? FONTES_DA_MARCA[FAMILIA] ?? FONTES_DA_MARCA.teeds)
            .replace('%ABERTURA%', aberturaDoApp())
            .replace('%VERIFICACAO_DERIV%', verificacaoDeriv())
            .replace('</head>', `${telasDeAbertura()}</head>`),
      },
    },
    {
      /*
        Abrir mais rápido (31/10/2026). Logo depois do JS principal o app pede o
        Início, a decolagem e os recursos do app, e cada um puxa os próprios
        pedaços: uma fila de idas e vindas antes da primeira tela. Com o aviso no
        <head> o navegador baixa tudo junto com o principal. O "?v=" entra
        depois, em scripts/versao.mjs, igual aos outros assets. O crossorigin é o
        mesmo que o carregador do Vite usa: sem ele o CSS seria baixado duas vezes.
      */
      name: 'teeds:adiantar-a-abertura',
      transformIndexHtml: {
        order: 'post' as const,
        handler: (html: string, ctx: { bundle?: Record<string, any> }) => {
          if (!ctx.bundle) return html
          const nomes = [MARCA.inicio && 'InicioPagina', MARCA.decolagem && 'Decolagem', MARCA.appNativo && 'RecursosDeApp'].filter(Boolean)
          const pedacos = Object.values(ctx.bundle).filter((c: any) => c.type === 'chunk')
          const porArquivo = new Map(pedacos.map((c: any) => [c.fileName, c]))
          const js = new Set<string>(); const css = new Set<string>()
          const juntar = (c: any) => {
            if (!c || c.isEntry || js.has(c.fileName)) return
            js.add(c.fileName)
            for (const f of c.viteMetadata?.importedCss ?? []) css.add(f)
            for (const f of c.imports ?? []) juntar(porArquivo.get(f))
          }
          for (const c of pedacos) if (!c.isEntry && nomes.includes(c.name) && c.isDynamicEntry) juntar(c)
          return {
            html,
            tags: [
              ...[...js].map((f) => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `${MARCA.base}${f}` }, injectTo: 'head' as const })),
              ...[...css].map((f) => ({ tag: 'link', attrs: { rel: 'preload', as: 'style', crossorigin: true, href: `${MARCA.base}${f}` }, injectTo: 'head' as const })),
            ],
          }
        },
      },
    },
    {
      // A pasta public/ e copiada inteira, entao o emblema da Teeds ia parar
      // dentro do site da OMNI. Ninguem ve na tela — mas quem digitar o
      // endereco do arquivo ve, e a regra e nao ter marca alheia la dentro.
      name: 'teeds:so-o-emblema-desta-marca',
      closeBundle: () => {
        // A landing de captacao e a mesma estrutura nas duas marcas; ela
        // identifica a marca pelo dominio e fica disponivel em /cadastro/.
        // Copiar no build evita manter duas versoes que poderiam divergir.
        // Termos e políticas públicos (27/10/2026): /termos/, a partir dos mesmos .md do aceite
        const pastaDosTermos = join(SRC, 'termos', MARCA.id)
        rmSync(join(SAIDA, 'termos'), { recursive: true, force: true })
        if (MARCA.termos && existsSync(pastaDosTermos)) {
          const versao = readFileSync(join(SRC, 'core', 'teeds', 'termos.ts'), 'utf8').match(/DATA_DA_VERSAO = '([^']+)'/)?.[1] ?? ''
          cpSync(pastaDosTermos, join(SAIDA, 'termos'), { recursive: true, filter: (f) => !f.endsWith('.md') })
          writeFileSync(join(SAIDA, 'termos', 'index.html'), paginaDosTermos(pastaDosTermos, MARCA.prosa, versao))
        }
        // 25/11/2026: /favicon.ico na raiz, com o ícone da marca. O navegador e o Google pedem
        // esse endereço em toda página sem ícone próprio (redirecionamentos, termos, 404) e
        // davam 404. Na Legacy Pro, a pasta pwa-legacypro já tem o ícone da marca.
        const iconeDaMarca = join(SAIDA, `pwa-${MARCA.id}`, 'favicon.ico')
        if (existsSync(iconeDaMarca)) copyFileSync(iconeDaMarca, join(SAIDA, 'favicon.ico'))
        const destinoCaptura = join(SAIDA, 'cadastro')
        rmSync(destinoCaptura, { recursive: true, force: true })
        // 26/10/2026: a GlobalFly tem a captação própria do lançamento
        // (cadastro -> questionário -> obrigado), em captura-globalfly/.
        if (FAMILIA === 'globalfly') {
          cpSync(join(RAIZ, 'captura-globalfly'), destinoCaptura, { recursive: true })
          const estilo = readFileSync(join(destinoCaptura, 'estilo.css'), 'utf8')
          const comum = readFileSync(join(destinoCaptura, 'captura.js'), 'utf8')
          for (const pagina of ['index.html', 'questionario/index.html', 'obrigado/index.html']) {
            const arquivo = join(destinoCaptura, pagina)
            writeFileSync(arquivo, readFileSync(arquivo, 'utf8')
              .replace(/<link rel="stylesheet" href="(?:\.\.?\/)estilo\.css" \/>/, () => `<style>${estilo}</style>`)
              .replace(/<script src="(?:\.\.?\/)captura\.js"><\/script>/, () => `<script>${comum}</script>`))
            // 25/11/2026: na outra marca da família (Legacy Pro), o nome e o endereço dela.
            if (MARCA.id !== 'globalfly') {
              const host = new URL(MARCA.redirectUri).host
              writeFileSync(arquivo, readFileSync(arquivo, 'utf8')
                .replace(/GlobalFly Trade/g, MARCA.prosa)
                .replace(/GlobalFly/g, MARCA.nomeCurto ?? MARCA.prosa)
                .replace(/\bGF (?=(Raptor|Falcon|Legacy|Gulf|Phenom|Member)\b)/g, `${MARCA.sigla ?? 'GF'} `)
                .replace(/globalflytrade\.com/g, host))
              // e as cores do manual dela (a página é escrita na paleta da GF)
              if (TRADUCAO) writeFileSync(arquivo, traduzir(readFileSync(arquivo, 'utf8'), TRADUCAO))
            }
          }
          rmSync(join(destinoCaptura, 'estilo.css'), { force: true })
          rmSync(join(destinoCaptura, 'captura.js'), { force: true })
        } else {
          cpSync(join(RAIZ, 'captura'), destinoCaptura, { recursive: true })
          rmSync(join(destinoCaptura, 'LEIA-ME.md'), { force: true })
          // O GitHub Pages e alguns navegadores guardaram o primeiro 404 dos
          // recursos externos e exibiram apenas HTML cru. A landing e pequena:
          // embutir CSS e JS no próprio documento elimina essa dependência e
          // garante uma única resposta completa, inclusive no primeiro acesso.
          const htmlCaptura = readFileSync(join(destinoCaptura, 'index.html'), 'utf8')
            .replace('<link rel="stylesheet" href="./landing.css?v=202609091" />', `<style>${readFileSync(join(destinoCaptura, 'landing.css'), 'utf8')}</style>`)
            .replace('<script src="./landing.js?v=202609091"></script>', `<script>${readFileSync(join(destinoCaptura, 'landing.js'), 'utf8')}</script>`)
          writeFileSync(join(destinoCaptura, 'index.html'), htmlCaptura)
          rmSync(join(destinoCaptura, 'landing.css'), { force: true })
          rmSync(join(destinoCaptura, 'landing.js'), { force: true })
        }
        // Super Live (25/11/2026, Victor e Naor, domingo 29/11 às 20h): página de captura em /superlive/
        // (e /n/superlive/, /v/superlive/ logo abaixo). Usa o estilo e o captura.js da captação da GF,
        // embutidos como nas páginas do /cadastro.
        const destinoSuperLive = join(SAIDA, 'superlive')
        rmSync(destinoSuperLive, { recursive: true, force: true })
        if (MARCA.id === 'globalfly' && existsSync(join(RAIZ, 'superlive-globalfly'))) {
          cpSync(join(RAIZ, 'superlive-globalfly'), destinoSuperLive, { recursive: true })
          const base = readFileSync(join(RAIZ, 'captura-globalfly', 'estilo.css'), 'utf8')
          const proprio = readFileSync(join(destinoSuperLive, 'superlive.css'), 'utf8')
          const comum = readFileSync(join(RAIZ, 'captura-globalfly', 'captura.js'), 'utf8')
          for (const pagina of ['index.html', 'obrigado/index.html']) {
            const arquivo = join(destinoSuperLive, pagina)
            writeFileSync(arquivo, readFileSync(arquivo, 'utf8')
              .replace(/<link rel="stylesheet" href="(?:\.\.\/)+estilo\.css" \/>/, () => `<style>${base}</style>`)
              .replace(/<link rel="stylesheet" href="(?:\.\.?\/)superlive\.css" \/>/, () => `<style>${proprio}</style>`)
              .replace(/<script src="(?:\.\.\/)+captura\.js"><\/script>/, () => `<script>${comum}</script>`))
          }
          rmSync(join(destinoSuperLive, 'superlive.css'), { force: true })
          // 08/12/2026 (Tiago: "pq ainda tem gente se cadastrando nessa super live? ja foi"): a live foi em 29/11.
          // /superlive, /v/superlive e /n/superlive (e os curtos /v/sl-stories...) passam a abrir o cadastro normal
          // do parceiro. O ?o= segue (Central de rastreio) e as marcações dizem que veio da Super Live encerrada.
          // Como o caminho deixa de ser /superlive, a ficha não vira "Super Live" (teeds_lead_pendente) e o e-mail
          // "sua vaga está garantida, domingo 29/11" não sai mais. A página original fica em superlive-globalfly/.
          const encerrada = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="robots" content="noindex"><meta name="theme-color" content="#030A15"><title>${NOME_CURTO[MARCA.id] ?? MARCA.nome}</title><script>(function(){var q=new URLSearchParams(location.search),m=location.pathname.match(/^\\/([a-z0-9]{1,20})\\/superlive(\\/|$)/),o=(q.get('o')||'').toLowerCase(),c=o.replace(/^sl-[a-z]+-/,'')||'direto',d={utm_source:'superlive',utm_medium:c,utm_campaign:'superlive-encerrada'};for(var k in d)if(!q.has(k))q.set(k,d[k]);q.set('cadastro','1');if(m&&!q.has('parceiro'))q.set('parceiro',m[1]);location.replace('/?'+q.toString()+location.hash)})()</script><noscript><meta http-equiv="refresh" content="0; url=/?cadastro=1"></noscript><style>html,body{margin:0;min-height:100%;background:#030A15}</style></head><body></body></html>`
          for (const pagina of ['index.html', 'obrigado/index.html']) writeFileSync(join(destinoSuperLive, pagina), encerrada)
        }
        // Funil do webinário (30/11/2026, Tiago + Naor): 7 páginas em /n/<página>/ e /v/<página>/
        // (aula → horario → confirmado → sala → planos → ativar → pronto). Estilo e scripts embutidos
        // em cada página, como na Super Live. Só no site da GlobalFly; o protagonista sai do endereço.
        const PAGINAS_DO_WEBINARIO = ['aula', 'horario', 'confirmado', 'sala', 'planos', 'ativar', 'pronto']
        const destinoWebinario = join(SAIDA, '.webinario')
        rmSync(destinoWebinario, { recursive: true, force: true })
        if (MARCA.id === 'globalfly' && existsSync(join(RAIZ, 'webinario-globalfly'))) {
          const base = readFileSync(join(RAIZ, 'captura-globalfly', 'estilo.css'), 'utf8')
          const comum = readFileSync(join(RAIZ, 'captura-globalfly', 'captura.js'), 'utf8')
          const estilo = readFileSync(join(RAIZ, 'webinario-globalfly', 'webinario.css'), 'utf8')
          const funil = readFileSync(join(RAIZ, 'webinario-globalfly', 'webinario.js'), 'utf8')
          for (const pagina of PAGINAS_DO_WEBINARIO) {
            mkdirSync(join(destinoWebinario, pagina), { recursive: true })
            writeFileSync(join(destinoWebinario, pagina, 'index.html'), readFileSync(join(RAIZ, 'webinario-globalfly', pagina, 'index.html'), 'utf8')
              .replace('<link rel="stylesheet" href="../estilo.css" />', () => `<style>${base}</style>`)
              .replace('<link rel="stylesheet" href="../webinario.css" />', () => `<style>${estilo}</style>`)
              .replace('<script src="../captura.js"></script>', () => `<script>${comum}</script>`)
              .replace('<script src="../webinario.js"></script>', () => `<script>${funil}</script>`)
              // a cabine das I.A. da Super Live (reprise de sessões reais), na página da aula
              .replace('<link rel="stylesheet" href="../cabine.css" />', () => `<style>${readFileSync(join(RAIZ, 'superlive-globalfly', 'cabine.css'), 'utf8')}</style>`)
              .replace('<script src="../cabine.js" defer></script>', () => `<script>${readFileSync(join(RAIZ, 'superlive-globalfly', 'cabine.js'), 'utf8')}</script>`))
          }
        }
        for (const outra of Object.values(MARCAS)) {
          if (outra.id === MARCA.id) continue
          // As peças da família ficam (a Legacy Pro usa as da GlobalFly enquanto não tem as suas).
          if (outra.id === FAMILIA) continue
          // 30/11/2026: a Legacy Pro herda o emblema da GlobalFly (...MARCAS.globalfly); sem esta conferência a
          // montagem da GF apagava o próprio monograma (ícone quebrado no menu desde 25/11)
          if (outra.emblema !== MARCA.emblema) rmSync(join(SAIDA, outra.emblema), { force: true })
          // Toda peca de marca na raiz com o prefixo da outra (assinatura,
          // monograma claro da GlobalFly...) fica so no site dela.
          for (const arquivo of readdirSync(SAIDA)) if (arquivo.startsWith(`${outra.id}-`) && /\.(png|svg|webp|jpg|pdf)$/.test(arquivo)) rmSync(join(SAIDA, arquivo), { force: true })
          rmSync(join(SAIDA, `pwa-${outra.id}`), { recursive: true, force: true })
          // Capas de aula exclusivas de uma marca (aulas-globalfly/...).
          if (outra.id !== 'teeds') rmSync(join(SAIDA, `aulas-${outra.id}`), { recursive: true, force: true })
          // Fundos de câmera da live (fundos-globalfly/...): só no site da marca.
          rmSync(join(SAIDA, `fundos-${outra.id}`), { recursive: true, force: true })
          // Cenas prontas do estúdio da live (estudio-globalfly/...): só no site da marca.
          rmSync(join(SAIDA, `estudio-${outra.id}`), { recursive: true, force: true })
          // Fotos da vitrine de robôs (robos-globalfly/...): só no site da marca.
          rmSync(join(SAIDA, `robos-${outra.id}`), { recursive: true, force: true })
          // Cenas do login (login-globalfly/...): só no site da marca.
          rmSync(join(SAIDA, `login-${outra.id}`), { recursive: true, force: true })
          // Artes do checkout externo (checkout-globalfly/: capas e banners da Cakto): só no site da marca.
          rmSync(join(SAIDA, `checkout-${outra.id}`), { recursive: true, force: true })
          // Pôsteres das páginas do funil do webinário (webinario-globalfly/...): só no site da marca.
          rmSync(join(SAIDA, `webinario-${outra.id}`), { recursive: true, force: true })
          // As telas da landing sao capturadas por marca: as da outra nao entram neste site.
          const telas = join(destinoCaptura, 'plataforma')
          if (existsSync(telas)) for (const arquivo of readdirSync(telas)) if (arquivo.startsWith(`${outra.id}-`)) rmSync(join(telas, arquivo), { force: true })
        }
        // O logotipo completo da Teeds so faz sentido no site da Teeds.
        if (MARCA.id !== 'teeds') {
          rmSync(join(SAIDA, 'teeds-completo.png'), { force: true })
          // As capas editoriais novas sao exclusivas da sala de aula Teeds.
          // A OMNI conserva as capas anteriores e nem recebe estes arquivos.
          rmSync(join(SAIDA, 'aulas-teeds'), { recursive: true, force: true })
        }
        // A GlobalFly tem as proprias capas (aulas-globalfly/): as da OMNI nao vao.
        if (FAMILIA === 'globalfly') rmSync(join(SAIDA, 'aulas-especialista'), { recursive: true, force: true })
        // Links dos parceiros de divulgação (27/10/2026): /n, /v... abrem o cadastro
        // levando o código; quem guarda e grava é src/core/teeds/parceiro.ts.
        for (const codigo of MARCA.parceiros ?? []) {
          if (!/^[a-z0-9]{1,20}$/.test(codigo)) continue
          const pasta = join(SAIDA, codigo)
          rmSync(pasta, { recursive: true, force: true })
          cpSync(join(SAIDA, 'cadastre-se'), pasta, { recursive: true })
          const arquivo = join(pasta, 'index.html')
          writeFileSync(arquivo, readFileSync(arquivo, 'utf8')
            .replace("content=\"0; url=/?cadastro=1\"", `content="0; url=/?cadastro=1&amp;parceiro=${codigo}"`)
            .replace("q.set('cadastro', '1')", `q.set('cadastro', '1'); q.set('parceiro', '${codigo}')`))
          // A landing do lançamento também mora no endereço do parceiro (/n/cadastro/): o /n fica
          // na barra do começo ao fim (Tiago, 27/10/2026). A página lê o parceiro do próprio caminho.
          if (existsSync(join(SAIDA, 'cadastro'))) cpSync(join(SAIDA, 'cadastro'), join(pasta, 'cadastro'), { recursive: true })
          // a Super Live também no endereço do parceiro (/v/superlive/): o pixel e a comunidade são os dele
          if (existsSync(destinoSuperLive)) cpSync(destinoSuperLive, join(pasta, 'superlive'), { recursive: true })
          // as 7 páginas do funil do webinário, só no /n e no /v (o Naor e o Victor são os protagonistas)
          if (existsSync(destinoWebinario) && (codigo === 'n' || codigo === 'v')) cpSync(destinoWebinario, pasta, { recursive: true })
          // 16/11/2026 (Tiago): /n/trafego e /v/trafego são a página de venda do tráfego pago. Abre o mesmo
          // cadastro com planos, marcada como 'trafego' (entradaInicial.ts: paginaDeVenda), para ganhar a VSL
          // e ser medida à parte; a /n/cadastro continua como está.
          if (MARCA.planosNoCadastro) {
            mkdirSync(join(pasta, 'trafego'), { recursive: true })
            writeFileSync(join(pasta, 'trafego', 'index.html'), `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="robots" content="noindex"><meta name="theme-color" content="#030A15"><title>${NOME_CURTO[MARCA.id] ?? MARCA.nome}</title><style>html,body{margin:0;height:100%;background:#030A15}</style><script>(function(){var q=new URLSearchParams(location.search);q.set('cadastro','1');q.set('pagina','trafego');if(!q.has('parceiro'))q.set('parceiro','${codigo}');location.replace('/?'+q.toString()+location.hash)})()</script><noscript><meta http-equiv="refresh" content="0; url=/?cadastro=1&amp;pagina=trafego&amp;parceiro=${codigo}"></noscript></head><body></body></html>`)
          }
        }
        // O CNAME e o que diz ao GitHub Pages qual dominio serve esta pasta.
        // Sai da tabela de marcas, nao de um arquivo escrito a mao: dominio
        // trocado num lugar so.
        rmSync(destinoWebinario, { recursive: true, force: true })
        writeFileSync(join(SAIDA, 'CNAME'), new URL(MARCA.redirectUri).hostname + '\n')
        // Endereço que não existe (/robos, /aulas...) cai no app em vez do 404 cru do GitHub:
        // a primeira parte do caminho vira a tela pedida (?tela=), o app ignora o que não conhece.
        // 27/10/2026: com parceiros, /n/manual abre o Manual guardando o parceiro (parceiro_rota: sem contar clique).
        const parceirosDoSite = JSON.stringify((MARCA.parceiros ?? []).filter((c) => /^[a-z0-9]{1,20}$/.test(c)))
        writeFileSync(join(SAIDA, '404.html'), `<!doctype html><meta charset="utf-8"><title>${NOME_CURTO[MARCA.id] ?? MARCA.nome}</title><script>(function(){var s=location.pathname.split('/').filter(Boolean);var P=${parceirosDoSite};var r=s.length&&P.indexOf(s[0])>=0?s.shift():'';var p=s[0]||'';var q=location.search?location.search.slice(1):'';var t=p==='s'&&s[1]?'story='+encodeURIComponent(s[1]):/^[a-z][a-z-]*$/.test(p)?'tela='+p:'';var x=r?'parceiro_rota='+r:'';var a=[t,q,x].filter(Boolean);location.replace('/'+(a.length?'?'+a.join('&'):'')+location.hash)})()</script>`)
        // 02/11/2026: /n/inicio e /v/inicio de verdade (os e-mails do lançamento levam para lá):
        // abrem a tela de ENTRAR guardando o parceiro, com resposta 200 (o /n/ abre o cadastro)
        for (const codigo of MARCA.parceiros ?? []) {
          if (!/^[a-z0-9]{1,20}$/.test(codigo)) continue
          mkdirSync(join(SAIDA, codigo, 'inicio'), { recursive: true })
          cpSync(join(SAIDA, '404.html'), join(SAIDA, codigo, 'inicio', 'index.html'))
          // 09/11/2026 (Tiago): /n/aovivo e /v/aovivo são o link dos membros para a sala de treino da Central:
          // abrem o "Ao vivo" na sala (?treino=1) guardando a vitrine do parceiro (parceiro_rota: sem contar clique)
          mkdirSync(join(SAIDA, codigo, 'aovivo'), { recursive: true })
          writeFileSync(join(SAIDA, codigo, 'aovivo', 'index.html'), `<!doctype html><meta charset="utf-8"><title>${NOME_CURTO[MARCA.id] ?? MARCA.nome}</title><script>(function(){var q=location.search?location.search.slice(1):'';location.replace('/?'+['treino=1',q,'parceiro_rota=${codigo}'].filter(Boolean).join('&')+location.hash)})()</script>`)
          // 27/11/2026 (Victor: "link gigante para mandar no direct"): links curtos da Divulgação.
          // /v/ib = o mesmo que /v?utm_source=instagram&utm_medium=bio&utm_campaign=cadastro-planos,
          // com as mesmas marcações (src/core/teeds/linkCurto.ts). Vai direto ao destino final que o
          // /v abriria (cadastro=1 + parceiro), sem passar pela página do /v; o que vier na barra
          // (fbclid etc.) segue junto.
          for (const curto of todosOsCodigosCurtos()) {
            const params = new URLSearchParams({ ...(curto.plano ? { plano: curto.plano } : {}), ...curto.utm, cadastro: '1', parceiro: codigo })
            const definir = JSON.stringify(Object.fromEntries(params))
            mkdirSync(join(SAIDA, codigo, curto.codigo), { recursive: true })
            writeFileSync(join(SAIDA, codigo, curto.codigo, 'index.html'), `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Cadastro · ${NOME_CURTO[MARCA.id] ?? MARCA.nome}</title><script>(function(){var q=new URLSearchParams(location.search),d=${definir};for(var k in d)q.set(k,d[k]);location.replace('/?'+q.toString()+location.hash)})()</script><noscript><meta http-equiv="refresh" content="0; url=/?${params.toString().replace(/&/g, '&amp;')}"></noscript><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0f14;color:#8b9bb0;font:15px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}</style></head><body><p>Abrindo o cadastro…</p></body></html>`)
          }
          // Super Live: /v/sl-direct abre /v/superlive/?o=sl-victor-direct (o código da Central de rastreio
          // que o painel da Super Live conta). Só onde a página da Super Live existe.
          if (existsSync(join(SAIDA, codigo, 'superlive'))) for (const sl of linksDaSuperLive(codigo)) {
            mkdirSync(join(SAIDA, codigo, sl.curto), { recursive: true })
            writeFileSync(join(SAIDA, codigo, sl.curto, 'index.html'), `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Super Live · ${NOME_CURTO[MARCA.id] ?? MARCA.nome}</title><script>(function(){var q=new URLSearchParams(location.search);q.set('o','${sl.o}');location.replace('/${codigo}/superlive/?'+q.toString()+location.hash)})()</script><noscript><meta http-equiv="refresh" content="0; url=/${codigo}/superlive/?o=${sl.o}"></noscript><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#030A15;color:#8b9bb0;font:15px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}</style></head><body><p>Abrindo a Super Live…</p></body></html>`)
          }
          // 01/12/2026 (Tiago: "todos os links do funil trackeados, na pegada dos links curtos"): o webinário.
          // /n/a-ib abre /n/aula/ com as marcações da rede; /n/r/vespera abre a página da mensagem com as
          // marcações da régua. O que vier na barra (?t= da turma, utm_term com o id da pessoa, fbclid...)
          // segue junto e não é trocado.
          if (existsSync(join(SAIDA, codigo, 'aula'))) {
            const curtinha = (pasta: string, destino: string, utm: Record<string, string>, texto: string) => {
              mkdirSync(join(SAIDA, codigo, pasta), { recursive: true })
              writeFileSync(join(SAIDA, codigo, pasta, 'index.html'), `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${NOME_CURTO[MARCA.id] ?? MARCA.nome}</title><script>(function(){var q=new URLSearchParams(location.search),d=${JSON.stringify(utm)};for(var k in d)if(!q.has(k))q.set(k,d[k]);location.replace('/${codigo}/${destino}/?'+q.toString()+location.hash)})()</script><noscript><meta http-equiv="refresh" content="0; url=/${codigo}/${destino}/?${new URLSearchParams(utm).toString().replace(/&/g, '&amp;')}"></noscript><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#030A15;color:#8b9bb0;font:15px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}</style></head><body><p>${texto}</p></body></html>`)
            }
            for (const l of linksDoWebinario()) curtinha(l.curto, 'aula', l.utm, 'Abrindo a aula…')
            for (const m of LINKS_DA_REGUA) curtinha(`r/${m.codigo}`, m.pagina, marcacoesDaRegua(m), 'Abrindo…')
          }
          // 08/12/2026 (Tiago: "tudo trackeado e no formato de link mais curto"): os links do atendimento no
          // WhatsApp. /v/entrar abre a tela de entrar com as marcações da mensagem; /v/corretora e /v/grupo saem
          // do site, então a página curta anota o clique (/publico/visita) e só depois encaminha. O que vier
          // depois do "?" sem nome é o código do lead no NicoChat (vira utm_term: quem clicou).
          const atendimento = MARCA.id === 'globalfly' ? ATENDIMENTO_DOS_PARCEIROS[codigo] : undefined
          if (atendimento) {
            const termo = `var t=(location.search||'').slice(1);t=/^[A-Za-z0-9_-]{3,40}$/.test(t)?t:(new URLSearchParams(location.search).get('utm_term')||'');`
            const estilo = `<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#030A15;color:#8b9bb0;font:15px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}</style>`
            const cabeca = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${NOME_CURTO[MARCA.id] ?? MARCA.nome}</title>`
            for (const l of LINKS_DO_ATENDIMENTO) {
              const utm = marcacoesDoAtendimento(codigo, l)
              // destino de fora (corretora, grupo) ou a tela de entrar com as marcações; nos dois casos a página
              // curta anota o clique antes (o app só anota a 1ª visita de cada sessão do navegador)
              const fora = l.destino === 'corretora' ? atendimento.corretora : l.destino === 'comunidade' ? atendimento.comunidade : ''
              const dentro = `/${codigo}/inicio?${new URLSearchParams(utm).toString()}`
              const destino = fora ? `var u=${JSON.stringify(fora)};` : `var u=${JSON.stringify(dentro)}+(t?'&utm_term='+encodeURIComponent(t):'');`
              const corpo = JSON.stringify({ marca: MARCA.id, origem: utm.utm_source, meio: utm.utm_medium, campanha: utm.utm_campaign, conteudo: utm.utm_content })
              mkdirSync(join(SAIDA, codigo, l.codigo), { recursive: true })
              writeFileSync(join(SAIDA, codigo, l.codigo, 'index.html'), `${cabeca}<script>(function(){${termo}${destino}var foi=false,ir=function(){if(!foi){foi=true;location.replace(u)}};try{var k='${MARCA.id}.visitante',v=null;try{v=JSON.parse(localStorage.getItem(k)||'null')}catch(e){}if(!v||v.length<8){v=((window.crypto&&crypto.randomUUID)?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2,12)).replace(/[^a-zA-Z0-9]/g,'').slice(0,32);try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}var c=${corpo},a=navigator.userAgent;c.visitante=v;c.termo=t;c.referencia='';c.dispositivo=/iPad|Tablet/i.test(a)?'tablet':/Mobi|Android|iPhone/i.test(a)?'celular':'computador';c.idioma=navigator.language||'';try{c.fuso=Intl.DateTimeFormat().resolvedOptions().timeZone||''}catch(e){c.fuso=''}c.caminho=location.pathname;fetch(${JSON.stringify(`${motorDaMarca(MARCA.id)}/publico/visita`)},{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(c),keepalive:true}).then(ir,ir)}catch(e){}setTimeout(ir,1200)})()</script><noscript><meta http-equiv="refresh" content="0; url=${(fora || dentro).replace(/&/g, '&amp;')}"></noscript>${estilo}</head><body><p>Abrindo…</p></body></html>`)
            }
          }
        }

        // 09/11/2026, dia da live: globalflytrade.com/live leva ao link da transmissão (que é fora da
        // plataforma); os e-mails, os avisos no celular e a agenda apontam para cá
        if (MARCA.id === 'globalfly' && existsSync(join(RAIZ, 'live-globalfly'))) {
          cpSync(join(RAIZ, 'live-globalfly'), join(SAIDA, 'live'), { recursive: true })
        }

        /*
          Peças próprias de uma marca da família (25/11/2026, Legacy Pro). A casca da GlobalFly
          cita os arquivos dela pelo nome (globalfly-gf-claro.png, login-globalfly/...). No site
          da outra marca, o que estiver em sobrepor-<marca>/ entra POR CIMA, com o mesmo nome:
          o endereço fica o da família, o desenho é o da marca. Os ícones do app (pwa-<marca>/)
          também cobrem os da família, que alguns componentes citam direto.
          As peças saem de scripts/marca-legacypro/gerar.py.
        */
        if (MARCA.id !== FAMILIA) {
          const sobrepor = join(RAIZ, `sobrepor-${MARCA.id}`)
          if (existsSync(sobrepor)) cpSync(sobrepor, SAIDA, { recursive: true })
          // a apostila da família é da outra marca: só fica se a ficha desta apontar para ela
          if (!MARCA.apostila) rmSync(join(SAIDA, `${FAMILIA}-apostila.pdf`), { force: true })
          const pwaDaMarca = join(RAIZ, 'public', `pwa-${MARCA.id}`)
          if (existsSync(pwaDaMarca)) {
            // as telas da loja e as de abertura da família mostram a outra marca: saem
            rmSync(join(SAIDA, `pwa-${FAMILIA}`), { recursive: true, force: true })
            cpSync(pwaDaMarca, join(SAIDA, `pwa-${FAMILIA}`), { recursive: true })
          }
        }

        const pwaDir = `pwa-${MARCA.id}`
        const fundo = FUNDO_DA_MARCA[MARCA.id] ?? '#090a0d'
        const curto = NOME_CURTO[MARCA.id] ?? MARCA.prosa
        const nome = MARCA.id === 'globalfly' ? 'GlobalFly Trade' : `${curto} Trading Platform`
        const base = {
          id: '/', name: nome, short_name: curto,
          description: `${MARCA.prosa} — operações manuais, robôs e acompanhamento em um só lugar.`,
          lang: 'pt-BR', dir: 'ltr', start_url: '/', scope: '/', display: 'standalone',
          display_override: ['standalone', 'minimal-ui'],
          orientation: 'any', background_color: fundo, theme_color: fundo,
          categories: ['finance', 'business', 'education'],
          icons: [
            { src: `${pwaDir}/icon-192.png`, sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: `${pwaDir}/icon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
          ],
        }
        // App com cara de nativo (GlobalFly, `appNativo`): ícone mascarável
        // próprio, monocromático, atalhos no ícone e as telas que a loja do
        // Android mostra antes de instalar.
        const pasta = join(__dirname, 'public', pwaDir)
        const telas = existsSync(join(pasta, 'telas')) ? readdirSync(join(pasta, 'telas')).filter((f) => f.endsWith('.png')).sort() : []
        const manifesto = !MARCA.appNativo ? base : {
          ...base,
          description: `${MARCA.prosa}: ${FAMILIA === 'globalfly' ? 'I.A. de operação' : 'robôs de operação'}, gestão de risco e acompanhamento ao vivo, na sua própria conta da corretora.`,
          start_url: '/?origem=app',
          launch_handler: { client_mode: ['navigate-existing', 'auto'] },
          prefer_related_applications: false,
          icons: [
            { src: `${pwaDir}/icon-192.png`, sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: `${pwaDir}/icon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: `${pwaDir}/icon-maskable-192.png`, sizes: '192x192', type: 'image/png', purpose: 'maskable' },
            { src: `${pwaDir}/icon-maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
            { src: `${pwaDir}/icon-monocromatico-512.png`, sizes: '512x512', type: 'image/png', purpose: 'monochrome' },
          ],
          shortcuts: [
            // na família da GlobalFly não existe a palavra "robô": é I.A. (26/10/2026)
            { name: FAMILIA === 'globalfly' ? 'I.A.' : 'Robôs', short_name: FAMILIA === 'globalfly' ? 'I.A.' : 'Robôs', description: FAMILIA === 'globalfly' ? 'Ligar e acompanhar as I.A.' : 'Ligar e acompanhar os robôs', url: '/?tela=robos', icons: [{ src: `${pwaDir}/atalhos/robos.png`, sizes: '192x192', type: 'image/png' }] },
            { name: 'Operar', short_name: 'Operar', description: 'Operação manual', url: '/?tela=operar', icons: [{ src: `${pwaDir}/atalhos/operar.png`, sizes: '192x192', type: 'image/png' }] },
            { name: 'Aulas', short_name: 'Aulas', description: 'O treinamento da plataforma', url: '/?tela=aulas', icons: [{ src: `${pwaDir}/atalhos/aulas.png`, sizes: '192x192', type: 'image/png' }] },
          ],
          screenshots: telas.map((f) => {
            const [, w, h] = f.match(/(\d+)x(\d+)/) ?? []
            return { src: `${pwaDir}/telas/${f}`, sizes: `${w}x${h}`, type: 'image/png', form_factor: Number(w) > Number(h) ? 'wide' : 'narrow', label: ROTULO_DA_TELA[f.replace(/-\d+x\d+\.png$/, '').replace(/^\d+-/, '')] ?? MARCA.prosa }
          }),
        }
        writeFileSync(join(SAIDA, 'manifest.webmanifest'), JSON.stringify(manifesto, null, 2) + '\n')
        /*
          O app instalado de cada parceiro (27/10/2026). No iPhone, o app da tela inicial não
          enxerga o que o Safari guardou: se ele abrisse na raiz, quem instalou pelo /n viraria
          "direto". Na vitrine do parceiro, a página troca o manifesto (src/main.tsx) por este,
          que abre o app já no endereço dele. Mesmo id: é o mesmo app.
        */
        for (const codigo of MARCA.parceiros ?? []) {
          if (!/^[a-z0-9]{1,20}$/.test(codigo)) continue
          const comCodigo = (u: string) => `${u}${u.includes('?') ? '&' : '?'}parceiro_rota=${codigo}`
          const doParceiro = {
            ...manifesto,
            start_url: comCodigo(manifesto.start_url),
            ...('shortcuts' in manifesto && Array.isArray(manifesto.shortcuts) ? { shortcuts: manifesto.shortcuts.map((a: { url: string }) => ({ ...a, url: comCodigo(a.url) })) } : {}),
          }
          writeFileSync(join(SAIDA, `manifest-${codigo}.webmanifest`), JSON.stringify(doParceiro, null, 2) + '\n')
        }

        const essenciais = readdirSync(join(SAIDA, 'assets'))
          .filter((arquivo) => /\.(?:js|css)$/.test(arquivo))
          .map((arquivo) => `./assets/${arquivo}`)
        const assinatura = createHash('sha256')
          .update(essenciais.map((f) => readFileSync(join(SAIDA, f.slice(2)))).join(''))
          .digest('hex').slice(0, 12)
        // 28/11/2026, Tiago: "force uma atualização em todos os PWAs instalados". Só quando a montagem é feita com
        // FORCAR_ATUALIZACAO=1 (e só na GlobalFly): ao trocar de versão, o service worker recarrega as janelas abertas,
        // mesmo com operação em andamento. Sem a variável, vale a regra de sempre (aviso + recarga só parado).
        const forcarAtualizacao = process.env.FORCAR_ATUALIZACAO === '1' && MARCA.id === 'globalfly'
        const preCache = ['./', './index.html', './manifest.webmanifest', `./${pwaDir}/icon-192.png`, `./${pwaDir}/icon-512.png`, ...essenciais]
        // O service worker. As referências a assets ganham "?v=" em scripts/versao.mjs,
        // igual ao index.html: a chave do cache muda a cada publicação e o app instalado
        // nunca fica preso a um JS velho. Regras (ver docs em scripts/versao.mjs):
        //  - navegação e JSON: rede primeiro, cache só sem rede;
        //  - assets versionados (?v=): cache primeiro (são imutáveis por versão);
        //  - imagens e fontes do próprio site: cache, atualizando por trás;
        //  - pedidos com cache 'no-store' (a checagem de versão) nunca passam pelo cache.
        //  - vídeo e áudio (os vídeos das telas da live, 24/11/2026) vão direto à rede: pedem pedaços (206), que o cache não guarda.
        writeFileSync(join(SAIDA, 'sw.js'), [
          `const CACHE='${MARCA.id}-${assinatura}';`,
          `const SHELL=${JSON.stringify(preCache)};`,
          // Só guarda peça que confere com a versão (10/11/2026). Na publicação das 17h50
          // o CDN entregou, por alguns minutos, uma tela separada da versão anterior com o
          // endereço da nova; guardada aqui, ela puxava o app velho junto e a página ficava
          // em branco até a publicação seguinte. Um JS versionado só entra no cache se todas
          // as referências "?v=" dentro dele forem da mesma versão; senão busca de novo sem
          // cache e, se ainda vier trocado, entrega sem guardar.
          `const confere=(r,x)=>{const u=new URL(r.url),v=u.searchParams.get('v');if(!x||!x.ok)return Promise.resolve(false);if(!v||!/\\.js$/.test(u.pathname))return Promise.resolve(true);return x.clone().text().then(t=>(t.match(/\\.(?:js|css)\\?v=[a-f0-9]{12}/g)||[]).every(m=>m.endsWith('='+v))).catch(()=>false)};`,
          `const buscarConferido=r=>fetch(r).then(x=>confere(r,x).then(ok=>ok?[x,true]:fetch(r.url,{cache:'reload',credentials:'same-origin'}).then(y=>confere(r,y).then(ok2=>[y,ok2])).catch(()=>[x,false])));`,
          `self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>Promise.all(SHELL.map(s=>{const q=new Request(s,{cache:'reload'});return fetch(q).then(x=>confere(q,x).then(ok=>ok&&c.put(q,x))).catch(()=>{})}))).catch(()=>{}));self.skipWaiting()});`,
          // Pré-carga da navegação (31/10/2026): o navegador já pede a página enquanto o
          // service worker acorda, em vez de esperar ele acordar para só então pedir.
          // 23/11/2026: guarda também as peças da versão ANTERIOR. Quem está com a tela antiga
          // aberta continua abrindo as telas dela com as peças dela (sem misturar versões e
          // sem recarregar no meio de uma operação); a de duas versões atrás sai.
          `const META='${MARCA.id}-meta';const ler=(c,k)=>c.match(k).then(x=>x?x.text():'');`,
          `self.addEventListener('activate',e=>e.waitUntil(caches.open(META).then(m=>Promise.all([ler(m,'./__versao/atual'),ler(m,'./__versao/anterior')]).then(([atual,anterior])=>{const prev=atual&&atual!==CACHE?atual:anterior;self.__troca=!!(atual&&atual!==CACHE);return caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE&&k!==META&&(prev?k!==prev:false)&&!(!atual&&!anterior)).map(k=>caches.delete(k)))).then(()=>Promise.all([m.put('./__versao/atual',new Response(CACHE)),m.put('./__versao/anterior',new Response(prev||''))]))})).catch(()=>{}).then(()=>self.registration.navigationPreload&&self.registration.navigationPreload.enable().catch(()=>{})).then(()=>self.clients.claim())${forcarAtualizacao ? `.then(()=>self.__troca?self.clients.matchAll({type:'window'}).then(cs=>Promise.all(cs.map(c=>c.navigate(c.url).catch(()=>{})))):null).catch(()=>{})` : ''}));`,
          `self.addEventListener('fetch',e=>{const r=e.request;const u=new URL(r.url);if(r.method!=='GET'||u.origin!==self.location.origin||r.cache==='no-store'||u.searchParams.has('vivo')||r.destination==='video'||r.destination==='audio'||r.headers.has('range'))return;`,
          // Só a RAIZ vira o app guardado para uso sem rede (09/10/2026). Antes
          // qualquer navegação era gravada como './index.html': abrir /cadastro
          // (a landing) ou /cadastre-se (o encaminhamento) trocava o app guardado
          // por outra página. Sem rede, qualquer endereço continua caindo no app.
          `if(r.mode==='navigate'){const raiz=u.pathname===new URL('./',self.location).pathname;e.respondWith(Promise.resolve(e.preloadResponse).catch(()=>null).then(p=>p||fetch(r)).then(x=>{if(x.ok&&raiz)caches.open(CACHE).then(c=>c.put('./index.html',x.clone()));return x}).catch(()=>caches.match('./index.html')));return}`,
          `if(/\\/assets\\/.+\\.(?:js|css)$/.test(u.pathname)&&u.searchParams.has('v')){e.respondWith(caches.match(r).then(h=>h||buscarConferido(r).then(([x,ok])=>{if(ok)caches.open(CACHE).then(c=>c.put(r,x.clone()));return x})));return}`,
          `if(r.destination==='image'||r.destination==='font'){e.respondWith(caches.match(r).then(h=>{const n=fetch(r).then(x=>{if(x.ok)caches.open(CACHE).then(c=>c.put(r,x.clone()));return x}).catch(()=>h);return h||n}));return}`,
          `e.respondWith(fetch(r).then(x=>{if(x.ok&&!/\\.json$/.test(u.pathname))caches.open(CACHE).then(c=>c.put(r,x.clone()));return x}).catch(()=>caches.match(r)))});`,
          // Notificações (27/10/2026): a função `notificacoes` do Supabase manda {titulo, corpo, tag, url}.
          // A mesma tag substitui o aviso anterior; tocar abre (ou traz para a frente) o app.
          // Rastreio (02/11/2026): o disparo do painel traz {disparo, eco, eco_chave}; o aparelho
          // avisa o banco quando a notificação aparece ('recebeu') e quando é tocada ('clicou').
          `const eco=(d,tipo)=>d&&d.disparo&&d.eco?self.registration.pushManager.getSubscription().then(s=>s&&fetch(d.eco,{method:'POST',headers:{'content-type':'application/json',apikey:d.eco_chave,authorization:'Bearer '+d.eco_chave},body:JSON.stringify({p_disparo:d.disparo,p_endpoint:s.endpoint,p_tipo:tipo})})).catch(()=>{}):Promise.resolve();`,
          `self.addEventListener('push',e=>{let d={};try{d=e.data?e.data.json():{}}catch(_){d={corpo:e.data?e.data.text():''}}`,
          `const r=d.disparo?{disparo:d.disparo,eco:d.eco,eco_chave:d.eco_chave}:null;`,
          `e.waitUntil(Promise.all([self.registration.showNotification(d.titulo||${JSON.stringify(nome)},{body:d.corpo||'',icon:'./${pwaDir}/icon-192.png',${existsSync(join('public', pwaDir, 'badge-96.png')) ? `badge:'./${pwaDir}/badge-96.png',` : ''}tag:d.tag||undefined,renotify:!!d.tag,data:{url:d.url||'./',rastro:r,equipe:d.equipe||null}}),eco(r,'recebeu'),`,
          // Chat da equipe (17/11/2026): o número de não lidas vai para o ícone do app, como no WhatsApp.
          `typeof d.contador==='number'&&self.navigator&&self.navigator.setAppBadge?self.navigator.setAppBadge(d.contador).catch(()=>{}):null]))});`,
          `self.addEventListener('notificationclick',e=>{e.notification.close();const dd=e.notification.data||{};const alvo=new URL(dd.url||'./',self.registration.scope).href;`,
          `e.waitUntil(Promise.all([eco(dd.rastro,'clicou'),self.clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{if(!alvo.startsWith(self.registration.scope))return self.clients.openWindow(alvo);for(const c of cs){if(c.url.startsWith(self.registration.scope)&&'focus' in c){if(dd.equipe)c.postMessage({tipo:'equipe-abrir',conversa:dd.equipe});return c.focus()}}return self.clients.openWindow(alvo)})]))});`,
          // a mensagem nova ficou lida em outro aparelho (ou nesta tela): a notificação daquela conversa sai
          `self.addEventListener('message',e=>{const d=e.data||{};if(d.tipo==='equipe-lida'&&d.conversa)e.waitUntil(self.registration.getNotifications({tag:'equipe-'+d.conversa}).then(ns=>ns.forEach(n=>n.close())).catch(()=>{}))});`,
          '',
        ].join('\n'))
      },
    },
  ],
  define: {
    // Chega ao app como import.meta.env.VITE_MARCA (ver src/marca/index.ts).
    'import.meta.env.VITE_MARCA': JSON.stringify(MARCA.id),
  },
  server: { port: 5180, open: true },
  build: {
    outDir: SAIDA,
    emptyOutDir: false,
    rollupOptions: {
      output: {
        // 23/11/2026: o principal se chama <marca>-app.js. A versão de antes disso (aberta
        // nos navegadores) só reconhece "versão nova" num principal só com letras e se
        // recarregava sozinha no meio das operações; com este nome ela não se recarrega,
        // e a versão nova só avisa (core/atualizacaoSegura.ts).
        entryFileNames: `assets/${MARCA.id}-app.js`,
        // peça com nome só de letras minúsculas (stories.js) ganha "-c": a versão antiga
        // aberta nos navegadores confundia ela com o principal e se recarregava (23/11/2026)
        chunkFileNames: (c) => (/^[a-z]+$/.test(c.name) ? 'assets/[name]-c.js' : 'assets/[name].js'),
        assetFileNames: `assets/${MARCA.id}.[ext]`,
      },
    },
  },
})
