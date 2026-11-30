# Leadreev

<p align="center">
  <strong>Find and manage leads, and build a stronger online presence.</strong><br>
  Leadreev brings small-business tools together in one platform, with a customer dashboard,
  supporting API, staff admin, and public marketing site.
</p>

## Overview

Leadreev combines lead management and website tools for small businesses. Its dashboard and API
support customer workflows, with staff tools and a public site completing the platform.

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#project-at-a-glance">Project map</a> ·
  <a href="#local-development-and-checks">Development</a> ·
  <a href="#deployment">Deployment</a> ·
  <a href="#contributing">Contributing</a>
</p>

---

## Project at a glance

| Path | Purpose |
| --- | --- |
| `app/` | Next.js dashboard and public customer-facing pages, built for Cloudflare with OpenNext |
| `api/` | Hono API, D1 migrations, and local end-to-end test |
| `admin/` | Staff admin Cloudflare Worker and its Node-based flow tests |
| `site/` | Static marketing site content, build script, and Cloudflare Worker |
| `architecture.md` | System architecture and infrastructure notes |
| `prd.md` | Product requirements and current product direction |
| `task.md` | Original phased build checklist; not a current completion tracker |

## Quick start

Get the dashboard and API running locally. No production access is needed.

```sh
git clone https://github.com/hamzamunyr/leadreev.git
cd leadreev
npm --prefix api ci
npm --prefix app ci
cp api/.dev.vars.example api/.dev.vars
npm --prefix api run db:migrate:local
npm --prefix api run dev      # API on http://localhost:8787
npm --prefix app run dev      # in a second terminal: app on http://localhost:3000
```

Open http://localhost:3000/signup. The verification code is printed in the API terminal.
Everything runs against a local database, so you can change anything safely.

## Prerequisites

- Node.js 22 or newer. The admin local preview uses the built-in `node:sqlite` module.
- npm for the `app/` and `api/` packages.
- Wrangler, installed through the package dependencies or available on `PATH`, for Cloudflare
  development and deployment commands.

Install dependencies separately in each package that has a `package.json`:

```sh
npm --prefix app ci
npm --prefix api ci
```

The admin and site directories do not currently define npm packages.

## Local development and checks

Run commands from the indicated directory:

| Directory | Command | Purpose |
| --- | --- | --- |
| `app/` | `npm run dev` | Start the Next.js development server |
| `app/` | `npm run lint` | Run ESLint |
| `app/` | `npm run build` | Build the Next.js app |
| `app/` | `npm run cf:build` | Build the app for Cloudflare |
| `api/` | `npm run dev` | Start the API with Wrangler |
| `api/` | `npm run typecheck` | Type-check the API |
| `api/` | `npm run db:migrate:local` | Apply API migrations to local D1 |

Additional workflows:

- Admin tests: `node --test admin/test/flow.test.mjs` from the repository root.
- Admin preview with in-memory sample data: `node admin/test/serve.mjs`; see `admin/README.md`.
- API end-to-end test prerequisites and steps: see `api/README.md`.
- Rebuild the static marketing site: `node site/build-home.mjs` from the repository root. This
  writes generated files under `site/public/`; review the resulting diff before committing.

## Deployment

Deploys happen automatically from `main` (see Contributing). The commands below are for manual deploys.

The app and API have package scripts for Cloudflare deployment. Deployment changes live services:
confirm the active Cloudflare account, configuration, and target before running deploy commands.
See the package-specific READMEs for details.

## Contributing

1. Create a branch from `main` (or fork the repository if you don't have write access).
2. Make your change and run the checks above.
3. Push and open a pull request into `main`.

**Merging or pushing to `main` goes live automatically.** GitHub Actions
(`.github/workflows/deploy.yml`) runs the type checks and tests, and if they pass deploys the API,
admin panel, website and app. Follow progress in the repository's **Actions** tab. A pull request
runs the checks without deploying.

Database migrations are not applied automatically. If your change adds one, ask the maintainer to
run it **before** you push to `main`.

Keep changes scoped, preserve unrelated worktree edits, and run the narrowest relevant check before
committing. Do not commit credentials or local `.dev.vars` files. For documentation-only changes,
verify commands and paths against the package configuration and source.
