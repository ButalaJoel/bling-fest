import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ExternalLink, MapPin } from 'lucide-react'
import Container from '../components/ui/Container'
import Button from '../components/ui/Button'
import WhatsAppIcon from '../components/ui/WhatsAppIcon'
import ProductCard from '../components/ui/ProductCard'
import { fetchVendor, type VendorWithProducts } from '../lib/public'
import { safeUrl, toWaNumber, whatsappLink } from '../lib/format'
import { participationLabel, SITE } from '../config/site'
import { usePageTitle } from '../lib/usePageTitle'

export default function Storefront() {
  const { slug = '' } = useParams()
  const [v, setV] = useState<VendorWithProducts | null | undefined>(undefined)
  useEffect(() => { fetchVendor(slug).then(setV) }, [slug])
  usePageTitle(v?.name ?? 'Vendor')

  if (v === undefined) return <Container className="py-20 text-center">Loading…</Container>
  if (v === null) return (
    <Container className="py-20 text-center">
      <p className="display text-5xl">Shop not found</p>
      <Button to="/marketplace" variant="ink" className="mt-6">Back to the market</Button>
    </Container>
  )
  const social = safeUrl(v.social_link)
  return (
    <>
      <section className="border-b-2 border-ink bg-white">
        <Container className="py-8 sm:py-12">
          <Link to="/marketplace" className="inline-flex items-center gap-1 text-sm font-bold"><ArrowLeft className="h-4 w-4" /> Marketplace</Link>
          <div className="mt-6 flex flex-col gap-6 sm:flex-row sm:items-center">
            <div className="flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-ink bg-cream">
              {v.logo_url ? <img src={v.logo_url} alt={`${v.name} logo`} className="h-full w-full object-cover" /> : <span className="display text-5xl text-purple">{v.name[0]}</span>}
            </div>
            <div className="min-w-0">
              <p className="wide text-xs text-orange">{v.category}{participationLabel(v.participation) !== v.category ? ` • ${participationLabel(v.participation)}` : ''}</p>
              <h1 className="display mt-1 text-5xl sm:text-7xl">{v.name}</h1>
              {v.location && <p className="mt-1 flex items-center gap-1.5 text-ink-soft"><MapPin className="h-4 w-4" />{v.location}</p>}
            </div>
          </div>
          {v.bio && <p className="mt-5 max-w-2xl whitespace-pre-line sm:text-lg">{v.bio}</p>}
          <div className="mt-6 flex flex-wrap gap-3">
            {v.whatsapp && (
              <Button href={whatsappLink(toWaNumber(v.whatsapp), `Hi ${v.name}, I found your shop on Bling Fest.`)} className="!bg-[#25D366] !text-ink">
                <WhatsAppIcon className="h-5 w-5" /> Chat on WhatsApp
              </Button>
            )}
            {social && <Button href={social} variant="outline"><ExternalLink className="h-4 w-4" /> Instagram / website</Button>}
          </div>
          <p className="mt-6 text-sm text-ink-soft">Meet {v.name} in person at Bling Fest, {SITE.dates.label}, {SITE.venue}.</p>
        </Container>
      </section>
      <Container className="py-10 sm:py-14">
        <h2 className="display mb-6 text-4xl sm:text-5xl">Products</h2>
        {v.products.length === 0 ? <p className="text-ink-soft">New products coming soon. Message {v.name} on WhatsApp to ask what's available.</p> : (
          <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
            {v.products.map((p) => <ProductCard key={p.id} title={p.title} price={p.price_ugx} photos={p.photos} category={p.category} description={p.description} whatsapp={v.whatsapp} />)}
          </div>
        )}
      </Container>
    </>
  )
}
