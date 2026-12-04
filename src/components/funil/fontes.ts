/**
 * As fontes de tráfego dos funis (04/12/2026, Tiago: "um seletor pra eu trocar as fontes pelas quais cada
 * funil é baseado… clicando no nome e no logo o funil do insta, do tiktok, do google").
 * Cada funil (funil_mapas.fonte) guarda o código; o nome, o logo e a cor ficam aqui.
 * `medida`: a fonte cujos números já chegam ao quadro (hoje só a Meta, pela chave dos anúncios e pelo
 * nosso rastreio). Num funil de fonte ainda sem números, o quadro mostra o planejamento e não mistura os
 * números de outra fonte.
 */
import type { Rede } from './logosDasRedes'

export type Fonte = 'instagram' | 'facebook' | 'tiktok' | 'youtube' | 'google' | 'whatsapp' | 'email'

export interface FonteDoFunil {
  id: Fonte
  nome: string
  /** a cor da marca, para o realce do botão escolhido */
  cor: string
  /** o logo (logosDasRedes) */
  rede: Rede
  /** uma frase do que é esta fonte */
  dica: string
  medida: boolean
  /** o utm_source dos links desta fonte (para ligar os números depois) */
  utm: string
}

export const FONTES: FonteDoFunil[] = [
  { id: 'instagram', nome: 'Instagram', cor: '#E1306C', rede: 'instagram', dica: 'Anúncios da Meta e o perfil no Instagram', medida: true, utm: 'instagram' },
  { id: 'facebook', nome: 'Facebook', cor: '#0866FF', rede: 'facebook', dica: 'Anúncios da Meta no Facebook', medida: true, utm: 'facebook' },
  { id: 'tiktok', nome: 'TikTok', cor: '#FE2C55', rede: 'tiktok', dica: 'Anúncios e perfil no TikTok', medida: false, utm: 'tiktok' },
  { id: 'youtube', nome: 'YouTube', cor: '#FF0000', rede: 'youtube', dica: 'Anúncios em vídeo e o canal no YouTube', medida: false, utm: 'youtube' },
  { id: 'google', nome: 'Google', cor: '#4285F4', rede: 'google', dica: 'Anúncios na pesquisa do Google', medida: false, utm: 'google' },
  { id: 'whatsapp', nome: 'WhatsApp', cor: '#25D366', rede: 'whatsapp', dica: 'A base de contatos no WhatsApp', medida: false, utm: 'whatsapp' },
  { id: 'email', nome: 'E-mail', cor: '#3D8BFF', rede: 'email', dica: 'A base de contatos por e-mail', medida: false, utm: 'email' },
]

export const FONTE = Object.fromEntries(FONTES.map((f) => [f.id, f])) as Record<Fonte, FonteDoFunil>

/** A fonte de um funil (um código que o site não conhece vira Instagram, a de sempre). */
export const fonteDoMapa = (m: { fonte?: string } | null | undefined): FonteDoFunil => FONTE[(m?.fonte ?? '') as Fonte] ?? FONTE.instagram

/** O nome do funil copiado para outra fonte: "Funil do Victor · Quiz, VSL e WhatsApp" -> "Funil do Victor · TikTok". */
export const nomeParaFonte = (nome: string, f: FonteDoFunil) => `${(nome.split(' · ')[0] || 'Funil').trim()} · ${f.nome}`
