import { Hono } from "hono";
import * as websites from "../services/websites";
import { triggerEvent } from "../services/trigger";
import { checkLimit } from "../services/billing";
import { notify, notifyOnce } from "../services/notifications";
import { cacheVariants, orgSlugs, purgeSlugs, readCachedVariants } from "../services/site-cache";
import type { Env } from "../env";

export const websiteRoutes = new Hono<{ Bindings: Env }>();

// Any edit, publish, rename or delete makes the cached public copy of this organization's pages stale.
// Slugs are gathered before AND after so a deleted page and a newly created one are both purged.
websiteRoutes.use("*", async (c, next) => {
  if (c.req.method === "GET") return next();
  const { organizationId } = c.get("session");
  const before = await orgSlugs(c.env.DB, organizationId);
  await next();
  if (c.res.ok) await purgeSlugs(new URL(c.req.url).origin, [...before, ...(await orgSlugs(c.env.DB, organizationId))]);
});

websiteRoutes.get("/websites", async (c) => {
  const session = c.get("session");
  return c.json(await websites.listWebsites(c.env.DB, session.organizationId));
});

websiteRoutes.post("/websites", async (c) => {
  const session = c.get("session");
  const limit = await checkLimit(c.env.DB, session.organizationId, "websites");
  if (!limit.allowed) {
    await notifyOnce(c.env.DB, session.organizationId, { type: "limit", title: "Website limit reached", body: `Your plan allows ${limit.limit} websites. Upgrade to add more.`, link: "/dashboard/settings" });
    return c.json({ error: `Website limit reached for this plan (${limit.used}/${limit.limit})` }, 402);
  }
  const { name } = await c.req.json<{ name: string }>();
  return c.json(await websites.createWebsite(c.env.DB, session.organizationId, name), 201);
});

websiteRoutes.post("/websites/plan", async (c) => {
  const { description } = await c.req.json<{ description?: string }>();
  if (!description?.trim()) return c.json({ error: "description required" }, 400);
  return c.json(await websites.planWebsite(c.env.DEEPSEEK_API_KEY, description.trim()));
});

websiteRoutes.post("/websites/generate", async (c) => {
  const session = c.get("session");
  const limit = await checkLimit(c.env.DB, session.organizationId, "websites");
  if (!limit.allowed) {
    await notifyOnce(c.env.DB, session.organizationId, { type: "limit", title: "Website limit reached", body: `Your plan allows ${limit.limit} websites. Upgrade to add more.`, link: "/dashboard/settings" });
    return c.json({ error: `Website limit reached for this plan (${limit.used}/${limit.limit})` }, 402);
  }
  const { description, embeds, plan } = await c.req.json<{ description?: string; embeds?: websites.EmbedChoices; plan?: websites.WebsitePlan }>();
  if (!description?.trim()) return c.json({ error: "description required" }, 400);
  try {
    return c.json(await websites.generateWebsite(c.env.DB, c.env.DEEPSEEK_API_KEY, session.organizationId, session.userId, description.trim(), embeds, plan), 201);
  } catch (err) {
    return c.json({ error: (err as Error).message }, 502);
  }
});

// Thumbnail source. The client asks for it with ?v=<preview_version>, so a long private cache is safe:
// a new version means a new URL.
websiteRoutes.put("/websites/:id/thumbnail", async (c) => {
  const session = c.get("session");
  const { image } = await c.req.json<{ image?: string }>();
  try {
    await websites.setWebsiteThumbnail(c.env.DB, session.organizationId, c.req.param("id"), image ?? "");
    return c.json({ ok: true });
  } catch (err) {
    return c.json({ error: (err as Error).message }, 400);
  }
});

// The saved picture; cached hard because the client asks for it with ?v=<thumbnail_at>.
websiteRoutes.get("/websites/:id/thumbnail", async (c) => {
  const session = c.get("session");
  const image = await websites.getWebsiteThumbnail(c.env.DB, session.organizationId, c.req.param("id"));
  c.header("Cache-Control", "private, max-age=31536000, immutable");
  return c.json({ image });
});

websiteRoutes.get("/websites/:id/preview", async (c) => {
  const session = c.get("session");
  const html = await websites.getWebsitePreviewHtml(c.env.DB, session.organizationId, c.req.param("id"));
  c.header("Cache-Control", "private, max-age=31536000, immutable");
  return c.json({ html });
});

websiteRoutes.get("/websites/:id", async (c) => {
  const session = c.get("session");
  const website = await websites.getWebsite(c.env.DB, session.organizationId, c.req.param("id"));
  if (!website) return c.json({ error: "not found" }, 404);
  return c.json(website);
});

websiteRoutes.patch("/websites/:id", async (c) => {
  const session = c.get("session");
  const { name } = await c.req.json<{ name?: string }>();
  if (!name?.trim()) return c.json({ error: "name required" }, 400);
  try {
    return c.json(await websites.renameWebsite(c.env.DB, session.organizationId, c.req.param("id"), name.trim()));
  } catch (err) {
    return c.json({ error: (err as Error).message }, 404);
  }
});

websiteRoutes.delete("/websites/:id", async (c) => {
  const session = c.get("session");
  try {
    return c.json(await websites.deleteWebsite(c.env.DB, session.organizationId, c.req.param("id")));
  } catch (err) {
    return c.json({ error: (err as Error).message }, 404);
  }
});

websiteRoutes.post("/websites/:id/publish", async (c) => {
  const session = c.get("session");
  return c.json(await websites.publishWebsite(c.env.DB, session.organizationId, c.req.param("id")));
});

websiteRoutes.get("/websites/:id/analytics", async (c) => {
  const session = c.get("session");
  try {
    return c.json(await websites.websiteAnalytics(c.env.DB, session.organizationId, c.req.param("id")));
  } catch (err) {
    return c.json({ error: (err as Error).message }, 404);
  }
});

websiteRoutes.post("/websites/:id/pages", async (c) => {
  const session = c.get("session");
  const body = await c.req.json();
  try {
    return c.json(await websites.createWebsitePage(c.env.DB, session.organizationId, c.req.param("id"), body), 201);
  } catch {
    return c.json({ error: "That slug is already in use — pick another." }, 400);
  }
});

websiteRoutes.post("/website-pages/:pageId/chat", async (c) => {
  const session = c.get("session");
  const { message } = await c.req.json<{ message?: string }>();
  if (!message?.trim()) return c.json({ error: "message required" }, 400);
  try {
    return c.json(await websites.chatEditPage(c.env.DB, c.env.DEEPSEEK_API_KEY, session.organizationId, c.req.param("pageId"), message.trim()));
  } catch (err) {
    return c.json({ error: (err as Error).message }, (err as Error).message === "page not found" ? 404 : 502);
  }
});

websiteRoutes.post("/website-pages/:pageId/slot", async (c) => {
  const session = c.get("session");
  const { kind, id } = await c.req.json<{ kind?: string; id?: string | null }>();
  if (kind !== "form" && kind !== "booking") return c.json({ error: "kind must be form or booking" }, 400);
  try {
    return c.json(await websites.setPageSlot(c.env.DB, session.organizationId, session.userId, c.req.param("pageId"), kind, id ?? null));
  } catch (err) {
    return c.json({ error: (err as Error).message }, 400);
  }
});

websiteRoutes.patch("/website-pages/:pageId", async (c) => {
  const session = c.get("session");
  const body = await c.req.json();
  try {
    return c.json(await websites.updateWebsitePage(c.env.DB, session.organizationId, c.req.param("pageId"), body));
  } catch (err) {
    return c.json({ error: (err as Error).message }, 400);
  }
});

// Public routes — no auth. Mounted separately in index.ts.
export const publicWebsiteRoutes = new Hono<{ Bindings: Env }>();

// Content comes from the edge cache when possible; the database is only read after a change or expiry.
type Variant = Awaited<ReturnType<typeof websites.loadPublicVariants>>;
publicWebsiteRoutes.get("/w/:slug", async (c) => {
  const slug = c.req.param("slug");
  const origin = new URL(c.req.url).origin;
  const visitorId = c.req.header("cf-connecting-ip") ?? crypto.randomUUID();

  let variants = await readCachedVariants<NonNullable<Variant>>(origin, slug);
  if (!variants) {
    variants = await websites.loadPublicVariants(c.env.DB, slug);
    if (!variants) return c.json({ error: "not found" }, 404);
    await cacheVariants(origin, slug, variants);
  }
  const page = websites.pickVariant(variants, visitorId);
  // Counting the visit shouldn't delay the response.
  c.executionCtx.waitUntil(websites.recordPageView(c.env.DB, page).catch(() => {}));
  return c.json(page);
});

publicWebsiteRoutes.post("/w/:slug/submit", async (c) => {
  const visitorId = c.req.header("cf-connecting-ip") ?? crypto.randomUUID();
  const variants = await websites.loadPublicVariants(c.env.DB, c.req.param("slug"));
  if (!variants) return c.json({ error: "not found" }, 404);
  const page = websites.pickVariant(variants, visitorId);
  const raw = await c.req.json<Record<string, unknown>>().catch(() => null);
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || JSON.stringify(raw).length > 20_000) return c.json({ error: "invalid submission" }, 400);
  const data: Record<string, string> = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, typeof v === "string" ? v.slice(0, 500) : String(v ?? "")]));
  const organizationId = (page as { organization_id: string }).organization_id;
  const contact = await websites.submitForm(c.env.DB, organizationId, (page as { id: string }).id, data);
  await notify(c.env.DB, organizationId, {
    type: "lead",
    title: "New lead from your website",
    body: [data.name, data.email].filter(Boolean).join(" · ") || undefined,
    link: "/dashboard/crm",
  });
  await triggerEvent(c.env.AUTOMATION_QUEUE, {
    organizationId,
    triggerType: "form_submitted",
    contactId: (contact as { id: string } | null)?.id,
    data,
  });
  return c.json({ ok: true, contact }, 201);
});
