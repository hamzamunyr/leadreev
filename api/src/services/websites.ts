import type { D1Database } from "@cloudflare/workers-types";
import { createForm, updateForm } from "./forms";
import { createEventType } from "./booking";
import { checkLimit } from "./billing";
import { createContact } from "./crm";

export interface WebsitePage {
  id: string;
  website_id: string;
  organization_id: string;
  slug: string;
  position: number;
  title: string;
  blocks: string;
  // Real, self-contained HTML/CSS written by the AI — see callPageCodeAI. Null on pages that
  // still only have the older `blocks` content and were never touched by the code-based AI flow.
  html: string | null;
  variant: string;
  seo_title: string | null;
  seo_description: string | null;
  seo_image_url: string | null;
  ad_pixel_id: string | null;
  views: number;
  // The editor's "Build with AI" chat for this page, as JSON: {role, text}[]. Kept here (not just in
  // browser state) so a refresh doesn't lose it — it comes back with the page on every GET.
  ai_chat: string | null;
}

export async function listWebsites(db: D1Database, organizationId: string) {
  // preview_version changes whenever any page is edited, so the browser can cache a card's preview
  // until then instead of fetching it on every visit.
  const { results } = await db
    .prepare(
      `SELECT w.id, w.organization_id, w.name, w.status, w.created_at, w.updated_at, w.thumbnail_at,
              (SELECT p.slug FROM website_pages p WHERE p.website_id = w.id ORDER BY p.position ASC LIMIT 1) AS home_slug
       FROM websites w WHERE w.organization_id = ? ORDER BY w.created_at DESC`
    )
    .bind(organizationId)
    .all();
  return results;
}

// A picture of the site as of its last save, shown on its card. Stored once and only replaced on a new save.
const THUMBNAIL_RE = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;

export async function setWebsiteThumbnail(db: D1Database, organizationId: string, websiteId: string, image: string) {
  if (image.length > 400_000 || !THUMBNAIL_RE.test(image)) throw new Error("invalid thumbnail");
  const res = await db
    .prepare("UPDATE websites SET thumbnail = ?, thumbnail_at = ? WHERE id = ? AND organization_id = ?")
    .bind(image, Date.now(), websiteId, organizationId)
    .run();
  if (!res.meta.changes) throw new Error("website not found");
}

export async function getWebsiteThumbnail(db: D1Database, organizationId: string, websiteId: string) {
  const row = await db.prepare("SELECT thumbnail FROM websites WHERE id = ? AND organization_id = ?").bind(websiteId, organizationId).first<{ thumbnail: string | null }>();
  return row?.thumbnail ?? null;
}

// The HTML of a website's first page, for the thumbnail on its card. Null for older block-based pages.
export async function getWebsitePreviewHtml(db: D1Database, organizationId: string, websiteId: string) {
  const row = await db
    .prepare("SELECT html FROM website_pages WHERE website_id = ? AND organization_id = ? AND html IS NOT NULL ORDER BY position ASC LIMIT 1")
    .bind(websiteId, organizationId)
    .first<{ html: string }>();
  return row?.html ?? null;
}

// "Untitled website", then "Untitled website 2", 3, ... so new sites are easy to tell apart.
async function untitledName(db: D1Database, organizationId: string) {
  const { results } = await db.prepare("SELECT name FROM websites WHERE organization_id = ? AND name LIKE 'Untitled website%'").bind(organizationId).all<{ name: string }>();
  const taken = new Set(results.map((r) => r.name));
  if (!taken.has("Untitled website")) return "Untitled website";
  for (let n = 2; ; n++) if (!taken.has(`Untitled website ${n}`)) return `Untitled website ${n}`;
}

export async function createWebsite(db: D1Database, organizationId: string, name: string, slugFrom?: string) {
  const id = crypto.randomUUID();
  const now = Date.now();
  await db
    .prepare("INSERT INTO websites (id, organization_id, name, status, created_at, updated_at) VALUES (?, ?, ?, 'draft', ?, ?)")
    .bind(id, organizationId, name, now, now)
    .run();

  const slug = await uniqueSlug(db, slugify(slugFrom || name));
  await createWebsitePage(db, organizationId, id, { slug, title: name, position: 0 });
  return getWebsite(db, organizationId, id);
}

export async function getWebsite(db: D1Database, organizationId: string, websiteId: string) {
  const website = await db
    .prepare("SELECT id, organization_id, name, status, created_at, updated_at, thumbnail_at FROM websites WHERE id = ? AND organization_id = ?")
    .bind(websiteId, organizationId)
    .first();
  if (!website) return null;
  const { results: pages } = await db.prepare("SELECT * FROM website_pages WHERE website_id = ? ORDER BY position ASC").bind(websiteId).all();
  return { ...website, pages };
}

export async function renameWebsite(db: D1Database, organizationId: string, websiteId: string, name: string) {
  const { meta } = await db
    .prepare("UPDATE websites SET name = ?, updated_at = ? WHERE id = ? AND organization_id = ?")
    .bind(name, Date.now(), websiteId, organizationId)
    .run();
  if (meta.changes === 0) throw new Error("website not found");
  return getWebsite(db, organizationId, websiteId);
}

// Deletes the site and everything hanging off its pages. Forms are deliberately kept and just
// unlinked — a form is a standalone thing that outlives the page it was first attached to, and
// its responses are real leads.
export async function deleteWebsite(db: D1Database, organizationId: string, websiteId: string) {
  const owned = await db
    .prepare("SELECT id FROM websites WHERE id = ? AND organization_id = ?")
    .bind(websiteId, organizationId)
    .first<{ id: string }>();
  if (!owned) throw new Error("website not found");

  await db
    .prepare(
      "DELETE FROM website_page_views WHERE website_page_id IN (SELECT id FROM website_pages WHERE website_id = ?)"
    )
    .bind(websiteId)
    .run();
  await db
    .prepare("UPDATE forms SET website_page_id = NULL WHERE website_page_id IN (SELECT id FROM website_pages WHERE website_id = ?)")
    .bind(websiteId)
    .run();
  await db.prepare("DELETE FROM website_pages WHERE website_id = ?").bind(websiteId).run();
  await db.prepare("DELETE FROM websites WHERE id = ? AND organization_id = ?").bind(websiteId, organizationId).run();
  return { ok: true };
}

export async function publishWebsite(db: D1Database, organizationId: string, websiteId: string) {
  await db.prepare("UPDATE websites SET status = 'published', updated_at = ? WHERE id = ? AND organization_id = ?").bind(Date.now(), websiteId, organizationId).run();
  return getWebsite(db, organizationId, websiteId);
}

export async function createWebsitePage(
  db: D1Database,
  organizationId: string,
  websiteId: string,
  input: { slug: string; title: string; position: number; variant?: string }
) {
  const website = await db.prepare("SELECT id FROM websites WHERE id = ? AND organization_id = ?").bind(websiteId, organizationId).first();
  if (!website) throw new Error("website not found");

  const id = crypto.randomUUID();
  const now = Date.now();
  await db
    .prepare(
      `INSERT INTO website_pages (id, website_id, organization_id, slug, position, title, blocks, variant, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, '[]', ?, ?, ?)`
    )
    .bind(id, websiteId, organizationId, input.slug, input.position, input.title, input.variant ?? "A", now, now)
    .run();
  return db.prepare("SELECT * FROM website_pages WHERE id = ?").bind(id).first();
}

// D1 rejects a single bound string/blob parameter above roughly 1MB (SQLITE_TOOBIG), well before
// SQLite's own on-disk row-size limit. A page's self-contained HTML (real photos inlined as data
// URIs) can exceed that on its own, so anything over CHUNK_LIMIT is written in appended pieces
// instead of one parameter.
const HTML_PARAM_CHUNK_LIMIT = 800_000;

export async function updateWebsitePage(
  db: D1Database,
  organizationId: string,
  pageId: string,
  input: Partial<{ title: string; blocks: unknown[]; html: string; seoTitle: string; seoDescription: string; seoImageUrl: string; adPixelId: string; aiChat: unknown[] }>
) {
  const existing = await db.prepare("SELECT * FROM website_pages WHERE id = ? AND organization_id = ?").bind(pageId, organizationId).first<WebsitePage>();
  if (!existing) throw new Error("page not found");

  const bigHtml = input.html !== undefined && input.html.length > HTML_PARAM_CHUNK_LIMIT ? input.html : null;

  await db
    .prepare(
      `UPDATE website_pages SET
        title = ?, blocks = ?, html = ?, seo_title = ?, seo_description = ?, seo_image_url = ?, ad_pixel_id = ?, ai_chat = ?, updated_at = ?
       WHERE id = ? AND organization_id = ?`
    )
    .bind(
      input.title ?? existing.title,
      input.blocks ? JSON.stringify(input.blocks) : existing.blocks,
      bigHtml ? existing.html : input.html ?? existing.html,
      input.seoTitle ?? existing.seo_title,
      input.seoDescription ?? existing.seo_description,
      input.seoImageUrl ?? existing.seo_image_url,
      input.adPixelId ?? existing.ad_pixel_id,
      input.aiChat ? JSON.stringify(input.aiChat) : existing.ai_chat,
      Date.now(),
      pageId,
      organizationId
    )
    .run();

  if (bigHtml) {
    await db.prepare("UPDATE website_pages SET html = '' WHERE id = ? AND organization_id = ?").bind(pageId, organizationId).run();
    for (let i = 0; i < bigHtml.length; i += HTML_PARAM_CHUNK_LIMIT) {
      await db
        .prepare("UPDATE website_pages SET html = html || ? WHERE id = ? AND organization_id = ?")
        .bind(bigHtml.slice(i, i + HTML_PARAM_CHUNK_LIMIT), pageId, organizationId)
        .run();
    }
  }

  return db.prepare("SELECT * FROM website_pages WHERE id = ?").bind(pageId).first();
}

// A multi-page website template's pages carry the original build's internal links baked in
// against `baseSlug` (the slug the template was built against). Cloning just has to swap that one
// literal string for the freshly assigned home slug everywhere it appears (home page + every
// sub-page), since every sub-page's own slug and every cross-page href were built as
// `${baseSlug}-something`. Sub-pages are looked up separately (template_pages table) rather than
// carried in `definition` itself — D1 rejects reading back a single column once all of a
// multi-page site's HTML is bundled into one JSON blob, well before any individual page's own
// HTML (each safely under that limit on its own) would be a problem.
export async function applyWebsiteTemplate(
  db: D1Database,
  organizationId: string,
  websiteId: string,
  homePageId: string,
  homeSlug: string,
  definition: { html?: string; blocks?: unknown[]; baseSlug?: string },
  subPages: { slug: string; title: string; position: number; html: string }[] = []
) {
  if (!definition.html && definition.blocks) {
    await updateWebsitePage(db, organizationId, homePageId, { blocks: definition.blocks });
    return;
  }
  if (!definition.html) return;

  const oldBase = definition.baseSlug ?? homeSlug;
  const relink = (html: string) => (oldBase === homeSlug ? html : html.split(oldBase).join(homeSlug));

  await updateWebsitePage(db, organizationId, homePageId, { html: relink(definition.html) });

  for (const p of subPages) {
    const slug = await uniqueSlug(db, relink(p.slug));
    const page = (await createWebsitePage(db, organizationId, websiteId, { slug, title: p.title, position: p.position })) as { id: string };
    await updateWebsitePage(db, organizationId, page.id, { html: relink(p.html) });
  }
}

// Public: resolve a published page by slug (leadreev.site/[slug]). Variant A/B split by simple hash of a visitor id.
// The published page variants for a slug (an A/B test can have several), or null if none is live.
export async function loadPublicVariants(db: D1Database, slug: string) {
  const websiteId = await db
    .prepare("SELECT DISTINCT website_id FROM website_pages WHERE slug = ?")
    .bind(slug)
    .first<{ website_id: string }>();
  if (!websiteId) return null;

  const website = await db.prepare("SELECT * FROM websites WHERE id = ? AND status = 'published'").bind(websiteId.website_id).first();
  if (!website) return null;

  const { results: variants } = await db
    .prepare("SELECT * FROM website_pages WHERE slug = ? AND website_id = ?")
    .bind(slug, websiteId.website_id)
    .all<WebsitePage>();
  return variants.length ? variants : null;
}

// Each visitor is consistently shown the same variant.
export function pickVariant<T>(variants: T[], visitorId: string): T {
  return variants[hashToBucket(visitorId) % variants.length];
}

export async function recordPageView(db: D1Database, page: { id: string; organization_id: string }) {
  await db
    .prepare("INSERT INTO website_page_views (id, website_page_id, organization_id, event, created_at) VALUES (?, ?, ?, 'view', ?)")
    .bind(crypto.randomUUID(), page.id, page.organization_id, Date.now())
    .run();
  await db.prepare("UPDATE website_pages SET views = views + 1 WHERE id = ?").bind(page.id).run();
}

export async function submitForm(db: D1Database, organizationId: string, pageId: string, data: Record<string, string>) {
  await db
    .prepare("INSERT INTO website_page_views (id, website_page_id, organization_id, event, created_at) VALUES (?, ?, ?, 'form_submit', ?)")
    .bind(crypto.randomUUID(), pageId, organizationId, Date.now())
    .run();

  return createContact(db, organizationId, {
    name: data.name ?? data.email ?? "Unknown",
    email: data.email,
    phone: data.phone,
    source: "website_form",
  });
}

export async function websiteAnalytics(db: D1Database, organizationId: string, websiteId: string) {
  const website = await db.prepare("SELECT id FROM websites WHERE id = ? AND organization_id = ?").bind(websiteId, organizationId).first();
  if (!website) throw new Error("website not found");
  const { results: pages } = await db
    .prepare("SELECT * FROM website_pages WHERE website_id = ? AND organization_id = ? ORDER BY position ASC")
    .bind(websiteId, organizationId)
    .all<WebsitePage>();
  const breakdown = await Promise.all(
    pages.map(async (page) => {
      const submits = await db
        .prepare("SELECT COUNT(*) as c FROM website_page_views WHERE website_page_id = ? AND event = 'form_submit'")
        .bind(page.id)
        .first<{ c: number }>();
      return {
        pageId: page.id,
        title: page.title,
        views: page.views,
        submits: submits?.c ?? 0,
        conversionRate: page.views > 0 ? ((submits?.c ?? 0) / page.views) * 100 : 0,
      };
    })
  );
  return breakdown;
}

const CODE_AI_SYSTEM_PROMPT = `You are a website builder AI. You write and edit a single page as one complete, self-contained HTML document — clean, semantic, well-indented markup, with all styling in a single inline <style> tag (no external frameworks, no build step). It must start with <!DOCTYPE html> and include <html>, <head> (with a real <title>), and <body>.

PHOTOS: For a brand-new photo (one that isn't already on the page), write <img data-photo="a short, literal description of what the picture shows, specific to this business" alt="..."> with NO src attribute; the app finds a matching picture. Good: data-photo="roofer repairing shingles on a house". Bad: "hero image", "team". Never write image URLs yourself, never use placeholder image services, and never use CSS background photos. An <img> already on the page that has a real src (a URL, or a "/__existing_photo_N__" placeholder) is an existing photo someone already chose: when you touch its section for an unrelated reason, copy that <img> through completely unchanged, including its exact src — do NOT swap it back to a data-photo attribute, do NOT redescribe it, and do NOT pick a "better" one, even if your instinct says a different photo would fit better. Only replace an existing photo's src, or add a data-photo to it, when the instruction is specifically about that photo (e.g. "change the hero photo", "use a different image for the about section").

COPY: Write specific, believable copy for this exact business: real services, concrete benefits, plausible proof and FAQ answers. No lorem ipsum, no generic filler, no headlines that could fit any company. Use every fact in the request (name, city, offer, audience) and stay consistent with it.

LENGTH: keep the document compact so it fits in one reply: short, non-repeating CSS and at most 8 sections.

EMBEDS: If the instruction tells you to use a placeholder like <div data-slot="form"></div> or <div data-slot="booking"></div>, put exactly that element, unchanged, where the form or booking calendar belongs, and do NOT write your own <form>, inputs, calendar or submit code for it (this overrides the lead-form rule below). Never delete, rewrite or move out of place any element that has a data-slot attribute, or any iframe whose src starts with "embed:"; leave them exactly as they are unless the instruction is specifically about them. Put the placeholder directly in its section: do NOT add a heading, subtitle or helper sentence right above or beside it describing the form or calendar (the embed already has its own title and text), and do NOT wrap it in an extra padded card, panel, border or shadow. Keep spacing around it small.

If the page needs a lead-capture / signup / contact form and no placeholder was requested, give the <form> the id "lead-form" and name its inputs "name" and "email" (add other named inputs freely for extra fields) — the hosting app wires that form's submission automatically; don't write your own fetch/submit handling for it.

You'll be given the page's current HTML (or nothing, if this is the first message) and an instruction. When editing, preserve everything the instruction doesn't ask you to change; when starting fresh, build the whole page from the instruction. An <img> src that looks like "/__existing_photo_0__" (or _1_, _2_, etc.) stands in for a real photo already on the page — treat it exactly like a normal working photo: leave that src untouched unless the instruction is specifically about that image, and if you do replace it, swap the whole <img> for one using data-photo like any other new photo.

Reply in exactly this format and nothing else — no markdown code fences, no commentary before or after:
REPLY: <one short sentence describing what you did>

<!DOCTYPE html>
...the rest of the complete HTML document...`;

// Shared by the "Describe it" new-website flow and the editor's chat-based "Build with AI" panel.
// Uses DeepSeek's OpenAI-compatible chat completions API. Deliberately NOT function calling —
// wrapping a full HTML document as a JSON string argument roughly doubles its token cost (every
// quote and newline needs escaping), which was blowing through deepseek-chat's 8192-token output
// cap on ordinary pages. Plain text has no such overhead, so a page that fits in 8192 tokens of
// real HTML now actually fits, instead of failing when the same content becomes ~16k tokens of
// escaped JSON.
type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

async function askDeepSeek(apiKey: string, messages: ChatMessage[]) {
  const res = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "deepseek-chat", max_tokens: 8192, messages }),
  });
  if (!res.ok) throw new Error(`AI generation failed (${res.status})`);
  const data = await res.json<{ choices: Array<{ finish_reason?: string; message: { content?: string } }> }>();
  return { text: data.choices[0]?.message.content ?? "", finish: data.choices[0]?.finish_reason };
}

// A page can carry embedded photos as data: URIs (e.g. a ported template) that run to megabytes of
// base64 — sending that to the AI verbatim would blow past its context window on pure image bytes it
// has no use for. Swap each one for a short, stable placeholder path before the call, then put the
// real data back afterward wherever the AI left that placeholder untouched (it can still reason about
// "there's a photo here", move it, or delete it — it just never has to see or repeat the bytes).
const IMG_PLACEHOLDER = (i: number) => `/__existing_photo_${i}__`;

function collapseDataImages(html: string): { collapsed: string; images: string[] } {
  const images: string[] = [];
  const collapsed = html.replace(/data:image\/[a-z0-9.+-]+;base64,[a-zA-Z0-9+/=]{500,}/gi, (match) => {
    images.push(match);
    return IMG_PLACEHOLDER(images.length - 1);
  });
  return { collapsed, images };
}

function restoreDataImages(html: string, images: string[]): string {
  if (images.length === 0) return html;
  return html.replace(/\/__existing_photo_(\d+)__/g, (m, i) => images[Number(i)] ?? m);
}

// A photo the user just attached to their chat message (their own logo, a photo of their shop, etc.).
// Same reasoning as collapseDataImages: the AI is told it exists and where to put it, never the bytes.
const UPLOADED_IMAGE_PLACEHOLDER = "/__uploaded_image__";

function uploadedImageInstruction(uploadedImage?: string): string {
  if (!uploadedImage) return "";
  return `\n\nThe user also attached an image to this message. To use it, write <img src="${UPLOADED_IMAGE_PLACEHOLDER}" alt="..."> exactly where they want it (do not use data-photo for it, and do not use it anywhere they didn't ask for).`;
}

function restoreUploadedImage(html: string, uploadedImage?: string): string {
  return uploadedImage ? html.split(UPLOADED_IMAGE_PLACEHOLDER).join(uploadedImage) : html;
}

async function callPageCodeAI(apiKey: string | undefined, currentHtml: string | null, instruction: string, uploadedImage?: string) {
  if (!apiKey) throw new Error("AI generation is not configured on this deployment (missing DEEPSEEK_API_KEY).");

  const { collapsed: currentHtmlForAI, images } = currentHtml ? collapseDataImages(currentHtml) : { collapsed: null, images: [] };
  const instructionWithImage = instruction + uploadedImageInstruction(uploadedImage);
  const messages: ChatMessage[] = [
    { role: "system", content: CODE_AI_SYSTEM_PROMPT },
    { role: "user", content: currentHtmlForAI ? `Current page HTML:
${currentHtmlForAI}

Instruction: ${instructionWithImage}` : `Instruction: ${instructionWithImage}` },
  ];
  let { text, finish } = await askDeepSeek(apiKey, messages);
  // One reply holds at most ~8k tokens, so a long page can be cut off mid-document (leaving sections empty
  // and scripts unfinished). When that happens, ask the model to carry on from where it stopped.
  for (let round = 0; round < 3 && text && (finish === "length" || !/<\/html>/i.test(text)); round++) {
    const more = await askDeepSeek(apiKey, [
      ...messages,
      { role: "assistant", content: text },
      { role: "user", content: "Your reply was cut off. Continue exactly where you stopped and finish the document, through the closing </html>. Output only the remaining text: no repetition of what you already wrote, no code fences." },
    ]);
    text += more.text.replace(/^```(?:html)?\r?\n/i, "");
    finish = more.finish;
  }
  const raw = text.trim();
  if (!raw) throw new Error("AI generation returned no page");

  // Strip a leading "REPLY: ..." line if present, and any markdown code fence the model added
  // despite being told not to — defensive, since instruction-following on this isn't guaranteed.
  const replyMatch = raw.match(/^REPLY:\s*(.+)\r?\n+/);
  const reply = replyMatch?.[1]?.trim() || "Done.";
  let html = (replyMatch ? raw.slice(replyMatch[0].length) : raw).trim();
  html = html.replace(/^```(?:html)?\r?\n/i, "").replace(/```$/, "").trim();

  if (!/<html[\s>]/i.test(html)) throw new Error("AI generation returned no HTML");
  // Still unfinished after continuing: close the document so the browser doesn't guess.
  if (!/<\/html>/i.test(html)) html += (/<\/body>/i.test(html) ? "" : "\n</body>") + "\n</html>";
  html = restoreUploadedImage(restoreDataImages(html, images), uploadedImage);

  const name = decodeHtmlEntities(html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1]?.trim() || "") || "Untitled website";
  return { name, reply, html };
}

// The <title> text comes straight out of the raw HTML source, so any entity in it (most commonly
// "&amp;" for a plain "&") is still literally encoded — decode the common ones before using it as
// a plain-text website/page name, or the UI ends up displaying "&amp;" instead of "&".
function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'");
}

// "Describe it" flow: turn a plain-language description into a real starting page, written as
// actual HTML/CSS rather than assembled from block templates.
// Photos: the AI describes each one (<img data-photo="roofer repairing shingles">) instead of inventing a
// URL, and this looks up a matching, freely reusable picture (Openverse, public-domain / CC0 only so no
// credit line is needed). Nothing found means a neutral gradient, never a broken or unrelated image.
const PHOTO_FALLBACK =
  "data:image/svg+xml;utf8," +
  encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e5e7eb"/><stop offset="1" stop-color="#cbd5e1"/></linearGradient></defs><rect width="1200" height="800" fill="url(#g)"/></svg>');

async function findPhotos(query: string): Promise<string[]> {
  const search = async (q: string) => {
    try {
      const res = await fetch(
        `https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&license=cc0,pdm&aspect_ratio=wide&mature=false&page_size=8`,
        { headers: { "User-Agent": "Leadreev/1.0" } }
      );
      if (!res.ok) return [];
      const data = await res.json<{ results?: Array<{ url?: string }> }>();
      return (data.results ?? []).map((r) => r.url ?? "").filter((u) => /^https:\/\/.+\.(jpe?g|png|webp)(\?.*)?$/i.test(u));
    } catch {
      return [];
    }
  };
  const words = query.trim().split(/\s+/);
  // Try the full description, then progressively simpler ones.
  for (const q of [query, words.slice(-2).join(" "), words[words.length - 1]]) {
    const found = q ? await search(q) : [];
    if (found.length) return found;
  }
  return [];
}

export async function resolvePhotos(html: string): Promise<string> {
  const tags = html.match(/<img\b[^>]*\bdata-photo="[^"]*"[^>]*>/gi) ?? [];
  if (tags.length === 0) return html;
  const queries = [...new Set(tags.map((t) => t.match(/\bdata-photo="([^"]*)"/i)![1].trim()))];
  const results = new Map(await Promise.all(queries.map(async (q) => [q, await findPhotos(q)] as const)));
  const used = new Map<string, number>();
  const placed = new Set<string>();
  let out = html;
  for (const tag of tags) {
    const q = tag.match(/\bdata-photo="([^"]*)"/i)![1].trim();
    const list = results.get(q) ?? [];
    const n = used.get(q) ?? 0;
    used.set(q, n + 1);
    // Every picture on the page is different: take the first match not already placed, else cycle.
    const fresh = list.find((u) => !placed.has(u));
    const src = list.length ? (fresh ?? list[n % list.length]) : PHOTO_FALLBACK;
    placed.add(src);
    // data-photo is dropped once resolved so later edits don't swap the picture again.
    const withSrc = tag.replace(/\ssrc="[^"]*"/i, "").replace(/\sdata-photo="[^"]*"/i, "").replace(/<img\b/i, `<img src="${src}" loading="lazy"`);
    out = out.replace(tag, () => withSrc);
  }
  return out;
}

export interface WebsitePlan {
  summary: string;
  sections: string[];
  needsForm: boolean;
  needsBooking: boolean;
}

// A quick first pass before the full build: what the AI understood, what it will put on the page, and
// whether the page needs a form / booking calendar (so the user can be asked about those).
export async function planWebsite(apiKey: string | undefined, description: string): Promise<WebsitePlan> {
  const fallback: WebsitePlan = {
    summary: "I'll build a clean, focused landing page for what you described.",
    sections: ["Hero", "Benefits", "Form", "Booking"],
    needsForm: true,
    needsBooking: true,
  };
  if (!apiKey) return fallback;
  try {
    const res = await fetch("https://api.deepseek.com/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "deepseek-chat",
        max_tokens: 400,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              'You plan a landing page before it is built. Reply with JSON only: {"summary": string (two short sentences that start with "I\'ll", saying what you will build and the tone), "sections": string[] (4 to 7 short section names in page order), "needsForm": boolean (true if visitors should fill in a signup, contact or request form), "needsBooking": boolean (true if visitors should be able to book a call or appointment)}. No em dashes.',
          },
          { role: "user", content: description },
        ],
      }),
    });
    if (!res.ok) return fallback;
    const data = await res.json<{ choices: Array<{ message: { content?: string } }> }>();
    const p = JSON.parse(data.choices[0]?.message.content ?? "{}") as Partial<WebsitePlan>;
    return {
      summary: typeof p.summary === "string" && p.summary.trim() ? p.summary.trim() : fallback.summary,
      sections: Array.isArray(p.sections) && p.sections.length ? p.sections.map(String).slice(0, 8) : fallback.sections,
      needsForm: p.needsForm !== false,
      needsBooking: p.needsBooking === true,
    };
  } catch {
    return fallback;
  }
}

export type EmbedChoice = { mode: "existing"; id: string } | { mode: "create" } | { mode: "empty" };
export interface EmbedChoices {
  form?: EmbedChoice;
  booking?: EmbedChoice;
}
type SlotKind = "form" | "booking";

const SLOT_LABEL: Record<SlotKind, string> = { form: "Form", booking: "Booking calendar" };

// What goes in a slot: a live embed of the connected form / booking page, or an empty placeholder the
// owner can fill later from the editor. Embeds use an "embed:<kind>:<id>" src that the app turns into
// the real URL when it shows the page.
export function slotHtml(kind: SlotKind, id?: string | null) {
  if (id) {
    const height = kind === "form" ? 640 : 720;
    return `<div data-slot="${kind}"><iframe src="embed:${kind}:${id}" title="${SLOT_LABEL[kind]}" loading="lazy" style="display:block;width:100%;height:${height}px;border:0;border-radius:16px"></iframe></div>`;
  }
  return `<div data-slot="${kind}" data-empty style="margin:32px auto;max-width:720px;padding:48px 24px;border:2px dashed #c7cbd1;border-radius:16px;text-align:center;font:500 15px system-ui,sans-serif;color:#6b7280">${SLOT_LABEL[kind]} goes here</div>`;
}

// Puts `replacement` where the page's slot for this kind is; if the AI left the slot out, adds a section.
export function fillSlot(html: string, kind: SlotKind, replacement: string) {
  const slot = new RegExp(`<div[^>]*data-slot="${kind}"[^>]*>[\\s\\S]*?</div>`, "i");
  if (slot.test(html)) return html.replace(slot, () => replacement);
  const section = `<section style="padding:48px 24px;max-width:960px;margin:0 auto">${replacement}</section>`;
  return /<\/body>/i.test(html) ? html.replace(/<\/body>/i, () => section + "</body>") : html + section;
}

// Turns the owner's choice into the id to embed: an existing item, a freshly created one, or nothing.
async function resolveEmbed(
  db: D1Database,
  organizationId: string,
  userId: string,
  kind: SlotKind,
  choice: EmbedChoice | undefined
): Promise<string | null> {
  if (!choice || choice.mode === "empty") return null;
  if (kind === "form") {
    let id: string;
    if (choice.mode === "existing") {
      const row = await db.prepare("SELECT id FROM forms WHERE id = ? AND organization_id = ?").bind(choice.id, organizationId).first<{ id: string }>();
      if (!row) throw new Error("form not found");
      id = row.id;
    } else {
      id = ((await createForm(db, organizationId, "Website form")) as { id: string }).id;
    }
    // A form only opens for visitors once it is published.
    await updateForm(db, organizationId, id, { status: "published" });
    return id;
  }
  if (choice.mode === "existing") {
    const row = await db.prepare("SELECT id FROM event_types WHERE id = ? AND organization_id = ?").bind(choice.id, organizationId).first<{ id: string }>();
    if (!row) throw new Error("booking page not found");
    return row.id;
  }
  if (!(await checkLimit(db, organizationId, "eventTypes")).allowed) return null; // plan limit: leave the spot empty
  const created = (await createEventType(db, organizationId, userId, {
    name: "Discovery call",
    slug: `discovery-call-${crypto.randomUUID().slice(0, 6)}`,
    durationMinutes: 30,
    locationType: "google_meet",
  })) as { id: string };
  return created.id;
}

// Connects a form / booking page to a page's slot (or empties it again with a null id), from the editor.
// id is an existing form/booking-page's id, the sentinel "create" (make a brand new one — it lands in
// the real Forms / Bookings list, same as one made from those pages directly), or null (empty the spot).
export async function setPageSlot(db: D1Database, organizationId: string, userId: string, pageId: string, kind: SlotKind, id: string | null) {
  const page = await db.prepare("SELECT * FROM website_pages WHERE id = ? AND organization_id = ?").bind(pageId, organizationId).first<WebsitePage>();
  if (!page?.html) throw new Error("page not found");
  const choice: EmbedChoice | undefined = id === "create" ? { mode: "create" } : id ? { mode: "existing", id } : undefined;
  const embedId = await resolveEmbed(db, organizationId, userId, kind, choice);
  return updateWebsitePage(db, organizationId, pageId, { html: fillSlot(page.html, kind, slotHtml(kind, embedId)) });
}

export async function generateWebsite(
  db: D1Database,
  apiKey: string | undefined,
  organizationId: string,
  userId: string,
  description: string,
  embeds: EmbedChoices = {},
  plan?: WebsitePlan
) {
  const kinds = (["form", "booking"] as const).filter((k) => embeds[k]);
  const placement = kinds
    .map((k) =>
      k === "form"
        ? `Where visitors should fill in a form, put exactly <div data-slot="form"></div> and nothing else for it. Do not write your own <form>, inputs or submit code.`
        : `Where visitors should book a call, put exactly <div data-slot="booking"></div> and nothing else for it. Do not build your own calendar or booking widget.`
    )
    .join(" ");
  const ids = Object.fromEntries(await Promise.all(kinds.map(async (k) => [k, await resolveEmbed(db, organizationId, userId, k, embeds[k])])));

  const agreed = plan ? `Plan already agreed with the user (follow it): ${plan.summary} Sections in order: ${plan.sections.join(", ")}.` : "";
  const instruction = [description, agreed, placement].filter(Boolean).join("\n\n");
  let { name: pageTitle, html } = await callPageCodeAI(apiKey, null, instruction);
  for (const k of kinds) html = fillSlot(html, k, slotHtml(k, ids[k]));
  html = await resolvePhotos(html);
  // The site keeps a plain default name the owner can rename; the AI's title only shapes the page's web address.
  const website = (await createWebsite(db, organizationId, await untitledName(db, organizationId), pageTitle)) as { id: string; pages: { id: string }[] };
  await updateWebsitePage(db, organizationId, website.pages[0].id, { html });
  return getWebsite(db, organizationId, website.id);
}

// Lovable-style chat editing: the AI sees the page's current HTML and an instruction, and
// returns the whole updated document plus a one-line reply for the chat panel. Used for both the
// first message on a blank page and every follow-up edit — an instruction against no existing
// HTML already produces the same result as "Describe it" above.
export async function chatEditPage(
  db: D1Database,
  apiKey: string | undefined,
  organizationId: string,
  pageId: string,
  message: string,
  uploadedImage?: string
) {
  if (uploadedImage && !/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(uploadedImage)) throw new Error("invalid image");
  if (uploadedImage && uploadedImage.length > 3_000_000) throw new Error("image is too large");

  const page = await db.prepare("SELECT * FROM website_pages WHERE id = ? AND organization_id = ?").bind(pageId, organizationId).first<WebsitePage>();
  if (!page) throw new Error("page not found");

  const { reply, html: written } = await editPage(apiKey, page.html, message, uploadedImage);
  const html = await resolvePhotos(written);

  const chat = page.ai_chat ? (JSON.parse(page.ai_chat) as { role: string; text: string }[]) : [];
  chat.push({ role: "user", text: message }, { role: "assistant", text: reply });
  // Keep only the recent turns — old ones stop mattering once the page has moved past them, and an
  // unbounded history would otherwise grow every chat's token cost forever.
  const trimmedChat = chat.slice(-40);

  const updated = await updateWebsitePage(db, organizationId, pageId, { html, aiChat: trimmedChat });
  return { page: updated, reply };
}

// ---- editing just the one part of the page the request is actually about --------------------------
//
// callPageCodeAI reads and rewrites the WHOLE document on every turn, which is correct for a first
// build or a page-wide change ("make the whole site darker"), but wastes tokens — and money — on an
// ordinary edit ("change this button's color"), where 95% of the page never needed to be sent or
// regenerated at all. editPage picks the one section the request is about (a cheap, short call) and,
// when there is a clear single section, sends and rewrites only that section; anything ambiguous or
// page-wide still goes through the full-document path, so quality never trades against cost.

interface PageBlock {
  tag: string;
  label: string;
  start: number;
  end: number;
}

// Splits <body>...</body> into its direct children (header/section/footer/nav/div/...), each one a
// candidate for a scoped edit. The blocks' [start,end) ranges exactly tile the body with no gaps, so
// splicing an edited block back in can never lose or duplicate any part of the page.
function splitPageBlocks(html: string): PageBlock[] {
  const bodyOpen = html.match(/<body[^>]*>/i);
  const bodyCloseIdx = html.search(/<\/body>/i);
  if (!bodyOpen || bodyCloseIdx < 0) return [];
  const bodyStart = (bodyOpen.index ?? 0) + bodyOpen[0].length;

  const blocks: PageBlock[] = [];
  const tagRe = /<([a-z][a-z0-9]*)\b[^>]*>/gi;
  tagRe.lastIndex = bodyStart;
  let pos = bodyStart;
  while (pos < bodyCloseIdx) {
    tagRe.lastIndex = pos;
    const m = tagRe.exec(html);
    if (!m || m.index >= bodyCloseIdx) break;
    if (m.index !== pos && html.slice(pos, m.index).trim()) return []; // stray text between blocks: bail, use the full-page path
    const tag = m[1].toLowerCase();
    if (["br", "hr", "img", "input", "meta", "link"].includes(tag)) return []; // not a real container; give up splitting
    const closeRe = new RegExp(`</${tag}>`, "gi");
    const openRe = new RegExp(`<${tag}\\b`, "gi");
    let depth = 1;
    let p = m.index + m[0].length;
    while (depth > 0) {
      openRe.lastIndex = p;
      closeRe.lastIndex = p;
      const om = openRe.exec(html);
      const cm = closeRe.exec(html);
      if (!cm) return [];
      if (om && om.index < cm.index) {
        depth++;
        p = html.indexOf(">", om.index) + 1;
      } else {
        depth--;
        p = cm.index + cm[0].length;
      }
    }
    const idAttr = m[0].match(/\bid="([^"]*)"/i)?.[1];
    const heading = html.slice(m.index, p).match(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/i)?.[1]?.replace(/<[^>]+>/g, "").trim();
    const label = [tag, idAttr && `id="${idAttr}"`, heading && `"${heading.slice(0, 60)}"`].filter(Boolean).join(" ");
    blocks.push({ tag, label, start: m.index, end: p });
    pos = p;
  }
  if (pos !== bodyCloseIdx && html.slice(pos, bodyCloseIdx).trim()) return []; // trailing stray text: bail
  return blocks;
}

// Tags that are never a sensible target for a content edit - they hold no visible content, so a
// vague instruction ("connect the form") has nothing in them to match and must never be offered.
const NON_CONTENT_TAGS = new Set(["script", "style", "noscript", "link", "meta"]);

// One short, cheap call: which block (if any single one) is this request about? Only content blocks
// are offered - scripts/styles are still kept in `blocks` for splicing, just never pickable.
async function pickBlock(apiKey: string, blocks: PageBlock[], instruction: string): Promise<number | null> {
  const pickable = blocks.map((b, i) => ({ b, i })).filter(({ b }) => !NON_CONTENT_TAGS.has(b.tag));
  if (pickable.length === 0) return null;
  const outline = pickable.map(({ b, i }) => `${i}: <${b.label}>`).join("\n");
  const { text } = await askDeepSeek(apiKey, [
    {
      role: "system",
      content:
        'A web page is split into numbered parts, in order (not every number in the page is listed - some parts, like scripts, are left out because they can never be what an edit is about). Given an edit request, reply with ONLY the number of the one listed part it is about, or ONLY the word ALL if the request could touch more than one part or the page as a whole (e.g. a color scheme, font, or spacing change that applies everywhere, or adding a brand new part, or connecting/embedding something that could go in more than one place). No other words.',
    },
    { role: "user", content: `Parts:\n${outline}\n\nRequest: ${instruction}` },
  ]);
  const picked = text.trim();
  if (!/^\d+$/.test(picked)) return null;
  const i = Number(picked);
  return pickable.some((p) => p.i === i) ? i : null;
}

// A block's reply is well-formed only if it opens and closes with the SAME tag it was given (its
// outer element) and has no dangling, unclosed tag anywhere - the cheapest real check that a cut-off
// reply (mid-attribute, mid-tag) never gets spliced into the page and corrupts everything after it.
function isCompleteBlock(html: string, tag: string): boolean {
  if (!new RegExp(`^<${tag}\\b`, "i").test(html) || !new RegExp(`</${tag}>\\s*$`, "i").test(html)) return false;
  const opens = (html.match(/<[a-z][a-z0-9]*\b(?![^>]*\/>)[^>]*>/gi) ?? []).length;
  const closes = (html.match(/<\/[a-z][a-z0-9]*>/gi) ?? []).length;
  return opens === closes;
}

// Same contract as callPageCodeAI's reply format, scoped to one block instead of the whole document.
async function editBlockAI(apiKey: string, blockHtml: string, instruction: string, uploadedImage?: string) {
  const tag = blockHtml.match(/^<([a-z][a-z0-9]*)/i)?.[1] ?? "div";
  const { collapsed, images } = collapseDataImages(blockHtml);
  const messages: ChatMessage[] = [
    {
      role: "system",
      content: `You edit one part of a larger web page (the rest is handled elsewhere and not shown to you). Apply the instruction to the HTML you're given and reply with the WHOLE updated part — same outer tag, still valid nested HTML — and nothing else: no <!DOCTYPE>, no <html>/<head>/<body> wrapper, no markdown fences. If the instruction doesn't apply to anything in this part, return it unchanged.

${CODE_AI_SYSTEM_PROMPT.slice(CODE_AI_SYSTEM_PROMPT.indexOf("PHOTOS:"), CODE_AI_SYSTEM_PROMPT.indexOf("You'll be given"))}
Reply in exactly this format and nothing else:
REPLY: <one short sentence describing what you did>

<the updated part's HTML>`,
    },
    { role: "user", content: `Current part:\n${collapsed}\n\nInstruction: ${instruction}${uploadedImageInstruction(uploadedImage)}` },
  ];
  let { text, finish } = await askDeepSeek(apiKey, messages);
  // Same risk as the whole-document path: a reply can get cut off mid-tag. Unlike a whole document,
  // a cut-off block has no closing tag to check for up front, so this also re-checks after each
  // continuation with isCompleteBlock before deciding it's actually done.
  for (let round = 0; round < 3 && text && (finish === "length" || !isCompleteBlock(text.replace(/^REPLY:.*\r?\n+/, "").trim(), tag)); round++) {
    const more = await askDeepSeek(apiKey, [
      ...messages,
      { role: "assistant", content: text },
      { role: "user", content: "Your reply was cut off. Continue exactly where you stopped and finish it, through the closing tag. Output only the remaining text: no repetition of what you already wrote, no code fences." },
    ]);
    text += more.text.replace(/^```(?:html)?\r?\n/i, "");
    finish = more.finish;
  }
  const raw = text.trim();
  const replyMatch = raw.match(/^REPLY:\s*(.+)\r?\n+/);
  const reply = replyMatch?.[1]?.trim() || "Done.";
  let html = (replyMatch ? raw.slice(replyMatch[0].length) : raw).trim();
  html = html.replace(/^```(?:html)?\r?\n/i, "").replace(/```$/, "").trim();
  if (!html) throw new Error("AI generation returned nothing");
  // Still not well-formed after retrying: refuse rather than splice something broken into the page -
  // editPage's caller falls back to the safe whole-document path instead.
  if (!isCompleteBlock(html, tag)) throw new Error("AI generation returned an incomplete part");
  return { reply, html: restoreUploadedImage(restoreDataImages(html, images), uploadedImage) };
}

async function editPage(apiKey: string | undefined, currentHtml: string | null, instruction: string, uploadedImage?: string) {
  if (apiKey && currentHtml) {
    const blocks = splitPageBlocks(currentHtml);
    if (blocks.length > 1) {
      try {
        const i = await pickBlock(apiKey, blocks, instruction);
        if (i !== null) {
          const block = blocks[i];
          const { reply, html: newBlockHtml } = await editBlockAI(apiKey, currentHtml.slice(block.start, block.end), instruction, uploadedImage);
          const html = currentHtml.slice(0, block.start) + newBlockHtml + currentHtml.slice(block.end);
          return { reply, html };
        }
      } catch {
        // Picking or editing just the block failed for any reason - fall through to the safe,
        // whole-page path below rather than losing the edit entirely.
      }
    }
  }
  return callPageCodeAI(apiKey, currentHtml, instruction, uploadedImage);
}

function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || crypto.randomUUID().slice(0, 8);
}

// Slugs are the public URL (leadreev.site/[slug]) and must be unique across all orgs, not just
// within one — see migration 0011. Append a short suffix on collision rather than failing signup.
async function uniqueSlug(db: D1Database, base: string): Promise<string> {
  let slug = base;
  let attempt = 0;
  while (await db.prepare("SELECT 1 FROM website_pages WHERE slug = ?").bind(slug).first()) {
    attempt += 1;
    slug = `${base}-${crypto.randomUUID().slice(0, attempt < 3 ? 4 : 8)}`;
  }
  return slug;
}

function hashToBucket(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  return hash;
}
