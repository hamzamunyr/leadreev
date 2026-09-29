import { Hono } from "hono";
import { runAssistant, getActionLog } from "../services/ai-assistant";
import * as billing from "../services/billing";
import type { Env } from "../env";

export const aiRoutes = new Hono<{ Bindings: Env }>();

aiRoutes.post("/ai/ask", async (c) => {
  const session = c.get("session");
  const { request, mode } = await c.req.json<{ request: string; mode?: "build" | "plan" }>();

  const limit = await billing.checkLimit(c.env.DB, session.organizationId, "aiActionsPerMonth");
  if (!limit.allowed) return c.json({ error: `AI action limit reached for this plan (${limit.used}/${limit.limit} this month)` }, 402);

  return c.json(await runAssistant(c.env.DB, c.env.ANTHROPIC_API_KEY, session.organizationId, session.userId, request, mode === "plan"));
});

aiRoutes.get("/ai/log", async (c) => {
  const session = c.get("session");
  return c.json(await getActionLog(c.env.DB, session.organizationId));
});
