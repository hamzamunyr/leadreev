import type { D1Database } from "@cloudflare/workers-types";
import { createContact } from "./crm";
import { getBookingForm } from "./forms";

const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

export interface Availability {
  user_id: string;
  weekly_hours: string; // JSON { mon: [["09:00","17:00"]], ... }
  buffer_minutes: number;
  max_bookings_per_day: number | null;
  timezone: string;
}

// Offset (ms) of `tz` from UTC at the given instant.
function tzOffsetMs(tz: string, utcMs: number): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" })
      .formatToParts(new Date(utcMs))
      .map((x) => [x.type, Number(x.value)])
  );
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(utcMs / 1000) * 1000;
}

// Wall-clock time (YYYY-MM-DD + minutes past midnight) in `tz` -> UTC ms.
function zonedToUtc(dateStr: string, minutes: number, tz: string): number {
  const guess = Date.parse(`${dateStr}T00:00:00Z`) + minutes * 60_000;
  const first = guess - tzOffsetMs(tz, guess);
  return guess - tzOffsetMs(tz, first);
}

function validTimezone(tz: unknown): string {
  try {
    if (typeof tz === "string") new Intl.DateTimeFormat("en-US", { timeZone: tz });
    else return "UTC";
    return tz;
  } catch {
    throw new Error("invalid timezone");
  }
}

// The calendar date (YYYY-MM-DD) an instant falls on in `tz`.
function localDate(utcMs: number, tz: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(utcMs));
}

export async function setAvailability(
  db: D1Database,
  organizationId: string,
  userId: string,
  input: { weeklyHours: Record<string, [string, string][]>; bufferMinutes?: number; maxBookingsPerDay?: number; timezone?: string }
) {
  const existing = await db.prepare("SELECT id, timezone FROM availability WHERE user_id = ?").bind(userId).first<{ id: string; timezone: string }>();
  const timezone = validTimezone(input.timezone ?? existing?.timezone);
  const now = Date.now();
  if (existing) {
    await db
      .prepare("UPDATE availability SET weekly_hours = ?, buffer_minutes = ?, max_bookings_per_day = ?, timezone = ?, updated_at = ? WHERE user_id = ?")
      .bind(JSON.stringify(input.weeklyHours), input.bufferMinutes ?? 0, input.maxBookingsPerDay ?? null, timezone, now, userId)
      .run();
  } else {
    await db
      .prepare(
        "INSERT INTO availability (id, organization_id, user_id, weekly_hours, buffer_minutes, max_bookings_per_day, timezone, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
      )
      .bind(crypto.randomUUID(), organizationId, userId, JSON.stringify(input.weeklyHours), input.bufferMinutes ?? 0, input.maxBookingsPerDay ?? null, timezone, now)
      .run();
  }
  return db.prepare("SELECT * FROM availability WHERE user_id = ?").bind(userId).first();
}

export async function getAvailability(db: D1Database, userId: string) {
  return db.prepare("SELECT * FROM availability WHERE user_id = ?").bind(userId).first<Availability>();
}

export async function createEventType(
  db: D1Database,
  organizationId: string,
  ownerUserId: string,
  input: {
    name: string;
    slug: string;
    durationMinutes?: number;
    roundRobinUserIds?: string[];
    description?: string;
    locationType?: "video" | "google_meet" | "phone" | "in_person";
    addToCalendar?: boolean;
    formId?: string | null;
    color?: string;
    colorSecondary?: string;
    colorText?: string;
    colorCard?: string;
  }
) {
  await assertOwnForm(db, organizationId, input.formId);
  await assertSlugFree(db, input.slug);
  const color = validColor(input.color);
  const colorSecondary = validColor(input.colorSecondary, "#f5f5f5");
  const colorText = validColor(input.colorText, "#111111");
  const colorCard = validColor(input.colorCard, "#ffffff");
  const id = crypto.randomUUID();
  await db
    .prepare(
      `INSERT INTO event_types (id, organization_id, owner_user_id, name, slug, duration_minutes, round_robin_user_ids, description, location_type, add_to_calendar, form_id, color, color_secondary, color_text, color_card, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      organizationId,
      ownerUserId,
      input.name,
      input.slug,
      input.durationMinutes ?? 30,
      JSON.stringify(input.roundRobinUserIds ?? []),
      input.description ?? null,
      input.locationType ?? "video",
      input.addToCalendar === false ? 0 : 1,
      input.formId || null,
      color,
      colorSecondary,
      colorText,
      colorCard,
      Date.now()
    )
    .run();
  return db.prepare("SELECT * FROM event_types WHERE id = ?").bind(id).first();
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-/;

// A booking URL is /book/<slug> for every workspace, so a slug has to be unique across all of them.
export async function isSlugAvailable(db: D1Database, slug: string, exceptId?: string) {
  if (!SLUG_RE.test(slug) || slug.length > 60 || UUID_RE.test(slug)) return false;
  const row = await db.prepare("SELECT id FROM event_types WHERE slug = ? AND id != ?").bind(slug, exceptId ?? "").first();
  return !row;
}

async function assertSlugFree(db: D1Database, slug: string, exceptId?: string) {
  if (!(await isSlugAvailable(db, slug, exceptId))) throw new Error("That URL is not available");
}

function validColor(c?: string, fallback = "#292929") {
  if (c === undefined) return fallback;
  if (!/^#[0-9a-fA-F]{6}$/.test(c)) throw new Error("Colors must be hex values like #292929");
  return c.toLowerCase();
}

async function assertOwnForm(db: D1Database, organizationId: string, formId?: string | null) {
  if (!formId) return;
  const form = await db.prepare("SELECT id FROM forms WHERE id = ? AND organization_id = ?").bind(formId, organizationId).first();
  if (!form) throw new Error("form not found");
}

export async function updateEventType(
  db: D1Database,
  organizationId: string,
  id: string,
  input: { name: string; slug: string; durationMinutes: number; description?: string; locationType: "video" | "google_meet" | "phone" | "in_person"; addToCalendar?: boolean; formId?: string | null; color?: string; colorSecondary?: string; colorText?: string; colorCard?: string }
) {
  await assertOwnForm(db, organizationId, input.formId);
  await assertSlugFree(db, input.slug, id);
  const color = validColor(input.color);
  const colorSecondary = validColor(input.colorSecondary, "#f5f5f5");
  const colorText = validColor(input.colorText, "#111111");
  const colorCard = validColor(input.colorCard, "#ffffff");
  if (!Number.isInteger(input.durationMinutes) || input.durationMinutes < 5 || input.durationMinutes > 480) throw new Error("duration must be 5-480 minutes");
  const res = await db
    .prepare("UPDATE event_types SET name = ?, slug = ?, duration_minutes = ?, description = ?, location_type = ?, add_to_calendar = ?, form_id = ?, color = ?, color_secondary = ?, color_text = ?, color_card = ? WHERE id = ? AND organization_id = ?")
    .bind(input.name, input.slug, input.durationMinutes, input.description || null, input.locationType, input.addToCalendar === false ? 0 : 1, input.formId || null, color, colorSecondary, colorText, colorCard, id, organizationId)
    .run();
  if (!res.meta.changes) throw new Error("event type not found");
  return db.prepare("SELECT * FROM event_types WHERE id = ?").bind(id).first();
}

export async function listEventTypes(db: D1Database, organizationId: string) {
  const { results } = await db.prepare("SELECT * FROM event_types WHERE organization_id = ?").bind(organizationId).all();
  return results;
}

// Everything the public booking page's host panel needs in one call: the event's own details,
// the org name to show as "hosted by" (individual host display names don't exist in this schema
// yet — see users table), and which weekdays have ANY open hours across all possible hosts, so
// the month calendar can grey out days with no chance of an opening. This does NOT account for a
// specific day being fully booked out — a known, documented simplification; the day the visitor
// actually picks still gets exact slots from getDaySlots below.
export async function getPublicEventType(db: D1Database, eventTypeId: string) {
  const eventType = await db
    .prepare(
      `SELECT et.*, o.name AS org_name FROM event_types et
       JOIN organizations o ON o.id = et.organization_id
       WHERE et.id = ? OR et.slug = ?
       ORDER BY (et.id = ?) DESC LIMIT 1`
    )
    .bind(eventTypeId, eventTypeId, eventTypeId)
    .first<{
      id: string;
      name: string;
      duration_minutes: number;
      description: string | null;
      location_type: string;
      owner_user_id: string;
      round_robin_user_ids: string;
      org_name: string;
      organization_id: string;
      form_id: string | null;
      color: string;
      color_secondary: string;
      color_text: string;
      color_card: string;
    }>();
  if (!eventType) return null;
  const form = eventType.form_id ? await getBookingForm(db, eventType.organization_id, eventType.form_id) : null;

  const hostIds: string[] = JSON.parse(eventType.round_robin_user_ids).length > 0 ? JSON.parse(eventType.round_robin_user_ids) : [eventType.owner_user_id];
  const availabilities = await Promise.all(hostIds.map((id) => getAvailability(db, id)));
  const openWeekdays = DAY_KEYS.map((key) =>
    availabilities.some((a) => a && (JSON.parse(a.weekly_hours)[key] ?? []).length > 0)
  );

  return {
    id: eventType.id,
    name: eventType.name,
    durationMinutes: eventType.duration_minutes,
    description: eventType.description,
    locationType: eventType.location_type,
    hostName: eventType.org_name,
    hostUserId: eventType.owner_user_id,
    color: eventType.color,
    colorSecondary: eventType.color_secondary,
    colorText: eventType.color_text,
    colorCard: eventType.color_card,
    form,
    openWeekdays,
  };
}

interface DaySlot {
  start: string;
  open: boolean;
}

// Every slot in the day's availability window, not just open ones — unlike a plain open/closed
// list, this lets the public page show a full slot as taken (with a waitlist join) rather than
// silently omitting it, matching how a real booking page like Cal.com behaves.
export async function getDaySlots(db: D1Database, hostUserId: string, dateStr: string, durationMinutes: number): Promise<DaySlot[]> {
  const availability = await getAvailability(db, hostUserId);
  if (!availability) return [];

  const tz = availability.timezone || "UTC";
  const dayKey = DAY_KEYS[new Date(`${dateStr}T00:00:00Z`).getUTCDay()];
  const weeklyHours: Record<string, [string, string][]> = JSON.parse(availability.weekly_hours);
  const ranges = weeklyHours[dayKey] ?? [];
  if (ranges.length === 0) return [];

  const dayStart = zonedToUtc(dateStr, 0, tz);
  const dayEnd = zonedToUtc(new Date(Date.parse(`${dateStr}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10), 0, tz);
  const { results: existing } = await db
    .prepare("SELECT start_at, end_at FROM bookings WHERE host_user_id = ? AND status != 'cancelled' AND start_at >= ? AND start_at < ?")
    .bind(hostUserId, dayStart, dayEnd)
    .all<{ start_at: number; end_at: number }>();

  const dayFull = !!availability.max_bookings_per_day && existing.length >= availability.max_bookings_per_day;

  const bufferMs = availability.buffer_minutes * 60_000;
  const durationMs = durationMinutes * 60_000;
  const slots: DaySlot[] = [];

  for (const [startStr, endStr] of ranges) {
    const [sh, sm] = startStr.split(":").map(Number);
    const [eh, em] = endStr.split(":").map(Number);
    let cursor = zonedToUtc(dateStr, sh * 60 + sm, tz);
    const rangeEnd = zonedToUtc(dateStr, eh * 60 + em, tz);

    while (cursor + durationMs <= rangeEnd) {
      const slotEnd = cursor + durationMs;
      const conflicts = existing.some((b) => cursor < b.end_at + bufferMs && slotEnd + bufferMs > b.start_at);
      slots.push({ start: new Date(cursor).toISOString(), open: !conflicts && !dayFull });
      cursor += durationMs;
    }
  }

  return slots;
}

async function pickRoundRobinHost(db: D1Database, roundRobinUserIds: string[], dateStr: string): Promise<string> {
  const dayStart = new Date(`${dateStr}T00:00:00Z`).getTime();
  const dayEnd = dayStart + 24 * 60 * 60 * 1000;
  const counts = await Promise.all(
    roundRobinUserIds.map(async (userId) => {
      const row = await db
        .prepare("SELECT COUNT(*) as c FROM bookings WHERE host_user_id = ? AND start_at >= ? AND start_at < ? AND status != 'cancelled'")
        .bind(userId, dayStart, dayEnd)
        .first<{ c: number }>();
      return { userId, count: row?.c ?? 0 };
    })
  );
  counts.sort((a, b) => a.count - b.count);
  return counts[0].userId;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function validPerson(p: { name?: unknown; email?: unknown }) {
  return typeof p?.name === "string" && p.name.trim().length > 0 && p.name.length <= 120 && typeof p.email === "string" && p.email.length <= 200 && EMAIL_RE.test(p.email.trim());
}

export async function createBooking(
  db: D1Database,
  organizationId: string,
  eventTypeId: string,
  input: { name: string; email: string; phone?: string; startAt: string; recurrence?: { freq: "weekly"; count: number } },
  // The public booking page must only accept a genuinely open slot. A staff member scheduling a
  // meeting from the dashboard is deliberately overriding availability, so that path passes false.
  opts: { enforceAvailability?: boolean } = {}
) {
  const eventType = await db.prepare("SELECT * FROM event_types WHERE id = ? AND organization_id = ?").bind(eventTypeId, organizationId).first<{
    id: string;
    owner_user_id: string;
    duration_minutes: number;
    round_robin_user_ids: string;
  }>();
  if (!eventType) throw new Error("event type not found");

  if (!validPerson(input)) throw new Error("a name and a valid email are required");
  const phone = input.phone?.trim() || undefined;
  if (phone && !/^\+?[0-9 ()\-.]{6,20}$/.test(phone)) throw new Error("invalid phone number");

  const roundRobinIds: string[] = JSON.parse(eventType.round_robin_user_ids);
  const startAt = new Date(input.startAt).getTime();
  if (!Number.isFinite(startAt)) throw new Error("invalid start time");
  if (startAt <= Date.now()) throw new Error("booking must be in the future");
  const endAt = startAt + eventType.duration_minutes * 60_000;

  const occurrences = input.recurrence ? input.recurrence.count : 1;
  if (!Number.isInteger(occurrences) || occurrences < 1 || occurrences > 52) throw new Error("recurrence count must be between 1 and 52");

  const hostIds = roundRobinIds.length > 0 ? roundRobinIds : [eventType.owner_user_id];
  const candidateHosts = opts.enforceAvailability === false ? [] : await Promise.all(
    hostIds.map(async (hostUserId) => {
      for (let i = 0; i < occurrences; i++) {
        const occurrenceStart = startAt + i * 7 * 24 * 60 * 60 * 1000;
        const hostTz = (await getAvailability(db, hostUserId))?.timezone || "UTC";
        const dateStr = localDate(occurrenceStart, hostTz);
        const slots = await getDaySlots(db, hostUserId, dateStr, eventType.duration_minutes);
        const requested = new Date(occurrenceStart).toISOString();
        if (!slots.some((slot) => slot.open && slot.start === requested)) return null;
      }
      return hostUserId;
    })
  );
  const hostUserId =
    opts.enforceAvailability === false
      ? roundRobinIds.length > 0
        ? await pickRoundRobinHost(db, roundRobinIds, new Date(startAt).toISOString().slice(0, 10))
        : eventType.owner_user_id
      : candidateHosts.find((id): id is string => id !== null);
  if (!hostUserId) throw new Error("selected time is no longer available");

  const contact = await createContact(db, organizationId, { name: input.name, email: input.email, phone, source: "booking" });

  const recurrenceGroupId = occurrences > 1 ? crypto.randomUUID() : null;
  const created = [];

  for (let i = 0; i < occurrences; i++) {
    const offsetMs = i * 7 * 24 * 60 * 60 * 1000; // weekly
    const id = crypto.randomUUID();
    await db
      .prepare(
        `INSERT INTO bookings (id, organization_id, event_type_id, host_user_id, contact_id, attendee_name, attendee_email, start_at, end_at, status, recurrence_group_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?, ?)`
      )
      .bind(id, organizationId, eventTypeId, hostUserId, contact?.id ?? null, input.name, input.email, startAt + offsetMs, endAt + offsetMs, recurrenceGroupId, Date.now())
      .run();
    created.push(id);
  }

  return { bookingIds: created, hostUserId, durationMinutes: eventType.duration_minutes, contactId: contact?.id ?? null };
}

export async function cancelBooking(db: D1Database, organizationId: string, bookingId: string) {
  await db.prepare("UPDATE bookings SET status = 'cancelled' WHERE id = ? AND organization_id = ?").bind(bookingId, organizationId).run();
}

// Joins in the event type name and the linked CRM contact's stage/source so the booking detail
// panel can show them without a request per booking.
export async function listBookings(db: D1Database, organizationId: string, range: { from: number; to: number }) {
  const { results } = await db
    .prepare(
      `SELECT b.*, et.name AS event_type_name, et.duration_minutes, et.location_type,
              ps.name AS contact_stage, c.source AS contact_source
       FROM bookings b
       LEFT JOIN event_types et ON et.id = b.event_type_id
       LEFT JOIN contacts c ON c.id = b.contact_id
       LEFT JOIN pipeline_stages ps ON ps.id = c.pipeline_stage_id
       WHERE b.organization_id = ? AND b.start_at >= ? AND b.start_at < ?
       ORDER BY b.start_at ASC`
    )
    .bind(organizationId, range.from, range.to)
    .all();
  return results;
}

export async function calendarStatus(db: D1Database, organizationId: string) {
  const row = await db
    .prepare("SELECT COUNT(*) AS c FROM calendar_connections WHERE organization_id = ?")
    .bind(organizationId)
    .first<{ c: number }>();
  return { connected: (row?.c ?? 0) > 0 };
}

export async function joinWaitlist(db: D1Database, organizationId: string, eventTypeId: string, input: { requestedDate: string; name: string; email: string }) {
  const id = crypto.randomUUID();
  await db
    .prepare("INSERT INTO booking_waitlist (id, organization_id, event_type_id, requested_date, name, email, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(id, organizationId, eventTypeId, input.requestedDate, input.name, input.email, Date.now())
    .run();
  return { id };
}
