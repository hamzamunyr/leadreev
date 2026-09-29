"use client";

import { useEffect, useState } from "react";
import { useSession } from "@/lib/useSession";
import { apiFetch } from "@/lib/api";
import { Button, Icon, EmptyState } from "@/components/ui";
import { NotificationBell } from "@/components/NotificationBell";
import { Select } from "@/components/Select";
import { DataTable } from "@/components/DataTable";

type Mode = "build" | "plan";

interface LogEntry {
  id: string;
  request: string;
  function_called: string | null;
  status: "success" | "failed" | "unmapped" | "planned";
  result: string;
  created_at: number;
}

const CHIPS = [
  "Set my availability to 9-5 weekdays",
  "Create a webinar signup website",
  "Add a lead named Sarah",
  "Set up an email reply automation",
];

export default function AiAssistantPage() {
  const session = useSession();
  const [request, setRequest] = useState("");
  const [mode, setMode] = useState<Mode>("build");
  const [log, setLog] = useState<LogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [lastResult, setLastResult] = useState<LogEntry | null>(null);

  async function refresh() {
    setLog(await apiFetch("/api/ai/log"));
  }

  useEffect(() => {
    if (session) refresh();
  }, [session]);

  if (!session) return null;

  async function ask(text: string) {
    if (!text.trim() || loading) return;
    setLoading(true);
    setLastResult(null);
    try {
      await apiFetch("/api/ai/ask", { method: "POST", body: JSON.stringify({ request: text, mode }) });
    } finally {
      setRequest("");
      setLoading(false);
      const updated: LogEntry[] = await apiFetch("/api/ai/log");
      setLog(updated);
      setLastResult(updated[0] ?? null);
    }
  }

  return (
    <div className="bg-white bg-[linear-gradient(to_right,#8080800a_1px,transparent_1px),linear-gradient(to_bottom,#8080800a_1px,transparent_1px)] bg-[size:14px_24px]">
      <div className="h-16 pl-8 pr-20 relative border-b border-hairline flex items-center shrink-0">
        <div className="text-sm font-medium text-muted">AI assistant</div>
        <div className="absolute right-8 top-1/2 -translate-y-1/2"><NotificationBell /></div>
      </div>

      <div className="px-8 py-12 flex flex-col items-center gap-8">
        <div className="w-[760px] flex flex-col items-center gap-6">
          <div className="flex flex-col items-center gap-1 text-center">
            <h1 className="text-[28px] font-semibold tracking-[-0.5px]">What do you want to do?</h1>
            <div className="text-base text-muted">Ask in plain words. The assistant updates your workspace and tells you what changed.</div>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask(request);
            }}
            className="w-full rounded-2xl border border-hairline bg-canvas shadow-sm p-3 flex flex-col gap-2"
          >
            <textarea
              rows={3}
              placeholder="What do you want to do?"
              value={request}
              onChange={(e) => setRequest(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  ask(request);
                }
              }}
              className="w-full resize-none border-none outline-none text-sm text-ink placeholder:text-muted"
            />
            <div className="flex items-center justify-between">
              <Select
                value={mode}
                onChange={(e) => setMode(e.target.value as Mode)}
                className="h-9 rounded-lg border border-hairline bg-canvas px-3 text-sm font-medium"
              >
                <option value="build">Build — makes the change</option>
                <option value="plan">Plan — describes it first</option>
              </Select>
              <Button type="submit" icon="ai" disabled={loading}>Ask</Button>
            </div>
          </form>
          <div className="flex flex-wrap justify-center gap-2">
            {CHIPS.map((c) => (
              <button key={c} onClick={() => ask(c)} className="rounded-full px-3.5 py-2 bg-canvas border border-hairline text-sm font-medium">
                {c}
              </button>
            ))}
          </div>
        </div>

        {loading && (
          <div role="status" className="w-[760px] bg-surface-card rounded-xl p-6 flex items-center gap-4">
            <div className="h-9 w-9 rounded-full bg-canvas flex items-center justify-center">
              <div className="animate-spin"><Icon name="clock" /></div>
            </div>
            <div className="flex flex-col gap-1">
              <div className="text-base font-semibold">Working on it</div>
              <div className="text-[13px] font-medium text-muted">&ldquo;{request}&rdquo;</div>
            </div>
          </div>
        )}

        {!loading && lastResult && (
          <div className="w-[760px] bg-surface-card rounded-xl p-6 flex items-center gap-4">
            <div className={`h-9 w-9 rounded-full flex items-center justify-center ${lastResult.status === "success" ? "bg-emerald-500" : lastResult.status === "planned" ? "bg-blue-500" : "bg-red-500"}`}>
              <Icon name={lastResult.status === "success" ? "check" : lastResult.status === "planned" ? "clock" : "close"} stroke="#ffffff" />
            </div>
            <div className="flex flex-col gap-1 grow min-w-0">
              <div className="text-base font-semibold">
                {lastResult.status === "success"
                  ? `Done — called ${lastResult.function_called}`
                  : lastResult.status === "planned"
                    ? lastResult.result
                    : "Could not complete that"}
              </div>
              <div className="text-[13px] font-medium text-muted">&ldquo;{lastResult.request}&rdquo; · Just now</div>
            </div>
          </div>
        )}

        <div className="w-[760px] flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="text-lg font-semibold">Recent actions</div>
            <div className="text-[13px] font-medium text-muted">{log.length} actions</div>
          </div>
          {log.length === 0 ? (
            <EmptyState title="No requests yet" />
          ) : (
            <DataTable
              data={log}
              getRowId={(entry) => String(entry.id)}
              columns={[
                {
                  key: "request",
                  header: "Request",
                  cell: (entry) => (
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-9 w-9 rounded-full bg-surface-card flex items-center justify-center shrink-0">
                        <Icon name="ai" />
                      </div>
                      <div className="flex flex-col min-w-0">
                        <div className="text-base font-semibold truncate">&ldquo;{entry.request}&rdquo;</div>
                        <div className="text-[13px] font-medium text-muted truncate">{entry.function_called ?? "unmapped"}</div>
                      </div>
                    </div>
                  ),
                },
                { key: "when", header: "When", width: "120px", sortValue: (entry) => entry.created_at, cell: (entry) => <div className="text-[13px] font-medium text-muted-soft">{new Date(entry.created_at).toLocaleDateString()}</div> },
                {
                  key: "result",
                  header: "Result",
                  width: "80px",
                  align: "right",
                  cell: (entry) => (
                    <Icon
                      name={entry.status === "success" ? "successCircle" : entry.status === "planned" ? "clock" : "errorCircle"}
                      stroke={entry.status === "success" ? "#10b981" : entry.status === "planned" ? "#3b82f6" : "#ef4444"}
                    />
                  ),
                },
              ]}
            />
          )}
        </div>
      </div>
    </div>
  );
}
