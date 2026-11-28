import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import Container from '../../components/ui/Container'
import Button from '../../components/ui/Button'
import Notice from '../../components/ui/Notice'
import { TextInput } from '../../components/forms/Field'
import { checkSetupToken, completeSetup } from '../../lib/shop'
import { useVendor } from '../../lib/vendorAuth'
import { usePageTitle } from '../../lib/usePageTitle'

// The link looks like /shop/setup#TOKEN. Text after "#" is never sent to any server or written
// to logs; we read it here, then remove it from the address bar.
export default function ShopSetup() {
  usePageTitle('Set up your shop')
  const nav = useNavigate()
  const { refresh } = useVendor()
  const [token] = useState(() => (typeof window === 'undefined' ? '' : window.location.hash.slice(1)))
  const [info, setInfo] = useState<{ email: string; shop: string; purpose: string } | null | undefined>(undefined)
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname)
    if (!token) { setInfo(null); return }
    checkSetupToken(token).then(setInfo).catch((e) => { setError((e as Error).message); setInfo(null) })
  }, [token])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (pw.length < 10) return setError('Use at least 10 characters.')
    if (pw !== pw2) return setError('The passwords do not match.')
    setBusy(true)
    try {
      await completeSetup(token, pw)
      await refresh()
      nav('/shop', { replace: true })
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <Container className="py-14 sm:py-20">
      <form onSubmit={onSubmit} className="hard mx-auto max-w-md space-y-5 border-2 border-ink bg-white p-6 sm:p-8">
        <h1 className="display text-5xl">{info?.purpose === 'reset' ? 'New password' : 'Set up your shop'}</h1>
        {info === undefined && <p className="text-ink-soft">Checking your link…</p>}
        {info === null && <Notice tone="bad">{error || 'This link is invalid, already used or expired. Ask the Bling Fest team for a new one.'}</Notice>}
        {info && (
          <>
            <p className="text-sm text-ink-soft">Welcome, <strong className="text-ink">{info.shop}</strong>. Choose a password for <strong className="text-ink">{info.email}</strong>. You'll use it to sign in and manage your shop.</p>
            <TextInput label="Password" name="pw" type="password" autoComplete="new-password" required minLength={10} maxLength={128} value={pw} onChange={(e) => setPw(e.target.value)} hint="At least 10 characters." />
            <TextInput label="Confirm password" name="pw2" type="password" autoComplete="new-password" required value={pw2} onChange={(e) => setPw2(e.target.value)} />
            {error && <Notice tone="bad">{error}</Notice>}
            <Button type="submit" variant="purple" className="w-full" disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}Save and open my shop</Button>
          </>
        )}
      </form>
    </Container>
  )
}
