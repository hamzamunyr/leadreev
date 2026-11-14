import { Hono } from "hono";
import * as crm from "../services/crm";
import { triggerEvent } from "../services/trigger";
import { checkLimit } from "../services/billing";
import type { Env } from "../env";

export const crmRoutes = new Hono<{ Bindings: Env }>();

crmRoutes.get("/activity", async (c) => {
  const session = c.get("session");
  return c.json(await crm.listRecentActivity(c.env.DB, session.organizationId));
});

crmRoutes.get("/contact-fields", async (c) => c.json(await crm.listContactFields(c.env.DB, c.get("session").organizationId)));

crmRoutes.post("/contact-fields", async (c) => {
  try {
    return c.json(await crm.createContactField(c.env.DB, c.get("session").organizationId, await c.req.json()), 201);
  } catch (err) {
    return c.json({ error: (err as Error).message }, 400);
  }
});

crmRoutes.delete("/contact-fields/:id", async (c) => {
  try {
    await crm.deleteContactField(c.env.DB, c.get("session").organizationId, c.req.param("id"));
    return c.json({ ok: true });
  } catch (err) {
    return c.json({ error: (err as Error).message }, 404);
  }
});

const stageRoute = (fn: (c: any, orgId: string) => Promise<unknown>, status: 200 | 201 = 200) => async (c: any) => {
  try {
    return c.json(await fn(c, c.get("session").organizationId), status);
  } catch (err) {
    return c.json({ error: (err as Error).message }, 400);
  }
};

crmRoutes.post("/pipeline-stages", stageRoute(async (c, org) => crm.createPipelineStage(c.env.DB, org, (await c.req.json()).name ?? ""), 201));
crmRoutes.put("/pipeline-stages/order", stageRoute(async (c, org) => {
  await crm.reorderPipelineStages(c.env.DB, org, (await c.req.json()).ids ?? []);
  return { ok: true };
}));
crmRoutes.patch("/pipeline-stages/:id", stageRoute(async (c, org) => crm.renamePipelineStage(c.env.DB, org, c.req.param("id"), (await c.req.json()).name ?? "")));
crmRoutes.delete("/pipeline-stages/:id", stageRoute(async (c, org) => {
  await crm.deletePipelineStage(c.env.DB, org, c.req.param("id"), c.req.query("moveTo"));
  return { ok: true };
}));

crmRoutes.get("/pipeline-stages", async (c) => {
  const session = c.get("session");
  return c.json(await crm.listPipelineStages(c.env.DB, session.organizationId));
});

crmRoutes.get("/contacts", async (c) => {
  const session = c.get("session");
  const { stageId, tagId, search } = c.req.query();
  return c.json(await crm.listContacts(c.env.DB, session.organizationId, { stageId, tagId, search }));
});

crmRoutes.post("/contacts", async (c) => {
  const session = c.get("session");
  const limit = await checkLimit(c.env.DB, session.organizationId, "leads");
  if (!limit.allowed) return c.json({ error: `Lead limit reached for the free plan (${limit.used}/${limit.limit}). Upgrade to add more.` }, 402);
  const body = await c.req.json();
  try {
    return c.json(await crm.createContact(c.env.DB, session.organizationId, body), 201);
  } catch (err) {
    return c.json({ error: (err as Error).message }, 400);
  }
});

// Static paths must be registered before /contacts/:id or that route swallows them.
crmRoutes.get("/contacts/export", async (c) => {
  const session = c.get("session");
  const csv = await crm.exportCsv(c.env.DB, session.organizationId);
  return c.text(csv, 200, { "Content-Type": "text/csv", "Content-Disposition": "attachment; filename=contacts.csv" });
});

crmRoutes.get("/contacts/duplicates", async (c) => {
  const session = c.get("session");
  return c.json(await crm.findDuplicates(c.env.DB, session.organizationId));
});

crmRoutes.get("/contacts/:id", async (c) => {
  const session = c.get("session");
  const contact = await crm.getContact(c.env.DB, session.organizationId, c.req.param("id"));
  if (!contact) return c.json({ error: "not found" }, 404);
  return c.json(contact);
});

crmRoutes.patch("/contacts/:id", async (c) => {
  const session = c.get("session");
  const body = await c.req.json();
  try {
    const before = await crm.getContact(c.env.DB, session.organizationId, c.req.param("id"));
    const updated = await crm.updateContact(c.env.DB, session.organizationId, c.req.param("id"), body);
    if (body.pipelineStageId && before && body.pipelineStageId !== before.pipeline_stage_id) {
      await triggerEvent(c.env.AUTOMATION_QUEUE, {
        organizationId: session.organizationId,
        triggerType: "lead_stage_changed",
        contactId: c.req.param("id"),
        data: { fromStageId: before.pipeline_stage_id, toStageId: body.pipelineStageId },
      });
    }
    return c.json(updated);
  } catch (err) {
    return c.json({ error: (err as Error).message }, 400);
  }
});

crmRoutes.delete("/contacts/:id", async (c) => {
  const session = c.get("session");
  await crm.deleteContact(c.env.DB, session.organizationId, c.req.param("id"));
  return c.json({ ok: true });
});

crmRoutes.get("/contacts/:id/tags", async (c) => {
  const session = c.get("session");
  return c.json(await crm.getContactTagIds(c.env.DB, session.organizationId, c.req.param("id")));
});

crmRoutes.get("/contacts/:id/timeline", async (c) => {
  const session = c.get("session");
  return c.json(await crm.getContactTimeline(c.env.DB, session.organizationId, c.req.param("id")));
});

crmRoutes.post("/contacts/:id/notes", async (c) => {
  const session = c.get("session");
  const { body } = await c.req.json<{ body: string }>();
  return c.json(await crm.addNote(c.env.DB, session.organizationId, c.req.param("id"), session.userId, body), 201);
});

crmRoutes.post("/contacts/:id/tags/:tagId", async (c) => {
  const session = c.get("session");
  await crm.addTag(c.env.DB, session.organizationId, c.req.param("id"), c.req.param("tagId"));
  return c.json({ ok: true });
});

crmRoutes.delete("/contacts/:id/tags/:tagId", async (c) => {
  const session = c.get("session");
  await crm.removeTag(c.env.DB, session.organizationId, c.req.param("id"), c.req.param("tagId"));
  return c.json({ ok: true });
});

crmRoutes.get("/tags", async (c) => {
  const session = c.get("session");
  return c.json(await crm.listTags(c.env.DB, session.organizationId));
});

crmRoutes.post("/tags", async (c) => {
  const session = c.get("session");
  const { name, color } = await c.req.json<{ name: string; color?: string }>();
  try {
    return c.json(await crm.createTag(c.env.DB, session.organizationId, name ?? "", color), 201);
  } catch (err) {
    return c.json({ error: (err as Error).message }, 400);
  }
});

crmRoutes.delete("/tags/:id", async (c) => {
  const session = c.get("session");
  try {
    await crm.deleteTag(c.env.DB, session.organizationId, c.req.param("id"));
    return c.json({ ok: true });
  } catch (err) {
    return c.json({ error: (err as Error).message }, 404);
  }
});

crmRoutes.post("/contacts/import", async (c) => {
  const session = c.get("session");
  const { csv, columnMap } = await c.req.json<{ csv: string; columnMap: { name: string; email?: string; phone?: string } }>();
  const { headers, rows } = crm.parseCsv(csv);
  try {
    return c.json(await crm.importCsv(c.env.DB, session.organizationId, headers, rows, columnMap));
  } catch (err) {
    return c.json({ error: (err as Error).message }, 400);
  }
});

crmRoutes.post("/contacts/merge", async (c) => {
  const session = c.get("session");
  const { primaryId, duplicateId } = await c.req.json<{ primaryId: string; duplicateId: string }>();
  try {
    return c.json(await crm.mergeContacts(c.env.DB, session.organizationId, primaryId, duplicateId));
  } catch (err) {
    return c.json({ error: (err as Error).message }, 400);
  }
});
