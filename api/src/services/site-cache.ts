import type { D1Database } from "@cloudflare/workers-types";

// Published pages are read on every visit but only change when the owner edits or publishes, so the
// public route keeps each page's content in the edge cache and the editor routes purge it on change.
// Limits: the purge clears the data centre that handled the edit; others expire on the TTL below.
export const SITE_CACHE_TTL_SECONDS = 300;

const keyFor = (origin: string, slug: string) => new Request(`${origin}/public/w/${encodeURIComponent(slug)}`);

export async function readCachedVariants<T>(origin: string, slug: string): Promise<T | null> {
  try {
    const hit = await caches.default.match(keyFor(origin, slug));
    return hit ? ((await hit.json()) as T) : null;
  } catch {
    return null; // no Cache API here (e.g. workers.dev); fall back to the database
  }
}

export async function cacheVariants(origin: string, slug: string, variants: unknown) {
  try {
    await caches.default.put(
      keyFor(origin, slug),
      new Response(JSON.stringify(variants), { headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${SITE_CACHE_TTL_SECONDS}` } })
    );
  } catch {
    /* uncached is fine */
  }
}

export async function purgeSlugs(origin: string, slugs: Iterable<string>) {
  try {
    await Promise.all([...new Set(slugs)].map((s) => caches.default.delete(keyFor(origin, s))));
  } catch {
    /* nothing cached to purge */
  }
}

export async function orgSlugs(db: D1Database, organizationId: string) {
  const { results } = await db.prepare("SELECT slug FROM website_pages WHERE organization_id = ?").bind(organizationId).all<{ slug: string }>();
  return results.map((r) => r.slug);
}
