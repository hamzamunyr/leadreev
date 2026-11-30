import { Hono } from "hono";
import * as booking from "../services/booking";
import * as google from "../services/google-calendar";
import { triggerEvent } from "../services/trigger";
import { checkLimit } from "../services/billing";
import { notify, notifyOnce } from "../services/notifications";
import { escapeHtml, sendTransactionalEmail } from "../services/email";
import * as forms from "../services/forms";
import type { Env } from "../env";

export const bookingRoutes = new Hono<{ Bindings: Env }>();

const GOOGLE_RETURN_ORIGINS = new Set([
  "https://app.leadreev.com",
  "https://leadreev-app.hamzamunyr.workers.dev",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
]);
const GOOGLE_CONFIGURATION_ERROR =
  "Google Calendar is not configured. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REDIRECT_URI on the API Worker. The production redirect URI is https://api.leadreev.com/api/google/callback.";

function googleReturnUrl(origin: string, result: "connected" | "error"): string {
  const url = new URL("/dashboard/bookings", origin);
  url.searchParams.set("calendar", result);
  return url.toString();
}

bookingRoutes.put("/availability", async (c) => {
  const session = c.get("session");
  const body = await c.req.json();
  return c.json(await booking.setAvailability(c.env.DB, session.organizationId, session.userId, body));
});

bookingRoutes.get("/availability", async (c) => {
  const session = c.get("session");
  return c.json(await booking.getAvailability(c.env.DB, session.userId));
});

bookingRoutes.post("/event-types", async (c) => {
  const session = c.get("session");
  const limit = await checkLimit(c.env.DB, session.organizationId, "eventTypes");
  if (!limit.allowed) {
    await notifyOnce(c.env.DB, session.organizationId, { type: "limit", title: "Booking page limit reached", body: `Your plan allows ${limit.limit} booking pages. Upgrade to add more.`, link: "/dashboard/settings" });
    return c.json({ error: `Booking event type limit reached for this plan (${limit.used}/${limit.limit})` }, 402);
  }
  const body = await c.req.json();
  try {
    return c.json(await booking.createEventType(c.env.DB, session.organizationId, session.userId, body), 201);
  } catch (err) {
    return c.json({ error: (err as Error).message }, 400);
  }
});

bookingRoutes.get("/event-types/slug-available", async (c) => {
  const { slug = "", exceptId } = c.req.query();
  return c.json({ available: await booking.isSlugAvailable(c.env.DB, slug, exceptId) });
});

bookingRoutes.patch("/event-types/:id", async (c) => {
  const session = c.get("session");
  const body = await c.req.json();
  try {
    return c.json(await booking.updateEventType(c.env.DB, session.organizationId, c.req.param("id"), body));
  } catch (err) {
    const msg = (err as Error).message;
    return c.json({ error: msg.includes("UNIQUE") ? "That URL is not available" : msg }, 400);
  }
});

bookingRoutes.get("/event-types", async (c) => {
  const session = c.get("session");
  return c.json(await booking.listEventTypes(c.env.DB, session.organizationId));
});

bookingRoutes.get("/bookings", async (c) => {
  const session = c.get("session");
  const { from, to } = c.req.query();
  const now = Date.now();
  return c.json(await booking.listBookings(c.env.DB, session.organizationId, { from: from ? Number(from) : now, to: to ? Number(to) : now + 30 * 86400000 }));
});

// Staff scheduling from the dashboard: unlike the public booking page, this doesn't require the
// time to fall inside the host's availability — the host is deliberately choosing it.
bookingRoutes.post("/bookings", async (c) => {
  const session = c.get("session");
  const body = await c.req.json<{ eventTypeId?: string; name?: string; email?: string; startAt?: string }>();
  if (!body.eventTypeId || !body.name?.trim() || !body.email?.trim() || !body.startAt) {
    return c.json({ error: "eventTypeId, name, email and startAt are required" }, 400);
  }
  try {
    const result = await booking.createBooking(
      c.env.DB,
      session.organizationId,
      body.eventTypeId,
      { name: body.name.trim(), email: body.email.trim(), startAt: body.startAt },
      { enforceAvailability: false }
    );
    await triggerEvent(c.env.AUTOMATION_QUEUE, {
      organizationId: session.organizationId,
      triggerType: "booking_created",
      data: { eventTypeId: body.eventTypeId, attendeeEmail: body.email },
    });
    return c.json(result, 201);
  } catch (err) {
    return c.json({ error: (err as Error).message }, 400);
  }
});

bookingRoutes.post("/bookings/:id/cancel", async (c) => {
  const session = c.get("session");
  await booking.cancelBooking(c.env.DB, session.organizationId, c.req.param("id"));
  return c.json({ ok: true });
});

bookingRoutes.get("/google/status", async (c) => {
  const session = c.get("session");
  const status = await booking.calendarStatus(c.env.DB, session.organizationId);
  return c.json({ ...status, email: status.connected ? await google.getPrimaryCalendarEmail(c.env.DB, c.env, session.userId) : null });
});

bookingRoutes.get("/google/connect", async (c) => {
  if (!google.isConfigured(c.env)) return c.json({ error: GOOGLE_CONFIGURATION_ERROR }, 501);
  const session = c.get("session");
  const origin = c.req.header("Origin");
  const returnOrigin = origin && GOOGLE_RETURN_ORIGINS.has(origin) ? origin : "https://app.leadreev.com";
  const state = await google.createOAuthState(c.env.DB, session.userId, returnOrigin);
  return c.json({ url: google.buildAuthUrl(c.env, state) });
});

bookingRoutes.get("/google/callback", async (c) => {
  if (!google.isConfigured(c.env)) return c.json({ error: GOOGLE_CONFIGURATION_ERROR }, 501);
  const session = c.get("session");
  const code = c.req.query("code");
  const state = c.req.query("state");
  if (!state) return c.json({ error: "missing state" }, 400);
  const returnOrigin = await google.consumeOAuthState(c.env.DB, state, session.userId);
  if (!returnOrigin) return c.json({ error: "invalid or expired state" }, 400);
  if (c.req.query("error")) return c.redirect(googleReturnUrl(returnOrigin, "error"), 303);
  if (!code) return c.json({ error: "missing code" }, 400);
  const tokens = await google.exchangeCode(c.env, code);
  await google.saveConnection(c.env.DB, session.organizationId, session.userId, tokens);
  return c.redirect(googleReturnUrl(returnOrigin, "connected"), 303);
});

// Public — no auth. Mounted separately in index.ts.
export const publicBookingRoutes = new Hono<{ Bindings: Env }>();

publicBookingRoutes.get("/book/:eventTypeId", async (c) => {
  const eventType = await booking.getPublicEventType(c.env.DB, c.req.param("eventTypeId"));
  if (!eventType) return c.json({ error: "not found" }, 404);
  return c.json(eventType);
});

publicBookingRoutes.get("/book/:eventTypeId/slots", async (c) => {
  const date = c.req.query("date");
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) return c.json({ error: "date query param required (YYYY-MM-DD)" }, 400);
  const eventType = await c.env.DB.prepare("SELECT * FROM event_types WHERE id = ?").bind(c.req.param("eventTypeId")).first<{
    owner_user_id: string;
    duration_minutes: number;
    round_robin_user_ids: string;
  }>();
  if (!eventType) return c.json({ error: "not found" }, 404);

  const roundRobinIds: string[] = JSON.parse(eventType.round_robin_user_ids);
  const hostIds = roundRobinIds.length > 0 ? roundRobinIds : [eventType.owner_user_id];
  const slotsByHost = await Promise.all(hostIds.map((id) => booking.getDaySlots(c.env.DB, id, date, eventType.duration_minutes)));
  // A slot is open if it's open for ANY eligible host — merge by start time, "open" wins.
  const byStart = new Map<string, boolean>();
  for (const slots of slotsByHost) {
    for (const s of slots) byStart.set(s.start, (byStart.get(s.start) ?? false) || s.open);
  }
  const merged = Array.from(byStart.entries())
    .map(([start, open]) => ({ start, open }))
    .sort((a, b) => a.start.localeCompare(b.start));
  return c.json({ slots: merged });
});

publicBookingRoutes.post("/book/:eventTypeId", async (c) => {
  const eventTypeRow = await c.env.DB.prepare("SELECT organization_id, add_to_calendar, location_type, form_id FROM event_types WHERE id = ?").bind(c.req.param("eventTypeId")).first<{ organization_id: string; add_to_calendar: number; location_type: string; form_id: string | null }>();
  if (!eventTypeRow) return c.json({ error: "not found" }, 404);
  const body = await c.req.json();
  try {
    const form = eventTypeRow.form_id ? await forms.getBookingForm(c.env.DB, eventTypeRow.organization_id, eventTypeRow.form_id) : null;
    const formAnswers: Record<string, string> = body.formAnswers ?? {};
    if (form) forms.validateAnswers(form.fields, formAnswers);
    const result = await booking.createBooking(c.env.DB, eventTypeRow.organization_id, c.req.param("eventTypeId"), body);
    if (form) await forms.recordBookingResponse(c.env.DB, eventTypeRow.organization_id, form.id, result.contactId, formAnswers);
    const eventName = (await c.env.DB.prepare("SELECT name FROM event_types WHERE id = ?").bind(c.req.param("eventTypeId")).first<{ name: string }>())?.name ?? "a call";
    await notify(c.env.DB, eventTypeRow.organization_id, {
      type: "booking",
      title: `New booking: ${eventName}`,
      body: `${body.name} · ${new Date(body.startAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "UTC" })} UTC`,
      link: "/dashboard/bookings",
    });
    await triggerEvent(c.env.AUTOMATION_QUEUE, {
      organizationId: eventTypeRow.organization_id,
      triggerType: "booking_created",
      data: { eventTypeId: c.req.param("eventTypeId"), attendeeEmail: body.email },
    });
    if (eventTypeRow.add_to_calendar && google.isConfigured(c.env)) {
      // Best-effort: the booking already exists, so a Google or email hiccup must not report a failure.
      await google.pushBookingToGoogle(c.env.DB, c.env, result.hostUserId, {
        summary: `Booking with ${body.name}`,
        startAt: new Date(body.startAt).getTime(),
        endAt: new Date(body.startAt).getTime() + result.durationMinutes * 60000,
        attendeeEmail: body.email,
        meet: eventTypeRow.location_type === "google_meet",
      }).catch(() => {});
    }
    await sendTransactionalEmail(c.env.RESEND_API_KEY, {
      to: body.email,
      subject: "Your booking is confirmed",
      html: `<p>Hi ${escapeHtml(body.name)}, your booking for ${escapeHtml(new Date(body.startAt).toUTCString())} is confirmed.</p>`,
    }).catch(() => {});
    return c.json(result, 201);
  } catch (err) {
    return c.json({ error: (err as Error).message }, 400);
  }
});

publicBookingRoutes.post("/book/:eventTypeId/waitlist", async (c) => {
  const eventTypeRow = await c.env.DB.prepare("SELECT organization_id FROM event_types WHERE id = ?").bind(c.req.param("eventTypeId")).first<{ organization_id: string }>();
  if (!eventTypeRow) return c.json({ error: "not found" }, 404);
  const body = await c.req.json();
  if (!booking.validPerson(body) || !/^\d{4}-\d{2}-\d{2}$/.test(String(body.requestedDate ?? ""))) return c.json({ error: "name, a valid email and requestedDate are required" }, 400);
  return c.json(await booking.joinWaitlist(c.env.DB, eventTypeRow.organization_id, c.req.param("eventTypeId"), body), 201);
});
