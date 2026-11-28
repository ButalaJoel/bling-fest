import { useEffect, useState, type FormEvent } from 'react'
import { CheckCircle2, Copy, KeyRound, Loader2, Undo2 } from 'lucide-react'
import Button from '../ui/Button'
import Notice from '../ui/Notice'
import WhatsAppIcon from '../ui/WhatsAppIcon'
import { createShopLink, getSettings, recordPayment, undoPayment, type Application, type Settings } from '../../lib/admin'
import { dayLabel, ugx } from '../../config/site'
import { formatDateTime, toWaNumber, whatsappLink } from '../../lib/format'
import { useAuth } from '../../lib/auth'

/** Stall fee → Mobile Money payment → shop login link. Shown on each application. */
export default function PaymentPanel({ app, manager, onChange }: { app: Application; manager: boolean; onChange: () => Promise<void> }) {
  const { admin } = useAuth()
  const [settings, setSettings] = useState<Settings | null>(null)
  const [amount, setAmount] = useState(app.fee_ugx ? String(app.fee_ugx) : '')
  const [ref, setRef] = useState('')
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null)
  const [link, setLink] = useState<{ link: string; purpose: string; expires_at: string } | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => { getSettings().then(setSettings).catch(() => {}) }, [])

  const first = app.full_name.split(' ')[0]
  const wa = toWaNumber(app.phone)
  const site = typeof window === 'undefined' ? '' : window.location.origin

  const payNumbers = [
    settings?.momo_mtn_number && `MTN ${settings.momo_mtn_number}${settings.momo_mtn_name ? ` (${settings.momo_mtn_name})` : ''}`,
    settings?.momo_airtel_number && `Airtel ${settings.momo_airtel_number}${settings.momo_airtel_name ? ` (${settings.momo_airtel_name})` : ''}`,
  ].filter(Boolean).join(' or ')
  const payMessage = `Hi ${first}, great news: your Bling Fest application for ${app.brand_name} (#${app.reference}) is approved! 🎉\n\n` +
    `Stall: ${dayLabel(app.days)} — ${ugx(app.fee_ugx)}\n` +
    (payNumbers ? `Pay by Mobile Money to ${payNumbers}.\n` : '') +
    `Use ${app.reference} as the reason.\n\nPayment details and your status: ${site}/application-status\n\n19–20 December at BushPig Hostel and Bar, doors open 10am. See you there!`

  async function onPay(e: FormEvent) {
    e.preventDefault()
    setBusy('pay'); setMsg(null)
    try { await recordPayment(app.id, amount, ref); setRef(''); await onChange(); setMsg({ tone: 'ok', text: 'Payment recorded. You can now create their shop login.' }) }
    catch (err) { setMsg({ tone: 'bad', text: (err as Error).message }) }
    setBusy('')
  }

  async function onUndo() {
    if (!window.confirm('Undo this payment record? Only do this if it was recorded by mistake.')) return
    setBusy('undo'); setMsg(null)
    try { await undoPayment(app.id); await onChange(); setMsg({ tone: 'ok', text: 'Payment record removed.' }) } catch (err) { setMsg({ tone: 'bad', text: (err as Error).message }) }
    setBusy('')
  }

  async function onLink() {
    setBusy('link'); setMsg(null); setLink(null)
    try { setLink(await createShopLink(app.id)); await onChange() } catch (err) { setMsg({ tone: 'bad', text: (err as Error).message }) }
    setBusy('')
  }

  const linkMessage = link && (link.purpose === 'setup'
    ? `Hi ${first}, your Bling Fest payment is confirmed ✅\n\nSet up your ${app.brand_name} shop here (this link works once and expires in 3 days):\n${link.link}\n\nAdd your products and customers will reach you straight on WhatsApp.`
    : `Hi ${first}, here is a new link to set your Bling Fest shop password (works once, expires in 3 days):\n${link.link}`)

  return (
    <section className="hard-sm border-2 border-ink bg-white p-5">
      <h2 className="display text-2xl">Stall & payment</h2>
      <dl className="mt-2 grid grid-cols-2 gap-2 text-sm">
        <div><dt className="text-xs font-bold text-ink-soft">Days</dt><dd>{dayLabel(app.days)}</dd></div>
        <div><dt className="text-xs font-bold text-ink-soft">Stall fee</dt><dd className="font-bold">{ugx(app.fee_ugx)}</dd></div>
      </dl>

      {app.status !== 'approved' && <p className="mt-3 text-sm text-ink-soft">Approve the application first. Then they pay by Mobile Money and you record it here.</p>}

      {app.status === 'approved' && app.payment_status === 'unpaid' && (
        <>
          <p className="mt-4"><span className="wide rounded bg-orange px-2 py-1 text-[10px]">Awaiting payment</span></p>
          {!payNumbers && <p className="mt-3 text-xs text-bad">Add your Mobile Money numbers in Payments settings so applicants see them.</p>}
          <Button href={whatsappLink(wa, payMessage)} size="sm" className="mt-3 !bg-[#25D366] !text-ink"><WhatsAppIcon className="h-4 w-4" />Send payment details</Button>
          {manager && (
            <form onSubmit={onPay} className="mt-4 space-y-3 border-t border-line pt-4">
              <p className="text-sm font-bold">Record a payment you received</p>
              <label className="block text-xs font-bold">Amount (UGX)
                <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="numeric" required className="mt-1 w-full border-2 border-ink px-3 py-2 text-sm" />
              </label>
              <label className="block text-xs font-bold">Mobile Money transaction ID
                <input value={ref} onChange={(e) => setRef(e.target.value)} required minLength={4} maxLength={80} placeholder="From the MoMo SMS" className="mt-1 w-full border-2 border-ink px-3 py-2 text-sm" />
              </label>
              <Button type="submit" size="sm" variant="ink" className="!bg-ok" disabled={busy === 'pay'}>{busy === 'pay' ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}Mark as paid</Button>
            </form>
          )}
        </>
      )}

      {app.payment_status === 'paid' && (
        <div className="mt-4 space-y-1 text-sm">
          <p><span className="wide rounded bg-ok px-2 py-1 text-[10px] text-white">Paid</span></p>
          <p className="pt-1"><strong>{ugx(app.paid_amount_ugx)}</strong> • MoMo ID <strong>{app.payment_ref}</strong></p>
          <p className="text-xs text-ink-soft">Confirmed by {app.paid_confirmed_by}{app.paid_at ? ` on ${formatDateTime(app.paid_at)}` : ''}</p>
          {admin?.role === 'owner' && (
            <button type="button" onClick={onUndo} disabled={busy === 'undo'} className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-bad underline"><Undo2 className="h-3 w-3" />Undo payment</button>
          )}
        </div>
      )}

      {app.payment_status === 'paid' && app.status === 'approved' && (
        <div className="mt-5 border-t border-line pt-4">
          <p className="text-sm font-bold">Shop login</p>
          <p className="mt-1 text-xs text-ink-soft">
            {app.shop?.account_ready ? 'Shop is set up ✓ — they can sign in.' : app.shop?.link_expires_at ? `Setup link sent, valid until ${formatDateTime(app.shop.link_expires_at)}.` : 'Not created yet.'}
          </p>
          {manager && (
            <Button size="sm" variant="purple" className="mt-3" onClick={onLink} disabled={busy === 'link'}>
              {busy === 'link' ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
              {app.shop?.account_ready ? 'New password link' : app.shop?.link_expires_at ? 'Make a new setup link' : 'Create shop login link'}
            </Button>
          )}
          {link && linkMessage && (
            <div className="mt-3 space-y-2 border-2 border-purple bg-cream p-3">
              <p className="text-xs font-bold">One-time link (shown only now — send it straight away)</p>
              <p className="break-all font-mono text-[11px]">{link.link}</p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => { navigator.clipboard?.writeText(link.link).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 2000) }) }}>
                  {copied ? <CheckCircle2 className="h-4 w-4 text-ok" /> : <Copy className="h-4 w-4" />}{copied ? 'Copied' : 'Copy link'}
                </Button>
                <Button size="sm" href={whatsappLink(wa, linkMessage)} className="!bg-[#25D366] !text-ink"><WhatsAppIcon className="h-4 w-4" />Send on WhatsApp</Button>
              </div>
            </div>
          )}
        </div>
      )}

      {msg && <div className="mt-3"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
    </section>
  )
}
