import type { D1Database } from "@cloudflare/workers-types";

// Requires GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET / GOOGLE_REDIRECT_URI to be set as Worker secrets
// (wrangler secret put GOOGLE_CLIENT_ID, etc.) — not fabricated here, see architecture.md.
export interface GoogleEnv {
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_REDIRECT_URI?: string;
}

const SCOPE = "https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.readonly";

export function isConfigured(env: GoogleEnv): boolean {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.GOOGLE_REDIRECT_URI);
}

export function buildAuthUrl(env: GoogleEnv, state: string): string {
  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID!,
    redirect_uri: env.GOOGLE_REDIRECT_URI!,
    response_type: "code",
    scope: SCOPE,
    access_type: "offline",
    prompt: "consent",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function createOAuthState(db: D1Database, userId: string): Promise<string> {
  const state = crypto.randomUUID();
  const now = Date.now();
  await db
    .prepare("INSERT INTO google_oauth_states (state, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)")
    .bind(state, userId, now + 10 * 60 * 1000, now)
    .run();
  return state;
}

export async function consumeOAuthState(db: D1Database, state: string, userId: string): Promise<boolean> {
  const row = await db
    .prepare("SELECT state FROM google_oauth_states WHERE state = ? AND user_id = ? AND expires_at >= ?")
    .bind(state, userId, Date.now())
    .first();
  if (!row) return false;
  await db.prepare("DELETE FROM google_oauth_states WHERE state = ?").bind(state).run();
  return true;
}

export async function exchangeCode(env: GoogleEnv, code: string) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID!,
      client_secret: env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: env.GOOGLE_REDIRECT_URI!,
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) throw new Error(`google token exchange failed: ${await res.text()}`);
  return res.json<{ access_token: string; refresh_token: string; expires_in: number }>();
}

export async function saveConnection(
  db: D1Database,
  organizationId: string,
  userId: string,
  tokens: { access_token: string; refresh_token: string; expires_in: number }
) {
  const id = crypto.randomUUID();
  await db
    .prepare(
      `INSERT INTO calendar_connections (id, organization_id, user_id, provider, access_token, refresh_token, expires_at, calendar_id, created_at)
       VALUES (?, ?, ?, 'google', ?, ?, ?, 'primary', ?)`
    )
    .bind(id, organizationId, userId, tokens.access_token, tokens.refresh_token, Date.now() + tokens.expires_in * 1000, Date.now())
    .run();
  return { id };
}

// Writes a booking to the connected Google Calendar. Best-effort: booking creation in D1 already
// succeeded by the time this runs, so a failure here is logged, not thrown — see index.ts wiring.
export async function pushBookingToGoogle(
  db: D1Database,
  userId: string,
  event: { summary: string; startAt: number; endAt: number; attendeeEmail: string; meet?: boolean }
): Promise<void> {
  const conn = await db.prepare("SELECT * FROM calendar_connections WHERE user_id = ? AND provider = 'google'").bind(userId).first<{
    access_token: string;
    calendar_id: string;
  }>();
  if (!conn) return;

  await fetch(`https://www.googleapis.com/calendar/v3/calendars/${conn.calendar_id}/events${event.meet ? "?conferenceDataVersion=1" : ""}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${conn.access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      summary: event.summary,
      start: { dateTime: new Date(event.startAt).toISOString() },
      end: { dateTime: new Date(event.endAt).toISOString() },
      attendees: [{ email: event.attendeeEmail }],
      // Asks Google to attach a Meet link to the event (Google Meet location).
      ...(event.meet ? { conferenceData: { createRequest: { requestId: crypto.randomUUID(), conferenceSolutionKey: { type: "hangoutsMeet" } } } } : {}),
    }),
  });
}

// The Google account the calendar belongs to, for display. Best-effort: null if the token is stale.
export async function getPrimaryCalendarEmail(db: D1Database, userId: string): Promise<string | null> {
  try {
    const conn = await db.prepare("SELECT access_token FROM calendar_connections WHERE user_id = ? AND provider = 'google'").bind(userId).first<{ access_token: string }>();
    if (!conn) return null;
    const res = await fetch("https://www.googleapis.com/calendar/v3/calendars/primary", { headers: { Authorization: `Bearer ${conn.access_token}` } });
    return res.ok ? ((await res.json<{ id?: string }>()).id ?? null) : null;
  } catch {
    return null;
  }
}
