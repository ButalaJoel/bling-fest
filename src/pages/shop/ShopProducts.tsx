import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { EyeOff, ImagePlus, Loader2, Pencil, Plus, Trash2, X } from 'lucide-react'
import Button from '../../components/ui/Button'
import Notice from '../../components/ui/Notice'
import { Select, TextArea, TextInput } from '../../components/forms/Field'
import { BUSINESS_CATEGORIES, ugx } from '../../config/site'
import { deleteProduct, listMyProducts, saveProduct, type ProductDraft, type ShopProduct } from '../../lib/shop'
import { usePageTitle } from '../../lib/usePageTitle'

const MAX_PHOTOS = 4
const EMPTY: ProductDraft = { title: '', description: '', category: '', price_ugx: '', is_published: true }

export default function ShopProducts() {
  usePageTitle('My products')
  const [items, setItems] = useState<ShopProduct[] | null>(null)
  const [editing, setEditing] = useState<ShopProduct | 'new' | null>(null)
  const [msg, setMsg] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null)
  const load = useCallback(() => listMyProducts().then(setItems).catch((e) => setMsg({ tone: 'bad', text: (e as Error).message })), [])
  useEffect(() => { load() }, [load])

  async function onDelete(p: ShopProduct) {
    if (!window.confirm(`Delete "${p.title}"? This can't be undone.`)) return
    try { await deleteProduct(p.id); setMsg({ tone: 'ok', text: 'Product deleted.' }); load() } catch (e) { setMsg({ tone: 'bad', text: (e as Error).message }) }
  }

  if (editing) {
    return <ProductEditor product={editing === 'new' ? null : editing}
      onDone={(text) => { setEditing(null); if (text) setMsg({ tone: 'ok', text }); load() }} />
  }

  return (
    <>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="display text-4xl">Products</h2>
          <p className="text-sm text-ink-soft">{items ? `${items.length} of 60` : ''}</p>
        </div>
        <Button onClick={() => { setMsg(null); setEditing('new') }}><Plus className="h-4 w-4" />Add product</Button>
      </div>
      {msg && <div className="mb-4"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
      {!items ? <p className="text-ink-soft">Loading…</p> : items.length === 0 ? (
        <div className="border-2 border-dashed border-ink bg-white p-10 text-center">
          <p className="display text-3xl">Your shop is empty</p>
          <p className="mt-2 text-sm text-ink-soft">Add your first product with a clear photo and a price.</p>
          <Button className="mt-5" onClick={() => setEditing('new')}><Plus className="h-4 w-4" />Add product</Button>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {items.map((p) => (
            <li key={p.id} className="hard-sm flex flex-col border-2 border-ink bg-white">
              <div className="relative aspect-square overflow-hidden border-b-2 border-ink bg-cream">
                {p.photos[0] ? <img src={p.photos[0].url} alt="" className="absolute inset-0 h-full w-full object-cover" /> : <span className="absolute inset-0 flex items-center justify-center text-xs text-ink-soft">No photo</span>}
                {(!p.is_published || p.hidden_by_admin) && (
                  <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded bg-ink/85 px-1.5 py-0.5 text-[10px] font-bold uppercase text-cream">
                    <EyeOff className="h-3 w-3" />{p.hidden_by_admin ? 'Hidden by team' : 'Draft'}
                  </span>
                )}
              </div>
              <div className="flex flex-1 flex-col p-3">
                <p className="line-clamp-2 font-bold">{p.title}</p>
                <p className="text-sm text-purple">{p.price_ugx === null ? 'Price on request' : ugx(p.price_ugx)}</p>
                <div className="mt-auto flex gap-2 pt-3">
                  <button onClick={() => { setMsg(null); setEditing(p) }} className="inline-flex flex-1 items-center justify-center gap-1 border-2 border-ink py-2 text-xs font-bold hover:bg-cream-deep"><Pencil className="h-3.5 w-3.5" />Edit</button>
                  <button onClick={() => onDelete(p)} aria-label={`Delete ${p.title}`} className="inline-flex items-center justify-center border-2 border-ink px-3 py-2 hover:bg-bad hover:text-white"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

function ProductEditor({ product, onDone }: { product: ShopProduct | null; onDone: (msg?: string) => void }) {
  const [d, setD] = useState<ProductDraft>(() => product
    ? { title: product.title, description: product.description ?? '', category: product.category, price_ugx: product.price_ugx === null ? '' : String(product.price_ugx), is_published: product.is_published }
    : { ...EMPTY })
  const [remove, setRemove] = useState<string[]>([])
  const [files, setFiles] = useState<File[]>([])
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files])
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews])

  const kept = (product?.photos ?? []).filter((p) => !remove.includes(p.id))
  const room = MAX_PHOTOS - kept.length - files.length

  function addFiles(list: FileList | null) {
    if (!list) return
    const picked = Array.from(list)
    const bad = picked.find((f) => !['image/jpeg', 'image/png', 'image/webp'].includes(f.type) || f.size > 5 * 1024 * 1024)
    if (bad) setErr(`${bad.name}: use a JPG, PNG or WebP under 5 MB.`)
    else setErr('')
    setFiles((cur) => [...cur, ...picked.filter((f) => f !== bad)].slice(0, MAX_PHOTOS - kept.length))
    if (fileRef.current) fileRef.current.value = ''
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setErr('')
    if (d.title.trim().length < 2) return setErr('Give the product a name.')
    if (!d.category) return setErr('Choose a category.')
    if (d.price_ugx.trim() && !/^[\d,\s]+$/.test(d.price_ugx.trim())) return setErr('Price must be a number of shillings, or leave it empty for “price on request”.')
    setBusy(true)
    try {
      await saveProduct(d, files, remove, product?.id)
      onDone(product ? 'Product updated.' : 'Product added.')
    } catch (er) { setErr((er as Error).message); setBusy(false) }
  }

  return (
    <form onSubmit={onSubmit} className="hard-sm mx-auto max-w-2xl space-y-5 border-2 border-ink bg-white p-5 sm:p-6">
      <div className="flex items-center justify-between">
        <h2 className="display text-3xl">{product ? 'Edit product' : 'New product'}</h2>
        <button type="button" onClick={() => onDone()} aria-label="Close" className="p-1"><X className="h-6 w-6" /></button>
      </div>

      <div>
        <p className="mb-2 text-sm font-bold">Photos <span className="font-normal text-ink-soft">(up to {MAX_PHOTOS}; the first is the cover)</span></p>
        <div className="grid grid-cols-4 gap-2">
          {kept.map((p) => (
            <div key={p.id} className="relative aspect-square border-2 border-ink">
              <img src={p.url} alt="" className="absolute inset-0 h-full w-full object-cover" />
              <button type="button" onClick={() => setRemove((r) => [...r, p.id])} aria-label="Remove photo" className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full bg-ink text-cream"><X className="h-4 w-4" /></button>
            </div>
          ))}
          {previews.map((src, i) => (
            <div key={src} className="relative aspect-square border-2 border-dashed border-purple">
              <img src={src} alt="" className="absolute inset-0 h-full w-full object-cover" />
              <button type="button" onClick={() => setFiles((f) => f.filter((_, j) => j !== i))} aria-label="Remove new photo" className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full bg-ink text-cream"><X className="h-4 w-4" /></button>
            </div>
          ))}
          {room > 0 && (
            <button type="button" onClick={() => fileRef.current?.click()} className="flex aspect-square flex-col items-center justify-center gap-1 border-2 border-dashed border-ink text-[11px] font-bold hover:bg-cream-deep">
              <ImagePlus className="h-6 w-6 text-purple" />Add
            </button>
          )}
        </div>
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => addFiles(e.target.files)} />
      </div>

      <TextInput label="Product name" name="title" required maxLength={120} value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextInput label="Price (UGX)" name="price_ugx" inputMode="numeric" maxLength={12} placeholder="e.g. 25000" value={d.price_ugx} onChange={(e) => setD({ ...d, price_ugx: e.target.value })} hint="Leave empty for “price on request”." />
        <Select label="Category" name="category" required options={BUSINESS_CATEGORIES} placeholder="Choose a category" value={d.category} onChange={(e) => setD({ ...d, category: e.target.value })} />
      </div>
      <TextArea label="Description" name="description" maxLength={1000} rows={4} value={d.description} onChange={(e) => setD({ ...d, description: e.target.value })} hint={`${d.description.length}/1000 — sizes, colours, materials…`} />
      <label className="flex items-center gap-2 text-sm font-bold">
        <input type="checkbox" checked={d.is_published} onChange={(e) => setD({ ...d, is_published: e.target.checked })} className="h-5 w-5 accent-purple" />
        Show in my shop (untick to keep as a draft)
      </label>
      {product?.hidden_by_admin && <Notice tone="bad">The Bling Fest team has hidden this product. Contact them if you think this is a mistake.</Notice>}
      {err && <Notice tone="bad">{err}</Notice>}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="submit" variant="purple" disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}{product ? 'Save changes' : 'Add product'}</Button>
        <Button variant="outline" onClick={() => onDone()}>Cancel</Button>
      </div>
    </form>
  )
}
