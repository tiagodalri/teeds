/**
 * A retenção da VSL, estilo vturb (04/12/2026, Tiago: "no funil, as métricas certinho como se fosse
 * estilo vturb, bem completo, do Victor e do Naor").
 *
 * Cada play do PlayerDoQuiz abre uma "vista": uma linha em vsl_vistas (gf_vsl_progresso) que o player
 * atualiza a cada 5 s com o ponto mais longe que a pessoa chegou, separado com som e no mudo, os
 * segundos de vídeo tocando, se o botão apareceu e se ela clicou. O player não deixa pular para a frente,
 * então "o mais longe" = assistiu até ali: daí sai a curva segundo a segundo no Funil (teeds_vsl_retencao).
 * Nunca em teste local nem na prévia do admin (o quiz passa `registro: null`).
 */
import { FAMILIA_GF } from '../../marca'
import { SUPABASE } from './config'
import { vitrine } from './parceiro'
import { visitante } from './visitas'

const LOCAL = typeof location !== 'undefined' && /^(localhost|127\.|\[::1\])/.test(location.hostname)
const INTERVALO = 5000

/** A chave do vídeo: o nome do arquivo (naor-1-v1.mp4 → naor-1-v1) ou, no HLS, o da pasta (victor-v2/index.m3u8 → victor-v2). */
export function chaveDoVideo(src: string): string {
  const partes = src.split('?')[0].split('/').filter(Boolean)
  const ultimo = partes[partes.length - 1] ?? ''
  const nome = /^index\.m3u8$/i.test(ultimo) ? partes[partes.length - 2] ?? 'video' : ultimo.replace(/\.[a-z0-9]+$/i, '')
  return nome.toLowerCase().replace(/[^a-z0-9._-]/g, '-').replace(/^[^a-z0-9]+/, '').slice(0, 80) || 'video'
}

export interface VistaDaVsl {
  /** O vídeo andou: tempo atual, mudo ou não e a duração. */
  tempo: (seg: number, mudo: boolean, duracao: number) => void
  botao: () => void
  clicou: () => void
  fechar: () => void
}

let atual: VistaDaVsl | null = null
/** O clique no botão do vídeo que está na tela (Continuar ou Garantir minha vaga). */
export function clicouNaVsl(): void { atual?.clicou() }

const novaSessao = () => {
  const a = new Uint8Array(12)
  crypto.getRandomValues(a)
  return Array.from(a, (x) => 'abcdefghijklmnopqrstuvwxyz0123456789'[x % 36]).join('')
}

export function abrirVista(o: { src: string; etapa: number; duracao: number }): VistaDaVsl | null {
  if (LOCAL || !FAMILIA_GF) return null
  const par = vitrine() || null
  const sessao = novaSessao(), video = chaveDoVideo(o.src)
  let maxSom = 0, maxMudo = 0, assistido = 0, ultimoT = -1, duracao = o.duracao, mudoAgora = false
  let botao = false, clicou = false, comecou = false, enviadoEm = 0, sujo = false, fechada = false
  const enviar = () => {
    if (!comecou) return
    sujo = false
    enviadoEm = Date.now()
    try {
      void fetch(`${SUPABASE.url}/rest/v1/rpc/gf_vsl_progresso`, {
        method: 'POST', keepalive: true,
        headers: { apikey: SUPABASE.anonKey, Authorization: `Bearer ${SUPABASE.anonKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          p_marca: 'globalfly', p_parceiro: par, p_visitante: visitante(), p_sessao: sessao, p_video: video,
          p_pagina: `/${par ? `${par}/` : ''}trafego`, p_etapa: o.etapa, p_duracao: Math.round(duracao * 100) / 100,
          p_seg: Math.round((mudoAgora ? maxMudo : maxSom) * 100) / 100, p_mudo: mudoAgora,
          p_assistido: Math.round(assistido), p_botao: botao, p_clicou: clicou,
        }),
      }).catch(() => { /* a curva perde um ponto, o vídeo não */ })
    } catch { /* nunca atrapalha o vídeo */ }
  }
  // O que ainda não foi enviado sai ao esconder a aba ou fechar (celular: trocar de app)
  const aoEsconder = () => { if (document.visibilityState === 'hidden' && sujo) enviar() }
  const aoSair = () => { if (sujo) enviar() }
  document.addEventListener('visibilitychange', aoEsconder)
  addEventListener('pagehide', aoSair)
  const vista: VistaDaVsl = {
    tempo(seg, mudo, dur) {
      if (fechada || !Number.isFinite(seg)) return
      if (Number.isFinite(dur) && dur > 0) duracao = dur
      if (ultimoT >= 0) { const d = seg - ultimoT; if (d > 0 && d < 2) assistido += d }
      ultimoT = seg
      // o mudo e o com som andam separados: o clique para ouvir volta ao começo
      if (mudo !== mudoAgora && comecou) enviar()
      mudoAgora = mudo
      if (mudo) { if (seg > maxMudo) { maxMudo = seg; sujo = true } } else if (seg > maxSom) { maxSom = seg; sujo = true }
      if (!comecou && seg > 0.5) { comecou = true; enviar(); return }
      if (sujo && Date.now() - enviadoEm >= INTERVALO) enviar()
    },
    botao() { if (!botao) { botao = true; sujo = true; enviar() } },
    clicou() { if (!clicou) { clicou = true; sujo = true; enviar() } },
    fechar() {
      if (fechada) return
      if (sujo) enviar()
      fechada = true
      document.removeEventListener('visibilitychange', aoEsconder)
      removeEventListener('pagehide', aoSair)
      if (atual === vista) atual = null
    },
  }
  atual = vista
  return vista
}
