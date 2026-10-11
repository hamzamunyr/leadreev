// Local preview of the admin UI with fake data: node admin/test/serve.mjs  (prints the sign-in code in the terminal)
import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { pbkdf2Sync, randomBytes } from "node:crypto";
import worker from "../src/worker.js";
const d1 = (db) => ({ prepare: (sql) => { const m = (a) => ({ first: async () => db.prepare(sql).get(...a) ?? null, all: async () => ({ results: db.prepare(sql).all(...a) }), run: async () => db.prepare(sql).run(...a) }); return { ...m([]), bind: (...a) => m(a) }; }, batch: async (st) => { for (const x of st) await x.run(); } });
const a = new DatabaseSync(":memory:"); for (const f of ["0001_init", "0002_audit", "0003_credentials", "0004_crm", "0005_payments", "0006_payments_recurring", "0007_payments_description", "0008_payments_items", "0009_next_payment_override"]) a.exec(readFileSync(new URL(`../migrations/${f}.sql`, import.meta.url), "utf8"));
const salt = randomBytes(16);
a.prepare("INSERT INTO admin_credentials VALUES (?, ?, ?)").run("hamzamunyr@gmail.com", salt.toString("hex") + ":" + pbkdf2Sync("preview-password-123", salt, 100000, 32, "sha256").toString("hex"), Date.now());
const m = new DatabaseSync(":memory:");
m.exec(`CREATE TABLE organizations (id TEXT, name TEXT, created_at INTEGER);CREATE TABLE users (id TEXT, organization_id TEXT, email TEXT, password_hash TEXT, role TEXT, email_verified INTEGER, created_at INTEGER);CREATE TABLE subscriptions (id TEXT, organization_id TEXT, provider TEXT, plan TEXT, status TEXT, current_period_end INTEGER, created_at INTEGER, updated_at INTEGER);CREATE TABLE contact_fields (id TEXT, organization_id TEXT, name TEXT, type TEXT, options TEXT, position INTEGER, created_at INTEGER);CREATE TABLE pipeline_stages (id TEXT, organization_id TEXT, name TEXT, position INTEGER, created_at INTEGER);CREATE TABLE sessions (id TEXT, user_id TEXT, organization_id TEXT, expires_at INTEGER, created_at INTEGER);CREATE TABLE local_leads (id TEXT, name TEXT, business_name TEXT, trade TEXT, city TEXT, phone TEXT, source TEXT, ip TEXT, created_at INTEGER);CREATE TABLE websites (id TEXT, organization_id TEXT);CREATE TABLE contacts (id TEXT, organization_id TEXT);
INSERT INTO organizations VALUES ('o1','Acme Co',1),('o2','Prospect Inc',1),('o3','Lapsed LLC',1);INSERT INTO users VALUES ('u1','o1','owner@acme.com','x','owner',1,${Date.now()}),('u2','o2','owner@prospect.com','x','owner',1,${Date.now()}),('u3','o3','owner@lapsed.com','x','owner',1,${Date.now()});INSERT INTO subscriptions (id, organization_id, plan, status, current_period_end) VALUES ('s1','o1','pro','active',${Date.now() + 14 * 86400000}),('s2','o3','standard','past_due',${Date.now() - 2 * 86400000});
INSERT INTO local_leads VALUES ('11111111-1111-1111-1111-111111111111','<img src=x onerror=alert(1)>','Bob Roofing','Roofing','Austin','555 0101',null,'1.1.1.1',${Date.now()}),('22222222-2222-2222-2222-222222222222','Sam','Cool HVAC','HVAC','Dallas','555 0102',null,'1.1.1.1',${Date.now() - 86400000});`);
a.exec(`INSERT INTO crm_contacts (id, stage_id, name, email, custom_fields, created_at, updated_at) VALUES ('ct1','stage-new','Acme Contact','owner@acme.com','{}',${Date.now()},${Date.now()})`);
const env = { ADMIN_DB: d1(a), MAIN_DB: d1(m), ADMIN_EMAILS: "hamzamunyr@gmail.com", SESSION_SECRET: "x", RESEND_API_KEY: "k" };
globalThis.fetch = async (u, i) => { const mm = JSON.parse(i.body).html.match(/>(\d{6})</); if (mm) console.log("CODE", mm[1]); return new Response("{}"); };
createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const origin = "https://admin.leadreev.com";
  const headers = new Headers(); for (const [k, v] of Object.entries(req.headers)) headers.set(k, v);
  headers.set("origin", origin); if (headers.get("cookie")) headers.set("cookie", headers.get("cookie").replace("lr_admin=", "__Host-lr_admin="));
  const r = await worker.fetch(new Request(origin + req.url, { method: req.method, headers, body: ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.concat(chunks) }), env);
  const h = Object.fromEntries(r.headers); const sc = r.headers.get("set-cookie");
  if (sc) h["set-cookie"] = sc.replace("__Host-", "").replace("; Secure", "");
  res.writeHead(r.status, h); res.end(Buffer.from(await r.arrayBuffer()));
}).listen(8790);
