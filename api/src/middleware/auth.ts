import type { Context, Next } from "hono";
import { getCookie } from "hono/cookie";
import { getSession, type SessionInfo } from "../services/auth";
import type { Env } from "../env";

declare module "hono" {
  interface ContextVariableMap {
    session: SessionInfo;
  }
}

export async function requireAuth(c: Context<{ Bindings: Env }>, next: Next) {
  const token = getCookie(c, "session");
  const session = token ? await getSession(c.env.DB, token) : null;
  if (!session) return c.json({ error: "unauthorized" }, 401);
  c.set("session", session);
  await next();
}

export async function requireStaff(c: Context<{ Bindings: Env }>, next: Next) {
  const session = c.get("session");
  if (session.role !== "staff") return c.json({ error: "forbidden" }, 403);
  await next();
}
