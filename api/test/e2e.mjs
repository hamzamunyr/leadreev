// Local end-to-end test of signup, login, forgot password, free limits and paid upgrade.
// Needs: .dev.vars with LOCAL_DEV=1 and PADDLE_SANDBOX_* test values (webhook secret whsec_localtest,
// price pri_localtest), then:  wrangler dev > api.log   and   API_LOG=api.log node test/e2e.mjs
import { readFileSync } from "node:fs";
import { createHmac } from "node:crypto";

const API = "http://127.0.0.1:8787";
const LOG = process.env.API_LOG; // file that `wrangler dev` output is redirected to
const RUN = Date.now();
const TEST_IP = `10.${Math.floor(RUN / 65536) % 256}.${Math.floor(RUN / 256) % 256}.${RUN % 256}`;
const WH_SECRET = "whsec_localtest";
let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { (cond ? pass++ : fail++); console.log(`${cond ? "PASS" : "FAIL"}  ${name}${cond ? "" : "  -> " + extra}`); };

async function call(path, { method = "GET", body, cookie, headers = {} } = {}) {
  const res = await fetch(API + path, { method, headers: { "content-type": "application/json", "cf-connecting-ip": TEST_IP, ...(cookie ? { cookie } : {}), ...headers }, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) });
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
const incompleteSignup = await call("/auth/signup/verify", {
  method: "POST",
  body: { email: `pending@r${RUN}.test` },
});
ok("signup verification rejects missing required fields", incompleteSignup.status === 400 && /required/.test(incompleteSignup.json?.error ?? ""), JSON.stringify(incompleteSignup.json));
const unauthPing = await call("/api/ping");
const invalidSessionPing = await call("/api/ping", { cookie: "session=not-a-valid-session" });
ok("protected API rejects a missing session", unauthPing.status === 401, String(unauthPing.status));
ok("protected API rejects an invalid session", invalidSessionPing.status === 401, String(invalidSessionPing.status));

console.log("\n== B. Email case-insensitivity ==");
const l1 = await call("/auth/login", { method: "POST", body: { email: `free.user@r${RUN}.test`, password: "password123" } });
const l2 = await call("/auth/login", { method: "POST", body: { email: `FREE.USER@r${RUN}.test`, password: "password123" } });
const l3 = await call("/auth/login", { method: "POST", body: { email: `  Free.User@r${RUN}.test `, password: "password123" } });
ok("login lowercase works", l1.status === 200, JSON.stringify(l1.json));
ok("login UPPERCASE works", l2.status === 200, JSON.stringify(l2.json));
ok("login with spaces + mixed case works", l3.status === 200, JSON.stringify(l3.json));
const bad = await call("/auth/login", { method: "POST", body: { email: freeEmail, password: "wrongpass" } });
ok("wrong password rejected", bad.status === 401);
const missingLoginEmail = await call("/auth/login", { method: "POST", body: { password: "password123" } });
const missingLoginPassword = await call("/auth/login", { method: "POST", body: { email: freeEmail } });
ok("login rejects a missing email", missingLoginEmail.status === 400, JSON.stringify(missingLoginEmail.json));
ok("login rejects a missing password", missingLoginPassword.status === 400, JSON.stringify(missingLoginPassword.json));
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
const missingResetEmail = await call("/auth/password-reset/start", { method: "POST", body: {} });
ok("password reset rejects a missing email", missingResetEmail.status === 400, JSON.stringify(missingResetEmail.json));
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

// ---------- F. Security and correctness fixes from the code review ----------
console.log("");
console.log("== F. Review fixes ==");
const F = await signup(`Review.User@r${RUN}.test`, "Review Co", "password123");
const fc = F.verify?.cookie;
const fme = await call("/auth/me", { cookie: fc });
// F1: writes from a foreign origin are refused (customer sites share the cookie domain)
const evil = await call("/api/contacts", { method: "POST", cookie: fc, body: { name: "x" }, headers: { origin: "https://site.leadreev.com" } });
ok("write from a foreign origin is blocked (403)", evil.status === 403, String(evil.status));
const good = await call("/api/contacts", { method: "POST", cookie: fc, body: { name: "ok" }, headers: { origin: "https://app.leadreev.com" } });
ok("write from app.leadreev.com is allowed", good.status === 201, String(good.status));
const foreignWebsite = await call(`/api/websites/${pw1.json?.id}`, { cookie: fc });
ok("website lookup does not expose another workspace's data", foreignWebsite.status === 404, `${foreignWebsite.status} ${JSON.stringify(foreignWebsite.json)}`);
const missingTemplate = await call("/api/templates/does-not-exist/use", { method: "POST", cookie: fc, body: {} });
ok("using a missing template returns 404", missingTemplate.status === 404, JSON.stringify(missingTemplate.json));
const draftForm = await call("/api/forms", { method: "POST", cookie: fc, body: { name: `Contact form ${RUN}` } });
ok("signed-in users can create a draft form", draftForm.status === 201 && draftForm.json?.status === "draft", JSON.stringify(draftForm.json));
const hiddenDraftForm = await call(`/public/forms/${draftForm.json?.id}`);
ok("draft forms are not publicly visible", hiddenDraftForm.status === 404, String(hiddenDraftForm.status));
const publishForm = await call(`/api/forms/${draftForm.json?.id}`, { method: "PATCH", cookie: fc, body: { status: "published" } });
const publicForm = await call(`/public/forms/${draftForm.json?.id}`);
ok("published forms are publicly accessible", publishForm.status === 200 && publicForm.status === 200 && publicForm.json?.id === draftForm.json?.id, `${publishForm.status}/${publicForm.status}`);
const missingFormAnswers = await call(`/public/forms/${draftForm.json?.id}/submit`, { method: "POST", body: {} });
ok("public form submission requires mandatory fields", missingFormAnswers.status === 400 && /Full name is required/.test(missingFormAnswers.json?.error ?? ""), JSON.stringify(missingFormAnswers.json));
const validFormAnswers = await call(`/public/forms/${draftForm.json?.id}/submit`, {
  method: "POST",
  body: { name: "Form Lead", email: `form-lead-${RUN}@x.com` },
});
ok("valid public form submission is accepted", validFormAnswers.status === 200, JSON.stringify(validFormAnswers.json));
// F2: a stage from another workspace is rejected
const otherStages = await call("/api/pipeline-stages", { cookie: paidCookie });
const foreignStage = otherStages.json?.[0]?.id;
const crossStage = await call("/api/contacts", { method: "POST", cookie: fc, body: { name: "Sneaky", pipelineStageId: foreignStage } });
ok("contact cannot use another workspace's pipeline stage", crossStage.status === 400, `${crossStage.status} ${JSON.stringify(crossStage.json)}`);
// F3: CSV import keeps quoted commas, and export defuses formulas
const csv = 'name,email,phone\n"Smith, John",john@x.com,555-0101\n"=HYPERLINK(""http://evil"")",evil@x.com,555-0102\n';
const imp = await call("/api/contacts/import", { method: "POST", cookie: fc, body: { csv, columnMap: { name: "name", email: "email", phone: "phone" } } });
ok("CSV import handles quoted commas", imp.status === 200 && imp.json?.imported === 2, JSON.stringify(imp.json));
const list = await call("/api/contacts", { cookie: fc });
ok("quoted name kept whole", (list.json ?? []).some((c) => c.name === "Smith, John"), JSON.stringify((list.json ?? []).map((c) => c.name)));
const exp = await fetch(API + "/api/contacts/export", { headers: { cookie: fc } });
const expText = await exp.text();
ok("CSV export neutralises formula cells", !expText.split("\n").some((l) => l.startsWith("=")) && expText.includes("'=HYPERLINK"), expText.slice(0, 200));
// F4: booking page input checks
const evt = await call("/api/event-types", { method: "POST", cookie: fc, body: { name: "Intro", slug: `intro-${RUN}` } });
const evtId = evt.json?.id;
const badSlots = await call(`/public/book/${evtId}/slots?date=not-a-date`);
ok("slots with a bad date returns 400 (not a crash)", badSlots.status === 400, String(badSlots.status));
const badBook = await call(`/public/book/${evtId}`, { method: "POST", body: { name: "A", email: "not-an-email", startAt: new Date(Date.now() + 864e5).toISOString() } });
ok("public booking rejects an invalid email", badBook.status === 400, `${badBook.status} ${JSON.stringify(badBook.json)}`);
const badWait = await call(`/public/book/${evtId}/waitlist`, { method: "POST", body: { name: "A" } });
ok("waitlist rejects a missing email (400)", badWait.status === 400, String(badWait.status));
// F5: automations are validated
const badAuto = await call("/api/automations", { method: "POST", cookie: fc, body: { name: "x", triggerType: "form_submitted", actions: [{ type: "rm_rf", params: {} }] } });
ok("automation with unknown action is rejected", badAuto.status === 400, String(badAuto.status));
const goodAuto = await call("/api/automations", { method: "POST", cookie: fc, body: { name: "Tag it", triggerType: "form_submitted", actions: [{ type: "create_task", params: { title: "Call" } }] } });
ok("valid automation is created", goodAuto.status === 201, String(goodAuto.status));
const badStatus = await call(`/api/automations/${goodAuto.json?.id}/status`, { method: "POST", cookie: fc, body: { status: "exploded" } });
ok("automation status must be a known value", badStatus.status === 400, String(badStatus.status));
// F6: cancelled subscription drops back to the free limits
const cancelled = await call("/api/billing/subscription", { cookie: paidCookie });
ok("cancelled subscription reports free plan", cancelled.json?.plan === "free" && cancelled.json?.status === "canceled", JSON.stringify(cancelled.json));
// F7: login throttling after repeated failures
const victim = `Review.User@r${RUN}.test`;
let throttled = false;
for (let i = 0; i < 12; i++) { const r = await call("/auth/login", { method: "POST", body: { email: victim, password: "wrong-" + i } }); if (r.status === 429) { throttled = true; break; } }
ok("repeated wrong passwords get throttled (429)", throttled);
const lockedGood = await call("/auth/login", { method: "POST", body: { email: victim, password: "password123" } });
ok("even the right password waits out the lockout", lockedGood.status === 429, String(lockedGood.status));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
