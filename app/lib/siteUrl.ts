import { SELF_HOSTED } from "./api";

// Where a published page lives: site.leadreev.com/<slug>, a subdomain of the existing leadreev.com
// zone, routed by middleware.ts to the same /w/[slug] page this app already serves (public, no
// auth). leadreev.site was the original plan (see architecture.md) but that's a separate domain
// that was never purchased, so it doesn't resolve — site.leadreev.com needed no new purchase.
// Call it from client code after mount.
export function publicSiteUrl(slug: string) {
  const local = typeof window !== "undefined" && (SELF_HOSTED || ["localhost", "127.0.0.1"].includes(window.location.hostname));
  return local ? `${window.location.origin}/w/${slug}` : `https://site.leadreev.com/${slug}`;
}
