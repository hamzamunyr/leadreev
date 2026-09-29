import { Hono } from "hono";
import * as templates from "../services/templates";
import { checkLimit } from "../services/billing";
import type { Env } from "../env";

export const templateRoutes = new Hono<{ Bindings: Env }>();

templateRoutes.get("/templates", async (c) => {
  const { kind, category } = c.req.query();
  return c.json(await templates.listTemplates(c.env.DB, kind, category));
});

templateRoutes.post("/templates/:id/use", async (c) => {
  const session = c.get("session");
  try {
    const template = await templates.getTemplate(c.env.DB, c.req.param("id"));
    if (!template) return c.json({ error: "template not found" }, 404);
    if (template.kind === "website") {
      const limit = await checkLimit(c.env.DB, session.organizationId, "websites");
      if (!limit.allowed) return c.json({ error: `Website limit reached for this plan (${limit.used}/${limit.limit})` }, 402);
    }
    return c.json(await templates.useTemplate(c.env.DB, session.organizationId, c.req.param("id")), 201);
  } catch (err) {
    return c.json({ error: (err as Error).message }, 400);
  }
});
