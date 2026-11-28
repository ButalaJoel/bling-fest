import { Router } from "express";
import { query } from "../lib/db.js";
import { limitPublicReads } from "../middleware/rateLimits.js";
import { captcha } from "../lib/captcha.js";
import { currentEvent } from "../lib/fees.js";
import { BUSINESS_CATEGORIES } from "../lib/constants.js";

// Public reads. Only safe columns are selected — never contact_email or anything internal.
const router = Router();
router.use(limitPublicReads);

const VENDOR_COLS = "v.id, v.slug, v.name, v.participation, v.category, v.location, v.bio, v.whatsapp, v.social_link, v.is_featured, v.logo_url";
// A product is public only if its shop is live, the vendor published it and the team hasn't hidden it.
const PUBLIC_PRODUCT = "p.is_published and not p.hidden_by_admin and v.is_active";
const PHOTOS = `coalesce((select json_agg(ph.url order by ph.position) from product_photos ph where ph.product_id = p.id), '[]')`;

// Public settings the website needs (the CAPTCHA site key is public by design).
router.get("/config", (_req, res) => {
  res.json({ success: true, data: { turnstileSiteKey: captcha.enabled ? captcha.siteKey : null } });
});

router.get("/vendors", async (_req, res) => {
  const { rows } = await query(
    `select ${VENDOR_COLS}, (select count(*)::int from products p where p.vendor_id = v.id and ${PUBLIC_PRODUCT}) as product_count
       from vendors v where v.is_active order by v.is_featured desc, v.name`);
  res.json({ success: true, data: rows });
});

router.get("/vendors/:slug", async (req, res) => {
  const slug = String(req.params.slug).slice(0, 140);
  const { rows } = await query(`select ${VENDOR_COLS} from vendors v where v.slug = $1 and v.is_active`, [slug]);
  if (!rows[0]) return void res.status(404).json({ success: false, message: "Vendor not found." });
  const { rows: products } = await query(
    `select p.id, p.title, p.description, p.category, p.price_ugx, ${PHOTOS} as photos
       from products p join vendors v on v.id = p.vendor_id where p.vendor_id = $1 and ${PUBLIC_PRODUCT}
      order by p.sort_order, p.created_at desc`, [rows[0].id]);
  res.json({ success: true, data: { ...rows[0], products } });
});

// Marketplace search: products from live shops. Search text is matched literally.
router.get("/products", async (req, res) => {
  const params: unknown[] = [];
  const where = [PUBLIC_PRODUCT];
  const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 80) : "";
  const cat = typeof req.query.category === "string" ? req.query.category : "";
  const page = Math.max(0, Math.min(1000, Number(req.query.page) || 0));
  if (q) {
    params.push(`%${q.replace(/[\\%_]/g, (m) => "\\" + m)}%`);
    where.push(`(p.title ilike $${params.length} or p.description ilike $${params.length} or v.name ilike $${params.length})`);
  }
  if ((BUSINESS_CATEGORIES as readonly string[]).includes(cat)) { params.push(cat); where.push(`p.category = $${params.length}`); }
  const { rows } = await query(
    `select p.id, p.title, p.category, p.price_ugx, ${PHOTOS} as photos, v.name as vendor, v.slug as vendor_slug, v.whatsapp
       from products p join vendors v on v.id = p.vendor_id where ${where.join(" and ")}
      order by v.is_featured desc, p.created_at desc limit 48 offset ${page * 48}`, params);
  res.json({ success: true, data: rows });
});

// Homepage / pillar-page sliders. Per section: up to 10 live shops (Featured first, then the
// earliest to join), up to 2 published products each, only products that have a photo.
router.get("/showcase", async (_req, res) => {
  const { rows } = await query<{ grp: string; id: string; title: string; price_ugx: number | null; photo: string; vendor: string; vendor_slug: string; is_featured: boolean }>(
    `with shops as (
       select v.id, v.slug, v.name, v.is_featured, v.created_at,
              case v.participation when 'art_exhibition' then 'art' when 'fashion_runway' then 'runway' else 'market' end as grp
         from vendors v
        where v.is_active
          and exists (select 1 from products p join product_photos ph on ph.product_id = p.id
                       where p.vendor_id = v.id and p.is_published and not p.hidden_by_admin)
     ), ranked as (
       select s.*, row_number() over (partition by s.grp order by s.is_featured desc, s.created_at, s.id) as shop_rank from shops s
     )
     select r.grp, p.id, p.title, p.price_ugx, p.photo, r.name as vendor, r.slug as vendor_slug, r.is_featured
       from ranked r
       cross join lateral (
         select p.id, p.title, p.price_ugx, p.created_at,
                (select ph.url from product_photos ph where ph.product_id = p.id order by ph.position limit 1) as photo
           from products p
          where p.vendor_id = r.id and p.is_published and not p.hidden_by_admin
            and exists (select 1 from product_photos ph where ph.product_id = p.id)
          order by p.sort_order, p.created_at desc
          limit 2
       ) p
      where r.shop_rank <= 10
      order by r.grp, r.shop_rank, p.created_at desc`);
  const out: Record<"art" | "runway" | "market", Omit<(typeof rows)[number], "grp">[]> = { art: [], runway: [], market: [] };
  for (const { grp, ...item } of rows) out[grp as keyof typeof out].push(item);
  res.set("Cache-Control", "public, max-age=60");
  res.json({ success: true, data: out });
});

// The current edition with its stall fees (shown on the vendor form and events page).
router.get("/event/current", async (_req, res) => {
  res.json({ success: true, data: await currentEvent() });
});

router.get("/events", async (_req, res) => {
  const { rows } = await query(
    `select id, slug, title, theme, to_char(starts_on, 'YYYY-MM-DD') as starts_on, to_char(ends_on, 'YYYY-MM-DD') as ends_on,
            city, venue, summary, fee_one_day_ugx, fee_two_days_ugx from events where is_published order by starts_on`);
  res.json({ success: true, data: rows });
});

router.get("/announcements", async (_req, res) => {
  const { rows } = await query(
    "select id, title, body, published_at from announcements where is_published order by published_at desc limit 20");
  res.json({ success: true, data: rows });
});

export default router;
