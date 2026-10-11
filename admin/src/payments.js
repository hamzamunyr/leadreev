// Payment requests: staff pick a client org, send them a Paddle-hosted payment link by email for
// the $167/mo Lead Reev System (see billing.ts PLAN_LIMITS in the api worker -- "standard" is the
// one paid plan). ADMIN_DB keeps the send log; MAIN_DB has the organizations/owners to pick from.
const jsonRes = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer" },
  });
const err = (message, status = 400) => jsonRes({ error: message }, status);

const AMOUNT_CENTS = 16700; // $167.00 -- the default/standard plan, see prd.md section 3
const MIN_AMOUNT_CENTS = 100; // $1.00
const MAX_AMOUNT_CENTS = 100000000; // $1,000,000.00 -- just a sanity ceiling against a typo
const DEFAULT_DESCRIPTION = "Lead Reev System";

async function getPaddleConfig(env) {
  const live = env.PADDLE_ENV === "live";
  const apiKey = live ? env.PADDLE_API_KEY : env.PADDLE_SANDBOX_API_KEY;
  const priceIdMonthly = live ? env.PADDLE_PRICE_ID_STANDARD : env.PADDLE_SANDBOX_PRICE_ID_STANDARD;
  const priceIdOneTime = live ? env.PADDLE_PRICE_ID_STANDARD_ONETIME : env.PADDLE_SANDBOX_PRICE_ID_STANDARD_ONETIME;
  const productId = live ? env.PADDLE_PRODUCT_ID : env.PADDLE_SANDBOX_PRODUCT_ID;
  const webhookSecret = live ? env.PADDLE_WEBHOOK_SECRET : env.PADDLE_SANDBOX_WEBHOOK_SECRET;
  if (!apiKey || !priceIdMonthly) return null; // the one-time price/product id are optional -- the default $167 monthly flow still works
  return { apiHost: live ? "https://api.paddle.com" : "https://sandbox-api.paddle.com", apiKey, priceIdMonthly, priceIdOneTime, productId, webhookSecret };
}

// items: [{ description, amountCents, recurring }, ...] -- one or more line items on the same
// invoice/transaction. Paddle allows mixing one-time (billing_cycle null) and recurring items in
// one transaction as long as all recurring items share the same interval -- true here since the
// only interval this admin offers is monthly.
async function createPaddleTransaction(env, { email, organizationId, items }) {
  const config = await getPaddleConfig(env);
  if (!config) {
    return { error: "Paddle isn't configured on this deployment yet. Add PADDLE_API_KEY (or PADDLE_SANDBOX_API_KEY) and PADDLE_PRICE_ID_STANDARD (or PADDLE_SANDBOX_PRICE_ID_STANDARD) as Worker secrets." };
  }
  const paddleItems = [];
  for (const line of items) {
    if (items.length === 1 && line.amountCents === AMOUNT_CENTS && !line.description) {
      // The common case: bill the catalog price so Paddle's own reporting groups these together.
      const priceId = line.recurring ? config.priceIdMonthly : config.priceIdOneTime;
      if (!priceId) return { error: "One-time billing isn't configured yet. Add PADDLE_PRICE_ID_STANDARD_ONETIME (or PADDLE_SANDBOX_PRICE_ID_STANDARD_ONETIME) as a Worker secret, or tick \"bill monthly\"." };
      paddleItems.push({ price_id: priceId, quantity: 1 });
      continue;
    }
    // A custom amount, a custom description, or more than one line item: Paddle supports a
    // one-off, non-catalog price inline on the transaction -- no need to pre-create a price in
    // the dashboard for every amount/name staff might type in.
    if (!config.productId) return { error: "Custom amounts aren't configured yet. Add PADDLE_PRODUCT_ID (or PADDLE_SANDBOX_PRODUCT_ID) as a Worker secret." };
    paddleItems.push({
      quantity: 1,
      price: {
        description: (line.description || DEFAULT_DESCRIPTION) + (line.recurring ? " (custom monthly)" : " (custom one-time)"),
        product_id: config.productId,
        unit_price: { amount: String(line.amountCents), currency_code: "USD" },
        billing_cycle: line.recurring ? { interval: "month", frequency: 1 } : null,
      },
    });
  }
  const res = await fetch(`${config.apiHost}/transactions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${config.apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      items: paddleItems,
      customer: { email },
      collection_mode: "automatic",
      custom_data: { organizationId },
      // app.leadreev.com isn't an approved Paddle domain; leadreev.com/pay is (see
      // app/app/(marketing)/pay/page.tsx) -- this overrides Paddle's account-level default
      // payment link so the emailed URL always lands on leadreev.com, never app.leadreev.com.
      checkout: { url: "https://leadreev.com/pay" },
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return { error: data?.error?.detail || "Paddle rejected the request." };
  const checkoutUrl = data?.data?.checkout?.url || null;
  if (!checkoutUrl) return { error: "Paddle didn't return a checkout link — check that hosted checkout is enabled for this price." };
  return { transactionId: data.data.id, checkoutUrl };
}

// invoiceNumber: short, stable, non-guessable-enough id shown to the client (first 8 chars of
// the payment_requests row id) -- not a sequential counter, since we don't need one.
async function emailPaymentLink(env, { to, businessName, checkoutUrl, invoiceNumber, createdAt, items }) {
  if (!env.RESEND_API_KEY) return false;
  const totalCents = items.reduce((sum, line) => sum + line.amountCents, 0);
  const amount = (totalCents / 100).toFixed(2);
  const anyRecurring = items.some((line) => line.recurring);
  const safeName = businessName.replace(/[<>&"]/g, "");
  const dateStr = new Date(createdAt).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  const rows = items.map((line) => {
    const lineAmount = (line.amountCents / 100).toFixed(2);
    const safeDescription = (line.description || DEFAULT_DESCRIPTION).replace(/[<>&"]/g, "");
    const lineBilling = line.recurring ? `$${lineAmount} <span style="color:#6b7280">/ month</span>` : `$${lineAmount} <span style="color:#6b7280">one-time</span>`;
    return `
      <tr style="border-bottom:1px solid #e5e7eb">
        <td style="padding:14px 0;font-size:14px">${safeDescription}${line.recurring ? " (monthly)" : " (one-time)"}</td>
        <td style="padding:14px 0;font-size:14px;text-align:right">${lineBilling}</td>
      </tr>`;
  }).join("");
  const html = `
<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:560px;margin:0 auto;color:#111">
  <div style="padding:28px 0 20px;border-bottom:2px solid #111">
    <div style="font-size:20px;font-weight:700;letter-spacing:-0.02em">Lead Reev</div>
  </div>
  <div style="padding:24px 0 8px;display:flex;justify-content:space-between">
    <div>
      <div style="font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:#6b7280">Invoice to</div>
      <div style="font-size:15px;font-weight:600;margin-top:4px">${safeName}</div>
      <div style="font-size:14px;color:#6b7280">${to}</div>
    </div>
    <div style="text-align:right">
      <div style="font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:#6b7280">Invoice</div>
      <div style="font-size:14px;margin-top:4px">#${invoiceNumber}</div>
      <div style="font-size:14px;color:#6b7280">${dateStr}</div>
    </div>
  </div>
  <table style="width:100%;border-collapse:collapse;margin-top:20px">
    <thead>
      <tr style="border-bottom:1px solid #e5e7eb">
        <th style="text-align:left;padding:10px 0;font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:#6b7280">Description</th>
        <th style="text-align:right;padding:10px 0;font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:#6b7280">Amount</th>
      </tr>
    </thead>
    <tbody>${rows}
    </tbody>
    <tfoot>
      <tr>
        <td style="padding:14px 0;font-size:15px;font-weight:700">Total due</td>
        <td style="padding:14px 0;font-size:15px;font-weight:700;text-align:right">$${amount}</td>
      </tr>
    </tfoot>
  </table>
  <div style="text-align:center;margin:28px 0">
    <a href="${checkoutUrl}" style="display:inline-block;background:#111;color:#fff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 28px;border-radius:8px">Pay this invoice</a>
  </div>
  <div style="font-size:13px;color:#6b7280;line-height:1.6;padding-top:12px;border-top:1px solid #e5e7eb">
    No setup fee, price locked for life, 30 day money back guarantee. Payments are processed securely by Paddle.
    <br>Questions? Just reply to this email.
  </div>
</div>`;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: "Lead Reev <notifications@mail.leadreev.com>",
      to,
      subject: `Invoice #${invoiceNumber} from Lead Reev — $${amount}${anyRecurring ? "/mo" : ""}`,
      html,
    }),
  });
  return res.ok;
}

// Paddle's webhook signature: header is "ts=<unix-seconds>;h1=<hex-hmac>" where
// h1 = HMAC-SHA256(secret, `${ts}:${rawBody}`). Same scheme as api/src/services/billing.ts.
async function verifyPaddleSignature(rawBody, signatureHeader, secret) {
  if (!signatureHeader) return false;
  const parts = Object.fromEntries(signatureHeader.split(";").map((p) => p.split("=")));
  if (!parts.ts || !parts.h1) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signed = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${parts.ts}:${rawBody}`));
  const computed = Array.from(new Uint8Array(signed)).map((b) => b.toString(16).padStart(2, "0")).join("");
  if (computed.length !== parts.h1.length) return false;
  let diff = 0;
  for (let i = 0; i < computed.length; i++) diff |= computed.charCodeAt(i) ^ parts.h1.charCodeAt(i);
  return diff === 0;
}

// Public (no session) -- Paddle calls this server-to-server. Auto-updates a payment request's
// status so staff don't have to click "Mark paid" by hand; that button stays as a manual fallback.
export async function paddleWebhookRoute(req, env) {
  const config = await getPaddleConfig(env);
  if (!config || !config.webhookSecret) return jsonRes({ error: "Paddle webhook isn't configured." }, 501);

  const rawBody = await req.text();
  const valid = await verifyPaddleSignature(rawBody, req.headers.get("Paddle-Signature"), config.webhookSecret);
  if (!valid) return jsonRes({ error: "invalid signature" }, 401); // never 2xx an unverified delivery

  const event = JSON.parse(rawBody);
  const db = env.ADMIN_DB;
  if (event.event_type === "transaction.completed") {
    await db.prepare("UPDATE payment_requests SET status = 'paid', paid_at = ? WHERE paddle_transaction_id = ? AND status != 'paid'").bind(Date.now(), event.data.id).run();
  } else if (event.event_type === "transaction.payment_failed") {
    await db.prepare("UPDATE payment_requests SET status = 'failed' WHERE paddle_transaction_id = ? AND status = 'sent'").bind(event.data.id).run();
  }
  return jsonRes({ ok: true });
}

const audit = (env, admin, action, target) =>
  env.ADMIN_DB.prepare("INSERT INTO admin_audit (admin_email, action, target, created_at) VALUES (?, ?, ?, ?)").bind(admin, action, target || null, Date.now()).run();

// Emails of everyone tracked in Lead Reev's own sales CRM (see crm.js) -- used to tell a real
// lead/client apart from a raw signup that never went through the pipeline.
async function crmEmailSet(env) {
  const { results } = await env.ADMIN_DB.prepare("SELECT DISTINCT email FROM crm_contacts WHERE email IS NOT NULL").all();
  return new Set(results.map((r) => r.email.toLowerCase()));
}

async function latestRequestByOrg(env) {
  const { results } = await env.ADMIN_DB.prepare("SELECT organization_id, status, created_at FROM payment_requests ORDER BY created_at DESC").all();
  const map = new Map();
  for (const r of results) if (!map.has(r.organization_id)) map.set(r.organization_id, r);
  return map;
}

async function nextPaymentOverrides(env) {
  const { results } = await env.ADMIN_DB.prepare("SELECT organization_id, next_payment_at FROM next_payment_overrides").all();
  return new Map(results.map((r) => [r.organization_id, r.next_payment_at]));
}

// Every organization, enriched with whether it's a tracked CRM lead and its payment status:
// "active" once a real subscription is live, else the most recent payment request's status
// (sent/paid/failed), else "none".
async function clientsOverview(env) {
  const { results: orgs } = await env.MAIN_DB.prepare(
    `SELECT o.id, o.name, o.created_at,
            (SELECT u.email FROM users u WHERE u.organization_id = o.id AND u.role = 'owner' ORDER BY u.created_at ASC LIMIT 1) AS owner_email,
            COALESCE(s.plan, 'free') AS plan, COALESCE(s.status, 'none') AS status, s.current_period_end AS nextPaymentAt,
            (SELECT COUNT(*) FROM websites w WHERE w.organization_id = o.id) AS websites,
            (SELECT COUNT(*) FROM contacts c WHERE c.organization_id = o.id) AS contacts
     FROM organizations o LEFT JOIN subscriptions s ON s.organization_id = o.id
     ORDER BY o.created_at DESC LIMIT 500`
  ).all();
  const crmEmails = await crmEmailSet(env);
  const lastRequests = await latestRequestByOrg(env);
  const overrides = await nextPaymentOverrides(env);
  return orgs.map((o) => {
    const lastRequest = lastRequests.get(o.id) || null;
    // past_due means a renewal charge on a live subscription just failed and Paddle is retrying --
    // that's a real payment failure, not "active", even though the subscription isn't canceled
    // yet. trialing counts as active (nothing's been charged or failed yet).
    const paymentStatus =
      o.status === "active" || o.status === "trialing" ? "active" :
      o.status === "past_due" ? "failed" :
      lastRequest ? lastRequest.status : "none";
    // A staff-set override always wins -- it's the most recent explicit intent, and it's how a
    // client with no live Paddle subscription gets a next-payment date shown at all.
    const nextPaymentAt = overrides.has(o.id) ? overrides.get(o.id) : o.nextPaymentAt;
    const nextPaymentIsOverride = overrides.has(o.id);
    return { ...o, inCrm: !!(o.owner_email && crmEmails.has(o.owner_email.toLowerCase())), paymentStatus, nextPaymentAt, nextPaymentIsOverride, lastRequestAt: lastRequest ? lastRequest.created_at : null };
  });
}

// Only clients that actually came through the lead/CRM pipeline can be sent a payment request --
// not every raw organization signup.
async function organizationsForPicker(env) {
  return (await clientsOverview(env)).filter((c) => c.inCrm);
}

// Returns a Response for /api/payments/* paths, or null if the path is not one of these.
export async function paymentsRoute(req, env, session, url) {
  const path = url.pathname;
  if (!path.startsWith("/api/payments/")) return null;
  const method = req.method;
  const body = method === "GET" ? {} : await req.json().catch(() => ({}));
  const db = env.ADMIN_DB;

  if (path === "/api/payments/organizations" && method === "GET") return jsonRes(await organizationsForPicker(env));
  if (path === "/api/payments/clients" && method === "GET") return jsonRes(await clientsOverview(env));

  const nextPaymentMatch = path.match(/^\/api\/payments\/clients\/([^/]+)\/next-payment$/);
  if (nextPaymentMatch && method === "PATCH") {
    const organizationId = nextPaymentMatch[1];
    const org = await env.MAIN_DB.prepare("SELECT name FROM organizations WHERE id = ?").bind(organizationId).first();
    if (!org) return err("Client not found.", 404);
    if (body.nextPaymentAt === null) {
      // Clearing the override falls back to Paddle's own current_period_end, if any.
      await db.prepare("DELETE FROM next_payment_overrides WHERE organization_id = ?").bind(organizationId).run();
      await audit(env, session.email, "next_payment_cleared", org.name);
      return jsonRes({ ok: true });
    }
    const nextPaymentAt = Math.round(Number(body.nextPaymentAt));
    if (!Number.isFinite(nextPaymentAt) || nextPaymentAt <= 0) return err("Enter a valid date.");
    await db
      .prepare(
        "INSERT INTO next_payment_overrides (organization_id, next_payment_at, updated_by, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(organization_id) DO UPDATE SET next_payment_at = excluded.next_payment_at, updated_by = excluded.updated_by, updated_at = excluded.updated_at"
      )
      .bind(organizationId, nextPaymentAt, session.email, Date.now())
      .run();
    await audit(env, session.email, "next_payment_updated", org.name);
    return jsonRes({ ok: true });
  }

  if (path === "/api/payments/requests" && method === "GET") {
    const q = (url.searchParams.get("q") || "").trim().slice(0, 100);
    const where = q ? "WHERE organization_name LIKE ?1 ESCAPE '\\' OR email LIKE ?1 ESCAPE '\\'" : "";
    const args = q ? [`%${q.replace(/[%_\\]/g, (c) => "\\" + c)}%`] : [];
    const { results } = await db
      .prepare(`SELECT id, organization_id, organization_name, email, amount_cents, currency, status, checkout_url, recurring, description, items, created_by, created_at, paid_at FROM payment_requests ${where} ORDER BY created_at DESC LIMIT 500`)
      .bind(...args)
      .all();
    // items is stored as a JSON string; hand the parsed array to the client instead.
    return jsonRes(results.map((r) => ({ ...r, items: r.items ? JSON.parse(r.items) : null })));
  }

  if (path === "/api/payments/requests" && method === "POST") {
    const organizationId = typeof body.organizationId === "string" ? body.organizationId : "";
    const organizationName = typeof body.organizationName === "string" ? body.organizationName.trim().slice(0, 120) : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase().slice(0, 200) : "";
    const rawItems = Array.isArray(body.items) ? body.items : [];
    if (!organizationId || !organizationName) return err("Pick a client first.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return err("Enter a valid email.");
    if (!rawItems.length) return err("Add at least one line item.");
    if (rawItems.length > 10) return err("Too many line items (max 10).");
    const items = [];
    for (const raw of rawItems) {
      const amountCents = Math.round(Number(raw.amountCents));
      if (!Number.isInteger(amountCents) || amountCents < MIN_AMOUNT_CENTS || amountCents > MAX_AMOUNT_CENTS) {
        return err(`Enter an amount between $${(MIN_AMOUNT_CENTS / 100).toFixed(2)} and $${(MAX_AMOUNT_CENTS / 100).toFixed(2)}.`);
      }
      items.push({
        description: typeof raw.description === "string" ? raw.description.trim().slice(0, 120) : "",
        amountCents,
        recurring: raw.recurring !== false, // defaults to true (bill monthly) unless explicitly unticked
      });
    }

    const result = await createPaddleTransaction(env, { email, organizationId, items });
    if (result.error) return err(result.error, 502);

    const id = crypto.randomUUID();
    const now = Date.now();
    const amountCents = items.reduce((sum, line) => sum + line.amountCents, 0);
    const recurring = items.some((line) => line.recurring);
    const description = items.map((line) => line.description || DEFAULT_DESCRIPTION).join(", ").slice(0, 120);
    await db
      .prepare(
        "INSERT INTO payment_requests (id, organization_id, organization_name, email, amount_cents, currency, status, checkout_url, paddle_transaction_id, recurring, description, items, created_by, created_at) VALUES (?, ?, ?, ?, ?, 'usd', 'sent', ?, ?, ?, ?, ?, ?, ?)"
      )
      .bind(id, organizationId, organizationName, email, amountCents, result.checkoutUrl, result.transactionId, recurring ? 1 : 0, description, JSON.stringify(items), session.email, now)
      .run();
    const emailed = await emailPaymentLink(env, { to: email, businessName: organizationName, checkoutUrl: result.checkoutUrl, invoiceNumber: id.slice(0, 8), createdAt: now, items });
    await audit(env, session.email, "payment_request_sent", `${organizationName} (${email})`);
    return jsonRes({ ok: true, checkoutUrl: result.checkoutUrl, emailed });
  }

  const m = path.match(/^\/api\/payments\/requests\/([0-9a-f-]{36})\/mark-paid$/);
  if (m && method === "POST") {
    const row = await db.prepare("SELECT organization_name FROM payment_requests WHERE id = ?").bind(m[1]).first();
    if (!row) return err("Not found.", 404);
    await db.prepare("UPDATE payment_requests SET status = 'paid', paid_at = ? WHERE id = ?").bind(Date.now(), m[1]).run();
    await audit(env, session.email, "payment_request_marked_paid", row.organization_name);
    return jsonRes({ ok: true });
  }

  const cancelMatch = path.match(/^\/api\/payments\/requests\/([0-9a-f-]{36})\/cancel$/);
  if (cancelMatch && method === "POST") {
    const row = await db.prepare("SELECT organization_name, status FROM payment_requests WHERE id = ?").bind(cancelMatch[1]).first();
    if (!row) return err("Not found.", 404);
    if (row.status === "paid") return err("This request was already paid — nothing to cancel.");
    await db.prepare("UPDATE payment_requests SET status = 'canceled' WHERE id = ?").bind(cancelMatch[1]).run();
    await audit(env, session.email, "payment_request_canceled", row.organization_name);
    return jsonRes({ ok: true });
  }

  const deleteMatch = path.match(/^\/api\/payments\/requests\/([0-9a-f-]{36})$/);
  if (deleteMatch && method === "DELETE") {
    const row = await db.prepare("SELECT organization_name FROM payment_requests WHERE id = ?").bind(deleteMatch[1]).first();
    if (!row) return err("Not found.", 404);
    await db.prepare("DELETE FROM payment_requests WHERE id = ?").bind(deleteMatch[1]).run();
    await audit(env, session.email, "payment_request_deleted", row.organization_name);
    return jsonRes({ ok: true });
  }

  return err("Not found.", 404);
}
