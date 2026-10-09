// Run: node admin/test/flow.test.mjs  (uses Node's built-in SQLite as a stand-in for D1)
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import worker from "../src/worker.js";

const d1 = (db) => ({
  prepare: (sql) => {
    const make = (args) => ({
      first: async () => db.prepare(sql).get(...args) ?? null,
      all: async () => ({ results: db.prepare(sql).all(...args) }),
      run: async () => db.prepare(sql).run(...args),
    });
    return { ...make([]), bind: (...args) => make(args) };
  },
});
const adminDb = new DatabaseSync(":memory:");
adminDb.exec(readFileSync(new URL("../migrations/0001_init.sql", import.meta.url), "utf8"));
const mainDb = new DatabaseSync(":memory:");
mainDb.exec(`
CREATE TABLE organizations (id TEXT PRIMARY KEY, name TEXT, created_at INTEGER);
CREATE TABLE users (id TEXT PRIMARY KEY, organization_id TEXT, email TEXT, role TEXT, email_verified INTEGER, created_at INTEGER);
CREATE TABLE subscriptions (id TEXT, organization_id TEXT, plan TEXT, status TEXT);
CREATE TABLE local_leads (id TEXT PRIMARY KEY, name TEXT, business_name TEXT, trade TEXT, city TEXT, phone TEXT, source TEXT, ip TEXT, created_at INTEGER);
INSERT INTO organizations VALUES ('o1','Acme',1);
INSERT INTO users VALUES ('u1','o1','owner@acme.com','owner',1,1);
INSERT INTO subscriptions VALUES ('s1','o1','pro','active');
INSERT INTO local_leads VALUES ('11111111-1111-1111-1111-111111111111','=Evil','Bob Roofing','Roofing','Austin','555',null,'1.1.1.1',${Date.now()});
`);

let sentCode = null;
globalThis.fetch = async (url, init) => {
  if (String(url).includes("resend.com")) {
    const m = JSON.parse(init.body);
    sentCode = m.html.match(/>(\d{6})</)[1];
    assert.equal(m.to, "hamzamunyr@gmail.com");
    return new Response("{}", { status: 200 });
  }
  throw new Error("unexpected fetch " + url);
};

const env = { ADMIN_DB: d1(adminDb), MAIN_DB: d1(mainDb), ADMIN_EMAILS: "hamzamunyr@gmail.com", SESSION_SECRET: "test-secret", RESEND_API_KEY: "k" };
const O = "https://admin.leadreev.com";
const call = (path, { method = "GET", body, cookie } = {}) =>
  worker.fetch(new Request(O + path, { method, headers: { Origin: O, "Content-Type": "application/json", "CF-Connecting-IP": "9.9.9.9", ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined }), env);

// 1. page has noindex + CSP; data routes need a session
let r = await call("/");
assert.equal(r.status, 200);
assert.match(r.headers.get("content-security-policy"), /script-src 'nonce-/);
assert.match(r.headers.get("x-robots-tag"), /noindex/);
for (const p of ["/api/overview", "/api/leads", "/api/users", "/api/logins", "/api/leads.csv", "/api/me"]) assert.equal((await call(p)).status, 401, p);

// 2. an email that is not on the list gets the same answer but no code
r = await call("/api/request-code", { method: "POST", body: { email: "hacker@evil.com" } });
assert.equal(r.status, 200);
assert.equal(sentCode, null);
assert.equal((await call("/api/verify-code", { method: "POST", body: { email: "hacker@evil.com", code: "123456" } })).status, 401);

// 3. wrong origin is refused
r = await worker.fetch(new Request(O + "/api/request-code", { method: "POST", headers: { Origin: "https://evil.com" }, body: "{}" }), env);
assert.equal(r.status, 403);

// 4. the admin gets a code; wrong code fails, right code works once
await call("/api/request-code", { method: "POST", body: { email: "HamzaMunyr@gmail.com " } });
assert.match(sentCode, /^\d{6}$/);
const wrong = sentCode === "000000" ? "111111" : "000000";
assert.equal((await call("/api/verify-code", { method: "POST", body: { email: "hamzamunyr@gmail.com", code: wrong } })).status, 401);
r = await call("/api/verify-code", { method: "POST", body: { email: "hamzamunyr@gmail.com", code: sentCode } });
assert.equal(r.status, 200);
const cookie = r.headers.get("set-cookie");
assert.match(cookie, /__Host-lr_admin=[a-f0-9]{64}; .*Secure; HttpOnly; SameSite=Strict/);
const c = cookie.split(";")[0];
assert.equal((await call("/api/verify-code", { method: "POST", body: { email: "hamzamunyr@gmail.com", code: sentCode } })).status, 401, "code is single use");

// 5. with the session, data works
assert.equal((await (await call("/api/me", { cookie: c })).json()).email, "hamzamunyr@gmail.com");
const ov = await (await call("/api/overview", { cookie: c })).json();
assert.equal(ov.leads, 1);
assert.equal(ov.users, 1);
assert.equal(ov.plans[0].plan, "pro");
assert.equal((await (await call("/api/users?q=acme", { cookie: c })).json())[0].plan, "pro");
assert.equal((await (await call("/api/leads?q=roofing", { cookie: c })).json()).length, 1);
assert.equal((await (await call("/api/leads?q=nomatch", { cookie: c })).json()).length, 0);
const csv = await (await call("/api/leads.csv", { cookie: c })).text();
assert.match(csv, /"'=Evil"/, "formula injection is neutralised");
const events = (await (await call("/api/logins", { cookie: c })).json()).map((e) => e.event);
assert.ok(events.includes("blocked_email") && events.includes("signed_in") && events.includes("bad_code"));

// 6. delete a lead, then sign out kills the session
assert.equal((await call("/api/leads/11111111-1111-1111-1111-111111111111", { method: "DELETE", cookie: c })).status, 200);
assert.equal((await (await call("/api/leads", { cookie: c })).json()).length, 0);
await call("/api/logout", { method: "POST", cookie: c });
assert.equal((await call("/api/me", { cookie: c })).status, 401);

// 7. five wrong guesses lock the code
sentCode = null;
await call("/api/request-code", { method: "POST", body: { email: "hamzamunyr@gmail.com" } });
const good = sentCode;
for (let i = 0; i < 5; i++) await call("/api/verify-code", { method: "POST", body: { email: "hamzamunyr@gmail.com", code: good === "222222" ? "333333" : "222222" } });
assert.equal((await call("/api/verify-code", { method: "POST", body: { email: "hamzamunyr@gmail.com", code: good } })).status, 401, "locked after 5 bad guesses");

console.log("admin flow: all checks passed");
