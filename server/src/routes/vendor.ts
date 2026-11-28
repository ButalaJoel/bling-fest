import { Router, type Response } from "express";
import bcrypt from "bcryptjs";
import { query, tx } from "../lib/db.js";
import { audit } from "../lib/audit.js";
import { BUSINESS_CATEGORIES, PRODUCT } from "../lib/constants.js";
import { deletePublicImages, savePublicImage, storageMode } from "../lib/storage.js";
import { hashToken, looksLikeToken } from "../lib/tokens.js";
import { assertRealImages, imageUpload } from "../lib/uploads.js";
import { isUuid, readBool, readOneOf, readPhone, readText, readUrl, ValidationError } from "../lib/validation.js";
import { clearVendorSession, requireVendor, setVendorSession, type VendorRequest } from "../middleware/auth.js";
import { limitTokenUse, limitVendorWrites } from "../middleware/rateLimits.js";
import { BCRYPT_COST, checkPasswordStrength } from "./auth.js";

// Vendor shop API. Every query below that touches a shop or product includes
// "vendor_id = <the signed-in vendor>" in its WHERE clause: a vendor can only ever see or
// change their own shop, even if they guess another product's id.

const router = Router();
const productUpload = imageUpload(PRODUCT.maxPhotos);
const logoUpload = imageUpload(1, "logo");

function fail(res: Response, e: unknown) {
  if (e instanceof ValidationError) return void res.status(e.status).json({ success: false, message: e.message, field: e.field });
  throw e;
}
const notFound = (res: Response) => void res.status(404).json({ success: false, message: "Not found." });

// --- One-time setup / reset link -------------------------------------------------------------
async function findToken(token: string) {
  const { rows } = await query<{ id: string; account_id: string; purpose: string; email: string; shop: string }>(
    `select t.id, t.account_id, t.purpose, a.email, v.name as shop
       from account_tokens t join vendor_accounts a on a.id = t.account_id join vendors v on v.id = a.vendor_id
      where t.token_hash = $1 and t.used_at is null and t.expires_at > now() and a.is_active`, [hashToken(token)]);
  return rows[0];
}

router.post("/setup/check", limitTokenUse, async (req, res) => {
  const token = req.body?.token;
  const t = looksLikeToken(token) ? await findToken(token) : undefined;
  if (!t) return void res.status(400).json({ success: false, message: "This link is invalid, already used or expired. Ask the Bling Fest team for a new one." });
  res.json({ success: true, data: { email: t.email, shop: t.shop, purpose: t.purpose } });
});

router.post("/setup", limitTokenUse, async (req, res) => {
  const token = req.body?.token;
  let password: string;
  try { password = checkPasswordStrength(req.body?.password); } catch (e) { return fail(res, e); }
  const t = looksLikeToken(token) ? await findToken(token) : undefined;
  if (!t) return void res.status(400).json({ success: false, message: "This link is invalid, already used or expired. Ask the Bling Fest team for a new one." });
  const hash = await bcrypt.hash(password, BCRYPT_COST);
  const version = await tx(async (c) => {
    // Mark used first; if two requests race, only one can claim the token.
    const claimed = await c.query("update account_tokens set used_at = now() where id = $1 and used_at is null", [t.id]);
    if (!claimed.rowCount) return null;
    const { rows } = await c.query<{ token_version: number }>(
      `update vendor_accounts set password_hash = $2, token_version = token_version + 1, failed_logins = 0, locked_until = null, last_login_at = now()
        where id = $1 returning token_version`, [t.account_id, hash]);
    return rows[0].token_version;
  });
  if (version === null) return void res.status(400).json({ success: false, message: "This link has already been used." });
  await audit(t.email, t.purpose === "setup" ? "vendor.setup" : "vendor.password_reset", "vendor_account", t.account_id, undefined, req.ip);
  setVendorSession(res, t.account_id, version);
  res.json({ success: true });
});

// --- Everything below needs a signed-in vendor ------------------------------------------------
router.use(requireVendor);

router.get("/me", (req: VendorRequest, res) => {
  res.json({ success: true, vendor: req.vendor });
});

router.post("/logout", (_req, res) => {
  clearVendorSession(res);
  res.json({ success: true });
});

router.post("/password", limitTokenUse, async (req: VendorRequest, res) => {
  try {
    const next = checkPasswordStrength(req.body?.next);
    const { rows } = await query<{ password_hash: string }>("select password_hash from vendor_accounts where id = $1", [req.vendor!.accountId]);
    if (!rows[0]?.password_hash || !(await bcrypt.compare(String(req.body?.current ?? ""), rows[0].password_hash))) {
      return void res.status(400).json({ success: false, message: "Your current password is incorrect." });
    }
    const { rows: upd } = await query<{ token_version: number }>(
      "update vendor_accounts set password_hash = $2, token_version = token_version + 1 where id = $1 returning token_version",
      [req.vendor!.accountId, await bcrypt.hash(next, BCRYPT_COST)]);
    await audit(req.vendor!.email, "vendor.password_changed", "vendor_account", req.vendor!.accountId, undefined, req.ip);
    setVendorSession(res, req.vendor!.accountId, upd[0].token_version);
    res.json({ success: true });
  } catch (e) { fail(res, e); }
});

// --- Shop profile -----------------------------------------------------------------------------
router.get("/shop", async (req: VendorRequest, res) => {
  const { rows } = await query(
    `select id, slug, name, participation, category, location, bio, whatsapp, social_link, logo_url, is_active
       from vendors where id = $1`, [req.vendor!.vendorId]);
  res.json({ success: true, data: rows[0] });
});

router.patch("/shop", limitVendorWrites, async (req: VendorRequest, res) => {
  try {
    const b = req.body ?? {};
    const bio = readText(b.bio, "bio", "About your shop", { max: 1500 });
    const location = readText(b.location, "location", "Location", { max: 160 });
    const whatsapp = readPhone(b.whatsapp, "whatsapp");
    const social = readUrl(b.social_link, "social_link");
    await query("update vendors set bio = $2, location = $3, whatsapp = $4, social_link = $5 where id = $1",
      [req.vendor!.vendorId, bio, location, whatsapp, social]);
    await audit(req.vendor!.email, "shop.update", "vendor", req.vendor!.vendorId, undefined, req.ip);
    res.json({ success: true });
  } catch (e) { fail(res, e); }
});

router.post("/shop/logo", limitVendorWrites, logoUpload.single("logo"), async (req: VendorRequest, res) => {
  try {
    if (!req.file) throw new ValidationError("Choose an image.", "logo");
    assertRealImages([req.file], "logo");
    if (storageMode === "none") return void res.status(503).json({ success: false, message: "Image uploads are temporarily unavailable." });
    const saved = await savePublicImage(`shops/${req.vendor!.vendorId}`, req.file.buffer, req.file.mimetype);
    const { rows } = await query<{ logo_key: string | null }>("select logo_key from vendors where id = $1", [req.vendor!.vendorId]);
    await query("update vendors set logo_url = $2, logo_key = $3 where id = $1", [req.vendor!.vendorId, saved.url, `${saved.storage}:${saved.key}`]);
    if (rows[0]?.logo_key) {
      const [storage, ...rest] = rows[0].logo_key.split(":");
      await deletePublicImages([{ storage, key: rest.join(":") }]);
    }
    res.json({ success: true, data: { logo_url: saved.url } });
  } catch (e) { fail(res, e); }
});

// --- Products ---------------------------------------------------------------------------------
type ProductInput = { title: string; description: string | null; category: string; price: number | null; published: boolean };

function readProduct(b: Record<string, unknown>): ProductInput {
  const priceRaw = typeof b.price_ugx === "string" ? b.price_ugx.replace(/[\s,]/g, "") : b.price_ugx;
  let price: number | null = null;
  if (priceRaw !== undefined && priceRaw !== null && priceRaw !== "") {
    const n = Number(priceRaw);
    if (!Number.isInteger(n) || n < 0 || n > 100_000_000) throw new ValidationError("Price must be a whole number of shillings (or leave it empty for “price on request”).", "price_ugx");
    price = n;
  }
  return {
    title: readText(b.title, "title", "Product name", { required: true, min: 2, max: 120 })!,
    description: readText(b.description, "description", "Description", { max: 1000 }),
    category: readOneOf(b.category, "category", "Category", BUSINESS_CATEGORIES),
    price,
    published: b.is_published === undefined ? true : readBool(b.is_published, "is_published"),
  };
}

const PRODUCT_SELECT = `
  select p.id, p.title, p.description, p.category, p.price_ugx, p.is_published, p.hidden_by_admin, p.created_at,
         coalesce((select json_agg(json_build_object('id', ph.id, 'url', ph.url) order by ph.position)
                     from product_photos ph where ph.product_id = p.id), '[]') as photos
    from products p`;

router.get("/products", async (req: VendorRequest, res) => {
  const { rows } = await query(`${PRODUCT_SELECT} where p.vendor_id = $1 order by p.sort_order, p.created_at desc`, [req.vendor!.vendorId]);
  res.json({ success: true, data: rows });
});

async function storePhotos(vendorId: string, productId: string, files: Express.Multer.File[], startAt: number) {
  const saved: { storage: string; key: string }[] = [];
  try {
    for (const [i, f] of files.entries()) {
      const s = await savePublicImage(`shops/${vendorId}`, f.buffer, f.mimetype);
      saved.push(s);
      await query("insert into product_photos (product_id, storage, storage_key, url, position) values ($1,$2,$3,$4,$5)",
        [productId, s.storage, s.key, s.url, startAt + i]);
    }
  } catch (e) {
    await deletePublicImages(saved);
    throw e;
  }
}

router.post("/products", limitVendorWrites, productUpload.array("photos", PRODUCT.maxPhotos), async (req: VendorRequest, res) => {
  try {
    const p = readProduct(req.body ?? {});
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    assertRealImages(files);
    if (files.length && storageMode === "none") return void res.status(503).json({ success: false, message: "Image uploads are temporarily unavailable." });
    const { rows: [{ n }] } = await query<{ n: number }>("select count(*)::int as n from products where vendor_id = $1", [req.vendor!.vendorId]);
    if (n >= PRODUCT.maxPerVendor) throw new ValidationError(`A shop can list up to ${PRODUCT.maxPerVendor} products.`, "title");
    const { rows } = await query<{ id: string }>(
      `insert into products (vendor_id, title, description, category, price_ugx, is_published) values ($1,$2,$3,$4,$5,$6) returning id`,
      [req.vendor!.vendorId, p.title, p.description, p.category, p.price, p.published]);
    try { await storePhotos(req.vendor!.vendorId, rows[0].id, files, 0); }
    catch (e) { await query("delete from products where id = $1", [rows[0].id]); throw e; }
    await audit(req.vendor!.email, "product.create", "product", rows[0].id, { title: p.title }, req.ip);
    res.status(201).json({ success: true, data: { id: rows[0].id } });
  } catch (e) { fail(res, e); }
});

router.patch("/products/:id", limitVendorWrites, productUpload.array("photos", PRODUCT.maxPhotos), async (req: VendorRequest, res) => {
  if (!isUuid(req.params.id)) return notFound(res);
  try {
    const p = readProduct(req.body ?? {});
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    assertRealImages(files);
    let remove: string[] = [];
    if (typeof req.body?.remove_photo_ids === "string" && req.body.remove_photo_ids) {
      try { remove = JSON.parse(req.body.remove_photo_ids); } catch { remove = []; }
      if (!Array.isArray(remove) || remove.length > PRODUCT.maxPhotos || !remove.every(isUuid)) throw new ValidationError("Invalid photo selection.", "photos");
    }
    const id = req.params.id as string;
    const { rowCount } = await query(
      `update products set title=$3, description=$4, category=$5, price_ugx=$6, is_published=$7 where id = $1 and vendor_id = $2`,
      [id, req.vendor!.vendorId, p.title, p.description, p.category, p.price, p.published]);
    if (!rowCount) return notFound(res);

    // Check the photo count before changing anything.
    const { rows: existing } = await query<{ id: string }>("select id from product_photos where product_id = $1", [id]);
    const removing = existing.filter((e) => remove.includes(e.id)).length;
    if (existing.length - removing + files.length > PRODUCT.maxPhotos) throw new ValidationError(`Up to ${PRODUCT.maxPhotos} photos per product.`, "photos");

    // Remove chosen photos (only this product's), then renumber and add new ones.
    if (remove.length) {
      const { rows: gone } = await query<{ storage: string; storage_key: string }>(
        "delete from product_photos where product_id = $1 and id = any($2) returning storage, storage_key", [id, remove]);
      await deletePublicImages(gone.map((g) => ({ storage: g.storage, key: g.storage_key })));
    }
    // Close the gaps in ascending order: each photo only ever moves down into a free slot.
    const { rows: keep } = await query<{ id: string }>("select id from product_photos where product_id = $1 order by position", [id]);
    await tx(async (c) => {
      for (const [i, k] of keep.entries()) await c.query("update product_photos set position = $2 where id = $1", [k.id, i]);
    });
    if (files.length && storageMode === "none") return void res.status(503).json({ success: false, message: "Image uploads are temporarily unavailable." });
    await storePhotos(req.vendor!.vendorId, id, files, keep.length);
    await audit(req.vendor!.email, "product.update", "product", id, { title: p.title }, req.ip);
    res.json({ success: true });
  } catch (e) { fail(res, e); }
});

router.delete("/products/:id", limitVendorWrites, async (req: VendorRequest, res) => {
  if (!isUuid(req.params.id)) return notFound(res);
  const { rows: photos } = await query<{ storage: string; storage_key: string }>(
    `select ph.storage, ph.storage_key from product_photos ph join products p on p.id = ph.product_id where p.id = $1 and p.vendor_id = $2`,
    [req.params.id, req.vendor!.vendorId]);
  const { rowCount } = await query("delete from products where id = $1 and vendor_id = $2", [req.params.id, req.vendor!.vendorId]);
  if (!rowCount) return notFound(res);
  await deletePublicImages(photos.map((p) => ({ storage: p.storage, key: p.storage_key })));
  await audit(req.vendor!.email, "product.delete", "product", req.params.id as string, undefined, req.ip);
  res.json({ success: true });
});

export default router;
