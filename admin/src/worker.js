// admin.leadreev.com: a separate Worker from the app and the API. Only emails in ADMIN_EMAILS can sign in,
// with a one-time code sent by email. Sign-in state lives in ADMIN_DB; business data is read from MAIN_DB.
import { page } from "./ui.js";
import { crmRoute } from "./crm.js";
import { paymentsRoute, paddleWebhookRoute } from "./payments.js";

const CODE_TTL = 10 * 60 * 1000;
const SESSION_TTL = 8 * 60 * 60 * 1000;
const COOKIE = "__Host-lr_admin";
const HOUR = 60 * 60 * 1000;

const enc = new TextEncoder();
const sha256 = async (s) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const same = (a, b) => {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};
const randomHex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");
const sixDigits = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0");

const baseHeaders = {
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex, nofollow",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "Cross-Origin-Opener-Policy": "same-origin",
};
const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), { status, headers: { ...baseHeaders, "Content-Type": "application/json", ...extra } });

const ipOf = (req) => req.headers.get("CF-Connecting-IP") || "unknown";
const adminList = (env) => (env.ADMIN_EMAILS || "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
const cleanEmail = (v) => (typeof v === "string" ? v.trim().toLowerCase().slice(0, 200) : "");

const log = (env, email, ip, event) =>
  env.ADMIN_DB.prepare("INSERT INTO admin_login_log (email, ip, event, created_at) VALUES (?, ?, ?, ?)").bind(email || null, ip, event, Date.now()).run();

const countRecent = async (env, column, value, event) =>
  (
    await env.ADMIN_DB.prepare(`SELECT COUNT(*) AS c FROM admin_login_log WHERE ${column} = ? AND event = ? AND created_at > ?`)
      .bind(value, event, Date.now() - HOUR)
      .first()
  ).c;

async function sendCode(env, to, code) {
  if (!env.RESEND_API_KEY) return "no_email_key";
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: "Lead Reev <notifications@mail.leadreev.com>",
      to,
      subject: `Your Lead Reev admin code: ${code}`,
      html: `<p>Your admin sign-in code is:</p><p style="font-size:28px;font-weight:600;letter-spacing:4px">${code}</p><p>It expires in 10 minutes. If you did not ask for it, ignore this email.</p>`,
    }),
  });
  return res.ok ? "sent" : "send_failed_" + res.status;
}

async function verifyPassword(password, stored) {
  const [saltHex, keyHex] = (stored || "").split(":");
  if (!saltHex || !keyHex) return false;
  const salt = Uint8Array.from(saltHex.match(/../g).map((x) => parseInt(x, 16)));
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: PBKDF2_ITERATIONS, hash: "SHA-256" }, key, 256);
  return same(hex(bits), keyHex);
}

// Step 1 of sign-in: email and password. Only if both are right is an email code sent (step 2).
async function requestCode(req, env) {
  const ip = ipOf(req);
  const body = await req.json().catch(() => ({}));
  const email = cleanEmail(body.email);
  const password = typeof body.password === "string" ? body.password.slice(0, 200) : "";
  if (!email.includes("@") || !password) return json({ error: "Enter your email and password." }, 400);
  if ((await countRecent(env, "ip", ip, "code_requested")) >= 10) return json({ error: "Too many tries. Wait an hour." }, 429);
  await log(env, email, ip, "code_requested");
  // One answer for every failure (not an admin, no password set, wrong password), so nobody can learn who is an admin.
  const denied = () => json({ error: "Email or password is wrong." }, 401);
  if ((await countRecent(env, "email", email, "bad_password")) >= 10 || (await countRecent(env, "ip", ip, "bad_password")) >= 10) {
    return json({ error: "Too many tries. Wait an hour." }, 429);
  }
  if (!adminList(env).includes(email)) {
    await hashPassword(password); // same work as a real check, so timing does not give the answer away
    await log(env, email, ip, "blocked_email");
    return denied();
  }
  const cred = await env.ADMIN_DB.prepare("SELECT password_hash FROM admin_credentials WHERE email = ?").bind(email).first();
  if (!cred || !(await verifyPassword(password, cred.password_hash))) {
    await log(env, email, ip, "bad_password");
    return denied();
  }
  const reply = json({ ok: true });
  if ((await countRecent(env, "email", email, "code_sent")) >= 5) return reply;
  const code = sixDigits();
  const now = Date.now();
  await env.ADMIN_DB.prepare(
    "INSERT INTO admin_codes (email, code_hash, attempts, expires_at, created_at) VALUES (?, ?, 0, ?, ?) ON CONFLICT(email) DO UPDATE SET code_hash = excluded.code_hash, attempts = 0, expires_at = excluded.expires_at, created_at = excluded.created_at",
  )
    .bind(email, await sha256(`${env.SESSION_SECRET}:${email}:${code}`), now + CODE_TTL, now)
    .run();
  const result = await sendCode(env, email, code);
  await log(env, email, ip, result === "sent" ? "code_sent" : result); // failures show in the Sign-ins tab
  return reply;
}

async function verifyCode(req, env) {
  const ip = ipOf(req);
  const body = await req.json().catch(() => ({}));
  const email = cleanEmail(body.email);
  const code = typeof body.code === "string" ? body.code.replace(/\s/g, "") : "";
  const bad = () => json({ error: "That code is wrong or expired." }, 401);
  if (!/^\d{6}$/.test(code) || !adminList(env).includes(email)) {
    await log(env, email, ip, "bad_code");
    return bad();
  }
  if ((await countRecent(env, "ip", ip, "bad_code")) >= 20) return json({ error: "Too many tries. Wait an hour." }, 429);
  const row = await env.ADMIN_DB.prepare("SELECT code_hash, attempts, expires_at FROM admin_codes WHERE email = ?").bind(email).first();
  if (!row || row.expires_at < Date.now() || row.attempts >= 5) {
    await log(env, email, ip, "bad_code");
    return bad();
  }
  const ok = same(row.code_hash, await sha256(`${env.SESSION_SECRET}:${email}:${code}`));
  if (!ok) {
    await env.ADMIN_DB.prepare("UPDATE admin_codes SET attempts = attempts + 1 WHERE email = ?").bind(email).run();
    await log(env, email, ip, "bad_code");
    return bad();
  }
  await env.ADMIN_DB.prepare("DELETE FROM admin_codes WHERE email = ?").bind(email).run(); // one use only
  const token = randomHex(32);
  const now = Date.now();
  await env.ADMIN_DB.prepare("INSERT INTO admin_sessions (token_hash, email, ip, expires_at, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(await sha256(token), email, ip, now + SESSION_TTL, now)
    .run();
  await env.ADMIN_DB.prepare("DELETE FROM admin_sessions WHERE expires_at < ?").bind(now).run();
  await log(env, email, ip, "signed_in");
  return json({ ok: true }, 200, { "Set-Cookie": `${COOKIE}=${token}; Max-Age=${SESSION_TTL / 1000}; Path=/; Secure; HttpOnly; SameSite=Strict` });
}

async function sessionOf(req, env) {
  const m = (req.headers.get("Cookie") || "").match(new RegExp(`(?:^|; )${COOKIE}=([a-f0-9]{64})`));
  if (!m) return null;
  const row = await env.ADMIN_DB.prepare("SELECT email, expires_at FROM admin_sessions WHERE token_hash = ?").bind(await sha256(m[1])).first();
  if (!row || row.expires_at < Date.now() || !adminList(env).includes(row.email)) return null;
  return { email: row.email, tokenHash: await sha256(m[1]) };
}

const num = async (env, sql, ...args) => {
  try {
    const r = await env.MAIN_DB.prepare(sql).bind(...args).first();
    return r ? r.c : 0;
  } catch {
    return null; // table missing: show a dash instead of failing the whole page
  }
};

async function overview(env) {
  const day = 24 * HOUR;
  const now = Date.now();
  const plans = await env.MAIN_DB.prepare("SELECT plan, COUNT(*) AS c FROM subscriptions GROUP BY plan").all().catch(() => ({ results: [] }));
  const recent = await env.MAIN_DB.prepare("SELECT id, name, business_name, trade, city, phone, created_at FROM local_leads ORDER BY created_at DESC LIMIT 5")
    .all()
    .catch(() => ({ results: [] }));
  return {
    leads: await num(env, "SELECT COUNT(*) AS c FROM local_leads"),
    leadsToday: await num(env, "SELECT COUNT(*) AS c FROM local_leads WHERE created_at > ?", now - day),
    leads7: await num(env, "SELECT COUNT(*) AS c FROM local_leads WHERE created_at > ?", now - 7 * day),
    users: await num(env, "SELECT COUNT(*) AS c FROM users"),
    users7: await num(env, "SELECT COUNT(*) AS c FROM users WHERE created_at > ?", now - 7 * day),
    organizations: await num(env, "SELECT COUNT(*) AS c FROM organizations"),
    websites: await num(env, "SELECT COUNT(*) AS c FROM websites"),
    contacts: await num(env, "SELECT COUNT(*) AS c FROM contacts"),
    bookings: await num(env, "SELECT COUNT(*) AS c FROM bookings"),
    plans: plans.results,
    recentLeads: recent.results,
  };
}

const like = (q) => `%${q.replace(/[%_\\]/g, (c) => "\\" + c)}%`;


// Only accounts with a live subscription -- not every raw signup, most of which never paid.
async function users(env, url) {
  const q = (url.searchParams.get("q") || "").trim().slice(0, 100);
  const where = ["s.status = 'active'"];
  const args = [];
  if (q) { where.push("(u.email LIKE ?1 ESCAPE '\\' OR o.name LIKE ?1 ESCAPE '\\')"); args.push(like(q)); }
  const rows = await env.MAIN_DB.prepare(
    `SELECT u.id, u.email, u.role, u.email_verified, u.created_at, u.organization_id, o.name AS organization, s.plan, s.status
     FROM users u LEFT JOIN organizations o ON o.id = u.organization_id LEFT JOIN subscriptions s ON s.organization_id = u.organization_id
     WHERE ${where.join(" AND ")} ORDER BY u.created_at DESC LIMIT 500`,
  )
    .bind(...args)
    .all();
  return rows.results;
}

// Every table in the main app's schema that's scoped by organization_id (api/src/db/migrations).
// D1/SQLite here doesn't enforce foreign keys, so deleting across these in any order is safe.
const ACCOUNT_TABLES = [
  "ai_action_logs", "automation_runs", "automations", "availability", "booking_waitlist", "bookings",
  "calendar_connections", "contact_activity", "contact_fields", "contact_notes", "contact_tags", "contacts",
  "event_types", "form_delete_tokens", "form_responses", "forms", "funnel_page_views", "funnel_pages", "funnels",
  "notifications", "paddle_customers", "pipeline_stages", "sessions", "subscriptions", "tags", "tasks",
  "templates", "users",
];

async function deleteAccount(env, session, organizationId) {
  const org = await env.MAIN_DB.prepare("SELECT name FROM organizations WHERE id = ?").bind(organizationId).first();
  if (!org) return json({ error: "Account not found." }, 404);
  // One statement at a time, not a batch: this list can drift from the real schema over time
  // (a table renamed or removed), and a single missing table shouldn't abort the whole deletion.
  for (const t of ACCOUNT_TABLES) {
    try {
      await env.MAIN_DB.prepare(`DELETE FROM ${t} WHERE organization_id = ?`).bind(organizationId).run();
    } catch {
      // table doesn't exist (or some other per-table issue) -- keep going, this is cleanup, not a critical path
    }
  }
  await env.MAIN_DB.prepare("DELETE FROM organizations WHERE id = ?").bind(organizationId).run();
  await audit(env, session.email, "account_deleted", org.name);
  return json({ ok: true });
}


// ---- accounts (same steps as signUp in api/src/services/auth.ts: organization, owner user, default fields and stages) ----
const PBKDF2_ITERATIONS = 100_000;
const DEFAULT_CONTACT_FIELDS = [
  ["Company", "text"], ["Job title", "text"], ["Website", "text"], ["Industry", "text"], ["Location", "text"], ["Deal value", "number"],
];
const DEFAULT_STAGES = ["New", "Contacted", "Booked", "Won", "Lost"];
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: PBKDF2_ITERATIONS, hash: "SHA-256" }, key, 256);
  return `${hex(salt)}:${hex(bits)}`;
}

// 16 characters, no look-alikes (0/O, 1/l/I), from the secure random generator.
const ALPHABET = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const tempPassword = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => ALPHABET[b % ALPHABET.length]).join("");

const audit = (env, admin, action, target) =>
  env.ADMIN_DB.prepare("INSERT INTO admin_audit (admin_email, action, target, created_at) VALUES (?, ?, ?, ?)").bind(admin, action, target || null, Date.now()).run();

async function emailLogin(env, to, org, password) {
  if (!env.RESEND_API_KEY) return false;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: "Lead Reev <notifications@mail.leadreev.com>",
      to,
      subject: "Your Lead Reev account is ready",
      html: `<p>Your Lead Reev account for ${org.replace(/[<>&"]/g, "")} is ready.</p><p>Sign in at <a href="https://app.leadreev.com/login">app.leadreev.com/login</a></p><p>Email: ${to}<br>Temporary password: <b>${password}</b></p><p>Please change your password after you sign in.</p>`,
    }),
  });
  return res.ok;
}

async function createAccount(req, env, session) {
  const body = await req.json().catch(() => ({}));
  const email = cleanEmail(body.email);
  const org = typeof body.businessName === "string" ? body.businessName.trim().slice(0, 120) : "";
  const plan = body.plan === "standard" ? "standard" : "free";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Enter a valid email." }, 400);
  if (org.length < 2) return json({ error: "Enter the business name." }, 400);
  if (await env.MAIN_DB.prepare("SELECT id FROM users WHERE lower(email) = ?").bind(email).first()) return json({ error: "That email already has an account." }, 409);

  const orgId = crypto.randomUUID();
  const now = Date.now();
  const password = tempPassword();
  const passwordHash = await hashPassword(password);
  const db = env.MAIN_DB;
  const stmts = [
    db.prepare("INSERT INTO organizations (id, name, created_at) VALUES (?, ?, ?)").bind(orgId, org, now),
    db.prepare("INSERT INTO users (id, organization_id, email, password_hash, role, email_verified, created_at) VALUES (?, ?, ?, ?, 'owner', 1, ?)").bind(crypto.randomUUID(), orgId, email, passwordHash, now),
    ...DEFAULT_CONTACT_FIELDS.map(([name, type], i) =>
      db.prepare("INSERT INTO contact_fields (id, organization_id, name, type, options, position, created_at) VALUES (?, ?, ?, ?, NULL, ?, ?)").bind(crypto.randomUUID(), orgId, name, type, i, now)),
    ...DEFAULT_STAGES.map((name, i) =>
      db.prepare("INSERT INTO pipeline_stages (id, organization_id, name, position, created_at) VALUES (?, ?, ?, ?, ?)").bind(crypto.randomUUID(), orgId, name, i, now)),
  ];
  if (plan !== "free") {
    stmts.push(db.prepare("INSERT INTO subscriptions (id, organization_id, provider, plan, status, created_at, updated_at) VALUES (?, ?, 'manual', ?, 'active', ?, ?)").bind(crypto.randomUUID(), orgId, plan, now, now));
  }
  await db.batch(stmts); // all or nothing
  await audit(env, session.email, "account_created", `${email} (${org}, ${plan})`);
  const emailed = body.sendEmail ? await emailLogin(env, email, org, password) : false;
  return json({ ok: true, email, password, emailed });
}

async function resetPassword(req, env, session) {
  const body = await req.json().catch(() => ({}));
  const email = cleanEmail(body.email);
  const user = await env.MAIN_DB.prepare("SELECT id FROM users WHERE lower(email) = ?").bind(email).first();
  if (!user) return json({ error: "No account with that email." }, 404);
  const password = tempPassword();
  await env.MAIN_DB.batch([
    env.MAIN_DB.prepare("UPDATE users SET password_hash = ? WHERE id = ?").bind(await hashPassword(password), user.id),
    env.MAIN_DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(user.id), // signs them out everywhere
  ]);
  await audit(env, session.email, "password_reset", email);
  return json({ ok: true, email, password });
}

// Every sidebar tab is a real URL (deep-linkable, survives a refresh) that all serve the same
// SPA shell -- client-side routing then picks the right tab from location.pathname. Keep this in
// sync with the TAB_PATH map in ui.js.
const PAGE_PATHS = new Set(["/", "/crm", "/payments", "/clients", "/accounts", "/logins", "/settings"]);

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const path = url.pathname;

    if (req.method === "GET" && PAGE_PATHS.has(path)) {
      const nonce = randomHex(16);
      return new Response(page(nonce), {
        headers: {
          ...baseHeaders,
          "Content-Type": "text/html; charset=utf-8",
          "Content-Security-Policy": `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; img-src 'self' data: https://api.dicebear.com; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
        },
      });
    }
    if (path === "/favicon.ico") return new Response(null, { status: 204, headers: baseHeaders });
    if (!path.startsWith("/api/")) return new Response("Not found", { status: 404, headers: baseHeaders });

    // Paddle calls this server-to-server (no session cookie, no matching Origin) -- it's
    // authenticated by verifying the Paddle-Signature header instead, inside paddleWebhookRoute.
    if (path === "/api/payments/webhook" && req.method === "POST") return paddleWebhookRoute(req, env);

    // Writes must come from this site itself.
    if (req.method !== "GET" && req.headers.get("Origin") !== url.origin) return json({ error: "Bad origin." }, 403);

    if (path === "/api/request-code" && req.method === "POST") return requestCode(req, env);
    if (path === "/api/verify-code" && req.method === "POST") return verifyCode(req, env);

    const session = await sessionOf(req, env);
    if (!session) return json({ error: "Not signed in." }, 401);

    if (path === "/api/me") return json({ email: session.email });
    if (path === "/api/logout" && req.method === "POST") {
      await env.ADMIN_DB.prepare("DELETE FROM admin_sessions WHERE token_hash = ?").bind(session.tokenHash).run();
      await log(env, session.email, ipOf(req), "signed_out");
      return json({ ok: true }, 200, { "Set-Cookie": `${COOKIE}=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Strict` });
    }
    if (path === "/api/password" && req.method === "POST") {
      const b = await req.json().catch(() => ({}));
      const next = typeof b.next === "string" ? b.next : "";
      if (next.length < 12) return json({ error: "Use at least 12 characters." }, 400);
      const cred = await env.ADMIN_DB.prepare("SELECT password_hash FROM admin_credentials WHERE email = ?").bind(session.email).first();
      if (!cred || typeof b.current !== "string" || !(await verifyPassword(b.current, cred.password_hash))) return json({ error: "Your current password is wrong." }, 401);
      await env.ADMIN_DB.batch([
        env.ADMIN_DB.prepare("UPDATE admin_credentials SET password_hash = ?, updated_at = ? WHERE email = ?").bind(await hashPassword(next), Date.now(), session.email),
        env.ADMIN_DB.prepare("DELETE FROM admin_sessions WHERE email = ? AND token_hash != ?").bind(session.email, session.tokenHash), // other devices sign out
      ]);
      await audit(env, session.email, "admin_password_changed", session.email);
      return json({ ok: true });
    }
    const crm = await crmRoute(req, env, session, url);
    if (crm) return crm;
    const pay = await paymentsRoute(req, env, session, url);
    if (pay) return pay;
    if (path === "/api/overview") return json(await overview(env));
    if (path === "/api/users") return json(await users(env, url));
    if (path === "/api/accounts" && req.method === "POST") return createAccount(req, env, session);
    if (path === "/api/accounts/reset-password" && req.method === "POST") return resetPassword(req, env, session);
    const delAcct = path.match(/^\/api\/accounts\/([^/]+)$/);
    if (delAcct && req.method === "DELETE") return deleteAccount(env, session, delAcct[1]);
    if (path === "/api/audit") return json((await env.ADMIN_DB.prepare("SELECT admin_email, action, target, created_at FROM admin_audit ORDER BY id DESC LIMIT 100").all()).results);
    if (path === "/api/logins") {
      const rows = await env.ADMIN_DB.prepare("SELECT email, ip, event, created_at FROM admin_login_log ORDER BY id DESC LIMIT 200").all();
      return json(rows.results);
    }
    return json({ error: "Not found." }, 404);
  },
};
