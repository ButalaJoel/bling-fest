// Runs after `vite build` and `vite build --ssr`. Writes a real HTML file for every public page into
// dist/ — page text, title, description, canonical URL, share tags and structured data already inside —
// plus sitemap.xml and robots.txt. Sign-in, vendor shop area and team dashboard are never prerendered.
// No headless browser is used. Adapted from Peacock (scripts/prerender.mjs).
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const DIST = 'dist'
const template = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8')
// Untouched copy for the server, which builds vendor shop pages from it (kept outside dist/, so not public).
fs.writeFileSync(path.join('.ssr', 'template.html'), template)
const ssr = await import(pathToFileURL(path.resolve('.ssr/entry-server.js')).href)

const page = (meta, body) => template
  .replace(/<title>[\s\S]*?<\/title>/, '')
  .replace('</head>', '    ' + ssr.headHtml(meta) + '\n  </head>')
  .replace('<div id="root"></div>', '<div id="root">' + body + '</div>')

// 1. Public pages.
const paths = ssr.publicPaths()
let failed = 0
for (const p of paths) {
  try {
    const html = page(ssr.getRouteMeta(p), ssr.render(p))
    const file = p === '/' ? path.join(DIST, 'index.html') : path.join(DIST, p.slice(1), 'index.html')
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, html)
  } catch (e) { failed++; console.error('  x ' + p + ': ' + e.message) }
}
if (failed) { console.error(failed + ' page(s) failed to prerender.'); process.exit(1) }

// 2. App shell for sign-in / shop / dashboard (empty root, noindex) and a real 404 page.
fs.writeFileSync(path.join(DIST, '200.html'), page(ssr.getRouteMeta('/sign-in'), ''))
fs.writeFileSync(path.join(DIST, '404.html'), page(ssr.getRouteMeta('/__not-found__'), ssr.render('/__not-found__')))

// 3. Sitemap (the server adds live vendor shops to it) and robots.txt.
const today = new Date().toISOString().slice(0, 10)
fs.writeFileSync(path.join(DIST, 'sitemap.xml'),
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  paths.map((p) => '  <url><loc>' + ssr.SITE + p + '</loc><lastmod>' + today + '</lastmod></url>').join('\n') + '\n</urlset>\n')
const bots = ['Googlebot', 'Bingbot', 'OAI-SearchBot', 'ChatGPT-User', 'PerplexityBot', 'Claude-SearchBot', 'Claude-User', 'Applebot', 'DuckDuckBot']
const disallow = ['/admin', '/shop', '/team', '/sign-in', '/api/']
const rules = (agent) => 'User-agent: ' + agent + '\nAllow: /\n' + disallow.map((d) => 'Disallow: ' + d).join('\n') + '\n'
fs.writeFileSync(path.join(DIST, 'robots.txt'), bots.map(rules).join('\n') + '\n' + rules('*') + '\nSitemap: ' + ssr.SITE + '/sitemap.xml\n')
console.log('Prerendered ' + paths.length + ' pages, 200.html, 404.html, sitemap.xml and robots.txt for ' + ssr.SITE)
