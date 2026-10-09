// This file has no route scoping (it runs once for the whole app), unlike the Clarity/GA
// scripts which live in app/(marketing)/layout.tsx. Gate manually so PostHog only tracks the
// public marketing pages, not the dashboard or funnel/booking pages customers build for their
// own visitors.
const MARKETING_PATHS = ["/", "/pricing", "/login", "/signup", "/welcome", "/pay"];

// PostHog is loaded on demand (first touch/scroll/key, or a few seconds after load) so it never
// competes with the page's first paint. The library stays out of the main bundle.
function startPostHog() {
  const token = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
  if (!token) return;
  import("posthog-js").then(({ default: posthog }) => {
    posthog.init(token, { api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST, defaults: "2026-05-30" });
  });
}

if (MARKETING_PATHS.includes(window.location.pathname)) {
  let started = false;
  const start = () => {
    if (started) return;
    started = true;
    startPostHog();
  };
  for (const type of ["pointerdown", "keydown", "scroll", "touchstart"]) {
    window.addEventListener(type, start, { once: true, passive: true });
  }
  window.addEventListener("load", () => setTimeout(start, 5000));
}
