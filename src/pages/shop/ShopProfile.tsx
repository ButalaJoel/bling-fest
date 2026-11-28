import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ImagePlus, Loader2 } from 'lucide-react'
import Button from '../../components/ui/Button'
import Notice from '../../components/ui/Notice'
import { TextArea, TextInput } from '../../components/forms/Field'
import { getShop, saveShop, uploadLogo, type ShopProfile as Profile } from '../../lib/shop'
import { participationLabel } from '../../config/site'
import { usePageTitle } from '../../lib/usePageTitle'

export default function ShopProfile() {
  usePageTitle('My shop')
  const [shop, setShop] = useState<Profile | null>(null)
  const [form, setForm] = useState({ bio: '', location: '', whatsapp: '', social_link: '' })
  const [msg, setMsg] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null)
  const [busy, setBusy] = useState<'' | 'save' | 'logo'>('')
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    getShop().then((s) => {
      setShop(s)
      setForm({ bio: s.bio ?? '', location: s.location ?? '', whatsapp: s.whatsapp ?? '', social_link: s.social_link ?? '' })
    }).catch((e) => setMsg({ tone: 'bad', text: (e as Error).message }))
  }, [])

  async function onSave(e: FormEvent) {
    e.preventDefault()
    setBusy('save'); setMsg(null)
    try { await saveShop(form); setMsg({ tone: 'ok', text: 'Saved.' }) } catch (err) { setMsg({ tone: 'bad', text: (err as Error).message }) }
    setBusy('')
  }

  async function onLogo(file: File | undefined) {
    if (!file) return
    if (file.size > 5 * 1024 * 1024) return setMsg({ tone: 'bad', text: 'The logo must be 5 MB or smaller.' })
    setBusy('logo'); setMsg(null)
    try {
      const r = await uploadLogo(file)
      setShop((s) => (s ? { ...s, logo_url: r.logo_url } : s))
      setMsg({ tone: 'ok', text: 'Logo updated.' })
    } catch (err) { setMsg({ tone: 'bad', text: (err as Error).message }) }
    setBusy('')
    if (fileRef.current) fileRef.current.value = ''
  }

  if (!shop) return msg ? <Notice tone="bad">{msg.text}</Notice> : <p className="text-ink-soft">Loading…</p>

  return (
    <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
      <aside className="space-y-4">
        <div className="hard-sm border-2 border-ink bg-white p-5 text-center">
          <div className="mx-auto flex h-32 w-32 items-center justify-center overflow-hidden rounded-full border-2 border-ink bg-cream">
            {shop.logo_url ? <img src={shop.logo_url} alt={`${shop.name} logo`} className="h-full w-full object-cover" /> : <span className="display text-5xl text-purple">{shop.name[0]}</span>}
          </div>
          <Button size="sm" variant="outline" className="mt-4" onClick={() => fileRef.current?.click()} disabled={busy === 'logo'}>
            {busy === 'logo' ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}Change logo
          </Button>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => onLogo(e.target.files?.[0])} />
        </div>
        <div className="hard-sm border-2 border-ink bg-white p-5 text-sm">
          <p className="font-bold">{shop.name}</p>
          <p className="text-ink-soft">{shop.category} • {participationLabel(shop.participation)}</p>
          <p className="mt-2 text-xs text-ink-soft">To change your shop name or category, contact the Bling Fest team.</p>
          <p className="mt-3"><span className={`wide rounded px-2 py-1 text-[10px] ${shop.is_active ? 'bg-ok text-white' : 'bg-cream-deep'}`}>{shop.is_active ? 'Live in the marketplace' : 'Not live yet'}</span></p>
          {!shop.is_active && <p className="mt-2 text-xs text-ink-soft">Add your products now. The team switches your shop live.</p>}
        </div>
      </aside>
      <form onSubmit={onSave} className="hard-sm space-y-4 border-2 border-ink bg-white p-5 sm:p-6">
        <h2 className="display text-3xl">Shop details</h2>
        <TextArea label="About your shop" name="bio" maxLength={1500} rows={5} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} hint={`${form.bio.length}/1500`} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput label="WhatsApp number" name="whatsapp" type="tel" required maxLength={20} value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} hint="Customers tap a button to message you here." />
          <TextInput label="Location" name="location" maxLength={160} value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="e.g. Ntinda, Kampala" />
        </div>
        <TextInput label="Instagram or website" name="social_link" maxLength={300} value={form.social_link} onChange={(e) => setForm({ ...form, social_link: e.target.value })} placeholder="@yourbrand or https://…" />
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
        <Button type="submit" variant="purple" disabled={busy === 'save'}>{busy === 'save' && <Loader2 className="h-4 w-4 animate-spin" />}Save shop details</Button>
      </form>
    </div>
  )
}
