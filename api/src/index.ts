import { Hono } from "hono";
import { cors } from "hono/cors";
import type { MessageBatch } from "@cloudflare/workers-types";
import { auth } from "./routes/auth";
import { crmRoutes } from "./routes/crm";
import { notificationRoutes } from "./routes/notifications";
import { websiteRoutes, publicWebsiteRoutes } from "./routes/websites";
import { bookingRoutes, publicBookingRoutes } from "./routes/booking";
import { automationRoutes } from "./routes/automations";
import { aiRoutes } from "./routes/ai";
import { templateRoutes } from "./routes/templates";
import { formRoutes, publicFormRoutes } from "./routes/forms";
import { publicLocalRoutes } from "./routes/local";
import { billingRoutes, publicBillingRoutes } from "./routes/billing";
import { reviewRoutes, publicReviewRoutes } from "./routes/reviews";
import { requireAuth } from "./middleware/auth";
import { processEvent, type AutomationEvent } from "./services/automations";
import { getOnboardingStatus } from "./services/onboarding";
import { configureDeployment, isOwnOrigin } from "./deployment";
import type { Env } from "./env";

const app = new Hono<{ Bindings: Env }>();

const ALLOWED_ORIGINS = new Set([
  "https://app.leadreev.com",
  "https://leadreev.com", // /pricing, /signup, /login, /welcome now also served here — see wrangler.jsonc
  "https://www.leadreev.com",
  "https://leadreev-app.hamzamunyr.workers.dev", // kept during migration off workers.dev
  "http://localhost:3000",
  "http://127.0.0.1:3000", // some local browser/preview setups load the app via 127.0.0.1 instead of localhost
]);

app.use("*", async (c, next) => {
  configureDeployment(c.env);
  await next();
});

const isAllowedOrigin = (origin: string, requestUrl: string) => ALLOWED_ORIGINS.has(origin) || isOwnOrigin(origin, requestUrl);

const dashboardCors = cors({
  origin: (origin, c) => (isAllowedOrigin(origin, c.req.url) ? origin : null),
  credentials: true,
});
// Public pages (booking, forms, published sites) carry no login, and they are also shown inside a site's
// sandboxed preview frame, whose origin is the string "null". So any origin may read them, without cookies.
const publicCors = cors({ origin: "*" });
app.use("*", (c, next) => (c.req.path.startsWith("/public/") ? publicCors(c, next) : dashboardCors(c, next)));

// Cookies are shared across *.leadreev.com, and customers' published sites live on one of those
// subdomains, so a page there could fire a cookie-carrying POST at this API. Browsers always send
// Origin on such requests: refuse any write from an origin that isn't one of ours. Server-to-server
// calls (Paddle webhooks) send no Origin and are unaffected.
app.use("*", async (c, next) => {
  const origin = c.req.header("Origin");
  if (c.req.method !== "GET" && c.req.method !== "OPTIONS" && !c.req.path.startsWith("/public/") && origin && !isAllowedOrigin(origin, c.req.url)) {
    return c.json({ error: "forbidden origin" }, 403);
  }
  await next();
});

app.route("/auth", auth);

// Public, unauthenticated routes (leadreev.site/[slug] published websites, public booking pages, billing webhooks).
app.route("/public", publicWebsiteRoutes);
app.route("/public", publicBookingRoutes);
app.route("/public", publicFormRoutes);
app.route("/public", publicLocalRoutes);
app.route("/public", publicReviewRoutes);
app.route("/", publicBillingRoutes);

// Every route below this point is a signed-in dashboard route (app.leadreev.com), scoped by
// c.get("session").organizationId — see rules.md multi-tenancy.
app.use("/api/*", requireAuth);

const api = new Hono<{ Bindings: Env }>();
api.route("/", notificationRoutes);
api.route("/", crmRoutes);
api.route("/", websiteRoutes);
api.route("/", bookingRoutes);
api.route("/", automationRoutes);
api.route("/", aiRoutes);
api.route("/", templateRoutes);
api.route("/", formRoutes);
api.route("/", billingRoutes);
api.route("/", reviewRoutes);
app.route("/api", api);

app.get("/api/ping", (c) => c.json({ organizationId: c.get("session").organizationId }));

app.get("/api/onboarding", async (c) => {
  const session = c.get("session");
  return c.json(await getOnboardingStatus(c.env.DB, session.organizationId, session.userId));
});

app.get("/api/dashboard-summary", async (c) => {
  const orgId = c.get("session").organizationId;
  const db = c.env.DB;
  const [leads, websites, totalWebsites, bookings, views] = await Promise.all([
    db.prepare("SELECT COUNT(*) as c FROM contacts WHERE organization_id = ?").bind(orgId).first<{ c: number }>(),
    db.prepare("SELECT COUNT(*) as c FROM websites WHERE organization_id = ? AND status = 'published'").bind(orgId).first<{ c: number }>(),
    db.prepare("SELECT COUNT(*) as c FROM websites WHERE organization_id = ?").bind(orgId).first<{ c: number }>(),
    db.prepare("SELECT COUNT(*) as c FROM bookings WHERE organization_id = ? AND start_at >= ? AND status != 'cancelled'").bind(orgId, Date.now()).first<{ c: number }>(),
    db
      .prepare(
        `SELECT SUM(CASE WHEN event = 'view' THEN 1 ELSE 0 END) as views, SUM(CASE WHEN event = 'form_submit' THEN 1 ELSE 0 END) as submits
         FROM website_page_views WHERE organization_id = ?`
      )
      .bind(orgId)
      .first<{ views: number; submits: number }>(),
  ]);
  const conversionRate = views?.views ? ((views.submits ?? 0) / views.views) * 100 : 0;
  return c.json({
    leads: leads?.c ?? 0,
    activeWebsites: websites?.c ?? 0,
    totalWebsites: totalWebsites?.c ?? 0,
    upcomingBookings: bookings?.c ?? 0,
    conversionRate: conversionRate.toFixed(1),
    views: views?.views ?? 0,
    submits: views?.submits ?? 0,
  });
});

export default {
  fetch: app.fetch,
  async queue(batch: MessageBatch<AutomationEvent>, env: Env) {
    configureDeployment(env);
    for (const message of batch.messages) {
      try {
        await processEvent(env.DB, message.body);
        message.ack();
      } catch {
        message.retry();
      }
    }
  },
};
