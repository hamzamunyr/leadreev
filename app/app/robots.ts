import { headers } from "next/headers";
import type { MetadataRoute } from "next";
import { SELF_HOSTED } from "@/lib/api";

// This one Worker answers for two different hosts (see wrangler.jsonc), which need opposite
// robots rules — so this has to be dynamic (reading the request host) instead of the static
// robots.txt the file convention normally produces.
//
// app.leadreev.com is the authenticated app, not a public marketing site, and the /pricing,
// /signup, /login routes served here are functional duplicates kept only so Paddle checkout has
// somewhere to run before a user has an account — none of that should be indexed. leadreev.com has
// its own robots.txt + sitemap.xml (see site/public/) for the real marketing site.
//
// site.leadreev.com serves customers' own published websites (see lib/siteUrl.ts +
// middleware.ts) — the entire point of publishing one is to be found, so it must stay crawlable.
export default async function robots(): Promise<MetadataRoute.Robots> {
  // Self-hosted copies publish sites on the app's own host, under /w/.
  if (SELF_HOSTED) return { rules: { userAgent: "*", allow: ["/w/", "/_next/", "/backend/public/"], disallow: "/" } };
  const host = (await headers()).get("host") ?? "";
  if (host === "site.leadreev.com") {
    return { rules: { userAgent: "*", allow: "/" } };
  }
  return { rules: { userAgent: "*", disallow: "/" } };
}
