// Build-time only: renders a page to HTML for scripts/prerender.mjs. Never shipped to visitors.
// The server also imports it to build the <head> of vendor shop pages.
import { renderToString } from 'react-dom/server'
import { StaticRouter } from 'react-router-dom'
import { AppRoutes } from './App'
export { getRouteMeta, headHtml, publicPaths, isAppOnly, shopMeta, SITE } from './seo/routes'

export const render = (path: string) => renderToString(<StaticRouter location={path}><AppRoutes /></StaticRouter>)
