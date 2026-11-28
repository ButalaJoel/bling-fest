import { useState, type FormEvent } from 'react'
import Button from '../../components/ui/Button'
import Notice from '../../components/ui/Notice'
import { TextInput } from '../../components/forms/Field'
import { changeVendorPassword } from '../../lib/shop'
import { useVendor } from '../../lib/vendorAuth'
import { usePageTitle } from '../../lib/usePageTitle'

export default function ShopAccount() {
  usePageTitle('Shop account')
  const { vendor } = useVendor()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [msg, setMsg] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setMsg(null)
    if (next !== confirm) return setMsg({ tone: 'bad', text: 'The new passwords do not match.' })
    try {
      await changeVendorPassword(current, next)
      setCurrent(''); setNext(''); setConfirm('')
      setMsg({ tone: 'ok', text: 'Password changed. Other devices have been signed out.' })
    } catch (err) { setMsg({ tone: 'bad', text: (err as Error).message }) }
  }

  return (
    <form onSubmit={onSubmit} className="hard-sm max-w-md space-y-4 border-2 border-ink bg-white p-5 sm:p-6">
      <h2 className="display text-3xl">Change password</h2>
      <p className="text-sm text-ink-soft">Signed in as {vendor?.email}</p>
      <TextInput label="Current password" name="current" type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
      <TextInput label="New password" name="next" type="password" autoComplete="new-password" required minLength={10} maxLength={128} value={next} onChange={(e) => setNext(e.target.value)} hint="At least 10 characters." />
      <TextInput label="Confirm new password" name="confirm" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <Button type="submit" variant="purple">Save password</Button>
    </form>
  )
}
