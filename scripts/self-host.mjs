#!/usr/bin/env node
// Deploys your own copy of Leadreev to your Cloudflare account (the Free plan is enough to start).
// Usage: node scripts/self-host.mjs          create what is missing, migrate and deploy
//        node scripts/self-host.mjs --build  build only, no Cloudflare account needed
// Safe to run again: it reuses the existing database and queue, and applies only new migrations.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const api = join(root, "api");
const app = join(root, "app");
const DB = "leadreev-selfhost-db";
const QUEUE = "leadreev-selfhost-automation-queue";
const buildOnly = process.argv.includes("--build");

function run(cwd, args, { capture = false, allowFail = false, env = {} } = {}) {
  const res = spawnSync("npx", args, {
    cwd,
    encoding: "utf8",
    shell: process.platform === "win32",
    stdio: capture ? ["inherit", "pipe", "pipe"] : "inherit",
    env: { ...process.env, ...env },
  });
  if (res.error) throw res.error;
  if (res.status !== 0 && !allowFail) {
    if (capture) console.error(res.stdout, res.stderr);
    console.error(`\nStopped: npx ${args.join(" ")} failed. Fix the problem above and run this script again.`);
    process.exit(1);
  }
  return res;
}
const step = (text) => console.log(`\n> ${text}`);

if (Number(process.versions.node.split(".")[0]) < 22) {
  console.error("Node.js 22 or newer is required.");
  process.exit(1);
}
for (const dir of [api, app]) {
  if (!existsSync(join(dir, "node_modules"))) {
    console.error("Install the packages first:\n  npm --prefix api ci\n  npm --prefix app ci");
    process.exit(1);
  }
}

if (!buildOnly) {
  step("Checking your Cloudflare login");
  if (run(api, ["wrangler", "whoami"], { capture: true, allowFail: true }).stdout.includes("not authenticated")) {
    run(api, ["wrangler", "login"]);
  }

  step("Preparing the database");
  const findDb = () => {
    const out = run(api, ["wrangler", "d1", "list", "--json"], { capture: true }).stdout;
    return JSON.parse(out.slice(out.indexOf("["))).find((d) => d.name === DB)?.uuid;
  };
  let id = findDb();
  if (!id) {
    run(api, ["wrangler", "d1", "create", DB], { capture: true });
    id = findDb();
  }
  if (!id) {
    console.error(`Could not find the ${DB} database after creating it.`);
    process.exit(1);
  }
  const template = readFileSync(join(api, "wrangler.selfhost.jsonc"), "utf8");
  writeFileSync(join(api, "wrangler.selfhost.local.jsonc"), template.replace("YOUR_DATABASE_ID", id));

  step("Preparing the queue");
  const queue = run(api, ["wrangler", "queues", "create", QUEUE], { capture: true, allowFail: true });
  if (queue.status !== 0 && !/already (exists|taken)/i.test(queue.stdout + queue.stderr)) {
    console.error(queue.stdout, queue.stderr);
    process.exit(1);
  }

  step("Applying database migrations");
  run(api, ["wrangler", "d1", "migrations", "apply", DB, "--remote", "-c", "wrangler.selfhost.local.jsonc"]);

  step("Deploying the API");
  run(api, ["wrangler", "deploy", "-c", "wrangler.selfhost.local.jsonc"]);
}

step("Building the app");
// Analytics IDs are blanked so a copy never reports to someone else's accounts.
run(app, ["opennextjs-cloudflare", "build", "-c", "wrangler.selfhost.jsonc"], {
  env: {
    NEXT_PUBLIC_SELF_HOSTED: "1",
    NEXT_PUBLIC_API_BASE: "/backend",
    NEXT_PUBLIC_GA_ID: "",
    NEXT_PUBLIC_CLARITY_ID: "",
    NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN: "",
  },
});

if (!buildOnly) {
  step("Deploying the app");
  run(app, ["opennextjs-cloudflare", "deploy", "-c", "wrangler.selfhost.jsonc"]);
  console.log(`
Done. Open the workers.dev address printed above and create your account.

No email provider yet? Verification codes are written to the API logs. Watch them with:
  cd api && npx wrangler tail leadreev-selfhost-api
`);
}
