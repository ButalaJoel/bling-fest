// One place for the facts the whole site repeats. Change them here, not in pages.

export const SITE = {
  name: 'BLING FEST',
  theme: 'CANVAS ALIVE',
  pillars: 'ART EXHIBITION • RUNWAY • MARKET',
  tagline: ['Discover', 'Connect', 'Create', 'Sell'],
  city: 'Kampala, Uganda',
  venue: 'BushPig Hostel and Bar' as string | null,
  // Venue partner: the venue is provided in exchange for promotion on the site.
  venuePartner: {
    name: 'BushPig Hostel and Bar',
    // Fill these in when confirmed. Empty = the button is hidden (never a guessed address).
    website: '' as string,
    instagram: '' as string,
    mapsUrl: '' as string,
  },
  dates: { label: '19–20 December 2026', start: '2026-12-19', end: '2026-12-20' },
  // Doors open at 10am both days (Kampala time, EAT, UTC+3). No closing time confirmed yet.
  opensAt: '10am',
  startsAt: '2026-12-19T10:00:00+03:00',
  countdownTarget: '2026-12-19T10:00:00+03:00',
  // Stall fees (the server is the authority and reads them from the event; these are display defaults).
  fees: { oneDay: 30000, bothDays: 60000 },
  instagram: '',
  whatsapp: '',
} as const

export type NavItem = { label: string; to: string }

export const NAV: NavItem[] = [
  { label: 'Home', to: '/' },
  { label: 'Explore', to: '/explore' },
  { label: 'Art Exhibition', to: '/art' },
  { label: 'Fashion Runway', to: '/runway' },
  { label: 'Marketplace', to: '/marketplace' },
  { label: 'Community', to: '/community' },
  { label: 'Events', to: '/events' },
]

export const PARTICIPATION = [
  { value: 'art_exhibition', label: 'Art Exhibition' },
  { value: 'fashion_runway', label: 'Fashion Runway' },
  { value: 'creative_market', label: 'Creative Market' },
  { value: 'jewellery_accessories', label: 'Jewellery & Accessories' },
  { value: 'beauty_makeup', label: 'Beauty & Makeup' },
  { value: 'other_sme', label: 'Other Small Business / SME' },
] as const

export type Participation = (typeof PARTICIPATION)[number]['value']

export const participationLabel = (v: string) =>
  PARTICIPATION.find((p) => p.value === v)?.label ?? v

export const BUSINESS_CATEGORIES = [
  'Painting & Visual Art',
  'Photography',
  'Illustration & Portraits',
  'Fashion & Apparel',
  'Streetwear',
  'Jewellery & Accessories',
  'Makeup & Beauty',
  'Perfume & Fragrance',
  'Skincare & Cosmetics',
  'Wigs & Hair',
  'Art & Craft / Handmade',
  'Food & Beverage',
  'Gifts',
  'Online Shop',
  'Other',
] as const

export const STATUSES = [
  { value: 'pending', label: 'Pending' },
  { value: 'under_review', label: 'Under Review' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
] as const

export type AppStatus = (typeof STATUSES)[number]['value']
export const statusLabel = (v: string) => STATUSES.find((s) => s.value === v)?.label ?? v

export const DAY_OPTIONS = [
  { value: 'day1', label: 'Saturday 19 Dec', short: 'Day 1' },
  { value: 'day2', label: 'Sunday 20 Dec', short: 'Day 2' },
  { value: 'both', label: 'Both days', short: 'Both days' },
] as const
export type DayOption = (typeof DAY_OPTIONS)[number]['value']
export const dayLabel = (v: string | null | undefined) => DAY_OPTIONS.find((d) => d.value === v)?.label ?? '—'

export const ugx = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `UGX ${n.toLocaleString('en-US')}`)

// Shown in the sponsors strip at the bottom of every page. Add a url when you have one.
export const SPONSORS: { name: string; note?: string; url?: string }[] = [
  { name: 'NovaWorks', note: 'Digital & growth studio' },
  { name: 'BushPig Hostel and Bar', note: 'Venue partner' },
  { name: 'Peacock Paints', note: 'Acrylic Art Paint' },
  { name: 'Gadgets City' },
]
