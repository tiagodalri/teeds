/**
 * Os logotipos das redes no editor de funis (04/12/2026, Tiago: "ter os logotipos bem em alta qualidade,
 * certinho, de cada rede: tiktok, insta, wpp, email..."). Vetor puro (nítido em qualquer zoom), todos no
 * mesmo formato de ícone de aplicativo (24×24, canto 5.5) com as cores oficiais de cada marca.
 * Cada desenho recebe um id único (`#`) para os degradês não se misturarem entre cartões.
 */
export type Rede = 'whatsapp' | 'instagram' | 'facebook' | 'messenger' | 'meta' | 'google' | 'youtube' | 'tiktok' | 'telegram' | 'email'

export const NOME_DA_REDE: Record<Rede, string> = {
  whatsapp: 'WhatsApp', instagram: 'Instagram', facebook: 'Facebook', messenger: 'Messenger', meta: 'Meta',
  google: 'Google', youtube: 'YouTube', tiktok: 'TikTok', telegram: 'Telegram', email: 'E-mail',
}

/** As redes de anúncio (o campo "Rede" do cartão de anúncio). */
export const REDES_DE_ANUNCIO: Rede[] = ['meta', 'instagram', 'facebook', 'tiktok', 'google', 'youtube']

const fundo = (cor: string) => `<rect width="24" height="24" rx="5.5" fill="${cor}"/>` +
  // o fundo branco ganha um contorno fino, para o ícone não sumir em fundo claro
  (cor === '#FFFFFF' ? '<rect x=".35" y=".35" width="23.3" height="23.3" rx="5.15" fill="none" stroke="#0B1B30" stroke-opacity=".14" stroke-width=".7"/>' : '')

/** O SVG de cada rede; `#` vira o id único do desenho. */
export const LOGOS: Record<Rede, string> = {
  whatsapp: `${fundo('#25D366')}
    <path d="M12 4.6a7.4 7.4 0 0 0-6.4 11.1l-1 3.7 3.8-1A7.4 7.4 0 1 0 12 4.6z" fill="none" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M9.35 8.25c.2-.42.42-.43.62-.44h.53c.18 0 .43.07.66.55.23.5.78 1.86.85 2 .07.13.11.29.02.47-.09.18-.13.29-.27.45l-.4.47c-.13.13-.27.28-.12.55.16.27.7 1.15 1.5 1.86 1.03.92 1.9 1.2 2.17 1.34.27.13.43.11.58-.07.16-.18.67-.78.85-1.05.18-.27.36-.22.6-.13.25.09 1.57.74 1.84.87.27.14.45.2.51.32.07.11.07.65-.15 1.27-.23.63-1.31 1.2-1.8 1.27-.47.06-1.06.09-1.71-.11-.4-.12-.9-.29-1.55-.57-2.73-1.18-4.5-3.93-4.64-4.11-.14-.18-1.1-1.47-1.1-2.81 0-1.33.7-1.99.95-2.26z" fill="#fff"/>`,

  instagram: `<defs>
      <radialGradient id="#a" cx="6.5" cy="25" r="26" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#FFDD55"/><stop offset=".12" stop-color="#FFDD55"/><stop offset=".45" stop-color="#FF543E"/><stop offset=".72" stop-color="#C837AB"/><stop offset="1" stop-color="#4E5FD6"/>
      </radialGradient>
    </defs>
    <rect width="24" height="24" rx="5.5" fill="url(#a)"/>
    <rect x="5.2" y="5.2" width="13.6" height="13.6" rx="4.1" fill="none" stroke="#fff" stroke-width="1.7"/>
    <circle cx="12" cy="12" r="3.25" fill="none" stroke="#fff" stroke-width="1.7"/>
    <circle cx="15.85" cy="8.15" r="1" fill="#fff"/>`,

  facebook: `${fundo('#0866FF')}
    <path d="M13.35 21v-7.05h2.37l.36-2.75h-2.73V9.45c0-.8.22-1.34 1.37-1.34h1.46V5.65c-.25-.03-1.12-.11-2.13-.11-2.11 0-3.55 1.29-3.55 3.65v2.01H8.12v2.75h2.38V21z" fill="#fff"/>`,

  messenger: `<defs>
      <radialGradient id="#a" cx="4.4" cy="23.5" r="27" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#0099FF"/><stop offset=".6" stop-color="#A033FF"/><stop offset=".9" stop-color="#FF5280"/><stop offset="1" stop-color="#FF7061"/>
      </radialGradient>
    </defs>
    <rect width="24" height="24" rx="5.5" fill="url(#a)"/>
    <path d="M12 4.7c-4.1 0-7.3 3-7.3 7.05 0 2.12.87 3.95 2.29 5.22.12.1.19.25.2.41l.04 1.29c.02.41.44.68.82.51l1.44-.63c.12-.06.26-.07.39-.03.66.18 1.37.28 2.12.28 4.1 0 7.3-3 7.3-7.05S16.1 4.7 12 4.7z" fill="#fff"/>
    <path d="M7.62 14.1l2.15-3.41c.34-.54 1.07-.68 1.58-.29l1.71 1.28c.16.12.37.12.53 0l2.31-1.75c.31-.23.71.13.5.46l-2.15 3.41c-.34.54-1.07.68-1.58.29l-1.71-1.28a.44.44 0 0 0-.53 0L8.12 14.56c-.31.23-.71-.13-.5-.46z" fill="url(#a)"/>`,

  meta: `<defs>
      <linearGradient id="#a" x1="3.6" y1="14" x2="20.4" y2="10" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#0064E0"/><stop offset=".55" stop-color="#0070EC"/><stop offset="1" stop-color="#0082FB"/>
      </linearGradient>
    </defs>
    ${fundo('#FFFFFF')}
    <path d="M12.1 10.9C10.5 8.35 9.1 7.3 7.65 7.3 5.55 7.3 4.05 10.25 4.05 13.25c0 2 .98 3.35 2.5 3.35 1.65 0 2.95-1.4 5.55-5.7 2.45-4.05 3.75-3.6 4.4-3.6 2.15 0 3.45 2.95 3.45 5.95 0 2.05-.9 3.35-2.35 3.35-1.55 0-2.75-1.4-5.5-5.7z" fill="none" stroke="url(#a)" stroke-width="2.35" stroke-linejoin="round"/>`,

  google: `${fundo('#FFFFFF')}
    <path d="M19.6 12.18c0-.57-.05-1.12-.15-1.64H12v3.1h4.26a3.64 3.64 0 0 1-1.58 2.39v2h2.56c1.5-1.38 2.36-3.41 2.36-5.85z" fill="#4285F4"/>
    <path d="M12 19.9c2.14 0 3.93-.71 5.24-1.92l-2.56-1.99c-.71.48-1.62.76-2.68.76-2.06 0-3.81-1.39-4.43-3.27H4.93v2.06A7.9 7.9 0 0 0 12 19.9z" fill="#34A853"/>
    <path d="M7.57 13.48a4.75 4.75 0 0 1 0-3.03V8.39H4.93a7.9 7.9 0 0 0 0 7.15z" fill="#FBBC05"/>
    <path d="M12 7.17c1.16 0 2.2.4 3.02 1.18l2.27-2.27A7.6 7.6 0 0 0 12 4.03a7.9 7.9 0 0 0-7.07 4.36l2.64 2.06C8.19 8.56 9.94 7.17 12 7.17z" fill="#EA4335"/>`,

  youtube: `${fundo('#FFFFFF')}
    <rect x="3.3" y="6.6" width="17.4" height="10.8" rx="3.3" fill="#FF0000"/>
    <path d="M10.3 9.3v5.4l4.7-2.7z" fill="#fff"/>`,

  tiktok: `${fundo('#000000')}
    <g transform="translate(-.55 -.45)"><path d="M15.95 4.6h-2.6v9.85a2.27 2.27 0 1 1-1.6-2.17V9.62a4.9 4.9 0 1 0 4.2 4.83V9.43a6.2 6.2 0 0 0 3.45 1.05V7.9a3.47 3.47 0 0 1-3.45-3.3z" fill="#25F4EE"/></g>
    <g transform="translate(.55 .45)"><path d="M15.95 4.6h-2.6v9.85a2.27 2.27 0 1 1-1.6-2.17V9.62a4.9 4.9 0 1 0 4.2 4.83V9.43a6.2 6.2 0 0 0 3.45 1.05V7.9a3.47 3.47 0 0 1-3.45-3.3z" fill="#FE2C55"/></g>
    <path d="M15.95 4.6h-2.6v9.85a2.27 2.27 0 1 1-1.6-2.17V9.62a4.9 4.9 0 1 0 4.2 4.83V9.43a6.2 6.2 0 0 0 3.45 1.05V7.9a3.47 3.47 0 0 1-3.45-3.3z" fill="#fff"/>`,

  telegram: `<defs>
      <linearGradient id="#a" x1="12" y1="0" x2="12" y2="24" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#2AABEE"/><stop offset="1" stop-color="#229ED9"/></linearGradient>
    </defs>
    <rect width="24" height="24" rx="5.5" fill="url(#a)"/>
    <path d="M5.4 11.65c3.85-1.68 6.42-2.79 7.7-3.32 3.67-1.53 4.43-1.79 4.93-1.8.11 0 .35.03.51.15.13.11.17.26.19.36.02.1.04.33.02.51-.2 2.08-1.06 7.14-1.5 9.47-.18.99-.55 1.32-.9 1.35-.77.07-1.35-.51-2.1-1-1.16-.76-1.82-1.24-2.95-1.98-1.31-.86-.46-1.34.29-2.11.2-.2 3.59-3.29 3.65-3.57.01-.03.01-.16-.07-.23-.08-.07-.19-.05-.27-.03-.12.03-1.98 1.25-5.58 3.69-.53.36-1.01.54-1.43.53-.47-.01-1.38-.27-2.06-.49-.83-.27-1.49-.41-1.43-.87.03-.24.36-.48.99-.73z" fill="#fff"/>`,

  email: `<defs>
      <linearGradient id="#a" x1="0" y1="0" x2="24" y2="24" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#3D8BFF"/><stop offset="1" stop-color="#1A5FE0"/></linearGradient>
    </defs>
    <rect width="24" height="24" rx="5.5" fill="url(#a)"/>
    <rect x="5" y="7.2" width="14" height="9.6" rx="1.8" fill="#fff"/>
    <path d="M5.6 8.1l5.55 4.3c.5.39 1.2.39 1.7 0l5.55-4.3" fill="none" stroke="#1A5FE0" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/>`,
}

/** O SVG pronto, com o id único no lugar de `#`. */
export function svgDaRede(rede: Rede, id: string): string {
  const d = LOGOS[rede].replace(/id="#a"/g, `id="${id}a"`).replace(/url\(#a\)/g, `url(#${id}a)`)
  return `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${d}</svg>`
}
