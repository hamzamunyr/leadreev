import { Hono } from "hono";
import { setCookie, deleteCookie, getCookie } from "hono/cookie";
import { signUp, logIn, logOut, startSignupOtp, verifySignupOtp, startPasswordResetOtp, resetPassword, InvalidCredentialsError } from "../services/auth";
import { sendOtpEmail } from "../services/email";
import { requireAuth } from "../middleware/auth";
import { isSelfHosted } from "../deployment";
import type { Env } from "../env";

// Emails are case-insensitive: Foo@x.com and foo@x.com are the same account.
const normalizeEmail = (e?: string) => e?.trim().toLowerCase() ?? "";

export const auth = new Hono<{ Bindings: Env }>();

// app.leadreev.com and api.leadreev.com are both subdomains of leadreev.com, so this
// is a same-site request — Lax is enough and is safer than None.
// `domain` is explicitly set (rather than left host-only) so app.leadreev.com's own Next.js
// server can read this cookie directly — needed so "/" can tell a signed-in visitor from an
// anonymous one server-side, without an extra API round-trip, to decide whether to redirect
// to /dashboard or render the public pricing page.
// Locally there's no leadreev.com domain and no HTTPS, so both `domain` and `secure` would make
// the browser silently drop the cookie — scope it host-only and non-secure there instead.
// Keyed off LOCAL_DEV (.dev.vars, never deployed) rather than the request host, because
// `wrangler dev` reports the host as api.leadreev.com; and deliberately not off the Origin
// header, which a caller controls and could use to strip `Secure` from a live cookie.
function sessionCookieOpts(isLocal: boolean) {
  return {
    httpOnly: true,
    secure: !isLocal,
    sameSite: "Lax" as const,
    ...(isLocal || isSelfHosted() ? {} : { domain: "leadreev.com" }),
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  };
}

// Step 1: request a code. No account exists yet — nothing is created until /signup/verify.
auth.post("/signup/start", async (c) => {
  const { email: rawEmail } = await c.req.json<{ email?: string }>();
  const email = normalizeEmail(rawEmail);
  if (!email) return c.json({ error: "email required" }, 400);

  try {
    const code = await startSignupOtp(c.env.DB, email);
    await sendOtpEmail(c.env.RESEND_API_KEY, {
      to: email,
      subject: `${code} is your Leadreev verification code`,
      html: `<p>Your Leadreev verification code is:</p><p style="font-size:28px;font-weight:700;letter-spacing:4px;">${code}</p><p>This code expires in 10 minutes. If you didn't request this, you can ignore this email.</p>`,
    }, c.env.LOCAL_DEV === "1");
    return c.json({ ok: true });
  } catch (err) {
    return c.json({ error: (err as Error).message }, 400);
  }
});

// Same as /signup/start — re-sends a fresh code, invalidating any prior one.
auth.post("/signup/resend", async (c) => {
  const { email: rawEmail } = await c.req.json<{ email?: string }>();
  const email = normalizeEmail(rawEmail);
  if (!email) return c.json({ error: "email required" }, 400);

  try {
    const code = await startSignupOtp(c.env.DB, email);
    await sendOtpEmail(c.env.RESEND_API_KEY, {
      to: email,
      subject: `${code} is your Leadreev verification code`,
      html: `<p>Your Leadreev verification code is:</p><p style="font-size:28px;font-weight:700;letter-spacing:4px;">${code}</p><p>This code expires in 10 minutes. If you didn't request this, you can ignore this email.</p>`,
    }, c.env.LOCAL_DEV === "1");
    return c.json({ ok: true });
  } catch (err) {
    return c.json({ error: (err as Error).message }, 400);
  }
});

// Step 2: verify the code and create the account in one shot.
auth.post("/signup/verify", async (c) => {
  const { email: rawEmail, code, password, orgName } = await c.req.json<{
    email?: string;
    code?: string;
    password?: string;
    orgName?: string;
  }>();
  const email = normalizeEmail(rawEmail);
  if (!email || !code || !password || !orgName) {
    return c.json({ error: "email, code, password, orgName required" }, 400);
  }

  try {
    await verifySignupOtp(c.env.DB, email, code);
    const { session } = await signUp(c.env.DB, email, password, orgName);
    setCookie(c, "session", session, sessionCookieOpts(c.env.LOCAL_DEV === "1"));
    return c.json({ ok: true });
  } catch (err) {
    return c.json({ error: (err as Error).message }, 400);
  }
});

auth.post("/login", async (c) => {
  const { email: rawEmail, password } = await c.req.json<{ email?: string; password?: string }>();
  const email = normalizeEmail(rawEmail);
  if (!email || !password) return c.json({ error: "email, password required" }, 400);

  const ip = c.req.header("cf-connecting-ip") ?? "unknown";
  const since = Date.now() - 15 * 60 * 1000;
  const failures = await c.env.DB.prepare("SELECT COUNT(*) AS c FROM login_attempts WHERE created_at > ? AND (email = ? OR ip = ?)").bind(since, email, ip).first<{ c: number }>();
  if ((failures?.c ?? 0) >= 10) return c.json({ error: "too many failed attempts, try again in 15 minutes" }, 429);

  try {
    const { session } = await logIn(c.env.DB, email, password);
    setCookie(c, "session", session, sessionCookieOpts(c.env.LOCAL_DEV === "1"));
    return c.json({ ok: true });
  } catch (err) {
    if (!(err instanceof InvalidCredentialsError)) throw err;
    await c.env.DB.prepare("INSERT INTO login_attempts (email, ip, created_at) VALUES (?, ?, ?)").bind(email, ip, Date.now()).run();
    return c.json({ error: err.message }, 401);
  }
});

// Always responds { ok: true } whether or not the email has an account, so a caller can't
// use this to discover which emails are registered.
auth.post("/password-reset/start", async (c) => {
  const { email: rawEmail } = await c.req.json<{ email?: string }>();
  const email = normalizeEmail(rawEmail);
  if (!email) return c.json({ error: "email required" }, 400);

  try {
    const code = await startPasswordResetOtp(c.env.DB, email);
    if (code) {
      await sendOtpEmail(c.env.RESEND_API_KEY, {
        to: email,
        subject: `${code} is your Leadreev password reset code`,
        html: `<p>Your Leadreev password reset code is:</p><p style="font-size:28px;font-weight:700;letter-spacing:4px;">${code}</p><p>This code expires in 10 minutes. If you didn't request this, you can ignore this email.</p>`,
      }, c.env.LOCAL_DEV === "1");
    }
    return c.json({ ok: true });
  } catch (err) {
    return c.json({ error: (err as Error).message }, 400);
  }
});

auth.post("/password-reset/verify", async (c) => {
  const { email: rawEmail, code, password } = await c.req.json<{ email?: string; code?: string; password?: string }>();
  const email = normalizeEmail(rawEmail);
  if (!email || !code || !password) return c.json({ error: "email, code, password required" }, 400);

  try {
    await resetPassword(c.env.DB, email, code, password);
    return c.json({ ok: true });
  } catch (err) {
    return c.json({ error: (err as Error).message }, 400);
  }
});

auth.post("/logout", requireAuth, async (c) => {
  const token = getCookie(c, "session");
  if (token) await logOut(c.env.DB, token);
  deleteCookie(c, "session", sessionCookieOpts(c.env.LOCAL_DEV === "1"));
  return c.json({ ok: true });
});

auth.get("/me", requireAuth, async (c) => {
  return c.json(c.get("session"));
});

auth.patch("/profile", requireAuth, async (c) => {
  const session = c.get("session");
  const { bio } = await c.req.json<{ bio?: string }>();
  await c.env.DB.prepare("UPDATE users SET bio = ? WHERE id = ?").bind(bio ?? null, session.userId).run();
  return c.json({ ok: true });
});

auth.get("/profile", requireAuth, async (c) => {
  const session = c.get("session");
  const row = await c.env.DB.prepare("SELECT bio FROM users WHERE id = ?").bind(session.userId).first<{ bio: string | null }>();
  return c.json({ bio: row?.bio ?? "" });
});
