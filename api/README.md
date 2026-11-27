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
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` | Google Calendar OAuth |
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
