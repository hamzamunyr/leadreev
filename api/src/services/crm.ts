import type { D1Database } from "@cloudflare/workers-types";
import { checkLimit } from "./billing";

export interface Contact {
  id: string;
  organization_id: string;
  pipeline_stage_id: string;
  name: string;
  email: string | null;
  phone: string | null;
  source: string | null;
  custom_fields: string;
  created_at: number;
  updated_at: number;
}

async function logActivity(
  db: D1Database,
  organizationId: string,
  contactId: string,
  type: string,
  data: Record<string, unknown> = {}
) {
  await db
    .prepare("INSERT INTO contact_activity (id, organization_id, contact_id, type, data, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(crypto.randomUUID(), organizationId, contactId, type, JSON.stringify(data), Date.now())
    .run();
}

export async function listPipelineStages(db: D1Database, organizationId: string) {
  const { results } = await db
    .prepare("SELECT * FROM pipeline_stages WHERE organization_id = ? ORDER BY position ASC")
    .bind(organizationId)
    .all();
  return results;
}

// Fields a new workspace starts with (existing ones got the same set from migration 0021).
export const DEFAULT_CONTACT_FIELDS: { name: string; type: "text" | "number" }[] = [
  { name: "Company", type: "text" },
  { name: "Job title", type: "text" },
  { name: "Website", type: "text" },
  { name: "Industry", type: "text" },
  { name: "Location", type: "text" },
  { name: "Deal value", type: "number" },
];

export async function listContactFields(db: D1Database, organizationId: string) {
  const { results } = await db.prepare("SELECT * FROM contact_fields WHERE organization_id = ? ORDER BY position ASC").bind(organizationId).all<{ id: string; name: string; type: string; options: string | null; position: number }>();
  return results.map((f) => ({ ...f, options: f.options ? (JSON.parse(f.options) as string[]) : [] }));
}

export async function createContactField(
  db: D1Database,
  organizationId: string,
  input: { name: string; type: string; options?: string[] }
) {
  const name = (input.name ?? "").trim();
  if (!name) throw new Error("Field name is required");
  if (name.length > 40) throw new Error("Field name must be 40 characters or fewer");
  if (!["text", "number", "dropdown"].includes(input.type)) throw new Error("Invalid field type");
  const options = input.type === "dropdown" ? [...new Set((input.options ?? []).map((o) => o.trim()).filter(Boolean))] : [];
  if (input.type === "dropdown" && options.length < 2) throw new Error("A dropdown needs at least two options");
  const existing = await listContactFields(db, organizationId);
  if (existing.some((f) => f.name.toLowerCase() === name.toLowerCase())) throw new Error("A field with that name already exists");
  const id = crypto.randomUUID();
  const position = existing.length;
  await db
    .prepare("INSERT INTO contact_fields (id, organization_id, name, type, options, position, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(id, organizationId, name, input.type, options.length ? JSON.stringify(options) : null, position, Date.now())
    .run();
  return { id, name, type: input.type, options, position };
}

// Removes the field from every lead's form; values already saved on leads are left in place.
export async function deleteContactField(db: D1Database, organizationId: string, id: string) {
  const res = await db.prepare("DELETE FROM contact_fields WHERE id = ? AND organization_id = ?").bind(id, organizationId).run();
  if (!res.meta.changes) throw new Error("field not found");
}

export async function createPipelineStage(db: D1Database, organizationId: string, name: string) {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("name is required");
  const last = await db.prepare("SELECT MAX(position) AS p FROM pipeline_stages WHERE organization_id = ?").bind(organizationId).first<{ p: number | null }>();
  const id = crypto.randomUUID();
  await db
    .prepare("INSERT INTO pipeline_stages (id, organization_id, name, position, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(id, organizationId, trimmed, (last?.p ?? -1) + 1, Date.now())
    .run();
  return { id, name: trimmed, position: (last?.p ?? -1) + 1 };
}

export async function renamePipelineStage(db: D1Database, organizationId: string, id: string, name: string) {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("name is required");
  const res = await db.prepare("UPDATE pipeline_stages SET name = ? WHERE id = ? AND organization_id = ?").bind(trimmed, id, organizationId).run();
  if (!res.meta.changes) throw new Error("stage not found");
  return { id, name: trimmed };
}

export async function reorderPipelineStages(db: D1Database, organizationId: string, ids: string[]) {
  const current = await listPipelineStages(db, organizationId);
  if (ids.length !== current.length || !current.every((s) => ids.includes((s as { id: string }).id))) throw new Error("ids must list every stage exactly once");
  await db.batch(ids.map((id, i) => db.prepare("UPDATE pipeline_stages SET position = ? WHERE id = ? AND organization_id = ?").bind(i, id, organizationId)));
}

// Leads in a deleted stage have to go somewhere, so the caller names the stage to move them to.
export async function deletePipelineStage(db: D1Database, organizationId: string, id: string, moveToId?: string) {
  const stages = await listPipelineStages(db, organizationId);
  if (!stages.some((s) => (s as { id: string }).id === id)) throw new Error("stage not found");
  if (stages.length <= 1) throw new Error("A pipeline needs at least one stage");
  const count = await db.prepare("SELECT COUNT(*) AS c FROM contacts WHERE pipeline_stage_id = ?").bind(id).first<{ c: number }>();
  if ((count?.c ?? 0) > 0) {
    if (!moveToId || moveToId === id || !stages.some((s) => (s as { id: string }).id === moveToId)) throw new Error("Choose a stage to move this stage's leads to");
    await db.prepare("UPDATE contacts SET pipeline_stage_id = ?, updated_at = ? WHERE pipeline_stage_id = ? AND organization_id = ?").bind(moveToId, Date.now(), id, organizationId).run();
  }
  await db.prepare("DELETE FROM pipeline_stages WHERE id = ? AND organization_id = ?").bind(id, organizationId).run();
}

export async function listContacts(db: D1Database, organizationId: string, filters: { stageId?: string; tagId?: string; search?: string } = {}) {
  let query = `SELECT DISTINCT c.* FROM contacts c`;
  const conditions = ["c.organization_id = ?"];
  const params: unknown[] = [organizationId];

  if (filters.tagId) {
    query += ` JOIN contact_tags ct ON ct.contact_id = c.id`;
    conditions.push("ct.tag_id = ?");
    params.push(filters.tagId);
  }
  if (filters.stageId) {
    conditions.push("c.pipeline_stage_id = ?");
    params.push(filters.stageId);
  }
  if (filters.search) {
    conditions.push("(c.name LIKE ? OR c.email LIKE ?)");
    params.push(`%${filters.search}%`, `%${filters.search}%`);
  }

  query += ` WHERE ${conditions.join(" AND ")} ORDER BY c.created_at DESC`;
  const { results } = await db.prepare(query).bind(...params).all<Contact>();

  // Board cards and list rows show each lead's tags, so attach tag ids here rather than one request per lead.
  const { results: links } = await db
    .prepare("SELECT ct.contact_id, ct.tag_id FROM contact_tags ct JOIN contacts c ON c.id = ct.contact_id WHERE c.organization_id = ?")
    .bind(organizationId)
    .all<{ contact_id: string; tag_id: string }>();
  const byContact = new Map<string, string[]>();
  for (const l of links) byContact.set(l.contact_id, [...(byContact.get(l.contact_id) ?? []), l.tag_id]);
  return results.map((c) => ({ ...c, tag_ids: byContact.get(c.id) ?? [] }));
}

// A stage id from a request or an automation must belong to the same workspace.
async function assertOwnStage(db: D1Database, organizationId: string, stageId: string) {
  const row = await db.prepare("SELECT id FROM pipeline_stages WHERE id = ? AND organization_id = ?").bind(stageId, organizationId).first();
  if (!row) throw new Error("pipeline stage not found");
}

export async function createContact(
  db: D1Database,
  organizationId: string,
  input: { name: string; email?: string; phone?: string; source?: string; pipelineStageId?: string; customFields?: Record<string, unknown> }
) {
  if (typeof input.name !== "string" || !input.name.trim()) throw new Error("name is required");
  let stageId = input.pipelineStageId;
  if (stageId) await assertOwnStage(db, organizationId, stageId);
  if (!stageId) {
    const firstStage = await db
      .prepare("SELECT id FROM pipeline_stages WHERE organization_id = ? ORDER BY position ASC LIMIT 1")
      .bind(organizationId)
      .first<{ id: string }>();
    if (!firstStage) throw new Error("no pipeline stages configured for this organization");
    stageId = firstStage.id;
  }

  const id = crypto.randomUUID();
  const now = Date.now();
  await db
    .prepare(
      `INSERT INTO contacts (id, organization_id, pipeline_stage_id, name, email, phone, source, custom_fields, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(id, organizationId, stageId, input.name, input.email ?? null, input.phone ?? null, input.source ?? null, JSON.stringify(input.customFields ?? {}), now, now)
    .run();

  await logActivity(db, organizationId, id, "created", { name: input.name });
  return getContact(db, organizationId, id);
}

export async function getContact(db: D1Database, organizationId: string, contactId: string) {
  return db
    .prepare("SELECT * FROM contacts WHERE id = ? AND organization_id = ?")
    .bind(contactId, organizationId)
    .first<Contact>();
}

export async function updateContact(
  db: D1Database,
  organizationId: string,
  contactId: string,
  input: Partial<{ name: string; email: string; phone: string; source: string; pipelineStageId: string; customFields: Record<string, unknown> }>
) {
  const existing = await getContact(db, organizationId, contactId);
  if (!existing) throw new Error("contact not found");

  if (input.pipelineStageId) await assertOwnStage(db, organizationId, input.pipelineStageId);
  if (input.pipelineStageId && input.pipelineStageId !== existing.pipeline_stage_id) {
    await logActivity(db, organizationId, contactId, "stage_changed", { from: existing.pipeline_stage_id, to: input.pipelineStageId });
  }

  await db
    .prepare(
      `UPDATE contacts SET
        name = ?, email = ?, phone = ?, source = ?, pipeline_stage_id = ?, custom_fields = ?, updated_at = ?
       WHERE id = ? AND organization_id = ?`
    )
    .bind(
      input.name ?? existing.name,
      input.email ?? existing.email,
      input.phone ?? existing.phone,
      input.source ?? existing.source,
      input.pipelineStageId ?? existing.pipeline_stage_id,
      input.customFields ? JSON.stringify(input.customFields) : existing.custom_fields,
      Date.now(),
      contactId,
      organizationId
    )
    .run();

  return getContact(db, organizationId, contactId);
}

export async function deleteContact(db: D1Database, organizationId: string, contactId: string) {
  await db.batch([
    db.prepare("DELETE FROM contact_tags WHERE contact_id = ? AND contact_id IN (SELECT id FROM contacts WHERE organization_id = ?)").bind(contactId, organizationId),
    db.prepare("DELETE FROM contact_notes WHERE contact_id = ? AND organization_id = ?").bind(contactId, organizationId),
    db.prepare("DELETE FROM contact_activity WHERE contact_id = ? AND organization_id = ?").bind(contactId, organizationId),
    db.prepare("DELETE FROM contacts WHERE id = ? AND organization_id = ?").bind(contactId, organizationId),
  ]);
}

export async function addTag(db: D1Database, organizationId: string, contactId: string, tagId: string) {
  const owned = await db
    .prepare(
      `SELECT c.id FROM contacts c
       JOIN tags t ON t.organization_id = c.organization_id
       WHERE c.id = ? AND c.organization_id = ? AND t.id = ?`
    )
    .bind(contactId, organizationId, tagId)
    .first();
  if (!owned) throw new Error("contact or tag not found");
  await db.prepare("INSERT OR IGNORE INTO contact_tags (contact_id, tag_id) VALUES (?, ?)").bind(contactId, tagId).run();
  await logActivity(db, organizationId, contactId, "tag_added", { tagId });
}

export async function removeTag(db: D1Database, organizationId: string, contactId: string, tagId: string) {
  const owned = await db
    .prepare(
      `SELECT c.id FROM contacts c
       JOIN tags t ON t.organization_id = c.organization_id
       WHERE c.id = ? AND c.organization_id = ? AND t.id = ?`
    )
    .bind(contactId, organizationId, tagId)
    .first();
  if (!owned) throw new Error("contact or tag not found");
  await db.prepare("DELETE FROM contact_tags WHERE contact_id = ? AND tag_id = ?").bind(contactId, tagId).run();
  await logActivity(db, organizationId, contactId, "tag_removed", { tagId });
}

export async function getContactTagIds(db: D1Database, organizationId: string, contactId: string) {
  const { results } = await db
    .prepare(
      `SELECT ct.tag_id FROM contact_tags ct
       JOIN contacts c ON c.id = ct.contact_id
       WHERE ct.contact_id = ? AND c.organization_id = ?`
    )
    .bind(contactId, organizationId)
    .all<{ tag_id: string }>();
  return results.map((r) => r.tag_id);
}

export async function listTags(db: D1Database, organizationId: string) {
  const { results } = await db.prepare("SELECT * FROM tags WHERE organization_id = ? ORDER BY name ASC").bind(organizationId).all();
  return results;
}

// Keep in sync with TAG_COLORS in the app's Settings/Leads pages.
export const TAG_COLORS = ["#fb923c", "#8b5cf6", "#34d399", "#ec4899", "#3b82f6", "#f43f5e", "#eab308", "#14b8a6", "#84cc16", "#06b6d4", "#6366f1", "#78716c"];

// A tag's name and colour are each unique within a workspace, so a tag is recognisable at a glance.
export async function createTag(db: D1Database, organizationId: string, name: string, color?: string) {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Tag name is required");
  if (trimmed.length > 30) throw new Error("Tag name must be 30 characters or fewer");
  const existing = await listTags(db, organizationId);
  if (existing.some((t) => (t as { name: string }).name.toLowerCase() === trimmed.toLowerCase())) throw new Error("A tag with that name already exists");
  const used = new Set(existing.map((t) => (t as { color: string }).color));
  const chosen = color ?? TAG_COLORS.find((c) => !used.has(c));
  if (!chosen) throw new Error("All tag colours are in use. Delete a tag first.");
  if (!TAG_COLORS.includes(chosen)) throw new Error("Invalid tag colour");
  if (used.has(chosen)) throw new Error("That colour is already used by another tag");
  const id = crypto.randomUUID();
  await db
    .prepare("INSERT INTO tags (id, organization_id, name, color, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(id, organizationId, trimmed, chosen, Date.now())
    .run();
  return { id, organizationId, name: trimmed, color: chosen };
}

export async function deleteTag(db: D1Database, organizationId: string, tagId: string) {
  const tag = await db.prepare("SELECT id FROM tags WHERE id = ? AND organization_id = ?").bind(tagId, organizationId).first();
  if (!tag) throw new Error("tag not found");
  await db.batch([
    db.prepare("DELETE FROM contact_tags WHERE tag_id = ?").bind(tagId),
    db.prepare("DELETE FROM tags WHERE id = ? AND organization_id = ?").bind(tagId, organizationId),
  ]);
}

export async function addNote(db: D1Database, organizationId: string, contactId: string, userId: string, body: string) {
  const id = crypto.randomUUID();
  const now = Date.now();
  await db
    .prepare("INSERT INTO contact_notes (id, organization_id, contact_id, body, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(id, organizationId, contactId, body, userId, now)
    .run();
  await logActivity(db, organizationId, contactId, "note_added", { noteId: id });
  return { id, organizationId, contactId, body, createdBy: userId, createdAt: now };
}

export async function listRecentActivity(db: D1Database, organizationId: string, limit = 8) {
  const { results } = await db
    .prepare(
      `SELECT a.type, a.data, a.created_at, c.name as contact_name
       FROM contact_activity a JOIN contacts c ON c.id = a.contact_id
       WHERE a.organization_id = ?
       ORDER BY a.created_at DESC LIMIT ?`
    )
    .bind(organizationId, limit)
    .all();
  return results;
}

export async function getContactTimeline(db: D1Database, organizationId: string, contactId: string) {
  const [notes, activity] = await Promise.all([
    db.prepare("SELECT * FROM contact_notes WHERE contact_id = ? AND organization_id = ? ORDER BY created_at DESC").bind(contactId, organizationId).all(),
    db.prepare("SELECT * FROM contact_activity WHERE contact_id = ? AND organization_id = ? ORDER BY created_at DESC").bind(contactId, organizationId).all(),
  ]);
  return { notes: notes.results, activity: activity.results };
}

// --- CSV import/export ---

export function parseCsv(text: string): { headers: string[]; rows: string[][] } {
  // Handles quoted cells: commas, doubled quotes ("") and line breaks inside quotes.
  const records: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell.trim()); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell.trim()); cell = "";
      if (row.some((c) => c !== "")) records.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell.trim());
  if (row.some((c) => c !== "")) records.push(row);
  const [headers = [], ...rows] = records;
  return { headers, rows };
}

export async function importCsv(
  db: D1Database,
  organizationId: string,
  headers: string[],
  rows: string[][],
  columnMap: { name: string; email?: string; phone?: string }
) {
  const nameIdx = headers.indexOf(columnMap.name);
  const emailIdx = columnMap.email ? headers.indexOf(columnMap.email) : -1;
  const phoneIdx = columnMap.phone ? headers.indexOf(columnMap.phone) : -1;
  if (nameIdx === -1) throw new Error("name column not found in CSV");

  let imported = 0;
  let skipped = 0;
  const { limit, used } = await checkLimit(db, organizationId, "leads");
  for (const row of rows) {
    if (used + imported >= limit) { skipped++; continue; } // free plan lead limit
    const name = row[nameIdx];
    const email = emailIdx >= 0 ? row[emailIdx] : undefined;
    if (!name) {
      skipped++;
      continue;
    }
    if (email) {
      const dup = await db.prepare("SELECT id FROM contacts WHERE organization_id = ? AND email = ?").bind(organizationId, email).first();
      if (dup) {
        skipped++;
        continue;
      }
    }
    await createContact(db, organizationId, { name, email, phone: phoneIdx >= 0 ? row[phoneIdx] : undefined, source: "csv_import" });
    imported++;
  }
  return { imported, skipped };
}

export async function exportCsv(db: D1Database, organizationId: string): Promise<string> {
  const contacts = (await listContacts(db, organizationId)) as unknown as Contact[];
  const header = "name,email,phone,source,created_at";
  const lines = contacts.map((c) => [c.name, c.email ?? "", c.phone ?? "", c.source ?? "", new Date(c.created_at).toISOString()].map(csvEscape).join(","));
  return [header, ...lines].join("\n");
}

function csvEscape(value: string): string {
  // A cell starting with = + - @ is run as a formula by Excel/Sheets; a leading quote defuses it.
  if (/^[=+\-@\t\r]/.test(value)) value = `'${value}`;
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

// --- Duplicate detection + merge ---

export async function findDuplicates(db: D1Database, organizationId: string) {
  const { results } = await db
    .prepare(
      `SELECT email, GROUP_CONCAT(id) as ids, COUNT(*) as count
       FROM contacts
       WHERE organization_id = ? AND email IS NOT NULL AND email != ''
       GROUP BY email
       HAVING COUNT(*) > 1`
    )
    .bind(organizationId)
    .all<{ email: string; ids: string; count: number }>();
  return results.map((r) => ({ email: r.email, contactIds: r.ids.split(",") }));
}

export async function mergeContacts(db: D1Database, organizationId: string, primaryId: string, duplicateId: string) {
  const primary = await getContact(db, organizationId, primaryId);
  const duplicate = await getContact(db, organizationId, duplicateId);
  if (!primary || !duplicate) throw new Error("contact not found");

  await db.batch([
    db.prepare("UPDATE contact_notes SET contact_id = ? WHERE contact_id = ?").bind(primaryId, duplicateId),
    db.prepare("UPDATE contact_activity SET contact_id = ? WHERE contact_id = ?").bind(primaryId, duplicateId),
    db.prepare("INSERT OR IGNORE INTO contact_tags (contact_id, tag_id) SELECT ?, tag_id FROM contact_tags WHERE contact_id = ?").bind(primaryId, duplicateId),
    db.prepare("DELETE FROM contact_tags WHERE contact_id = ?").bind(duplicateId),
    db
      .prepare(
        `UPDATE contacts SET
          phone = COALESCE(NULLIF(phone, ''), ?),
          updated_at = ?
         WHERE id = ?`
      )
      .bind(duplicate.phone, Date.now(), primaryId),
    db.prepare("DELETE FROM contacts WHERE id = ?").bind(duplicateId),
  ]);

  await logActivity(db, organizationId, primaryId, "merged", { mergedContactId: duplicateId });
  return getContact(db, organizationId, primaryId);
}
