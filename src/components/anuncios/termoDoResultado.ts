/**
 * O nome do resultado da Meta de cada parceiro (17/12/2026, Tiago: "pode arrumar"). No /v (Conta 10 - BENNZ MOTORS)
 * os conjuntos otimizam para Contato: o clique em "Garantir minha vaga", que leva ao WhatsApp. No /n, o cadastro.
 * O número já vinha certo da função meta-ads (cadastros = o resultado do parceiro); aqui muda só o nome na tela.
 * Os cadastros da PLATAFORMA (quem a plataforma acompanha pessoa a pessoa) continuam se chamando cadastros.
 */
export type TermoDoResultado = { um: string; varios: string; Varios: string; fizeram: string; fez: string; fazem: string; abrev: string }

const CONTATO: TermoDoResultado = { um: 'contato', varios: 'contatos', Varios: 'Contatos', fizeram: 'Chamaram no WhatsApp', fez: 'chamou no WhatsApp', fazem: 'chama no WhatsApp', abrev: 'cont.' }
const CADASTRO: TermoDoResultado = { um: 'cadastro', varios: 'cadastros', Varios: 'Cadastros', fizeram: 'Se cadastraram', fez: 'se cadastrou', fazem: 'se cadastra', abrev: 'cad.' }

export const termoDoResultado = (parceiro: string | null | undefined): TermoDoResultado => (parceiro === 'v' ? CONTATO : CADASTRO)
