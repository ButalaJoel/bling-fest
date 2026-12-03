# Security report — Bling Fest

## Update 28 Nov 2026 — stall fees, payments, vendor accounts and shops

Tested on a real PostgreSQL with the real server and a real browser (phone + laptop): apply → approve → MoMo details → pay → setup link → shop → products → live → public shop. **54/54 automated security checks pass** (3 Dec: owner-only delete with typed confirmation, checked for anonymous, reviewer and wrong-confirmation attempts), plus manual attack tests below.

| Area | What protects it | Tested |
|---|---|---|
| Fees | The server computes the fee from the days chosen and the event's fees; the browser's number is never used. | ✅ |
| Payments (SOP: verify on the server) | Only for approved applications; amount must equal the fee; MoMo transaction ID required and unique across all applications; who/when recorded; owner-only undo; every action audit-logged. No automatic gateway yet, so no webhooks to verify — when one is added, its signatures must be verified (SOP). | ✅ wrong amount refused, before-approval refused |
| Vendor accounts | Created only after payment is confirmed. One-time setup link: 256-bit random token, only its SHA-256 hash stored, single use (race-safe), expires in 72 h, older links die when a new one is made. The token sits after `#`, so it is never sent to a server or written to logs, and the page removes it from the address bar. | ✅ reuse refused, made-up token refused |
| Vendor sessions | Separate httpOnly SameSite=Strict cookie (`__Host-bf_vendor`) with an account-kind claim; vendor tokens are refused by the team dashboard and vice versa; password change signs out other devices; same lockout (5 tries / 15 min) as the team. | ✅ vendor token in admin cookie refused |
| Shop isolation | Every shop/product query includes the signed-in vendor's id. | ✅ vendor B can't edit/delete vendor A's product (404) |
| Shop images | JPG/PNG/WebP only, real type checked from bytes, 5 MB, 4 per product; public Cloudinary images served resized/compressed. | ✅ fake image refused |
| Public data | Products appear only when the vendor published them, the team hasn't hidden them and the shop is live. No contact emails or internal fields in public responses. | ✅ |
| Status lookup | Needs reference **and** email; one generic "not found"; rate-limited (20 / 15 min); MoMo details only for approved, unpaid applicants. | ✅ |
| Team invites | Owner-only Team page. Invited members get an unusable random password until they open their one-time link (hashed, 72 h, single use); can only be invited as admin or reviewer; the owner can't switch themself off; a role change or switch-off ends sessions immediately. | ✅ admin/reviewer can't invite, owner role refused, reuse refused |
| SEO SOP | Prerendered public pages, canonical, OG/Twitter 1200×630, JSON-LD, sitemap with live shops, robots.txt blocking admin/shop/sign-in, noindex app shell, real 404s, trailing-slash redirect. | ✅ |

---

# Earlier report — Render + Express version

Standing SOP applied. 18 Nov 2026. Tested on a real PostgreSQL with the real server and a real browser:
**full applicant → reviewer → admin → public flow passes, and 30/30 automated attack tests pass** (27 passed + 1 blocked by Render's firewall on the live site, 18 Nov) (`server/scripts/security-test.ts`), plus manual checks for lockout, session revocation and the audit log.

## Access
| SOP item | Status | How / tested |
|---|---|---|
| Proper authentication | ✅ | Email + password, server-side. Same error for wrong email or password; a dummy hash is checked when the email doesn't exist so timing doesn't reveal accounts. |
| Hash every password | ✅ | bcrypt, cost 12 (DB constraint rejects anything that isn't a bcrypt hash). 10+ characters; obvious passwords refused. |
| Lock down admin routes | ✅ | Every `/api/admin/*` route requires a valid session; account re-checked on every request. Tested: anonymous → 401, forged tokens (wrong secret, `alg: none`) → 401, signed-out visitor sent to sign-in. |
| Role-based access | ✅ | owner / admin / reviewer. Tested: reviewer can't approve, reject or publish (403). |
| Secure session cookies | ✅ **(was ⚠️ in the Supabase version)** | JWT in an **httpOnly, Secure, SameSite=Strict `__Host-` cookie**, 8 h. Page JavaScript can't read it. Website and API share one origin, so no cross-site cookie settings are needed. |
| Session revocation | ✅ | Password change, role change or disabling an account invalidates every existing session immediately (tested). |
| Brute-force protection | ✅ | 10 sign-in attempts / 15 min per connection; account locks 15 min after 5 wrong passwords (tested). Failures go to the audit log. |
| Password reset links expire | n/a now | No emailed reset links exist (no email service yet). The owner resets passwords from the Render Shell (`npm run admin -- password`). If email reset is added later: single-use tokens, stored hashed, 30-minute expiry. |

## Secrets
| SOP item | Status | How |
|---|---|---|
| Keys out of the code | ✅ | All secrets are server-side environment variables. The website has **no** keys at all. `server/.env` git-ignored. |
| Review env variables | ✅ | Every setting is read with stray spaces and quotes removed (a pasted space once broke Cloudinary uploads). |
| Env variables in use | ✅ | `DATABASE_URL`, `JWT_SECRET` (generated by Render), 3 Cloudinary values. Server refuses to start in production with a short secret, no Cloudinary, or a leftover `ADMIN_PASSWORD`. |
| Scan for leaked secrets | ✅ | Repo history (2 commits) and build output scanned: no keys. The old Supabase setup was never connected, so no Supabase keys ever existed. |
| Revoke exposed keys | n/a | Nothing exposed. |

## Data
| SOP item | Status | How |
|---|---|---|
| Secure the database | ✅ | Render Postgres with **no internet access** (`ipAllowList: []`). Only the web service connects. CHECK constraints on every column as a second line of defence. |
| Parameterised queries | ✅ | Every query uses `$1, $2…` placeholders. Tested: `' or 1=1; drop table…` in search returns 0 rows; `%` is matched literally. |
| Validate every form on the server | ✅ | Every field re-checked on the server (types, lengths, allowed values, email/phone/URL). Tested: status sent by an applicant is ignored (always `pending`); `javascript:` links, unknown categories, missing consent and over-long text rejected. |
| Restrict upload types and sizes | ✅ | JPG/PNG/WebP only, **real type checked from the file's bytes**, 5 MB each, max 6. Tested: fake JPEG with code inside, SVG, 5 MB+ file and 7 files all rejected. Photos are private Cloudinary assets; admins see them via links that expire after 5 minutes. |
| Verify prices/payments on the server | n/a | No payments in v1. |

## Web
| SOP item | Status | How |
|---|---|---|
| HTTPS | ✅ | Render provides HTTPS; HSTS (2 years, preload) + `upgrade-insecure-requests`. |
| XSS | ✅ | React escapes output; no raw HTML rendering; links pass an http(s)-only check and open with `noopener noreferrer`. CSP `script-src 'self'`. Control characters stripped from input. |
| CSRF | ✅ | SameSite=Strict cookie **plus** a required custom header **plus** Origin check on every change. Tested: missing header → 403, foreign Origin → 403, even when signed in. |
| Restrict CORS | ✅ | CORS is not enabled at all: same origin only. |
| Security headers | ✅ | CSP, HSTS, X-Frame-Options DENY, frame-ancestors none, nosniff, Referrer-Policy, Permissions-Policy, CORP/COOP; `X-Powered-By` removed (tested). |
| Rate limiting | ✅ | Applications: 10/hour per connection, 3/day per email, 40/10 min site-wide. Sign-in, admin writes and public reads limited too (tested). |
| Bot protection | ✅ ready / ⏳ keys | Cloudflare Turnstile on the vendor form, verified on the server, fails closed. Off until both keys are set. Tested: missing/fake token refused; CSP opens only for Cloudflare's CAPTCHA when it's on. |

## Before launch
| SOP item | Status | Notes |
|---|---|---|
| Debug off in production | ✅ | `NODE_ENV=production`; no stack traces or source maps sent to browsers. |
| Vulnerable dependencies | ✅ | `npm audit`: **0** in the server, **0** in the website's production packages. (Dev-only Vite file-watcher advisory remains, as before: never shipped.) |
| Remove unused packages | ✅ | Supabase removed from the website; Prisma not used. |
| Check for exposed files | ✅ | Only `dist/` is served; dotfiles denied; `.env` and `.uploads/` git-ignored. |
| Log and monitor suspicious activity | ✅ | Append-only `audit_log` (database refuses edits/deletes — tested): sign-ins, failed sign-ins, lockouts, every decision and content change, application floods. |
| Test every protection | ✅ local / ⏳ live | Re-run `npm run test:security` against the live Render address after the first deploy. |

## Remaining recommendations
- Switch on the CAPTCHA (README → Bot protection) before heavy promotion.
- Rate limits are kept in memory: fine for one Render instance; move them to the database or Redis if you scale to several.
- Cloudinary "authenticated" photos: download links expire after 5 minutes, but anyone with the Cloudinary account login can see them — protect that account with 2FA.
