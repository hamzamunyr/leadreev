# Leadreev — Product Requirements Document

## 1. What this product is

Leadreev is a done-for-you website + lead system for local service businesses (roofers, plumbers, HVAC, and similar trades) — not a self-serve SaaS the customer builds themselves. Leadreev's team builds the customer's website and sets up their lead system (the "Lead Reev System": missed-call text-back, AI chatbot, review collection, booking, CRM, automations); the customer logs into `app.leadreev.com` afterward to see leads and manage their account, not to build the site from scratch. The same dashboard — CRM, website builder, bookings, automations, AI assistant — still exists and still gets used (by the Leadreev team during build, and by the customer afterward for day-to-day lead management), but it's no longer marketed as a self-serve product.

## 2. Core features

### 2.1 Website Builder
- Drag-and-drop editor: text, image, form, button, popup, countdown timer blocks
- Multi-page websites (e.g. home → services → booking → thank you); up to 5 pages on the standard plan
- Desktop/mobile preview toggle
- Publish to a slug under `leadreev.site` by default (e.g. `leadreev.site/my-webinar`) — route is `/w/[slug]`, not `/f/[slug]` (the old funnel naming is gone from the API and DB; `app/app/f/` is a leftover empty folder, not a live route)
- Custom domain connection (user's own domain)
- A/B testing: Variant A/B with results tracking
- SEO settings per page (meta title, description, social preview image)
- Ad pixel field (Facebook/Google, stores the ID, renders the script tag)
- QR code generator for any published page
- Embeddable widget (booking or form) for external sites

### 2.2 CRM / Lead Pipeline
- Kanban board view and list view of leads
- Default pipeline stages: New, Contacted, Booked, Won, Lost (editable by user)
- Custom fields (text, number, dropdown types) per lead
- Tags (colored, multi-select) per lead
- Notes and activity timeline per lead (manual notes + system-logged events)
- Saved/filtered views
- CSV import (with column mapping) and CSV export
- Duplicate detection (by email match) with a merge flow

### 2.3 Booking / Scheduling
- Google Calendar OAuth sync (read availability, write bookings to avoid double-booking)
- Public booking page per user (`app.leadreev.com/book/[username]` or similar — public route, no login to view/book)
- Day, Week, Month calendar views in the dashboard
- Round-robin booking across team members
- Buffer time between meetings, max bookings per day
- Timezone auto-detection on the public booking page
- Waitlist when a slot is full
- Recurring bookings

### 2.4 Automations
- Trigger → Condition → Action model
- Three creation entry points: Describe it (routes to AI assistant), Build your own (visual canvas), From template
- Triggers: form submitted, lead stage changed, tag added, booking created/cancelled/completed, scheduled time, webhook received
- Actions: create/update contact, move pipeline stage, add tag, send internal notification, create task, outgoing webhook, wait/delay
- Automation list view with status (Running, Stopped, Draft) and run history
- Health view: total runs, success rate, failed runs with reason shown

### 2.5 AI Assistant
- Single text input on `app.leadreev.com`: user describes what they want done
- AI maps the request to one of a fixed set of existing app functions (e.g. `setAvailability()`, `createDraftWebsite()`, `addLead()`, `createAutomation()`) and executes it
- Action history log showing past requests, what was executed, and outcome

### 2.6 Templates
- Leadreev's own pre-built website templates and automation templates
- Browsable grid with category filters and search
- "Use template" clones it into the user's account

### 2.7 Onboarding
- Dedicated "Getting started" checklist: connect calendar, publish first website, add first lead, set availability
- Shown as its own sidebar item with a progress indicator
- Disappears from the sidebar once all steps are complete

### 2.8 Analytics
- System-wide dashboard: total leads, websites, bookings, conversion rate
- Per-website breakdown: views, conversion rate, drop-off by step
- Per-automation breakdown: total runs, success rate

## 3. Pricing

One flat plan — no tiers, no trial, no annual discount. See `app/(marketing)/pricing/content.ts` for the exact copy shown on `leadreev.com/pricing` (and `app.leadreev.com/pricing`, same content).

| Plan | Price | Includes |
|---|---|---|
| The Lead Reev System | $167/mo, $0 setup fee | Website (up to 5 pages, hosting, local SEO, weekly blog post, unlimited updates), 24/7 AI chatbot, missed-call text-back, online booking, instant lead alerts, up to 500 texts/mo, review requests + monitoring, CRM, up to 3 custom automations, monthly newsletter, old-customer revival campaign, monthly lead report, done-for-you setup, 24-hour support reply |

30-day money-back guarantee. Price locked for life once a customer signs on.

**Checkout is not self-serve.** There's no in-app "upgrade" flow or pricing-page checkout button tied to Paddle.js. Once a customer's site is ready, staff send them a payment link by email from `admin.leadreev.com` (Paddle-generated); Paddle's webhook then mirrors the resulting subscription the same way it always has (see `api/src/routes/billing.ts`). The "send payment request" admin flow itself is not yet built — see task.md.

Internally, `api/src/services/billing.ts` still models this as a `Plan` type (`free` | `standard`) so the existing per-resource limit checks (websites, leads, event types, AI actions) keep working — `free` is the pre-payment state for an org that exists but hasn't had a payment request sent yet, `standard` is the one paid plan.

## 4. Domains and access

| Subdomain | Purpose | Login required |
|---|---|---|
| `leadreev.com` | Public marketing/landing page | No |
| `app.leadreev.com` | Main dashboard — CRM, website builder, bookings, automations, AI assistant, settings | Yes |
| `admin.leadreev.com` | Internal admin panel (staff use only) | Yes, staff role required |
| `mail.leadreev.com` | Email-sending subdomain, not user-facing | N/A |
| `leadreev.site/[slug]` | Published website pages | No — public by design |
| Custom domain | User's own domain pointed at a published website | No — public |

`leadreev.com` is already registered and sits in the Cloudflare account. `leadreev.site` is planned but not yet purchased.

## 5. Payments

- Paddle as Merchant of Record for subscription billing. Not self-serve — see section 3: staff trigger a payment request by email from `admin.leadreev.com` once a customer's site is ready, rather than the customer checking out on a pricing page.
- Polar integration code still exists (`createPolarCheckout`) but isn't wired into any UI or used by the current flow — left in place, not relied on.
- Every feature must stay within Polar's and Paddle's acceptable-use policies — see section 8

## 6. Email

- Transactional email via Resend
- Sent via `mail.leadreev.com` subdomain with SPF/DKIM/DMARC configured, keeping sending reputation isolated from the main domain

## 7. Success criteria for v1 launch

- A new customer goes through onboarding (lead captured from `leadreev.com` → sales call), gets their site built in the dashboard, has it published, captures a real lead into the CRM, and gets that lead booked onto their calendar — end to end
- Automations can be created via the visual builder and run reliably
- Staff can send a $167/mo Paddle payment request by email from `admin.leadreev.com` and the resulting subscription is correctly mirrored via webhook

## 8. Design coverage status

Designed (as of the current Claude Design artifact): Dashboard, CRM/Leads (board and list views, detail panel, tags, activity timeline), Website builder/editor (with variants, SEO tab, tracking tab), Bookings (Day/Week/Month views, public booking page), Automations (analytics, list, new-automation flow, visual builder), Templates library, AI Assistant page, Onboarding checklist, Settings (standalone page with its own sub-navigation), Analytics.

**Not yet designed — needed before the corresponding build phase (see task.md for exactly where each blocks):**
- Sign-up and log-in screens
- `admin.leadreev.com` — no admin panel design exists yet at all
- Public `leadreev.com` marketing/landing page
- Plan-selection and checkout screen for billing

## 9. Payment processor compliance

Leadreev uses Polar and Paddle as Merchant of Record. Every feature must be checked against their current acceptable-use policies before being built:
- No feature may enable bulk or automated outbound messaging (email, SMS, or otherwise) to third parties who have not initiated contact.
- Automations and the AI assistant may only trigger one-to-one, event-tied transactional messages (e.g. a booking confirmation sent because a booking was just made), never list-based or campaign-style sends.
- Any new billing-related feature (invoicing, deposits, subscriptions, payment plans) must be verified against Polar's and Paddle's current terms before implementation, since these policies can change.
- No payment-splitting or payout functionality to third parties may run through Polar or Paddle — those are Merchant of Record for Leadreev's own billing only.
