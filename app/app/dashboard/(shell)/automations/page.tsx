"use client";

import { useEffect, useState } from "react";
import { useSession } from "@/lib/useSession";
import { apiFetch } from "@/lib/api";
import { Button, Input, Card, Badge, StatCard, StatRow, SegmentedControl, IconButton, EmptyState } from "@/components/ui";
import { NotificationBell } from "@/components/NotificationBell";
import { Select } from "@/components/Select";
import { DataTable } from "@/components/DataTable";

const TRIGGERS = ["form_submitted", "lead_stage_changed", "tag_added", "booking_created", "booking_cancelled", "booking_completed", "webhook_received"];
const ACTIONS = ["update_contact", "move_stage", "add_tag", "create_task", "outgoing_webhook", "send_internal_notification"];
const FILTERS = [
  { value: "All", label: "All" },
  { value: "active", label: "Running" },
  { value: "stopped", label: "Stopped" },
  { value: "draft", label: "Draft" },
];

interface Automation {
  id: string;
  name: string;
  status: "draft" | "active" | "stopped";
  trigger_type: string;
}
interface Summary {
  totalRuns: number;
  successRate: number;
  activeCount: number;
  totalCount: number;
}

export default function AutomationsPage() {
  const session = useSession();
  const [automations, setAutomations] = useState<Automation[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [filter, setFilter] = useState("All");
  const [name, setName] = useState("");
  const [trigger, setTrigger] = useState(TRIGGERS[0]);
  const [actionType, setActionType] = useState(ACTIONS[0]);
  const [actionParam, setActionParam] = useState("");
  const [menuOpen, setMenuOpen] = useState<string | null>(null);
  const [selected, setSelected] = useState<Automation | null>(null);
  const [runs, setRuns] = useState<Array<{ id: string; status: string; reason: string | null; created_at: number }>>([]);
  const [health, setHealth] = useState<{ totalRuns: number; successRate: number; failedRuns: number } | null>(null);

  async function refresh() {
    const [a, s] = await Promise.all([apiFetch("/api/automations"), apiFetch("/api/automations/summary")]);
    setAutomations(a);
    setSummary(s);
  }

  useEffect(() => {
    if (session) refresh();
  }, [session]);

  if (!session) return null;

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!name) return;
    const params = actionType === "add_tag" ? { tagId: actionParam } : actionType === "move_stage" ? { stageId: actionParam } : actionType === "outgoing_webhook" ? { url: actionParam } : { title: actionParam };
    await apiFetch("/api/automations", {
      method: "POST",
      body: JSON.stringify({ name, triggerType: trigger, actions: [{ type: actionType, params }], status: "draft" }),
    });
    setName("");
    setActionParam("");
    refresh();
  }

  async function setStatus(id: string, status: "active" | "stopped") {
    await apiFetch(`/api/automations/${id}/status`, { method: "POST", body: JSON.stringify({ status }) });
    setMenuOpen(null);
    refresh();
  }

  async function openDetail(automation: Automation) {
    setSelected(automation);
    const [r, h] = await Promise.all([apiFetch(`/api/automations/${automation.id}/runs`), apiFetch(`/api/automations/${automation.id}/health`)]);
    setRuns(r);
    setHealth(h);
  }

  const filtered = automations.filter((a) => filter === "All" || a.status === filter);
  const statusBadge = (s: Automation["status"]) => (s === "active" ? "green" : s === "stopped" ? "strong" : "gray");
  const statusLabel = (s: Automation["status"]) => (s === "active" ? "Running" : s === "stopped" ? "Stopped" : "Draft");

  return (
    <div>
      <div className="h-16 pl-4 pr-16 sm:pl-6 sm:pr-20 lg:pl-8 relative border-b border-hairline flex items-center shrink-0">
        <div className="text-[22px] font-semibold tracking-[-0.3px]">Automations</div>
        <div className="absolute right-4 sm:right-6 lg:right-8 top-1/2 -translate-y-1/2"><NotificationBell /></div>
      </div>

      <div className="p-4 sm:p-6 lg:p-8 flex flex-col gap-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl sm:text-[28px] font-semibold tracking-[-0.5px]">Automations</h1>
          <div className="text-sm sm:text-base text-muted">Run history, all time</div>
        </div>
        <StatRow>
          <StatCard label="Total runs" value={(summary?.totalRuns ?? 0).toLocaleString()} note="Across all automations" icon="automations" />
          <StatCard label="Success rate" value={`${(summary?.successRate ?? 0).toFixed(1)}%`} note="Runs without errors" icon="successCircle" />
          <StatCard label="Active automations" value={`${summary?.activeCount ?? 0}`} note={`of ${summary?.totalCount ?? 0} total`} icon="automations" />
        </StatRow>

        <Card>
          <div className="text-sm font-semibold mb-2">New automation</div>
          <form onSubmit={create} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[repeat(4,minmax(0,1fr))_auto] gap-2 items-start">
            <Input placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
            <Select className="h-10 rounded-lg border border-hairline bg-canvas px-3 text-sm" value={trigger} onChange={(e) => setTrigger(e.target.value)}>
              {TRIGGERS.map((t) => (
                <option key={t} value={t}>{t.replaceAll("_", " ")}</option>
              ))}
            </Select>
            <Select className="h-10 rounded-lg border border-hairline bg-canvas px-3 text-sm" value={actionType} onChange={(e) => setActionType(e.target.value)}>
              {ACTIONS.map((a) => (
                <option key={a} value={a}>{a.replaceAll("_", " ")}</option>
              ))}
            </Select>
            <Input placeholder="tag id / stage id / url / title" value={actionParam} onChange={(e) => setActionParam(e.target.value)} />
            <Button type="submit" className="w-full lg:w-auto sm:col-span-2 lg:col-span-1 whitespace-nowrap" icon="plus">Create draft</Button>
          </form>
        </Card>

        <div className="flex items-center justify-between overflow-x-auto">
          <SegmentedControl value={filter} onChange={setFilter} options={FILTERS} />
        </div>

        {filtered.length === 0 ? (
          <EmptyState title="No automations yet" />
        ) : (
          <DataTable
            data={filtered}
            getRowId={(a) => a.id}
            onRowClick={openDetail}
            getRowLabel={(a) => `Open ${a.name}`}
            columns={[
              { key: "name", header: "Automation", sortValue: (a) => a.name, cell: (a) => <div className="text-base font-semibold">{a.name}</div> },
              { key: "status", header: "Status", width: "160px", hideBelow: "sm", sortValue: (a) => a.status, cell: (a) => <Badge color={statusBadge(a.status)}>{statusLabel(a.status)}</Badge> },
              { key: "trigger", header: "Trigger", width: "200px", hideBelow: "md", sortValue: (a) => a.trigger_type, cell: (a) => <div className="text-sm text-body">{a.trigger_type.replaceAll("_", " ")}</div> },
              {
                key: "actions",
                header: null,
                label: "Actions",
                width: "72px",
                cell: (a) => (
                  <div className="relative" onClick={(e) => e.stopPropagation()}>
                    <IconButton icon="dots" label={`Open actions for ${a.name}`} onClick={() => setMenuOpen(menuOpen === a.id ? null : a.id)} />
                    {menuOpen === a.id && (
                      <div className="absolute right-0 top-11 w-44 bg-canvas border border-hairline rounded-xl shadow-[0_4px_12px_rgba(0,0,0,0.08)] p-1 flex flex-col gap-0.5 z-10">
                        {a.status === "active" ? (
                          <button onClick={() => setStatus(a.id, "stopped")} className="flex items-center gap-3 px-3 py-2 rounded-md text-sm hover:bg-surface-soft">
                            Pause
                          </button>
                        ) : (
                          <button onClick={() => setStatus(a.id, "active")} className="flex items-center gap-3 px-3 py-2 rounded-md text-sm hover:bg-surface-soft">
                            {a.status === "draft" ? "Turn on" : "Resume"}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ),
              },
            ]}
          />
        )}

        {selected && (
          <Card>
            <div className="text-sm font-semibold">{selected.name} — health</div>
            {health && (
              <div className="mt-2 text-sm text-muted">
                {health.totalRuns} runs · {health.successRate.toFixed(0)}% success · {health.failedRuns} failed
              </div>
            )}
            <div className="mt-3 flex flex-col gap-2">
              {runs.map((r) => (
                <div key={r.id} className="text-xs">
                  <Badge color={r.status === "success" ? "green" : "strong"}>{r.status}</Badge>{" "}
                  <span className="text-muted">{new Date(r.created_at).toLocaleString()}</span>
                  {r.reason && <div className="mt-0.5 text-muted">{r.reason}</div>}
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
