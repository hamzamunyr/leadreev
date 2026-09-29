// Where a published page lives. In production sites are served from leadreev.site; while developing,
// the same page is served by this app at /w/<slug>. Call it from client code after mount.
export function publicSiteUrl(slug: string) {
  const local = typeof window !== "undefined" && ["localhost", "127.0.0.1"].includes(window.location.hostname);
  return local ? `${window.location.origin}/w/${slug}` : `https://leadreev.site/${slug}`;
}
