/**
 * Os emojis do chat ao vivo (04/12/2026, pedido do Tiago: "igual no WhatsApp").
 * Mesma ordem de grupos do WhatsApp. Só emoji que o iPhone e o Android dos
 * últimos anos já desenham (nada de versão muito nova, que vira quadradinho).
 */
export type GrupoDeEmoji = { id: string; nome: string; icone: string; lista: string[] }

const g = (id: string, nome: string, icone: string, texto: string): GrupoDeEmoji => ({ id, nome, icone, lista: texto.split(/\s+/).filter(Boolean) })

export const GRUPOS_DE_EMOJI: GrupoDeEmoji[] = [
  g('carinhas', 'Carinhas e pessoas', '😀', `
    😀 😃 😄 😁 😆 😅 🤣 😂 🙂 🙃 😉 😊 😇 🥰 😍 🤩 😘 😗 ☺️ 😚 😙 🥲 😋 😛 😜 🤪 😝 🤑 🤗 🤭 🤫 🤔
    🤐 🤨 😐 😑 😶 😏 😒 🙄 😬 😮‍💨 🤥 😌 😔 😪 🤤 😴 😷 🤒 🤕 🤢 🤮 🤧 🥵 🥶 🥴 😵 😵‍💫 🤯 🤠 🥳 🥸 😎
    🤓 🧐 😕 😟 🙁 ☹️ 😮 😯 😲 😳 🥺 😦 😧 😨 😰 😥 😢 😭 😱 😖 😣 😞 😓 😩 😫 🥱 😤 😡 😠 🤬 😈 👿
    💀 ☠️ 💩 🤡 👹 👺 👻 👽 👾 🤖 😺 😸 😹 😻 😼 😽 🙀 😿 😾
    👋 🤚 🖐️ ✋ 🖖 👌 🤌 🤏 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 🖕 👇 ☝️ 👍 👎 ✊ 👊 🤛 🤜 👏 🙌 👐 🤲 🤝 🙏
    ✍️ 💅 🤳 💪 🦾 🧠 👀 👁️ 👅 👄 💋
    👶 🧒 👦 👧 🧑 👱 👨 🧔 👩 🧓 👴 👵 🙍 🙎 🙅 🙆 💁 🙋 🧏 🙇 🤦 🤷 👨‍💻 👩‍💻 👨‍💼 👩‍💼 🕵️ 💂 👷 🤴 👸
    🦸 🦹 🧙 🧚 🧛 🧜 🧞 🧟 💆 💇 🚶 🧍 🧎 🏃 💃 🕺 🕴️ 👯 🧘 🛀 👫 👭 👬 💏 💑 👪 🗣️ 👤 👥
  `),
  g('animais', 'Animais e natureza', '🐻', `
    🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🙈 🙉 🙊 🐒 🐔 🐧 🐦 🐤 🦆 🦅 🦉 🦇 🐺 🐗 🐴 🦄 🐝
    🐛 🦋 🐌 🐞 🐜 🦟 🦗 🕷️ 🦂 🐢 🐍 🦎 🦖 🦕 🐙 🦑 🦐 🦞 🦀 🐡 🐠 🐟 🐬 🐳 🐋 🦈 🐊 🐅 🐆 🦓 🦍 🐘
    🦛 🦏 🐪 🐫 🦒 🦘 🐃 🐂 🐄 🐎 🐖 🐏 🐑 🦙 🐐 🦌 🐕 🐩 🐈 🐓 🦃 🦚 🦜 🦢 🦩 🕊️ 🐇 🦝 🦨 🦡 🦦 🦥
    🐁 🐀 🐿️ 🦔 🐾 🐉 🐲 🌵 🎄 🌲 🌳 🌴 🌱 🌿 ☘️ 🍀 🎍 🎋 🍃 🍂 🍁 🍄 🐚 🌾 💐 🌷 🌹 🥀 🌺 🌸 🌼 🌻
    🌞 🌝 🌛 🌜 🌚 🌕 🌖 🌗 🌘 🌑 🌒 🌓 🌔 🌙 🌎 🌍 🌏 🪐 💫 ⭐ 🌟 ✨ ⚡ ☄️ 💥 🔥 🌪️ 🌈 ☀️ 🌤️ ⛅ 🌥️
    ☁️ 🌦️ 🌧️ ⛈️ 🌩️ 🌨️ ❄️ ☃️ ⛄ 🌬️ 💨 💧 💦 ☔ ☂️ 🌊 🌫️
  `),
  g('comidas', 'Comidas e bebidas', '🍔', `
    🍏 🍎 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🫐 🍈 🍒 🍑 🥭 🍍 🥥 🥝 🍅 🍆 🥑 🥦 🥬 🥒 🌶️ 🌽 🥕 🧄 🧅 🥔 🍠 🥐 🥯
    🍞 🥖 🥨 🧀 🥚 🍳 🧈 🥞 🧇 🥓 🥩 🍗 🍖 🌭 🍔 🍟 🍕 🥪 🥙 🧆 🌮 🌯 🥗 🥘 🥫 🍝 🍜 🍲 🍛 🍣 🍱 🥟
    🍤 🍙 🍚 🍘 🍥 🥠 🥮 🍢 🍡 🍧 🍨 🍦 🥧 🧁 🍰 🎂 🍮 🍭 🍬 🍫 🍿 🍩 🍪 🌰 🥜 🍯 🥛 🍼 ☕ 🍵 🧃 🥤
    🍶 🍺 🍻 🥂 🍷 🥃 🍸 🍹 🧉 🍾 🧊 🥄 🍴 🍽️ 🥣 🥡 🥢 🧂
  `),
  g('atividades', 'Atividades', '⚽', `
    ⚽ 🏀 🏈 ⚾ 🥎 🎾 🏐 🏉 🥏 🎱 🏓 🏸 🏒 🏑 🥍 🏏 🥅 ⛳ 🏹 🎣 🤿 🥊 🥋 🎽 🛹 🛼 🛷 ⛸️ 🥌 🎿 ⛷️ 🏂
    🏋️ 🤼 🤸 ⛹️ 🤺 🤾 🏌️ 🏇 🧘 🏄 🏊 🤽 🚣 🧗 🚵 🚴 🏆 🥇 🥈 🥉 🏅 🎖️ 🏵️ 🎗️ 🎫 🎟️ 🎪 🤹 🎭 🩰 🎨 🎬
    🎤 🎧 🎼 🎹 🥁 🎷 🎺 🎸 🪕 🎻 🎲 ♟️ 🎯 🎳 🎮 🎰 🧩 🎉 🎊 🎈 🎁 🎀 🎃 🎆 🎇 🧨
  `),
  g('viagens', 'Viagens e lugares', '🚗', `
    🚗 🚕 🚙 🚌 🚎 🏎️ 🚓 🚑 🚒 🚐 🛻 🚚 🚛 🚜 🛵 🏍️ 🛺 🚲 🛴 🚨 🚔 🚍 🚘 🚖 🚡 🚠 🚟 🚃 🚋 🚞 🚝 🚄
    🚅 🚈 🚂 🚆 🚇 🚊 🚉 ✈️ 🛫 🛬 🛩️ 💺 🛰️ 🚀 🛸 🚁 🛶 ⛵ 🚤 🛥️ 🛳️ ⛴️ 🚢 ⚓ ⛽ 🚧 🚦 🚥 🚏 🗺️ 🗿 🗽
    🗼 🏰 🏯 🏟️ 🎡 🎢 🎠 ⛲ ⛱️ 🏖️ 🏝️ 🏜️ 🌋 ⛰️ 🏔️ 🗻 🏕️ ⛺ 🏠 🏡 🏘️ 🏚️ 🏗️ 🏭 🏢 🏬 🏣 🏤 🏥 🏦 🏨 🏪
    🏫 🏩 💒 🏛️ ⛪ 🕌 🕍 🛕 🕋 ⛩️ 🌅 🌄 🌠 🎇 🎆 🌇 🌆 🏙️ 🌃 🌌 🌉 🌁
  `),
  g('objetos', 'Objetos', '💡', `
    ⌚ 📱 📲 💻 ⌨️ 🖥️ 🖨️ 🖱️ 💽 💾 💿 📀 📼 📷 📸 📹 🎥 📽️ 🎞️ 📞 ☎️ 📟 📠 📺 📻 🎙️ ⏱️ ⏲️ ⏰ 🕰️ ⌛ ⏳
    📡 🔋 🔌 💡 🔦 🕯️ 🧯 🛢️ 💸 💵 💴 💶 💷 💰 💳 💎 ⚖️ 🧰 🔧 🔨 ⚒️ 🛠️ ⛏️ 🔩 ⚙️ 🧱 ⛓️ 🧲 🔫 💣 🔪 🗡️
    ⚔️ 🛡️ 🔮 📿 🧿 💈 ⚗️ 🔭 🔬 💊 💉 🩸 🧬 🌡️ 🧹 🧺 🧻 🚽 🛁 🧼 🔑 🗝️ 🚪 🛋️ 🛏️ 🧸 🖼️ 🛍️ 🛒 🎁 ✉️ 📩
    📨 📧 💌 📥 📤 📦 🏷️ 📪 📫 📬 📭 📮 📜 📃 📄 📑 🧾 📊 📈 📉 🗒️ 🗓️ 📆 📅 📇 🗃️ 🗳️ 🗄️ 📋 📁 📂 🗂️
    🗞️ 📰 📓 📔 📒 📕 📗 📘 📙 📚 📖 🔖 🔗 📎 🖇️ 📐 📏 📌 📍 ✂️ 🖊️ 🖋️ ✒️ 🖌️ 🖍️ 📝 ✏️ 🔍 🔎 🔏 🔐 🔒
    🔓
  `),
  g('simbolos', 'Símbolos', '❤️', `
    ❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❤️‍🔥 ❣️ 💕 💞 💓 💗 💖 💘 💝 💟 ☮️ ✝️ ☪️ 🕉️ ☸️ ✡️ 🔯 ☯️ ☦️ 🛐 ⛎ ♈
    ♉ ♊ ♋ ♌ ♍ ♎ ♏ ♐ ♑ ♒ ♓ 🆔 ⚛️ 🉑 ☢️ ☣️ 📴 📳 🈶 🈚 🈸 🈺 🈷️ ✴️ 🆚 💮 🉐 ㊙️ ㊗️ 🈴 🈵 🈹
    🈲 🅰️ 🅱️ 🆎 🆑 🅾️ 🆘 ❌ ⭕ 🛑 ⛔ 📛 🚫 💯 💢 ♨️ 🚷 🚯 🚳 🚱 🔞 📵 🚭 ❗ ❕ ❓ ❔ ‼️ ⁉️ 🔅 🔆 〽️
    ⚠️ 🚸 🔱 ⚜️ 🔰 ♻️ ✅ 🈯 💹 ❇️ ✳️ ❎ 🌐 💠 Ⓜ️ 🌀 💤 🏧 🚾 ♿ 🅿️ 🈳 🈂️ 🛂 🛃 🛄 🛅 🚹 🚺 🚼 🚻 🚮
    🎦 📶 🈁 🔣 ℹ️ 🔤 🔡 🔠 🆖 🆗 🆙 🆒 🆕 🆓 0️⃣ 1️⃣ 2️⃣ 3️⃣ 4️⃣ 5️⃣ 6️⃣ 7️⃣ 8️⃣ 9️⃣ 🔟 🔢 #️⃣ *️⃣ ⏏️ ▶️ ⏸️ ⏯️
    ⏹️ ⏺️ ⏭️ ⏮️ ⏩ ⏪ ⏫ ⏬ ◀️ 🔼 🔽 ➡️ ⬅️ ⬆️ ⬇️ ↗️ ↘️ ↙️ ↖️ ↕️ ↔️ ↪️ ↩️ ⤴️ ⤵️ 🔀 🔁 🔂 🔄 🔃 🎵 🎶
    ➕ ➖ ➗ ✖️ ♾️ 💲 💱 ™️ ©️ ®️ 〰️ ➰ ➿ 🔚 🔙 🔛 🔝 🔜 ✔️ ☑️ 🔘 🔴 🟠 🟡 🟢 🔵 🟣 ⚫ ⚪ 🟤 🔺 🔻
    🔸 🔹 🔶 🔷 🔳 🔲 ▪️ ▫️ ◾ ◽ ◼️ ◻️ 🟥 🟧 🟨 🟩 🟦 🟪 ⬛ ⬜ 🟫 🔈 🔇 🔉 🔊 🔔 🔕 📣 📢 💬 💭 🗯️
    ♠️ ♣️ ♥️ ♦️ 🃏 🎴 🀄
  `),
  g('bandeiras', 'Bandeiras', '🏁', `
    🏁 🚩 🎌 🏴 🏳️ 🏳️‍🌈 🏴‍☠️ 🇧🇷 🇵🇹 🇺🇸 🇨🇦 🇲🇽 🇦🇷 🇺🇾 🇵🇾 🇨🇱 🇧🇴 🇵🇪 🇨🇴 🇻🇪 🇪🇨 🇬🇧 🇮🇪 🇪🇸 🇫🇷 🇮🇹 🇩🇪 🇳🇱 🇧🇪 🇨🇭 🇦🇹
    🇸🇪 🇳🇴 🇩🇰 🇫🇮 🇵🇱 🇬🇷 🇹🇷 🇷🇺 🇺🇦 🇮🇱 🇦🇪 🇸🇦 🇪🇬 🇿🇦 🇳🇬 🇦🇴 🇲🇿 🇨🇻 🇯🇵 🇰🇷 🇨🇳 🇮🇳 🇹🇭 🇻🇳 🇸🇬 🇦🇺 🇳🇿 🇪🇺 🇺🇳
  `),
]

/** O que aparece em "Recentes" antes de a pessoa usar algum (o que mais sai numa live). */
export const RECENTES_DE_SAIDA = ['🔥', '🚀', '💰', '👏', '🙏', '❤️', '😂', '👍', '✅', '💯', '📈', '🤑', '😍', '🙌', '💪', '🟢']

/** Palavras para a busca (sem acento, em minúscula). O nome do grupo também conta. */
const PALAVRAS: Record<string, string> = {
  '😀': 'feliz sorriso alegre', '😃': 'feliz sorriso alegre', '😄': 'feliz sorriso risada', '😁': 'sorriso dentes feliz', '😆': 'risada rindo',
  '😅': 'suor alivio risada nervoso', '🤣': 'rindo chorando de rir kkk', '😂': 'rindo chorando de rir kkk lagrima', '🙂': 'sorriso leve', '🙃': 'de cabeca para baixo ironia',
  '😉': 'piscando piscadinha', '😊': 'feliz corado timido', '😇': 'anjo inocente', '🥰': 'apaixonado amor coracoes', '😍': 'apaixonado amor olhos de coracao',
  '🤩': 'estrela uau maravilhado', '😘': 'beijo', '😋': 'gostoso delicia', '😛': 'lingua', '😜': 'lingua piscando brincadeira', '🤪': 'maluco doido',
  '🤑': 'dinheiro rico lucro grana', '🤗': 'abraco', '🤭': 'ops risadinha', '🤫': 'silencio segredo', '🤔': 'pensando duvida hmm', '🤐': 'boca fechada segredo',
  '🤨': 'desconfiado sobrancelha', '😐': 'neutro serio', '😑': 'sem expressao', '😶': 'sem boca mudo', '😏': 'malicioso', '😒': 'entediado', '🙄': 'olhos revirando tedio',
  '😬': 'nervoso tenso', '😌': 'aliviado tranquilo', '😔': 'triste pensativo', '😴': 'dormindo sono', '😷': 'mascara doente', '🤯': 'cabeca explodindo chocado',
  '🤠': 'cowboy chapeu', '🥳': 'festa comemorar aniversario', '😎': 'oculos estilo top', '🤓': 'nerd', '🧐': 'monoculo analisando', '😕': 'confuso', '😟': 'preocupado',
  '😮': 'surpreso boca aberta', '😲': 'espantado', '😳': 'envergonhado vergonha', '🥺': 'implorando por favor olhinhos', '😢': 'triste chorando lagrima', '😭': 'chorando muito triste',
  '😱': 'grito medo susto', '😩': 'cansado', '😤': 'bufando bravo', '😡': 'bravo raiva irritado', '😠': 'bravo raiva', '🤬': 'xingando palavrao', '💀': 'caveira morri',
  '💩': 'coco', '🤡': 'palhaco', '👻': 'fantasma', '👽': 'alien', '🤖': 'robo', '🙈': 'macaco nao vejo vergonha', '🙉': 'macaco nao ouco', '🙊': 'macaco nao falo',
  '👋': 'tchau oi aceno mao', '✋': 'mao pare', '👌': 'ok perfeito', '🤌': 'italiano', '✌️': 'paz vitoria dois', '🤞': 'dedos cruzados torcendo', '🤟': 'amo voce',
  '🤘': 'rock', '🤙': 'me liga hang loose', '👈': 'esquerda', '👉': 'direita', '👆': 'cima', '👇': 'baixo', '☝️': 'um atencao', '👍': 'joinha positivo curti like ok',
  '👎': 'negativo nao curti', '✊': 'punho', '👊': 'soco toca aqui', '👏': 'palmas aplausos parabens', '🙌': 'maos para cima comemorar aleluia', '🤝': 'aperto de mao acordo parceria',
  '🙏': 'por favor obrigado reza amem gratidao', '💪': 'forca musculo braco', '🧠': 'cerebro inteligente', '👀': 'olhos olhando de olho', '💋': 'beijo boca',
  '🐂': 'touro alta mercado subindo', '🐻': 'urso baixa mercado caindo', '🐶': 'cachorro', '🐱': 'gato', '🦁': 'leao', '🐯': 'tigre', '🦄': 'unicornio', '🐍': 'cobra',
  '🦈': 'tubarao', '🐳': 'baleia', '🌱': 'planta crescendo', '🍀': 'trevo', '🌹': 'rosa flor', '🌻': 'girassol flor', '🌙': 'lua noite', '⭐': 'estrela',
  '🌟': 'estrela brilhante', '✨': 'brilho', '⚡': 'raio rapido energia', '💥': 'explosao', '🔥': 'fogo quente top pegando fogo', '🌈': 'arco iris', '☀️': 'sol',
  '❄️': 'neve frio', '💧': 'gota', '🌊': 'onda mar', '🍕': 'pizza', '🍔': 'hamburguer lanche', '🍟': 'batata frita', '☕': 'cafe', '🍺': 'cerveja', '🍻': 'brinde cerveja',
  '🥂': 'brinde champanhe comemorar', '🍾': 'champanhe comemorar', '🎂': 'bolo aniversario', '🍫': 'chocolate', '⚽': 'futebol bola', '🏆': 'trofeu campeao vitoria',
  '🥇': 'medalha ouro primeiro', '🥈': 'medalha prata segundo', '🥉': 'medalha bronze terceiro', '🎯': 'alvo mira certeiro', '🎮': 'videogame', '🎲': 'dado',
  '🎉': 'festa comemorar parabens', '🎊': 'confete festa', '🎈': 'balao', '🎁': 'presente', '🚀': 'foguete subindo decolar lua', '✈️': 'aviao viagem', '🚗': 'carro',
  '🏎️': 'carro corrida', '🏠': 'casa', '🏦': 'banco', '⏰': 'relogio despertador hora', '⏳': 'ampulheta tempo esperando', '⌛': 'ampulheta tempo', '📱': 'celular',
  '💻': 'computador notebook', '💡': 'ideia lampada', '💸': 'dinheiro voando gastando', '💵': 'dinheiro dolar nota', '💰': 'dinheiro saco grana lucro',
  '💳': 'cartao', '💎': 'diamante', '📊': 'grafico barras', '📈': 'grafico subindo alta lucro', '📉': 'grafico caindo baixa queda', '📌': 'alfinete fixar',
  '📝': 'anotacao nota', '🔒': 'cadeado trancado', '🔑': 'chave', '🔔': 'sino notificacao', '📣': 'megafone aviso', '📢': 'alto falante aviso',
  '❤️': 'coracao amor vermelho', '🧡': 'coracao laranja', '💛': 'coracao amarelo', '💚': 'coracao verde', '💙': 'coracao azul', '💜': 'coracao roxo',
  '🖤': 'coracao preto', '🤍': 'coracao branco', '💔': 'coracao partido', '❤️‍🔥': 'coracao em chamas', '💯': 'cem perfeito nota dez', '✅': 'certo ok feito verde check',
  '✔️': 'certo check', '❌': 'errado x nao', '⭕': 'circulo', '🛑': 'pare stop', '⛔': 'proibido', '🚫': 'proibido', '❗': 'exclamacao atencao', '❓': 'pergunta duvida',
  '‼️': 'exclamacao', '⚠️': 'atencao aviso cuidado', '♻️': 'reciclar', '💹': 'grafico alta', '💲': 'dolar cifrao', '💱': 'cambio moeda', '🔴': 'vermelho bolinha',
  '🟢': 'verde bolinha', '🟡': 'amarelo bolinha', '🔵': 'azul bolinha', '🟩': 'verde quadrado', '🟥': 'vermelho quadrado', '💬': 'balao fala mensagem', '💭': 'pensamento',
  '🇧🇷': 'brasil', '🇵🇹': 'portugal', '🇺🇸': 'estados unidos eua', '🏁': 'chegada bandeira quadriculada', '🚩': 'bandeira vermelha alerta',
}

export function semAcento(t: string): string {
  return t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
}

/** A busca do painel: palavra do emoji ou nome do grupo. */
export function buscarEmojis(termo: string): string[] {
  const t = semAcento(termo)
  if (!t) return []
  const achados: string[] = []
  for (const grupo of GRUPOS_DE_EMOJI) {
    const doGrupo = semAcento(grupo.nome).includes(t)
    for (const e of grupo.lista) {
      if (achados.includes(e)) continue
      if (doGrupo || (PALAVRAS[e] && PALAVRAS[e].split(' ').some((p) => p.startsWith(t) || (t.length > 3 && PALAVRAS[e].includes(t))))) achados.push(e)
    }
  }
  return achados
}
