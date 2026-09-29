import type { D1Database } from "@cloudflare/workers-types";

export interface NewNotification {
  type: "booking" | "lead" | "limit";
  title: string;
  body?: string;
  link?: string;
}

export async function notify(db: D1Database, organizationId: string, n: NewNotification) {
  try {
    await db
      .prepare("INSERT INTO notifications (id, organization_id, type, title, body, link, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind(crypto.randomUUID(), organizationId, n.type, n.title, n.body ?? null, n.link ?? null, Date.now())
      .run();
  } catch {
    /* a missed notification must never break the action that caused it */
  }
}

// For things that can repeat every request (like hitting a plan limit): only one per day.
export async function notifyOnce(db: D1Database, organizationId: string, n: NewNotification) {
  const recent = await db
    .prepare("SELECT id FROM notifications WHERE organization_id = ? AND title = ? AND created_at > ? LIMIT 1")
    .bind(organizationId, n.title, Date.now() - 24 * 3_600_000)
    .first();
  if (!recent) await notify(db, organizationId, n);
}

export async function listNotifications(db: D1Database, organizationId: string) {
  const { results } = await db
    .prepare("SELECT id, type, title, body, link, created_at, read_at FROM notifications WHERE organization_id = ? ORDER BY created_at DESC LIMIT 30")
    .bind(organizationId)
    .all();
  const unread = await db.prepare("SELECT COUNT(*) AS c FROM notifications WHERE organization_id = ? AND read_at IS NULL").bind(organizationId).first<{ c: number }>();
  return { items: results, unread: unread?.c ?? 0 };
}

// One notification, or all of them when no id is given.
export async function markRead(db: D1Database, organizationId: string, id?: string) {
  const now = Date.now();
  if (id) await db.prepare("UPDATE notifications SET read_at = ? WHERE id = ? AND organization_id = ? AND read_at IS NULL").bind(now, id, organizationId).run();
  else await db.prepare("UPDATE notifications SET read_at = ? WHERE organization_id = ? AND read_at IS NULL").bind(now, organizationId).run();
}
