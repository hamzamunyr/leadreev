import { appOrigin } from "../deployment";
import { Hono } from "hono";
import * as reviews from "../services/reviews";
import { escapeHtml, sendTransactionalEmail } from "../services/email";
import { sendSms } from "../services/sms";
import type { Env } from "../env";

export const reviewRoutes = new Hono<{ Bindings: Env }>();

reviewRoutes.get("/reviews", async (c) => {
  const session = c.get("session");
  const { rating, from, to } = c.req.query();
  return c.json(await reviews.listReviews(c.env.DB, session.organizationId, { rating, from, to }));
});

reviewRoutes.get("/reviews/stats", async (c) => {
  const session = c.get("session");
  return c.json(await reviews.getReviewStats(c.env.DB, session.organizationId));
});

reviewRoutes.get("/reviews/settings", async (c) => {
  const session = c.get("session");
  return c.json({ googleReviewUrl: await reviews.getGoogleReviewUrl(c.env.DB, session.organizationId) });
});

reviewRoutes.patch("/reviews/settings", async (c) => {
  const session = c.get("session");
  const body = await c.req.json<{ googleReviewUrl?: string }>();
  const url = body.googleReviewUrl?.trim() || null;
  if (url && !/^https:\/\//.test(url)) return c.json({ error: "Google review link must start with https://" }, 400);
  await reviews.setGoogleReviewUrl(c.env.DB, session.organizationId, url);
  return c.json({ ok: true });
});

reviewRoutes.post("/reviews/request", async (c) => {
  const session = c.get("session");
  const body = await c.req.json<{ contactId?: string; channel?: "sms" | "email" }>();
  if (!body.contactId || !body.channel) return c.json({ error: "contactId and channel are required" }, 400);
  try {
    const { token, contact } = await reviews.createReviewRequest(c.env.DB, session.organizationId, { contactId: body.contactId, channel: body.channel });
    const link = `${appOrigin(c.req.url)}/r/${token}`;
    if (body.channel === "sms") {
      await sendSms(c.env, { to: contact.phone!, body: `Hi ${contact.name}, thanks for choosing us! Mind leaving us a quick review? ${link}` });
    } else {
      await sendTransactionalEmail(c.env.RESEND_API_KEY, {
        to: contact.email!,
        subject: "How did we do?",
        html: `<p>Hi ${escapeHtml(contact.name)}, thanks for choosing us. Mind leaving us a quick review?</p><p><a href="${link}">${link}</a></p>`,
      });
    }
    return c.json({ ok: true }, 201);
  } catch (err) {
    return c.json({ error: (err as Error).message }, 400);
  }
});

// Public — no auth. Mounted separately in index.ts. The customer never sees app.leadreev.com
// chrome here, just the star picker at /r/:token.
export const publicReviewRoutes = new Hono<{ Bindings: Env }>();

publicReviewRoutes.get("/review/:token", async (c) => {
  const req = await reviews.getReviewRequestByToken(c.env.DB, c.req.param("token"));
  if (!req) return c.json({ error: "not found" }, 404);
  return c.json({ businessName: req.business_name, alreadyRated: req.status === "rated" });
});

publicReviewRoutes.post("/review/:token", async (c) => {
  const body = await c.req.json<{ rating?: number; feedback?: string }>();
  if (!body.rating) return c.json({ error: "rating is required" }, 400);
  try {
    return c.json(await reviews.submitReview(c.env.DB, c.req.param("token"), { rating: body.rating, feedback: body.feedback }));
  } catch (err) {
    return c.json({ error: (err as Error).message }, 400);
  }
});
