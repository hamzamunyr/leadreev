// Run: node admin/test/flow.test.mjs  (uses Node's built-in SQLite as a stand-in for D1)
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { pbkdf2Sync, randomBytes } from "node:crypto";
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
  batch: async (stmts) => { for (const st of stmts) await st.run(); },
});
const adminDb = new DatabaseSync(":memory:");
for (const f of ["0001_init", "0002_audit", "0003_credentials", "0004_crm", "0005_payments", "0006_payments_recurring", "0007_payments_description", "0008_payments_items", "0009_next_payment_override"]) adminDb.exec(readFileSync(new URL(`../migrations/${f}.sql`, import.meta.url), "utf8"));
const PW = "correct horse battery";
const salt = randomBytes(16);
adminDb.prepare("INSERT INTO admin_credentials VALUES (?, ?, ?)").run("hamzamunyr@gmail.com", salt.toString("hex") + ":" + pbkdf2Sync(PW, salt, 100000, 32, "sha256").toString("hex"), Date.now());
// Acme's owner is a tracked CRM lead; NotInCrm's owner is not -- used to test the payment-request picker filter.
adminDb.prepare("INSERT INTO crm_contacts (id, stage_id, name, email, custom_fields, created_at, updated_at) VALUES ('ct1','stage-new','Acme Contact','owner@acme.com','{}',1,1)").run();
const mainDb = new DatabaseSync(":memory:");
mainDb.exec(`
CREATE TABLE organizations (id TEXT PRIMARY KEY, name TEXT, created_at INTEGER);
CREATE TABLE users (id TEXT PRIMARY KEY, organization_id TEXT, email TEXT, password_hash TEXT, role TEXT, email_verified INTEGER, created_at INTEGER);
CREATE TABLE subscriptions (id TEXT, organization_id TEXT, provider TEXT, plan TEXT, status TEXT, current_period_end INTEGER, created_at INTEGER, updated_at INTEGER);CREATE TABLE contact_fields (id TEXT, organization_id TEXT, name TEXT, type TEXT, options TEXT, position INTEGER, created_at INTEGER);CREATE TABLE pipeline_stages (id TEXT, organization_id TEXT, name TEXT, position INTEGER, created_at INTEGER);CREATE TABLE sessions (id TEXT, user_id TEXT, organization_id TEXT, expires_at INTEGER, created_at INTEGER);
CREATE TABLE local_leads (id TEXT PRIMARY KEY, name TEXT, business_name TEXT, trade TEXT, city TEXT, phone TEXT, source TEXT, ip TEXT, created_at INTEGER);
CREATE TABLE websites (id TEXT PRIMARY KEY, organization_id TEXT);
CREATE TABLE contacts (id TEXT PRIMARY KEY, organization_id TEXT);
INSERT INTO organizations VALUES ('o1','Acme',1),('o2','NotInCrm',1);
INSERT INTO users VALUES ('u1','o1','owner@acme.com','x','owner',1,1),('u2','o2','owner@notincrm.com','x','owner',1,1);
INSERT INTO subscriptions (id, organization_id, plan, status) VALUES ('s1','o1','pro','active');
INSERT INTO local_leads VALUES ('11111111-1111-1111-1111-111111111111','=Evil','Bob Roofing','Roofing','Austin','555',null,'1.1.1.1',${Date.now()});
`);

let sentCode = null;
let resendStatus = 200;
globalThis.fetch = async (url, init) => {
  if (String(url).includes("resend.com")) {
    const m = JSON.parse(init.body);
    if (m.subject.includes("account is ready")) return new Response("{}", { status: 200 });
    if (resendStatus !== 200) return new Response("{}", { status: resendStatus });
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

// 1. page has noindex + CSP; data routes need a session; every sidebar tab is its own real
// page (deep-linkable / survives a refresh), not just client-side state
let r = await call("/");
assert.equal(r.status, 200);
assert.match(r.headers.get("content-security-policy"), /script-src 'nonce-/);
assert.match(r.headers.get("x-robots-tag"), /noindex/);
for (const p of ["/crm", "/payments", "/clients", "/accounts", "/logins", "/settings"]) assert.equal((await call(p)).status, 200, p);
for (const p of ["/api/overview", "/api/users", "/api/logins", "/api/me"]) assert.equal((await call(p)).status, 401, p);

// 2. an email that is not on the list gets the same answer but no code
r = await call("/api/request-code", { method: "POST", body: { email: "hacker@evil.com", password: PW } });
assert.equal(r.status, 401);
assert.equal(sentCode, null);
assert.equal((await call("/api/verify-code", { method: "POST", body: { email: "hacker@evil.com", code: "123456" } })).status, 401);

r = await call("/api/request-code", { method: "POST", body: { email: "hamzamunyr@gmail.com", password: "wrong password!!" } });
assert.equal(r.status, 401);
assert.equal(sentCode, null, "wrong password sends no code");
assert.equal((await call("/api/request-code", { method: "POST", body: { email: "hamzamunyr@gmail.com" } })).status, 400, "password is required");
const malformedRequest = await worker.fetch(new Request(O + "/api/request-code", {
  method: "POST",
  headers: { Origin: O, "Content-Type": "application/json" },
  body: "{",
}), env);
assert.equal(malformedRequest.status, 400, "malformed sign-in JSON is rejected");
const malformedVerify = await worker.fetch(new Request(O + "/api/verify-code", {
  method: "POST",
  headers: { Origin: O, "Content-Type": "application/json" },
  body: "{",
}), env);
assert.equal(malformedVerify.status, 401, "malformed verification JSON cannot create a session");
assert.equal(adminDb.prepare("SELECT COUNT(*) c FROM admin_sessions").get().c, 0);

// 3. wrong origin is refused
r = await worker.fetch(new Request(O + "/api/request-code", { method: "POST", headers: { Origin: "https://evil.com" }, body: "{}" }), env);
assert.equal(r.status, 403);

// 4. the admin gets a code; wrong code fails, right code works once
resendStatus = 503;
sentCode = null;
r = await call("/api/request-code", { method: "POST", body: { email: "hamzamunyr@gmail.com", password: PW } });
assert.equal(r.status, 200, "sign-in keeps the same response when email delivery fails");
assert.equal(sentCode, null, "failed email delivery does not expose a code");
assert.equal(adminDb.prepare("SELECT event FROM admin_login_log ORDER BY id DESC LIMIT 1").get().event, "send_failed_503");
resendStatus = 200;
assert.equal((await call("/api/request-code", { method: "POST", body: { email: "HamzaMunyr@gmail.com ", password: PW } })).status, 200);
assert.match(sentCode, /^\d{6}$/);
const expiredCode = sentCode;
adminDb.prepare("UPDATE admin_codes SET expires_at = 0 WHERE email = ?").run("hamzamunyr@gmail.com");
assert.equal((await call("/api/verify-code", { method: "POST", body: { email: "hamzamunyr@gmail.com", code: expiredCode } })).status, 401, "expired verification codes are rejected");
assert.equal((await call("/api/request-code", { method: "POST", body: { email: "hamzamunyr@gmail.com", password: PW } })).status, 200);
const wrong = sentCode === "000000" ? "111111" : "000000";
assert.equal((await call("/api/verify-code", { method: "POST", body: { email: "hamzamunyr@gmail.com", code: wrong } })).status, 401);
r = await call("/api/verify-code", { method: "POST", body: { email: "hamzamunyr@gmail.com", code: sentCode } });
assert.equal(r.status, 200);
const cookie = r.headers.get("set-cookie");
assert.match(cookie, /__Host-lr_admin=[a-f0-9]{64}; .*Secure; HttpOnly; SameSite=Strict/);
const c = cookie.split(";")[0];
assert.equal((await call("/api/verify-code", { method: "POST", body: { email: "hamzamunyr@gmail.com", code: sentCode } })).status, 401, "code is single use");
const allowedAdmins = env.ADMIN_EMAILS;
env.ADMIN_EMAILS = "other@example.com";
assert.equal((await call("/api/me", { cookie: c })).status, 401, "removing an admin from the allow-list revokes their session");
env.ADMIN_EMAILS = allowedAdmins;
assert.equal((await call("/api/me", { cookie: c })).status, 200, "restoring the allow-list keeps the original session valid");
const sessionExpiry = adminDb.prepare("SELECT expires_at FROM admin_sessions").get().expires_at;
adminDb.prepare("UPDATE admin_sessions SET expires_at = 0").run();
assert.equal((await call("/api/me", { cookie: c })).status, 401, "expired sessions are rejected");
adminDb.prepare("UPDATE admin_sessions SET expires_at = ?").run(sessionExpiry);
assert.equal((await call("/api/me", { cookie: c })).status, 200, "restoring an unexpired session restores access");

// 5. with the session, data works
assert.equal((await (await call("/api/me", { cookie: c })).json()).email, "hamzamunyr@gmail.com");
const ov = await (await call("/api/overview", { cookie: c })).json();
assert.equal(ov.leads, 1);
assert.equal(ov.users, 2);
assert.equal(ov.plans[0].plan, "pro");
assert.equal((await (await call("/api/users?q=acme", { cookie: c })).json())[0].plan, "pro");
const activeAccounts = await (await call("/api/users", { cookie: c })).json();
assert.ok(activeAccounts.every((u) => u.email !== "owner@notincrm.com"), "accounts with no active subscription are excluded");
assert.ok(activeAccounts[0].organization_id, "the account row carries an organization_id for the delete button");
const events = (await (await call("/api/logins", { cookie: c })).json()).map((e) => e.event);
assert.ok(events.includes("blocked_email") && events.includes("signed_in") && events.includes("bad_code"));

// 5b. create an account, log in material is valid, duplicate refused, reset password
r = await call("/api/accounts", { method: "POST", cookie: c, body: { email: "Client@Biz.com", businessName: "Biz Roofing", plan: "standard", sendEmail: true } });
assert.equal(r.status, 200);
const acct = await r.json();
assert.equal(acct.email, "client@biz.com");
assert.equal(acct.password.length, 16);
assert.equal(acct.emailed, true);
assert.equal(mainDb.prepare("SELECT COUNT(*) c FROM pipeline_stages").get().c, 5);
assert.equal(mainDb.prepare("SELECT COUNT(*) c FROM contact_fields").get().c, 6);
assert.equal(mainDb.prepare("SELECT plan FROM subscriptions s JOIN users u ON u.organization_id = s.organization_id WHERE u.email = 'client@biz.com'").get().plan, "standard");
const stored = mainDb.prepare("SELECT password_hash h FROM users WHERE email = 'client@biz.com'").get().h;
const [saltHex, keyHex] = stored.split(":");
const km = await crypto.subtle.importKey("raw", new TextEncoder().encode(acct.password), "PBKDF2", false, ["deriveBits"]);
const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: Uint8Array.from(saltHex.match(/../g).map((x) => parseInt(x, 16))), iterations: 100000, hash: "SHA-256" }, km, 256);
assert.equal([...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, "0")).join(""), keyHex, "password hash matches the app's format");
assert.equal((await call("/api/accounts", { method: "POST", cookie: c, body: { email: "client@biz.com", businessName: "Again" } })).status, 409);
assert.equal((await call("/api/accounts", { method: "POST", body: { email: "x@y.com", businessName: "X Co" } })).status, 401);
assert.equal((await call("/api/accounts", { method: "POST", cookie: c, body: { email: "bad", businessName: "X Co" } })).status, 400);
r = await call("/api/accounts/reset-password", { method: "POST", cookie: c, body: { email: "client@biz.com" } });
assert.notEqual((await r.json()).password, acct.password);
assert.equal((await call("/api/accounts/reset-password", { method: "POST", cookie: c, body: { email: "nobody@x.com" } })).status, 404);
assert.equal((await (await call("/api/audit", { cookie: c })).json()).length, 2);

// 5d. payment requests: org picker surfaces the owner's email, only lists clients tracked in the
// CRM, and sending fails gracefully with no Paddle secrets configured (no fetch to Paddle happens
// — the global fetch mock would throw if it did)
const orgs = await (await call("/api/payments/organizations", { cookie: c })).json();
const acme = orgs.find((o) => o.name === "Acme");
assert.equal(acme.owner_email, "owner@acme.com");
assert.equal(acme.plan, "pro");
assert.equal(orgs.find((o) => o.name === "NotInCrm"), undefined, "the picker excludes clients not in the CRM");

// active clients sidebar: the full list, unfiltered, with CRM + payment status attached
const clients = await (await call("/api/payments/clients", { cookie: c })).json();
assert.equal(clients.length, 3);
assert.equal(clients.find((o) => o.name === "Acme").inCrm, true);
assert.equal(clients.find((o) => o.name === "Acme").paymentStatus, "active");
assert.equal(clients.find((o) => o.name === "NotInCrm").inCrm, false);
assert.equal(clients.find((o) => o.name === "NotInCrm").paymentStatus, "none");
const oneItem = [{ amountCents: 16700, recurring: true }];
r = await call("/api/payments/requests", { method: "POST", cookie: c, body: { organizationId: "o1", organizationName: "Acme", email: "owner@acme.com", items: oneItem } });
assert.equal(r.status, 502);
assert.match((await r.json()).error, /Paddle isn't configured/);
assert.equal((await (await call("/api/payments/requests", { cookie: c })).json()).length, 0, "the failed attempt was never recorded");
const originalFetch = globalThis.fetch;
env.PADDLE_SANDBOX_API_KEY = "sk_test_rejected";
env.PADDLE_SANDBOX_PRICE_ID_STANDARD = "pri_standard";
try {
  globalThis.fetch = async (url, init) => {
    if (String(url).includes("/transactions")) {
      return new Response(JSON.stringify({ error: { detail: "Invalid payment details" } }), { status: 422 });
    }
    return originalFetch(url, init);
  };
  r = await call("/api/payments/requests", {
    method: "POST",
    cookie: c,
    body: { organizationId: "o1", organizationName: "Acme", email: "owner@acme.com", items: oneItem },
  });
} finally {
  globalThis.fetch = originalFetch;
  delete env.PADDLE_SANDBOX_API_KEY;
  delete env.PADDLE_SANDBOX_PRICE_ID_STANDARD;
}
assert.equal(r.status, 502, "a Paddle rejection is returned as an error");
assert.equal((await r.json()).error, "Invalid payment details");
assert.equal((await (await call("/api/payments/requests", { cookie: c })).json()).length, 0, "a rejected Paddle transaction is not recorded");
env.PADDLE_SANDBOX_API_KEY = "sk_test_no_checkout";
env.PADDLE_SANDBOX_PRICE_ID_STANDARD = "pri_standard";
try {
  globalThis.fetch = async (url, init) => {
    if (String(url).includes("/transactions")) {
      return new Response(JSON.stringify({ data: { id: "txn_without_checkout" } }), { status: 200 });
    }
    return originalFetch(url, init);
  };
  r = await call("/api/payments/requests", {
    method: "POST",
    cookie: c,
    body: { organizationId: "o1", organizationName: "Acme", email: "owner@acme.com", items: oneItem },
  });
} finally {
  globalThis.fetch = originalFetch;
  delete env.PADDLE_SANDBOX_API_KEY;
  delete env.PADDLE_SANDBOX_PRICE_ID_STANDARD;
}
assert.equal(r.status, 502, "a successful Paddle response without a checkout URL is not accepted");
assert.match((await r.json()).error, /didn't return a checkout link/);
assert.equal((await (await call("/api/payments/requests", { cookie: c })).json()).length, 0, "a transaction without checkout cannot be recorded");
assert.equal((await call("/api/payments/requests", { method: "POST", cookie: c, body: { organizationId: "o1", organizationName: "Acme", email: "not-an-email", items: oneItem } })).status, 400);
assert.equal((await call("/api/payments/requests", { method: "POST", body: { organizationId: "o1", organizationName: "Acme", email: "owner@acme.com", items: oneItem } })).status, 401);
// no line items at all: refused before ever touching Paddle
assert.equal((await call("/api/payments/requests", { method: "POST", cookie: c, body: { organizationId: "o1", organizationName: "Acme", email: "owner@acme.com", items: [] } })).status, 400);
// custom amount: must be a sane positive number, not arbitrary garbage or a typo-sized charge
assert.equal((await call("/api/payments/requests", { method: "POST", cookie: c, body: { organizationId: "o1", organizationName: "Acme", email: "owner@acme.com", items: [{ amountCents: 0 }] } })).status, 400);
assert.equal((await call("/api/payments/requests", { method: "POST", cookie: c, body: { organizationId: "o1", organizationName: "Acme", email: "owner@acme.com", items: [{ amountCents: -500 }] } })).status, 400);
assert.equal((await call("/api/payments/requests", { method: "POST", cookie: c, body: { organizationId: "o1", organizationName: "Acme", email: "owner@acme.com", items: [{ amountCents: 999999999 }] } })).status, 400);
// multiple line items, some recurring some not: each gets its own non-catalog price on the transaction
const multiMock = globalThis.fetch;
globalThis.fetch = async (url, opts) => {
  if (String(url).includes("/transactions")) {
    const sent = JSON.parse(opts.body);
    assert.equal(sent.items.length, 2, "both line items reach Paddle");
    assert.equal(sent.items[0].price.billing_cycle.interval, "month");
    assert.equal(sent.items[1].price.billing_cycle, null);
    return { ok: true, json: async () => ({ data: { id: "txn_multi", checkout: { url: "https://pay.example/multi" } } }) };
  }
  if (String(url).includes("resend.com")) return new Response("{}", { status: 200 });
  return multiMock(url, opts);
};
env.PADDLE_SANDBOX_API_KEY = "sk_test";
env.PADDLE_SANDBOX_PRICE_ID_STANDARD = "pri_standard";
env.PADDLE_SANDBOX_PRODUCT_ID = "pro_1";
r = await call("/api/payments/requests", { method: "POST", cookie: c, body: { organizationId: "o1", organizationName: "Acme", email: "owner@acme.com", items: [{ description: "Lead Reev System", amountCents: 16700, recurring: true }, { description: "Setup fee", amountCents: 5000, recurring: false }] } });
assert.equal(r.status, 200);
const multiRow = (await (await call("/api/payments/requests", { cookie: c })).json())[0];
assert.equal(multiRow.amount_cents, 21700, "amount_cents is the sum of all line items");
assert.equal(multiRow.items.length, 2);
assert.equal(multiRow.items[1].description, "Setup fee");
await call(`/api/payments/requests/${multiRow.id}`, { method: "DELETE", cookie: c });
globalThis.fetch = multiMock;
delete env.PADDLE_SANDBOX_API_KEY;
delete env.PADDLE_SANDBOX_PRICE_ID_STANDARD;
delete env.PADDLE_SANDBOX_PRODUCT_ID;

// next-payment override: staff can set/clear a client's shown "next payment" date directly,
// independent of (and taking precedence over) Paddle's own subscriptions.current_period_end
const nextPaymentDate = Date.UTC(2026, 10, 1);
assert.equal((await call("/api/payments/clients/o1/next-payment", { method: "PATCH", cookie: c, body: { nextPaymentAt: nextPaymentDate } })).status, 200);
let acmeClient = (await (await call("/api/payments/clients", { cookie: c })).json()).find((x) => x.id === "o1");
assert.equal(acmeClient.nextPaymentAt, nextPaymentDate, "the override takes precedence over the live subscription value");
assert.equal(acmeClient.nextPaymentIsOverride, true);
assert.equal((await call("/api/payments/clients/nope/next-payment", { method: "PATCH", cookie: c, body: { nextPaymentAt: nextPaymentDate } })).status, 404);
assert.equal((await call("/api/payments/clients/o1/next-payment", { method: "PATCH", body: { nextPaymentAt: nextPaymentDate } })).status, 401, "requires a session");
assert.equal((await call("/api/payments/clients/o1/next-payment", { method: "PATCH", cookie: c, body: { nextPaymentAt: null } })).status, 200);
acmeClient = (await (await call("/api/payments/clients", { cookie: c })).json()).find((x) => x.id === "o1");
assert.equal(acmeClient.nextPaymentIsOverride, false, "clearing the override falls back to the live value");

// Paddle's webhook calls server-to-server: no session cookie, no matching Origin header, so it
// must be routed before both checks. With no Paddle secrets configured it reports that plainly.
r = await worker.fetch(new Request(O + "/api/payments/webhook", { method: "POST", body: "{}" }), env);
assert.equal(r.status, 501);
assert.match((await r.json()).error, /isn't configured/);
env.PADDLE_SANDBOX_API_KEY = "sk_test_webhook";
env.PADDLE_SANDBOX_PRICE_ID_STANDARD = "pri_standard";
env.PADDLE_SANDBOX_WEBHOOK_SECRET = "whsec_test";
r = await worker.fetch(new Request(O + "/api/payments/webhook", { method: "POST", body: "{}" }), env);
delete env.PADDLE_SANDBOX_WEBHOOK_SECRET;
delete env.PADDLE_SANDBOX_API_KEY;
delete env.PADDLE_SANDBOX_PRICE_ID_STANDARD;
assert.equal(r.status, 401, "a webhook without a valid signature is rejected");
assert.equal((await r.json()).error, "invalid signature");

// cancel / delete a payment request (seeded directly since Paddle isn't configured in this test env)
const prId = "11111111-2222-3333-4444-555555555555";
adminDb.prepare("INSERT INTO payment_requests (id, organization_id, organization_name, email, amount_cents, currency, status, recurring, created_by, created_at) VALUES (?,'o1','Acme','owner@acme.com',16700,'usd','sent',1,'hamzamunyr@gmail.com',1)").run(prId);
assert.equal((await call(`/api/payments/requests/${prId}/cancel`, { method: "POST", cookie: c })).status, 200);
assert.equal(adminDb.prepare("SELECT status FROM payment_requests WHERE id = ?").get(prId).status, "canceled");
assert.equal((await call(`/api/payments/requests/${prId}/cancel`, { method: "POST" })).status, 401, "cancel requires a session");
adminDb.prepare("UPDATE payment_requests SET status = 'paid' WHERE id = ?").run(prId);
assert.equal((await call(`/api/payments/requests/${prId}/cancel`, { method: "POST", cookie: c })).status, 400, "an already-paid request can't be canceled");
assert.equal((await call(`/api/payments/requests/${prId}`, { method: "DELETE", cookie: c })).status, 200);
assert.equal(adminDb.prepare("SELECT COUNT(*) c FROM payment_requests WHERE id = ?").get(prId).c, 0);
assert.equal((await call(`/api/payments/requests/${prId}`, { method: "DELETE", cookie: c })).status, 404, "already deleted");

// 5c. change password: wrong current refused, short refused, then the new one works for sign-in
assert.equal((await call("/api/request-code", { method: "POST", body: { email: "hamzamunyr@gmail.com", password: PW } })).status, 200);
const otherLogin = await call("/api/verify-code", { method: "POST", body: { email: "hamzamunyr@gmail.com", code: sentCode } });
assert.equal(otherLogin.status, 200);
const otherCookie = otherLogin.headers.get("set-cookie").split(";")[0];
assert.equal((await call("/api/password", { method: "POST", cookie: c, body: { current: "nope nope nope", next: "a much longer new password" } })).status, 401);
assert.equal((await call("/api/password", { method: "POST", cookie: c, body: { current: PW, next: "short" } })).status, 400);
assert.equal((await call("/api/password", { method: "POST", cookie: c, body: { current: PW, next: "a much longer new password" } })).status, 200);
assert.equal((await call("/api/me", { cookie: c })).status, 200, "this session stays signed in");
assert.equal((await call("/api/me", { cookie: otherCookie })).status, 401, "changing the password revokes other sessions");
assert.equal((await call("/api/request-code", { method: "POST", body: { email: "hamzamunyr@gmail.com", password: PW } })).status, 401, "old password no longer works");
assert.equal((await call("/api/request-code", { method: "POST", body: { email: "hamzamunyr@gmail.com", password: "a much longer new password" } })).status, 200);

// 5d. CRM: signup accounts and free-site leads are imported once; stages / tags / notes / activity / csv work
const get = async (path) => (await call(path, { cookie: c })).json();
const send = (method, path, body) => call(path, { method, cookie: c, body });
let stages = await get("/api/crm/stages");
assert.deepEqual(stages.map((x) => x.name), ["New", "Contacted", "Booked", "Won", "Lost"]);
let contacts = await get("/api/crm/contacts");
assert.equal(contacts.length, 4, "signup accounts and the free-site lead are imported alongside the seeded Acme contact");
const signup = contacts.find((x) => x.email === "owner@notincrm.com");
assert.equal(signup.source, "Signup");
assert.equal(signup.fields.Company, "NotInCrm");
const adminCreatedAccount = contacts.find((x) => x.email === "client@biz.com");
assert.equal(adminCreatedAccount.source, "Signup");
assert.equal(adminCreatedAccount.fields.Company, "Biz Roofing");
const missingContact = await call("/api/crm/contacts/99999999-9999-9999-9999-999999999999", { cookie: c });
assert.equal(missingContact.status, 404);
assert.equal((await missingContact.json()).error, "Contact not found.");
const imported = contacts.find((x) => x.source === "Free-site form");
assert.equal(imported.fields.Company, "Bob Roofing");
assert.equal(imported.stageId, "stage-new");
assert.deepEqual(imported.tagIds, ["tag-free-site"]);
assert.equal((await get("/api/crm/contacts")).length, 4, "importing again adds nothing");

const signupAt = Date.now();
mainDb.prepare("INSERT INTO organizations VALUES (?, ?, ?)").run("o3", "New Signup Co", signupAt);
mainDb.prepare("INSERT INTO users VALUES (?, ?, ?, ?, 'owner', 1, ?)").run("u3", "o3", "new@signup.com", "x", signupAt);
contacts = await get("/api/crm/contacts");
const newSignup = contacts.find((x) => x.email === "new@signup.com");
assert.equal(newSignup.source, "Signup", "a signup created after the previous CRM sync is imported");
assert.equal(newSignup.fields.Company, "New Signup Co");
assert.equal((await get("/api/crm/contacts")).length, 5, "new signup imports are idempotent");
const lead = imported;
assert.equal((await send("PATCH", `/api/crm/contacts/${lead.id}`, { stageId: "stage-contacted", phone: "555 9999", fields: { "Deal value": "167" } })).status, 200);
let detail = await get(`/api/crm/contacts/${lead.id}`);
assert.equal(detail.stageId, "stage-contacted");
assert.equal(detail.phone, "555 9999");
assert.equal(detail.fields["Deal value"], "167");
assert.equal(detail.fields.Company, "Bob Roofing", "other fields kept");
assert.ok(detail.timeline.some((t) => t.type === "stage_changed" && t.data.to === "Contacted"));
assert.equal((await send("POST", `/api/crm/contacts/${lead.id}/notes`, { body: "Called, wants a quote" })).status, 200);
assert.equal((await send("POST", `/api/crm/contacts/${lead.id}/notes`, { body: "  " })).status, 400);
assert.equal((await send("POST", "/api/crm/tags", { name: "Hot", color: "red" })).status, 200);
const hot = (await get("/api/crm/tags")).find((t) => t.name === "Hot");
assert.equal((await send("POST", `/api/crm/contacts/${lead.id}/tags`, { tagId: hot.id })).status, 200);
detail = await get(`/api/crm/contacts/${lead.id}`);
assert.equal(detail.notes.length, 1);
assert.ok(detail.tagIds.includes(hot.id));
assert.equal((await get(`/api/crm/contacts?tag=${hot.id}`)).length, 1);
assert.equal((await get("/api/crm/contacts?stage=stage-won")).length, 0);
assert.equal((await get("/api/crm/contacts?q=roofing")).length, 2);
assert.equal((await send("DELETE", `/api/crm/contacts/${lead.id}/tags/${hot.id}`)).status, 200);
// manual contact, csv import (duplicates by email skipped), export neutralises formulas
assert.equal((await send("POST", "/api/crm/contacts", { name: "Pat Plumber", email: "Pat@x.com", fields: { Company: "=cmd|calc" } })).status, 200);
const emptyImport = await send("POST", "/api/crm/import", { csv: "" });
assert.equal(emptyImport.status, 400, "an empty CSV is rejected");
const missingNameColumn = await send("POST", "/api/crm/import", { csv: "Email,Phone\r\nann@x.com,555" });
assert.equal(missingNameColumn.status, 400, "a CSV without a Name column is rejected");
const imp = await (await send("POST", "/api/crm/import", { csv: 'Name,Email,Phone,Company\r\nAnn,ann@x.com,555 1,"Ann, Inc"\r\nPat Again,pat@x.com,,\r\n,nobody@x.com,,' })).json();
assert.equal(imp.added, 1);
assert.equal(imp.skipped, 2);
const exp = await (await call("/api/crm/export.csv", { cookie: c })).text();
assert.match(exp, /"'=cmd\|calc"/);
assert.match(exp, /"Ann, Inc"/);
// stages: add, rename, delete moves contacts to the first stage
assert.equal((await send("POST", "/api/crm/stages", { name: "Quoted" })).status, 200);
stages = await get("/api/crm/stages");
const quoted = stages.find((x) => x.name === "Quoted");
await send("PATCH", `/api/crm/contacts/${lead.id}`, { stageId: quoted.id });
assert.equal((await send("PATCH", `/api/crm/stages/${quoted.id}`, { name: "Quote sent" })).status, 200);
assert.equal((await send("DELETE", `/api/crm/stages/${quoted.id}`)).status, 200);
assert.equal((await get(`/api/crm/contacts/${lead.id}`)).stageId, "stage-new");
assert.equal((await send("POST", "/api/crm/contacts", { name: "" })).status, 400);
assert.equal((await send("DELETE", `/api/crm/contacts/${lead.id}`)).status, 200);
assert.equal((await call("/api/crm/contacts")).status, 401, "crm needs a session");

// delete account: cascades across the org-scoped tables, not just the organizations row
const acmeBefore = activeAccounts.find((u) => u.organization === "Acme");
assert.equal((await call(`/api/accounts/${acmeBefore.organization_id}`, { method: "DELETE", cookie: c })).status, 200);
assert.equal(mainDb.prepare("SELECT COUNT(*) c FROM organizations WHERE id = ?").get(acmeBefore.organization_id).c, 0);
assert.equal(mainDb.prepare("SELECT COUNT(*) c FROM users WHERE organization_id = ?").get(acmeBefore.organization_id).c, 0);
assert.equal(mainDb.prepare("SELECT COUNT(*) c FROM subscriptions WHERE organization_id = ?").get(acmeBefore.organization_id).c, 0);
assert.equal((await call(`/api/accounts/${acmeBefore.organization_id}`, { method: "DELETE", cookie: c })).status, 404, "already deleted");

// 6. sign out kills the session
await call("/api/logout", { method: "POST", cookie: c });
assert.equal((await call("/api/me", { cookie: c })).status, 401);

// 7. five wrong guesses lock the code
sentCode = null;
await call("/api/request-code", { method: "POST", body: { email: "hamzamunyr@gmail.com", password: "a much longer new password" } });
const good = sentCode;
for (let i = 0; i < 5; i++) await call("/api/verify-code", { method: "POST", body: { email: "hamzamunyr@gmail.com", code: good === "222222" ? "333333" : "222222" } });
assert.equal((await call("/api/verify-code", { method: "POST", body: { email: "hamzamunyr@gmail.com", code: good } })).status, 401, "locked after 5 bad guesses");

console.log("admin flow: all checks passed");
