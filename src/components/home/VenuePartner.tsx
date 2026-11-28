import { ExternalLink, MapPin } from 'lucide-react'
import { SITE } from '../../config/site'
import Container from '../ui/Container'
import Button from '../ui/Button'
import { Halftone, Sparkle } from '../ui/Shapes'

/** Venue partner block. BushPig hosts Bling Fest in exchange for promotion — give it real presence. */
export default function VenuePartner({ compact = false }: { compact?: boolean }) {
  const p = SITE.venuePartner
  const links = [
    p.mapsUrl && { href: p.mapsUrl, label: 'Get directions', icon: MapPin },
    p.website && { href: p.website, label: 'Visit BushPig', icon: ExternalLink },
    p.instagram && { href: p.instagram, label: 'BushPig on Instagram', icon: ExternalLink },
  ].filter(Boolean) as { href: string; label: string; icon: typeof MapPin }[]

  return (
    <section className={`relative overflow-hidden border-y-2 border-ink bg-purple text-cream ${compact ? 'py-12' : 'py-16 sm:py-20'}`} aria-labelledby="venue-partner">
      <Halftone className="right-0 top-0 h-full w-1/2" color="rgba(255,246,223,0.18)" size={10} />
      <Sparkle className="absolute right-8 top-8 h-12 w-12 text-orange" />
      <Container className="relative grid gap-8 lg:grid-cols-[1.2fr_1fr] lg:items-center">
        <div>
          <p className="wide text-xs text-orange">Our venue partner</p>
          <h2 id="venue-partner" className="display mt-2 text-5xl sm:text-6xl lg:text-7xl">Live at {p.name}</h2>
          <p className="mt-4 max-w-xl text-cream/85 sm:text-lg">
            Bling Fest takes over {p.name} in Kampala on {SITE.dates.label}: art on the walls, a runway, and a full creative market.
            Come for the festival and make an evening of it at the BushPig bar.
          </p>
          {links.length > 0 && (
            <div className="mt-6 flex flex-wrap gap-3">
              {links.map((l, i) => <Button key={l.href} href={l.href} variant={i === 0 ? 'orange' : 'cream'}><l.icon className="h-4 w-4" />{l.label}</Button>)}
            </div>
          )}
        </div>
        <div className="hard -rotate-2 border-2 border-ink bg-cream p-6 text-ink">
          <p className="display text-4xl">{p.name}</p>
          <p className="mt-2 flex items-center gap-2 text-sm font-semibold"><MapPin className="h-4 w-4 text-orange" /> Kampala, Uganda</p>
          <p className="mt-4 text-sm text-ink-soft">Saturday 19 & Sunday 20 December 2026 • doors open {SITE.opensAt}</p>
          <p className="wide mt-4 text-[10px] text-purple">Venue partner of Bling Fest</p>
        </div>
      </Container>
    </section>
  )
}
