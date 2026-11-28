import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Loader2, Search } from 'lucide-react'
import PageHero from '../components/layout/PageHero'
import Container from '../components/ui/Container'
import ShowcaseCard from '../components/ui/ShowcaseCard'
import ProductCard from '../components/ui/ProductCard'
import Notice from '../components/ui/Notice'
import Button from '../components/ui/Button'
import { FEATURED_VENDORS } from '../data/showcase'
import { fetchVendors, searchProducts, type MarketProduct, type PublicVendor } from '../lib/public'
import { BUSINESS_CATEGORIES } from '../config/site'
import { usePageTitle } from '../lib/usePageTitle'

export default function Marketplace() {
  usePageTitle('Marketplace')
  const [vendors, setVendors] = useState<PublicVendor[]>([])
  const [products, setProducts] = useState<MarketProduct[] | null>(null)
  const [anyProducts, setAnyProducts] = useState<boolean | null>(null)
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('')

  useEffect(() => { fetchVendors().then(setVendors) }, [])
  // Search as you type (debounced), on the server.
  useEffect(() => {
    const ctrl = new AbortController()
    const t = window.setTimeout(() => {
      setProducts(null)
      searchProducts(q, cat, ctrl.signal).then((r) => {
        setProducts(r)
        if (!q && !cat) setAnyProducts(r.length > 0)
      }).catch(() => { if (!ctrl.signal.aborted) setProducts([]) })
    }, q ? 300 : 0)
    return () => { window.clearTimeout(t); ctrl.abort() }
  }, [q, cat])

  return (
    <>
      <PageHero kicker="Pillar 03" title="Creative Market" tone="orange"
        intro="Shop jewellery, beauty, fashion, art, food and more from independent Kampala businesses. Message vendors directly on WhatsApp — no checkout, no middleman." />
      <Container className="py-10 sm:py-14">
        {vendors.length > 0 && (
          <div className="mb-10">
            <p className="wide mb-3 text-xs text-ink-soft">Shops</p>
            <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-2">
              {vendors.map((v) => (
                <Link key={v.id} to={`/marketplace/${v.slug}`} className="hard-sm flex w-40 shrink-0 flex-col items-center border-2 border-ink bg-white p-4 text-center transition hover:-translate-y-0.5">
                  <span className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border-2 border-ink bg-cream">
                    {v.logo_url ? <img src={v.logo_url} alt="" className="h-full w-full object-cover" /> : <span className="display text-3xl text-purple">{v.name[0]}</span>}
                  </span>
                  <span className="mt-2 line-clamp-2 text-sm font-bold">{v.name}</span>
                  <span className="text-[11px] text-ink-soft">{v.category}</span>
                </Link>
              ))}
            </div>
          </div>
        )}

        <div className="sticky top-16 z-20 -mx-4 mb-8 space-y-3 border-b-2 border-ink bg-cream/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0">
          <label className="relative block">
            <span className="sr-only">Search products or brands</span>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-soft" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products or shops" maxLength={80} type="search"
              className="w-full border-2 border-ink bg-white py-3 pl-11 pr-4 text-[16px] focus:border-purple focus:outline-none" />
          </label>
          <div className="no-scrollbar flex gap-2 overflow-x-auto">
            {['', ...BUSINESS_CATEGORIES].map((c) => (
              <button key={c || 'all'} onClick={() => setCat(c)} aria-pressed={cat === c}
                className={`wide shrink-0 border-2 border-ink px-3.5 py-2 text-[11px] ${cat === c ? 'bg-ink text-cream' : 'bg-white'}`}>{c || 'All'}</button>
            ))}
          </div>
        </div>

        {products === null ? <p className="flex items-center gap-2 py-10 text-ink-soft"><Loader2 className="h-4 w-4 animate-spin" />Loading products…</p>
          : products.length > 0 ? (
            <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
              {products.map((p) => <ProductCard key={p.id} title={p.title} price={p.price_ugx} photos={p.photos} category={p.category} vendor={{ name: p.vendor, slug: p.vendor_slug }} whatsapp={p.whatsapp} />)}
            </div>
          ) : anyProducts ? (
            <p className="py-10 text-center text-ink-soft">Nothing matches{q ? ` “${q}”` : ''}{cat ? ` in ${cat}` : ''}. Try another search.</p>
          ) : (
            <>
              <Notice>Shops are opening now. Vendors add their products once their stall is confirmed — check back soon.</Notice>
              <p className="wide mb-4 mt-8 text-xs text-ink-soft">Preview</p>
              <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
                {FEATURED_VENDORS.map((s) => <ShowcaseCard key={s.id} item={s} />)}
              </div>
              <div className="mt-8 text-center"><Button to="/become-a-vendor">Get your own shop</Button></div>
            </>
          )}
      </Container>
    </>
  )
}
