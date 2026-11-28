import { Router } from "express";
import { randomUUID } from "node:crypto";
import { query, tx } from "../lib/db.js";
import { audit } from "../lib/audit.js";
import { BUSINESS_CATEGORIES, DAYS, PARTICIPATION, PHOTO } from "../lib/constants.js";
import { assertRealImages, imageUpload } from "../lib/uploads.js";
import { currentEvent, feeFor } from "../lib/fees.js";
import { getSettings } from "../lib/settings.js";
import { deleteCloudinaryPhotos, savePhoto, storageMode } from "../lib/storage.js";
import { readEmail, readOneOf, readPhone, readText, readUrl, ValidationError } from "../lib/validation.js";
import { limitApplications, limitStatusLookup } from "../middleware/rateLimits.js";
import { verifyCaptcha } from "../lib/captcha.js";

// Upload handling adapted from vana-power-mart/server/src/routes/uploads.ts (shared in lib/uploads.ts).
const upload = imageUpload(PHOTO.maxFiles);

const router = Router();

function referenceFor(id: string) {
  return id.replace(/-/g, "").slice(0, 8).toUpperCase();
}

router.post("/", limitApplications, upload.array("photos", PHOTO.maxFiles), async (req, res) => {
  const b = req.body ?? {};
  let input;
  try {
    input = {
      participation: readOneOf(b.participation, "participation", "Participation category", PARTICIPATION),
      days: readOneOf(b.days, "days", "Days option", DAYS),
      brandName: readText(b.brand_name, "brand_name", "Business or brand name", { required: true, min: 2, max: 120 })!,
      fullName: readText(b.full_name, "full_name", "Full name", { required: true, min: 2, max: 120 })!,
      email: readEmail(b.email),
      phone: readPhone(b.phone),
      location: readText(b.location, "location", "Business location", { required: true, min: 2, max: 160 })!,
      businessCategory: readOneOf(b.business_category, "business_category", "Business category", BUSINESS_CATEGORIES),
      description: readText(b.description, "description", "Description", { required: true, min: 20, max: 1500 })!,
      socialLink: readUrl(b.social_link, "social_link"),
      additionalInfo: readText(b.additional_info, "additional_info", "Additional information", { max: 1500 }),
    };
    if (b.consent !== "true") throw new ValidationError("Please confirm so we can contact you.", "consent");
  } catch (e) {
    if (e instanceof ValidationError) return void res.status(400).json({ success: false, message: e.message, field: e.field });
    throw e;
  }

  // Bot check before any photo is stored. Tokens are single-use.
  if (!(await verifyCaptcha(b["cf-turnstile-response"], req.ip))) {
    return void res.status(400).json({ success: false, field: "captcha", message: "Please complete the \"I'm human\" check and try again." });
  }

  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  try { assertRealImages(files); } catch (e) {
    if (e instanceof ValidationError) return void res.status(400).json({ success: false, field: e.field, message: e.message });
    throw e;
  }
  const ev = await currentEvent();
  if (!ev) return void res.status(503).json({ success: false, message: "Applications are closed right now." });
  const fee = feeFor(ev, input.days);
  if (files.length && storageMode === "none") {
    return void res.status(503).json({ success: false, message: "Photo uploads are temporarily unavailable. Please try again later." });
  }

  // Abuse limits on top of the per-IP limiter: 3 per email per day, 40 site-wide per 10 minutes.
  const { rows: [counts] } = await query<{ by_email: number; recent: number }>(
    `select (select count(*)::int from applications where email = $1 and created_at > now() - interval '1 day') as by_email,
            (select count(*)::int from applications where created_at > now() - interval '10 minutes') as recent`, [input.email]);
  if (counts.by_email >= 3) {
    return void res.status(429).json({ success: false, message: "You have already applied today with this email. We will be in touch." });
  }
  if (counts.recent >= 40) {
    await audit("system", "applications.flood", "application", null, { recent: counts.recent }, req.ip);
    return void res.status(429).json({ success: false, message: "We are receiving many applications right now. Please try again in a few minutes." });
  }

  const id = randomUUID();
  const reference = referenceFor(id);
  const saved: { storage: "cloudinary" | "local"; key: string; mime: string; bytes: number }[] = [];
  try {
    for (const f of files) saved.push({ ...(await savePhoto(id, f.buffer, f.mimetype)), mime: f.mimetype, bytes: f.size });
    await tx(async (c) => {
      await c.query(
        `insert into applications (id, reference, participation, brand_name, full_name, email, phone, location,
           business_category, description, social_link, additional_info, consent, days, fee_ugx)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,true,$13,$14)`,
        [id, reference, input.participation, input.brandName, input.fullName, input.email, input.phone, input.location,
         input.businessCategory, input.description, input.socialLink, input.additionalInfo, input.days, fee]);
      for (const [i, p] of saved.entries()) {
        await c.query(
          "insert into application_photos (application_id, storage, storage_key, mime_type, bytes, position) values ($1,$2,$3,$4,$5,$6)",
          [id, p.storage, p.key, p.mime, p.bytes, i]);
      }
    });
  } catch (error) {
    // Don't leave orphaned private photos behind if the database insert failed.
    await deleteCloudinaryPhotos(saved.filter((s) => s.storage === "cloudinary").map((s) => s.key));
    console.error("Application submit failed:", error);
    return void res.status(500).json({ success: false, message: "We could not send your application. Please try again." });
  }

  res.status(201).json({ success: true, reference, fee_ugx: fee, days: input.days });
});

// Applicant checks their own application: needs BOTH the reference and the email used.
// Same "not found" answer for any mismatch, so it can't be used to discover applications.
router.post("/status", limitStatusLookup, async (req, res) => {
  const ref = typeof req.body?.reference === "string" ? req.body.reference.trim().toUpperCase().replace(/^#/, "") : "";
  let email = "";
  try { email = readEmail(req.body?.email); } catch { /* treated as not found */ }
  const notFound = () => res.status(404).json({ success: false, message: "We couldn't find an application with that reference and email." });
  if (!/^[A-Z0-9]{8}$/.test(ref) || !email) return void notFound();
  const { rows } = await query<{ reference: string; brand_name: string; status: string; days: string | null; fee_ugx: number | null; payment_status: string; paid_at: string | null }>(
    `select reference, brand_name, status, days, fee_ugx, payment_status, paid_at from applications where reference = $1 and email = $2`, [ref, email]);
  const a = rows[0];
  if (!a) return void notFound();
  // Mobile Money details are only shown to approved applicants who still need to pay.
  let payTo = null;
  if (a.status === "approved" && a.payment_status === "unpaid") {
    const s = await getSettings();
    payTo = { mtn: s.momo_mtn_number || null, mtnName: s.momo_mtn_name || s.momo_account_name || null, airtel: s.momo_airtel_number || null, airtelName: s.momo_airtel_name || s.momo_account_name || null, note: s.payment_note || null };
  }
  res.json({ success: true, data: { ...a, payTo } });
});

export default router;
