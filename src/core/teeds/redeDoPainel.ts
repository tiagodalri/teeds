/**
 * A conexão que pisca no painel (30/11/2026, Tiago: "porque toda hora ta aparecendo
 * esses erros? Failed to fetch?").
 *
 * "Failed to fetch" é o navegador dizendo que a resposta não chegou: a internet piscou,
 * o Mac acordou, a conexão com o banco caiu um instante (o banco nem registra o pedido).
 * O painel lê muita coisa ao mesmo tempo, então uma piscada vira três ou quatro caixas
 * vermelhas em inglês, que ficam lá até a próxima leitura.
 *
 * Agora, nas telas do admin, uma LEITURA que falha assim é repetida sozinha (0,7 s e 2 s
 * depois) e só vira aviso se continuar sem rede, em português. Só se repete o que não
 * grava nada: GET e as funções do banco marcadas como de leitura (STABLE/IMMUTABLE, que
 * o banco roda em transação só de leitura). Gravações nunca são repetidas: podem ter
 * chegado ao banco antes da conexão cair.
 */

/** As funções de leitura do banco (provolatile s/i em 30/11/2026). Uma nova que não esteja aqui só não é repetida. */
const LEITURAS = new Set((
  'equipe_contatos equipe_nao_lidas equipe_participo equipe_pode_anexo equipe_previa equipe_sou_da fin_acessos ' +
  'fin_anexo_visivel fin_candidatos fin_lancamento_do_limitado fin_marcas fin_meu_acesso fin_meu_email fin_nivel ' +
  'fin_pessoas fin_projetos_limite fin_usuario_liberado gf_minha_liberacao gf_painel_liberacao ' +
  'gf_subplanos_publicos org_equipe rastreio_anuncio_do_parceiro rastreio_canal rastreio_canal_do_lead rastreio_robo ' +
  'teeds_acessos_ao_vivo teeds_admin_geral_da teeds_admin_pleno_da teeds_analise_operacoes teeds_aulas_alunos ' +
  'teeds_aulas_controle teeds_aulas_grade teeds_central_ao_vivo teeds_central_pessoa teeds_central_pessoas ' +
  'teeds_central_resumo teeds_cliente_ficha teeds_cliente_no_escopo teeds_cliente_rastro teeds_clientes_do_escopo ' +
  'teeds_clientes_pagina teeds_comissao_conferencia teeds_comissao_por_marca teeds_comissao_viva teeds_compartilhamento ' +
  'teeds_conversas_do_escopo teeds_curso_alunos teeds_escopo_de teeds_escopos teeds_estudio_historico ' +
  'teeds_estudio_publicos teeds_estudio_rascunhos teeds_extrato_coletas teeds_ficha_do_membro teeds_ficha_nova teeds_ficha_nova_medias teeds_fichas_da_live ' +
  'teeds_ids_da_equipe teeds_insights_acessos_dia teeds_insights_alunos teeds_insights_aulas teeds_insights_dispositivos ' +
  'teeds_insights_horas teeds_insights_localizacoes teeds_insights_origens teeds_insights_resumo teeds_insights_visitas ' +
  'teeds_insights_visitas_dia teeds_jornada_completa teeds_lancamento_estado teeds_lancamento_no_ar ' +
  'teeds_lancamento_painel teeds_lancamento_pode_controlar teeds_lancamento_publico teeds_marca_da_conta ' +
  'teeds_marcas_admin_total teeds_marcas_em_foco teeds_marcas_em_foco_geral teeds_markup_desde teeds_markup_do_cliente ' +
  'teeds_markup_dos_clientes teeds_markup_interno teeds_markup_manual teeds_markup_mapa teeds_markup_mapa_detalhe ' +
  'teeds_meta_funil teeds_meta_horarios teeds_meta_situacao teeds_metas_painel teeds_metricas_robos ' +
  'teeds_meu_codigo_de_parceiro teeds_meu_papel teeds_meu_parceiro teeds_meu_relatorio teeds_meu_relatorio_v2 ' +
  'teeds_meu_simulador teeds_meu_subplano teeds_meus_cursos teeds_meus_links teeds_meus_robos_bloqueados ' +
  'teeds_minha_sala_de_treino teeds_minha_vitrine_ao_vivo teeds_movimentacoes_diarias teeds_movimentacoes_periodo ' +
  'teeds_movimentacoes_recentes teeds_no_painel teeds_no_parceiro teeds_operacoes_cliente teeds_origem_dos_leads ' +
  'teeds_painel_negocio teeds_painel_periodo teeds_painel_visao_geral teeds_parceiro_da_conta teeds_parceiro_da_pagina ' +
  'teeds_parceiro_do_painel teeds_parceiros_que_vejo teeds_placar_da_live teeds_plano_padrao teeds_plano_tem ' +
  'teeds_planos_painel teeds_plataformas_ao_vivo teeds_pode_assistir teeds_psicologia_aluno ' +
  'teeds_psicologia_investigacao teeds_psicologia_lista teeds_push_historico teeds_push_publicos teeds_push_quem ' +
  'teeds_quem_esta_online teeds_rastreio_links teeds_relatorio_clientes teeds_relatorio_clientes_por_conta ' +
  'teeds_relatorio_parceiros teeds_robo_liberado teeds_sessoes_do_escopo teeds_simulador_minutos_hoje ' +
  'teeds_sou_admin_da teeds_sou_admin_geral teeds_sou_equipe_da teeds_sou_master teeds_stories_alcance ' +
  'teeds_stories_do_cliente teeds_stories_escopo teeds_stories_painel teeds_story_metricas teeds_story_metricas_extra ' +
  'teeds_story_no_publico teeds_story_pessoas teeds_story_pode_ver teeds_subplano_id teeds_superlive_painel ' +
  'teeds_suporte_etiquetas teeds_suporte_pode_anexo teeds_suporte_prioridade teeds_suporte_status ' +
  'teeds_transmissao_no_ar teeds_transmissao_painel teeds_transmissao_publica teeds_treino_agora ' +
  'teeds_validade_do_plano teeds_ve_cliente teeds_ve_conversa teeds_ve_registro teeds_ve_sessao teeds_vendas_planos ' +
  'teeds_vitrine_do_registro teeds_vitrine_pedida teeds_vitrine_valida whatsapp_buscar_pessoas whatsapp_ficha ' +
  'whatsapp_posso whatsapp_posso_conectar'
).split(' '))

const ESPERAS = [700, 2000]
export const SEM_CONEXAO_LEITURA = 'Sem conexão com o servidor agora. A tela tenta de novo sozinha em instantes.'
export const SEM_CONEXAO_GRAVACAO = 'A conexão caiu antes da resposta. Confira se a alteração entrou e, se não, tente de novo.'

const enderecoDe = (entrada: RequestInfo | URL) => (typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url)

/** Só a leitura pode ser repetida sem risco: GET/HEAD ou função de leitura do banco, com corpo simples. */
export function podeRepetir(entrada: RequestInfo | URL, opcoes?: RequestInit): boolean {
  if (typeof Request !== 'undefined' && entrada instanceof Request) return false
  const corpo = opcoes?.body
  if (corpo != null && typeof corpo !== 'string') return false
  const metodo = (opcoes?.method ?? 'GET').toUpperCase()
  if (metodo === 'GET' || metodo === 'HEAD') return true
  if (metodo !== 'POST') return false
  const funcao = /\/rest\/v1\/rpc\/([a-z0-9_]+)/.exec(enderecoDe(entrada))?.[1]
  return !!funcao && LEITURAS.has(funcao)
}

const esperar = (ms: number) => new Promise<void>((pronto) => window.setTimeout(pronto, ms))

/** O fetch do painel: repete a leitura que perdeu a conexão e troca o "Failed to fetch" por português. */
export async function buscarNoPainel(original: typeof fetch, entrada: RequestInfo | URL, opcoes?: RequestInit): Promise<Response> {
  const repetir = podeRepetir(entrada, opcoes)
  for (let tentativa = 0; ; tentativa++) {
    try {
      return await original(entrada, opcoes)
    } catch (e) {
      // cancelado de propósito (AbortController) não é queda de rede: segue como veio
      if (!(e instanceof TypeError) || opcoes?.signal?.aborted) throw e
      if (!repetir) throw new TypeError(SEM_CONEXAO_GRAVACAO)
      if (tentativa >= ESPERAS.length) throw new TypeError(SEM_CONEXAO_LEITURA)
      await esperar(ESPERAS[tentativa])
      if (opcoes?.signal?.aborted) throw e
    }
  }
}
