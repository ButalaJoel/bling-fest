import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import PageTitle from '../../components/admin/PageTitle'
import Notice from '../../components/ui/Notice'
import { listAllProducts, setProductHidden, type AdminProduct } from '../../lib/admin'
import { canManage, useAuth } from '../../lib/auth'
import { ugx } from '../../config/site'

export default function Products() {
  const { admin } = useAuth()
  const [rows, setRows] = useState<AdminProduct[] | null>(null)
  const [err, setErr] = useState('')
  const load = () => listAllProducts().then(setRows).catch((e) => setErr((e as Error).message))
  useEffect(() => { load() }, [])
  async function toggle(p: AdminProduct) {
    try { await setProductHidden(p.id, !p.hidden_by_admin); load() } catch (e) { setErr((e as Error).message) }
  }
  return (
    <>
      <PageTitle title="Products">{rows && <p className="text-sm text-ink-soft">{rows.length} listed</p>}</PageTitle>
      <p className="mb-4 text-sm text-ink-soft">Everything vendors have added to their shops. Hide anything that breaks the rules; the vendor sees that it was hidden by the team.</p>
      {err && <div className="mb-4"><Notice tone="bad">{err}</Notice></div>}
      {!rows ? <p className="text-ink-soft">Loading…</p> : rows.length === 0 ? <p className="border-2 border-dashed border-ink p-10 text-center text-ink-soft">No products yet.</p> : (
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-5">
          {rows.map((p) => (
            <li key={p.id} className={`hard-sm border-2 border-ink bg-white ${p.hidden_by_admin ? 'opacity-60' : ''}`}>
              <div className="relative aspect-square border-b-2 border-ink bg-cream">
                {p.photo && <img src={p.photo} alt="" className="absolute inset-0 h-full w-full object-cover" />}
              </div>
              <div className="p-3 text-sm">
                <p className="line-clamp-2 font-bold">{p.title}</p>
                <p className="text-xs text-ink-soft"><Link to={`/marketplace/${p.vendor_slug}`} className="underline">{p.vendor}</Link> • {p.price_ugx === null ? 'On request' : ugx(p.price_ugx)}</p>
                <p className="mt-1 text-[10px] font-bold uppercase text-ink-soft">{p.hidden_by_admin ? 'Hidden by team' : p.is_published ? 'Visible' : 'Draft'}</p>
                {canManage(admin) && <button onClick={() => toggle(p)} className="mt-2 w-full border-2 border-ink py-1.5 text-xs font-bold hover:bg-cream-deep">{p.hidden_by_admin ? 'Show again' : 'Hide'}</button>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
