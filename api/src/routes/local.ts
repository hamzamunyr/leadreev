import { Hono } from "hono";
import type { Env } from "../env";

// Public, unauthenticated — mounted under /public by index.ts. Saves leads from leadreev.com/local.
export const publicLocalRoutes = new Hono<{ Bindings: Env }>();

const FIELD_LIMITS = { name: 100, businessName: 120, trade: 60, city: 80, phone: 30 } as const;
const MAX_PER_IP_PER_HOUR = 5;

function clean(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max) : "";
}

publicLocalRoutes.post("/local-leads", async (c) => {
  let body: Record<string, unknown>;
  try {
    body = await c.req.json<Record<string, unknown>>();
  } catch {
    return c.json({ error: "Invalid request." }, 400);
  }

  // Honeypot: real people never see or fill this field. Pretend success so bots learn nothing.
  if (typeof body.website === "string" && body.website.length > 0) return c.json({ ok: true });

  const lead = {
    name: clean(body.name, FIELD_LIMITS.name),
    businessName: clean(body.businessName, FIELD_LIMITS.businessName),
    trade: clean(body.trade, FIELD_LIMITS.trade),
    city: clean(body.city, FIELD_LIMITS.city),
    phone: clean(body.phone, FIELD_LIMITS.phone),
  };
  if (!lead.name || !lead.businessName || !lead.trade || !lead.city || !lead.phone) {
    return c.json({ error: "Please fill in every field." }, 400);
  }
  if (lead.phone.replace(/\D/g, "").length < 7) {
    return c.json({ error: "Please enter a valid phone number." }, 400);
  }

  const ip = c.req.header("cf-connecting-ip") ?? "unknown";
  const hourAgo = Date.now() - 60 * 60 * 1000;
  const recent = await c.env.DB.prepare("SELECT COUNT(*) AS c FROM local_leads WHERE ip = ? AND created_at > ?")
    .bind(ip, hourAgo)
    .first<{ c: number }>();
  if ((recent?.c ?? 0) >= MAX_PER_IP_PER_HOUR) {
    return c.json({ error: "Too many requests. Please try again later." }, 429);
  }

  await c.env.DB.prepare(
    "INSERT INTO local_leads (id, name, business_name, trade, city, phone, source, ip, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
  )
    .bind(crypto.randomUUID(), lead.name, lead.businessName, lead.trade, lead.city, lead.phone, clean(body.source, 40) || "local", ip, Date.now())
    .run();

  return c.json({ ok: true });
});
