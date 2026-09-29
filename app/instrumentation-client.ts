import posthog from "posthog-js";

// This file has no route scoping (it runs once for the whole app), unlike the Clarity/GA
// scripts which live in app/(marketing)/layout.tsx. Gate manually so PostHog only tracks the
// public marketing pages, not the dashboard or funnel/booking pages customers build for their
// own visitors.
const MARKETING_PATHS = ["/", "/pricing", "/login", "/signup", "/welcome"];

if (process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN && MARKETING_PATHS.includes(window.location.pathname)) {
  posthog.init(process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN, {
    api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST,
    defaults: "2026-05-30",
  });
}
