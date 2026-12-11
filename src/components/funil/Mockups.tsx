/**
 * Os mockups do editor de funis: como a pessoa vê cada bloco (a página no celular,
 * a conversa do WhatsApp, o e-mail na caixa de entrada, o anúncio, a sala da aula).
 * Tudo desenhado com o conteúdo do bloco: mudou o texto no painel, muda aqui.
 * Variáveis ({nome}, {horario}, {link}) aparecem preenchidas com um exemplo.
 */
import { Fragment, createContext, useContext, type ReactNode } from 'react'
import { LogoDaRede, redeDoBloco } from './SeloDoBloco'
import type { Rede } from './logosDasRedes'
import { PlayerDoFunil } from './Player'
import { ConversaDoWhats } from './ConversaDoWhats'
import type { Bloco } from '../../core/teeds/funil'
import { lista, txt } from './tipos'

/** As fotos que a casa já usa (Super Live) e a assinatura da GF: o mockup fica com a cara da página de verdade. */
const FOTO = { naor: 'https://globalflytrade.com/superlive/img/naor-estudio.webp', victor: 'https://globalflytrade.com/superlive/img/victor-estudio.webp', naorRosto: 'https://globalflytrade.com/superlive/img/naor-retrato.webp', victorRosto: 'https://globalflytrade.com/superlive/img/victor-retrato.webp' }
const LOGO = '/globalfly-assinatura-clara.png'
/** 04/12/2026: o parceiro dono do funil (o mapa), para o anúncio mostrar o perfil certo (antes era sempre o do Naor). */
export const ParceiroDoFunil = createContext<string | null>(null)
const PERFIL: Record<string, { nome: string; foto: string }> = {
  // 09/12/2026: a bolinha do perfil usa a foto pequena (192x240, 8 KB); a de 800x1000 ia para 23 cartões e pesava no celular
  n: { nome: 'Naor Bezerra', foto: '/aulas-globalfly/funil/naor-avatar.webp' },
  v: { nome: 'Victor Cordeiro', foto: '/aulas-globalfly/funil/victor-avatar.webp' },
}
const EXEMPLO: Record<string, string> = { nome: 'Marcos', horario: '19h', link: 'globalflytrade.com/n/aula/sala', dia: 'hoje', parceiro: 'Naor' }
/** {link} vira o link rastreado do cartão, quando ele tem um (01/12/2026). */
const preencher = (t: string, link?: string) => t.replace(/\{(\w+)\}/g, (m, k: string) => (k === 'link' && link ? link.replace(/^https?:\/\//, '') : EXEMPLO[k]) ?? m)

/** *negrito* e _itálico_ do WhatsApp, sem HTML cru. */
function formatar(t: string, link?: string): ReactNode {
  const partes = preencher(t, link).split(/(\*[^*\n]+\*|_[^_\n]+_)/g)
  return partes.map((p, i) => p.startsWith('*') && p.endsWith('*') && p.length > 2 ? <b key={i}>{p.slice(1, -1)}</b>
    : p.startsWith('_') && p.endsWith('_') && p.length > 2 ? <i key={i}>{p.slice(1, -1)}</i> : <Fragment key={i}>{p}</Fragment>)
}
const linhas = (t: string) => preencher(t).split(/\n+/).filter((l) => l.trim())

function Celular({ children, barra, escuro = true, extra = '' }: { children: ReactNode; barra?: ReactNode; escuro?: boolean; extra?: string }) {
  return <div className={`fm-cel ${escuro ? 'escuro' : 'claro'} ${extra}`}><div className="fm-cel-ilha" /><div className="fm-cel-status"><span>9:41</span><span>●●● ▮</span></div>{barra}<div className="fm-cel-tela">{children}</div></div>
}

function MockPagina({ b, mini, tocar }: { b: Bloco; mini?: boolean; tocar?: boolean }) {
  const s = lista(b.conteudo, 'secoes')
  const primeiroVideo = s.findIndex((x) => txt(x, 'midia').toLowerCase() === 'vsl' && txt(x, 'video'))
  const url = txt(b.conteudo, 'url') || 'globalflytrade.com'
  return <Celular barra={<div className="fm-url">🔒 {url}</div>}>
    <div className="fm-pg">
      {s.length === 0 && <p className="fm-vazio">Acrescente as seções no painel.</p>}
      {s.map((x, i) => {
        const midia = txt(x, 'midia').toLowerCase()
        return <section key={i} className={`fm-pg-sec ${i === 0 ? 'heroi' : ''}`}>
          {i === 0 && <img decoding="async" loading="lazy" className="fm-pg-logo" src={LOGO} alt="GlobalFly Trade" draggable={false} />}
          {txt(x, 'titulo') && (i === 0 ? <h3>{preencher(txt(x, 'titulo'))}</h3> : <h4>{preencher(txt(x, 'titulo'))}</h4>)}
          {midia === 'vsl' && (txt(x, 'video') && !mini
            ? <div className="fm-vsl"><PlayerDoFunil src={txt(x, 'video')} capa={txt(x, 'capa') || undefined} auto={tocar && i === primeiroVideo} rotulo={txt(x, 'rotuloVideo') || undefined} /></div>
            : <div className={`fm-video ${txt(x, 'video') ? '' : 'sem'}`}><img decoding="async" loading="lazy" src={txt(x, 'capa') || FOTO.naor} alt="" draggable={false} />{!txt(x, 'capa') && <img decoding="async" loading="lazy" src={FOTO.victor} alt="" draggable={false} />}<span>{txt(x, 'video') ? '▶' : '●'}</span><small>{txt(x, 'video') ? (txt(x, 'rotuloVideo') || 'VSL') : 'Vídeo ainda não gravado'}</small></div>)}
          {midia === 'cabine' && <div className="fm-cabine"><div className="fm-cab-topo"><b>GF Falcon</b><em>+ US$ 16,16</em></div><svg viewBox="0 0 120 40" preserveAspectRatio="none"><polyline points="0,30 12,28 24,32 36,22 48,24 60,15 72,18 84,10 96,12 108,6 120,8" /></svg><div className="fm-cab-ops"><span className="g">+2,79</span><span className="g">+5,67</span><span className="p">−5,00</span><span className="g">+16,16</span></div></div>}
          {midia === 'fotos' && <div className="fm-fotos"><div><img decoding="async" loading="lazy" src={FOTO.naorRosto} alt="" draggable={false} /><small>Naor Bezerra</small></div><div><img decoding="async" loading="lazy" src={FOTO.victorRosto} alt="" draggable={false} /><small>Victor Cordeiro</small></div></div>}
          {midia === 'depoimentos' && <div className="fm-depo">{['“Fiz o primeiro saque em dólar”', '“Copiei ao vivo e deu certo”'].map((d) => <blockquote key={d}>{d}<small>Aluno · autorização pendente</small></blockquote>)}</div>}
          {midia.startsWith('http') || midia.startsWith('/') ? <img decoding="async" loading="lazy" className="fm-img" src={txt(x, 'midia')} alt="" /> : null}
          {linhas(txt(x, 'texto')).map((l, j) => l.startsWith('- ') ? <p key={j} className="fm-li">{l.slice(2)}</p> : <p key={j}>{l}</p>)}
          {txt(x, 'botao') && <span className="fm-botao">{preencher(txt(x, 'botao'))}</span>}
        </section>
      })}
    </div>
  </Celular>
}

function MockFormulario({ b }: { b: Bloco }) {
  const c = lista(b.conteudo, 'campos')
  return <Celular><div className="fm-form">
    <div className="fm-folha"><span className="fm-alca" />
      <h4>{preencher(txt(b.conteudo, 'titulo') || 'Garanta a sua vaga')}</h4>
      {(c.length ? c : [{ nome: 'Nome' }, { nome: 'E-mail' }, { nome: 'WhatsApp' }]).map((x, i) => <label key={i}><small>{txt(x, 'nome')}</small><span className="fm-input" /></label>)}
      <span className="fm-botao cheio">{txt(b.conteudo, 'botao') || 'Continuar'}</span>
      {txt(b.conteudo, 'rodape') && <p className="fm-rodape">{txt(b.conteudo, 'rodape')}</p>}
    </div>
  </div></Celular>
}

function MockAgenda({ b }: { b: Bloco }) {
  const horas = (txt(b.conteudo, 'horarios') || '17h, 19h, 21h').split(',').map((h) => h.trim()).filter(Boolean)
  const vagas = [2, 1, 3]
  return <Celular><div className="fm-form"><div className="fm-folha"><span className="fm-alca" />
    <div className="fm-ag-topo"><span className="fm-av foto"><img decoding="async" loading="lazy" src="/aulas-globalfly/funil/naor-avatar.webp" alt="" /></span><div><b>Sessão de Ativação GFT</b><small>Aula online · cerca de 65 min</small></div></div>
    <h4>{preencher(txt(b.conteudo, 'titulo') || 'Escolha o seu horário')}</h4>
    <div className="fm-slots">{horas.slice(0, 3).map((h, i) => <div key={h} className={`fm-slot ${i === 0 ? 'sel' : ''}`}><b>{i < 2 ? 'Hoje' : 'Amanhã'} · {h}</b><em>{vagas[i] ?? 2} {vagas[i] === 1 ? 'vaga' : 'vagas'}</em></div>)}</div>
    <div className="fm-mes">{Array.from({ length: 28 }, (_, i) => <span key={i} className={i < 2 ? 'enc' : i === 25 || i === 27 ? 'liv' : 'esg'}>{i + 1}</span>)}</div>
    <span className="fm-botao cheio">{txt(b.conteudo, 'botao') || 'Confirmar horário'}</span>
  </div></div></Celular>
}

/* 04/12/2026: a conversa usa ConversaDoWhats (áudio, vídeo, imagem, link). No funil de um parceiro, o contato
   é o próprio parceiro (foto e nome), como no WhatsApp do atendimento dele; sem parceiro, a GlobalFly. */
function MockWhats({ b, mini }: { b: Bloco; mini?: boolean }) {
  const m = lista(b.conteudo, 'mensagens')
  const dono = PERFIL[useContext(ParceiroDoFunil) ?? '']
  const contato = txt(b.conteudo, 'contato') === 'gf' ? undefined : dono
  // 04/12/2026 (Tiago: "só tá o áudio e o vídeo, tá faltando o link e o áudio"): o vídeo em pé ocupava o
  // celular inteiro e o resto ficava escondido numa rolagem sem barra. No painel o celular cresce até caber a
  // conversa toda; no cartão do quadro, vídeo e imagem ficam mais baixos para a etapa caber inteira.
  return <Celular escuro={false} extra={mini ? '' : 'fw-alto'} barra={<div className="fm-wa-topo">{contato ? <span className="fm-av foto"><img decoding="async" loading="lazy" src={contato.foto} alt="" /></span> : <span className="fm-av wa">GF</span>}<div><b>{contato?.nome ?? 'GlobalFly Trade'}</b><small>online</small></div></div>}>
    <div className={`fm-wa ${mini ? 'fw-mini' : ''}`}>
      {txt(b.conteudo, 'quando') && <div className="fm-wa-dia">{txt(b.conteudo, 'quando')}</div>}
      {m.length === 0 && <p className="fm-vazio">Escreva as mensagens no painel.</p>}
      <ConversaDoWhats mensagens={m} mini={mini} foto={contato?.foto ?? dono?.foto} formatar={(l) => formatar(l, txt(b.conteudo, 'link'))} />
    </div>
  </Celular>
}

function MockEmail({ b }: { b: Bloco }) {
  const c = b.conteudo
  // 09/12/2026: "quando" costuma ser uma frase ("Quando a conta é aprovada, logo depois…"), não uma hora. Na coluna da
  // hora ela espremia o remetente e o assunto até quebrar uma palavra por linha. Frase vai numa faixa própria, em cima.
  const quando = txt(c, 'quando') || 'agora', hora = quando.length <= 12
  return <div className="fm-mail">
    {!hora && <p className="fm-mail-quando">{quando}</p>}
    <div className={`fm-mail-lista ${hora ? '' : 'fm-sem-hora'}`}><span className="fm-av">GF</span><div><b>GlobalFly Trade</b><strong>{preencher(txt(c, 'assunto') || 'Assunto do e-mail')}</strong><small>{preencher(txt(c, 'espia'))}</small></div>{hora && <time>{quando}</time>}</div>
    <div className="fm-mail-corpo">
      <div className="fm-mail-cab">GLOBALFLY TRADE</div>
      <h4>{preencher(txt(c, 'titulo') || txt(c, 'assunto'))}</h4>
      {linhas(txt(c, 'corpo')).map((l, i) => <p key={i}>{l}</p>)}
      {txt(c, 'botao') && <span className="fm-botao cheio">{txt(c, 'botao')}</span>}
      {txt(c, 'link') && <small className="fm-mail-link">O botão abre {txt(c, 'link').replace(/^https?:\/\//, '')}</small>}
      <p className="fm-mail-rod">Você recebeu este e-mail porque se inscreveu na aula da GlobalFly Trade. Sair da lista</p>
    </div>
  </div>
}

/* 04/12/2026 (Tiago: "quando for criativo, quero o preview do criativo certinho"): o anúncio como ele aparece
   no Stories/Reels: o criativo em 9:16 ocupando a tela inteira, o perfil em cima, o texto e o botão embaixo.
   Antes a faixa do perfil caía no alto de um celular quase todo preto. Sem criativo ainda, o cartão diz isso. */
function MockAnuncio({ b, mini, tocar }: { b: Bloco; mini?: boolean; tocar?: boolean }) {
  const video = txt(b.conteudo, 'video'), capa = txt(b.conteudo, 'capa')
  const v = mini ? '' : video
  const perfil = PERFIL[useContext(ParceiroDoFunil) ?? ''] ?? PERFIL.n
  const rede = redeDoBloco('anuncio', b.conteudo) ?? 'meta'
  // 04/12/2026 (funil do TikTok): o mesmo cartão desenha o anúncio pago, o vídeo orgânico e a live
  const formato = txt(b.conteudo, 'formato') || 'pago'
  const conta = txt(b.conteudo, 'conta') || perfil.nome
  const nome = formato === 'pago' ? perfil.nome : conta
  if (formato === 'live') return <MockLive b={b} rede={rede} nome={nome} foto={perfil.foto} />
  const aGravar = !video
  return <Celular>
    <div className={`fm-ad ${aGravar ? 'a-gravar' : ''} ${formato === 'organico' ? 'organico' : ''}`}>
      {v ? <PlayerDoFunil src={v} capa={capa || undefined} auto={tocar} topo /> : capa ? <img className="fm-ad-midia" decoding="async" loading="lazy" src={capa} alt="" draggable={false} /> : null}
      <div className="fm-ad-topo"><span className="fm-av foto"><img decoding="async" loading="lazy" src={perfil.foto} alt="" /></span><span className="fm-ad-nome"><b>{nome}</b><small>{formato === 'organico' ? 'Vídeo' : rede === 'google' ? 'Anúncio' : 'Patrocinado'}</small></span>{formato === 'organico' && <span className="fm-ad-seguir">Seguir</span>}<LogoDaRede rede={rede} className="fm-ad-rede" /></div>
      {aGravar && <div className="fm-ad-vazio"><b>{formato === 'organico' ? 'Vídeo a gravar' : 'Criativo a gravar'}</b>{txt(b.conteudo, 'notas') && <small>{txt(b.conteudo, 'notas')}</small>}</div>}
      {formato === 'organico' && <div className="fm-ad-trilho" aria-hidden="true"><span>♥</span><span>💬</span><span>↗</span></div>}
      <div className="fm-ad-pe">
        {txt(b.conteudo, 'texto') && <p>{txt(b.conteudo, 'texto')}</p>}
        {formato === 'organico'
          ? <small className="fm-ad-som">♪ som original · {conta}</small>
          : <span className="fm-botao cheio">{txt(b.conteudo, 'botao') || 'Saiba mais'}</span>}</div>
    </div>
  </Celular>
}

/** A live (04/12/2026): selo AO VIVO, o chat subindo, o comentário fixado e a barra de comentar. Com
    `batalha`, a tela divide em dois (Victor x Naor) com o placar no meio, como a batalha de lives do TikTok. */
function MockLive({ b, rede, nome, foto }: { b: Bloco; rede: Rede; nome: string; foto: string }) {
  const capa = txt(b.conteudo, 'capa'), fixado = txt(b.conteudo, 'texto'), notas = txt(b.conteudo, 'notas')
  const chat = lista(b.conteudo, 'comentarios')
  const batalha = b.conteudo.batalha === true
  return <Celular>
    <div className={`fm-ad fm-live ${batalha ? 'batalha' : ''}`}>
      {batalha
        ? <div className="fm-live-pk"><div><img decoding="async" loading="lazy" src={FOTO.victorRosto} alt="" draggable={false} /><small>Victor</small></div><div><img decoding="async" loading="lazy" src={FOTO.naorRosto} alt="" draggable={false} /><small>Naor</small></div><b className="fm-live-vs">VS</b><span className="fm-live-placar" aria-hidden="true"><i /></span></div>
        : capa ? <img className="fm-ad-midia" decoding="async" loading="lazy" src={capa} alt="" draggable={false} /> : null}
      <div className="fm-ad-topo"><span className="fm-av foto"><img decoding="async" loading="lazy" src={foto} alt="" /></span><span className="fm-ad-nome"><b>{nome}</b><small>{notas || 'Ao vivo agora'}</small></span><span className="fm-live-selo">LIVE</span><LogoDaRede rede={rede} className="fm-ad-rede" /></div>
      <div className="fm-ad-pe fm-live-pe">
        <div className="fm-live-chat">{chat.map((x, i) => <p key={i}><b>{txt(x, 'nome')}</b> {txt(x, 'texto')}</p>)}</div>
        {fixado && <div className="fm-live-fixado">📌 {fixado}</div>}
        <div className="fm-live-barra"><span>Adicione um comentário…</span><i>🎁</i><i>♥</i></div>
      </div>
    </div>
  </Celular>
}

/* 04/12/2026 (Tiago: "quero ver exatamente o layout da página em questão em cada etapa"): quando o bloco tem o
   retrato da página (a foto da página real, tirada por fotografar-paginas.mjs), o cartão mostra a página de
   verdade no lugar do desenho. No cartão: a primeira tela; com o mouse em cima, a página rola sozinha. No painel:
   a página inteira, que rola dentro do celular; ou os passos reais lado a lado (`passos`, no quiz). */
const TELA_L = 276, TELA_A = 546
function MockRetrato({ b, mini, rolar, tocar }: { b: Bloco; mini?: boolean; rolar?: boolean; tocar?: boolean }) {
  const retrato = txt(b.conteudo, 'retrato'), inteira = txt(b.conteudo, 'retratoInteiro')
  const alt = Number(b.conteudo.retratoAltura) || 0
  const passos = lista(b.conteudo, 'passos')
  const url = txt(b.conteudo, 'url')
  const barra = url ? <div className="fm-url">🔒 {url.replace(/^https?:\/\//, '')}</div> : undefined
  const video = b.tipo === 'pagina' ? lista(b.conteudo, 'secoes').find((x) => txt(x, 'video')) : undefined
  if (!mini && passos.length > 0) return <div className="fm-passos">
    {passos.map((x, i) => <figure key={i}><Celular barra={barra}><img className="fm-retrato" decoding="async" loading="lazy" src={txt(x, 'img')} alt="" draggable={false} /></Celular><figcaption><b>{i + 1}</b>{txt(x, 'nome')}</figcaption></figure>)}
  </div>
  const desce = alt > 0 ? Math.max(0, Math.round((alt * TELA_L) / 390 - TELA_A)) : 0
  return <>
    <Celular barra={barra}>
      <div className={`fm-retrato-caixa ${mini ? 'mini' : ''}`}>
        <img className="fm-retrato" decoding="async" loading="lazy" src={mini || !inteira ? retrato : inteira} alt="" draggable={false} />
        {mini && rolar && inteira && desce > 0 && <img className="fm-retrato rola" decoding="async" src={inteira} alt="" draggable={false} style={{ ['--d' as string]: `-${desce}px`, animationDuration: `${Math.max(6, Math.round(desce / 110))}s` }} />}
      </div>
    </Celular>
    {!mini && video && <div className="fm-retrato-video"><small>O vídeo desta página</small><PlayerDoFunil src={txt(video, 'video')} capa={txt(video, 'capa') || undefined} auto={tocar} rotulo={txt(video, 'rotuloVideo') || undefined} /></div>}
  </>
}

function MockAula({ b }: { b: Bloco }) {
  const bl = lista(b.conteudo, 'blocos'), chat = lista(b.conteudo, 'chat')
  return <div className="fm-aula">
    <div className="fm-aula-video"><span className="fm-aovivo">● AO VIVO</span><div className="fm-aula-duo"><img decoding="async" loading="lazy" src={FOTO.naor} alt="" draggable={false} /><img decoding="async" loading="lazy" src={FOTO.victor} alt="" draggable={false} /></div><small>{txt(b.conteudo, 'apresentam') || 'Naor e Victor'} · {txt(b.conteudo, 'duracao') || '65 min'}</small>
      <div className="fm-aula-oferta"><span className="fm-botao cheio">Quero garantir</span><span className="fm-botao">Tenho dúvida</span></div></div>
    <div className="fm-aula-chat"><b>Chat · 1.284 assistindo</b>{(chat.length ? chat : [{ nome: 'Carla', texto: 'Boa noite' }]).map((x, i) => <p key={i}><b>{txt(x, 'nome')}</b> {txt(x, 'texto')}</p>)}</div>
    {bl.length > 0 && <ol className="fm-aula-trilho">{bl.map((x, i) => <li key={i}><b>{txt(x, 'titulo')}</b><small>{txt(x, 'tempo')}</small></li>)}</ol>}
  </div>
}

function MockOferta({ b }: { b: Bloco }) {
  const p = lista(b.conteudo, 'planos')
  return <div className="fm-oferta">{p.map((x, i) => <div key={i} className={`fm-plano ${i === p.length - 1 ? 'destaque' : ''}`}><small>{txt(x, 'nome')}</small><b>{txt(x, 'preco')}</b><p>{txt(x, 'detalhe')}</p><span className="fm-botao cheio">{txt(x, 'botao') || 'Quero este'}</span></div>)}{!p.length && <p className="fm-vazio">Acrescente os planos no painel.</p>}</div>
}

function MockSimples({ b }: { b: Bloco }) {
  const c = b.conteudo
  const corpo = b.tipo === 'checkout' ? <><small>{txt(c, 'onde') || 'Checkout'}</small><h4>{txt(c, 'produto') || b.titulo}</h4><b className="fm-preco">{txt(c, 'preco')}</b><span className="fm-botao cheio">Pagar com Pix ou cartão</span></>
    : b.tipo === 'espera' ? <><small>Espera</small><h4>{txt(c, 'duracao') || 'Tempo'}</h4></>
    : b.tipo === 'condicao' ? <><small>Condição</small><h4>{txt(c, 'pergunta') || b.titulo}</h4><p>As setas que saem deste bloco levam os rótulos <b>Sim</b> e <b>Não</b>.</p></>
    : b.tipo === 'acao' ? <><small>{txt(c, 'quem') || 'Equipe'}</small><h4>{b.titulo}</h4>{linhas(txt(c, 'oque')).map((l, i) => <p key={i}>{l}</p>)}</>
    : <>{linhas(txt(c, 'texto') || txt(c, 'descricao')).map((l, i) => <p key={i}>{l}</p>)}</>
  return <div className={`fm-simples t-${b.tipo}`}>{corpo}</div>
}

export function Mockup({ bloco, mini, tocar, rolar }: { bloco: Bloco; mini?: boolean; tocar?: boolean; rolar?: boolean }) {
  if (bloco.tipo !== 'anuncio' && txt(bloco.conteudo, 'retrato')) return <MockRetrato b={bloco} mini={mini} rolar={rolar} tocar={tocar} />
  switch (bloco.tipo) {
    case 'pagina': return <MockPagina b={bloco} mini={mini} tocar={tocar} />
    case 'formulario': return <MockFormulario b={bloco} />
    case 'agenda': return <MockAgenda b={bloco} />
    case 'whatsapp': return <MockWhats b={bloco} mini={mini} />
    case 'email': return <MockEmail b={bloco} />
    case 'anuncio': return <MockAnuncio b={bloco} mini={mini} tocar={tocar} />
    case 'aula': return <MockAula b={bloco} />
    case 'oferta': return <MockOferta b={bloco} />
    default: return <MockSimples b={bloco} />
  }
}
