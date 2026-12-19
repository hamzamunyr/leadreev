# Self-host Leadreev on Cloudflare

This guide deploys your own copy to your own Cloudflare account. It works on the Workers Free plan and
does not need a domain.

## What gets created

| Name in your account | Type | Purpose |
| --- | --- | --- |
| `leadreev-selfhost` | Worker | The app. This is the address you open. |
| `leadreev-selfhost-api` | Worker | The API. It has no public address; only the app can call it. |
| `leadreev-selfhost-db` | D1 database | All your data |
| `leadreev-selfhost-automation-queue` | Queue | Automation jobs |

## 1. Deploy

```sh
git clone https://github.com/hamzamunyr/leadreev.git
cd leadreev
npm --prefix api ci
npm --prefix app ci
node scripts/self-host.mjs
```

A browser window opens so you can sign in to Cloudflare. If your account has never used Workers,
Cloudflare asks you to choose a `workers.dev` name. Building on Windows works best inside WSL.

## 2. Create your account

Open `https://leadreev-selfhost.<your-name>.workers.dev/signup`.

Until you set up email, verification codes are written to the API logs. Before you ask for a code, run:

```sh
cd api
npx wrangler tail leadreev-selfhost-api
```

Only people with access to your Cloudflare account can see these logs, so nobody else can finish
signing up. **Once email works, anyone who finds your address can create their own workspace.** To keep
the copy private, use your own domain and block `/backend/auth/signup/*` with a Cloudflare WAF custom
rule after you have created your account.

## 3. Turn on email (optional)

1. Create a [Resend](https://resend.com) account and verify a domain you own.
2. Save the API key:

   ```sh
   cd api
   npx wrangler secret put RESEND_API_KEY -c wrangler.selfhost.local.jsonc
   ```

3. Add your sender to `vars` in `api/wrangler.selfhost.jsonc`, then run the deploy script again:

   ```jsonc
   "vars": { "SELF_HOSTED": "1", "EMAIL_FROM": "Acme <hello@mail.example.com>" },
   ```

The other optional services are listed in [configuration.md](configuration.md).

## Use your own domain

The domain must be in the same Cloudflare account. Add a route to `app/wrangler.selfhost.jsonc` and run
the deploy script again:

```jsonc
"routes": [{ "pattern": "crm.example.com", "custom_domain": true }]
```

Published websites are served at `/w/<page>` on the same address.

## Update

```sh
git pull
npm --prefix api ci
npm --prefix app ci
node scripts/self-host.mjs
```

The script keeps your data and applies only new migrations. Take a backup first.

## Back up

```sh
cd api
npx wrangler d1 export leadreev-selfhost-db --remote --output backup.sql -c wrangler.selfhost.local.jsonc
```

The file contains customer data and password hashes. Store it safely and never commit it.

## Free plan limits

| Limit | Allowance | What happens above it |
| --- | --- | --- |
| Worker requests | 100,000 a day | Requests fail until midnight UTC |
| CPU time | 10 ms per request | Repeated overruns return error 1102 |
| D1 rows read | 5 million a day | Database queries fail until midnight UTC |
| D1 rows written | 100,000 a day | Database queries fail until midnight UTC |
| D1 storage | 5 GB in total | New data is refused |
| Queue operations | 10,000 a day, about 3 per job | Automation jobs stop for the day |

One dashboard visit uses several requests, because the app and the API each count.

Passwords are hashed with 100,000 rounds of PBKDF2, which takes more than 10 ms of CPU time on a typical
machine. Cloudflare allows occasional overruns. If signing in returns error 1102, move to the Workers
Paid plan. Do not lower the number of rounds: it protects your users' passwords, and existing passwords
would stop working.

## Remove everything

This permanently deletes your data.

```sh
cd api
npx wrangler delete leadreev-selfhost
npx wrangler delete leadreev-selfhost-api
npx wrangler queues delete leadreev-selfhost-automation-queue
npx wrangler d1 delete leadreev-selfhost-db
```

## Not included

- The staff admin in `admin/` and the marketing site in `site/` are built for leadreev.com.
- Paddle billing is off, and there are no plan limits.
