#!/usr/bin/env node
// A trava do CSS (03/12/2026, pedido do Tiago: "erros amadores não acontecerem mais").
// O que barra: a mesma propriedade escrita duas vezes na mesma regra. A segunda apaga a
// primeira sem aviso. Foi assim que o botão "Ajustes da live" ficou transparente: ganhou
// fundo e, na mesma linha, um "background: transparent" depois; a lista aparecia por trás.
//
// Duplicata de propósito (reforço para navegador antigo, como 100vh seguido de 100dvh)
// vai em scripts/css-duplicados-ok.txt, uma por linha: arquivo | seletor | propriedade.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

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
    for (const prop of dup) {
      if (aceitos.has(`${rel} | ${seletor} | ${prop}`)) continue
      const linha = t.slice(0, m.index + m[1].length).split('\n').length
      erros.push(`  ${rel}:${linha}  "${prop}" duas vezes em  ${seletor.slice(-80)}`)
    }
  }
}

if (erros.length) {
  console.error('\n✕ Trava do CSS: propriedade repetida na mesma regra (a segunda apaga a primeira):\n')
  console.error(erros.join('\n'))
  console.error('\n  Apague a que sobra. Se a repetição for de propósito (reforço para navegador antigo),')
  console.error('  ponha em scripts/css-duplicados-ok.txt a linha: arquivo | seletor | propriedade\n')
  process.exit(1)
}
console.log('✓ CSS sem propriedade repetida.')
