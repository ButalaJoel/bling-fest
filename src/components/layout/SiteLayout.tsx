import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import Navbar from './Navbar'
import Footer from './Footer'
import Sponsors from './Sponsors'
import { getRouteMeta, publicPaths } from '../../seo/routes'

export default function SiteLayout() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  // Keep the tab title identical to the prerendered one on public pages (pages' own effects run first).
  useEffect(() => { if (publicPaths().includes(pathname)) document.title = getRouteMeta(pathname).title }, [pathname])
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:bg-ink focus:px-3 focus:py-2 focus:text-cream">Skip to content</a>
      <Navbar />
      <main id="main" className="flex-1"><Outlet /></main>
      <Sponsors />
      <Footer />
    </div>
  )
}
