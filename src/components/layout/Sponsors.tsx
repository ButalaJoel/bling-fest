import { SPONSORS } from '../../config/site'
import Container from '../ui/Container'

/** Sponsors strip, shown above the footer on every page. Wordmarks for now; logos can drop in later. */
export default function Sponsors() {
  return (
    <section aria-labelledby="sponsors" className="border-t-2 border-ink bg-cream py-10 sm:py-12">
      <Container>
        <h2 id="sponsors" className="wide mb-6 text-center text-xs text-ink-soft">Proudly supported by</h2>
        <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {SPONSORS.map((s) => {
            const inner = (
              <>
                <span className="display text-2xl leading-none sm:text-3xl">{s.name}</span>
                {s.note && <span className="wide mt-1.5 text-[9px] text-purple sm:text-[10px]">{s.note}</span>}
              </>
            )
            const cls = 'hard-sm flex h-full min-h-24 flex-col items-center justify-center border-2 border-ink bg-white px-3 py-4 text-center transition'
            return (
              <li key={s.name}>
                {s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer" className={`${cls} hover:-translate-y-0.5`}>{inner}</a> : <div className={cls}>{inner}</div>}
              </li>
            )
          })}
        </ul>
      </Container>
    </section>
  )
}
