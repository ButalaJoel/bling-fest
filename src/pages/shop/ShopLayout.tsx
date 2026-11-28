import { useEffect } from 'react'
import { Navigate, NavLink, Outlet } from 'react-router-dom'
import { ExternalLink, Loader2, LogOut } from 'lucide-react'
import { useVendor } from '../../lib/vendorAuth'
import Container from '../../components/ui/Container'

const tabs = [
  { to: '/shop', label: 'My shop', end: true },
  { to: '/shop/products', label: 'Products' },
  { to: '/shop/account', label: 'Account' },
]

export default function ShopLayout() {
  const { vendor, signOut, refresh } = useVendor()
  useEffect(() => { if (vendor === undefined) refresh() }, [vendor, refresh])
  if (vendor === undefined) return <div className="flex min-h-[50vh] items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-purple" /></div>
  if (!vendor) return <Navigate to="/sign-in" replace />
  return (
    <div className="bg-cream-deep/40">
      <div className="border-b-2 border-ink bg-white">
        <Container className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div className="min-w-0">
            <p className="wide text-[10px] text-purple">Vendor shop</p>
            <p className="display truncate text-3xl">{vendor.name}</p>
          </div>
          <div className="flex items-center gap-3 text-sm font-bold">
            {vendor.isLive
              ? <a href={`/marketplace/${vendor.slug}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-purple underline">View my public shop <ExternalLink className="h-3.5 w-3.5" /></a>
              : <span className="wide rounded bg-cream-deep px-2 py-1 text-[10px]">Not live yet</span>}
            <button onClick={signOut} className="inline-flex items-center gap-1 hover:text-orange"><LogOut className="h-4 w-4" />Sign out</button>
          </div>
        </Container>
        <Container>
          <nav className="no-scrollbar -mb-[2px] flex gap-1 overflow-x-auto" aria-label="Shop">
            {tabs.map((t) => (
              <NavLink key={t.to} to={t.to} end={t.end}
                className={({ isActive }) => `whitespace-nowrap border-2 border-b-0 px-4 py-2.5 text-sm font-bold ${isActive ? 'border-ink bg-cream-deep/40' : 'border-transparent text-ink-soft hover:text-ink'}`}>
                {t.label}
              </NavLink>
            ))}
          </nav>
        </Container>
      </div>
      <Container className="py-8"><Outlet /></Container>
    </div>
  )
}
