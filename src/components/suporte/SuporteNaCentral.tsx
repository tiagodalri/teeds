import { useMemo } from 'react'
import type { SessaoTeeds } from '../../core/teeds/conta'
import { suporteDaPlataforma } from '../../core/teeds/suporteChat'
import type { WhatsAppApi } from '../../core/teeds/whatsapp'
import { CentralWhatsApp } from '../whatsapp/CentralWhatsApp'

/**
 * Administração › Suporte na GlobalFly (02/12/2026): a mesma tela do WhatsApp do Assessor (lista, conversa e a
 * ficha completa do cliente ao lado), com as conversas do chat de suporte da própria plataforma. O cliente
 * continua com o chat dele igual (SuporteWidget). As outras marcas seguem com AdminSuporte até o Tiago pedir.
 */
export function SuporteNaCentral({ sessao, marca, nomeDaEquipe, onAbrirCliente, apiDeTeste }: {
  sessao: SessaoTeeds; marca: string; nomeDaEquipe: string; onAbrirCliente?: (userId: string) => void; apiDeTeste?: WhatsAppApi
}) {
  const api = useMemo(() => apiDeTeste ?? suporteDaPlataforma(sessao, marca, nomeDaEquipe), [apiDeTeste, sessao, marca, nomeDaEquipe])
  return <CentralWhatsApp sessao={sessao} marca={marca} apiDeTeste={api} onAbrirCliente={onAbrirCliente} />
}
