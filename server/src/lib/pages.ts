import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { query } from "./db.js";

// Serves the prerendered website (see scripts/prerender.mjs) and builds the <head> of vendor shop
// pages on request, using the same SEO code as the build (src/seo/routes.ts via .ssr/entry-server.js).

type Ssr = {
  headHtml: (m: unknown) => string;
  shopMeta: (v: unknown) => unknown;
  SITE: string;
};

export type Site = { dist: string; ssr: Ssr | null; template: string | null; staticSitemap: string | null };

export async function loadSite(root: string): Promise<Site> {
  const dist = path.join(root, "dist");
  const ssrFile = path.join(root, ".ssr", "entry-server.js");
  const tplFile = path.join(root, ".ssr", "template.html");
  let ssr: Ssr | null = null;
  if (existsSync(ssrFile)) {
    try { ssr = (await import(pathToFileURL(ssrFile).href)) as Ssr; } catch (e) { console.error("SEO module failed to load:", (e as Error).message); }
  }
  const smFile = path.join(dist, "sitemap.xml");
  return {
    dist,
    ssr,
    template: existsSync(tplFile) ? readFileSync(tplFile, "utf8") : null,
    staticSitemap: existsSync(smFile) ? readFileSync(smFile, "utf8") : null,
  };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Shop page: same app shell, with that shop's title, description, share image and structured data. */
export async function shopPage(site: Site, slug: string): Promise<string | null> {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 140) return null;
  const { rows } = await query<{ id: string; slug: string; name: string; category: string; bio: string | null; location: string | null; logo_url: string | null }>(
    "select id, slug, name, category, bio, location, logo_url from vendors where slug = $1 and is_active", [slug]);
  const v = rows[0];
  if (!v) return null;
  if (!site.ssr || !site.template) return null;
  const { rows: products } = await query<{ title: string; price_ugx: number | null; description: string | null; photos: string[] }>(
    `select p.title, p.price_ugx, p.description,
            coalesce((select json_agg(ph.url order by ph.position) from product_photos ph where ph.product_id = p.id), '[]') as photos
       from products p where p.vendor_id = $1 and p.is_published and not p.hidden_by_admin order by p.sort_order, p.created_at desc limit 30`, [v.id]);
  const head = site.ssr.headHtml(site.ssr.shopMeta({ ...v, products }));
  return site.template.replace(/<title>[\s\S]*?<\/title>/, "").replace("</head>", "    " + head + "\n  </head>");
}

/** Static sitemap from the build + every live vendor shop. */
export async function sitemap(site: Site): Promise<string | null> {
  if (!site.staticSitemap || !site.ssr) return site.staticSitemap;
  const { rows } = await query<{ slug: string; updated: string }>(
    `select v.slug, to_char(greatest(v.updated_at, coalesce(max(p.updated_at), v.updated_at)), 'YYYY-MM-DD') as updated
       from vendors v left join products p on p.vendor_id = v.id and p.is_published and not p.hidden_by_admin
      where v.is_active group by v.id order by v.slug`);
  const urls = rows.map((r) => `  <url><loc>${esc(site.ssr!.SITE)}/marketplace/${esc(r.slug)}</loc><lastmod>${r.updated}</lastmod></url>`).join("\n");
  return site.staticSitemap.replace("</urlset>", (urls ? urls + "\n" : "") + "</urlset>");
}
