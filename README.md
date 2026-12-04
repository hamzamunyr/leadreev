# Leadreev

<p align="center">
  <strong>A unified platform for small-business lead management and online presence.</strong><br>
  Leadreev brings customer workflows, a Cloudflare-powered API, staff administration, and a public
  marketing website together in one solution.
</p>

## Overview

### Key features

- Manage leads and customer workflows from a Next.js dashboard.
- Serve application functionality through a Hono API backed by Cloudflare D1.
- Support staff operations with a dedicated admin worker.
- Publish a public marketing website for the platform.

### Project highlights

- Cloudflare Workers host the app, API, staff admin, and marketing site.
- Cloudflare D1 stores application data; Cloudflare Queues support automation jobs.
- Local setup and documented checks support development without production access.
- GitHub Actions checks changes before deployment from `main`.

## Table of contents

- [Overview](#overview)
  - [Key features](#key-features)
  - [Project highlights](#project-highlights)
  - [Project at a glance](#project-at-a-glance)
  - [Main objectives](#main-objectives)
  - [Technology stack](#technology-stack)
- [Getting started](#getting-started)
  - [Prerequisites](#prerequisites)
  - [Quick start](#quick-start)
- [Development](#development)
  - [Local development and checks](#local-development-and-checks)
- [Deployment](#deployment)
- [Contributing](#contributing)

---

### Project at a glance

| Path | Purpose |
| --- | --- |
| `app/` | Next.js dashboard and public customer-facing pages, built for Cloudflare with OpenNext |
| `api/` | Hono API, D1 migrations, and local end-to-end test |
| `admin/` | Staff admin Cloudflare Worker and its Node-based flow tests |
| `site/` | Static marketing site content, build script, and Cloudflare Worker |
| `architecture.md` | System architecture and infrastructure notes |
| `prd.md` | Product requirements and current product direction |
| `task.md` | Original phased build checklist; not a current completion tracker |

### Main objectives

- Centralize lead discovery and customer workflows for small businesses.
- Provide staff with a clear administration tool for daily operations.
- Maintain a consistent public website alongside the customer platform.
- Keep the application operational through an API-first, Cloudflare-based architecture.

### Technology stack

| Area | Technology | Purpose |
| --- | --- | --- |
| Customer interface | Next.js | Dashboard and public customer-facing pages |
| Application deployment | OpenNext | Deploy the Next.js application to Cloudflare Workers |
| API | Hono | Cloudflare Workers API |
| Database | Cloudflare D1 | Data storage and local migrations |
| Staff tooling | JavaScript Cloudflare Worker | Staff administration |
| Public website | Static HTML and assets | Marketing site served by a Cloudflare Worker |
| Development and deployment | Wrangler | Local development and Cloudflare operations |
| Local runtime | Node.js 22+ | Project tooling and the admin local preview |

## Getting started

### Prerequisites

- Node.js 22 or newer. The admin local preview uses the built-in `node:sqlite` module.
- npm for the `app/` and `api/` packages.
- Wrangler, installed through package dependencies or available on `PATH`, for Cloudflare
  development and deployment commands.

### Install dependencies

Install the app and API dependencies from the repository root:

```sh
npm --prefix app ci
npm --prefix api ci
```

The `admin/` and `site/` directories do not currently define npm packages.

### Quick start

From a terminal, clone the repository and enter its directory:

```sh
git clone https://github.com/hamzamunyr/leadreev.git
cd leadreev
```

Install dependencies, create local API settings, and initialize the local database:

```sh
npm --prefix api ci
npm --prefix app ci
cp api/.dev.vars.example api/.dev.vars
npm --prefix api run db:migrate:local
```

Start the services in separate terminals from the repository root. Start the API first:

```sh
# Terminal 1 — API at http://localhost:8787
npm --prefix api run dev
```

```sh
# Terminal 2 — app at http://localhost:3000
npm --prefix app run dev
```

Open http://localhost:3000/signup to use the app. During local signup, the verification code is
printed in the API terminal. These steps use a local database and do not require production access.

## Development

### Local development and checks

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

Deployments run automatically from `main` (see [Contributing](#contributing)). For manual deploys,
use the app and API package scripts.

Deployments affect live services. Confirm the active Cloudflare account, configuration, and target
before running a deploy command. See the package-specific READMEs for details.

## Contributing

1. Create a branch from `main` (or fork the repository if you don't have write access).
2. Make your change and run the checks above.
3. Push and open a pull request into `main`.

**Merging or pushing to `main` deploys automatically.** GitHub Actions
(`.github/workflows/deploy.yml`) runs type checks and tests, then deploys the API, admin panel,
website, and app if they pass. Track progress in the repository's **Actions** tab. Pull requests
run checks without deploying.

Database migrations are not applied automatically. If your change adds one, ask the maintainer to
run it **before** you push to `main`.

Keep changes scoped, preserve unrelated worktree edits, and run the narrowest relevant check before
committing. Do not commit credentials or local `.dev.vars` files. For documentation-only changes,
verify commands and paths against the package configuration and source.

## Technology stack

| Component | Technology |
| --- | --- |
| Frontend | Next.js, React, TypeScript |
| API | Hono, Cloudflare D1, TypeScript |
| Admin | Cloudflare Workers, Node.js |
| Marketing site | Static HTML/CSS, Cloudflare Workers |
| Deployment | Cloudflare Pages, GitHub Actions |
