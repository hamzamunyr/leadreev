import { Hono } from "hono";
import * as billing from "../services/billing";
import type { Env } from "../env";

export const billingRoutes = new Hono<{ Bindings: Env }>();

billingRoutes.get("/billing/subscription", async (c) => {
  const session = c.get("session");
  return c.json(await billing.getSubscription(c.env.DB, session.organizationId));
});

billingRoutes.post("/billing/checkout/polar", async (c) => {
  if (!billing.isPolarConfigured(c.env.POLAR_ACCESS_TOKEN)) {
    return c.json({ error: "Polar billing is not configured on this deployment" }, 501);
  }
  const session = c.get("session");
  const { plan, productId, successUrl } = await c.req.json<{ plan: "pro" | "growth"; productId: string; successUrl: string }>();
  try {
    const checkout = await billing.createPolarCheckout(c.env.POLAR_ACCESS_TOKEN!, session.organizationId, plan, productId, successUrl);
    return c.json(checkout);
  } catch (err) {
    return c.json({ error: (err as Error).message }, 502);
  }
});

// Self-service billing portal. The Paddle customer ID is resolved server-side from the
// session's organization — a client can never supply/override which customer's portal it gets.
billingRoutes.get("/billing/portal", async (c) => {
  const config = billing.getPaddleConfig(c.env);
  if (!config) return c.json({ error: "Paddle billing is not configured on this deployment" }, 501);

  const session = c.get("session");
  const paddleCustomerId = await billing.getPaddleCustomerId(c.env.DB, session.organizationId);
  if (!paddleCustomerId) return c.json({ error: "No billing account found for this organization yet" }, 404);

  try {
    const url = await billing.createPaddlePortalSession(config, paddleCustomerId);
    return c.json({ url });
  } catch (err) {
    return c.json({ error: (err as Error).message }, 502);
  }
});

// Paddle checkout runs client-side via Paddle.js — the server just hands over the public
// client-side token and the current price IDs for the organization's checkout call.
billingRoutes.get("/billing/checkout/paddle/config", async (c) => {
  const config = billing.getPaddleConfig(c.env);
  if (!config) return c.json({ error: "Paddle billing is not configured on this deployment" }, 501);
  const session = c.get("session");
  return c.json({
    clientToken: config.clientToken,
    environment: c.env.PADDLE_ENV === "live" ? "production" : "sandbox",
    priceIds: config.priceIds,
    organizationId: session.organizationId,
  });
});

// Public — no auth (can't require a session cookie for a server-to-server call). Instead,
// each provider's request is authenticated by verifying its signature against the payload.
export const publicBillingRoutes = new Hono<{ Bindings: Env }>();

// Same data as /billing/checkout/paddle/config minus organizationId — safe for anonymous
// visitors on the public pricing page. The client-side token and price IDs are meant to be
// public (like a publishable key); only the API key and webhook secret are ever kept server-side.
publicBillingRoutes.get("/billing/checkout/paddle/public-config", async (c) => {
  const config = billing.getPaddleConfig(c.env);
  if (!config) return c.json({ error: "Paddle billing is not configured on this deployment" }, 501);
  return c.json({
    clientToken: config.clientToken,
    environment: c.env.PADDLE_ENV === "live" ? "production" : "sandbox",
    priceIds: config.priceIds,
  });
});

// --- Typed event payloads (only the fields we actually read) ---
interface PaddleSubscriptionEvent {
  id: string;
  customer_id: string;
  status: string;
  custom_data?: { organizationId?: string } | null;
  items?: { price: { id: string; product_id: string } }[];
  current_billing_period?: { ends_at: string } | null;
  scheduled_change?: { action: string; effective_at: string } | null;
}
interface PaddleCustomerEvent {
  id: string;
  email: string;
}
interface PaddleTransactionEvent {
  id: string;
  customer_id?: string | null;
  status: string;
  custom_data?: { organizationId?: string } | null;
}

async function handleSubscriptionEvent(
  db: D1Database,
  config: billing.PaddleConfig,
  data: PaddleSubscriptionEvent,
  occurredAt: number | undefined
) {
  const organizationId = data.custom_data?.organizationId;
  const item = data.items?.[0];
  const plan = item ? billing.planFromPaddlePriceId(config.priceIds, item.price.id) : null;
  if (!organizationId || !plan) return; // can't attribute this event to a tenant — nothing to mirror

  await billing.upsertPaddleCustomer(db, { paddleCustomerId: data.customer_id, organizationId });
  await billing.upsertSubscription(db, organizationId, {
    provider: "paddle",
    providerSubscriptionId: data.id,
    plan,
    status: data.status,
    currentPeriodEnd: data.current_billing_period ? Date.parse(data.current_billing_period.ends_at) : undefined,
    paddleCustomerId: data.customer_id,
    priceId: item?.price.id,
    productId: item?.price.product_id,
    scheduledChangeAction: data.scheduled_change?.action ?? null,
    scheduledChangeAt: data.scheduled_change ? Date.parse(data.scheduled_change.effective_at) : null,
    eventOccurredAt: occurredAt,
  });
}

async function handleCustomerEvent(db: D1Database, data: PaddleCustomerEvent) {
  await billing.upsertPaddleCustomer(db, { paddleCustomerId: data.id, email: data.email });
}

async function handleTransactionCompleted(db: D1Database, data: PaddleTransactionEvent) {
  // Fulfillment for the subscription itself already happens via subscription.created/updated —
  // this only keeps the customer mirror warm for one-off/non-subscription transactions.
  const organizationId = data.custom_data?.organizationId;
  if (data.customer_id) await billing.upsertPaddleCustomer(db, { paddleCustomerId: data.customer_id, organizationId });
}

publicBillingRoutes.post("/billing/webhook/paddle", async (c) => {
  const config = billing.getPaddleConfig(c.env);
  if (!config) return c.json({ error: "Paddle billing is not configured on this deployment" }, 501);

  // IP allowlist is defense-in-depth on top of signature verification below, and only applies
  // once we're actually live — Paddle sandbox doesn't publish a fixed sending IP range.
  if (c.env.PADDLE_ENV === "live") {
    const clientIp = c.req.header("CF-Connecting-IP");
    if (!(await billing.isFromPaddleLiveIp(clientIp))) {
      return c.json({ error: "request not from an allowed source" }, 403);
    }
  }

  // Signature must be verified against the raw body, before any JSON.parse — parsing first
  // (even to re-stringify) can reorder/reformat bytes and break the HMAC.
  const rawBody = await c.req.text();
  const signature = c.req.header("Paddle-Signature");
  const valid = await billing.verifyPaddleWebhookSignature(rawBody, signature, config.webhookSecret);
  if (!valid) return c.json({ error: "invalid signature" }, 401); // never 2xx an unverified delivery — Paddle must keep retrying

  const event = JSON.parse(rawBody) as { event_type: string; occurred_at?: string; data: unknown };
  const occurredAt = event.occurred_at ? Date.parse(event.occurred_at) : undefined;

  try {
    switch (event.event_type) {
      case "subscription.created":
      case "subscription.updated":
      case "subscription.canceled":
        await handleSubscriptionEvent(c.env.DB, config, event.data as PaddleSubscriptionEvent, occurredAt);
        break;
      case "customer.created":
      case "customer.updated":
        await handleCustomerEvent(c.env.DB, event.data as PaddleCustomerEvent);
        break;
      case "transaction.completed":
        await handleTransactionCompleted(c.env.DB, event.data as PaddleTransactionEvent);
        break;
      default:
        break; // every other event type is safely ignored
    }
  } catch (err) {
    // A handler failing is our bug, not a bad delivery — 500 so Paddle retries once we fix it,
    // rather than silently losing the event with a false 2xx.
    return c.json({ error: (err as Error).message }, 500);
  }

  return c.json({ ok: true });
});

// Polar's webhook signature scheme has not been implemented yet — Polar checkout is not
// wired past checkout creation, so this stays rejecting until that's built for real.
publicBillingRoutes.post("/billing/webhook/polar", async (c) => {
  return c.json({ error: "Polar webhook verification not implemented" }, 501);
});
