import type { D1Database } from "@cloudflare/workers-types";
import { isSelfHosted } from "../deployment";

// Mirrors prd.md section 3 — one flat plan (done-for-you site + Lead Reev System, $167/mo),
// not a self-serve tier ladder. "free" is the pre-payment state: an org that exists (e.g. signed
// up for onboarding) but hasn't had a payment request sent/paid yet via admin.leadreev.com — see
// architecture notes on that flow. Kept non-zero so the onboarding build (website, first few
// leads) isn't blocked before billing kicks in; tighten this once the actual pre-payment
// lifecycle is nailed down. automationRunsPerMonth stays unenforced (no call site checks it)
// since the pricing copy caps automation *count* ("up to 3"), not monthly runs; enforcing a
// count cap needs its own checkLimit call in the automations create route.
const PLAN_LIMITS = {
  free: { websites: 1, leads: 100, eventTypes: 1, aiActionsPerMonth: 10, automationRunsPerMonth: null },
  standard: { websites: 1, leads: Infinity, eventTypes: Infinity, aiActionsPerMonth: Infinity, automationRunsPerMonth: null },
} as const;

type Plan = keyof typeof PLAN_LIMITS;

export async function getSubscription(db: D1Database, organizationId: string) {
  if (isSelfHosted()) return { plan: "standard" as Plan, status: "active" };
  const sub = await db.prepare("SELECT * FROM subscriptions WHERE organization_id = ?").bind(organizationId).first<{ plan: Plan; status: string }>();
  if (!sub) return { plan: "free" as Plan, status: "active" };
  // A cancelled or paused subscription must not keep the paid plan's limits.
  return { ...sub, plan: hasActiveAccess(sub.status) ? sub.plan : ("free" as Plan) };
}

export async function checkLimit(db: D1Database, organizationId: string, resource: "websites" | "leads" | "eventTypes" | "aiActionsPerMonth"): Promise<{ allowed: boolean; limit: number; used: number }> {
  const sub = await getSubscription(db, organizationId);
  const limit = isSelfHosted() ? Infinity : PLAN_LIMITS[sub.plan][resource];

  let used = 0;
  if (resource === "websites") used = (await db.prepare("SELECT COUNT(*) as c FROM websites WHERE organization_id = ?").bind(organizationId).first<{ c: number }>())?.c ?? 0;
  if (resource === "leads") used = (await db.prepare("SELECT COUNT(*) as c FROM contacts WHERE organization_id = ?").bind(organizationId).first<{ c: number }>())?.c ?? 0;
  if (resource === "eventTypes") used = (await db.prepare("SELECT COUNT(*) as c FROM event_types WHERE organization_id = ?").bind(organizationId).first<{ c: number }>())?.c ?? 0;
  if (resource === "aiActionsPerMonth") {
    const monthStart = new Date();
    monthStart.setUTCDate(1);
    monthStart.setUTCHours(0, 0, 0, 0);
    used = (await db.prepare("SELECT COUNT(*) as c FROM ai_action_logs WHERE organization_id = ? AND created_at >= ?").bind(organizationId, monthStart.getTime()).first<{ c: number }>())?.c ?? 0;
  }

  return { allowed: used < limit, limit, used };
}

// --- Checkout: env-gated, real integration requires POLAR_ACCESS_TOKEN / PADDLE_API_KEY secrets.
// See architecture.md section 7 and rules.md payments/compliance — not fabricated here.

export function isPolarConfigured(token?: string) {
  return Boolean(token);
}

export async function createPolarCheckout(token: string, organizationId: string, plan: "standard", productId: string, successUrl: string) {
  const res = await fetch("https://api.polar.sh/v1/checkouts/", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ product_id: productId, success_url: successUrl, metadata: { organizationId, plan } }),
  });
  if (!res.ok) throw new Error(`polar checkout failed: ${res.status}`);
  return res.json<{ url: string }>();
}

// --- Paddle ---
// Sandbox and live are entirely separate Paddle accounts/credentials — env.PADDLE_ENV picks
// which set of secrets is active. Defaults to sandbox until the live migration step is done.
export interface PaddleConfig {
  apiHost: string;
  apiKey: string;
  webhookSecret: string;
  clientToken: string;
  // One flat price now (see PLAN_LIMITS) — admin.leadreev.com sends the customer a payment
  // link for this price by email rather than a self-serve pricing-page checkout. Env var names
  // kept as PRICE_ID_STANDARD; update these in Cloudflare once the $167/mo price exists in Paddle.
  priceIds: { standard: string };
}

export function getPaddleConfig(env: {
  PADDLE_ENV?: "sandbox" | "live";
  PADDLE_SANDBOX_API_KEY?: string;
  PADDLE_SANDBOX_WEBHOOK_SECRET?: string;
  PADDLE_SANDBOX_CLIENT_TOKEN?: string;
  PADDLE_SANDBOX_PRICE_ID_STANDARD?: string;
  PADDLE_API_KEY?: string;
  PADDLE_WEBHOOK_SECRET?: string;
  PADDLE_CLIENT_TOKEN?: string;
  PADDLE_PRICE_ID_STANDARD?: string;
}): PaddleConfig | null {
  const live = env.PADDLE_ENV === "live";
  const apiKey = live ? env.PADDLE_API_KEY : env.PADDLE_SANDBOX_API_KEY;
  const webhookSecret = live ? env.PADDLE_WEBHOOK_SECRET : env.PADDLE_SANDBOX_WEBHOOK_SECRET;
  const clientToken = live ? env.PADDLE_CLIENT_TOKEN : env.PADDLE_SANDBOX_CLIENT_TOKEN;
  const standard = live ? env.PADDLE_PRICE_ID_STANDARD : env.PADDLE_SANDBOX_PRICE_ID_STANDARD;

  if (!apiKey || !webhookSecret || !clientToken || !standard) return null;

  return {
    apiHost: live ? "https://api.paddle.com" : "https://sandbox-api.paddle.com",
    apiKey,
    webhookSecret,
    clientToken,
    priceIds: { standard },
  };
}

// Verifies Paddle's webhook signature. Header format: "ts=<unix-seconds>;h1=<hex-hmac>",
// where h1 = HMAC-SHA256(secret, `${ts}:${rawBody}`). Never trust an unverified webhook body —
// this is what stops anyone from POSTing a fake "subscription upgraded" event.
export async function verifyPaddleWebhookSignature(
  rawBody: string,
  signatureHeader: string | undefined,
  secret: string
): Promise<boolean> {
  if (!signatureHeader) return false;
  const parts = Object.fromEntries(signatureHeader.split(";").map((p) => p.split("=") as [string, string]));
  const ts = parts.ts;
  const h1 = parts.h1;
  if (!ts || !h1) return false;

  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signed = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${ts}:${rawBody}`));
  const computed = Array.from(new Uint8Array(signed)).map((b) => b.toString(16).padStart(2, "0")).join("");

  if (computed.length !== h1.length) return false;
  let diff = 0;
  for (let i = 0; i < computed.length; i++) diff |= computed.charCodeAt(i) ^ h1.charCodeAt(i);
  return diff === 0;
}

export function planFromPaddlePriceId(priceIds: PaddleConfig["priceIds"], priceId: string): Plan | null {
  if (priceId === priceIds.standard) return "standard";
  return null;
}

// Defense-in-depth on top of signature verification, not a replacement for it — the signature
// is what actually proves a payload is genuine. This just narrows *where* requests are allowed
// from. Fetched live from Paddle (never hardcoded, since the list can change) and cached
// in-module for the life of the isolate so we're not fetching it on every webhook delivery.
let cachedPaddleIps: { cidrs: string[]; fetchedAt: number } | null = null;
const PADDLE_IP_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

async function getPaddleLiveIpCidrs(): Promise<string[] | null> {
  if (cachedPaddleIps && Date.now() - cachedPaddleIps.fetchedAt < PADDLE_IP_CACHE_TTL_MS) {
    return cachedPaddleIps.cidrs;
  }
  try {
    const res = await fetch("https://api.paddle.com/ips");
    if (!res.ok) return cachedPaddleIps?.cidrs ?? null;
    const body = await res.json<{ data: { ipv4_cidrs: string[] } }>();
    cachedPaddleIps = { cidrs: body.data.ipv4_cidrs, fetchedAt: Date.now() };
    return cachedPaddleIps.cidrs;
  } catch {
    // If Paddle's IP endpoint is unreachable, fail open to "unknown" rather than blocking all
    // webhooks on a transient network error — signature verification is still the real gate.
    return cachedPaddleIps?.cidrs ?? null;
  }
}

// Only meaningful for the live environment — Paddle's sandbox doesn't publish a fixed IP list.
export async function isFromPaddleLiveIp(clientIp: string | undefined): Promise<boolean> {
  if (!clientIp) return false;
  const cidrs = await getPaddleLiveIpCidrs();
  if (!cidrs) return true; // couldn't fetch the list — don't block on that basis, signature still applies
  return cidrs.some((cidr) => cidr.split("/")[0] === clientIp); // every entry is a /32 today
}

export async function upsertSubscription(
  db: D1Database,
  organizationId: string,
  input: {
    provider: "polar" | "paddle";
    providerSubscriptionId: string;
    plan: Plan;
    status: string;
    currentPeriodEnd?: number;
    paddleCustomerId?: string;
    priceId?: string;
    productId?: string;
    scheduledChangeAction?: string | null;
    scheduledChangeAt?: number | null;
    // Paddle's own event timestamp (event.occurred_at). Deliveries are at-least-once and can
    // arrive out of order — this lets us skip an event that's older than what we've already
    // applied, instead of a late retry clobbering newer state back to something stale.
    eventOccurredAt?: number;
  }
) {
  const existing = await db
    .prepare("SELECT id, last_event_at FROM subscriptions WHERE organization_id = ?")
    .bind(organizationId)
    .first<{ id: string; last_event_at: number | null }>();
  const now = Date.now();

  if (existing) {
    if (input.eventOccurredAt != null && existing.last_event_at != null && input.eventOccurredAt <= existing.last_event_at) {
      return; // stale/duplicate delivery — already-applied state is newer than this event
    }
    await db
      .prepare(
        `UPDATE subscriptions SET provider = ?, provider_subscription_id = ?, plan = ?, status = ?, current_period_end = ?,
         paddle_customer_id = COALESCE(?, paddle_customer_id), price_id = COALESCE(?, price_id), product_id = COALESCE(?, product_id),
         scheduled_change_action = ?, scheduled_change_at = ?, last_event_at = COALESCE(?, last_event_at), updated_at = ? WHERE organization_id = ?`
      )
      .bind(
        input.provider,
        input.providerSubscriptionId,
        input.plan,
        input.status,
        input.currentPeriodEnd ?? null,
        input.paddleCustomerId ?? null,
        input.priceId ?? null,
        input.productId ?? null,
        input.scheduledChangeAction ?? null,
        input.scheduledChangeAt ?? null,
        input.eventOccurredAt ?? null,
        now,
        organizationId
      )
      .run();
  } else {
    await db
      .prepare(
        `INSERT INTO subscriptions
         (id, organization_id, provider, provider_subscription_id, plan, status, current_period_end,
          paddle_customer_id, price_id, product_id, scheduled_change_action, scheduled_change_at, last_event_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        crypto.randomUUID(),
        organizationId,
        input.provider,
        input.providerSubscriptionId,
        input.plan,
        input.status,
        input.currentPeriodEnd ?? null,
        input.paddleCustomerId ?? null,
        input.priceId ?? null,
        input.productId ?? null,
        input.scheduledChangeAction ?? null,
        input.scheduledChangeAt ?? null,
        input.eventOccurredAt ?? null,
        now,
        now
      )
      .run();
  }
}

// A subscription grants access while it's active or trialing. `past_due` still grants access
// (a grace period — Paddle keeps retrying the payment before it lapses to canceled) so a
// transient card failure doesn't lock someone out mid-retry; flip this if that's not the
// behavior you want. A pending scheduled_change (e.g. "cancel at period end") must NOT revoke
// access early — only an actual status of "canceled" or "paused" does.
export function hasActiveAccess(status: string): boolean {
  return status === "active" || status === "trialing" || status === "past_due";
}

// Upserts the Paddle-side customer mirror, keyed by Paddle's own customer_id since customer.*
// and subscription.* events can arrive in either order. organization_id/email are only
// overwritten when the caller actually has a value — a subscription event (which knows
// organizationId but not email) won't blow away an email a prior customer.* event set, and
// vice versa.
export async function upsertPaddleCustomer(
  db: D1Database,
  input: { paddleCustomerId: string; organizationId?: string; email?: string }
) {
  const now = Date.now();
  await db
    .prepare(
      `INSERT INTO paddle_customers (paddle_customer_id, organization_id, email, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(paddle_customer_id) DO UPDATE SET
         organization_id = COALESCE(excluded.organization_id, paddle_customers.organization_id),
         email = COALESCE(excluded.email, paddle_customers.email),
         updated_at = excluded.updated_at`
    )
    .bind(input.paddleCustomerId, input.organizationId ?? null, input.email ?? null, now, now)
    .run();
}

export async function getPaddleCustomerId(db: D1Database, organizationId: string): Promise<string | null> {
  const row = await db
    .prepare("SELECT paddle_customer_id FROM subscriptions WHERE organization_id = ?")
    .bind(organizationId)
    .first<{ paddle_customer_id: string | null }>();
  return row?.paddle_customer_id ?? null;
}

// Mints a Paddle-hosted customer portal session. The returned URL is single-use/short-lived —
// generate it fresh on each request, never cache or store it.
export async function createPaddlePortalSession(config: PaddleConfig, paddleCustomerId: string): Promise<string> {
  const res = await fetch(`${config.apiHost}/customers/${paddleCustomerId}/portal-sessions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${config.apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  if (!res.ok) throw new Error(`paddle portal session failed: ${res.status}`);
  const body = await res.json<{ data: { urls: { general: { overview: string } } } }>();
  return body.data.urls.general.overview;
}
