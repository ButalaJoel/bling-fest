import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { api } from './api'

export type Vendor = { accountId: string; vendorId: string; email: string; name: string; slug: string; isLive: boolean }

type State = { vendor: Vendor | null | undefined; refresh: () => Promise<void>; signOut: () => Promise<void> }
const Ctx = createContext<State>({ vendor: null, refresh: async () => {}, signOut: async () => {} })

// Vendor session (separate httpOnly cookie from the team's). Checked only when the shop area
// asks (ShopLayout) or right after signing in — not on every public page view.
export function VendorAuthProvider({ children }: { children: ReactNode }) {
  const [vendor, setVendor] = useState<Vendor | null | undefined>(undefined)
  const refresh = useCallback(async () => {
    try { setVendor((await api<{ vendor: Vendor }>('/vendor/me')).vendor) } catch { setVendor(null) }
  }, [])
  const signOut = async () => {
    await api('/vendor/logout', { method: 'POST' }).catch(() => {})
    setVendor(null)
  }
  return <Ctx.Provider value={{ vendor, refresh, signOut }}>{children}</Ctx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useVendor = () => useContext(Ctx)
