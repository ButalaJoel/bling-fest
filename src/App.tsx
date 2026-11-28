import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './lib/auth'
import { VendorAuthProvider } from './lib/vendorAuth'
import SiteLayout from './components/layout/SiteLayout'
import Home from './pages/Home'
import Explore from './pages/Explore'
import ArtExhibition from './pages/ArtExhibition'
import FashionRunway from './pages/FashionRunway'
import Marketplace from './pages/Marketplace'
import Storefront from './pages/Storefront'
import Community from './pages/Community'
import Events from './pages/Events'
import BecomeVendor from './pages/BecomeVendor'
import SignIn from './pages/SignIn'
import ApplicationStatus from './pages/ApplicationStatus'
import NotFound from './pages/NotFound'

// Admin code is split into its own chunk: public visitors never download it.
const AdminLayout = lazy(() => import('./components/admin/AdminLayout'))
const Overview = lazy(() => import('./pages/admin/Overview'))
const Applications = lazy(() => import('./pages/admin/Applications'))
const ApplicationDetail = lazy(() => import('./pages/admin/ApplicationDetail'))
const Vendors = lazy(() => import('./pages/admin/Vendors'))
const AdminEvents = lazy(() => import('./pages/admin/Events'))
const Announcements = lazy(() => import('./pages/admin/Announcements'))
const Account = lazy(() => import('./pages/admin/Account'))
const Payments = lazy(() => import('./pages/admin/Payments'))
const Team = lazy(() => import('./pages/admin/Team'))
const TeamSetup = lazy(() => import('./pages/TeamSetup'))
const AdminProducts = lazy(() => import('./pages/admin/Products'))
// Vendor shop area: its own chunk too.
const ShopLayout = lazy(() => import('./pages/shop/ShopLayout'))
const ShopSetup = lazy(() => import('./pages/shop/Setup'))
const ShopProfile = lazy(() => import('./pages/shop/ShopProfile'))
const ShopProducts = lazy(() => import('./pages/shop/ShopProducts'))
const ShopAccount = lazy(() => import('./pages/shop/ShopAccount'))

/** The whole site minus the router: used by the browser (BrowserRouter) and the prerender (StaticRouter). */
export function AppRoutes() {
  return (
    <AuthProvider>
      <VendorAuthProvider>
        <Suspense fallback={<div className="p-10 text-center">Loading…</div>}>
          <Routes>
            <Route element={<SiteLayout />}>
              <Route index element={<Home />} />
              <Route path="explore" element={<Explore />} />
              <Route path="art" element={<ArtExhibition />} />
              <Route path="runway" element={<FashionRunway />} />
              <Route path="marketplace" element={<Marketplace />} />
              <Route path="marketplace/:slug" element={<Storefront />} />
              <Route path="community" element={<Community />} />
              <Route path="events" element={<Events />} />
              <Route path="become-a-vendor" element={<BecomeVendor />} />
              <Route path="sign-in" element={<SignIn />} />
              <Route path="application-status" element={<ApplicationStatus />} />
              <Route path="shop/setup" element={<ShopSetup />} />
              <Route path="team/setup" element={<TeamSetup />} />
              <Route path="shop" element={<ShopLayout />}>
                <Route index element={<ShopProfile />} />
                <Route path="products" element={<ShopProducts />} />
                <Route path="account" element={<ShopAccount />} />
              </Route>
              <Route path="*" element={<NotFound />} />
            </Route>
            <Route path="admin" element={<AdminLayout />}>
              <Route index element={<Overview />} />
              <Route path="applications" element={<Applications />} />
              <Route path="applications/:id" element={<ApplicationDetail />} />
              <Route path="vendors" element={<Vendors />} />
              <Route path="events" element={<AdminEvents />} />
              <Route path="announcements" element={<Announcements />} />
              <Route path="account" element={<Account />} />
              <Route path="payments" element={<Payments />} />
              <Route path="team" element={<Team />} />
              <Route path="products" element={<AdminProducts />} />
            </Route>
          </Routes>
        </Suspense>
      </VendorAuthProvider>
    </AuthProvider>
  )
}

export default function App() {
  return <BrowserRouter><AppRoutes /></BrowserRouter>
}
