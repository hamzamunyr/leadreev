import type { D1Database } from "@cloudflare/workers-types";

export async function getOnboardingStatus(db: D1Database, organizationId: string, userId: string) {
  const [calendar, website, lead, availability] = await Promise.all([
    db.prepare("SELECT id FROM calendar_connections WHERE organization_id = ? LIMIT 1").bind(organizationId).first(),
    db.prepare("SELECT id FROM websites WHERE organization_id = ? AND status = 'published' LIMIT 1").bind(organizationId).first(),
    db.prepare("SELECT id FROM contacts WHERE organization_id = ? LIMIT 1").bind(organizationId).first(),
    db.prepare("SELECT id FROM availability WHERE user_id = ? LIMIT 1").bind(userId).first(),
  ]);

  const steps = {
    connectCalendar: Boolean(calendar),
    publishWebsite: Boolean(website),
    addLead: Boolean(lead),
    setAvailability: Boolean(availability),
  };
  const complete = Object.values(steps).every(Boolean);
  return { steps, complete };
}
