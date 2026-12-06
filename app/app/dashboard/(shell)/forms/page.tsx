"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/useSession";
import { apiFetch } from "@/lib/api";
import { Button, Badge, SegmentedControl, EmptyState, Icon, IconButton } from "@/components/ui";
import { NotificationBell } from "@/components/NotificationBell";
import { SearchInput } from "@/components/SearchInput";
import { DataTable } from "@/components/DataTable";
import { dialogs } from "@/components/Dialog";

interface FormRow {
  id: string;
  name: string;
  status: "draft" | "published";
  response_count: number;
  last_response_at: number | null;
  updated_at: number;
}

const FILTERS = [
  { value: "All", label: "All" },
  { value: "published", label: "Published" },
  { value: "draft", label: "Drafts" },
];

function relative(ts: number | null) {
  if (!ts) return "No responses yet";
  const mins = Math.floor((Date.now() - ts) / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} minute${mins === 1 ? "" : "s"} ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hour${hrs === 1 ? "" : "s"} ago`;
  if (hrs < 48) return "Yesterday";
  return new Date(ts).toLocaleDateString();
}

export default function FormsPage() {
  const session = useSession();
  const router = useRouter();
  const [forms, setForms] = useState<FormRow[]>([]);
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);

  async function refresh() {
    setForms(await apiFetch("/api/forms"));
  }

  useEffect(() => {
    if (session) refresh();
  }, [session]);

  if (!session) return null;

  async function newForm() {
    if (creating) return;
    setCreating(true);
    try {
      const form = await apiFetch("/api/forms", { method: "POST", body: JSON.stringify({ name: "Untitled form" }) });
      router.push(`/dashboard/forms/${form.id}`);
    } finally {
      setCreating(false);
    }
  }

  async function deleteForm(f: FormRow) {
    if (!(await dialogs.confirm({ title: `Delete "${f.name}"?`, description: "This also deletes its responses.", confirmLabel: "Delete", danger: true }))) return;
    try {
      await apiFetch(`/api/forms/${f.id}`, { method: "DELETE" });
      setForms((cur) => cur.filter((x) => x.id !== f.id));
    } catch (err) {
      dialogs.alert((err as Error).message);
    }
  }

  const filtered = forms.filter(
    (f) => (filter === "All" || f.status === filter) && f.name.toLowerCase().includes(search.toLowerCase())
  );
  const totalResponses = forms.reduce((sum, f) => sum + f.response_count, 0);

  return (
    <div>
      <div className="h-16 pl-4 pr-16 sm:pl-6 sm:pr-20 lg:pl-8 relative border-b border-hairline flex items-center justify-between shrink-0">
        <div className="text-[22px] font-semibold tracking-[-0.3px]">Forms</div>
        <Button onClick={newForm} disabled={creating}>
          {creating ? "Creating…" : "New form"}
        </Button>
        <div className="absolute right-4 sm:right-6 lg:right-8 top-1/2 -translate-y-1/2"><NotificationBell /></div>
      </div>

      <div className="p-4 sm:p-6 lg:p-8 flex flex-col gap-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl sm:text-[28px] font-semibold tracking-[-0.5px]">Your forms</h1>
          <div className="text-base text-muted">
            {forms.length} form{forms.length === 1 ? "" : "s"} · {totalResponses.toLocaleString()} response
            {totalResponses === 1 ? "" : "s"}
          </div>
        </div>

        <div className="flex items-center justify-between flex-wrap gap-3">
          <SegmentedControl value={filter} onChange={setFilter} options={FILTERS} />
          <SearchInput placeholder="Search forms" value={search} onChange={setSearch} className="w-full sm:w-[280px]" />
        </div>

        {filtered.length === 0 ? (
          <EmptyState title="No forms yet" note="Create one to start capturing leads from anywhere." />
        ) : (
          <DataTable
            data={filtered}
            getRowId={(f) => f.id}
            onRowClick={(f) => router.push(`/dashboard/forms/${f.id}`)}
            getRowLabel={(f) => `Open ${f.name}`}
            columns={[
              {
                key: "form",
                header: "Form",
                sortValue: (f) => f.name,
                cell: (f) => (
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-9 w-9 rounded-full bg-surface-card flex items-center justify-center shrink-0">
                      <Icon name="forms" />
                    </div>
                    <div className="text-base font-semibold truncate">{f.name}</div>
                  </div>
                ),
              },
              {
                key: "status",
                header: "Status",
                width: "130px",
                hideBelow: "sm",
                sortValue: (f) => f.status,
                cell: (f) => <Badge color={f.status === "published" ? "green" : "gray"}>{f.status === "published" ? "Published" : "Draft"}</Badge>,
              },
              { key: "responses", header: "Responses", width: "120px", sortValue: (f) => f.response_count, cell: (f) => <div className="text-base font-semibold">{f.response_count}</div> },
              { key: "last", header: "Last response", width: "150px", hideBelow: "md", sortValue: (f) => f.last_response_at, cell: (f) => <div className="text-sm text-body">{relative(f.last_response_at)}</div> },
              { key: "edited", header: "Last edited", width: "150px", hideBelow: "lg", sortValue: (f) => f.updated_at, cell: (f) => <div className="text-sm text-body">{new Date(f.updated_at).toLocaleDateString()}</div> },
              {
                key: "delete",
                header: null,
                label: "Delete",
                width: "72px",
                cell: (f) => (
                  <div onClick={(e) => e.stopPropagation()}>
                    <IconButton icon="trash" label={`Delete ${f.name}`} onClick={() => deleteForm(f)} />
                  </div>
                ),
              },
            ]}
          />
        )}
      </div>
    </div>
  );
}
