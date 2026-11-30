/**
 * O modelo pronto do funil perpétuo do Naor (webinário gravado com o Naor e o Victor,
 * 17h, 19h e 21h), montado em 30/11/2026 a partir dos áudios do Tiago e do roteiro v5.
 * Os textos são a primeira versão de cada página, mensagem e e-mail: para revisar e
 * aprovar dentro do próprio editor.
 *
 * Regras de texto da casa: e-mails sem ponto de exclamação; antes do acesso liberado a
 * corretora não é nomeada ("a corretora"); nunca "aposta", "sorte" ou "garantia de lucro".
 */
import type { Ligacao, NovoBloco } from './funil'

type L = Omit<Ligacao, 'id' | 'mapaId'>

export function modeloDoFunilPerpetuo(novoId: () => string): { blocos: NovoBloco[]; ligacoes: L[] } {
  const blocos: NovoBloco[] = []
  const ligacoes: L[] = []
  const ids: Record<string, string> = {}
  // a posição vem da organização automática no fim: cada etapa empilha os blocos em até 2 colunas
  const ordem: Array<{ etapa: string; col: number; dy: number; i: number }> = []
  const etapas: string[] = []
  let atual = ''
  const etapa = (k: string, _col: number, titulo: string, subtitulo: string, _altura = 0, _largura = 0, conteudo: Record<string, unknown> = {}) => {
    ids[k] = novoId(); atual = k; etapas.push(k)
    blocos.push({ id: ids[k], tipo: 'etapa', titulo, subtitulo, situacao: 'construir', x: 0, y: 0, largura: 700, altura: 600, conteudo: { ...(INDICADORES[k] ?? {}), ...conteudo }, metrica: null })
  }
  const b = (k: string, tipo: NovoBloco['tipo'], _col: number, dx: number, dy: number, titulo: string, subtitulo: string, situacao: NovoBloco['situacao'], conteudo: Record<string, unknown>, metrica: NovoBloco['metrica'] = null, _largura: number | null = null) => {
    ids[k] = novoId()
    ordem.push({ etapa: atual, col: dx < 300 ? 0 : 1, dy, i: blocos.length })
    blocos.push({ id: ids[k], tipo, titulo, subtitulo, situacao, x: 0, y: 0, largura: null, altura: null, conteudo, metrica })
  }
  const liga = (de: string, para: string, rotulo = '') => ligacoes.push({ de: ids[de], para: ids[para], rotulo })

  // 1 · Anúncios -------------------------------------------------------------
  etapa('e1', 0, '1 · Anúncios', 'Os 5 criativos aprovados em 30/11, sem a data de 09/11', 0, 0, { descricao: 'Investido e cliques vêm da Meta (conta do Naor). Os cadastros vêm do pixel e do banco, no período do topo.' })
  const ad = (k: string, dy: number, titulo: string, sub: string, video: string, texto: string, publico: string, notas: string, situacao: NovoBloco['situacao'] = 'parte') =>
    b(k, 'anuncio', 0, 40, dy, titulo, sub, situacao, { video: `/funil/${video}.mp4`, capa: `/funil/${video}.jpg`, texto, botao: 'Cadastre-se', publico, notas })
  ad('nb1', 90, 'NB1 · "Mil, dois mil, três mil no seu bolso"', 'Campeão de 09/11: R$ 5,32 por cadastro', 'nb1-v2',
    'Você não paga nada para entrar. Só compartilha 10% do que lucrar. Assista à próxima aula e escolha o seu horário.', 'Aberto 20+, Quente e perfil do Instagram', 'Cortados: eleições (1:09) e a data, o iMac e a viagem (2:09 a 2:24). Cartão final de 3,5 s.')
  ad('nb2', 360, 'NB2 · "Compartilha 10% comigo. É justo?"', 'R$ 5,51 por cadastro em 09/11', 'nb2-v2',
    'O que eu fizer você lucrar, você compartilha 10% comigo. É justo? Veja como funciona na próxima aula.', 'Quente e perfil do Instagram', 'Mesmo vídeo do NB1, com outro gancho. Roda junto para testar o gancho.')
  ad('nb4', 630, 'NB4 · "Se você já foi meu aluno"', 'Só público quente (ex-alunos)', 'nb4-v2',
    'Se você já foi meu aluno, presta atenção: tenho um convite exclusivo para você.', 'Lista de alunos, quem engajou e semelhante', 'Cortado: iMac, viagem e "dia 9 de novembro" (1:00 a 1:18).')
  ad('irl2', 900, 'IRL 2 · "Eu cobrava 2 mil"', 'O único aprovado na Assinatura (~R$ 3,28)', 'irl2-v4',
    'Eu cobrava uns 2 mil reais. Hoje você entra sem pagar nada e só compartilha 10% do lucro.', 'Aberto 35+', 'Versão limpa, sem palavrão. Cartão final novo.')
  ad('tarja3', 1170, 'Tarja 3 · "Vendedores de curso"', 'Mesmo tema do bloco 3 da aula', 'tarja3-v4',
    'Os vendedores de curso ficaram revoltados: aqui você copia ao vivo e só paga com o próprio lucro.', 'Aberto 25+', 'Versão limpa. Cartão final novo.')
  b('meta', 'acao', 0, 480, 330, 'Campanha na Meta', 'Verba inicial baixa, subir aos poucos', 'construir', { quem: 'Tiago (monta) e Naor (dá o OK)', oque: 'Conjuntos que deram certo em 09/11: Aberto 20+, Quente e perfil do Instagram.\nCriativos enviados para revisão até sexta à noite.' }, { fonte: 'meta_gasto', rotulo: 'Investido no período' }, 340)
  for (const k of ['nb1', 'nb2', 'nb4', 'irl2', 'tarja3']) liga(k, 'meta')

  // 2 · Página da aula ---------------------------------------------------------
  etapa('e2', 1, '2 · Página da aula', 'globalflytrade.com/n/aula · VSL curta e o botão', 0, 0, { descricao: 'VSL curta de propósito (o Naor grava): só para entender e querer assistir. Pixel do Naor em todos os passos, com utm nos anúncios.' })
  b('pagina', 'pagina', 1, 40, 90, 'Página da aula', '/n/aula · onde o anúncio cai', 'construir', {
    url: 'globalflytrade.com/n/aula',
    secoes: [
      { titulo: 'A aula gratuita que mostra como construir uma renda em dólar sem largar o que você faz hoje', texto: 'Com Naor Bezerra e Victor Cordeiro. Aula online, cerca de 65 minutos.', botao: 'Quero participar da próxima aula', midia: 'vsl', video: 'https://wonxykovfvfnuhzpqsle.supabase.co/storage/v1/object/public/aulas/globalfly/vsl-trafego/naor-1-v1.mp4', capa: '/aulas-globalfly/vsl/naor-1.webp', rotuloVideo: 'Referência: VSL atual da /n/trafego' },
      { titulo: 'O que você vai ver na aula', texto: '- O que a gente nunca mostrou: o resultado real de um mês, aluno por aluno\n- As tecnologias operando ao vivo, na sua frente\n- A liberação do seu acesso, no final da aula' },
      { titulo: 'Uma I.A. operando em dólar, operação por operação', texto: 'Reprise de sessões reais gravadas na plataforma. Entrada, meta e limite definidos antes do play.', midia: 'cabine' },
      { titulo: 'Quem apresenta', texto: 'Victor: escola pública, dirigia Uber de 10 a 12 horas por dia em 2016, nome sujo.\nNaor: família humilde, quebrou a conta cinco vezes antes de virar o jogo.', midia: 'fotos' },
      { titulo: 'Quem já está dentro', texto: 'Depoimentos reais, com autorização.', midia: 'depoimentos' },
      { titulo: 'Como funciona', texto: '- Você assiste à aula\n- Ativa o acesso sem pagar adesão\n- Opera junto com a gente e só compartilha 10% do que lucrar' },
      { titulo: 'Não precisa comprar nenhum produto', texto: 'O dinheiro fica na sua conta, no seu nome, numa corretora regulada desde 1999. Você saca quando quiser.', botao: 'Escolher o meu horário' },
    ],
  }, { fonte: 'meta_cliques', rotulo: 'Cliques no link' }, 300)
  liga('meta', 'pagina')

  // 3 · Inscrição --------------------------------------------------------------
  etapa('e3', 2, '3 · Inscrição', 'Dados e agenda com os 3 próximos encaixes', 560)
  b('form', 'formulario', 2, 40, 90, 'Dados da inscrição', 'Nome, e-mail e WhatsApp, sem senha', 'parte', { titulo: 'Garanta a sua vaga na próxima aula', campos: [{ nome: 'Seu nome' }, { nome: 'Seu melhor e-mail' }, { nome: 'Seu WhatsApp' }], botao: 'Continuar', rodape: 'A gente manda o link da aula no seu WhatsApp e no e-mail.' }, { fonte: 'cadastros_anuncio', rotulo: 'Cadastros vindos de anúncio' })
  b('agenda', 'agenda', 2, 440, 90, 'Agenda com encaixe', 'Só os 3 próximos horários; o resto esgotado', 'construir', { titulo: 'Escolha o horário da sua aula', horarios: '17h, 19h, 21h', regra: 'Mostra só os 3 próximos horários como encaixe (ex.: chegou às 18h: hoje 19h, hoje 21h e amanhã 17h). O resto do mês aparece esgotado e só sobram 2 datas lá na frente (daqui a 25 e 30 dias).', botao: 'Confirmar o meu horário' })
  liga('pagina', 'form', 'Tenho interesse'); liga('form', 'agenda')

  // 4 · Confirmação e lembretes ---------------------------------------------------
  etapa('e4', 3, '4 · Confirmação e lembretes', 'Antes da aula: WhatsApp e e-mail', 1180)
  b('obrigado', 'pagina', 3, 40, 90, 'Confirmação', '/n/aula/obrigado · falta 1 passo', 'construir', { url: 'globalflytrade.com/n/aula/obrigado', secoes: [
    { titulo: 'Falta 1 passo para garantir a sua vaga', texto: 'Confirme a sua presença no WhatsApp. É por lá que chega o link da aula das {horario}.', botao: 'Confirmar no WhatsApp' },
    { titulo: 'Coloque na sua agenda', texto: 'A aula começa no horário marcado. Entre 5 minutos antes.', botao: 'Adicionar ao calendário' },
  ] })
  b('w1', 'whatsapp', 3, 440, 90, 'Confirmação da inscrição', 'Resposta automática', 'construir', { quando: 'Assim que a pessoa manda a mensagem pronta', mensagens: [
    { de: 'cliente', texto: 'Olá, tudo bem? Gostaria de confirmar a minha inscrição na aula ao vivo das {horario}.' },
    { de: 'gf', texto: 'Oi, {nome}. Inscrição confirmada para a aula das *{horario}* ✅\n\nUns 10 minutos antes eu te mando o link por aqui e no seu e-mail.\n\nDica: salve este número para não perder o aviso.' },
  ] })
  b('m1', 'email', 3, 440, 420, 'E-mail: inscrição confirmada', 'Na hora do cadastro', 'construir', { quando: 'Na hora', assunto: 'Sua vaga na aula das {horario} está garantida', espia: 'O link chega 10 minutos antes, aqui e no seu WhatsApp', titulo: '{nome}, a sua vaga está garantida', corpo: 'A aula com o Naor e o Victor começa às {horario}.\nUns 10 minutos antes, o link chega aqui e no seu WhatsApp.\nNo final, o seu acesso à plataforma completa é liberado, sem adesão, só para quem estiver na aula.', botao: 'Adicionar ao calendário' })
  b('w2', 'whatsapp', 3, 40, 520, 'Lembrete 1 hora antes', 'Sugestão: ajuda a presença', 'decidir', { quando: '1 hora antes', mensagens: [{ de: 'gf', texto: '{nome}, falta 1 hora para a sua aula das *{horario}*.\n\nSepara um lugar tranquilo e deixa o celular carregado. Daqui a pouco eu mando o link.' }] })
  b('w3', 'whatsapp', 3, 440, 760, 'Link da aula', '10 minutos antes', 'construir', { quando: '10 minutos antes', mensagens: [{ de: 'gf', texto: 'Tá começando, {nome}. Entra por aqui 👇\n{link}\n\nNo final da aula a gente libera o seu acesso. Fica até o fim.' }] })
  b('m2', 'email', 3, 40, 880, 'E-mail: o link da aula', '10 minutos antes', 'construir', { quando: '10 minutos antes', assunto: 'Começa em 10 minutos: o seu link', espia: 'Entre agora para pegar desde o começo', titulo: 'A aula das {horario} já vai começar', corpo: 'Clique no botão para entrar na sala. Confirme o seu nome, e-mail e WhatsApp e pronto.\nA liberação do acesso acontece no final, só para quem estiver na aula.', botao: 'Entrar na aula' })
  liga('agenda', 'obrigado'); liga('obrigado', 'w1', 'Confirmar no WhatsApp'); liga('agenda', 'm1'); liga('w1', 'w2'); liga('w2', 'w3'); liga('w1', 'm2')

  // 5 · A aula ---------------------------------------------------------------
  etapa('e5', 4, '5 · A aula', 'Sala da aula gravada: Naor e Victor, cerca de 65 min', 1180)
  b('sala', 'aula', 4, 40, 90, 'Sala da aula', '/n/aula/sala · começa no horário marcado', 'construir', {
    duracao: 'cerca de 65 min', apresentam: 'Naor e Victor',
    blocos: [
      { titulo: '0 · Sala de espera', tempo: '3 min antes' }, { titulo: '1 · A promessa', tempo: '0–3 min' }, { titulo: '2 · O dólar no seu bolso', tempo: '3–8 min' },
      { titulo: '3 · Quem somos (jornada dos dois)', tempo: '8–14 min' }, { titulo: '4 · O projeto: nasce, cai e volta', tempo: '14–21 min' }, { titulo: '5 · A solução e a prova', tempo: '21–32 min' },
      { titulo: '6 · Pé no chão', tempo: '32–37 min' }, { titulo: '7 · Como funciona: o mapa', tempo: '37–44 min' }, { titulo: '8 · O capital', tempo: '44–48 min' },
      { titulo: '9 · Ativação: agora', tempo: '48–53 min' }, { titulo: '10 · Upgrades', tempo: '53–58 min' }, { titulo: '11 · Fechamento', tempo: '58–63 min' },
    ],
    chat: [{ nome: 'Carla', texto: 'Boa noite, de Campinas' }, { nome: 'Rafael', texto: 'EU VOU' }, { nome: 'Juliana', texto: 'JUSTO' }, { nome: 'Pedro', texto: 'ABRI A CONTA' }, { nome: 'Ana', texto: 'DEPOSITEI' }],
  }, { fonte: 'live', rotulo: 'Assistiram à aula' }, 340)
  b('entrada', 'formulario', 4, 440, 90, 'Entrada na sala', 'Confirma os dados (já preenchidos)', 'construir', { titulo: 'Confirme para entrar na aula', campos: [{ nome: 'Nome' }, { nome: 'E-mail' }, { nome: 'WhatsApp' }], botao: 'Entrar na aula' }, null, 300)
  b('falta', 'condicao', 4, 440, 430, 'Entrou na aula?', 'Até 5 min depois do começo', 'construir', { pergunta: 'Entrou na sala até 5 minutos depois do começo?' }, null, 300)
  b('w4', 'whatsapp', 4, 440, 640, 'Já começou', 'Para quem não entrou', 'construir', { quando: '5 minutos depois do começo', mensagens: [{ de: 'gf', texto: '{nome}, a aula já começou e a galera tá operando junto 👀\nAinda dá tempo: {link}' }] }, null, 300)
  b('w7', 'whatsapp', 4, 440, 900, 'Não conseguiu entrar', 'Reagendar no próximo encaixe', 'construir', { quando: 'Quando a aula acaba e a pessoa não entrou', mensagens: [{ de: 'gf', texto: 'Oi, {nome}. Vi que você não conseguiu entrar hoje.\n\nAbriu um encaixe na próxima aula. Quer que eu guarde a sua vaga? Responde *SIM* que eu te mando o horário.' }] }, null, 300)
  liga('w3', 'entrada'); liga('m2', 'entrada'); liga('entrada', 'sala'); liga('w3', 'falta'); liga('falta', 'w4', 'Não'); liga('w4', 'w7', 'Continuou fora')

  // 6 · A oferta ---------------------------------------------------------------
  etapa('e6', 5, '6 · A oferta', 'Prestige e Black como âncora; Gold sem adesão para quem está na aula', 760)
  b('oferta', 'oferta', 5, 40, 90, 'Oferta no fim da aula', 'Ordem a decidir: Prestige primeiro?', 'decidir', { planos: [
    { nome: 'Prestige', preco: 'R$ 1.997', detalhe: '0% de repasse, as 5 tecnologias, assessor no WhatsApp, GFT Lab e planejamento individual', botao: 'Quero o Prestige' },
    { nome: 'Black', preco: 'R$ 997 em até 12x', detalhe: 'As 5 tecnologias, repasse de 5%, simulador e sala ao vivo extra', botao: 'Quero o Black' },
    { nome: 'GF Member Gold', preco: 'R$ 0 de adesão', detalhe: 'Só para quem está na aula: 3 tecnologias, aulas e lives, 10% só do lucro', botao: 'Ativar o Gold' },
  ] }, null, 320)
  b('cakto', 'checkout', 5, 440, 90, 'Cakto do Naor', 'Black e Prestige: acesso na hora', 'existe', { produto: 'Black ou Prestige', preco: 'R$ 997 ou R$ 1.997', onde: 'Cakto do Naor' }, null, 300)
  b('duvida', 'acao', 5, 440, 330, 'Tenho dúvida', 'A equipe chama no WhatsApp', 'construir', { quem: 'Equipe comercial', oque: 'Quem clica em "Tenho dúvida" entra numa fila e recebe a ligação ou a mensagem da equipe.' }, null, 300)
  liga('sala', 'oferta', 'Bloco 10'); liga('oferta', 'cakto', 'Black ou Prestige'); liga('oferta', 'duvida', 'Tenho dúvida')

  // 7 · Ativação do Gold ------------------------------------------------------------
  etapa('e7', 6, '7 · Ativação do Gold', 'Conta, depósito de US$ 20, vínculo e print', 1180)
  b('ativar', 'pagina', 6, 40, 90, 'Ativação do Gold', '/n/aula/ativar · os 4 passos', 'construir', { url: 'globalflytrade.com/n/aula/ativar', secoes: [
    { titulo: 'Ative o seu acesso em 4 passos', texto: '- 1. Abra a sua conta na corretora (link abaixo)\n- 2. Deposite no Pix (no mínimo US$ 20)\n- 3. Vincule a conta na GFT\n- 4. Mande o print no WhatsApp' },
    { titulo: 'Veja como fazer em menos de 5 minutos', texto: 'O Victor mostra o passo a passo.', midia: 'vsl' },
    { titulo: 'Ninguém da equipe pede a sua senha', texto: 'A conta é sua e o dinheiro fica no seu nome.', botao: 'Mandar o print no WhatsApp' },
  ] }, null, 300)
  b('w5', 'whatsapp', 6, 400, 90, 'Depois da aula', 'Credenciais, vídeo e link da corretora', 'construir', { quando: 'Assim que a aula termina', mensagens: [{ de: 'gf', texto: '{nome}, o seu acesso ao *GF Member Gold* está separado ✅\n\nLogin: o seu e-mail\nSenha: enviada no seu e-mail\n\nPara ativar:\n1. Abra a sua conta na corretora\n2. Deposite no Pix (mínimo US$ 20)\n3. Vincule na GFT\n4. Mande o print aqui\n\nNesse vídeo de 5 min o Victor mostra tudo 👇' }, { de: 'cliente', texto: '[print do saldo]' }] }, null, 300)
  b('m3', 'email', 6, 400, 560, 'E-mail: o seu acesso', 'Credenciais depois da aula', 'construir', { quando: 'Assim que a aula termina', assunto: 'O seu acesso ao GF Member Gold', espia: 'Login, senha e os 4 passos para ativar', titulo: 'Bem-vindo, {nome}', corpo: 'O seu login é este e-mail. A senha provisória está logo abaixo.\nPara ativar: abra a sua conta na corretora, deposite no Pix (mínimo de US$ 20), vincule na GFT e mande o print no WhatsApp.\nVocê tem 24 horas para colocar o saldo.', botao: 'Entrar na plataforma' }, null, 300)
  b('print', 'condicao', 6, 40, 620, 'Mandou o print em 24 h?', '', 'construir', { pergunta: 'Mandou o print do saldo em até 24 horas?' }, null, 300)
  b('confere', 'acao', 6, 40, 820, 'Conferir e liberar', 'Print ou conta vinculada', 'decidir', { quem: 'Victor e a equipe (escala por horário)', oque: 'Confere o saldo de pelo menos US$ 20 e libera o acesso. A decidir: por print ou automático pela conta vinculada.' }, { fonte: 'liberados', rotulo: 'Acessos liberados' }, 300)
  b('w6', 'whatsapp', 6, 400, 860, 'Lembrete das 24 h', 'Para quem não mandou o print', 'construir', { quando: '20 horas depois da aula', mensagens: [{ de: 'gf', texto: '{nome}, o seu acesso ainda está separado, mas vence em poucas horas ⏳\n\nFalta só colocar o saldo e mandar o print. Teve algum problema? Me conta aqui que a gente resolve.' }] }, null, 300)
  liga('oferta', 'ativar', 'Gold'); liga('ativar', 'print', 'Mandou o print'); liga('oferta', 'w5', 'Gold'); liga('w5', 'm3'); liga('w5', 'print'); liga('print', 'confere', 'Sim'); liga('print', 'w6', 'Não'); liga('w6', 'confere', 'Mandou depois')

  // 8 · Acesso liberado ------------------------------------------------------------
  etapa('e8', 7, '8 · Acesso liberado', 'Mensagens de boas-vindas', 820, 560)
  b('w8', 'whatsapp', 7, 40, 90, 'Acesso liberado', 'Boas-vindas', 'construir', { quando: 'Quando a equipe libera', mensagens: [{ de: 'gf', texto: 'Liberado, {nome} 🚀\n\nComeça pelas aulas do zero e entra nas lives de hoje: 10h, 15h e 21h.\n\nLembra: meta e limite sempre. Dia positivo não ilude, dia negativo não desanima.' }] }, null, 460)
  b('m4', 'email', 7, 40, 520, 'E-mail: acesso liberado', '', 'existe', { quando: 'Quando a equipe libera', assunto: 'Seu acesso está liberado', espia: 'Comece pelas aulas e entre na próxima live', titulo: 'Tudo pronto, {nome}', corpo: 'O seu GF Member Gold está ativo por 30 dias.\nComece pelas aulas do zero e entre nas lives às 10h, 15h ou 21h.\nDo que você lucrar, compartilha 10%. Não lucrou, não paga.', botao: 'Abrir a plataforma' }, null, 460)
  liga('confere', 'w8'); liga('confere', 'm4'); liga('cakto', 'w8', 'Compra aprovada')

  // 9 · Depois de ativo ------------------------------------------------------------
  etapa('e9', 8, '9 · Depois de ativo', 'A plataforma que já existe', 760, 560)
  b('lives', 'acao', 8, 40, 90, 'Aulas e lives', '10h, 15h e 21h', 'existe', { quem: 'Naor e Victor', oque: 'Aulas do zero, lives para copiar e as 3 tecnologias do Gold.' }, null, 460)
  b('repasse', 'email', 8, 40, 400, 'Repasse de 30 dias', 'E-mail com QR Code e Pix', 'existe', { quando: 'No 30º dia', assunto: 'O seu repasse do mês', espia: '10% do lucro, com 48 horas para pagar', titulo: 'O seu mês na GlobalFly', corpo: 'Este é o resumo do seu lucro no mês e o repasse de 10%.\nVocê tem 48 horas para pagar pelo Pix. Não lucrou, não paga e continua no projeto.', botao: 'Pagar com Pix' }, null, 460)
  liga('w8', 'lives'); liga('lives', 'repasse', '30 dias')

  // organização: colunas de 330 px, mockups mais altos que os cartões simples
  const ALTO = new Set(['pagina', 'formulario', 'agenda', 'whatsapp', 'email', 'aula', 'oferta', 'anuncio'])
  let xEtapa = 0
  for (const k of etapas) {
    const e = blocos.find((x) => x.id === ids[k])!
    const meus = ordem.filter((o) => o.etapa === k)
    const cols = Math.max(1, ...meus.map((o) => o.col + 1))
    let alturaMax = 0
    for (let c = 0; c < cols; c++) {
      let y = 270
      for (const o of meus.filter((m) => m.col === c).sort((a, z) => a.dy - z.dy)) {
        const bl = blocos[o.i]
        bl.x = xEtapa + 40 + c * 330; bl.y = y
        y += (ALTO.has(bl.tipo) ? 500 : 230) + 30
      }
      alturaMax = Math.max(alturaMax, y)
    }
    e.x = xEtapa; e.y = 0; e.largura = 40 + Math.max(2, cols) * 330 + 10; e.altura = alturaMax + 20
    xEtapa += (e.largura ?? 700) + 160
  }

  return { blocos, ligacoes }
}

/**
 * Os números e a leitura de cada etapa: de onde vem quem entra e quem sai, a conversão
 * esperada (meta, em %) e o custo de cada um que sai. O editor calcula e escreve a leitura.
 */
const INDICADORES: Record<string, Record<string, unknown>> = {
  e1: { entrada: 'meta_impressoes', saida: 'meta_cliques', meta: 1.5, rotuloEntrada: 'viram o anúncio', rotuloSaida: 'clicaram', custo: true, rotuloCusto: 'clique', foco: 'trocar o gancho dos 3 primeiros segundos ou o público' },
  e2: { entrada: 'meta_cliques', saida: 'cadastros', meta: 25, rotuloEntrada: 'chegaram na página', rotuloSaida: 'deixaram os dados', custo: true, rotuloCusto: 'cadastro', foco: 'VSL mais curta e o botão logo no topo' },
  e3: { entrada: 'cadastros', saida: 'cadastros', rotuloEntrada: 'se inscreveram', rotuloSaida: 'escolheram o horário', nota: 'A agenda ainda não mede o horário escolhido: entra quando a página estiver no ar.' },
  e4: { entrada: 'cadastros', saida: 'live', meta: 40, rotuloEntrada: 'inscritos', rotuloSaida: 'entraram na aula', foco: 'lembrete de 1 hora antes e o link 10 minutos antes' },
  e5: { entrada: 'live', saida: 'live', rotuloEntrada: 'entraram na sala', rotuloSaida: 'ficaram até a oferta', nota: 'A sala ainda não mede até onde cada um assistiu.' },
  e6: { entrada: 'live', saida: 'liberados', meta: 20, rotuloEntrada: 'viram a oferta', rotuloSaida: 'ativaram ou compraram', custo: true, rotuloCusto: 'cliente', foco: 'a ordem da oferta e o bônus dos 30 primeiros' },
  e7: { entrada: 'contas', saida: 'liberados', meta: 60, rotuloEntrada: 'abriram a conta', rotuloSaida: 'tiveram o acesso liberado', custo: true, rotuloCusto: 'ativação', foco: 'lembrete das 24 horas e ajuda para abrir a conta' },
  e8: { entrada: 'liberados', saida: 'liberados', rotuloEntrada: 'liberados', rotuloSaida: 'receberam as boas-vindas' },
  e9: { entrada: 'liberados', saida: 'liberados', rotuloEntrada: 'ativos', rotuloSaida: 'operando' },
}
