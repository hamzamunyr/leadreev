# Leadreev: open source CRM, website builder and booking app

<p>
  <a href="LICENSE"><img alt="License: AGPL v3" src="https://img.shields.io/badge/license-AGPL--3.0-blue"></a>
  <a href="https://github.com/hamzamunyr/leadreev/actions/workflows/deploy.yml"><img alt="Checks" src="https://github.com/hamzamunyr/leadreev/actions/workflows/deploy.yml/badge.svg"></a>
  <a href="docs/self-hosting.md"><img alt="Runs on Cloudflare Workers" src="https://img.shields.io/badge/runs%20on-Cloudflare%20Workers-f38020"></a>
</p>

Leadreev is a self-hosted alternative to GoHighLevel for small businesses. It puts a lead CRM, a
website builder, online booking, forms, automations and review requests in one app. It runs on
Cloudflare Workers and D1, so you can start on Cloudflare's Free plan with no server to manage.

![Leadreev CRM board with leads grouped by pipeline stage](docs/images/crm.png)

[Host it free](#host-it-free-on-cloudflare) · [Features](#features) · [Run it locally](#run-it-locally) · [Configuration](docs/configuration.md) · [Contributing](CONTRIBUTING.md)

## Features

- **CRM and sales pipeline:** board and list views, custom fields, tags, notes, CSV import and export, and duplicate merging.
- **Website builder:** multi-page sites from a template or an AI prompt, edited in the browser.
- **Online booking:** public booking pages, availability, round-robin hosts and Google Calendar sync.
- **Forms:** shareable and embeddable forms that create leads.
- **Automations:** react to new leads, form submissions and bookings, processed through a queue.
- **Reviews:** ask customers for a review by email or SMS.
- **AI assistant:** plain-language requests that call the app's own actions.

Self-hosted copies have no plan limits. AI, email, SMS and calendar sync need your own API keys. See
[configuration](docs/configuration.md).

![Leadreev dashboard showing total leads and recent activity](docs/images/dashboard.png)

## Host it free on Cloudflare

You need [Node.js 22+](https://nodejs.org), Git and a free
[Cloudflare account](https://dash.cloudflare.com/sign-up). You do not need a domain.

```sh
git clone https://github.com/hamzamunyr/leadreev.git
cd leadreev
npm --prefix api ci
npm --prefix app ci
node scripts/self-host.mjs
```

The script signs you in to Cloudflare, creates the database and queue, applies the migrations and
deploys. It prints your `workers.dev` address at the end.

| Cloudflare service | Used for | Free plan allowance |
| --- | --- | --- |
| Workers | App and API | 100,000 requests a day, 10 ms CPU time per request |
| D1 | Database | 5 million rows read and 100,000 rows written a day, 5 GB storage |
| Queues | Automations | 10,000 operations a day |

The CPU limit is the one to watch: password hashing and page rendering can go over 10 ms.
Cloudflare tolerates occasional overruns, but a busy copy may need the Workers Paid plan (from $5 a month).
Allowances were checked in December 2026. Check [Cloudflare's pricing](https://developers.cloudflare.com/workers/platform/pricing/)
for current numbers.

Read the [self-hosting guide](docs/self-hosting.md) for email setup, custom domains, updates and backups.

## Run it locally

No Cloudflare account is needed.

```sh
cp api/.dev.vars.example api/.dev.vars
npm --prefix api run db:migrate:local

npm --prefix api run dev   # terminal 1: API on http://localhost:8787
npm --prefix app run dev   # terminal 2: app on http://localhost:3000
```

Open http://localhost:3000/signup. The verification code is printed in the API terminal.

## Tech stack

| Part | Built with | Folder |
| --- | --- | --- |
| Dashboard and public pages | Next.js, React, Tailwind CSS, OpenNext | [`app/`](app) |
| API | Hono, TypeScript, Cloudflare D1, Queues | [`api/`](api) |
| Staff admin for leadreev.com | Cloudflare Worker | [`admin/`](admin) |
| Marketing site for leadreev.com | Static HTML, Cloudflare Worker | [`site/`](site) |

A self-hosted copy uses only `app/` and `api/`. More detail is in [architecture.md](architecture.md).

## FAQ

### Is Leadreev really free to self-host?

The software is free. Cloudflare's Free plan is enough to try it and for light use. Optional services
such as Resend, Twilio and AI providers have their own pricing.

### Do I need a domain or a server?

No. Your copy gets a free `workers.dev` address, and Cloudflare runs it. You can add a domain later.

### How is it different from GoHighLevel?

You own the code and the data. Leadreev covers CRM, websites, booking, forms, automations and reviews.
It does not do bulk email, bulk SMS or cold outreach.

### Can I use it for client work?

Yes. If you change the code and let other people use your version over a network, the AGPL requires you
to offer them your source code.

## Contributing

Bug reports, ideas and pull requests are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md) and the
[code of conduct](CODE_OF_CONDUCT.md). Report security problems privately, as described in
[SECURITY.md](SECURITY.md).

## Maintainer

Leadreev is maintained by [Hamza Munir](https://github.com/hamzamunyr), a GTM engineer at
[The Pixel Serve](https://thepixelserve.com), which builds outbound lead generation systems for marketing agencies.

## License

[AGPL-3.0](LICENSE). Some bundled material has its own terms, listed in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
