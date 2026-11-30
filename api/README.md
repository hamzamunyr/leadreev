# Leadreev API

The API is a Hono application running on Cloudflare Workers. D1 migrations are in
`src/db/migrations/`; the `DB` and `AUTOMATION_QUEUE` bindings are declared in `wrangler.toml`.

## Install and run locally

```sh
npm ci
npm run dev
```

Wrangler serves the API locally at `http://localhost:8787` by default. Local-only variables may
be set in an untracked `.dev.vars` file in this directory. Do not copy production credentials
into local configuration or commit `.dev.vars`.

With `LOCAL_DEV=1` in `.dev.vars`, signup and password-reset codes are printed in the Wrangler
terminal instead of being sent by email. This is only for local development; deployed
environments need a configured `RESEND_API_KEY` to deliver verification emails.

## Enable Google Calendar

The dashboard's “Google Calendar not configured on this deployment” message means the API
Worker is missing one or more of `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and
`GOOGLE_REDIRECT_URI`. These values must be configured on the API Worker; adding them to the
Next.js app will not enable the integration.

1. In Google Cloud Console, enable the Google Calendar API and create an OAuth client with
   application type **Web application**.
2. Add this exact authorized redirect URI to the OAuth client:
   `https://api.leadreev.com/api/google/callback`
3. From `api/`, authenticate Wrangler to the Cloudflare account that owns `api.leadreev.com`.
   Set each secret at its prompt (do not add secrets to source control or paste them into chat):

   ```sh
   npx wrangler secret put GOOGLE_CLIENT_ID
   npx wrangler secret put GOOGLE_CLIENT_SECRET
   npx wrangler secret put GOOGLE_REDIRECT_URI
   ```

   Enter `https://api.leadreev.com/api/google/callback` for `GOOGLE_REDIRECT_URI`.
   Each command deploys the API Worker with the updated secret.
4. The OAuth callback also needs the database migration that adds its dashboard return origin.
   Check pending migrations, then apply the reviewed migrations to the intended production
   database:

   ```sh
   npx wrangler d1 migrations list leadreev-db --remote
   npx wrangler d1 migrations apply leadreev-db --remote
   ```

   This project deliberately does not apply production migrations automatically during deploy.
5. If the Google consent screen is in **Testing** mode, add the Google account being connected
   as a test user. Then return to the dashboard and connect the calendar again.

For local testing, use a separate Google OAuth client and set
`GOOGLE_REDIRECT_URI=http://localhost:8787/api/google/callback` in `api/.dev.vars`.

## Checks and migrations

```sh
npm run typecheck
npm run db:migrate:local
```

The migration command updates local D1. The `db:migrate:remote` script targets remote D1 and can
change production data; verify the account and migration plan before using it.

## End-to-end test

`test/e2e.mjs` exercises local signup, login, password reset, limits, and a sandbox billing path.
It requires a local Worker and test-only Paddle sandbox configuration. Do not use live billing
credentials for this test.

1. Configure `.dev.vars` with `LOCAL_DEV=1` and test-only
   `PADDLE_SANDBOX_API_KEY`, `PADDLE_SANDBOX_CLIENT_TOKEN`,
   `PADDLE_SANDBOX_WEBHOOK_SECRET`, and `PADDLE_SANDBOX_PRICE_ID_STANDARD` values. The test
   expects the webhook secret `whsec_localtest` and price ID `pri_localtest`; use non-production
   placeholders for the API key and client token.
2. In one terminal, start Wrangler and save its output to a log file:

   ```sh
   npx wrangler dev > api.log 2>&1
   ```

3. In a second terminal, from `api/`, run:

   ```sh
   API_LOG=api.log node test/e2e.mjs
   ```

On PowerShell, set the variable with `$env:API_LOG = "api.log"` before running the Node command.
The test reads locally logged verification codes from the Wrangler output. Remove the local log
when finished; do not commit it.

## Worker environment variables

The Worker binding and optional integrations are declared in `src/env.ts`. Configure secrets in
the Cloudflare environment or local `.dev.vars`, not in source files.

| Variable | Use |
| --- | --- |
| `LOCAL_DEV` | Enables local-only behavior for Wrangler development |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | Google Calendar OAuth. The authorized redirect URI must be `https://api.leadreev.com/api/google/callback` in production (or `http://localhost:8787/api/google/callback` locally). |
| `ANTHROPIC_API_KEY` | AI assistant integration |
| `DEEPSEEK_API_KEY` | Website generation |
| `RESEND_API_KEY` | Transactional email |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | Review-request SMS |
| `POLAR_ACCESS_TOKEN` | Legacy/optional Polar integration |
| `PADDLE_ENV` | Selects `sandbox` or `live` billing configuration |
| `PADDLE_SANDBOX_API_KEY`, `PADDLE_SANDBOX_WEBHOOK_SECRET`, `PADDLE_SANDBOX_CLIENT_TOKEN`, `PADDLE_SANDBOX_PRICE_ID_STANDARD` | Paddle sandbox billing |
| `PADDLE_API_KEY`, `PADDLE_WEBHOOK_SECRET`, `PADDLE_CLIENT_TOKEN`, `PADDLE_PRICE_ID_STANDARD` | Paddle live billing |

`DB` and `AUTOMATION_QUEUE` are Cloudflare bindings, not secret environment variables. Refer to
`wrangler.toml` for their configuration.
