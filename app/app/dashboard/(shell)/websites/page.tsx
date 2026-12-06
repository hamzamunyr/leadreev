"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "@/lib/useSession";
import { apiFetch } from "@/lib/api";
import { saveThumbnail } from "@/lib/thumbnail";
import { Button, Input, Card, Badge, SegmentedControl, EmptyState, StatCard, StatRow } from "@/components/ui";
import { NotificationBell } from "@/components/NotificationBell";
import { SearchInput } from "@/components/SearchInput";
import { dialogs } from "@/components/Dialog";

interface Website {
  id: string;
  name: string;
  status: "draft" | "published";
  updated_at: number;
  thumbnail_at: number | null;
}

// A picture of the site from its last save (not the live page), so showing the card costs no page loads.
// It is downloaded once per version and cached; a site with no picture yet gets one made the first time.
function SitePreview({ id, version }: { id: string; version: number | null }) {
  const [image, setImage] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (version) {
          const r = await apiFetch(`/api/websites/${id}/thumbnail?v=${version}`);
          if (alive) setImage(r.image);
          return;
        }
        // No picture yet: make one from the saved HTML, once per browser session.
        const key = `thumb-tried:${id}`;
        if (sessionStorage.getItem(key)) return;
        sessionStorage.setItem(key, "1");
        const { html } = await apiFetch(`/api/websites/${id}/preview`);
        if (!html) return;
        const made = await saveThumbnail(id, html);
        if (alive && made) setImage(made);
      } catch {
        /* the placeholder stays */
      }
    })();
    return () => {
      alive = false;
    };
  }, [id, version]);

  return (
    <div className="relative w-full aspect-16/10 overflow-hidden rounded-xl bg-surface-card">
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt="Website preview" className="absolute inset-0 h-full w-full object-cover object-top" />
      ) : (
        <div className="absolute inset-0 p-4 flex items-center justify-center">
          <div className="w-full h-full bg-canvas border border-hairline rounded-lg p-3 flex flex-col gap-1.5 justify-center">
            <div className="h-1.5 w-4/5 bg-ink rounded" />
            <div className="h-1.5 w-3/5 bg-ink rounded" />
            <div className="h-3 w-2/5 bg-ink rounded mt-1" />
          </div>
        </div>
      )}
    </div>
  );
}

interface Summary {
  leads: number;
  activeWebsites: number;
  totalWebsites: number;
  conversionRate: string;
  views: number;
}

const FILTERS: { value: string; label: string }[] = [
  { value: "All", label: "All" },
  { value: "published", label: "Live" },
  { value: "draft", label: "Draft" },
];

export default function WebsitesPage() {
  const session = useSession();
  const [websites, setWebsites] = useState<Website[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [filter, setFilter] = useState<string>("All");
  const [search, setSearch] = useState("");
  // Only one card is ever editable — holds the id being renamed, never a per-card flag.
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    const [list, stats] = await Promise.all([apiFetch("/api/websites"), apiFetch("/api/dashboard-summary")]);
    setWebsites(list);
    setSummary(stats);
  }

  useEffect(() => {
    if (session) refresh();
  }, [session]);

  if (!session) return null;

  function startRename(w: Website) {
    setRenamingId(w.id);
    setDraftName(w.name);
    setError(null);
  }

  async function saveRename() {
    const id = renamingId;
    if (!id) return;
    const name = draftName.trim();
    const current = websites.find((w) => w.id === id);
    if (!name || name === current?.name) {
      setRenamingId(null);
      return;
    }
    setBusyId(id);
    try {
      await apiFetch(`/api/websites/${id}`, { method: "PATCH", body: JSON.stringify({ name }) });
      setRenamingId(null);
      await refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  async function remove(w: Website) {
    if (!(await dialogs.confirm({ title: `Delete "${w.name}"?`, description: "Its pages and visit history are deleted too. This cannot be undone.", confirmLabel: "Delete", danger: true }))) return;
    setBusyId(w.id);
    setError(null);
    try {
      await apiFetch(`/api/websites/${w.id}`, { method: "DELETE" });
      await refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  const filtered = websites.filter(
    (w) => (filter === "All" || w.status === filter) && w.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div>
      <div className="p-4 sm:p-6 lg:p-8 flex flex-col gap-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl sm:text-[28px] font-semibold tracking-[-0.5px]">Websites</h1>
            <div className="text-sm sm:text-base text-muted">Traffic and leads, all time</div>
          </div>
          <NotificationBell />
        </div>

        <StatRow>
          <StatCard label="Total visits" value={summary ? summary.views.toLocaleString() : "–"} note="Across all websites" icon="visits" />
          <StatCard label="Conversion rate" value={summary ? `${summary.conversionRate}%` : "–"} note="Visitors to leads" icon="conversion" />
          <StatCard
            label="Active websites"
            value={summary ? String(summary.activeWebsites) : "–"}
            note={summary ? `of ${summary.totalWebsites} total` : "Published"}
            icon="websites"
          />
          <StatCard label="Leads captured" value={summary ? summary.leads.toLocaleString() : "–"} note="From website forms" icon="leads" />
        </StatRow>

        <div className="flex items-center justify-between flex-wrap gap-3">
          <SegmentedControl value={filter} onChange={setFilter} options={FILTERS} />
          <div className="flex items-center gap-3 flex-wrap w-full sm:w-auto">
            <SearchInput placeholder="Search websites" value={search} onChange={setSearch} className="w-full sm:w-60" />
            <Link href="/dashboard/websites/new/describe">
              <Button icon="plus">New website</Button>
            </Link>
          </div>
        </div>

        {error && <p className="text-sm text-error">{error}</p>}

        {filtered.length === 0 ? (
          <EmptyState title="No websites yet" note="Create one above, or start from a template." />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map((w) => (
              <Card key={w.id} className="flex flex-col gap-3">
                <Link href={`/editor/${w.id}`} className="block">
                  <SitePreview id={w.id} version={w.thumbnail_at} />
                </Link>

                {renamingId === w.id ? (
                  <Input
                    autoFocus
                    value={draftName}
                    disabled={busyId === w.id}
                    onChange={(e) => setDraftName(e.target.value)}
                    onBlur={saveRename}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") saveRename();
                      if (e.key === "Escape") setRenamingId(null);
                    }}
                  />
                ) : (
                  <Link href={`/editor/${w.id}`} className="text-base font-semibold hover:underline">
                    {w.name}
                  </Link>
                )}

                <div className="flex items-center justify-between gap-2">
                  <Badge color={w.status === "published" ? "green" : "gray"}>
                    {w.status === "published" ? "Live" : "Draft"}
                  </Badge>
                  <div className="text-[13px] font-medium text-muted">
                    Edited {new Date(w.updated_at).toLocaleDateString()}
                  </div>
                </div>

                <div className="flex items-center gap-3 border-t border-hairline-soft pt-3">
                  <button
                    onClick={() => startRename(w)}
                    disabled={busyId !== null}
                    className="text-[13px] font-semibold hover:underline disabled:opacity-50"
                  >
                    Rename
                  </button>
                  <button
                    onClick={() => remove(w)}
                    disabled={busyId !== null}
                    className="text-[13px] font-semibold text-error hover:underline disabled:opacity-50"
                  >
                    {busyId === w.id ? "Working…" : "Delete"}
                  </button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
