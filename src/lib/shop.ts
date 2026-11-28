import { api } from './api'

export type ShopProfile = { id: string; slug: string; name: string; participation: string; category: string; location: string | null; bio: string | null; whatsapp: string | null; social_link: string | null; logo_url: string | null; is_active: boolean }
export type ShopPhoto = { id: string; url: string }
export type ShopProduct = { id: string; title: string; description: string | null; category: string; price_ugx: number | null; is_published: boolean; hidden_by_admin: boolean; created_at: string; photos: ShopPhoto[] }

export const checkSetupToken = (token: string) => api<{ email: string; shop: string; purpose: 'setup' | 'reset' }>('/vendor/setup/check', { method: 'POST', body: { token } })
export const completeSetup = (token: string, password: string) => api('/vendor/setup', { method: 'POST', body: { token, password } })

export const getShop = () => api<ShopProfile>('/vendor/shop')
export const saveShop = (p: { bio: string; location: string; whatsapp: string; social_link: string }) => api('/vendor/shop', { method: 'PATCH', body: p })
export function uploadLogo(file: File) {
  const form = new FormData()
  form.set('logo', file)
  return api<{ logo_url: string }>('/vendor/shop/logo', { method: 'POST', form })
}

export const listMyProducts = () => api<ShopProduct[]>('/vendor/products')

export type ProductDraft = { title: string; description: string; category: string; price_ugx: string; is_published: boolean }
export function saveProduct(draft: ProductDraft, newPhotos: File[], removePhotoIds: string[], id?: string) {
  const form = new FormData()
  form.set('title', draft.title.trim())
  form.set('description', draft.description.trim())
  form.set('category', draft.category)
  form.set('price_ugx', draft.price_ugx.trim())
  form.set('is_published', String(draft.is_published))
  if (removePhotoIds.length) form.set('remove_photo_ids', JSON.stringify(removePhotoIds))
  for (const f of newPhotos) form.append('photos', f)
  return id
    ? api(`/vendor/products/${encodeURIComponent(id)}`, { method: 'PATCH', form })
    : api<{ id: string }>('/vendor/products', { method: 'POST', form })
}
export const deleteProduct = (id: string) => api(`/vendor/products/${encodeURIComponent(id)}`, { method: 'DELETE' })
export const changeVendorPassword = (current: string, next: string) => api('/vendor/password', { method: 'POST', body: { current, next } })
