import { useEffect, useState, type FormEvent } from 'react'
import PageTitle from '../../components/admin/PageTitle'
import Button from '../../components/ui/Button'
import Notice from '../../components/ui/Notice'
import { TextArea, TextInput } from '../../components/forms/Field'
import { getSettings, saveSettings, type Settings } from '../../lib/admin'
import { canManage, useAuth } from '../../lib/auth'

export default function Payments() {
  const { admin } = useAuth()
  const [s, setS] = useState<Settings | null>(null)
  const [msg, setMsg] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null)
  useEffect(() => { getSettings().then(setS).catch((e) => setMsg({ tone: 'bad', text: (e as Error).message })) }, [])

  async function onSave(e: FormEvent) {
    e.preventDefault()
    if (!s) return
    setMsg(null)
    try { await saveSettings(s); setMsg({ tone: 'ok', text: 'Saved. Approved applicants now see these details.' }) } catch (err) { setMsg({ tone: 'bad', text: (err as Error).message }) }
  }

  if (!s) return msg ? <Notice tone="bad">{msg.text}</Notice> : <p className="text-ink-soft">Loading…</p>
  const ro = !canManage(admin)
  return (
    <>
      <PageTitle title="Payments" />
      <p className="mb-5 max-w-2xl text-sm text-ink-soft">Where vendors send their stall fee. Shown only to <strong>approved</strong> applicants on their status page and in the WhatsApp message you send them. Never shown publicly.</p>
      <form onSubmit={onSave} className="hard-sm max-w-xl space-y-4 border-2 border-ink bg-white p-5">
        <TextInput label="MTN Mobile Money number" name="momo_mtn_number" type="tel" maxLength={20} disabled={ro} value={s.momo_mtn_number} onChange={(e) => setS({ ...s, momo_mtn_number: e.target.value })} placeholder="e.g. 0772 123 456" />
        <TextInput label="Name on the MTN number" name="momo_mtn_name" maxLength={80} disabled={ro} value={s.momo_mtn_name} onChange={(e) => setS({ ...s, momo_mtn_name: e.target.value })} hint="Exactly as it appears when someone pays." />
        <TextInput label="Airtel Money number" name="momo_airtel_number" type="tel" maxLength={20} disabled={ro} value={s.momo_airtel_number} onChange={(e) => setS({ ...s, momo_airtel_number: e.target.value })} placeholder="Optional" />
        <TextInput label="Name on the Airtel number" name="momo_airtel_name" maxLength={80} disabled={ro} value={s.momo_airtel_name} onChange={(e) => setS({ ...s, momo_airtel_name: e.target.value })} />
        <TextArea label="Note for vendors (optional)" name="payment_note" maxLength={500} rows={3} disabled={ro} value={s.payment_note} onChange={(e) => setS({ ...s, payment_note: e.target.value })} placeholder="e.g. Pay within 3 days to keep your stall." />
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
        {!ro && <Button type="submit" variant="purple">Save</Button>}
      </form>
    </>
  )
}
