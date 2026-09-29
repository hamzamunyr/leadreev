# Leadreev — Architecture

## 1. Stack

| Layer | Choice | Notes |
|---|---|---|
| Frontend | Next.js | Deployed via Cloudflare Pages |
| Backend | Hono | Edge-native, runs on Cloudflare Workers |
| Database | Cloudflare D1 | SQLite-based |
| Job queue / automations | Cloudflare Queues | |
| Caching (if needed) | Cloudflare KV | Use for per-viewer conveniences, not shared state |
| Hosting | Cloudflare Workers + Pages | Free tier initially, Workers Paid ($5/mo) once past free-tier request limits |
| Payments | Polar + Paddle | Both as Merchant of Record for subscription billing |
| Transactional email | Resend | Free tier: 3,000 emails/mo. Sent via `mail.leadreev.com` |

## 2. Cloudflare account setup (run these yourself — not run automatically by this document)

`leadreev.com` is already added as a zone in the Cloudflare account. The steps below assume that and walk through everything needed on top of it. Run these from a terminal with `wrangler` installed and authenticated to the account that owns `leadreev.com`.

### 2.1 Install and authenticate wrangler
```
npm install -g wrangler
wrangler login
```
This opens a browser OAuth flow to authorize the CLI against the Cloudflare account. Confirm the correct account is selected if multiple accounts exist.

### 2.2 Create the D1 database
```
wrangler d1 create leadreev-db
```
This outputs a `database_id` — save it, it goes into `wrangler.toml` under `[[d1_databases]]`.

### 2.3 Create the Cloudflare Queue
```
wrangler queues create leadreev-automation-queue
```

### 2.4 Set up DNS records for the subdomains

In the Cloudflare dashboard (DNS tab for the `leadreev.com` zone), or via `wrangler`/API, add:

| Subdomain | Record type | Points to | Proxy status |
|---|---|---|---|
| `app.leadreev.com` | CNAME or Worker route | Cloudflare Pages/Workers deployment | Proxied |
| `admin.leadreev.com` | CNAME or Worker route | Cloudflare Pages/Workers deployment (admin build) | Proxied |
| `mail.leadreev.com` | MX + TXT (SPF) + TXT (DKIM) + TXT (DMARC) | Resend's provided records | DNS only (not proxied — email records must not be proxied) |

Resend will provide the exact MX/SPF/DKIM/DMARC record values once the sending domain is added in the Resend dashboard — add `mail.leadreev.com` there first, then copy the records it gives you into Cloudflare DNS.

### 2.5 Deploy targets
```
wrangler pages project create leadreev-app
wrangler pages project create leadreev-admin
```
Each project gets mapped to its subdomain (`app.leadreev.com`, `admin.leadreev.com`) in the Cloudflare Pages dashboard under Custom Domains.

### 2.6 leadreev.site (separate zone)
`leadreev.site` is a separate domain purchase (not yet added to the account as of this document). Once purchased, add it as a new zone in the same Cloudflare account, then configure wildcard routing (`*.leadreev.site` or a Worker route handling `leadreev.site/*` if using path-based slugs) to the funnel-serving Worker.

## 3. Multi-tenancy

Every table that stores user/account data must include an `organization_id` (or `account_id`) column, and every query must filter by it. Suggested top-level entities:

```
organizations
  └── users (members of an org)
  └── contacts (CRM leads)
  └── pipelines / pipeline_stages
  └── funnels
      └── funnel_pages
  └── forms
  └── bookings
  └── calendars / availability
  └── automations
      └── automation_runs
  └── templates (system-owned, not per-org)
  └── ai_action_logs
```

Every query against `contacts`, `funnels`, `bookings`, `automations`, etc. must be scoped to the requesting user's `organization_id`.

## 4. Automation engine (Cloudflare Queues based)

1. An event occurs (form submitted, booking created, etc.) inside the Hono API.
2. The API pushes a message to `leadreev-automation-queue` describing the event and organization context.
3. A separate Worker (queue consumer) picks up the message, looks up any automations matching that trigger for that organization, evaluates conditions, and executes actions.
4. Each run is logged to `automation_runs` with status (success/failed) and, on failure, a reason.

Queues deliver at-least-once, so actions should be idempotent where possible.

## 5. AI assistant architecture

1. User submits a plain-language request on `app.leadreev.com`.
2. The request goes to an LLM call with a fixed, explicit list of available functions (tools) — e.g. `setAvailability(startTime, endTime, days)`, `createDraftFunnel(templateId, name)`, `addLead(name, email, source)`.
3. The LLM selects the matching function and extracts parameters from the request.
4. The backend executes that function against the same internal service layer used by the regular UI.
5. Log the request, the function called, the parameters, and the result to `ai_action_logs`.

## 6. Domain and subdomain structure

| Subdomain | Purpose | Auth required | Zone |
|---|---|---|---|
| `leadreev.com` | Public marketing/landing page | No | Existing, already in Cloudflare account |
| `app.leadreev.com` | Main dashboard (CRM, funnel builder, bookings, automations, AI assistant, settings) | Yes — login required | Subdomain of existing zone |
| `admin.leadreev.com` | Internal admin panel | Yes — login + staff role required | Subdomain of existing zone |
| `mail.leadreev.com` | Transactional email sending (Resend), DNS/email infrastructure only, not a browsable app | N/A | Subdomain of existing zone |
| `leadreev.site/[slug]` | Published funnel pages | No — public by design | Separate zone, to be purchased |
| Custom domains (paid tier) | User's own domain pointed at a specific published funnel | No — public | User-owned, connected via CNAME |

## 7. Payments architecture

- Polar and Paddle are both Merchant of Record providers, handling Leadreev's own subscription billing (tax, compliance, checkout) on `app.leadreev.com`.
- Every feature involving payment must be checked against both processors' current acceptable-use policies before being built.

## 8. Technical risks to design around

- **D1 write limits and lack of hard billing caps**: add safeguards such as max automation run count per time window, and configure Cloudflare billing alerts before launch.
- **Workers request ceiling on free tier**: 100,000 requests/day covers both `app.leadreev.com` dashboard usage and `leadreev.site` public funnel traffic combined. Monitor this once real users have live pages — move to Workers Paid ($5/mo) proactively.
- **D1 relational query limitations**: keep the CRM/analytics schema as flat and denormalized as reasonably possible to avoid needing heavy joins.
- **Email deliverability**: `mail.leadreev.com` DNS records must be configured correctly (SPF, DKIM, DMARC) before any transactional email is sent in production, misconfigured records are the most common cause of emails landing in spam.
