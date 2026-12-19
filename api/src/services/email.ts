import { getEmailFrom, isSelfHosted } from "../deployment";

// Transactional email via Resend, from mail.leadreev.com — see architecture.md section 2.4.
// Gated on RESEND_API_KEY; a missing key is a no-op, not a crash, since this always follows
// an action (booking, automation) that must still succeed without email configured.
export async function sendTransactionalEmail(
  apiKey: string | undefined,
  input: { to: string; subject: string; html: string }
): Promise<void> {
  if (!apiKey) return;
  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: getEmailFrom(),
      to: input.to,
      subject: input.subject,
      html: input.html,
    }),
  });
}

// Same as sendTransactionalEmail but throws when the email can't be sent. Used for OTP codes,
// where a silent failure leaves the user waiting on a code that will never arrive.
export async function sendOtpEmail(
  apiKey: string | undefined,
  input: { to: string; subject: string; html: string },
  localDev = false
): Promise<void> {
  if (!apiKey && (localDev || isSelfHosted())) {
    // Local dev and self-hosted copies may have no Resend key: print the email so the person
    // running the Worker can still read the code (`wrangler tail` when deployed).
    console.log(`[dev email] to=${input.to} subject=${input.subject}`);
    return;
  }
  if (!apiKey) throw new Error("email sending is not configured");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: getEmailFrom(), ...input }),
  });
  if (!res.ok) throw new Error("could not send the email, please try again");
}

// For text that comes from a visitor (names, etc.) before it goes inside an HTML email.
export const escapeHtml = (s: unknown) =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
