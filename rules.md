# Leadreev — Rules for Development

## AI assistant

The AI assistant only calls existing, predefined functions. It does not generate new code, new page content, or novel automation logic. If a user request doesn't map to a function in the fixed tool list, the AI should say it can't do that.

## Design system

Use the existing `DESIGN.md` file (Cal.com-inspired design system) as the exact source of truth for colors, typography, spacing, and component specs. Reference this file directly for every screen.

## Multi-tenancy

Every database query touching org-owned data (contacts, funnels, bookings, automations, etc.) must be scoped by `organization_id`. This must be enforced from the first schema migration.

## Authentication

- `app.leadreev.com` (dashboard) and `admin.leadreev.com` (internal admin) must both require a valid login session on every route — no exceptions, no unauthenticated fallback views.
- `admin.leadreev.com` additionally requires a staff/internal role check, not just any authenticated user.
- `leadreev.com` (marketing) and `leadreev.site/[slug]` (published funnel pages, including custom domains) are intentionally public and must never require login.
- Public booking pages (linked from `app.leadreev.com`) must also remain accessible without login — only the account owner needs to authenticate, not the person booking a meeting.

## Code conventions

- TypeScript throughout, strict mode on.
- Hono route handlers should be thin — business logic lives in a service layer that both the API routes and the AI assistant's function-calling layer call into (avoid duplicating logic between the UI path and the AI path for the same action).
- D1 schema changes go through migrations, not manual edits.
- Cloudflare Queue consumers must be written to be idempotent where possible, since Queues delivery is at-least-once, not exactly-once.

## Payments and compliance

- Polar and Paddle are for Leadreev's own subscription billing only.
- Every feature must be checked against Polar's and Paddle's current acceptable-use policies before being built. In particular: no bulk or automated outbound messaging to third parties, no list-based or campaign-style sends, only one-to-one transactional messages tied to an event the user just triggered.
- Check any new billing-adjacent feature (invoicing, deposits, subscriptions, payment plans) against both processors' current terms before implementation — these policies can change.
- No payment-splitting or third-party payout functionality may run through Polar or Paddle.

## Infrastructure

- `leadreev.com` is already an active zone in the project's Cloudflare account — do not attempt to register or re-add it.
- `leadreev.site` is not yet purchased — funnel-publishing features that depend on it cannot go live in production until it's added as a zone.
- `mail.leadreev.com` DNS records (SPF/DKIM/DMARC) come from Resend's dashboard once the sending domain is added there — do not fabricate these values.
