import { ArrowRight } from 'lucide-react'
import { FEATURED_ART, FEATURED_DESIGNERS, FEATURED_VENDORS } from '../../data/showcase'
import Container from '../ui/Container'
import SectionHeading from '../ui/SectionHeading'
import Button from '../ui/Button'
import ShowcaseCard from '../ui/ShowcaseCard'
import OpenSlotCard from '../ui/OpenSlotCard'
import Slider from '../ui/Slider'
import ShowcaseSlide from '../ui/ShowcaseSlide'
import { useShowcase } from '../../lib/useShowcase'

// Each section shows real products from up to 10 live shops (Featured first). Until a section has
// real products, its placeholder cards stay (marked "Placeholder").
export default function Featured() {
  const sc = useShowcase()
  return (
    <section className="py-16 sm:py-24">
      <Container className="space-y-20">
        <div>
          <SectionHeading kicker="Art Exhibition" title={<>Featured <span className="text-purple">artists</span></>}
            intro="Portraits, canvas, mixed media and photography from independent artists."
            action={<Button to="/art" variant="outline" size="sm">View the exhibition <ArrowRight className="h-4 w-4" /></Button>} />
          {sc?.art.length ? (
            <Slider label="Featured artwork">{sc.art.map((p) => <ShowcaseSlide key={p.id} p={p} />)}</Slider>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
              {FEATURED_ART.map((it) => <ShowcaseCard key={it.id} item={it} />)}
              <OpenSlotCard title="Your work here" text="Painters, illustrators and photographers — apply to exhibit." to="/become-a-vendor?category=art_exhibition" />
            </div>
          )}
        </div>

        <div>
          <SectionHeading kicker="Fashion Runway" title={<>Featured <span className="text-orange">designers</span></>}
            intro="Streetwear, couture and Afro-fusion — independent designers take the runway."
            action={<Button to="/become-a-vendor?category=fashion_runway" variant="ink" size="sm">Apply for the runway</Button>} />
          {sc?.runway.length ? (
            <Slider label="Featured fashion">{sc.runway.map((p) => <ShowcaseSlide key={p.id} p={p} />)}</Slider>
          ) : (
            <div className="max-w-3xl">{FEATURED_DESIGNERS.map((d) => <ShowcaseCard key={d.id} item={d} wide />)}</div>
          )}
        </div>

        <div>
          <SectionHeading kicker="Creative Market" title={<>Featured <span className="text-magenta">vendors</span></>}
            intro="Jewellery, perfume, skincare and more from small businesses across Kampala."
            action={<Button to="/marketplace" variant="outline" size="sm">Browse the market <ArrowRight className="h-4 w-4" /></Button>} />
          {sc?.market.length ? (
            <Slider label="Featured market products">{sc.market.map((p) => <ShowcaseSlide key={p.id} p={p} />)}</Slider>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">{FEATURED_VENDORS.map((it) => <ShowcaseCard key={it.id} item={it} />)}</div>
          )}
        </div>
      </Container>
    </section>
  )
}
