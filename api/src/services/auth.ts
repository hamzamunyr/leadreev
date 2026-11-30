import type { D1Database } from "@cloudflare/workers-types";
import { DEFAULT_CONTACT_FIELDS } from "./crm";

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const PBKDF2_ITERATIONS = 100_000;

export class InvalidCredentialsError extends Error {
  constructor() {
    super("invalid email or password");
    this.name = "InvalidCredentialsError";
  }
}

async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveKey(password, salt);
  return `${bufToHex(salt)}:${bufToHex(key)}`;
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [saltHex, keyHex] = stored.split(":");
  const salt = hexToBuf(saltHex);
  const key = await deriveKey(password, salt);
  return bufToHex(key) === keyHex;
}

async function deriveKey(password: string, salt: Uint8Array): Promise<ArrayBuffer> {
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  return crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: PBKDF2_ITERATIONS, hash: "SHA-256" },
    keyMaterial,
    256
  );
}

function bufToHex(buf: ArrayBuffer | Uint8Array): string {
  return Array.from(buf instanceof Uint8Array ? buf : new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function hexToBuf(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
}

export interface SessionInfo {
  userId: string;
  organizationId: string;
  role: string;
  email: string;
}

const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return bufToHex(digest);
}

// Generates and stores a fresh OTP for a pending signup, replacing any prior one for
// this email. Returns the plaintext code so the caller can email it — only the hash
// is ever persisted, same as passwords.
export async function startSignupOtp(db: D1Database, email: string): Promise<string> {
  const existing = await db.prepare("SELECT id FROM users WHERE lower(email) = ?").bind(email).first();
  if (existing) throw new Error("email already registered");

  const previous = await db.prepare("SELECT created_at FROM signup_otps WHERE email = ?").bind(email).first<{ created_at: number }>();
  if (previous && previous.created_at > Date.now() - OTP_RESEND_COOLDOWN_MS) throw new Error("please wait before requesting another code");

  const code = (crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).toString().padStart(6, "0");
  const now = Date.now();
  await db
    .prepare(
      `INSERT INTO signup_otps (email, code_hash, attempts, expires_at, created_at) VALUES (?, ?, 0, ?, ?)
       ON CONFLICT(email) DO UPDATE SET code_hash = excluded.code_hash, attempts = 0, expires_at = excluded.expires_at, created_at = excluded.created_at`
    )
    .bind(email, await sha256Hex(code), now + OTP_TTL_MS, now)
    .run();

  return code;
}

// Verifies a code and consumes it (deletes the row) on success so it can't be reused.
export async function verifySignupOtp(db: D1Database, email: string, code: string): Promise<void> {
  const row = await db
    .prepare("SELECT code_hash, attempts, expires_at FROM signup_otps WHERE email = ?")
    .bind(email)
    .first<{ code_hash: string; attempts: number; expires_at: number }>();

  if (!row || row.expires_at < Date.now()) {
    await db.prepare("DELETE FROM signup_otps WHERE email = ?").bind(email).run();
    throw new Error("code expired, request a new one");
  }
  if (row.attempts >= OTP_MAX_ATTEMPTS) {
    await db.prepare("DELETE FROM signup_otps WHERE email = ?").bind(email).run();
    throw new Error("too many attempts, request a new code");
  }

  const hash = await sha256Hex(code);
  if (hash !== row.code_hash) {
    await db.prepare("UPDATE signup_otps SET attempts = attempts + 1 WHERE email = ?").bind(email).run();
    throw new Error("invalid code");
  }

  await db.prepare("DELETE FROM signup_otps WHERE email = ?").bind(email).run();
}

// Generates and emails a password-reset code, mirroring startSignupOtp. Silently no-ops
// (returns null) for an unregistered email so the route can respond identically either way
// and avoid leaking which emails have accounts.
export async function startPasswordResetOtp(db: D1Database, email: string): Promise<string | null> {
  const user = await db.prepare("SELECT id FROM users WHERE lower(email) = ?").bind(email).first();
  if (!user) return null;

  const previous = await db.prepare("SELECT created_at FROM password_reset_otps WHERE email = ?").bind(email).first<{ created_at: number }>();
  if (previous && previous.created_at > Date.now() - OTP_RESEND_COOLDOWN_MS) throw new Error("please wait before requesting another code");

  const code = (crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).toString().padStart(6, "0");
  const now = Date.now();
  await db
    .prepare(
      `INSERT INTO password_reset_otps (email, code_hash, attempts, expires_at, created_at) VALUES (?, ?, 0, ?, ?)
       ON CONFLICT(email) DO UPDATE SET code_hash = excluded.code_hash, attempts = 0, expires_at = excluded.expires_at, created_at = excluded.created_at`
    )
    .bind(email, await sha256Hex(code), now + OTP_TTL_MS, now)
    .run();

  return code;
}

// Verifies the code, sets the new password, and invalidates every existing session for the
// account so a leaked old session can't outlive the reset.
export async function resetPassword(db: D1Database, email: string, code: string, newPassword: string): Promise<void> {
  if (newPassword.length < 8) throw new Error("password must be at least 8 characters");

  const row = await db
    .prepare("SELECT code_hash, attempts, expires_at FROM password_reset_otps WHERE email = ?")
    .bind(email)
    .first<{ code_hash: string; attempts: number; expires_at: number }>();

  if (!row || row.expires_at < Date.now()) {
    await db.prepare("DELETE FROM password_reset_otps WHERE email = ?").bind(email).run();
    throw new Error("code expired, request a new one");
  }
  if (row.attempts >= OTP_MAX_ATTEMPTS) {
    await db.prepare("DELETE FROM password_reset_otps WHERE email = ?").bind(email).run();
    throw new Error("too many attempts, request a new code");
  }

  const hash = await sha256Hex(code);
  if (hash !== row.code_hash) {
    await db.prepare("UPDATE password_reset_otps SET attempts = attempts + 1 WHERE email = ?").bind(email).run();
    throw new Error("invalid code");
  }

  const user = await db.prepare("SELECT id FROM users WHERE lower(email) = ?").bind(email).first<{ id: string }>();
  if (!user) throw new Error("invalid code");

  const passwordHash = await hashPassword(newPassword);
  await db.batch([
    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").bind(passwordHash, user.id),
    db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(user.id),
    db.prepare("DELETE FROM password_reset_otps WHERE email = ?").bind(email),
  ]);
}

export async function signUp(
  db: D1Database,
  email: string,
  password: string,
  orgName: string
): Promise<{ session: string; info: SessionInfo }> {
  if (password.length < 8) throw new Error("password must be at least 8 characters");
  if (orgName.trim().length < 2) throw new Error("organization name is too short");
  const existing = await db.prepare("SELECT id FROM users WHERE lower(email) = ?").bind(email).first();
  if (existing) throw new Error("email already registered");

  const orgId = crypto.randomUUID();
  const userId = crypto.randomUUID();
  const passwordHash = await hashPassword(password);
  const now = Date.now();

  const defaultStages = ["New", "Contacted", "Booked", "Won", "Lost"];
  await db.batch([
    db.prepare("INSERT INTO organizations (id, name, created_at) VALUES (?, ?, ?)").bind(orgId, orgName, now),
    db
      .prepare(
        "INSERT INTO users (id, organization_id, email, password_hash, role, email_verified, created_at) VALUES (?, ?, ?, ?, 'owner', 1, ?)"
      )
      .bind(userId, orgId, email, passwordHash, now),
    ...DEFAULT_CONTACT_FIELDS.map((field, position) =>
      db
        .prepare("INSERT INTO contact_fields (id, organization_id, name, type, options, position, created_at) VALUES (?, ?, ?, ?, NULL, ?, ?)")
        .bind(crypto.randomUUID(), orgId, field.name, field.type, position, now)
    ),
    ...defaultStages.map((name, position) =>
      db
        .prepare("INSERT INTO pipeline_stages (id, organization_id, name, position, created_at) VALUES (?, ?, ?, ?, ?)")
        .bind(crypto.randomUUID(), orgId, name, position, now)
    ),
  ]);

  const info: SessionInfo = { userId, organizationId: orgId, role: "owner", email };
  const session = await createSession(db, info);
  return { session, info };
}

export async function logIn(db: D1Database, email: string, password: string): Promise<{ session: string; info: SessionInfo }> {
  const user = await db
    .prepare("SELECT id, organization_id, password_hash, role, email FROM users WHERE lower(email) = ?")
    .bind(email)
    .first<{ id: string; organization_id: string; password_hash: string; role: string; email: string }>();

  if (!user || !(await verifyPassword(password, user.password_hash))) {
    throw new InvalidCredentialsError();
  }

  const info: SessionInfo = { userId: user.id, organizationId: user.organization_id, role: user.role, email: user.email };
  const session = await createSession(db, info);
  return { session, info };
}

async function createSession(db: D1Database, info: SessionInfo): Promise<string> {
  const token = crypto.randomUUID();
  const now = Date.now();
  await db
    .prepare("INSERT INTO sessions (id, user_id, organization_id, expires_at, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(token, info.userId, info.organizationId, now + SESSION_TTL_MS, now)
    .run();
  return token;
}

export async function getSession(db: D1Database, token: string): Promise<SessionInfo | null> {
  const row = await db
    .prepare(
      `SELECT s.expires_at, u.id as user_id, u.organization_id, u.role, u.email
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.id = ?`
    )
    .bind(token)
    .first<{ expires_at: number; user_id: string; organization_id: string; role: string; email: string }>();

  if (!row || row.expires_at < Date.now()) return null;
  return { userId: row.user_id, organizationId: row.organization_id, role: row.role, email: row.email };
}

export async function logOut(db: D1Database, token: string): Promise<void> {
  await db.prepare("DELETE FROM sessions WHERE id = ?").bind(token).run();
}
