#!/usr/bin/env node
// A trava do CSS (03/12/2026, pedido do Tiago: "erros amadores não acontecerem mais").
// O que barra: a mesma propriedade escrita duas vezes na mesma regra. A segunda apaga a
// primeira sem aviso. Foi assim que o botão "Ajustes da live" ficou transparente: ganhou
// fundo e, na mesma linha, um "background: transparent" depois; a lista aparecia por trás.
//
// Duplicata de propósito (reforço para navegador antigo, como 100vh seguido de 100dvh)
// vai em scripts/css-duplicados-ok.txt, uma por linha: arquivo | seletor | propriedade.
//
// Segunda trava (04/12/2026, Tiago: "isso jamais pode acontecer"): a mesma classe com regra
// própria em telas diferentes. O CSS de todas as telas vale para a página inteira; quando duas
// telas usam o mesmo nome, a que carrega por último manda nas duas. Foi assim que o seletor de
// parceiros da Visão geral virou uma bola azul: o editor de funil passou a usar ".fp" (o mesmo
// nome do seletor) com "display: grid", e os botões empilharam. Cada tela usa o seu prefixo.
// Uso compartilhado de propósito vai em scripts/css-classes-compartilhadas-ok.txt.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'

const raiz = new URL('..', import.meta.url).pathname
const aceitos = new Set(
  readFileSync(join(raiz, 'scripts/css-duplicados-ok.txt'), 'utf8')
    .split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')),
)

function arquivos(dir) {
  const lista = []
  for (const nome of readdirSync(dir)) {
    const p = join(dir, nome)
    if (statSync(p).isDirectory()) lista.push(...arquivos(p))
    else if (nome.endsWith('.css')) lista.push(p)
  }
  return lista
}

const erros = []
// classe -> (área -> primeira linha onde ela tem regra própria)
const donos = new Map()
const telas = join(raiz, 'src/components')
// separa "a, b:is(c, d)" nas vírgulas de fora dos parênteses
const partes = (sel) => { const r = []; let d = 0, a = ''; for (const c of sel) { if (c === '(') d++; if (c === ')') d--; if (c === ',' && !d) { r.push(a); a = '' } else a += c } r.push(a); return r }
for (const f of arquivos(join(raiz, 'src'))) {
  const rel = relative(raiz, f)
  // tira os comentários, mantendo as quebras de linha para o número da linha bater
  const t = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '))
  const re = /([^{}]+)\{([^{}]*)\}/g
  let m
  while ((m = re.exec(t))) {
    const seletor = m[1].trim().replace(/\s+/g, ' ')
    const vistos = new Set()
    const dup = new Set()
    for (const decl of m[2].split(';')) {
      const i = decl.indexOf(':')
      if (i < 0) continue
      const prop = decl.slice(0, i).trim().toLowerCase()
      if (!prop || prop.startsWith('--')) continue
      if (vistos.has(prop)) dup.add(prop)
      vistos.add(prop)
    }
    // regra própria de uma classe: ".nome" sozinha (pode ter :hover, ::before...), fora de
    // src/styles e das cascas de marca, que existem justamente para ajustar as telas
    const soVariaveis = m[2].split(';').every((d) => !d.trim() || d.trim().startsWith('--'))
    if (f.startsWith(telas + '/') && !soVariaveis) {
      // uma área por pasta de tela; os arquivos soltos em src/components contam cada um como uma tela
      const area = dirname(f) === telas ? rel : relative(raiz, dirname(f))
      for (const s of partes(seletor)) {
        const c = /^\.([A-Za-z_][\w-]*)(?:::?[\w-]+(?:\([^)]*\))?)*$/.exec(s.trim())
        if (!c || s.includes(':has(')) continue
        if (!donos.has(c[1])) donos.set(c[1], new Map())
        const d = donos.get(c[1])
        if (!d.has(area)) d.set(area, `${rel}:${t.slice(0, m.index + m[1].length).split('\n').length}`)
      }
    }
    for (const prop of dup) {
      if (aceitos.has(`${rel} | ${seletor} | ${prop}`)) continue
      const linha = t.slice(0, m.index + m[1].length).split('\n').length
      erros.push(`  ${rel}:${linha}  "${prop}" duas vezes em  ${seletor.slice(-80)}`)
    }
  }
}

const compartilhadas = new Set(
  readFileSync(join(raiz, 'scripts/css-classes-compartilhadas-ok.txt'), 'utf8')
    .split('\n').map((l) => l.replace(/#.*/, '').trim()).filter(Boolean),
)
const colisoes = []
for (const [classe, d] of [...donos].sort()) {
  if (d.size < 2 || compartilhadas.has(classe)) continue
  colisoes.push(`  .${classe}  em  ${[...d.values()].join('  e  ')}`)
}
if (colisoes.length) {
  console.error('\n✕ Trava do CSS: a mesma classe com regra própria em telas diferentes (a última a carregar estraga a outra):\n')
  console.error(colisoes.join('\n'))
  console.error('\n  Troque o prefixo da tela mais nova (ex.: ".fp" do funil virou ".fnp"). Se for o mesmo')
  console.error('  componente de propósito, ponha o nome da classe em scripts/css-classes-compartilhadas-ok.txt\n')
}

if (erros.length) {
  console.error('\n✕ Trava do CSS: propriedade repetida na mesma regra (a segunda apaga a primeira):\n')
  console.error(erros.join('\n'))
  console.error('\n  Apague a que sobra. Se a repetição for de propósito (reforço para navegador antigo),')
  console.error('  ponha em scripts/css-duplicados-ok.txt a linha: arquivo | seletor | propriedade\n')
  process.exit(1)
}
if (colisoes.length) process.exit(1)
console.log('✓ CSS sem propriedade repetida e sem classe repetida entre telas.')
