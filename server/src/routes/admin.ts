import { Router, type Response } from "express";
import { query, tx } from "../lib/db.js";
import { audit } from "../lib/audit.js";
import { PARTICIPATION, SETTING_KEYS, STATUSES } from "../lib/constants.js";
import { getSettings, setSetting } from "../lib/settings.js";
import { hashToken, newToken, SETUP_LINK_HOURS } from "../lib/tokens.js";
import { env } from "../lib/env.js";
import { deleteCloudinaryPhotos, deletePublicImages, readLocalPhoto, signedPhotoUrl } from "../lib/storage.js";
import { createSlug, isUuid, readBool, readDate, readEmail, readOneOf, readText, ValidationError } from "../lib/validation.js";
import bcrypt from "bcryptjs";
import { requireAuth, requireRole, type AuthedRequest } from "../middleware/auth.js";
import { limitAdminWrites } from "../middleware/rateLimits.js";

// Every route below needs a signed-in team member. Changes need owner/admin.
const router = Router();
router.use(requireAuth);
const canManage = requireRole("owner", "admin");

function bad(res: Response, e: unknown) {
  if (e instanceof ValidationError) return void res.status(400).json({ success: false, message: e.message, field: e.field });
  throw e;
}
const notFound = (res: Response) => void res.status(404).json({ success: false, message: "Not found." });

// Overview -------------------------------------------------------------------------------
router.get("/stats", async (_req, res) => {
  const [total, byStatus, byPart] = await Promise.all([
    query<{ n: number }>("select count(*)::int as n from applications"),
    query<{ status: string; n: number }>("select status, count(*)::int as n from applications group by status"),
    query<{ participation: string; n: number }>("select participation, count(*)::int as n from applications group by participation"),
  ]);
  res.json({
    success: true,
    data: {
      total: total.rows[0].n,
      by_status: Object.fromEntries(byStatus.rows.map((r) => [r.status, r.n])),
      by_participation: Object.fromEntries(byPart.rows.map((r) => [r.participation, r.n])),
    },
  });
});

// Applications ---------------------------------------------------------------------------
const PAGE = 25;

router.get("/applications", async (req, res) => {
  const params: unknown[] = [];
  const where: string[] = [];
  const status = typeof req.query.status === "string" ? req.query.status : "";
  const part = typeof req.query.participation === "string" ? req.query.participation : "";
  const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 80) : "";
  const page = Math.max(0, Math.min(10_000, Number(req.query.page) || 0));
  if ((STATUSES as readonly string[]).includes(status)) { params.push(status); where.push(`status = $${params.length}`); }
  if ((PARTICIPATION as readonly string[]).includes(part)) { params.push(part); where.push(`participation = $${params.length}`); }
  if (q) {
    // Escape LIKE wildcards so the search text is matched literally.
    params.push(`%${q.replace(/[\\%_]/g, (m) => "\\" + m)}%`);
    const p = `$${params.length}`;
    where.push(`(brand_name ilike ${p} or full_name ilike ${p} or email ilike ${p} or phone ilike ${p} or reference ilike ${p})`);
  }
  const w = where.length ? `where ${where.join(" and ")}` : "";
  const [rows, count] = await Promise.all([
    query(`select id, reference, brand_name, full_name, email, phone, participation, business_category, status, created_at
           from applications ${w} order by created_at desc limit ${PAGE} offset ${page * PAGE}`, params),
    query<{ n: number }>(`select count(*)::int as n from applications ${w}`, params),
  ]);
  res.json({ success: true, data: { rows: rows.rows, count: count.rows[0].n, pageSize: PAGE } });
});

router.get("/applications/:id", async (req, res) => {
  if (!isUuid(req.params.id)) return notFound(res);
  const { rows } = await query("select * from applications where id = $1", [req.params.id]);
  if (!rows[0]) return notFound(res);
  const [photos, notes] = await Promise.all([
    query("select id from application_photos where application_id = $1 order by position", [req.params.id]),
    query("select id, author_email, body, created_at from application_notes where application_id = $1 order by created_at", [req.params.id]),
  ]);
  const { rows: shop } = await query(
    `select v.id as vendor_id, v.slug, v.is_active as vendor_live, a.id as account_id, (a.password_hash is not null) as account_ready,
            (select max(t.expires_at) from account_tokens t where t.account_id = a.id and t.used_at is null and t.expires_at > now()) as link_expires_at
       from vendors v left join vendor_accounts a on a.vendor_id = v.id where v.application_id = $1`, [req.params.id]);
  res.json({ success: true, data: { ...rows[0], photos: photos.rows.map((p) => `/api/admin/photos/${p.id}`), notes: notes.rows, shop: shop[0] ?? null } });
});

router.patch("/applications/:id/status", limitAdminWrites, canManage, async (req: AuthedRequest, res) => {
  if (!isUuid(req.params.id)) return notFound(res);
  let status;
  try { status = readOneOf(req.body?.status, "status", "Status", STATUSES); } catch (e) { return bad(res, e); }
  const id = req.params.id as string;
  const result = await tx(async (c) => {
    const { rows } = await c.query("select * from applications where id = $1 for update", [id]);
    const app = rows[0];
    if (!app) return null;
    if (app.status === status) return { app, changed: false, vendorCreated: false };
    const { rows: [updated] } = await c.query(
      "update applications set status = $2, reviewed_by = $3, reviewed_at = now() where id = $1 returning *", [id, status, req.admin!.email]);
    let vendorCreated = false;
    if (status === "approved") {
      const { rows: existing } = await c.query("select 1 from vendors where application_id = $1", [id]);
      if (!existing.length) {
        const base = createSlug(app.brand_name) || "vendor";
        let slug = base;
        for (let n = 2; (await c.query("select 1 from vendors where slug = $1", [slug])).rows.length; n++) slug = `${base}-${n}`;
        await c.query(
          `insert into vendors (application_id, slug, name, participation, category, location, bio, whatsapp, social_link, contact_email)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [id, slug, app.brand_name, app.participation, app.business_category, app.location, app.description, app.phone, app.social_link, app.email]);
        vendorCreated = true;
      }
    }
    return { app: updated, changed: true, vendorCreated, from: app.status };
  });
  if (!result) return notFound(res);
  if (result.changed) {
    await audit(req.admin!.email, "application.status", "application", id, { from: result.from, to: status, reference: result.app.reference }, req.ip);
  }
  res.json({ success: true, data: { status, vendorCreated: result.vendorCreated } });
});

router.post("/applications/:id/notes", limitAdminWrites, async (req: AuthedRequest, res) => {
  if (!isUuid(req.params.id)) return notFound(res);
  let body;
  try { body = readText(req.body?.body, "body", "Note", { required: true, max: 2000 })!; } catch (e) { return bad(res, e); }
  const { rows } = await query("select 1 from applications where id = $1", [req.params.id]);
  if (!rows[0]) return notFound(res);
  await query("insert into application_notes (application_id, author_email, body) values ($1, $2, $3)", [req.params.id, req.admin!.email, body]);
  res.status(201).json({ success: true });
});

// Private photos: admins only, through a short-lived link. Never cached by the browser.
router.get("/photos/:id", async (req, res) => {
  if (!isUuid(req.params.id)) return notFound(res);
  const { rows } = await query<{ storage: string; storage_key: string; mime_type: string }>(
    "select storage, storage_key, mime_type from application_photos where id = $1", [req.params.id]);
  const p = rows[0];
  if (!p) return notFound(res);
  res.set("Cache-Control", "private, no-store");
  if (p.storage === "cloudinary") return void res.redirect(302, signedPhotoUrl(p.storage_key, p.mime_type));
  try {
    const buf = await readLocalPhoto(p.storage_key);
    res.type(p.mime_type).set("Content-Disposition", "inline").send(buf);
  } catch { notFound(res); }
});

// Vendors --------------------------------------------------------------------------------
router.get("/vendors", async (_req, res) => {
  const { rows } = await query(
    `select v.id, v.slug, v.name, v.participation, v.category, v.location, v.whatsapp, v.contact_email, v.is_active, v.is_featured, v.created_at,
            app.payment_status, app.id as application_id, (acc.password_hash is not null) as account_ready,
            (select count(*)::int from products p where p.vendor_id = v.id) as product_count
       from vendors v left join applications app on app.id = v.application_id left join vendor_accounts acc on acc.vendor_id = v.id
      order by v.created_at desc`);
  res.json({ success: true, data: rows });
});

router.patch("/vendors/:id", limitAdminWrites, canManage, async (req: AuthedRequest, res) => {
  if (!isUuid(req.params.id)) return notFound(res);
  const sets: string[] = [];
  const params: unknown[] = [req.params.id];
  try {
    for (const [key, col] of [["is_active", "is_active"], ["is_featured", "is_featured"]] as const) {
      if (req.body?.[key] !== undefined) { params.push(readBool(req.body[key], key)); sets.push(`${col} = $${params.length}`); }
    }
  } catch (e) { return bad(res, e); }
  if (!sets.length) return void res.status(400).json({ success: false, message: "Nothing to update." });
  const { rowCount } = await query(`update vendors set ${sets.join(", ")} where id = $1`, params);
  if (!rowCount) return notFound(res);
  await audit(req.admin!.email, "vendor.update", "vendor", req.params.id as string, req.body, req.ip);
  res.json({ success: true });
});

// Events ---------------------------------------------------------------------------------
router.get("/events", async (_req, res) => {
  const { rows } = await query(
    `select id, slug, title, theme, to_char(starts_on, 'YYYY-MM-DD') as starts_on, to_char(ends_on, 'YYYY-MM-DD') as ends_on,
            city, venue, summary, is_published, fee_one_day_ugx, fee_two_days_ugx from events order by starts_on`);
  res.json({ success: true, data: rows });
});

function readEvent(b: Record<string, unknown>) {
  const title = readText(b.title, "title", "Title", { required: true, min: 2, max: 120 })!;
  const starts = readDate(b.starts_on, "starts_on", "Start date");
  const ends = readDate(b.ends_on, "ends_on", "End date");
  if (ends < starts) throw new ValidationError("The end date cannot be before the start.", "ends_on");
  return {
    title, starts, ends,
    theme: readText(b.theme, "theme", "Theme", { max: 160 }),
    city: readText(b.city, "city", "City", { required: true, min: 2, max: 120 })!,
    venue: readText(b.venue, "venue", "Venue", { max: 160 }),
    summary: readText(b.summary, "summary", "Summary", { max: 2000 }),
    published: readBool(b.is_published ?? false, "is_published"),
    fee1: readFee(b.fee_one_day_ugx, "fee_one_day_ugx", 30000),
    fee2: readFee(b.fee_two_days_ugx, "fee_two_days_ugx", 60000),
  };
}

function readFee(v: unknown, field: string, fallback: number) {
  if (v === undefined || v === null || v === "") return fallback;
  const n = Number(String(v).replace(/[\s,]/g, ""));
  if (!Number.isInteger(n) || n < 0 || n > 10_000_000) throw new ValidationError("Fees must be whole shillings.", field);
  return n;
}

router.post("/events", limitAdminWrites, canManage, async (req: AuthedRequest, res) => {
  let e; try { e = readEvent(req.body ?? {}); } catch (err) { return bad(res, err); }
  let slug = createSlug(`${e.title}-${e.starts}`) || "event";
  for (let n = 2; (await query("select 1 from events where slug = $1", [slug])).rows.length; n++) slug = `${createSlug(`${e.title}-${e.starts}`)}-${n}`;
  const { rows } = await query(
    `insert into events (slug, title, theme, starts_on, ends_on, city, venue, summary, is_published, fee_one_day_ugx, fee_two_days_ugx)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`, [slug, e.title, e.theme, e.starts, e.ends, e.city, e.venue, e.summary, e.published, e.fee1, e.fee2]);
  await audit(req.admin!.email, "event.create", "event", rows[0].id, { title: e.title }, req.ip);
  res.status(201).json({ success: true });
});

router.patch("/events/:id", limitAdminWrites, canManage, async (req: AuthedRequest, res) => {
  if (!isUuid(req.params.id)) return notFound(res);
  let e; try { e = readEvent(req.body ?? {}); } catch (err) { return bad(res, err); }
  const { rowCount } = await query(
    `update events set title=$2, theme=$3, starts_on=$4, ends_on=$5, city=$6, venue=$7, summary=$8, is_published=$9,
                       fee_one_day_ugx=$10, fee_two_days_ugx=$11 where id = $1`,
    [req.params.id, e.title, e.theme, e.starts, e.ends, e.city, e.venue, e.summary, e.published, e.fee1, e.fee2]);
  if (!rowCount) return notFound(res);
  await audit(req.admin!.email, "event.update", "event", req.params.id as string, { title: e.title }, req.ip);
  res.json({ success: true });
});

// Announcements --------------------------------------------------------------------------
router.get("/announcements", async (_req, res) => {
  const { rows } = await query("select id, title, body, is_published, published_at from announcements order by published_at desc");
  res.json({ success: true, data: rows });
});

function readAnnouncement(b: Record<string, unknown>) {
  return {
    title: readText(b.title, "title", "Title", { required: true, min: 2, max: 160 })!,
    body: readText(b.body, "body", "Message", { required: true, max: 4000 })!,
    published: readBool(b.is_published ?? false, "is_published"),
  };
}

router.post("/announcements", limitAdminWrites, canManage, async (req: AuthedRequest, res) => {
  let a; try { a = readAnnouncement(req.body ?? {}); } catch (e) { return bad(res, e); }
  const { rows } = await query("insert into announcements (title, body, is_published) values ($1,$2,$3) returning id", [a.title, a.body, a.published]);
  await audit(req.admin!.email, "announcement.create", "announcement", rows[0].id, { title: a.title }, req.ip);
  res.status(201).json({ success: true });
});

router.patch("/announcements/:id", limitAdminWrites, canManage, async (req: AuthedRequest, res) => {
  if (!isUuid(req.params.id)) return notFound(res);
  let a; try { a = readAnnouncement(req.body ?? {}); } catch (e) { return bad(res, e); }
  const { rowCount } = await query("update announcements set title=$2, body=$3, is_published=$4 where id = $1", [req.params.id, a.title, a.body, a.published]);
  if (!rowCount) return notFound(res);
  await audit(req.admin!.email, "announcement.update", "announcement", req.params.id as string, { title: a.title }, req.ip);
  res.json({ success: true });
});

router.delete("/announcements/:id", limitAdminWrites, canManage, async (req: AuthedRequest, res) => {
  if (!isUuid(req.params.id)) return notFound(res);
  const { rowCount } = await query("delete from announcements where id = $1", [req.params.id]);
  if (!rowCount) return notFound(res);
  await audit(req.admin!.email, "announcement.delete", "announcement", req.params.id as string, undefined, req.ip);
  res.json({ success: true });
});

// Payments (Mobile Money, confirmed by the team) ---------------------------------------------
router.post("/applications/:id/payment", limitAdminWrites, canManage, async (req: AuthedRequest, res) => {
  if (!isUuid(req.params.id)) return notFound(res);
  let ref: string;
  const amount = Number(String(req.body?.amount_ugx ?? "").replace(/[\s,]/g, ""));
  try {
    ref = readText(req.body?.payment_ref, "payment_ref", "Mobile Money transaction ID", { required: true, min: 4, max: 80 })!;
    if (!/^[A-Za-z0-9.\-_ /]+$/.test(ref)) throw new ValidationError("Use the transaction ID exactly as it appears in the Mobile Money message.", "payment_ref");
    if (!Number.isInteger(amount) || amount < 0 || amount > 10_000_000) throw new ValidationError("Enter the amount in shillings.", "amount_ugx");
  } catch (e) { return bad(res, e); }
  const { rows } = await query<{ status: string; payment_status: string; fee_ugx: number | null; reference: string }>(
    "select status, payment_status, fee_ugx, reference from applications where id = $1", [req.params.id]);
  const app = rows[0];
  if (!app) return notFound(res);
  if (app.status !== "approved") return void res.status(400).json({ success: false, message: "Approve the application before recording a payment." });
  if (app.payment_status === "paid") return void res.status(400).json({ success: false, message: "This payment is already recorded." });
  // Verify the amount on the server against the fee for the days they chose.
  if (app.fee_ugx !== null && amount !== app.fee_ugx) {
    return void res.status(400).json({ success: false, field: "amount_ugx", message: `The stall fee for this application is UGX ${app.fee_ugx.toLocaleString("en-US")}. Check the amount received.` });
  }
  try {
    await query(
      `update applications set payment_status = 'paid', paid_amount_ugx = $2, payment_ref = $3, paid_at = now(), paid_confirmed_by = $4
        where id = $1 and payment_status = 'unpaid'`, [req.params.id, amount, ref, req.admin!.email]);
  } catch (e) {
    if ((e as { code?: string }).code === "23505") return void res.status(400).json({ success: false, field: "payment_ref", message: "That transaction ID is already recorded for another application." });
    throw e;
  }
  await audit(req.admin!.email, "payment.recorded", "application", req.params.id as string, { amount, ref, reference: app.reference }, req.ip);
  res.json({ success: true });
});

// Permanently delete an application (test entries, spam). Owner only. The owner must type the
// application's reference to confirm. Also removes the vendor shop created from it (account,
// products, photos) and the stored images. A summary is kept in the append-only audit log.
router.delete("/applications/:id", limitAdminWrites, requireRole("owner"), async (req: AuthedRequest, res) => {
  if (!isUuid(req.params.id)) return notFound(res);
  const confirm = typeof req.body?.confirm === "string" ? req.body.confirm.trim().toUpperCase() : "";
  const result = await tx(async (c) => {
    const { rows } = await c.query<{ id: string; reference: string; brand_name: string; email: string; status: string; payment_status: string; paid_amount_ugx: number | null; payment_ref: string | null }>(
      "select id, reference, brand_name, email, status, payment_status, paid_amount_ugx, payment_ref from applications where id = $1 for update", [req.params.id]);
    const app = rows[0];
    if (!app) return null;
    if (confirm !== app.reference) return { mismatch: true as const };
    const photos = await c.query<{ storage: string; storage_key: string }>("select storage, storage_key from application_photos where application_id = $1", [app.id]);
    const vendor = await c.query<{ id: string; slug: string; logo_key: string | null }>("select id, slug, logo_key from vendors where application_id = $1", [app.id]);
    const shopImages: { storage: string; key: string }[] = [];
    let products = 0;
    if (vendor.rows[0]) {
      const v = vendor.rows[0];
      const pp = await c.query<{ storage: string; storage_key: string }>(
        "select ph.storage, ph.storage_key from product_photos ph join products p on p.id = ph.product_id where p.vendor_id = $1", [v.id]);
      shopImages.push(...pp.rows.map((r) => ({ storage: r.storage, key: r.storage_key })));
      if (v.logo_key) { const [storage, ...rest] = v.logo_key.split(":"); shopImages.push({ storage, key: rest.join(":") }); }
      products = Number((await c.query("select count(*) from products where vendor_id = $1", [v.id])).rows[0].count);
      await c.query("delete from vendors where id = $1", [v.id]); // cascades: account, links, products, product photos
    }
    await c.query("delete from applications where id = $1", [app.id]); // cascades: photos, notes
    return { app, vendor: vendor.rows[0]?.slug ?? null, products, privateKeys: photos.rows.filter((p) => p.storage === "cloudinary").map((p) => p.storage_key), shopImages };
  });
  if (!result) return notFound(res);
  if ("mismatch" in result) return void res.status(400).json({ success: false, message: "Type the application reference exactly to confirm.", field: "confirm" });
  await deleteCloudinaryPhotos(result.privateKeys);
  await deletePublicImages(result.shopImages);
  const { app } = result;
  await audit(req.admin!.email, "application.deleted", "application", app.id,
    { reference: app.reference, brand: app.brand_name, email: app.email, status: app.status, payment: app.payment_status, paid: app.paid_amount_ugx, ref: app.payment_ref, vendor: result.vendor, products: result.products }, req.ip);
  res.json({ success: true });
});

// Undo a wrongly recorded payment. Owner only; kept in the audit log.
router.delete("/applications/:id/payment", limitAdminWrites, requireRole("owner"), async (req: AuthedRequest, res) => {
  if (!isUuid(req.params.id)) return notFound(res);
  const { rows } = await query<{ payment_ref: string; paid_amount_ugx: number }>(
    `update applications a set payment_status = 'unpaid', paid_amount_ugx = null, payment_ref = null, paid_at = null, paid_confirmed_by = null
       from (select id, payment_ref, paid_amount_ugx from applications where id = $1 and payment_status = 'paid') old
      where a.id = old.id returning old.payment_ref, old.paid_amount_ugx`, [req.params.id]);
  if (!rows[0]) return notFound(res);
  await audit(req.admin!.email, "payment.undone", "application", req.params.id as string, { was: rows[0] }, req.ip);
  res.json({ success: true });
});

// Shop login: only after payment is confirmed. Returns a one-time link to send to the vendor.
router.post("/applications/:id/shop-link", limitAdminWrites, canManage, async (req: AuthedRequest, res) => {
  if (!isUuid(req.params.id)) return notFound(res);
  const { rows } = await query<{ email: string; status: string; payment_status: string; vendor_id: string | null; full_name: string; brand_name: string; phone: string }>(
    `select a.email, a.status, a.payment_status, v.id as vendor_id, a.full_name, a.brand_name, a.phone
       from applications a left join vendors v on v.application_id = a.id where a.id = $1`, [req.params.id]);
  const app = rows[0];
  if (!app) return notFound(res);
  if (app.status !== "approved" || app.payment_status !== "paid" || !app.vendor_id) {
    return void res.status(400).json({ success: false, message: "Shop logins are created only after the application is approved and payment is confirmed." });
  }
  const { rows: isAdmin } = await query("select 1 from admins where email = $1", [app.email]);
  if (isAdmin.length) return void res.status(400).json({ success: false, message: "That email belongs to a team account. Use a different email for the shop." });

  const token = newToken();
  const result = await tx(async (c) => {
    let { rows: acc } = await c.query<{ id: string; password_hash: string | null; vendor_id: string }>(
      "select id, password_hash, vendor_id from vendor_accounts where vendor_id = $1 or email = $2", [app.vendor_id, app.email]);
    if (acc.length && acc.some((a) => a.vendor_id !== app.vendor_id)) return { error: "That email is already used by another shop." };
    if (!acc.length) {
      acc = (await c.query("insert into vendor_accounts (vendor_id, email, created_by) values ($1, $2, $3) returning id, password_hash, vendor_id",
        [app.vendor_id, app.email, req.admin!.email])).rows;
    }
    const account = acc[0];
    // Any older unused link stops working when a new one is made.
    await c.query("update account_tokens set used_at = now() where account_id = $1 and used_at is null", [account.id]);
    const purpose = account.password_hash ? "reset" : "setup";
    const { rows: t } = await c.query<{ expires_at: string }>(
      `insert into account_tokens (account_id, token_hash, purpose, expires_at, created_by)
       values ($1, $2, $3, now() + ($4 || ' hours')::interval, $5) returning expires_at`,
      [account.id, hashToken(token), purpose, String(SETUP_LINK_HOURS), req.admin!.email]);
    return { accountId: account.id, purpose, expires_at: t[0].expires_at };
  });
  if ("error" in result) return void res.status(400).json({ success: false, message: result.error });
  const site = env("SITE_URL") ?? `${req.protocol}://${req.get("host")}`;
  await audit(req.admin!.email, `shop_link.${result.purpose}`, "vendor_account", result.accountId, undefined, req.ip);
  res.json({ success: true, data: { link: `${site.replace(/\/$/, "")}/shop/setup#${token}`, purpose: result.purpose, expires_at: result.expires_at, phone: app.phone, name: app.full_name, brand: app.brand_name } });
});

// Settings (Mobile Money details shown to approved applicants) --------------------------------
router.get("/settings", async (_req, res) => {
  res.json({ success: true, data: await getSettings() });
});

router.put("/settings", limitAdminWrites, canManage, async (req: AuthedRequest, res) => {
  try {
    const b = req.body ?? {};
    const vals: Record<string, string> = {};
    for (const k of SETTING_KEYS) {
      if (b[k] === undefined) continue;
      const max = k === "payment_note" ? 500 : 80;
      vals[k] = readText(b[k], k, k.replace(/_/g, " "), { max }) ?? "";
    }
    for (const k of ["momo_mtn_number", "momo_airtel_number"] as const) {
      if (vals[k] && !/^\+?[0-9 ]{9,16}$/.test(vals[k])) throw new ValidationError("Enter a valid phone number.", k);
    }
    for (const [k, v] of Object.entries(vals)) await setSetting(k as (typeof SETTING_KEYS)[number], v, req.admin!.email);
    await audit(req.admin!.email, "settings.update", "settings", null, { keys: Object.keys(vals) }, req.ip);
    res.json({ success: true });
  } catch (e) { bad(res, e); }
});

// Product moderation ------------------------------------------------------------------------
router.get("/products", async (_req, res) => {
  const { rows } = await query(
    `select p.id, p.title, p.category, p.price_ugx, p.is_published, p.hidden_by_admin, p.created_at, v.name as vendor, v.slug as vendor_slug,
            (select url from product_photos ph where ph.product_id = p.id order by position limit 1) as photo
       from products p join vendors v on v.id = p.vendor_id order by p.created_at desc limit 500`);
  res.json({ success: true, data: rows });
});

router.patch("/products/:id", limitAdminWrites, canManage, async (req: AuthedRequest, res) => {
  if (!isUuid(req.params.id)) return notFound(res);
  let hidden; try { hidden = readBool(req.body?.hidden_by_admin, "hidden_by_admin"); } catch (e) { return bad(res, e); }
  const { rowCount } = await query("update products set hidden_by_admin = $2 where id = $1", [req.params.id, hidden]);
  if (!rowCount) return notFound(res);
  await audit(req.admin!.email, hidden ? "product.hidden" : "product.unhidden", "product", req.params.id as string, undefined, req.ip);
  res.json({ success: true });
});

// Team (owner only): invite, new link, change role, disable ------------------------------------
const ownerOnly = requireRole("owner");

router.get("/team", ownerOnly, async (_req, res) => {
  const { rows } = await query(
    `select a.id, a.name, a.email, a.role, a.is_active, a.password_set, a.last_login_at, a.created_at,
            (select max(t.expires_at) from admin_tokens t where t.admin_id = a.id and t.used_at is null and t.expires_at > now()) as link_expires_at
       from admins a order by a.created_at`);
  res.json({ success: true, data: rows });
});

async function teamLink(adminId: string, purpose: "setup" | "reset", by: string, req: AuthedRequest) {
  const token = newToken();
  await tx(async (c) => {
    await c.query("update admin_tokens set used_at = now() where admin_id = $1 and used_at is null", [adminId]);
    await c.query(
      `insert into admin_tokens (admin_id, token_hash, purpose, expires_at, created_by)
       values ($1, $2, $3, now() + ($4 || ' hours')::interval, $5)`, [adminId, hashToken(token), purpose, String(SETUP_LINK_HOURS), by]);
  });
  const site = env("SITE_URL") ?? `${req.protocol}://${req.get("host")}`;
  return `${site.replace(/\/$/, "")}/team/setup#${token}`;
}

router.post("/team", limitAdminWrites, ownerOnly, async (req: AuthedRequest, res) => {
  let name, email, role;
  try {
    name = readText(req.body?.name, "name", "Name", { required: true, min: 2, max: 120 })!;
    email = readEmail(req.body?.email);
    role = readOneOf(req.body?.role, "role", "Role", ["admin", "reviewer"] as const);
  } catch (e) { return bad(res, e); }
  const { rows: clash } = await query("select 1 from vendor_accounts where email = $1 union select 1 from admins where email = $1", [email]);
  if (clash.length) return void res.status(400).json({ success: false, field: "email", message: "That email already has an account." });
  // Unusable random password until they open their link and choose one.
  const placeholder = await bcrypt.hash(newToken(), 10);
  const { rows } = await query<{ id: string }>(
    "insert into admins (name, email, password_hash, role, password_set) values ($1, $2, $3, $4, false) returning id", [name, email, placeholder, role]);
  const link = await teamLink(rows[0].id, "setup", req.admin!.email, req);
  await audit(req.admin!.email, "team.invite", "admin", rows[0].id, { email, role }, req.ip);
  res.status(201).json({ success: true, data: { link, name, email, role } });
});

router.post("/team/:id/link", limitAdminWrites, ownerOnly, async (req: AuthedRequest, res) => {
  if (!isUuid(req.params.id)) return notFound(res);
  const { rows } = await query<{ id: string; name: string; email: string; password_set: boolean; is_active: boolean }>(
    "select id, name, email, password_set, is_active from admins where id = $1", [req.params.id]);
  const a = rows[0];
  if (!a) return notFound(res);
  if (!a.is_active) return void res.status(400).json({ success: false, message: "Turn this account back on first." });
  const link = await teamLink(a.id, a.password_set ? "reset" : "setup", req.admin!.email, req);
  await audit(req.admin!.email, "team.link", "admin", a.id, undefined, req.ip);
  res.json({ success: true, data: { link, name: a.name, email: a.email } });
});

router.patch("/team/:id", limitAdminWrites, ownerOnly, async (req: AuthedRequest, res) => {
  if (!isUuid(req.params.id)) return notFound(res);
  if (req.params.id === req.admin!.id) return void res.status(400).json({ success: false, message: "You can't change your own role or switch yourself off." });
  const sets: string[] = [];
  const params: unknown[] = [req.params.id];
  try {
    if (req.body?.role !== undefined) { params.push(readOneOf(req.body.role, "role", "Role", ["admin", "reviewer"] as const)); sets.push(`role = $${params.length}`); }
    if (req.body?.is_active !== undefined) { params.push(readBool(req.body.is_active, "is_active")); sets.push(`is_active = $${params.length}`); }
  } catch (e) { return bad(res, e); }
  if (!sets.length) return void res.status(400).json({ success: false, message: "Nothing to update." });
  // Role changes and switching off end their current sessions immediately. Owners can't be changed here.
  const { rowCount } = await query(`update admins set ${sets.join(", ")}, token_version = token_version + 1 where id = $1 and role <> 'owner'`, params);
  if (!rowCount) return void res.status(400).json({ success: false, message: "Owner accounts can't be changed here." });
  await audit(req.admin!.email, "team.update", "admin", req.params.id as string, req.body, req.ip);
  res.json({ success: true });
});

export default router;
