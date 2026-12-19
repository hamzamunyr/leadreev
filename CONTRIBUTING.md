# Contributing to Leadreev

Thanks for helping. Small, focused pull requests are the easiest to review.

## Before you start

- For a bug, open an issue with steps to reproduce it.
- For a larger feature, open an issue first so we can agree on the approach.
- For a security problem, follow [SECURITY.md](SECURITY.md) instead of opening an issue.

## Set up

Follow [Run it locally](README.md#run-it-locally). You need Node.js 22 or newer.

## Make a change

1. Fork the repository and create a branch from `main`.
2. Read [rules.md](rules.md). The important one: every query on workspace data must be limited by
   `organization_id`.
3. Reuse the shared components listed in [app/CLAUDE.md](app/CLAUDE.md).
4. Put database changes in a new file in `api/src/db/migrations/`. Never edit an existing migration.
5. Run the checks, then open a pull request into `main`.

| Check | Command |
| --- | --- |
| API types | `npm --prefix api run typecheck` |
| App types | `cd app && npx next typegen && npx tsc --noEmit` |
| App lint | `npm --prefix app run lint` |
| Admin and site tests | `node --test admin/test/flow.test.mjs site/test/blog.test.mjs` |
| API end-to-end test | See [api/README.md](api/README.md#end-to-end-test) |
| Self-hosted build | `node scripts/self-host.mjs --build` |

The marketing site is generated. Edit `site/content/`, then run `node site/build-home.mjs`.

## For maintainers

**Merging to `main` deploys leadreev.com** after the checks pass. Migrations are not applied
automatically, so run them before you merge. Forks run the checks but never deploy.

## License

By contributing, you agree that your work is licensed under [AGPL-3.0](LICENSE). Only submit work you
have the right to share.
