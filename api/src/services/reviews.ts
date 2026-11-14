import type { D1Database } from "@cloudflare/workers-types";

export async function getGoogleReviewUrl(db: D1Database, organizationId: string) {
  const row = await db.prepare("SELECT google_review_url FROM organizations WHERE id = ?").bind(organizationId).first<{ google_review_url: string | null }>();
  return row?.google_review_url ?? null;
}

export async function setGoogleReviewUrl(db: D1Database, organizationId: string, url: string | null) {
  await db.prepare("UPDATE organizations SET google_review_url = ? WHERE id = ?").bind(url, organizationId).run();
}

export async function createReviewRequest(
  db: D1Database,
  organizationId: string,
  input: { contactId: string; channel: "sms" | "email" }
) {
  const contact = await db.prepare("SELECT name, email, phone FROM contacts WHERE id = ? AND organization_id = ?").bind(input.contactId, organizationId).first<{ name: string; email: string | null; phone: string | null }>();
  if (!contact) throw new Error("contact not found");
  if (input.channel === "sms" && !contact.phone) throw new Error("this contact has no phone number");
  if (input.channel === "email" && !contact.email) throw new Error("this contact has no email address");

  const id = crypto.randomUUID();
  const token = crypto.randomUUID();
  await db
    .prepare("INSERT INTO review_requests (id, organization_id, contact_id, token, channel, status, created_at) VALUES (?, ?, ?, ?, ?, 'sent', ?)")
    .bind(id, organizationId, input.contactId, token, input.channel, Date.now())
    .run();
  return { id, token, contact };
}

export async function getReviewRequestByToken(db: D1Database, token: string) {
  const req = await db
    .prepare(
      `SELECT rr.id, rr.organization_id, rr.status, o.name as business_name, o.google_review_url
       FROM review_requests rr JOIN organizations o ON o.id = rr.organization_id
       WHERE rr.token = ?`
    )
    .bind(token)
    .first<{ id: string; organization_id: string; status: string; business_name: string; google_review_url: string | null }>();
  return req;
}

export async function submitReview(
  db: D1Database,
  token: string,
  input: { rating: number; feedback?: string }
) {
  const req = await getReviewRequestByToken(db, token);
  if (!req) throw new Error("not found");
  if (req.status === "rated") throw new Error("this review link has already been used");
  if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) throw new Error("rating must be 1-5");

  const redirect = input.rating >= 4 && !!req.google_review_url;
  await db
    .prepare(
      `INSERT INTO reviews (id, organization_id, review_request_id, contact_id, rating, feedback, redirected_to_google, created_at)
       VALUES (?, ?, ?, (SELECT contact_id FROM review_requests WHERE id = ?), ?, ?, ?, ?)`
    )
    .bind(crypto.randomUUID(), req.organization_id, req.id, req.id, input.rating, input.rating <= 3 ? (input.feedback ?? "").slice(0, 2000) || null : null, redirect ? 1 : 0, Date.now())
    .run();
  await db.prepare("UPDATE review_requests SET status = 'rated' WHERE id = ?").bind(req.id).run();

  return { redirectUrl: redirect ? req.google_review_url : null };
}

export async function listReviews(
  db: D1Database,
  organizationId: string,
  filters: { rating?: string; from?: string; to?: string }
) {
  const clauses = ["r.organization_id = ?"];
  const params: (string | number)[] = [organizationId];
  if (filters.rating) {
    clauses.push("r.rating = ?");
    params.push(Number(filters.rating));
  }
  if (filters.from) {
    clauses.push("r.created_at >= ?");
    params.push(Number(filters.from));
  }
  if (filters.to) {
    clauses.push("r.created_at <= ?");
    params.push(Number(filters.to));
  }
  const { results } = await db
    .prepare(
      `SELECT r.id, r.rating, r.feedback, r.redirected_to_google, r.created_at, c.name as contact_name
       FROM reviews r LEFT JOIN contacts c ON c.id = r.contact_id
       WHERE ${clauses.join(" AND ")} ORDER BY r.created_at DESC LIMIT 200`
    )
    .bind(...params)
    .all();
  return results;
}

export async function getReviewStats(db: D1Database, organizationId: string) {
  const { results } = await db
    .prepare("SELECT rating, COUNT(*) as count FROM reviews WHERE organization_id = ? GROUP BY rating")
    .bind(organizationId)
    .all<{ rating: number; count: number }>();
  const byRating: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let total = 0;
  let sum = 0;
  for (const row of results) {
    byRating[row.rating] = row.count;
    total += row.count;
    sum += row.rating * row.count;
  }
  return { total, average: total ? sum / total : 0, byRating };
}
