import type { D1Database } from "@cloudflare/workers-types";
import { createContact } from "./crm";
import { notify } from "./notifications";

// Field types the builder offers and the public renderer knows how to draw.
export const FIELD_TYPES = [
  "short_text", "long_text", "email", "dropdown", "checkbox", "date",
  "number", "phone", "url", "time", "radio",
] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

export interface FormField {
  id: string;
  label: string;
  type: FieldType;
  placeholder?: string;
  required?: boolean;
  options?: string[]; // dropdown and radio
  min?: number; // number only
  max?: number; // number only
}

interface FormRow {
  id: string;
  organization_id: string;
  name: string;
  title: string | null;
  subtitle: string | null;
  fields: string;
  status: string;
  color: string;
  color_secondary: string;
  color_text: string;
  color_card: string;
  created_at: number;
  updated_at: number;
}

function parse(row: FormRow) {
  return { ...row, fields: JSON.parse(row.fields) as FormField[] };
}

async function hashDeletionToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

// The list needs a response count and a last-response time per form; doing that as one grouped
// join keeps it to a single query instead of one per row.
export async function listForms(db: D1Database, organizationId: string) {
  const { results } = await db
    .prepare(
      `SELECT f.*, COUNT(r.id) AS response_count, MAX(r.created_at) AS last_response_at
       FROM forms f
       LEFT JOIN form_responses r ON r.form_id = f.id
       WHERE f.organization_id = ?
       GROUP BY f.id
       ORDER BY f.updated_at DESC`
    )
    .bind(organizationId)
    .all<FormRow & { response_count: number; last_response_at: number | null }>();
  return results.map((r) => ({ ...parse(r), response_count: r.response_count, last_response_at: r.last_response_at }));
}

export async function getForm(db: D1Database, organizationId: string, formId: string) {
  const row = await db.prepare("SELECT * FROM forms WHERE id = ? AND organization_id = ?").bind(formId, organizationId).first<FormRow>();
  return row ? parse(row) : null;
}

const DEFAULT_FIELDS: FormField[] = [
  { id: "name", label: "Full name", type: "short_text", placeholder: "Your name", required: true },
  { id: "email", label: "Work email", type: "email", placeholder: "you@company.com", required: true },
];

export async function createForm(db: D1Database, organizationId: string, name: string) {
  const id = crypto.randomUUID();
  const now = Date.now();
  await db
    .prepare(
      `INSERT INTO forms (id, organization_id, name, title, fields, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'draft', ?, ?)`
    )
    .bind(id, organizationId, name, name, JSON.stringify(DEFAULT_FIELDS), now, now)
    .run();
  return getForm(db, organizationId, id);
}

export async function updateForm(
  db: D1Database,
  organizationId: string,
  formId: string,
  input: Partial<{ name: string; title: string; subtitle: string; fields: FormField[]; status: "draft" | "published"; color: string; colorSecondary: string; colorText: string; colorCard: string }>
) {
  for (const c of [input.color, input.colorSecondary, input.colorText, input.colorCard]) {
    if (c !== undefined && !/^#[0-9a-fA-F]{6}$/.test(c)) throw new Error("Colors must be hex values like #292929");
  }
  const existing = await db.prepare("SELECT * FROM forms WHERE id = ? AND organization_id = ?").bind(formId, organizationId).first<FormRow>();
  if (!existing) throw new Error("form not found");

  await db
    .prepare("UPDATE forms SET name = ?, title = ?, subtitle = ?, fields = ?, status = ?, color = ?, color_secondary = ?, color_text = ?, color_card = ?, updated_at = ? WHERE id = ? AND organization_id = ?")
    .bind(
      input.name ?? existing.name,
      input.title ?? existing.title,
      input.subtitle ?? existing.subtitle,
      input.fields ? JSON.stringify(input.fields) : existing.fields,
      input.status ?? existing.status,
      input.color?.toLowerCase() ?? existing.color,
      input.colorSecondary?.toLowerCase() ?? existing.color_secondary,
      input.colorText?.toLowerCase() ?? existing.color_text,
      input.colorCard?.toLowerCase() ?? existing.color_card,
      Date.now(),
      formId,
      organizationId
    )
    .run();

  return getForm(db, organizationId, formId);
}

export async function deleteForm(db: D1Database, organizationId: string, formId: string) {
  const form = await db.prepare("SELECT id FROM forms WHERE id = ? AND organization_id = ?").bind(formId, organizationId).first();
  if (!form) throw new Error("form not found");
  await db.batch([
    db.prepare("DELETE FROM form_responses WHERE form_id = ? AND organization_id = ?").bind(formId, organizationId),
    db.prepare("DELETE FROM form_delete_tokens WHERE form_id = ? AND organization_id = ?").bind(formId, organizationId),
    db.prepare("DELETE FROM forms WHERE id = ? AND organization_id = ?").bind(formId, organizationId),
  ]);
  return { ok: true };
}

export async function createFormDeleteToken(db: D1Database, organizationId: string, formId: string) {
  const form = await db.prepare("SELECT id FROM forms WHERE id = ? AND organization_id = ?").bind(formId, organizationId).first();
  if (!form) throw new Error("form not found");

  const token = crypto.randomUUID();
  const expiresAt = Date.now() + 15 * 60 * 1000;
  await db
    .prepare("INSERT INTO form_delete_tokens (token_hash, form_id, organization_id, expires_at, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(await hashDeletionToken(token), formId, organizationId, expiresAt, Date.now())
    .run();
  return { token, expiresAt };
}

export async function deleteFormWithToken(db: D1Database, formId: string, token: string) {
  const tokenHash = await hashDeletionToken(token);
  const row = await db
    .prepare(
      "SELECT token_hash, organization_id FROM form_delete_tokens WHERE token_hash = ? AND form_id = ? AND expires_at > ? AND used_at IS NULL"
    )
    .bind(tokenHash, formId, Date.now())
    .first<{ token_hash: string; organization_id: string }>();
  if (!row) throw new Error("invalid or expired delete token");

  const claimed = await db
    .prepare("UPDATE form_delete_tokens SET used_at = ? WHERE token_hash = ? AND used_at IS NULL")
    .bind(Date.now(), tokenHash)
    .run();
  if (claimed.meta.changes !== 1) throw new Error("invalid or expired delete token");
  return deleteForm(db, row.organization_id, formId);
}

export async function listResponses(db: D1Database, organizationId: string, formId: string) {
  const { results } = await db
    .prepare("SELECT * FROM form_responses WHERE form_id = ? AND organization_id = ? ORDER BY created_at DESC LIMIT 200")
    .bind(formId, organizationId)
    .all<{ id: string; answers: string; created_at: number; contact_id: string | null }>();
  return results.map((r) => ({ ...r, answers: JSON.parse(r.answers) as Record<string, string> }));
}

// Public: anyone can submit a published form. Unpublished forms are not reachable so a draft
// can be edited without collecting real submissions.
export async function getPublicForm(db: D1Database, formId: string) {
  const row = await db.prepare("SELECT * FROM forms WHERE id = ? AND status = 'published'").bind(formId).first<FormRow>();
  return row ? parse(row) : null;
}

// Only the types with a checkable shape are validated; free-text types accept anything.
function validateAnswer(field: FormField, value: string) {
  if (field.type === "number") {
    const n = Number(value);
    if (!Number.isFinite(n)) throw new Error(`${field.label} must be a number`);
    if (field.min !== undefined && n < field.min) throw new Error(`${field.label} must be at least ${field.min}`);
    if (field.max !== undefined && n > field.max) throw new Error(`${field.label} must be at most ${field.max}`);
  } else if (field.type === "url") {
    let ok = false;
    try {
      ok = ["http:", "https:"].includes(new URL(value).protocol);
    } catch {}
    if (!ok) throw new Error(`${field.label} must be a valid web address (https://...)`);
  } else if (field.type === "phone") {
    if (!/^\+?[0-9 ()\-.]{6,20}$/.test(value)) throw new Error(`${field.label} must be a valid phone number`);
  } else if (field.type === "dropdown" || field.type === "radio") {
    if (!(field.options ?? []).includes(value)) throw new Error(`${field.label} has an invalid choice`);
  }
}

// The name and email are already collected by the booking page itself, so a form attached to an
// event type only asks the remaining questions.
function isIdentityField(f: FormField) {
  return f.type === "email" || f.id === "name" || f.label.toLowerCase().includes("name");
}

export async function getBookingForm(db: D1Database, organizationId: string, formId: string) {
  const row = await db.prepare("SELECT * FROM forms WHERE id = ? AND organization_id = ?").bind(formId, organizationId).first<FormRow>();
  if (!row) return null;
  const form = parse(row);
  return { id: form.id, title: form.title || form.name, subtitle: form.subtitle, fields: form.fields.filter((f) => !isIdentityField(f)) };
}

export function validateAnswers(fields: FormField[], answers: Record<string, string>) {
  for (const field of fields) {
    const value = answers[field.id]?.trim() ?? "";
    if (field.required && !value) throw new Error(`${field.label} is required`);
    if (value) validateAnswer(field, value);
  }
}

// Stores a booking's form answers as a response, tied to the booking's lead (no second lead is created).
export async function recordBookingResponse(
  db: D1Database,
  organizationId: string,
  formId: string,
  contactId: string | null,
  answers: Record<string, string>
) {
  await db
    .prepare("INSERT INTO form_responses (id, form_id, organization_id, contact_id, answers, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(crypto.randomUUID(), formId, organizationId, contactId, JSON.stringify(answers), Date.now())
    .run();
}

export async function submitForm(db: D1Database, formId: string, answers: Record<string, string>) {
  const form = await db.prepare("SELECT * FROM forms WHERE id = ? AND status = 'published'").bind(formId).first<FormRow>();
  if (!form) throw new Error("form not found");
  if (!answers || typeof answers !== "object" || Array.isArray(answers) || JSON.stringify(answers).length > 20_000) throw new Error("invalid submission");
  answers = Object.fromEntries(Object.entries(answers).map(([k, v]) => [k, typeof v === "string" ? v : String(v ?? "")]));

  const fields = JSON.parse(form.fields) as FormField[];
  for (const field of fields) {
    const value = answers[field.id]?.trim() ?? "";
    if (field.required && !value) throw new Error(`${field.label} is required`);
    if (value) validateAnswer(field, value);
  }

  // A submission is a lead: mirror the website form behaviour so both funnels feed the same CRM.
  const emailField = fields.find((f) => f.type === "email");
  const nameField = fields.find((f) => f.id === "name" || f.label.toLowerCase().includes("name"));
  const phoneField = fields.find((f) => f.type === "phone");
  const email = emailField ? answers[emailField.id] : undefined;
  const contact = await createContact(db, form.organization_id, {
    name: (nameField ? answers[nameField.id] : undefined) || email || "Unknown",
    email,
    phone: phoneField ? answers[phoneField.id] || undefined : undefined,
    source: "form",
    // Every other answer rides along on the lead, keyed by the question it answered.
    customFields: Object.fromEntries(fields.filter((f) => answers[f.id]?.trim()).map((f) => [f.label, answers[f.id]])),
  });

  await db
    .prepare("INSERT INTO form_responses (id, form_id, organization_id, contact_id, answers, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(crypto.randomUUID(), formId, form.organization_id, (contact as { id?: string })?.id ?? null, JSON.stringify(answers), Date.now())
    .run();

  await notify(db, form.organization_id, {
    type: "lead",
    title: `New lead from "${form.name}"`,
    body: [nameField ? answers[nameField.id] : undefined, email].filter(Boolean).join(" · ") || undefined,
    link: "/dashboard/crm",
  });

  return { ok: true };
}
