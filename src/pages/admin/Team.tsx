import { useEffect, useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { CheckCircle2, Copy, KeyRound, Loader2, UserPlus } from 'lucide-react'
import PageTitle from '../../components/admin/PageTitle'
import Button from '../../components/ui/Button'
import Notice from '../../components/ui/Notice'
import { TextInput } from '../../components/forms/Field'
import { inviteTeam, listTeam, teamLink, updateTeam, type TeamMember } from '../../lib/admin'
import { useAuth } from '../../lib/auth'
import { formatDateTime } from '../../lib/format'

export default function Team() {
  const { admin } = useAuth()
  const [rows, setRows] = useState<TeamMember[] | null>(null)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<'admin' | 'reviewer'>('admin')
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null)
  const [link, setLink] = useState<{ link: string; name: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const load = () => listTeam().then(setRows).catch((e) => setMsg({ tone: 'bad', text: (e as Error).message }))
  useEffect(() => { if (admin?.role === 'owner') load() }, [admin])

  if (admin && admin.role !== 'owner') return <Navigate to="/admin" replace />

  async function onInvite(e: FormEvent) {
    e.preventDefault()
    setBusy('invite'); setMsg(null); setLink(null)
    try {
      const r = await inviteTeam(name.trim(), email.trim(), role)
      setLink({ link: r.link, name: r.name }); setName(''); setEmail(''); load()
    } catch (err) { setMsg({ tone: 'bad', text: (err as Error).message }) }
    setBusy('')
  }
  async function onLink(m: TeamMember) {
    setBusy(m.id); setMsg(null); setLink(null)
    try { const r = await teamLink(m.id); setLink({ link: r.link, name: r.name }); load() } catch (err) { setMsg({ tone: 'bad', text: (err as Error).message }) }
    setBusy('')
  }
  async function onUpdate(m: TeamMember, patch: { role?: 'admin' | 'reviewer'; is_active?: boolean }) {
    setMsg(null)
    try { await updateTeam(m.id, patch); load() } catch (err) { setMsg({ tone: 'bad', text: (err as Error).message }) }
  }

  const waText = link && `Hi ${link.name.split(' ')[0]}, you've been added to the Bling Fest team. Set your password here (works once, expires in 3 days):\n${link.link}\n\nAfter that, sign in at ${window.location.origin}/sign-in`

  return (
    <>
      <PageTitle title="Team" />
      <p className="mb-5 max-w-2xl text-sm text-ink-soft">Add people who help run Bling Fest. They get a one-time link to choose their own password — you never see it. <strong>Admin</strong>: approve applications, record payments, manage shops and content. <strong>Reviewer</strong>: read applications and add notes only.</p>

      <form onSubmit={onInvite} className="hard-sm mb-6 grid max-w-3xl gap-4 border-2 border-ink bg-white p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <TextInput label="Name" name="name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
        <TextInput label="Email" name="email" type="email" required maxLength={200} value={email} onChange={(e) => setEmail(e.target.value)} />
        <label className="text-sm font-bold">Role
          <select value={role} onChange={(e) => setRole(e.target.value as 'admin' | 'reviewer')} className="mt-1.5 block w-full border-2 border-ink bg-white px-3 py-3 text-[16px]">
            <option value="admin">Admin</option><option value="reviewer">Reviewer</option>
          </select>
        </label>
        <div className="sm:col-span-3"><Button type="submit" variant="purple" disabled={busy === 'invite'}>{busy === 'invite' ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}Add to team</Button></div>
      </form>

      {link && waText && (
        <div className="mb-6 max-w-3xl space-y-2 border-2 border-purple bg-cream p-4">
          <p className="text-sm font-bold">Link for {link.name} — shown only now, send it straight away</p>
          <p className="break-all font-mono text-xs">{link.link}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => navigator.clipboard?.writeText(link.link).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 2000) })}>
              {copied ? <CheckCircle2 className="h-4 w-4 text-ok" /> : <Copy className="h-4 w-4" />}{copied ? 'Copied' : 'Copy link'}
            </Button>
            <Button size="sm" href={`https://wa.me/?text=${encodeURIComponent(waText)}`} className="!bg-[#25D366] !text-ink">Send on WhatsApp</Button>
          </div>
        </div>
      )}
      {msg && <div className="mb-4 max-w-3xl"><Notice tone={msg.tone}>{msg.text}</Notice></div>}

      {!rows ? <p className="text-ink-soft">Loading…</p> : (
        <ul className="grid max-w-3xl gap-3">
          {rows.map((m) => (
            <li key={m.id} className={`hard-sm flex flex-wrap items-center justify-between gap-3 border-2 border-ink bg-white p-4 ${m.is_active ? '' : 'opacity-60'}`}>
              <div className="min-w-0">
                <p className="font-bold">{m.name} <span className="wide ml-1 rounded bg-cream-deep px-1.5 py-0.5 text-[9px]">{m.role}</span></p>
                <p className="truncate text-xs text-ink-soft">{m.email}</p>
                <p className="mt-1 text-xs text-ink-soft">
                  {!m.is_active ? 'Switched off' : !m.password_set ? (m.link_expires_at ? `Invite sent — link valid until ${formatDateTime(m.link_expires_at)}` : 'Invite link expired') : m.last_login_at ? `Last signed in ${formatDateTime(m.last_login_at)}` : 'Has not signed in yet'}
                </p>
              </div>
              {m.role !== 'owner' && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <select aria-label={`Role for ${m.name}`} value={m.role} onChange={(e) => onUpdate(m, { role: e.target.value as 'admin' | 'reviewer' })} className="border-2 border-ink bg-white px-2 py-1.5">
                    <option value="admin">Admin</option><option value="reviewer">Reviewer</option>
                  </select>
                  <Button size="sm" variant="outline" onClick={() => onLink(m)} disabled={busy === m.id || !m.is_active}><KeyRound className="h-3.5 w-3.5" />{m.password_set ? 'Reset link' : 'New invite link'}</Button>
                  <Button size="sm" variant="outline" onClick={() => onUpdate(m, { is_active: !m.is_active })}>{m.is_active ? 'Switch off' : 'Switch on'}</Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
