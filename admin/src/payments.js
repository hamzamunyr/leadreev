// Payment requests: staff pick a client org, send them a Paddle-hosted payment link by email for
// the $167/mo Lead Reev System (see billing.ts PLAN_LIMITS in the api worker -- "standard" is the
// one paid plan). ADMIN_DB keeps the send log; MAIN_DB has the organizations/owners to pick from.
const jsonRes = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer" },
  });
const err = (message, status = 400) => jsonRes({ error: message }, status);

const AMOUNT_CENTS = 16700; // $167.00 -- the only plan, see prd.md section 3

async function getPaddleConfig(env) {
  const live = env.PADDLE_ENV === "live";
  const apiKey = live ? env.PADDLE_API_KEY : env.PADDLE_SANDBOX_API_KEY;
  const priceId = live ? env.PADDLE_PRICE_ID_STANDARD : env.PADDLE_SANDBOX_PRICE_ID_STANDARD;
  if (!apiKey || !priceId) return null;
  return { apiHost: live ? "https://api.paddle.com" : "https://sandbox-api.paddle.com", apiKey, priceId };
}

async function createPaddleTransaction(env, { email, organizationId }) {
  const config = await getPaddleConfig(env);
  if (!config) {
    return { error: "Paddle isn't configured on this deployment yet. Add PADDLE_API_KEY (or PADDLE_SANDBOX_API_KEY) and PADDLE_PRICE_ID_STANDARD (or PADDLE_SANDBOX_PRICE_ID_STANDARD) as Worker secrets." };
  }
  const res = await fetch(`${config.apiHost}/transactions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${config.apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      items: [{ price_id: config.priceId, quantity: 1 }],
      customer: { email },
      collection_mode: "automatic",
      custom_data: { organizationId },
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return { error: data?.error?.detail || "Paddle rejected the request." };
  const checkoutUrl = data?.data?.checkout?.url || null;
  if (!checkoutUrl) return { error: "Paddle didn't return a checkout link — check that hosted checkout is enabled for this price." };
  return { transactionId: data.data.id, checkoutUrl };
}

async function emailPaymentLink(env, to, businessName, checkoutUrl) {
  if (!env.RESEND_API_KEY) return false;
  const amount = (AMOUNT_CENTS / 100).toFixed(2);
  const safeName = businessName.replace(/[<>&"]/g, "");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: "Lead Reev <notifications@mail.leadreev.com>",
      to,
      subject: "Your Lead Reev payment link",
      html: `<p>Hi,</p><p>Your Lead Reev site for ${safeName} is ready to go live. Set up billing at $${amount}/month to activate your Lead Reev System:</p><p><a href="${checkoutUrl}">${checkoutUrl}</a></p><p>No setup fee, price locked for life, 30 day money back guarantee.</p>`,
    }),
  });
  return res.ok;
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

// Every organization, enriched with whether it's a tracked CRM lead and its payment status:
// "active" once a real subscription is live, else the most recent payment request's status
// (sent/paid/failed), else "none".
async function clientsOverview(env) {
  const { results: orgs } = await env.MAIN_DB.prepare(
    `SELECT o.id, o.name, o.created_at,
            (SELECT u.email FROM users u WHERE u.organization_id = o.id AND u.role = 'owner' ORDER BY u.created_at ASC LIMIT 1) AS owner_email,
            COALESCE(s.plan, 'free') AS plan, COALESCE(s.status, 'none') AS status,
            (SELECT COUNT(*) FROM websites w WHERE w.organization_id = o.id) AS websites,
            (SELECT COUNT(*) FROM contacts c WHERE c.organization_id = o.id) AS contacts
     FROM organizations o LEFT JOIN subscriptions s ON s.organization_id = o.id
     ORDER BY o.created_at DESC LIMIT 500`
  ).all();
  const crmEmails = await crmEmailSet(env);
  const lastRequests = await latestRequestByOrg(env);
  return orgs.map((o) => {
    const lastRequest = lastRequests.get(o.id) || null;
    const paymentStatus = o.status === "active" || o.status === "trialing" || o.status === "past_due" ? "active" : lastRequest ? lastRequest.status : "none";
    return { ...o, inCrm: !!(o.owner_email && crmEmails.has(o.owner_email.toLowerCase())), paymentStatus, lastRequestAt: lastRequest ? lastRequest.created_at : null };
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

  if (path === "/api/payments/requests" && method === "GET") {
    const q = (url.searchParams.get("q") || "").trim().slice(0, 100);
    const where = q ? "WHERE organization_name LIKE ?1 ESCAPE '\\' OR email LIKE ?1 ESCAPE '\\'" : "";
    const args = q ? [`%${q.replace(/[%_\\]/g, (c) => "\\" + c)}%`] : [];
    const { results } = await db
      .prepare(`SELECT id, organization_id, organization_name, email, amount_cents, currency, status, checkout_url, created_by, created_at, paid_at FROM payment_requests ${where} ORDER BY created_at DESC LIMIT 500`)
      .bind(...args)
      .all();
    return jsonRes(results);
  }

  if (path === "/api/payments/requests" && method === "POST") {
    const organizationId = typeof body.organizationId === "string" ? body.organizationId : "";
    const organizationName = typeof body.organizationName === "string" ? body.organizationName.trim().slice(0, 120) : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase().slice(0, 200) : "";
    if (!organizationId || !organizationName) return err("Pick a client first.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return err("Enter a valid email.");

    const result = await createPaddleTransaction(env, { email, organizationId });
    if (result.error) return err(result.error, 502);

    const id = crypto.randomUUID();
    const now = Date.now();
    await db
      .prepare(
        "INSERT INTO payment_requests (id, organization_id, organization_name, email, amount_cents, currency, status, checkout_url, paddle_transaction_id, created_by, created_at) VALUES (?, ?, ?, ?, ?, 'usd', 'sent', ?, ?, ?, ?)"
      )
      .bind(id, organizationId, organizationName, email, AMOUNT_CENTS, result.checkoutUrl, result.transactionId, session.email, now)
      .run();
    const emailed = await emailPaymentLink(env, email, organizationName, result.checkoutUrl);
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

  return err("Not found.", 404);
}
