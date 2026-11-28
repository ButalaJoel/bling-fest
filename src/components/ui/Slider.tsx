import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

/**
 * Horizontal slider: swipe on phones, arrows on desktop, auto-advances every few seconds.
 * Pauses while someone hovers, touches or tabs into it, and never auto-moves for people who
 * turned on "reduce motion".
 */
export default function Slider({ children, label, interval = 3500 }: { children: ReactNode[]; label: string; interval?: number }) {
  const track = useRef<HTMLDivElement>(null)
  const [paused, setPaused] = useState(false)

  const step = (dir: 1 | -1) => {
    const el = track.current
    if (!el) return
    const card = el.querySelector<HTMLElement>('[data-slide]')
    const by = card ? card.offsetWidth + 16 : el.clientWidth * 0.8
    const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4
    if (dir === 1 && atEnd) el.scrollTo({ left: 0, behavior: 'smooth' })
    else el.scrollBy({ left: dir * by, behavior: 'smooth' })
  }

  useEffect(() => {
    if (paused || children.length < 2) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = window.setInterval(() => step(1), interval)
    return () => window.clearInterval(t)
  }, [paused, interval, children.length])

  return (
    <div className="relative" role="region" aria-roledescription="carousel" aria-label={label}
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      onTouchStart={() => setPaused(true)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <div ref={track} className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth px-4 pb-3 sm:mx-0 sm:px-0">
        {children.map((c, i) => (
          <div key={i} data-slide className="w-[72%] shrink-0 snap-start sm:w-[44%] lg:w-[calc((100%-48px)/4)]">{c}</div>
        ))}
      </div>
      {children.length > 1 && (
        <div className="mt-3 flex justify-end gap-2">
          <button type="button" onClick={() => step(-1)} aria-label="Previous" className="hard-sm flex h-10 w-10 items-center justify-center border-2 border-ink bg-white hover:bg-cream-deep"><ChevronLeft className="h-5 w-5" /></button>
          <button type="button" onClick={() => step(1)} aria-label="Next" className="hard-sm flex h-10 w-10 items-center justify-center border-2 border-ink bg-white hover:bg-cream-deep"><ChevronRight className="h-5 w-5" /></button>
        </div>
      )}
    </div>
  )
}
