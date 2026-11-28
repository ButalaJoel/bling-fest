import express from "express";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import path from "node:path";
import { existsSync } from "node:fs";
import { loadSite, shopPage, sitemap } from "./lib/pages.js";
import { fileURLToPath } from "node:url";
import { query } from "./lib/db.js";
import { csrfGuard } from "./middleware/auth.js";
import { captcha } from "./lib/captcha.js";
import { env } from "./lib/env.js";
import authRoutes from "./routes/auth.js";
import applicationRoutes from "./routes/applications.js";
import publicRoutes from "./routes/public.js";
import adminRoutes from "./routes/admin.js";
import vendorRoutes from "./routes/vendor.js";
import { localPublicDir, storageMode } from "./lib/storage.js";

// Structure ported from vana-power-mart/server/src/app.ts.
// Difference: this server ALSO serves the website, so the site and API share one origin.
// That's what lets the login cookie be SameSite=Strict, and why no CORS is enabled at all.

const TURNSTILE = "https://challenges.cloudflare.com";
const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1); // Render sits in front: use the real client IP for rate limits.

app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'self'"],
      // Cloudflare's CAPTCHA script/frame is allowed only when the CAPTCHA is switched on.
      scriptSrc: ["'self'", ...(captcha.enabled ? [TURNSTILE] : [])],
      styleSrc: ["'self'", "'unsafe-inline'"],
      fontSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "blob:", "https://res.cloudinary.com", "https://api.cloudinary.com"],
      connectSrc: ["'self'", ...(captcha.enabled ? [TURNSTILE] : [])],
      frameSrc: captcha.enabled ? [TURNSTILE] : ["'none'"],
      frameAncestors: ["'none'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      upgradeInsecureRequests: env("NODE_ENV") === "production" ? [] : null,
    },
  },
  strictTransportSecurity: { maxAge: 63_072_000, includeSubDomains: true, preload: true },
  frameguard: { action: "deny" },
  referrerPolicy: { policy: "strict-origin-when-cross-origin" },
  crossOriginResourcePolicy: { policy: "same-origin" },
}));
app.use((_req, res, next) => {
  res.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=()");
  next();
});

app.use(cookieParser());
app.use(express.json({ limit: "100kb" }));

// API ------------------------------------------------------------------------------------
app.use("/api", (_req, res, next) => { res.set("Cache-Control", "no-store"); next(); });
app.use("/api", csrfGuard);
app.get("/api/health", async (_req, res) => {
  try {
    await query("select 1");
    res.json({ success: true });
  } catch {
    res.status(503).json({ success: false });
  }
});
app.use("/api/auth", authRoutes);
app.use("/api/applications", applicationRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/vendor", vendorRoutes);
app.use("/api", publicRoutes);
app.use("/api", (_req, res) => { res.status(404).json({ success: false, message: "API route not found." }); });

// Development only: shop images saved on disk when Cloudinary isn't configured.
if (storageMode === "local") app.use("/media-uploads", express.static(localPublicDir, { index: false, dotfiles: "deny", maxAge: "1h" }));

// Website (prerendered pages + app shell) ----------------------------------------------------
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const site = await loadSite(root);
const dist = site.dist;
const APP_ONLY = /^\/(sign-in|shop(\/.*)?|admin(\/.*)?|team(\/.*)?)$/;

if (existsSync(dist)) {
  app.get("/sitemap.xml", async (_req, res) => {
    const xml = await sitemap(site);
    if (!xml) return void res.status(404).end();
    res.type("application/xml").set("Cache-Control", "public, max-age=3600").send(xml);
  });
  app.use("/assets", express.static(path.join(dist, "assets"), { immutable: true, maxAge: "1y", index: false }));
  app.use(express.static(dist, { index: false, maxAge: "1h", dotfiles: "deny", redirect: false }));

  app.get(/^(?!\/api\/).*/, async (req, res) => {
    let p = req.path;
    try { p = decodeURIComponent(p); } catch { /* keep */ }
    // One address per page: /events/ -> /events (keeps search engines from seeing duplicates).
    if (p.length > 1 && p.endsWith("/")) return void res.redirect(301, p.replace(/\/+$/, "") + (req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : ""));
    const send = (file: string, status = 200) => res.status(status).set("Cache-Control", "no-cache").sendFile(path.join(dist, file));

    if (p === "/" || p === "/index.html") return send("index.html");
    if (/^\/[a-z0-9-]+(\/[a-z0-9-]+)*$/.test(p) && existsSync(path.join(dist, p.slice(1), "index.html"))) return send(path.join(p.slice(1), "index.html"));
    if (APP_ONLY.test(p)) return send(existsSync(path.join(dist, "200.html")) ? "200.html" : "index.html");

    const shop = p.match(/^\/marketplace\/([a-z0-9-]+)$/);
    if (shop) {
      const html = await shopPage(site, shop[1]);
      if (html) return void res.status(200).set("Cache-Control", "no-cache").type("html").send(html);
    }
    // Unknown address: a real 404 status (so it's never indexed) with the site's own 404 page.
    return send(existsSync(path.join(dist, "404.html")) ? "404.html" : "index.html", 404);
  });
}

// Errors (ported from vana-power-mart): clear JSON messages, no stack traces to the browser.
app.use((error: Error & { status?: number; type?: string; code?: string }, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (error.type === "entity.parse.failed") return void res.status(400).json({ success: false, message: "Invalid request." });
  if (error.type === "entity.too.large") return void res.status(413).json({ success: false, message: "Request too large." });
  if (error.code === "LIMIT_FILE_SIZE") return void res.status(400).json({ success: false, field: "photos", message: "Each photo must be 5 MB or smaller." });
  if (error.code === "LIMIT_FILE_COUNT" || error.code === "LIMIT_UNEXPECTED_FILE") return void res.status(400).json({ success: false, field: "photos", message: "Too many photos for this form." });
  if (error.code?.startsWith("LIMIT_")) return void res.status(400).json({ success: false, message: "Request too large." });
  if (error.message === "BAD_FILE_TYPE") return void res.status(400).json({ success: false, field: "photos", message: "Photos must be JPG, PNG or WebP." });
  console.error("Unhandled error:", error);
  res.status(error.status && error.status < 500 ? error.status : 500).json({ success: false, message: "Something went wrong. Please try again." });
});

export default app;
