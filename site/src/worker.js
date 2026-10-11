// Sends www.leadreev.com to leadreev.com and http to https with a permanent redirect (one hop, path and query kept),
// so Google sees a single version of every page. Everything else is served from the static files,
// with security headers added.
const SECURITY_HEADERS = {
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains; preload",
  "X-Content-Type-Options": "nosniff",
  "Cross-Origin-Opener-Policy": "same-origin",
  "X-Frame-Options": "SAMEORIGIN",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  // Report-only: shows violations in the browser console without breaking anything. Flip to
  // "Content-Security-Policy" once a check of real traffic shows no unexpected blocks.
  "Content-Security-Policy-Report-Only":
    "default-src 'self'; " +
    "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://us-assets.i.posthog.com https://static.cloudflareinsights.com; " +
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
    "font-src 'self' https://fonts.gstatic.com; " +
    "img-src 'self' data: https://us.i.posthog.com; " +
    "connect-src 'self' https://us.i.posthog.com https://us-assets.i.posthog.com https://api.leadreev.com https://www.google-analytics.com https://analytics.google.com; " +
    "frame-ancestors 'none'",
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname === "www.leadreev.com" || url.protocol === "http:") {
      url.hostname = "leadreev.com";
      url.protocol = "https:";
      return Response.redirect(url.toString(), 301);
    }
    const res = await env.ASSETS.fetch(request);
    const out = new Response(res.body, res);
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) out.headers.set(k, v);
    // Second, HTTP-header form of the <link rel="llms.txt"> already in every page's <head> --
    // some crawlers check response headers instead of (or as well as) parsing the HTML.
    out.headers.append("Link", '</llms.txt>; rel="llms.txt"');
    return out;
  },
};
