import { Hono } from "hono";
import * as automations from "../services/automations";
import type { Env } from "../env";

export const automationRoutes = new Hono<{ Bindings: Env }>();

automationRoutes.get("/automations/summary", async (c) => {
  const session = c.get("session");
  return c.json(await automations.getOrgSummary(c.env.DB, session.organizationId));
});

automationRoutes.get("/automations", async (c) => {
  const session = c.get("session");
  return c.json(await automations.listAutomations(c.env.DB, session.organizationId));
});

automationRoutes.post("/automations", async (c) => {
  const session = c.get("session");
  const body = await c.req.json();
  const error = automations.validateAutomation(body);
  if (error) return c.json({ error }, 400);
  return c.json(await automations.createAutomation(c.env.DB, session.organizationId, body), 201);
});

automationRoutes.post("/automations/:id/status", async (c) => {
  const session = c.get("session");
  const { status } = await c.req.json<{ status: "active" | "stopped" | "draft" }>();
  if (!["active", "stopped", "draft"].includes(status)) return c.json({ error: "status must be active, stopped or draft" }, 400);
  await automations.setAutomationStatus(c.env.DB, session.organizationId, c.req.param("id"), status);
  return c.json({ ok: true });
});

automationRoutes.get("/automations/:id/runs", async (c) => {
  const session = c.get("session");
  return c.json(await automations.getRunHistory(c.env.DB, session.organizationId, c.req.param("id")));
});

automationRoutes.get("/automations/:id/health", async (c) => {
  const session = c.get("session");
  return c.json(await automations.getHealthStats(c.env.DB, session.organizationId, c.req.param("id")));
});
