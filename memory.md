# Leadreev — Project Context

## What this is

Leadreev is an all-in-one SaaS combining a drag-and-drop funnel/website builder, a CRM, and a booking/scheduling system, positioned as a lighter, more affordable alternative to GoHighLevel. Broad/general market, not niche-specific.

## Stack

Next.js (frontend), Hono (backend), Cloudflare D1 (database), Cloudflare Workers/Pages (hosting), Cloudflare Queues (automation processing), Polar + Paddle (payments), Resend (transactional email).

## Naming and domains

- Product name: Leadreev
- `leadreev.com` — public landing page, already registered and active in the Cloudflare account
- `app.leadreev.com` — main dashboard, login required
- `admin.leadreev.com` — internal admin panel, login + staff role required
- `mail.leadreev.com` — email-sending subdomain (Resend), not user-facing
- `leadreev.site/[slug]` — published funnel pages, public, not yet purchased
- Custom domains (paid tier) — user's own domain, public

## Payments and compliance

Polar and Paddle, both, as Merchant of Record for subscription billing. Every feature must stay within their acceptable-use policies — no bulk/automated outbound messaging, only one-to-one transactional messages tied to an event the user triggered.

## Current build status

No backend code written yet. UI/design mockups exist (Claude Design artifact) covering: Dashboard, CRM/Leads, Funnel builder, Bookings, Automations, Templates, AI Assistant, Onboarding, Settings, Analytics. Design system: Cal.com-inspired (see `design.md`).

## Next milestone

Complete Cloudflare infrastructure setup (D1, Queues, subdomain DNS, `leadreev.site` purchase), then ship the core loop end to end — publish a funnel, capture a lead, book a call — then get it in front of real users.
