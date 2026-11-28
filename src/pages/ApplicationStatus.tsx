import { useState, type FormEvent } from 'react'
import { CheckCircle2, Clock, Copy, Loader2, Smartphone, XCircle } from 'lucide-react'
import PageHero from '../components/layout/PageHero'
import Container from '../components/ui/Container'
import Button from '../components/ui/Button'
import Notice from '../components/ui/Notice'
import { TextInput } from '../components/forms/Field'
import { checkStatus, type ApplicationStatus as Status } from '../lib/applications'
import { dayLabel, statusLabel, ugx } from '../config/site'
import { usePageTitle } from '../lib/usePageTitle'

export default function ApplicationStatus() {
  usePageTitle('Application status')
  const [reference, setReference] = useState('')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [s, setS] = useState<Status | null>(null)
  const [copied, setCopied] = useState('')

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError(''); setS(null)
    try { setS(await checkStatus(reference.trim(), email.trim())) } catch (err) { setError((err as Error).message) }
    setBusy(false)
  }

  const copy = (text: string, what: string) => {
    navigator.clipboard?.writeText(text).then(() => { setCopied(what); window.setTimeout(() => setCopied(''), 2000) }).catch(() => {})
  }

  return (
    <>
      <PageHero kicker="Vendors" title="Application status" tone="ink"
        intro="Enter the reference you got when you applied and the email you used." />
      <Container className="py-10 sm:py-14">
        <div className="mx-auto max-w-xl space-y-8">
          <form onSubmit={onSubmit} className="hard space-y-4 border-2 border-ink bg-white p-5 sm:p-6">
            <TextInput label="Reference" name="reference" required maxLength={9} autoCapitalize="characters" placeholder="e.g. FC339A72"
              value={reference} onChange={(e) => setReference(e.target.value)} />
            <TextInput label="Email used to apply" name="email" type="email" autoComplete="email" required maxLength={200}
              value={email} onChange={(e) => setEmail(e.target.value)} />
            {error && <Notice tone="bad">{error}</Notice>}
            <Button type="submit" variant="purple" disabled={busy} className="w-full">
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}Check status
            </Button>
          </form>

          {s && (
            <section className="hard border-2 border-ink bg-white p-5 sm:p-6" aria-live="polite">
              <p className="wide text-[10px] text-purple">#{s.reference}</p>
              <h2 className="display mt-1 text-4xl">{s.brand_name}</h2>
              <p className="mt-1 text-sm text-ink-soft">{dayLabel(s.days)} • {ugx(s.fee_ugx)}</p>

              <div className="mt-5 flex items-start gap-3">
                {s.status === 'rejected' ? <XCircle className="h-7 w-7 shrink-0 text-bad" />
                  : s.status === 'approved' ? <CheckCircle2 className="h-7 w-7 shrink-0 text-ok" />
                  : <Clock className="h-7 w-7 shrink-0 text-purple" />}
                <div>
                  <p className="text-lg font-bold">{statusLabel(s.status)}</p>
                  <p className="text-sm text-ink-soft">
                    {s.status === 'pending' && 'We have your application and will review it soon.'}
                    {s.status === 'under_review' && 'The team is looking at your application now.'}
                    {s.status === 'rejected' && "Sorry — we couldn't offer you a stall this time."}
                    {s.status === 'approved' && s.payment_status === 'paid' && "You're confirmed! We'll send your shop setup link on WhatsApp."}
                    {s.status === 'approved' && s.payment_status === 'unpaid' && "You're approved. Pay the stall fee to confirm your place."}
                  </p>
                </div>
              </div>

              {s.status === 'approved' && s.payment_status === 'unpaid' && (
                <div className="mt-6 border-2 border-ink bg-cream p-4">
                  <p className="display flex items-center gap-2 text-2xl"><Smartphone className="h-5 w-5 text-orange" />Pay by Mobile Money</p>
                  {s.payTo && (s.payTo.mtn || s.payTo.airtel) ? (
                    <dl className="mt-3 space-y-2 text-sm">
                      <Row k="Amount" v={ugx(s.fee_ugx)} />
                      {s.payTo.mtn && <Row k={`MTN MoMo${s.payTo.mtnName ? ` — ${s.payTo.mtnName}` : ''}`} v={s.payTo.mtn} onCopy={() => copy(s.payTo!.mtn!.replace(/\s/g, ''), 'mtn')} copied={copied === 'mtn'} />}
                      {s.payTo.airtel && <Row k={`Airtel Money${s.payTo.airtelName ? ` — ${s.payTo.airtelName}` : ''}`} v={s.payTo.airtel} onCopy={() => copy(s.payTo!.airtel!.replace(/\s/g, ''), 'airtel')} copied={copied === 'airtel'} />}
                      <Row k="Reason / reference" v={s.reference} onCopy={() => copy(s.reference, 'ref')} copied={copied === 'ref'} />
                    </dl>
                  ) : <p className="mt-2 text-sm">The team will send you the payment details on WhatsApp.</p>}
                  {s.payTo?.note && <p className="mt-3 text-sm">{s.payTo.note}</p>}
                  <p className="mt-3 text-xs text-ink-soft">Pay to either number. Check that the name shown on your phone matches before you confirm. We confirm payments by hand, usually the same day.</p>
                </div>
              )}
            </section>
          )}
        </div>
      </Container>
    </>
  )
}

function Row({ k, v, onCopy, copied }: { k: string; v: string; onCopy?: () => void; copied?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line pb-2">
      <dt className="text-ink-soft">{k}</dt>
      <dd className="flex items-center gap-2 font-bold">
        {v}
        {onCopy && <button type="button" onClick={onCopy} aria-label={`Copy ${k}`} className="rounded p-1 hover:bg-cream-deep">{copied ? <CheckCircle2 className="h-4 w-4 text-ok" /> : <Copy className="h-4 w-4" />}</button>}
      </dd>
    </div>
  )
}
