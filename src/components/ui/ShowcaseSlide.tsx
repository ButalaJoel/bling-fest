import { Link } from 'react-router-dom'
import { Star } from 'lucide-react'
import type { ShowcaseProduct } from '../../lib/public'
import { ugx } from '../../config/site'

/** One real product in a homepage slider: photo, name, shop, price. Opens the shop. */
export default function ShowcaseSlide({ p }: { p: ShowcaseProduct }) {
  return (
    <Link to={`/marketplace/${p.vendor_slug}`} className="group hard-sm flex h-full flex-col border-2 border-ink bg-white">
      <div className="relative aspect-square overflow-hidden border-b-2 border-ink bg-cream">
        <img src={p.photo} alt={p.title} loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105" />
        {p.is_featured && <span className="wide absolute left-2 top-2 inline-flex items-center gap-1 bg-orange px-2 py-1 text-[9px] text-ink"><Star className="h-3 w-3" />Featured</span>}
      </div>
      <div className="flex-1 p-3">
        <p className="line-clamp-2 font-bold leading-snug">{p.title}</p>
        <p className="mt-0.5 text-xs font-semibold text-purple">{p.vendor}</p>
        <p className="mt-1 text-sm font-bold">{p.price_ugx === null ? 'Price on request' : ugx(p.price_ugx)}</p>
      </div>
    </Link>
  )
}
