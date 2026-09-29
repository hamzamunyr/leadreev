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
      from: "Leadreev <notifications@mail.leadreev.com>",
      to: input.to,
      subject: input.subject,
      html: input.html,
    }),
  });
}
