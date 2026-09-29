import type { D1Database } from "@cloudflare/workers-types";
import { createWebsite, updateWebsitePage, getWebsite } from "./websites";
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
    const page = (website as { pages: { id: string }[] }).pages[0];
    if (page && definition.blocks) {
      await updateWebsitePage(db, organizationId, page.id, { blocks: definition.blocks });
      return getWebsite(db, organizationId, (website as unknown as { id: string }).id);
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
