/*
  Funil perpétuo do webinário (30/11/2026, Tiago + Naor). As 7 páginas moram em /n/<página>/ e /v/<página>/:
    aula → horario → confirmado → sala → planos → ativar → pronto
  Um protagonista por endereço: no /n o Naor, no /v o Victor (o outro é a participação).
  Este arquivo é o que as páginas dividem. Usa o GF de captura-globalfly/captura.js (lead, rastro, pixel).

  PARA TROCAR (sem mexer no resto):
    - VIDEOS.vsl: a VSL curta da página da aula (null = a página mostra a foto, sem play falso)
    - VIDEOS.aula: a aula gravada que passa na sala (null = a sala avisa que a aula entra em instantes)
    - VIDEOS.ativar: o vídeo curto "abrir conta e depositar"
    - OFERTA_AOS: em quantos segundos da aula o botão dos planos aparece
    - WHATSAPP: o atendimento de cada parceiro (recebe a confirmação e o print)
*/
var WB = (function () {
  var DONO = /^\/v\//.test(location.pathname) ? 'v' : 'n'
  var PESSOAS = {
    n: { nome: 'Naor Bezerra', curto: 'Naor', estudio: '/superlive/img/naor-estudio.webp', retrato: '/superlive/img/naor-retrato.webp', rosto: '/superlive/img/naor.webp',
      historia: 'Família humilde. Quebrou a conta cinco vezes antes de virar o jogo, e hoje ensina o que gostaria de ter aprendido no começo.' },
    v: { nome: 'Victor Cordeiro', curto: 'Victor', estudio: '/superlive/img/victor-estudio.webp', retrato: '/superlive/img/victor-retrato.webp', rosto: '/superlive/img/victor.webp',
      historia: 'Escola pública. Em 2016 dirigia de aplicativo de 10 a 12 horas por dia, com o nome sujo. Foi no mercado em dólar que a vida mudou.' },
  }
  var EU = PESSOAS[DONO], OUTRO = PESSOAS[DONO === 'n' ? 'v' : 'n']
  var WHATSAPP = { n: '5511927067387', v: '5511915181394' }
  var VIDEOS = {
    // 30/11/2026 (Tiago): enquanto a VSL curta nova não sai, a VSL atual do Naor (a parte 1 da /n/trafego) ocupa o campo
    vsl: 'https://wonxykovfvfnuhzpqsle.supabase.co/storage/v1/object/public/aulas/globalfly/vsl-trafego/naor-1-v1.mp4',
    capaVsl: '/aulas-globalfly/vsl/naor-1.webp',
    aula: null,
    ativar: null,
  }
  var OFERTA_AOS = 50 * 60
  var DURACAO = 65 * 60
  var HORAS = [17, 19, 21]
  // obrigatório nas três marcas (src/core/deriv/config.ts, DERIV.deposito)
  var DEPOSITO_DERIV = 'https://home.deriv.com/dashboard/deposit?from=home&depositSheet=1&returnTo=%2Fhome&currency=USD'

  /* ---------- turmas (horário de Brasília, sem horário de verão desde 2019) ---------- */
  function dia(d) { return new Date(d.getTime() - 3 * 3600e3).toISOString().slice(0, 10) }
  function turma(iso, hora) { return new Date(iso + 'T' + String(hora).padStart(2, '0') + ':00:00-03:00') }
  /** As turmas dos próximos dias: as 3 primeiras abertas, o resto cheio; e duas datas abertas mais à frente. */
  function turmas() {
    var agora = Date.now(), lista = [], abertas = 0
    for (var d = 0; d < 3; d++) {
      var iso = dia(new Date(agora + d * 864e5))
      HORAS.forEach(function (h) {
        var t = turma(iso, h)
        if (t.getTime() < agora + 12 * 60e3) return
        lista.push({ quando: t, aberta: abertas < 3 })
        if (abertas < 3) abertas++
      })
    }
    var futuras = [25, 30].map(function (k) { return { quando: turma(dia(new Date(agora + k * 864e5)), 19), aberta: true, longe: true } })
    return { proximas: lista.slice(0, 9), futuras: futuras }
  }
  var SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
  function nomeDoDia(t) {
    var hoje = dia(new Date()), amanha = dia(new Date(Date.now() + 864e5)), d = dia(t)
    if (d === hoje) return 'Hoje'
    if (d === amanha) return 'Amanhã'
    var b = new Date(t.getTime() - 3 * 3600e3)
    return SEMANA[b.getUTCDay()].replace(/^./, function (c) { return c.toUpperCase() }) + ', ' + String(b.getUTCDate()).padStart(2, '0') + '/' + String(b.getUTCMonth() + 1).padStart(2, '0')
  }
  function hora(t) { return String(new Date(t.getTime() - 3 * 3600e3).getUTCHours()).padStart(2, '0') + 'h' }

  /* ---------- a turma escolhida segue de página em página (?t= e guardada) ---------- */
  function turmaEscolhida() {
    var q = new URLSearchParams(location.search).get('t')
    var g = q || (GF.ler().turma || '')
    var t = g ? new Date(g) : null
    return t && !isNaN(t) ? t : null
  }
  function ir(caminho, turmaIso) {
    var destino = new URL(GF.proxima(caminho), location.href)
    if (turmaIso) destino.searchParams.set('t', turmaIso)
    location.assign(destino.toString())
  }

  /* ---------- WhatsApp, agenda ---------- */
  function whats(texto) { return 'https://wa.me/' + WHATSAPP[DONO] + '?text=' + encodeURIComponent(texto) }
  function primeiroNome() { return (GF.ler().nome || '').trim() }
  function agendaGoogle(t) {
    var f = function (d) { return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '') }
    var fim = new Date(t.getTime() + DURACAO * 1000)
    var sala = location.origin + '/' + DONO + '/sala/?t=' + encodeURIComponent(t.toISOString())
    return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent('Aula gratuita · ' + EU.nome + ' · GlobalFly') +
      '&dates=' + f(t) + '/' + f(fim) + '&details=' + encodeURIComponent('Entre pela sala: ' + sala) + '&location=' + encodeURIComponent(sala)
  }
  function agendaIcs(t) {
    var f = function (d) { return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '') }
    var sala = location.origin + '/' + DONO + '/sala/?t=' + encodeURIComponent(t.toISOString())
    var ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//GlobalFly//Aula//PT', 'BEGIN:VEVENT', 'UID:aula-' + t.getTime() + '@globalflytrade.com',
      'DTSTAMP:' + f(new Date()), 'DTSTART:' + f(t), 'DTEND:' + f(new Date(t.getTime() + DURACAO * 1000)),
      'SUMMARY:Aula gratuita · ' + EU.nome + ' · GlobalFly', 'DESCRIPTION:Entre pela sala: ' + sala, 'URL:' + sala,
      'BEGIN:VALARM', 'TRIGGER:-PT15M', 'ACTION:DISPLAY', 'DESCRIPTION:A aula começa em 15 minutos', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')
    return 'data:text/calendar;charset=utf-8,' + encodeURIComponent(ics)
  }

  /* ---------- quem é o protagonista: troca fotos e nomes marcados no HTML ---------- */
  function pintar() {
    document.documentElement.classList.add('wb-' + DONO)
    document.querySelectorAll('[data-eu]').forEach(function (el) { el.textContent = EU[el.getAttribute('data-eu')] })
    document.querySelectorAll('[data-outro]').forEach(function (el) { el.textContent = OUTRO[el.getAttribute('data-outro')] })
    document.querySelectorAll('img[data-foto-eu]').forEach(function (el) { el.src = EU[el.getAttribute('data-foto-eu')]; el.alt = EU.nome })
    document.querySelectorAll('img[data-foto-outro]').forEach(function (el) { el.src = OUTRO[el.getAttribute('data-foto-outro')]; el.alt = OUTRO.nome })
    document.querySelectorAll('[data-nome-lead]').forEach(function (el) { var n = primeiroNome(); el.textContent = n ? n + ', ' : '' })
    document.querySelectorAll('a[data-pagina]').forEach(function (a) { a.href = GF.proxima('../' + a.getAttribute('data-pagina') + '/') })
  }

  /* ---------- player simples (VSL e passo a passo) ---------- */
  function player(caixa, src, capa) {
    if (!caixa) return
    if (!src) { caixa.hidden = true; return }
    caixa.hidden = false
    caixa.innerHTML = '<video playsinline preload="metadata"' + (capa ? ' poster="' + capa + '"' : '') + ' src="' + src + '"></video><button type="button" class="wb-play" aria-label="Assistir"><span>▶</span></button>'
    var v = caixa.querySelector('video'), b = caixa.querySelector('.wb-play')
    b.addEventListener('click', function () { v.controls = true; v.play().catch(function () { v.muted = true; v.play() }); b.hidden = true; GF.rastro('video', { video: src }) })
    v.addEventListener('pause', function () { if (!v.ended) return; b.hidden = false })
  }

  function relogio(alvo, el, aoChegar) {
    if (!el) return
    function tique() {
      var s = Math.max(0, Math.round((alvo.getTime() - Date.now()) / 1000))
      var d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), x = s % 60
      el.querySelector('[data-d]').textContent = d
      el.querySelector('[data-h]').textContent = String(h).padStart(2, '0')
      el.querySelector('[data-m]').textContent = String(m).padStart(2, '0')
      el.querySelector('[data-s]').textContent = String(x).padStart(2, '0')
      el.classList.toggle('sem-dias', d === 0)
      if (s === 0) { clearInterval(id); if (aoChegar) aoChegar() }
    }
    var id = setInterval(tique, 1000); tique()
  }

  return { DONO: DONO, EU: EU, OUTRO: OUTRO, VIDEOS: VIDEOS, OFERTA_AOS: OFERTA_AOS, DURACAO: DURACAO, DEPOSITO_DERIV: DEPOSITO_DERIV,
    turmas: turmas, nomeDoDia: nomeDoDia, hora: hora, turmaEscolhida: turmaEscolhida, ir: ir, whats: whats, primeiroNome: primeiroNome,
    agendaGoogle: agendaGoogle, agendaIcs: agendaIcs, pintar: pintar, player: player, relogio: relogio }
})()
