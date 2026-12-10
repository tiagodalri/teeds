/**
 * O "agora" do Funil (10/12/2026, Tiago: "tem como eu saber em tempo real quantas pessoas estão naquele
 * momento em cada etapa? ... Tudo em real time, sem deixar a página lenta").
 *
 * Cada página pública da GF (quiz, VSL, páginas do webinário, cadastro, login) manda um sinal pequeno
 * a cada 20 s enquanto está aberta E visível (gf_presenca): uma linha por navegador, com a página em
 * que ele está. Ao esconder a aba, trocar de app ou fechar, o sinal apaga a linha na hora. O Funil
 * lê isso a cada 10 s (teeds_funil_agora).
 *
 * Leve de propósito: nada de timer com a aba escondida, nada de esperar resposta, nunca atrapalha a
 * página. Fica de fora: o app logado (ele já tem a própria presença), o teste local e a prévia que o
 * admin abre pelo Funil (?previa=admin).
 */
import { FAMILIA_GF, MARCA } from '../../marca'
import { SUPABASE } from './config'
import { vitrine } from './parceiro'
import { visitante } from './visitas'

const BATIDA = 20_000
const LOCAL = typeof location !== 'undefined' && /^(localhost|127\.|\[::1\])/.test(location.hostname)

/** A página conta como funil quando não é a raiz do app: "/", "/n" e "/v" são a plataforma logada ou a vitrine. */
const ehPaginaDoFunil = (caminho: string) => !/^\/([a-z]{1,3}\/?)?$/i.test(caminho)

/** Tem conta entrada neste navegador (só lê; quem cuida da sessão é conta.ts). */
function logado(): boolean {
  try { return !!JSON.parse(localStorage.getItem(`${MARCA.id}.conta`) || 'null')?.token } catch { return false }
}

function emPrevia(): boolean {
  try {
    if (new URLSearchParams(location.search).get('previa') === 'admin') sessionStorage.setItem('gf.previa', '1')
    return sessionStorage.getItem('gf.previa') === '1'
  } catch { return /[?&]previa=admin/.test(location.search) }
}

function sinal(ativo: boolean, pagina: string): void {
  try {
    void fetch(`${SUPABASE.url}/rest/v1/rpc/gf_presenca`, {
      method: 'POST', keepalive: true,
      headers: { apikey: SUPABASE.anonKey, Authorization: `Bearer ${SUPABASE.anonKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_marca: MARCA.id, p_parceiro: vitrine() || null, p_visitante: visitante(), p_pagina: pagina, p_ativo: ativo }),
    }).catch(() => { /* o "agora" perde um ponto, a página não */ })
  } catch { /* nunca atrapalha a página */ }
}

export function ligarPresencaNoFunil(): void {
  if (typeof window === 'undefined' || LOCAL || !FAMILIA_GF || emPrevia()) return
  let timer = 0, ultima = '', ativo = false
  const bater = () => {
    const caminho = location.pathname
    // quem está logado está na plataforma (/v/inicio, /v/operar…): ela tem a própria presença
    if (document.visibilityState !== 'visible' || !ehPaginaDoFunil(caminho) || logado()) {
      // saiu da página do funil (entrou no app) ou escondeu: deixa de contar na hora
      if (ativo) { sinal(false, ultima); ativo = false }
      return
    }
    ultima = caminho; ativo = true
    sinal(true, caminho)
  }
  const ligar = () => { window.clearInterval(timer); timer = window.setInterval(bater, BATIDA); bater() }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') ligar()
    else { window.clearInterval(timer); if (ativo) { sinal(false, ultima); ativo = false } }
  })
  addEventListener('pagehide', () => { if (ativo) { sinal(false, ultima); ativo = false } })
  // o site troca de página sem recarregar (aula → horário → confirmado): a troca conta na hora
  let caminhoVisto = location.pathname
  window.setInterval(() => {
    if (location.pathname !== caminhoVisto && document.visibilityState === 'visible') { caminhoVisto = location.pathname; ligar() }
  }, 3000)
  if (document.visibilityState === 'visible') ligar()
}
