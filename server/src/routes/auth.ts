import { Router } from "express";
import bcrypt from "bcryptjs";
import { query, tx } from "../lib/db.js";
import { hashToken, looksLikeToken } from "../lib/tokens.js";
import { audit } from "../lib/audit.js";
import { readEmail, ValidationError } from "../lib/validation.js";
import { limitLogin, limitTokenUse } from "../middleware/rateLimits.js";
import { clearSession, clearVendorSession, requireAuth, setSession, setVendorSession, type AuthedRequest } from "../middleware/auth.js";

// Login flow ported from vana-power-mart/server/src/routes/auth.ts, with:
// httpOnly cookie sessions, account lockout after repeated failures, and audit of failures.

const router = Router();
const MAX_FAILS = 5;
const LOCK_MINUTES = 15;
// Compared against when the email doesn't exist, so response time doesn't reveal valid emails.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password-bling-fest", 12);

export const BCRYPT_COST = 12;

export function checkPasswordStrength(pw: unknown): string {
  if (typeof pw !== "string" || pw.length < 10) throw new ValidationError("Use at least 10 characters.", "password");
  if (pw.length > 128) throw new ValidationError("Use at most 128 characters.", "password");
  if (/^(.)\1+$/.test(pw) || /^(password|1234567890|qwertyuiop)/i.test(pw)) throw new ValidationError("That password is too easy to guess.", "password");
  return pw;
}

type Account = { id: string; password_hash: string | null; is_active: boolean; token_version: number; failed_logins: number; locked_until: Date | null; password_set?: boolean };

// One sign-in form for the team and for vendors. Team accounts are checked first.
router.post("/login", limitLogin, async (req, res) => {
  const fail = () => res.status(401).json({ success: false, message: "Email or password is incorrect." });
  let email: string;
  try { email = readEmail(req.body?.email); } catch { return void fail(); }
  const password = typeof req.body?.password === "string" ? req.body.password.slice(0, 128) : "";

  const cols = "id, password_hash, is_active, token_version, failed_logins, locked_until";
  let kind: "admin" | "vendor" = "admin";
  let a: Account | undefined = (await query<Account>(`select ${cols}, password_set from admins where email = $1`, [email])).rows[0];
  if (!a) {
    a = (await query<Account>(`select ${cols} from vendor_accounts where email = $1`, [email])).rows[0];
    kind = "vendor";
  }
  const table = kind === "admin" ? "admins" : "vendor_accounts";

  if (a?.locked_until && a.locked_until > new Date()) {
    await audit(email, "auth.login_locked", kind, a.id, undefined, req.ip);
    return void res.status(429).json({ success: false, message: `Too many failed attempts. Try again in ${LOCK_MINUTES} minutes.` });
  }

  // A vendor who hasn't finished setup has no password yet: compare against the dummy hash anyway.
  const ok = await bcrypt.compare(password, a?.password_hash ?? DUMMY_HASH);
  if (!a || !a.password_hash || a.password_set === false || !ok || !a.is_active) {
    if (a) {
      const fails = a.failed_logins + 1;
      await query(`update ${table} set failed_logins = $2, locked_until = $3 where id = $1`,
        [a.id, fails >= MAX_FAILS ? 0 : fails, fails >= MAX_FAILS ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null]);
    }
    await audit(email, "auth.login_failed", kind, a?.id ?? null, undefined, req.ip);
    return void fail();
  }

  await query(`update ${table} set failed_logins = 0, locked_until = null, last_login_at = now() where id = $1`, [a.id]);
  await audit(email, "auth.login", kind, a.id, undefined, req.ip);
  if (kind === "admin") setSession(res, a.id, a.token_version);
  else setVendorSession(res, a.id, a.token_version);
  res.json({ success: true, kind });
});

router.post("/logout", (_req, res) => {
  clearSession(res);
  clearVendorSession(res);
  res.json({ success: true });
});

router.get("/me", requireAuth, (req: AuthedRequest, res) => {
  res.json({ success: true, admin: req.admin });
});

// Change own password. Signs out every other session (token version bump).
router.post("/password", limitLogin, requireAuth, async (req: AuthedRequest, res) => {
  try {
    const current = typeof req.body?.current === "string" ? req.body.current : "";
    const next = checkPasswordStrength(req.body?.next);
    const { rows } = await query<{ password_hash: string; token_version: number }>("select password_hash, token_version from admins where id = $1", [req.admin!.id]);
    if (!rows[0] || !(await bcrypt.compare(current, rows[0].password_hash))) {
      return void res.status(400).json({ success: false, message: "Your current password is incorrect." });
    }
    const hash = await bcrypt.hash(next, BCRYPT_COST);
    const { rows: upd } = await query<{ token_version: number }>(
      "update admins set password_hash = $2, token_version = token_version + 1 where id = $1 returning token_version", [req.admin!.id, hash]);
    await audit(req.admin!.email, "auth.password_changed", "admin", req.admin!.id, undefined, req.ip);
    setSession(res, req.admin!.id, upd[0].token_version);
    res.json({ success: true });
  } catch (e) {
    if (e instanceof ValidationError) return void res.status(400).json({ success: false, message: e.message });
    throw e;
  }
});

// Team invite / reset links (created by the owner on the Team page) ----------------------------
async function findTeamToken(token: string) {
  const { rows } = await query<{ id: string; admin_id: string; purpose: string; email: string; name: string; role: string }>(
    `select t.id, t.admin_id, t.purpose, a.email, a.name, a.role from admin_tokens t join admins a on a.id = t.admin_id
      where t.token_hash = $1 and t.used_at is null and t.expires_at > now() and a.is_active`, [hashToken(token)]);
  return rows[0];
}
const badLink = (res: import("express").Response) =>
  void res.status(400).json({ success: false, message: "This link is invalid, already used or expired. Ask the owner for a new one." });

router.post("/team-setup/check", limitTokenUse, async (req, res) => {
  const t = looksLikeToken(req.body?.token) ? await findTeamToken(req.body.token) : undefined;
  if (!t) return badLink(res);
  res.json({ success: true, data: { email: t.email, name: t.name, role: t.role, purpose: t.purpose } });
});

router.post("/team-setup", limitTokenUse, async (req, res) => {
  let password: string;
  try { password = checkPasswordStrength(req.body?.password); } catch (e) {
    if (e instanceof ValidationError) return void res.status(400).json({ success: false, message: e.message });
    throw e;
  }
  const t = looksLikeToken(req.body?.token) ? await findTeamToken(req.body.token) : undefined;
  if (!t) return badLink(res);
  const hash = await bcrypt.hash(password, BCRYPT_COST);
  const version = await tx(async (c) => {
    const claimed = await c.query("update admin_tokens set used_at = now() where id = $1 and used_at is null", [t.id]);
    if (!claimed.rowCount) return null;
    const { rows } = await c.query<{ token_version: number }>(
      `update admins set password_hash = $2, password_set = true, token_version = token_version + 1, failed_logins = 0, locked_until = null, last_login_at = now()
        where id = $1 returning token_version`, [t.admin_id, hash]);
    return rows[0].token_version;
  });
  if (version === null) return badLink(res);
  await audit(t.email, t.purpose === "setup" ? "team.setup" : "team.password_reset", "admin", t.admin_id, undefined, req.ip);
  setSession(res, t.admin_id, version);
  res.json({ success: true });
});

export default router;
