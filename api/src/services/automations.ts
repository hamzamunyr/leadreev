import type { D1Database } from "@cloudflare/workers-types";
import { updateContact, addTag } from "./crm";

export interface AutomationCondition {
  field: string;
  operator: "eq" | "neq" | "contains";
  value: string;
}

export interface AutomationAction {
  type: "update_contact" | "move_stage" | "add_tag" | "create_task" | "outgoing_webhook" | "send_internal_notification";
  params: Record<string, string>;
}

export interface AutomationEvent {
  organizationId: string;
  triggerType: string;
  contactId?: string;
  data: Record<string, unknown>;
}

const ACTION_TYPES = ["update_contact", "move_stage", "add_tag", "create_task", "outgoing_webhook", "send_internal_notification"];

// Returns a message when the request isn't a usable automation, otherwise null.
export function validateAutomation(input: { name?: unknown; triggerType?: unknown; actions?: unknown; conditions?: unknown; status?: unknown }): string | null {
  if (typeof input?.name !== "string" || !input.name.trim()) return "name is required";
  if (typeof input.triggerType !== "string" || !input.triggerType) return "triggerType is required";
  if (!Array.isArray(input.actions) || input.actions.length === 0) return "at least one action is required";
  if (!input.actions.every((a) => a && ACTION_TYPES.includes(a.type) && typeof a.params === "object")) return "an action has an unknown type";
  if (input.conditions !== undefined && !Array.isArray(input.conditions)) return "conditions must be a list";
  if (input.status !== undefined && !["active", "stopped", "draft"].includes(input.status as string)) return "status must be active, stopped or draft";
  return null;
}

export async function listAutomations(db: D1Database, organizationId: string) {
  const { results } = await db.prepare("SELECT * FROM automations WHERE organization_id = ? ORDER BY created_at DESC").bind(organizationId).all();
  return results;
}

export async function createAutomation(
  db: D1Database,
  organizationId: string,
  input: { name: string; triggerType: string; conditions?: AutomationCondition[]; actions: AutomationAction[]; status?: string }
) {
  const id = crypto.randomUUID();
  const now = Date.now();
  await db
    .prepare(
      `INSERT INTO automations (id, organization_id, name, status, trigger_type, conditions, actions, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(id, organizationId, input.name, input.status ?? "draft", input.triggerType, JSON.stringify(input.conditions ?? []), JSON.stringify(input.actions), now, now)
    .run();
  return db.prepare("SELECT * FROM automations WHERE id = ?").bind(id).first();
}

export async function setAutomationStatus(db: D1Database, organizationId: string, automationId: string, status: "active" | "stopped" | "draft") {
  await db.prepare("UPDATE automations SET status = ?, updated_at = ? WHERE id = ? AND organization_id = ?").bind(status, Date.now(), automationId, organizationId).run();
}

export async function getRunHistory(db: D1Database, organizationId: string, automationId: string) {
  const { results } = await db
    .prepare("SELECT * FROM automation_runs WHERE automation_id = ? AND organization_id = ? ORDER BY created_at DESC LIMIT 50")
    .bind(automationId, organizationId)
    .all();
  return results;
}

export async function getOrgSummary(db: D1Database, organizationId: string) {
  const [totals, active, total] = await Promise.all([
    db
      .prepare("SELECT COUNT(*) as total, SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) as succeeded FROM automation_runs WHERE organization_id = ?")
      .bind(organizationId)
      .first<{ total: number; succeeded: number }>(),
    db.prepare("SELECT COUNT(*) as c FROM automations WHERE organization_id = ? AND status = 'active'").bind(organizationId).first<{ c: number }>(),
    db.prepare("SELECT COUNT(*) as c FROM automations WHERE organization_id = ?").bind(organizationId).first<{ c: number }>(),
  ]);
  return {
    totalRuns: totals?.total ?? 0,
    successRate: totals?.total ? ((totals.succeeded ?? 0) / totals.total) * 100 : 0,
    activeCount: active?.c ?? 0,
    totalCount: total?.c ?? 0,
  };
}

export async function getHealthStats(db: D1Database, organizationId: string, automationId: string) {
  const totals = await db
    .prepare("SELECT COUNT(*) as total, SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) as succeeded FROM automation_runs WHERE automation_id = ? AND organization_id = ?")
    .bind(automationId, organizationId)
    .first<{ total: number; succeeded: number }>();
  return {
    totalRuns: totals?.total ?? 0,
    successRate: totals?.total ? ((totals.succeeded ?? 0) / totals.total) * 100 : 0,
    failedRuns: (totals?.total ?? 0) - (totals?.succeeded ?? 0),
  };
}

function evaluateConditions(conditions: AutomationCondition[], eventData: Record<string, unknown>): boolean {
  return conditions.every((cond) => {
    const value = String(eventData[cond.field] ?? "");
    switch (cond.operator) {
      case "eq":
        return value === cond.value;
      case "neq":
        return value !== cond.value;
      case "contains":
        return value.includes(cond.value);
      default:
        return false;
    }
  });
}

async function executeAction(db: D1Database, organizationId: string, contactId: string | undefined, action: AutomationAction) {
  switch (action.type) {
    case "update_contact":
      if (!contactId) throw new Error("update_contact requires a contact");
      await updateContact(db, organizationId, contactId, { name: action.params.name, email: action.params.email });
      return;
    case "move_stage":
      if (!contactId) throw new Error("move_stage requires a contact");
      await updateContact(db, organizationId, contactId, { pipelineStageId: action.params.stageId });
      return;
    case "add_tag":
      if (!contactId) throw new Error("add_tag requires a contact");
      await addTag(db, organizationId, contactId, action.params.tagId);
      return;
    case "create_task":
      await db
        .prepare("INSERT INTO tasks (id, organization_id, contact_id, title, created_at) VALUES (?, ?, ?, ?, ?)")
        .bind(crypto.randomUUID(), organizationId, contactId ?? null, action.params.title, Date.now())
        .run();
      return;
    case "outgoing_webhook":
      // One-to-one, event-tied only — see rules.md payments/compliance section. Never used for bulk sends.
      const webhookUrl = new URL(action.params.url);
      if (webhookUrl.protocol !== "https:") throw new Error("outgoing webhook must use HTTPS");
      if (webhookUrl.username || webhookUrl.password) throw new Error("outgoing webhook URL cannot contain credentials");
      await fetch(action.params.url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contactId, ...action.params }),
      });
      return;
    case "send_internal_notification":
      // Phase 8 wires this to the in-app notification store; no-op placeholder for now.
      return;
    default:
      throw new Error(`unknown action type: ${(action as AutomationAction).type}`);
  }
}

export async function processEvent(db: D1Database, event: AutomationEvent) {
  const { results: automations } = await db
    .prepare("SELECT * FROM automations WHERE organization_id = ? AND trigger_type = ? AND status = 'active'")
    .bind(event.organizationId, event.triggerType)
    .all<{ id: string; conditions: string; actions: string }>();

  for (const automation of automations) {
    const conditions: AutomationCondition[] = JSON.parse(automation.conditions);
    const actions: AutomationAction[] = JSON.parse(automation.actions);
    const matches = evaluateConditions(conditions, event.data);
    if (!matches) continue;

    try {
      for (const action of actions) {
        await executeAction(db, event.organizationId, event.contactId, action);
      }
      await logRun(db, automation.id, event.organizationId, "success", null, event.data);
    } catch (err) {
      await logRun(db, automation.id, event.organizationId, "failed", (err as Error).message, event.data);
    }
  }
}

async function logRun(db: D1Database, automationId: string, organizationId: string, status: "success" | "failed", reason: string | null, eventData: Record<string, unknown>) {
  await db
    .prepare("INSERT INTO automation_runs (id, automation_id, organization_id, status, reason, event_data, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(crypto.randomUUID(), automationId, organizationId, status, reason, JSON.stringify(eventData), Date.now())
    .run();
}
