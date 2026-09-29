import type { D1Database } from "@cloudflare/workers-types";
import { createWebsite, applyWebsiteTemplate, getWebsite } from "./websites";
import { createAutomation } from "./automations";

export async function listTemplates(db: D1Database, kind?: string, category?: string) {
  let query = "SELECT * FROM templates";
  const conditions: string[] = [];
  const params: unknown[] = [];
  if (kind) {
    conditions.push("kind = ?");
    params.push(kind);
  }
  if (category) {
    conditions.push("category = ?");
    params.push(category);
  }
  if (conditions.length) query += ` WHERE ${conditions.join(" AND ")}`;
  const { results } = await db.prepare(query).bind(...params).all();
  return results;
}

export async function getTemplate(db: D1Database, templateId: string) {
  return db.prepare("SELECT kind FROM templates WHERE id = ?").bind(templateId).first<{ kind: string }>();
}

export async function seedTemplate(
  db: D1Database,
  input: { kind: "website" | "automation"; category: string; name: string; description: string; definition: unknown }
) {
  const id = crypto.randomUUID();
  await db
    .prepare("INSERT INTO templates (id, kind, category, name, description, definition, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(id, input.kind, input.category, input.name, input.description, JSON.stringify(input.definition), Date.now())
    .run();
  return { id };
}

export async function useTemplate(db: D1Database, organizationId: string, templateId: string) {
  const template = await db.prepare("SELECT * FROM templates WHERE id = ?").bind(templateId).first<{ kind: string; name: string; definition: string }>();
  if (!template) throw new Error("template not found");
  const definition = JSON.parse(template.definition);

  if (template.kind === "website") {
    const website = await createWebsite(db, organizationId, `${template.name} (copy)`);
    const page = (website as { pages: { id: string; slug: string }[] }).pages[0];
    const websiteId = (website as unknown as { id: string }).id;
    // definition.html (+ optional definition.pages): a full static site (like the AI builder's own
    // output, with data-slot="form"/"booking" placeholders the owner connects from the editor), one
    // page per definition.pages entry. definition.blocks: the older structured-block editor.
    if (page && (definition.html || definition.blocks)) {
      const { results: subPages } = await db
        .prepare("SELECT slug, title, position, html FROM template_pages WHERE template_id = ? ORDER BY position ASC")
        .bind(templateId)
        .all<{ slug: string; title: string; position: number; html: string }>();
      await applyWebsiteTemplate(db, organizationId, websiteId, page.id, page.slug, definition, subPages);
      return getWebsite(db, organizationId, websiteId);
    }
    return website;
  }

  if (template.kind === "automation") {
    return createAutomation(db, organizationId, {
      name: `${template.name} (copy)`,
      triggerType: definition.triggerType,
      conditions: definition.conditions,
      actions: definition.actions,
    });
  }

  throw new Error("unknown template kind");
}
