# Leadreev — Build Plan

This is the original phased build plan, not a live implementation-status tracker. The repository
now contains app, API, admin, and marketing-site code; verify the current source and deployment
configuration before treating any unchecked item below as outstanding. No launch date is recorded
here. The phases remain a planning aid, not an authoritative release checklist.

## Phase 0 — Foundation and Cloudflare setup

Infrastructure (run manually, see architecture.md section 2 for exact commands):
- [ ] Install and authenticate `wrangler` CLI to the Cloudflare account that owns `leadreev.com`
- [ ] Create the D1 database (`wrangler d1 create leadreev-db`)
- [ ] Create the Cloudflare Queue (`wrangler queues create leadreev-automation-queue`)
- [ ] Create Pages projects for `app` and `admin` builds
- [ ] Add DNS records for `app.leadreev.com` and `admin.leadreev.com`, point them at their respective Pages/Workers deployments
- [ ] Add `mail.leadreev.com` as a sending domain in Resend, copy the provided SPF/DKIM/DMARC records into Cloudflare DNS (unproxied)
- [ ] Purchase `leadreev.site` and add it as a new zone in the same Cloudflare account (blocks funnel publishing until done)

App code:
- [ ] Set up Next.js frontend project, deploy skeleton to `app.leadreev.com` via Cloudflare Pages
- [ ] Set up Hono backend project, deploy skeleton to Cloudflare Workers
- [ ] Write initial D1 migration for `organizations` and `users` tables
- [ ] **⚠ Design needed:** sign-up and log-in screens are not yet designed. Design these before or alongside building this step.
- [ ] Basic auth (sign up, log in, session handling) enforced on every `app.leadreev.com` route
- [ ] Multi-tenant scaffolding: every table from this point on includes `organization_id`
- [ ] **⚠ Design needed:** `admin.leadreev.com` has no design at all yet, only the main dashboard has been designed. Design the admin panel before building it, even a minimal one.
- [ ] Skeleton `admin.leadreev.com` app with staff-only auth check

## Phase 1 — CRM core
- [ ] `contacts`, `pipeline_stages` tables
- [ ] Kanban board view + list view
- [ ] Add/edit contact, custom fields, tags
- [ ] Notes and activity timeline per contact
- [ ] CSV import/export
- [ ] Duplicate detection + merge

## Phase 2 — Funnel builder
- [ ] `funnels`, `funnel_pages` tables
- [ ] Drag-and-drop editor: text, image, form, button blocks (add popup/countdown later)
- [ ] Publish flow — pages go live under `leadreev.site/[slug]` (requires the zone to already be set up in Phase 0)
- [ ] Form submission wired to create a CRM contact
- [ ] Custom domain connection flow (DNS instructions + certificate issuance)

## Phase 3 — Booking
- [ ] `bookings`, `calendars`/availability tables
- [ ] Google Calendar OAuth integration
- [ ] Public booking page (no login required to view/book)
- [ ] Day/Week/Month views in dashboard
- [ ] Booking creation updates CRM (new booking = activity on the contact)

## Phase 4 — Automation engine
- [ ] Wire event triggers to push messages onto `leadreev-automation-queue`
- [ ] `automations`, `automation_runs` tables
- [ ] Visual builder (trigger → condition → action)
- [ ] Core triggers: form submitted, booking created, pipeline stage changed
- [ ] Core actions: move stage, add tag, create task, webhook
- [ ] Run history and status view

## Phase 5 — AI assistant
- [ ] Define the fixed function/tool list (start small: setAvailability, createDraftFunnel, addLead, createAutomation)
- [ ] Wire the AI's function calls into the same service layer used by the regular UI
- [ ] AI action log
- [ ] Dashboard entry point (text input + history) on `app.leadreev.com`

## Phase 6 — Templates
- [ ] Build a small initial set of Leadreev-owned funnel templates and automation templates
- [ ] Template browsing grid, "Use template" clone flow

## Phase 7 — Billing
- [ ] **⚠ Design needed:** no plan-selection or checkout screen has been designed yet. Design the pricing/plan page and checkout flow before building this phase.
- [ ] Integrate Polar and/or Paddle checkout on `app.leadreev.com`
- [ ] Enforce plan limits (funnel count, lead count, automation runs, AI actions) per tier
- [ ] Free tier usage caps enforced server-side
- [ ] Verify every billing feature against current Polar/Paddle acceptable-use policies before shipping

## Phase 8 — Polish and launch readiness
- [ ] **⚠ Design needed:** the public `leadreev.com` marketing/landing page has no design yet, only post-login dashboard screens exist. Design this before launch — it's the first thing any prospective user sees.
- [ ] Empty states for every screen (new user with zero data)
- [ ] Error/failure states beyond the AI assistant flow
- [ ] Mobile-responsive pass on core screens (dashboard, CRM, bookings at minimum)
- [ ] In-app notifications for key events
- [ ] Team invite flow (if multi-seat tier is live)
- [ ] Transactional email via Resend, sent from `mail.leadreev.com` (booking confirmations, automation notifications)
- [ ] Confirm `admin.leadreev.com` access is fully locked to staff accounts before going live

## Phase 9 — Validate
- [ ] Put the working product in front of 5–10 real people
- [ ] Watch what they actually use vs. ignore
