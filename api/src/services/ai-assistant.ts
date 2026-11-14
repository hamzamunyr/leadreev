import type { D1Database } from "@cloudflare/workers-types";
import { createContact } from "./crm";
import { setAvailability } from "./booking";
import { createWebsite } from "./websites";
import { createAutomation } from "./automations";

// Fixed tool list — the AI assistant maps a request to one of these and executes it against the
// same service layer the regular UI uses. It never generates new code or novel logic (rules.md).
const TOOLS = [
  {
    name: "addLead",
    description: "Add a new lead/contact to the CRM",
    input_schema: {
      type: "object",
      properties: {
        name: { type: "string" },
        email: { type: "string" },
        source: { type: "string" },
      },
      required: ["name"],
    },
  },
  {
    name: "setAvailability",
    description: "Set the current user's weekly booking availability",
    input_schema: {
      type: "object",
      properties: {
        days: { type: "array", items: { type: "string", enum: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] } },
        startTime: { type: "string", description: "HH:MM 24h" },
        endTime: { type: "string", description: "HH:MM 24h" },
      },
      required: ["days", "startTime", "endTime"],
    },
  },
  {
    name: "createDraftWebsite",
    description: "Create a new draft website with a given name",
    input_schema: {
      type: "object",
      properties: { name: { type: "string" } },
      required: ["name"],
    },
  },
  {
    name: "createAutomation",
    description: "Create a draft automation with a trigger and a single add_tag or move_stage action",
    input_schema: {
      type: "object",
      properties: {
        name: { type: "string" },
        triggerType: { type: "string", enum: ["form_submitted", "lead_stage_changed", "booking_created"] },
        actionType: { type: "string", enum: ["add_tag", "move_stage"] },
        actionParam: { type: "string", description: "tagId for add_tag, stageId for move_stage" },
      },
      required: ["name", "triggerType", "actionType", "actionParam"],
    },
  },
] as const;

interface ToolUseBlock {
  type: "tool_use";
  id: string;
  name: string;
  input: Record<string, unknown>;
}

export async function runAssistant(
  db: D1Database,
  apiKey: string | undefined,
  organizationId: string,
  userId: string,
  request: string,
  planOnly = false
) {
  if (!apiKey) {
    return logAndReturn(db, organizationId, userId, request, null, null, null, "failed", "AI assistant is not configured on this deployment (missing ANTHROPIC_API_KEY).");
  }

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "claude-sonnet-5-5",
      max_tokens: 1024,
      tools: TOOLS,
      messages: [{ role: "user", content: request }],
    }),
  });

  if (!res.ok) {
    return logAndReturn(db, organizationId, userId, request, null, null, null, "failed", `Anthropic API error: ${res.status}`);
  }

  const data = await res.json<{ content: Array<ToolUseBlock | { type: "text"; text: string }> }>();
  const toolUse = data.content.find((block): block is ToolUseBlock => block.type === "tool_use");

  if (!toolUse) {
    const text = data.content.find((b): b is { type: "text"; text: string } => b.type === "text")?.text ?? "I can't do that.";
    return logAndReturn(db, organizationId, userId, request, null, null, text, "unmapped", null);
  }

  if (planOnly) {
    return logAndReturn(db, organizationId, userId, request, toolUse.name, toolUse.input, describePlan(toolUse.name, toolUse.input), "planned", null);
  }

  try {
    const result = await dispatch(db, organizationId, userId, toolUse.name, toolUse.input);
    return logAndReturn(db, organizationId, userId, request, toolUse.name, toolUse.input, result, "success", null);
  } catch (err) {
    return logAndReturn(db, organizationId, userId, request, toolUse.name, toolUse.input, null, "failed", (err as Error).message);
  }
}

// Plain-English description of what dispatch() would do, without doing it — never calls the
// real service layer, so no mutation happens.
function describePlan(name: string, input: Record<string, unknown>): string {
  switch (name) {
    case "addLead":
      return `Would add a lead named "${input.name}"${input.email ? ` (${input.email})` : ""}.`;
    case "setAvailability":
      return `Would set availability to ${input.startTime}–${input.endTime} on ${(input.days as string[])?.join(", ")}.`;
    case "createDraftWebsite":
      return `Would create a draft website named "${input.name}".`;
    case "createAutomation":
      return `Would create an automation "${input.name}" triggered by ${input.triggerType}, then ${input.actionType} (${input.actionParam}).`;
    default:
      return `Would call ${name}.`;
  }
}

async function dispatch(db: D1Database, organizationId: string, userId: string, name: string, input: Record<string, unknown>) {
  switch (name) {
    case "addLead":
      return createContact(db, organizationId, input as { name: string; email?: string; source?: string });
    case "setAvailability": {
      const { days, startTime, endTime } = input as { days: string[]; startTime: string; endTime: string };
      const weeklyHours = Object.fromEntries(days.map((d) => [d, [[startTime, endTime] as [string, string]]]));
      return setAvailability(db, organizationId, userId, { weeklyHours });
    }
    case "createDraftWebsite":
      return createWebsite(db, organizationId, (input as { name: string }).name);
    case "createAutomation": {
      const { name: automationName, triggerType, actionType, actionParam } = input as {
        name: string;
        triggerType: string;
        actionType: "add_tag" | "move_stage";
        actionParam: string;
      };
      return createAutomation(db, organizationId, {
        name: automationName,
        triggerType,
        actions: [{ type: actionType, params: actionType === "add_tag" ? { tagId: actionParam } : { stageId: actionParam } }],
      });
    }
    default:
      throw new Error(`unmapped function: ${name}`);
  }
}

async function logAndReturn(
  db: D1Database,
  organizationId: string,
  userId: string,
  request: string,
  functionCalled: string | null,
  params: unknown,
  result: unknown,
  status: "success" | "failed" | "unmapped" | "planned",
  reason: string | null
) {
  const id = crypto.randomUUID();
  await db
    .prepare(
      `INSERT INTO ai_action_logs (id, organization_id, user_id, request, function_called, params, result, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(id, organizationId, userId, request, functionCalled, params ? JSON.stringify(params) : null, JSON.stringify(result ?? reason ?? null), status, Date.now())
    .run();
  return { id, functionCalled, status, result: result ?? reason };
}

export async function getActionLog(db: D1Database, organizationId: string) {
  const { results } = await db.prepare("SELECT * FROM ai_action_logs WHERE organization_id = ? ORDER BY created_at DESC LIMIT 100").bind(organizationId).all();
  return results;
}
