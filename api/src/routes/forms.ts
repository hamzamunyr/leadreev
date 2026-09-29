import { Hono } from "hono";
import * as forms from "../services/forms";
import type { Env } from "../env";

export const formRoutes = new Hono<{ Bindings: Env }>();

formRoutes.get("/forms", async (c) => {
  const session = c.get("session");
  return c.json(await forms.listForms(c.env.DB, session.organizationId));
});

formRoutes.post("/forms", async (c) => {
  const session = c.get("session");
  const { name } = await c.req.json<{ name?: string }>();
  return c.json(await forms.createForm(c.env.DB, session.organizationId, name?.trim() || "Untitled form"), 201);
});

formRoutes.get("/forms/:id", async (c) => {
  const session = c.get("session");
  const form = await forms.getForm(c.env.DB, session.organizationId, c.req.param("id"));
  if (!form) return c.json({ error: "not found" }, 404);
  return c.json(form);
});

formRoutes.patch("/forms/:id", async (c) => {
  const session = c.get("session");
  const body = await c.req.json();
  try {
    return c.json(await forms.updateForm(c.env.DB, session.organizationId, c.req.param("id"), body));
  } catch (err) {
    return c.json({ error: (err as Error).message }, 404);
  }
});

formRoutes.delete("/forms/:id", async (c) => {
  const session = c.get("session");
  try {
    return c.json(await forms.deleteForm(c.env.DB, session.organizationId, c.req.param("id")));
  } catch (err) {
    return c.json({ error: (err as Error).message }, 404);
  }
});

formRoutes.post("/forms/:id/delete-token", async (c) => {
  const session = c.get("session");
  try {
    return c.json(await forms.createFormDeleteToken(c.env.DB, session.organizationId, c.req.param("id")));
  } catch (err) {
    return c.json({ error: (err as Error).message }, 404);
  }
});

formRoutes.get("/forms/:id/responses", async (c) => {
  const session = c.get("session");
  return c.json(await forms.listResponses(c.env.DB, session.organizationId, c.req.param("id")));
});

// Public, unauthenticated — mounted under /public by index.ts.
export const publicFormRoutes = new Hono<{ Bindings: Env }>();

publicFormRoutes.get("/forms/:id", async (c) => {
  const form = await forms.getPublicForm(c.env.DB, c.req.param("id"));
  if (!form) return c.json({ error: "not found" }, 404);
  return c.json(form);
});

publicFormRoutes.post("/forms/:id/submit", async (c) => {
  const answers = await c.req.json<Record<string, string>>();
  try {
    return c.json(await forms.submitForm(c.env.DB, c.req.param("id"), answers));
  } catch (err) {
    return c.json({ error: (err as Error).message }, 400);
  }
});

publicFormRoutes.delete("/forms/:id", async (c) => {
  const token = c.req.query("token");
  if (!token) return c.json({ error: "delete token required" }, 401);
  try {
    return c.json(await forms.deleteFormWithToken(c.env.DB, c.req.param("id"), token));
  } catch (err) {
    return c.json({ error: (err as Error).message }, 404);
  }
});
