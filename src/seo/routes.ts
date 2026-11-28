// What search engines, AI search and link previews read about each page: title, description,
// canonical URL, share tags and structured data (JSON-LD). Pure functions (no window): used at
// build time to prerender, by the server for shop pages, and in the browser for the tab title.
// Pattern from Peacock (src/seo/routes.js).
import { SITE as FACTS } from '../config/site'

// Canonical address of the live site. Set VITE_SITE_URL on Render when the custom domain is live.
export const SITE = String(import.meta.env.VITE_SITE_URL || 'https://bling-fest.onrender.com').replace(/\/$/, '')
export const SITE_NAME = 'Bling Fest'
export const SHARE_IMAGE = SITE + '/og-image.jpg'
const clip = (s: string, n = 158) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' }

export type RouteMeta = { path: string; title: string; description: string; noindex: boolean; image: string; jsonld: object[] }

const WHEN = `${FACTS.dates.label} from ${FACTS.opensAt} at ${FACTS.venue}, Kampala`

// Public pages: path -> [title, description]
const PAGES: Record<string, [string, string]> = {
  '/': ['Bling Fest: Canvas Alive | Art Exhibition, Runway & Creative Market, Kampala', `Kampala's creative festival: an art exhibition, a fashion runway and a market for independent businesses. ${WHEN}. Vendors wanted — register to sell.`],
  '/explore': ['Explore Bling Fest: art, runway and market | Bling Fest', `Three stages, one weekend: art exhibition, fashion runway and creative market. ${WHEN}.`],
  '/art': ['Art Exhibition: painters, illustrators and photographers | Bling Fest', `Discover independent Ugandan artists at the Bling Fest art exhibition, ${WHEN}. Artists: apply to exhibit.`],
  '/runway': ['Fashion Runway: independent designers and streetwear | Bling Fest', `Independent designers, streetwear and Afro-fusion fashion on the Bling Fest runway, ${WHEN}. Designers: apply to show.`],
  '/marketplace': ['Creative Market: shop independent Kampala businesses | Bling Fest', 'Jewellery, beauty, perfume, fashion, art, food and handmade goods from independent Kampala businesses. Message vendors directly on WhatsApp.'],
  '/community': ['Community: news from Bling Fest vendors | Bling Fest', 'New products, artwork, collections and offers from the Bling Fest community of creatives and small businesses.'],
  '/events': [`Bling Fest ${FACTS.dates.label} at ${FACTS.venue} | Events`, `Bling Fest: Canvas Alive — art exhibition, runway and creative market, ${WHEN}. Stall fees UGX 30,000 per day or 60,000 for both days.`],
  '/become-a-vendor': ['Become a vendor: get a stall at Bling Fest | UGX 30k a day', `Apply for a stall at Bling Fest, ${WHEN}. UGX 30,000 per day or 60,000 for both days, paid after approval. Get your own online shop too.`],
  '/application-status': ['Check your vendor application | Bling Fest', 'Check the status of your Bling Fest vendor application and find payment details once approved.'],
}

// Rendered by the browser only, never indexed: sign-in, vendor shop area, team dashboard.
const APP_ONLY = [/^\/sign-in$/, /^\/shop(\/.*)?$/, /^\/admin(\/.*)?$/, /^\/team(\/.*)?$/]
export const isAppOnly = (p: string) => APP_ONLY.some((r) => r.test(p))

export const publicPaths = () => Object.keys(PAGES)

function orgSchema() {
  return { '@context': 'https://schema.org', '@type': 'Organization', name: SITE_NAME, url: SITE + '/', logo: SITE + '/favicon-512.png', description: 'Kampala creative festival and marketplace for independent creatives and small businesses.' }
}

export function eventSchema() {
  return {
    '@context': 'https://schema.org', '@type': 'Event',
    name: 'Bling Fest: Canvas Alive', description: 'Art exhibition, fashion runway and creative market for independent businesses in Kampala.',
    startDate: FACTS.startsAt, endDate: FACTS.dates.end,
    eventStatus: 'https://schema.org/EventScheduled', eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    location: { '@type': 'Place', name: FACTS.venue, address: { '@type': 'PostalAddress', addressLocality: 'Kampala', addressCountry: 'UG' } },
    image: [SHARE_IMAGE], organizer: { '@type': 'Organization', name: SITE_NAME, url: SITE + '/' }, url: SITE + '/events',
  }
}

export function getRouteMeta(pathname: string): RouteMeta {
  let p = String(pathname || '/').split(/[?#]/)[0]
  try { p = decodeURIComponent(p) } catch { /* keep */ }
  p = '/' + p.replace(/^\/+|\/+$/g, '')
  const out: RouteMeta = { path: p, title: PAGES['/'][0], description: PAGES['/'][1], noindex: false, image: SHARE_IMAGE, jsonld: [] }
  if (PAGES[p]) {
    out.title = PAGES[p][0]; out.description = clip(PAGES[p][1])
    if (p === '/') out.jsonld.push(orgSchema(), eventSchema())
    if (p === '/events') out.jsonld.push(eventSchema())
    return out
  }
  out.noindex = true
  if (isAppOnly(p)) { out.title = p.startsWith('/admin') ? 'Team dashboard | Bling Fest' : p.startsWith('/shop') ? 'Vendor shop | Bling Fest' : 'Sign in | Bling Fest'; out.description = 'Bling Fest sign-in area.' }
  else { out.title = 'Page not found | Bling Fest'; out.description = "This page isn't on the canvas." }
  return out
}

const esc = (s: string) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
// JSON-LD inside <script>: escape "<" so text can never close the script tag.
const ld = (o: object) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`

/** Everything that goes in <head> for a page. */
export function headHtml(m: RouteMeta): string {
  const url = SITE + (m.path === '/' ? '/' : m.path)
  return [
    `<title>${esc(m.title)}</title>`,
    `<meta name="description" content="${esc(m.description)}" />`,
    m.noindex ? '<meta name="robots" content="noindex, nofollow" />' : `<link rel="canonical" href="${esc(url)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    `<meta property="og:title" content="${esc(m.title)}" />`,
    `<meta property="og:description" content="${esc(m.description)}" />`,
    `<meta property="og:url" content="${esc(url)}" />`,
    `<meta property="og:image" content="${esc(m.image)}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:locale" content="en_UG" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(m.title)}" />`,
    `<meta name="twitter:description" content="${esc(m.description)}" />`,
    `<meta name="twitter:image" content="${esc(m.image)}" />`,
    ...m.jsonld.map(ld),
  ].join('\n    ')
}

// Vendor shop pages are built by the server on request (shops change daily), using this.
export type ShopForMeta = { slug: string; name: string; category: string; bio: string | null; location: string | null; logo_url: string | null; products: { title: string; price_ugx: number | null; photos: string[]; description?: string | null }[] }

export function shopMeta(v: ShopForMeta): RouteMeta {
  const path = `/marketplace/${v.slug}`
  const abs = (u: string) => (u.startsWith('http') ? u : SITE + u)
  const image = v.products.find((p) => p.photos[0])?.photos[0] ?? v.logo_url ?? null
  const desc = v.bio || `${v.name}: ${v.category} from Kampala. Shop on Bling Fest and message the vendor on WhatsApp.`
  const store: Record<string, unknown> = {
    '@context': 'https://schema.org', '@type': 'Store', name: v.name, url: SITE + path, description: clip(desc, 300),
    address: { '@type': 'PostalAddress', addressLocality: v.location || 'Kampala', addressCountry: 'UG' },
  }
  if (v.logo_url) store.logo = abs(v.logo_url)
  const products = v.products.slice(0, 30).map((p) => {
    const item: Record<string, unknown> = { '@type': 'Product', name: p.title, brand: { '@type': 'Brand', name: v.name } }
    if (p.photos[0]) item.image = p.photos.map(abs)
    if (p.description) item.description = clip(p.description, 300)
    // Only shown with a price where the shop shows one (no price = "price on request").
    if (p.price_ugx !== null) item.offers = { '@type': 'Offer', price: p.price_ugx, priceCurrency: 'UGX', availability: 'https://schema.org/InStock', url: SITE + path }
    return item
  })
  return {
    path, noindex: false, image: image ? abs(image) : SHARE_IMAGE,
    title: `${v.name} | ${v.category} | Bling Fest marketplace`,
    description: clip(desc),
    jsonld: [store, ...(products.length ? [{ '@context': 'https://schema.org', '@type': 'ItemList', itemListElement: products.map((item, i) => ({ '@type': 'ListItem', position: i + 1, item })) }] : [])],
  }
}
