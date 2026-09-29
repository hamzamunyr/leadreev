# Leadreev — Product Requirements Document

## 1. What this product is

Leadreev is an all-in-one SaaS combining a drag-and-drop website/funnel builder, a CRM, and a booking/scheduling system. It is positioned as a lighter, more affordable alternative to GoHighLevel, for a broad/general market, not a specific industry.

## 2. Core features

### 2.1 Funnel / Website Builder
- Drag-and-drop editor: text, image, form, button, popup, countdown timer blocks
- Multi-page funnels (e.g. landing → opt-in → booking → thank you)
- Desktop/mobile preview toggle
- Publish to a slug under `leadreev.site` by default (e.g. `leadreev.site/my-webinar`)
- Custom domain connection (user's own domain, paid tier)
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
- AI maps the request to one of a fixed set of existing app functions (e.g. `setAvailability()`, `createDraftFunnel()`, `addLead()`, `createAutomation()`) and executes it
- Action history log showing past requests, what was executed, and outcome

### 2.6 Templates
- Leadreev's own pre-built funnel templates and automation templates
- Browsable grid with category filters and search
- "Use template" clones it into the user's account

### 2.7 Onboarding
- Dedicated "Getting started" checklist: connect calendar, publish first funnel, add first lead, set availability
- Shown as its own sidebar item with a progress indicator
- Disappears from the sidebar once all steps are complete

### 2.8 Analytics
- System-wide dashboard: total leads, funnels, bookings, conversion rate
- Per-funnel breakdown: views, conversion rate, drop-off by step
- Per-automation breakdown: total runs, success rate

## 3. Pricing (initial plan)

| Tier | Price | Includes |
|---|---|---|
| Free | $0/mo | 1 funnel (500 visits/mo cap), 100 leads, 1 booking event type, Leadreev branding, ~10 AI actions/mo |
| Pro | $25/mo (14-day free trial) | Unlimited funnels/leads, custom domain, full booking features, ~1,000 automation runs/mo, ~200 AI actions/mo, no branding |
| Growth | $59/mo (14-day free trial) | Everything in Pro, multiple seats, higher automation/AI limits, priority support |

Annual billing: 20% off (implemented). Trials: 14 days on both paid tiers, requires a payment method upfront (set on the Paddle price's `trial_period`, both monthly and yearly variants).

## 4. Domains and access

| Subdomain | Purpose | Login required |
|---|---|---|
| `leadreev.com` | Public marketing/landing page | No |
| `app.leadreev.com` | Main dashboard — CRM, funnel builder, bookings, automations, AI assistant, settings | Yes |
| `admin.leadreev.com` | Internal admin panel (staff use only) | Yes, staff role required |
| `mail.leadreev.com` | Email-sending subdomain, not user-facing | N/A |
| `leadreev.site/[slug]` | Published funnel pages | No — public by design |
| Custom domain (paid tier) | User's own domain pointed at a published funnel | No — public |

`leadreev.com` is already registered and sits in the Cloudflare account. `leadreev.site` is planned but not yet purchased.

## 5. Payments

- Polar and Paddle, both, as Merchant of Record for subscription billing, integrated on `app.leadreev.com`
- Every feature must stay within Polar's and Paddle's acceptable-use policies — see section 8

## 6. Email

- Transactional email via Resend
- Sent via `mail.leadreev.com` subdomain with SPF/DKIM/DMARC configured, keeping sending reputation isolated from the main domain

## 7. Success criteria for v1 launch

- A new user can sign up on `app.leadreev.com`, publish a funnel to `leadreev.site`, capture a real lead into the CRM, and get that lead booked onto their calendar — end to end
- Automations can be created via the visual builder and run reliably
- Billing works for at least one paid tier through Polar or Paddle

## 8. Design coverage status

Designed (as of the current Claude Design artifact): Dashboard, CRM/Leads (board and list views, detail panel, tags, activity timeline), Funnel builder/editor (with variants, SEO tab, tracking tab), Bookings (Day/Week/Month views, public booking page), Automations (analytics, list, new-automation flow, visual builder), Templates library, AI Assistant page, Onboarding checklist, Settings (standalone page with its own sub-navigation), Analytics.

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
