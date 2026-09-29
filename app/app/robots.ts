import type { MetadataRoute } from "next";

// app.leadreev.com is the authenticated app, not a public marketing site — "/" here now
// redirects anonymous visitors straight to leadreev.com (the real canonical domain), and the
// /pricing, /signup, /login routes served here are functional duplicates kept only so Paddle
// checkout has somewhere to run before a user has an account. None of that should be indexed;
// indexing it alongside leadreev.com's real copies would just create duplicate-content noise.
// leadreev.com has its own robots.txt + sitemap.xml (see site/public/) for the real thing.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", disallow: "/" },
  };
}
