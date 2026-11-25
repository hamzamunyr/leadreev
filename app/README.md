# Leadreev app

The customer dashboard and public customer-facing pages are built with Next.js and deployed to
Cloudflare Workers using OpenNext.

## Local development

Install dependencies and start the development server:

```sh
npm ci
npm run dev
```

By default, the API client uses `http://localhost:8787`. Set `NEXT_PUBLIC_API_BASE` in the
environment to use a different API URL.

## Checks and builds

```sh
npm run lint
npm run build
npm run cf:build
```

`npm run build` runs the standard Next.js build. `npm run cf:build` creates the Cloudflare
OpenNext output. `npm run cf:deploy` builds and deploys to Cloudflare; verify the active account
and target before running it.

## Client-side configuration

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_API_BASE` | API base URL; defaults to `http://localhost:8787` |
| `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN` | Optional PostHog project token |
| `NEXT_PUBLIC_POSTHOG_HOST` | PostHog host used when analytics is enabled |

Only public client configuration belongs in `NEXT_PUBLIC_*` variables. Never put secrets in
client-side environment variables.
