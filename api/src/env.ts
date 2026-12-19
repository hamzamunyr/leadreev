import type { D1Database, Queue } from "@cloudflare/workers-types";

export interface Env {
  DB: D1Database;
  AUTOMATION_QUEUE: Queue;
  // Set only in .dev.vars (gitignored, never deployed) — `wrangler dev` simulates the
  // api.leadreev.com custom domain, so the request host can't distinguish local from prod.
  LOCAL_DEV?: string;
  // "1" when you run your own copy: one origin, host-only cookies, no plan limits. See deployment.ts.
  SELF_HOSTED?: string;
  // Sender for outgoing email, e.g. "Acme <hello@mail.acme.com>". Must be a domain verified in Resend.
  EMAIL_FROM?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_REDIRECT_URI?: string;
  ANTHROPIC_API_KEY?: string;
  // DeepSeek's OpenAI-compatible chat completions API — used for website "Describe it" / "Build
  // with AI" generation specifically (see services/websites.ts). Other AI features still use
  // ANTHROPIC_API_KEY.
  DEEPSEEK_API_KEY?: string;
  RESEND_API_KEY?: string;
  // Twilio, for review-request SMS (services/sms.ts). All three required together; missing any
  // one is treated as "SMS not configured on this deployment" and the send is a no-op.
  TWILIO_ACCOUNT_SID?: string;
  TWILIO_AUTH_TOKEN?: string;
  TWILIO_FROM_NUMBER?: string;
  POLAR_ACCESS_TOKEN?: string;
  // Paddle: sandbox and live are fully separate accounts/credentials. PADDLE_ENV picks which
  // one is active; only set it to "live" once the live migration step is actually done.
  PADDLE_ENV?: "sandbox" | "live";
  PADDLE_SANDBOX_API_KEY?: string;
  PADDLE_SANDBOX_WEBHOOK_SECRET?: string;
  PADDLE_SANDBOX_CLIENT_TOKEN?: string;
  // One flat $167/mo price now — see services/billing.ts PLAN_LIMITS. Set once the price exists in Paddle.
  PADDLE_SANDBOX_PRICE_ID_STANDARD?: string;
  PADDLE_API_KEY?: string; // live
  PADDLE_WEBHOOK_SECRET?: string; // live
  PADDLE_CLIENT_TOKEN?: string; // live
  PADDLE_PRICE_ID_STANDARD?: string; // live
}
