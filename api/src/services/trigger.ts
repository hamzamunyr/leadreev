import type { Queue } from "@cloudflare/workers-types";
import type { AutomationEvent } from "./automations";

export async function triggerEvent(queue: Queue, event: AutomationEvent) {
  await queue.send(event);
}
