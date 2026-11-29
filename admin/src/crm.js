// The admin CRM: Lead Reev's own sales pipeline. Same ideas as the app's CRM (stages, contacts, tags, notes, activity,
// CSV in and out), kept in ADMIN_DB so it never mixes with customers' data. Free-site form leads are pulled in as contacts.
const FIELDS = ["Company", "Job title", "Website", "Industry", "Location", "Deal value"]; // same starting fields as the app
const COLORS = ["gray", "red", "orange", "yellow", "green", "blue", "purple", "pink"];
const FREE_SITE_TAG = "tag-free-site";

const text = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const jsonRes = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer" },
  });
const err = (message, status = 400) => jsonRes({ error: message }, status);
const cleanFields = (obj) => {
  const out = {};
  for (const k of FIELDS) if (obj && typeof obj[k] === "string" && obj[k].trim()) out[k] = obj[k].trim().slice(0, 200);
  return out;
};
const csvCell = (v) => {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
};

function parseCsv(src) {
  const rows = [];
  let row = [], cell = "", q = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (q) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((c) => c.trim())) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim())) rows.push(row);
  return rows;
}

const chunks = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

async function firstStageId(env) {
  return (await env.ADMIN_DB.prepare("SELECT id FROM crm_stages ORDER BY position ASC LIMIT 1").first())?.id;
}

const activity = (env, contactId, type, data = {}) =>
  env.ADMIN_DB.prepare("INSERT INTO crm_activity (id, contact_id, type, data, created_at) VALUES (?, ?, ?, ?, ?)").bind(crypto.randomUUID(), contactId, type, JSON.stringify(data), Date.now());

// Bring in free-site form leads that are not contacts yet (safe to run any number of times).
async function importFreeSiteLeads(env) {
  let leads;
  try {
    leads = (await env.MAIN_DB.prepare("SELECT id, name, business_name, trade, city, phone, created_at FROM local_leads ORDER BY created_at ASC").all()).results;
  } catch {
    return;
  }
  const have = new Set((await env.ADMIN_DB.prepare("SELECT local_lead_id FROM crm_contacts WHERE local_lead_id IS NOT NULL").all()).results.map((r) => r.local_lead_id));
  const fresh = leads.filter((l) => !have.has(l.id));
  if (!fresh.length) return;
  const stage = await firstStageId(env);
  if (!stage) return;
  for (const part of chunks(fresh, 25)) {
    const stmts = [];
    for (const l of part) {
      const id = crypto.randomUUID();
      const fields = cleanFields({ Company: l.business_name, Industry: l.trade, Location: l.city });
      stmts.push(
        env.ADMIN_DB.prepare("INSERT OR IGNORE INTO crm_contacts (id, stage_id, name, email, phone, source, custom_fields, local_lead_id, created_at, updated_at) VALUES (?, ?, ?, NULL, ?, 'Free-site form', ?, ?, ?, ?)")
          .bind(id, stage, text(l.name, 120) || "Unknown", text(l.phone, 40), JSON.stringify(fields), l.id, l.created_at, l.created_at),
        env.ADMIN_DB.prepare("INSERT OR IGNORE INTO crm_contact_tags (contact_id, tag_id) SELECT id, ? FROM crm_contacts WHERE local_lead_id = ?").bind(FREE_SITE_TAG, l.id),
        env.ADMIN_DB.prepare("INSERT INTO crm_activity (id, contact_id, type, data, created_at) SELECT ?, id, 'created', ?, ? FROM crm_contacts WHERE local_lead_id = ? AND NOT EXISTS (SELECT 1 FROM crm_activity a WHERE a.contact_id = crm_contacts.id)")
          .bind(crypto.randomUUID(), JSON.stringify({ source: "Free-site form" }), l.created_at, l.id),
      );
    }
    await env.ADMIN_DB.batch(stmts);
  }
}

async function importSignupAccounts(env) {
  const accounts = (await env.MAIN_DB.prepare(
    `SELECT u.email, o.name AS business_name, u.created_at
     FROM users u
     JOIN organizations o ON o.id = u.organization_id
     WHERE u.role = 'owner' AND u.email_verified = 1
     ORDER BY u.created_at ASC`,
  ).all()).results;
  if (!accounts.length) return;

  const haveEmails = new Set(
    (await env.ADMIN_DB.prepare("SELECT lower(email) AS email FROM crm_contacts WHERE email IS NOT NULL").all())
      .results.map((r) => r.email),
  );
  const stage = await firstStageId(env);
  if (!stage) return;

  const stmts = [];
  for (const account of accounts) {
    const email = text(account.email, 200).toLowerCase();
    if (!email || haveEmails.has(email)) continue;
    haveEmails.add(email);

    const name = text(account.business_name, 120) || email;
    const id = crypto.randomUUID();
    const fields = JSON.stringify(cleanFields({ Company: name }));
    stmts.push(
      env.ADMIN_DB.prepare("INSERT INTO crm_contacts (id, stage_id, name, email, source, custom_fields, created_at, updated_at) VALUES (?, ?, ?, ?, 'Signup', ?, ?, ?)")
        .bind(id, stage, name, email, fields, account.created_at, account.created_at),
      activity(env, id, "created", { source: "Signup" }),
    );
  }
  for (const part of chunks(stmts, 50)) await env.ADMIN_DB.batch(part);
}

function shape(row, tagMap) {
  return { id: row.id, stageId: row.stage_id, name: row.name, email: row.email, phone: row.phone, source: row.source, fields: JSON.parse(row.custom_fields || "{}"), tagIds: tagMap.get(row.id) || [], createdAt: row.created_at, updatedAt: row.updated_at };
}

async function tagMapFor(env) {
  const map = new Map();
  for (const r of (await env.ADMIN_DB.prepare("SELECT contact_id, tag_id FROM crm_contact_tags").all()).results) {
    if (!map.has(r.contact_id)) map.set(r.contact_id, []);
    map.get(r.contact_id).push(r.tag_id);
  }
  return map;
}

const like = (q) => `%${q.replace(/[%_\\]/g, (c) => "\\" + c)}%`;

// Returns a Response for /api/crm/* paths, or null if the path is not a CRM path.
export async function crmRoute(req, env, session, url) {
  const path = url.pathname;
  if (!path.startsWith("/api/crm/")) return null;
  const method = req.method;
  const body = method === "GET" || method === "DELETE" ? {} : await req.json().catch(() => ({}));
  const db = env.ADMIN_DB;
  const id = (re) => path.match(re)?.[1];

  // ---- stages ----
  if (path === "/api/crm/stages" && method === "GET") return jsonRes((await db.prepare("SELECT id, name, position FROM crm_stages ORDER BY position ASC").all()).results);
  if (path === "/api/crm/stages" && method === "POST") {
    const name = text(body.name, 40);
    if (!name) return err("Enter a stage name.");
    const pos = ((await db.prepare("SELECT MAX(position) AS m FROM crm_stages").first()).m ?? -1) + 1;
    await db.prepare("INSERT INTO crm_stages (id, name, position) VALUES (?, ?, ?)").bind(crypto.randomUUID(), name, pos).run();
    return jsonRes({ ok: true });
  }
  let m;
  if ((m = id(/^\/api\/crm\/stages\/([0-9a-z-]+)$/))) {
    if (method === "PATCH") {
      const name = text(body.name, 40);
      if (!name) return err("Enter a stage name.");
      await db.prepare("UPDATE crm_stages SET name = ? WHERE id = ?").bind(name, m).run();
      return jsonRes({ ok: true });
    }
    if (method === "DELETE") {
      const others = (await db.prepare("SELECT id FROM crm_stages WHERE id != ? ORDER BY position ASC").bind(m).all()).results;
      if (!others.length) return err("You need at least one stage.");
      await db.batch([
        db.prepare("UPDATE crm_contacts SET stage_id = ? WHERE stage_id = ?").bind(others[0].id, m), // leads move to the first stage
        db.prepare("DELETE FROM crm_stages WHERE id = ?").bind(m),
      ]);
      return jsonRes({ ok: true });
    }
  }
  if (path === "/api/crm/stages/order" && method === "POST") {
    const ids = Array.isArray(body.ids) ? body.ids.filter((x) => typeof x === "string").slice(0, 50) : [];
    await db.batch(ids.map((sid, i) => db.prepare("UPDATE crm_stages SET position = ? WHERE id = ?").bind(i, sid)));
    return jsonRes({ ok: true });
  }

  // ---- tags ----
  if (path === "/api/crm/tags" && method === "GET") return jsonRes((await db.prepare("SELECT id, name, color FROM crm_tags ORDER BY name ASC").all()).results);
  if (path === "/api/crm/tags" && method === "POST") {
    const name = text(body.name, 30);
    if (!name) return err("Enter a tag name.");
    const color = COLORS.includes(body.color) ? body.color : "gray";
    await db.prepare("INSERT INTO crm_tags (id, name, color) VALUES (?, ?, ?)").bind(crypto.randomUUID(), name, color).run();
    return jsonRes({ ok: true });
  }
  if ((m = id(/^\/api\/crm\/tags\/([0-9a-z-]+)$/)) && method === "DELETE") {
    await db.batch([db.prepare("DELETE FROM crm_contact_tags WHERE tag_id = ?").bind(m), db.prepare("DELETE FROM crm_tags WHERE id = ?").bind(m)]);
    return jsonRes({ ok: true });
  }

  // ---- contacts ----
  if (path === "/api/crm/contacts" && method === "GET") {
    await importSignupAccounts(env);
    await importFreeSiteLeads(env);
    const q = text(url.searchParams.get("q") || "", 100);
    const where = [], args = [];
    if (q) { where.push("(name LIKE ? ESCAPE '\\' OR email LIKE ? ESCAPE '\\' OR phone LIKE ? ESCAPE '\\' OR custom_fields LIKE ? ESCAPE '\\')"); args.push(like(q), like(q), like(q), like(q)); }
    if (url.searchParams.get("stage")) { where.push("stage_id = ?"); args.push(url.searchParams.get("stage")); }
    if (url.searchParams.get("tag")) { where.push("id IN (SELECT contact_id FROM crm_contact_tags WHERE tag_id = ?)"); args.push(url.searchParams.get("tag")); }
    const rows = (await db.prepare(`SELECT * FROM crm_contacts ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY created_at DESC LIMIT 1000`).bind(...args).all()).results;
    const tm = await tagMapFor(env);
    return jsonRes(rows.map((r) => shape(r, tm)));
  }
  if (path === "/api/crm/contacts" && method === "POST") {
    const name = text(body.name, 120);
    if (!name) return err("Enter a name.");
    const stageId = (await db.prepare("SELECT id FROM crm_stages WHERE id = ?").bind(body.stageId || "").first())?.id || (await firstStageId(env));
    const cid = crypto.randomUUID();
    const now = Date.now();
    await db.batch([
      db.prepare("INSERT INTO crm_contacts (id, stage_id, name, email, phone, source, custom_fields, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(cid, stageId, name, text(body.email, 200).toLowerCase() || null, text(body.phone, 40) || null, text(body.source, 60) || "Manual", JSON.stringify(cleanFields(body.fields)), now, now),
      activity(env, cid, "created", { source: text(body.source, 60) || "Manual", by: session.email }),
    ]);
    return jsonRes({ ok: true, id: cid });
  }
  if (path === "/api/crm/export.csv" && method === "GET") {
    const rows = (await db.prepare("SELECT c.*, s.name AS stage FROM crm_contacts c LEFT JOIN crm_stages s ON s.id = c.stage_id ORDER BY c.created_at DESC").all()).results;
    const head = ["Name", "Email", "Phone", "Source", "Stage", ...FIELDS, "Created"];
    const lines = [head.map(csvCell).join(",")].concat(
      rows.map((r) => { const f = JSON.parse(r.custom_fields || "{}"); return [r.name, r.email, r.phone, r.source, r.stage, ...FIELDS.map((k) => f[k]), new Date(r.created_at).toISOString()].map(csvCell).join(","); }),
    );
    return new Response(lines.join("\r\n"), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="lead-reev-crm.csv"', "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
  }
  if (path === "/api/crm/import" && method === "POST") {
    const rows = parseCsv(typeof body.csv === "string" ? body.csv.slice(0, 2_000_000) : "").slice(0, 1001);
    if (rows.length < 2) return err("The file needs a header row and at least one contact.");
    const header = rows[0].map((h) => h.trim().toLowerCase());
    const col = (names) => header.findIndex((h) => names.includes(h));
    const iName = col(["name", "full name"]), iEmail = col(["email", "e-mail"]), iPhone = col(["phone", "phone number"]), iSource = col(["source"]);
    if (iName < 0) return err('The file needs a "Name" column.');
    const stage = await firstStageId(env);
    const haveEmails = new Set((await db.prepare("SELECT email FROM crm_contacts WHERE email IS NOT NULL").all()).results.map((r) => r.email));
    let added = 0, skipped = 0;
    const stmts = [];
    for (const r of rows.slice(1)) {
      const name = text(r[iName] || "", 120);
      const email = iEmail >= 0 ? text(r[iEmail] || "", 200).toLowerCase() : "";
      if (!name || (email && haveEmails.has(email))) { skipped++; continue; }
      if (email) haveEmails.add(email);
      const fields = cleanFields(Object.fromEntries(FIELDS.map((k) => [k, r[header.indexOf(k.toLowerCase())] || ""])));
      const cid = crypto.randomUUID();
      const now = Date.now();
      stmts.push(
        db.prepare("INSERT INTO crm_contacts (id, stage_id, name, email, phone, source, custom_fields, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
          .bind(cid, stage, name, email || null, iPhone >= 0 ? text(r[iPhone] || "", 40) || null : null, (iSource >= 0 ? text(r[iSource] || "", 60) : "") || "Import", JSON.stringify(fields), now, now),
        activity(env, cid, "created", { source: "CSV import", by: session.email }),
      );
      added++;
    }
    for (const part of chunks(stmts, 60)) await db.batch(part);
    return jsonRes({ ok: true, added, skipped });
  }

  if ((m = id(/^\/api\/crm\/contacts\/([0-9a-f-]{36})$/))) {
    const row = await db.prepare("SELECT * FROM crm_contacts WHERE id = ?").bind(m).first();
    if (!row) return err("Contact not found.", 404);
    if (method === "GET") {
      const tm = await tagMapFor(env);
      const notes = (await db.prepare("SELECT id, body, created_by, created_at FROM crm_notes WHERE contact_id = ? ORDER BY created_at DESC").bind(m).all()).results;
      const timeline = (await db.prepare("SELECT type, data, created_at FROM crm_activity WHERE contact_id = ? ORDER BY created_at DESC LIMIT 100").bind(m).all()).results;
      return jsonRes({ ...shape(row, tm), notes, timeline: timeline.map((t) => ({ ...t, data: JSON.parse(t.data || "{}") })) });
    }
    if (method === "PATCH") {
      const sets = [], args = [], stmts = [];
      if ("name" in body) { const n = text(body.name, 120); if (!n) return err("Enter a name."); sets.push("name = ?"); args.push(n); }
      if ("email" in body) { sets.push("email = ?"); args.push(text(body.email, 200).toLowerCase() || null); }
      if ("phone" in body) { sets.push("phone = ?"); args.push(text(body.phone, 40) || null); }
      if ("source" in body) { sets.push("source = ?"); args.push(text(body.source, 60) || null); }
      if (body.fields) {
        // Only the fields that were sent change; an empty value clears that field.
        const merged = JSON.parse(row.custom_fields || "{}");
        for (const k of FIELDS) if (typeof body.fields[k] === "string") { const v = body.fields[k].trim().slice(0, 200); if (v) merged[k] = v; else delete merged[k]; }
        sets.push("custom_fields = ?"); args.push(JSON.stringify(merged));
      }
      if (body.stageId && body.stageId !== row.stage_id) {
        const to = await db.prepare("SELECT id, name FROM crm_stages WHERE id = ?").bind(body.stageId).first();
        if (!to) return err("Unknown stage.");
        const from = await db.prepare("SELECT name FROM crm_stages WHERE id = ?").bind(row.stage_id).first();
        sets.push("stage_id = ?"); args.push(to.id);
        stmts.push(activity(env, m, "stage_changed", { from: from?.name || "", to: to.name, by: session.email }));
      }
      if (sets.length) {
        sets.push("updated_at = ?"); args.push(Date.now());
        stmts.unshift(db.prepare(`UPDATE crm_contacts SET ${sets.join(", ")} WHERE id = ?`).bind(...args, m));
        await db.batch(stmts);
      }
      return jsonRes({ ok: true });
    }
    if (method === "DELETE") {
      await db.batch([
        db.prepare("DELETE FROM crm_notes WHERE contact_id = ?").bind(m), db.prepare("DELETE FROM crm_activity WHERE contact_id = ?").bind(m),
        db.prepare("DELETE FROM crm_contact_tags WHERE contact_id = ?").bind(m), db.prepare("DELETE FROM crm_contacts WHERE id = ?").bind(m),
      ]);
      return jsonRes({ ok: true });
    }
  }
  if ((m = path.match(/^\/api\/crm\/contacts\/([0-9a-f-]{36})\/notes$/)) && method === "POST") {
    const note = text(body.body, 2000);
    if (!note) return err("Write a note first.");
    await db.batch([
      db.prepare("INSERT INTO crm_notes (id, contact_id, body, created_by, created_at) VALUES (?, ?, ?, ?, ?)").bind(crypto.randomUUID(), m[1], note, session.email, Date.now()),
      activity(env, m[1], "note_added", { by: session.email }),
    ]);
    return jsonRes({ ok: true });
  }
  if ((m = path.match(/^\/api\/crm\/contacts\/([0-9a-f-]{36})\/tags(?:\/([0-9a-z-]+))?$/))) {
    const tag = await db.prepare("SELECT id, name FROM crm_tags WHERE id = ?").bind(method === "POST" ? body.tagId || "" : m[2] || "").first();
    if (!tag) return err("Unknown tag.");
    if (method === "POST") {
      await db.batch([db.prepare("INSERT OR IGNORE INTO crm_contact_tags (contact_id, tag_id) VALUES (?, ?)").bind(m[1], tag.id), activity(env, m[1], "tag_added", { tag: tag.name })]);
      return jsonRes({ ok: true });
    }
    if (method === "DELETE") {
      await db.batch([db.prepare("DELETE FROM crm_contact_tags WHERE contact_id = ? AND tag_id = ?").bind(m[1], tag.id), activity(env, m[1], "tag_removed", { tag: tag.name })]);
      return jsonRes({ ok: true });
    }
  }
  return err("Not found.", 404);
}
