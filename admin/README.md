# Leadreev admin worker

The staff admin is a Cloudflare Worker implemented in JavaScript. Wrangler configuration is in
`wrangler.jsonc`; admin-specific D1 migrations are in `migrations/`.

## Flow tests

The tests use Node's built-in test runner and need no package install:

```sh
node --test test/flow.test.mjs
```

Run this command from the `admin/` directory, or use
`node --test admin/test/flow.test.mjs` from the repository root.

## Local UI preview

From the repository root:

```sh
node admin/test/serve.mjs
```

The preview uses in-memory SQLite databases and sample data; it does not connect to deployed
D1. It listens on port `8790`. The sample sign-in password is `preview-password-123`, and the
one-time code is printed in the terminal. Use this preview only for local development and do not
expose it to an untrusted network.

## Worker configuration

`ADMIN_DB` and `MAIN_DB` are D1 bindings configured in `wrangler.jsonc`. The Worker also reads
`ADMIN_EMAILS`, `SESSION_SECRET`, `RESEND_API_KEY`, and Paddle configuration from its environment.
Keep secrets in the Cloudflare secret store or local-only configuration; never put them in
committed source or documentation. The configured admin email allow-list is deployment-specific.
