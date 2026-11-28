import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import Container from '../components/ui/Container'
import Button from '../components/ui/Button'
import Notice from '../components/ui/Notice'
import { TextInput } from '../components/forms/Field'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { usePageTitle } from '../lib/usePageTitle'

// /team/setup#TOKEN — same one-time link pattern as vendor shops (token never sent in a URL).
export default function TeamSetup() {
  usePageTitle('Join the team')
  const nav = useNavigate()
  const { refresh } = useAuth()
  const [token] = useState(() => (typeof window === 'undefined' ? '' : window.location.hash.slice(1)))
  const [info, setInfo] = useState<{ email: string; name: string; role: string; purpose: string } | null | undefined>(undefined)
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname)
    if (!token) { setInfo(null); return }
    api<{ email: string; name: string; role: string; purpose: string }>('/auth/team-setup/check', { method: 'POST', body: { token } })
      .then(setInfo).catch((e) => { setError((e as Error).message); setInfo(null) })
  }, [token])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (pw.length < 10) return setError('Use at least 10 characters.')
    if (pw !== pw2) return setError('The passwords do not match.')
    setBusy(true)
    try {
      await api('/auth/team-setup', { method: 'POST', body: { token, password: pw } })
      await refresh()
      nav('/admin', { replace: true })
    } catch (err) { setError((err as Error).message); setBusy(false) }
  }

  return (
    <Container className="py-14 sm:py-20">
      <form onSubmit={onSubmit} className="hard mx-auto max-w-md space-y-5 border-2 border-ink bg-white p-6 sm:p-8">
        <h1 className="display text-5xl">{info?.purpose === 'reset' ? 'New password' : 'Join the team'}</h1>
        {info === undefined && <p className="text-ink-soft">Checking your link…</p>}
        {info === null && <Notice tone="bad">{error || 'This link is invalid, already used or expired. Ask the owner for a new one.'}</Notice>}
        {info && (
          <>
            <p className="text-sm text-ink-soft">Hi <strong className="text-ink">{info.name}</strong> — you're joining Bling Fest as <strong className="text-ink">{info.role}</strong>. Choose a password for <strong className="text-ink">{info.email}</strong>.</p>
            <TextInput label="Password" name="pw" type="password" autoComplete="new-password" required minLength={10} maxLength={128} value={pw} onChange={(e) => setPw(e.target.value)} hint="At least 10 characters." />
            <TextInput label="Confirm password" name="pw2" type="password" autoComplete="new-password" required value={pw2} onChange={(e) => setPw2(e.target.value)} />
            {error && <Notice tone="bad">{error}</Notice>}
            <Button type="submit" variant="purple" className="w-full" disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}Save and open the dashboard</Button>
          </>
        )}
      </form>
    </Container>
  )
}
