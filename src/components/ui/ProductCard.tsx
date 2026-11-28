import { useState } from 'react'
import { Link } from 'react-router-dom'
import WhatsAppIcon from './WhatsAppIcon'
import { ugx } from '../../config/site'
import { toWaNumber, whatsappLink } from '../../lib/format'

type Props = {
  title: string; price: number | null; photos: string[]; category: string
  description?: string | null; vendor?: { name: string; slug: string }; whatsapp: string | null
}

/** A real product from a vendor shop: photos, price, and a WhatsApp button straight to the vendor. */
export default function ProductCard({ title, price, photos, category, description, vendor, whatsapp }: Props) {
  const [i, setI] = useState(0)
  const priceText = price === null ? 'Price on request' : ugx(price)
  const msg = `Hi${vendor ? ` ${vendor.name}` : ''}, I saw "${title}" (${priceText}) on Bling Fest. Is it available?`
  return (
    <article className="hard-sm flex flex-col border-2 border-ink bg-white">
      <div className="relative aspect-square overflow-hidden border-b-2 border-ink bg-cream">
        {photos[i] ? <img src={photos[i]} alt={title} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
          : <span className="absolute inset-0 flex items-center justify-center text-xs text-ink-soft">No photo</span>}
        <span className="wide absolute left-2 top-2 bg-cream px-2 py-1 text-[9px] text-ink">{category}</span>
        {photos.length > 1 && (
          <div className="absolute inset-x-0 bottom-2 flex justify-center gap-1.5">
            {photos.map((_, j) => (
              <button key={j} type="button" onClick={() => setI(j)} aria-label={`Photo ${j + 1} of ${photos.length}`}
                className={`h-2.5 w-2.5 rounded-full border border-ink ${j === i ? 'bg-orange' : 'bg-cream'}`} />
            ))}
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col p-3 sm:p-4">
        <h3 className="line-clamp-2 font-bold leading-snug">{title}</h3>
        {vendor && <Link to={`/marketplace/${vendor.slug}`} className="mt-0.5 text-xs font-semibold text-purple hover:underline">{vendor.name}</Link>}
        {price === null ? <p className="mt-1 text-sm font-bold text-ink-soft">Price on request</p> : <p className="display mt-1 text-2xl">{priceText}</p>}
        {description && <p className="mt-1 line-clamp-3 text-sm text-ink-soft">{description}</p>}
        {whatsapp && (
          <a href={whatsappLink(toWaNumber(whatsapp), msg)} target="_blank" rel="noopener noreferrer"
            className="wide mt-auto inline-flex items-center justify-center gap-1.5 border-2 border-ink bg-[#25D366] px-2 py-2.5 text-[10px] text-ink sm:text-[11px]">
            <WhatsAppIcon className="h-4 w-4" />Ask on WhatsApp
          </a>
        )}
      </div>
    </article>
  )
}
