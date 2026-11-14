// Local end-to-end test of signup, login, forgot password, free limits and paid upgrade.
// Needs: .dev.vars with LOCAL_DEV=1 and PADDLE_SANDBOX_* test values (webhook secret whsec_localtest,
// price pri_localtest), then:  wrangler dev > api.log   and   API_LOG=api.log node test/e2e.mjs
import { readFileSync } from "node:fs";
import { createHmac } from "node:crypto";

const API = "http://127.0.0.1:8787";
const LOG = process.env.API_LOG; // file that `wrangler dev` output is redirected to
const RUN = Date.now();
const WH_SECRET = "whsec_localtest";
let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { (cond ? pass++ : fail++); console.log(`${cond ? "PASS" : "FAIL"}  ${name}${cond ? "" : "  -> " + extra}`); };

async function call(path, { method = "GET", body, cookie, headers = {} } = {}) {
  const res = await fetch(API + path, { method, headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}), ...headers }, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) });
  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch { json = text; }
  const set = res.headers.get("set-cookie");
  return { status: res.status, json, cookie: set ? set.split(";")[0] : undefined };
}
const lastCode = (to) => {
  const lines = readFileSync(LOG, "utf8").split("\n").filter((l) => l.includes("[dev email]") && l.toLowerCase().includes(`to=${to.toLowerCase()}`));
  const m = lines.at(-1)?.match(/subject=(\d{6})/);
  return m?.[1];
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function signup(email, org, password) {
  const start = await call("/auth/signup/start", { method: "POST", body: { email } });
  if (start.status !== 200) return { start };
  await wait(300);
  const code = lastCode(email.trim().toLowerCase());
  const verify = await call("/auth/signup/verify", { method: "POST", body: { email, code, password, orgName: org } });
  return { start, code, verify };
}

// ---------- A. FREE signup ----------
console.log("\n== A. Free plan signup ==");
const freeEmail = `Free.User@r${RUN}.test`;
const A = await signup(freeEmail, "Free Roofing Co", "password123");
ok("signup/start sends code", A.start.status === 200, JSON.stringify(A.start));
ok("code emailed (6 digits)", /^\d{6}$/.test(A.code ?? ""), String(A.code));
ok("signup/verify creates account + session", A.verify?.status === 200 && !!A.verify.cookie, JSON.stringify(A.verify));
let freeCookie = A.verify?.cookie;
const me = await call("/auth/me", { cookie: freeCookie });
ok("/auth/me stores email lowercased", me.json?.email === `free.user@r${RUN}.test`, JSON.stringify(me.json));
const sub = await call("/api/billing/subscription", { cookie: freeCookie });
ok("new account is on free plan", sub.json?.plan === "free", JSON.stringify(sub.json));

console.log("\n== B. Email case-insensitivity ==");
const l1 = await call("/auth/login", { method: "POST", body: { email: `free.user@r${RUN}.test`, password: "password123" } });
const l2 = await call("/auth/login", { method: "POST", body: { email: `FREE.USER@r${RUN}.test`, password: "password123" } });
const l3 = await call("/auth/login", { method: "POST", body: { email: `  Free.User@r${RUN}.test `, password: "password123" } });
ok("login lowercase works", l1.status === 200, JSON.stringify(l1.json));
ok("login UPPERCASE works", l2.status === 200, JSON.stringify(l2.json));
ok("login with spaces + mixed case works", l3.status === 200, JSON.stringify(l3.json));
const bad = await call("/auth/login", { method: "POST", body: { email: freeEmail, password: "wrongpass" } });
ok("wrong password rejected", bad.status === 401);
const dup = await call("/auth/signup/start", { method: "POST", body: { email: `FREE.user@r${RUN}.test` } });
ok("signup again with different case is rejected as already registered", dup.status === 400 && /already/.test(dup.json?.error ?? ""), JSON.stringify(dup));

console.log("\n== C. Free plan limits ==");
const w1 = await call("/api/websites", { method: "POST", cookie: freeCookie, body: { name: "Site 1" } });
const w2 = await call("/api/websites", { method: "POST", cookie: freeCookie, body: { name: "Site 2" } });
ok("free: 1st website allowed", w1.status === 201, JSON.stringify(w1.json).slice(0, 200));
ok("free: 2nd website blocked (402)", w2.status === 402, `${w2.status} ${JSON.stringify(w2.json).slice(0, 200)}`);
let blockedAt = null, created = 0;
for (let i = 1; i <= 102; i++) {
  const r = await call("/api/contacts", { method: "POST", cookie: freeCookie, body: { name: `Lead ${i}`, email: `lead${i}@x.com` } });
  if (r.status === 201) created++; else { blockedAt = { i, status: r.status, body: r.json }; break; }
}
ok("free: lead limit blocks after 100 (402)", created === 100 && blockedAt?.status === 402, JSON.stringify({ created, blockedAt }));
const et = (n) => call("/api/event-types", { method: "POST", cookie: freeCookie, body: { name: `Call ${n}`, slug: `call-${n}-${RUN}`, durationMinutes: 30, duration: 30 } });
const e1 = await et(1), e2 = await et(2);
ok("free: 1st booking page allowed", e1.status === 201, `${e1.status} ${JSON.stringify(e1.json).slice(0, 200)}`);
ok("free: 2nd booking page blocked (402)", e2.status === 402, `${e2.status} ${JSON.stringify(e2.json).slice(0, 200)}`);

// ---------- D. PAID signup ----------
console.log("\n== D. Paid plan signup ==");
const paidEmail = `Paid.User@r${RUN}.test`;
const D = await signup(paidEmail, "Paid HVAC Co", "password123");
ok("paid user signup works", D.verify?.status === 200, JSON.stringify(D));
const paidCookie = D.verify?.cookie;
const cfg = await call("/api/billing/checkout/paddle/config", { cookie: paidCookie });
ok("checkout config returns token, price and organizationId", !!cfg.json?.clientToken && cfg.json?.priceIds?.standard === "pri_localtest" && !!cfg.json?.organizationId, JSON.stringify(cfg.json));
const noAuthCfg = await call("/api/billing/checkout/paddle/config");
ok("checkout config needs login", noAuthCfg.status === 401, String(noAuthCfg.status));

const orgId = cfg.json?.organizationId;
const event = { event_type: "subscription.created", occurred_at: new Date().toISOString(), data: { id: "sub_localtest1", customer_id: "ctm_localtest1", status: "active", custom_data: { organizationId: orgId }, items: [{ price: { id: "pri_localtest", product_id: "pro_localtest" } }], current_billing_period: { ends_at: new Date(Date.now() + 30 * 864e5).toISOString() } } };
const raw = JSON.stringify(event);
const ts = Math.floor(Date.now() / 1000);
const h1 = createHmac("sha256", WH_SECRET).update(`${ts}:${raw}`).digest("hex");
const badWh = await call("/billing/webhook/paddle", { method: "POST", body: raw, headers: { "paddle-signature": `ts=${ts};h1=deadbeef` } });
ok("webhook with bad signature rejected (401)", badWh.status === 401, String(badWh.status));
const wh = await call("/billing/webhook/paddle", { method: "POST", body: raw, headers: { "paddle-signature": `ts=${ts};h1=${h1}` } });
ok("signed webhook accepted", wh.status === 200, JSON.stringify(wh));
const sub2 = await call("/api/billing/subscription", { cookie: paidCookie });
ok("after payment account is on standard plan", sub2.json?.plan === "standard" && sub2.json?.status === "active", JSON.stringify(sub2.json));
const pw1 = await call("/api/websites", { method: "POST", cookie: paidCookie, body: { name: "P1" } });
ok("paid: website allowed", pw1.status === 201, JSON.stringify(pw1.json).slice(0, 200));
let pBlocked = 0;
for (let i = 1; i <= 105; i++) { const r = await call("/api/contacts", { method: "POST", cookie: paidCookie, body: { name: `P${i}`, email: `p${i}@x.com` } }); if (r.status !== 201) { pBlocked = r.status; break; } }
ok("paid: no 100 lead cap", pBlocked === 0, String(pBlocked));
const pe1 = await call("/api/event-types", { method: "POST", cookie: paidCookie, body: { name: "A", slug: `a-${RUN}`, durationMinutes: 30, duration: 30 } });
const pe2 = await call("/api/event-types", { method: "POST", cookie: paidCookie, body: { name: "B", slug: `b-${RUN}`, durationMinutes: 30, duration: 30 } });
ok("paid: multiple booking pages allowed", pe1.status === 201 && pe2.status === 201, `${pe1.status} ${pe2.status}`);
const cancelEv = JSON.stringify({ ...event, event_type: "subscription.canceled", occurred_at: new Date(Date.now() + 5000).toISOString(), data: { ...event.data, status: "canceled" } });
const ts2 = Math.floor(Date.now() / 1000);
await call("/billing/webhook/paddle", { method: "POST", body: cancelEv, headers: { "paddle-signature": `ts=${ts2};h1=${createHmac("sha256", WH_SECRET).update(`${ts2}:${cancelEv}`).digest("hex")}` } });
const sub3 = await call("/api/billing/subscription", { cookie: paidCookie });
ok("canceled subscription reported as canceled", sub3.json?.status === "canceled", JSON.stringify(sub3.json));

// ---------- E. Forgot password ----------
console.log("\n== E. Forgot password ==");
const unk = await call("/auth/password-reset/start", { method: "POST", body: { email: "nobody@nowhere.com" } });
ok("unknown email gets same ok (no account leak)", unk.status === 200 && unk.json?.ok === true, JSON.stringify(unk));
const rs = await call("/auth/password-reset/start", { method: "POST", body: { email: `FREE.USER@r${RUN}.test` } });
ok("reset start works with different case", rs.status === 200, JSON.stringify(rs));
await wait(300);
const rcode = lastCode(`free.user@r${RUN}.test`);
ok("reset code emailed", /^\d{6}$/.test(rcode ?? ""), String(rcode));
const wrong = await call("/auth/password-reset/verify", { method: "POST", body: { email: `free.user@r${RUN}.test`, code: "000000", password: "newpassword456" } });
ok("wrong reset code rejected", wrong.status === 400, JSON.stringify(wrong));
const short = await call("/auth/password-reset/verify", { method: "POST", body: { email: `free.user@r${RUN}.test`, code: rcode, password: "short" } });
ok("too-short new password rejected", short.status === 400, JSON.stringify(short));
const rv = await call("/auth/password-reset/verify", { method: "POST", body: { email: `Free.User@r${RUN}.test`, code: rcode, password: "newpassword456" } });
ok("reset with correct code works", rv.status === 200, JSON.stringify(rv));
const oldLogin = await call("/auth/login", { method: "POST", body: { email: freeEmail, password: "password123" } });
const newLogin = await call("/auth/login", { method: "POST", body: { email: freeEmail, password: "newpassword456" } });
ok("old password no longer works", oldLogin.status === 401, String(oldLogin.status));
ok("new password works", newLogin.status === 200, String(newLogin.status));
const oldSession = await call("/auth/me", { cookie: freeCookie });
ok("old sessions are signed out after reset", oldSession.status === 401, String(oldSession.status));
const reuse = await call("/auth/password-reset/verify", { method: "POST", body: { email: freeEmail, code: rcode, password: "another12345" } });
ok("reset code cannot be reused", reuse.status === 400, JSON.stringify(reuse));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
