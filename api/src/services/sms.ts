// Outbound SMS via Twilio. Gated on all three Twilio env vars; missing config is a no-op, not a
// crash, same contract as sendTransactionalEmail in services/email.ts — review requests must still
// save the token even if SMS isn't configured on this deployment yet.
export async function sendSms(
  env: { TWILIO_ACCOUNT_SID?: string; TWILIO_AUTH_TOKEN?: string; TWILIO_FROM_NUMBER?: string },
  input: { to: string; body: string }
): Promise<void> {
  if (!env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN || !env.TWILIO_FROM_NUMBER) return;
  await fetch(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${btoa(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`)}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ To: input.to, From: env.TWILIO_FROM_NUMBER, Body: input.body }),
  });
}
