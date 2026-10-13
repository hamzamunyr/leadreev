// Where a published page lives: app.leadreev.com/w/<slug> (public, no auth — see app/w/[slug]).
// leadreev.site was the original plan (see architecture.md) but was never purchased or wired to
// a Worker, so that domain doesn't resolve; this app's own /w/ route is what's actually live.
// Call it from client code after mount.
export function publicSiteUrl(slug: string) {
  const origin = typeof window !== "undefined" ? window.location.origin : "https://app.leadreev.com";
  return `${origin}/w/${slug}`;
}
