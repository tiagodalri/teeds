/**
 * O WhatsApp do lead nas telas do funil (21/12/2026). O WhatsApp parou de mostrar o número de alguns contatos: eles entram com um
 * código (000 + a identidade deles). Tiago: "inclua com o número também além do código... quero ver os números também".
 * `numero` é o número de verdade (confirmado); `codigo` só existe para quem chegou sem número.
 */
export interface ContatoDoLead { telefone: string | null; numero?: string | null; codigo?: string | null }
const EH_CODIGO = /^000\d{10,22}$/
export const NUMERO_OCULTO = 'Número oculto pelo WhatsApp'
/** Só os dígitos do número de verdade, ou null quando ainda não se sabe. */
export const numeroDoLead = (c: ContatoDoLead): string | null => c.numero || (c.telefone && !EH_CODIGO.test(c.telefone) ? c.telefone : null)
export const codigoDoLead = (c: ContatoDoLead): string | null => c.codigo || (c.telefone && EH_CODIGO.test(c.telefone) ? c.telefone : null)
export const telefoneBr = (t: string) => {
  const d = t.replace(/\D/g, '')
  const m = /^55(\d{2})(\d{4,5})(\d{4})$/.exec(d)
  return m ? `+55 (${m[1]}) ${m[2]}-${m[3]}` : d ? `+${d}` : '—'
}
/** O texto do WhatsApp do lead: o número bonito ou o aviso de número oculto. */
export const whatsappDoLead = (c: ContatoDoLead): string => { const n = numeroDoLead(c); return n ? telefoneBr(n) : c.telefone ? NUMERO_OCULTO : '' }
