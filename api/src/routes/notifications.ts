import { Hono } from "hono";
import * as notifications from "../services/notifications";
import type { Env } from "../env";

export const notificationRoutes = new Hono<{ Bindings: Env }>();

notificationRoutes.get("/notifications", async (c) => c.json(await notifications.listNotifications(c.env.DB, c.get("session").organizationId)));

notificationRoutes.post("/notifications/read", async (c) => {
  const { id } = await c.req.json<{ id?: string }>().catch(() => ({} as { id?: string }));
  await notifications.markRead(c.env.DB, c.get("session").organizationId, id);
  return c.json({ ok: true });
});
