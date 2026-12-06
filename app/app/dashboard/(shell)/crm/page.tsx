"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSession } from "@/lib/useSession";
import { apiFetch, API_BASE } from "@/lib/api";
import { Button, Avatar, Icon, SegmentedControl, Input } from "@/components/ui";
import { NotificationBell } from "@/components/NotificationBell";
import { SearchInput } from "@/components/SearchInput";
import { Select } from "@/components/Select";
import { DataTable } from "@/components/DataTable";
import { DialogShell } from "@/components/Dialog";
import { Drawer } from "@/components/Drawer";

import { ScrollArea } from "@/components/ScrollArea";
interface Stage {
  id: string;
  name: string;
  position: number;
}
interface Tag {
  id: string;
  name: string;
  color: string;
}
interface Contact {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  pipeline_stage_id: string;
  source: string | null;
  custom_fields: string;
  created_at: number;
  updated_at: number;
  tag_ids: string[];
}
interface ContactField {
  id: string;
  name: string;
  type: "text" | "number" | "dropdown";
  options: string[];
}
interface TimelineEntry {
  id: string;
  type?: string;
  body?: string;
  created_at: number;
}
interface SavedView {
  id: string;
  name: string;
  stage: string;
  tag: string;
}
type Modal = null | "import" | "merge" | "add";

const STAGE_COLORS = ["#f5f5f5", "#fb923c", "#ec4899", "#34d399", "#e5e7eb"];
const VIEWS_KEY = "leadreev.leads.views";

const shortDate = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const fullTime = (ms: number) =>
  new Date(ms).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

const ACTIVITY_LABEL: Record<string, string> = {
  created: "Lead created",
  stage_changed: "Stage changed",
  tag_added: "Tag added",
  tag_removed: "Tag removed",
  note_added: "Note added",
  merged: "Merged with a duplicate",
};

const BTN = "h-10 px-5 flex items-center rounded-lg border border-hairline bg-canvas text-sm font-semibold leading-none hover:bg-surface-soft";
const BTN_DARK = "h-10 px-5 flex items-center rounded-lg bg-ink text-white text-sm font-semibold leading-none";
const FIELD = "w-full h-10 px-3.5 rounded-lg border border-hairline bg-canvas text-sm outline-none focus:border-ink";
const ROUND = "h-9 w-9 shrink-0 rounded-full bg-canvas border border-hairline flex items-center justify-center";

// A detail row that reads like text but edits in place; saves when you click away or press Enter.
function EditRow({
  label,
  value,
  type = "text",
  placeholder,
  options,
  onSave,
}: {
  label: string;
  value: string;
  type?: string;
  placeholder?: string;
  options?: string[];
  onSave: (value: string) => void;
}) {
  const box = "[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none h-8 w-52 max-w-full px-2 rounded-md border border-transparent hover:border-hairline focus:border-ink bg-transparent text-right font-medium outline-none placeholder:text-muted-soft placeholder:font-normal";
  if (options) {
    return (
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="text-muted shrink-0">{label}</span>
        <Select value={value} aria-label={label} onChange={(e) => onSave(e.target.value)} className={`${box} cursor-pointer`}>
          <option value="">—</option>
          {options.map((o) => <option key={o} value={o}>{o}</option>)}
          {value && !options.includes(value) && <option value={value}>{value}</option>}
        </Select>
      </div>
    );
  }
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span className="text-muted shrink-0">{label}</span>
      <div className="flex items-center gap-1 min-w-0">
        <input
          key={value}
          type={type}
          defaultValue={value}
          placeholder={placeholder}
          aria-label={label}
          onBlur={(e) => e.target.value !== value && onSave(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            if (e.key === "Escape") {
              (e.target as HTMLInputElement).value = value;
              (e.target as HTMLInputElement).blur();
            }
          }}
          className={box}
        />
      </div>
    </div>
  );
}

export default function CrmPage() {
  const session = useSession();
  const [stages, setStages] = useState<Stage[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [duplicates, setDuplicates] = useState<{ email: string; contactIds: string[] }[]>([]);
  const [view, setView] = useState<"board" | "list">("board");
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState({ stage: "", tag: "" });
  const [filterOpen, setFilterOpen] = useState(false);
  const [viewsOpen, setViewsOpen] = useState(false);
  const [views, setViews] = useState<SavedView[]>([]);
  const [activeView, setActiveView] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [modal, setModal] = useState<Modal>(null);
  const [toast, setToast] = useState("");
  // Board drag and drop uses pointer events (not native HTML5 drag) so the card stays visible under
  // the cursor and the cursor doesn't turn into the browser's drag/drop icon.
  const [drag, setDrag] = useState<{ id: string; x: number; y: number; w: number } | null>(null);
  const [overStage, setOverStage] = useState<string | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const suppressClick = useRef(false);
  const dropRef = useRef<(id: string, stageId: string) => void>(() => {});

  // detail panel
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [tagMenu, setTagMenu] = useState(false);
  const [newTagName, setNewTagName] = useState("");
  const [timeline, setTimeline] = useState<{ notes: TimelineEntry[]; activity: TimelineEntry[] }>({ notes: [], activity: [] });
  const [note, setNote] = useState("");
  const [fieldDefs, setFieldDefs] = useState<ContactField[]>([]);

  // add lead
  const [add, setAdd] = useState({ name: "", email: "", phone: "", stageId: "" });
  const [addError, setAddError] = useState<string | null>(null);

  // import
  const fileRef = useRef<HTMLInputElement>(null);
  const [csv, setCsv] = useState<{ fileName: string; text: string; headers: string[]; rows: string[][] } | null>(null);
  const [mapping, setMapping] = useState<Record<string, "name" | "email" | "phone" | "skip">>({});
  const [importing, setImporting] = useState(false);

  // merge
  const [pick, setPick] = useState<Record<string, "a" | "b">>({ name: "a", stage: "a", source: "a", phone: "a" });

  function flash(text: string) {
    setToast(text);
    setTimeout(() => setToast(""), 3000);
  }

  async function refresh() {
    const [s, t, c, d] = await Promise.all([
      apiFetch("/api/pipeline-stages"),
      apiFetch("/api/tags"),
      apiFetch("/api/contacts"),
      apiFetch("/api/contacts/duplicates"),
    ]);
    apiFetch("/api/contact-fields").then(setFieldDefs).catch(() => {});
    setStages(s);
    setTags(t);
    setContacts(c);
    setDuplicates(d);
  }

  useEffect(() => {
    if (session) refresh();
  }, [session]);

  useEffect(() => {
    try {
      setViews(JSON.parse(localStorage.getItem(VIEWS_KEY) ?? "[]"));
    } catch {
      /* no saved views */
    }
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    setTagMenu(false);
    apiFetch(`/api/contacts/${selectedId}/timeline`).then(setTimeline);
    apiFetch(`/api/contacts/${selectedId}/tags`).then(setSelectedTagIds);
  }, [selectedId]);

  const stageName = (id: string) => stages.find((s) => s.id === id)?.name ?? "—";
  const stageColor = (id: string) => STAGE_COLORS[Math.max(0, stages.findIndex((s) => s.id === id)) % STAGE_COLORS.length];
  const tagColor = (id: string) => tags.find((t) => t.id === id)?.color ?? "#e5e7eb";
  const tagName = (id: string) => tags.find((t) => t.id === id)?.name ?? "";

  const dupIds = useMemo(() => new Set(duplicates.flatMap((d) => d.contactIds)), [duplicates]);
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts.filter(
      (c) =>
        (!filters.stage || c.pipeline_stage_id === filters.stage) &&
        (!filters.tag || c.tag_ids.includes(filters.tag)) &&
        (!q || c.name.toLowerCase().includes(q) || (c.email ?? "").toLowerCase().includes(q))
    );
  }, [contacts, filters, search]);

  if (!session) return null;

  const selected = contacts.find((c) => c.id === selectedId) ?? null;
  const filterCount = (filters.stage ? 1 : 0) + (filters.tag ? 1 : 0);
  // Ready-made views (like the design's "Booked this week" / "Needs follow-up"), built from the stages
  // and tags this workspace actually has, followed by the ones the user saved.
  const stageId = (name: string) => stages.find((s) => s.name.toLowerCase() === name)?.id;
  const tagId = (name: string) => tags.find((t) => t.name.toLowerCase() === name)?.id;
  const presetViews: SavedView[] = [
    tagId("hot") ? { id: "p:hot", name: "Hot leads", stage: "", tag: tagId("hot")! } : null,
    stageId("booked") ? { id: "p:booked", name: "Booked", stage: stageId("booked")!, tag: "" } : null,
    stageId("contacted") ? { id: "p:follow", name: "Needs follow-up", stage: stageId("contacted")!, tag: "" } : null,
  ].filter((v): v is SavedView => v !== null);
  const activeViewObj = [...presetViews, ...views].find((v) => v.id === activeView);

  function removeView(id: string) {
    const next = views.filter((v) => v.id !== id);
    setViews(next);
    if (activeView === id) {
      setActiveView("");
      setFilters({ stage: "", tag: "" });
    }
    try {
      localStorage.setItem(VIEWS_KEY, JSON.stringify(next));
    } catch {
      /* views just won't persist */
    }
  }

  function pickView(v: SavedView) {
    const off = activeView === v.id; // choosing the active view again switches it off
    setFilters(off ? { stage: "", tag: "" } : { stage: v.stage, tag: v.tag });
    setActiveView(off ? "" : v.id);
    setViewsOpen(false);
  }
  const fieldValues: Record<string, string> = selected ? JSON.parse(selected.custom_fields || "{}") : {};

  // ---- actions
  async function patchContact(id: string, body: Record<string, unknown>) {
    await apiFetch(`/api/contacts/${id}`, { method: "PATCH", body: JSON.stringify(body) });
    await refresh();
  }

  // Board drag and drop: update the card straight away, then save; roll back if the save fails.
  async function dropOnStage(id: string, stageId: string) {
    const lead = contacts.find((c) => c.id === id);
    if (!lead || lead.pipeline_stage_id === stageId) return;
    setContacts((list) => list.map((c) => (c.id === lead.id ? { ...c, pipeline_stage_id: stageId } : c)));
    try {
      await apiFetch(`/api/contacts/${lead.id}`, { method: "PATCH", body: JSON.stringify({ pipelineStageId: stageId }) });
      flash(`Moved ${lead.name} to ${stageName(stageId)}`);
      refresh();
    } catch (err) {
      setContacts((list) => list.map((c) => (c.id === lead.id ? lead : c)));
      flash((err as Error).message);
    }
  }

  dropRef.current = dropOnStage;

  function startDrag(e: React.PointerEvent<HTMLElement>, id: string) {
    if (e.button !== 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const grab = { sx: e.clientX, sy: e.clientY, dx: e.clientX - rect.left, dy: e.clientY - rect.top, w: rect.width, started: false };
    const stageAt = (x: number, y: number) => (document.elementFromPoint(x, y)?.closest("[data-stage-id]") as HTMLElement | null)?.dataset.stageId ?? null;

    const move = (ev: PointerEvent) => {
      if (!grab.started) {
        if (Math.hypot(ev.clientX - grab.sx, ev.clientY - grab.sy) < 5) return;
        grab.started = true;
        document.body.style.cursor = "grabbing";
        document.body.style.userSelect = "none";
      }
      setDrag({ id, x: ev.clientX - grab.dx, y: ev.clientY - grab.dy, w: grab.w });
      setOverStage(stageAt(ev.clientX, ev.clientY));
      const board = boardRef.current?.getBoundingClientRect();
      if (board && boardRef.current) {
        if (ev.clientX > board.right - 60) boardRef.current.scrollLeft += 14;
        else if (ev.clientX < board.left + 60) boardRef.current.scrollLeft -= 14;
      }
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      if (!grab.started) return;
      suppressClick.current = true; // the click that follows a drag shouldn't open the lead
      setTimeout(() => (suppressClick.current = false), 0);
      const stageId = stageAt(ev.clientX, ev.clientY);
      setDrag(null);
      setOverStage(null);
      if (stageId) dropRef.current(id, stageId);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }

  async function addNote() {
    if (!note.trim() || !selectedId) return;
    await apiFetch(`/api/contacts/${selectedId}/notes`, { method: "POST", body: JSON.stringify({ body: note }) });
    setNote("");
    apiFetch(`/api/contacts/${selectedId}/timeline`).then(setTimeline);
  }

  async function toggleTag(tagId: string) {
    if (!selectedId) return;
    const applied = selectedTagIds.includes(tagId);
    await apiFetch(`/api/contacts/${selectedId}/tags/${tagId}`, { method: applied ? "DELETE" : "POST" });
    setSelectedTagIds(await apiFetch(`/api/contacts/${selectedId}/tags`));
    refresh();
  }

  async function createTag(e: React.FormEvent) {
    e.preventDefault();
    if (!newTagName.trim() || !selectedId) return;
    let tag: Tag;
    try {
      tag = await apiFetch("/api/tags", { method: "POST", body: JSON.stringify({ name: newTagName.trim() }) });
    } catch (err) {
      return flash((err as Error).message);
    }
    setNewTagName("");
    setTags((prev) => [...prev, tag]);
    await apiFetch(`/api/contacts/${selectedId}/tags/${tag.id}`, { method: "POST" });
    setSelectedTagIds(await apiFetch(`/api/contacts/${selectedId}/tags`));
    refresh();
  }

  function openAdd(stageId = "") {
    setAdd({ name: "", email: "", phone: "", stageId: stageId || stages[0]?.id || "" });
    setAddError(null);
    setModal("add");
  }

  async function submitAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!add.name.trim()) return setAddError("Enter a name.");
    try {
      await apiFetch("/api/contacts", {
        method: "POST",
        body: JSON.stringify({
          name: add.name.trim(),
          email: add.email.trim() || undefined,
          phone: add.phone.trim() || undefined,
          pipelineStageId: add.stageId || undefined,
          source: "manual",
        }),
      });
      setModal(null);
      flash("Lead added");
      refresh();
    } catch (err) {
      setAddError((err as Error).message);
    }
  }

  async function exportCsv() {
    const res = await fetch(`${API_BASE}/api/contacts/export`, { credentials: "include" });
    if (!res.ok) return flash("Export failed");
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = "leadreev-leads.csv";
    a.click();
    URL.revokeObjectURL(url);
    flash(`Exported ${contacts.length} leads to leadreev-leads.csv`);
  }

  async function chooseFile(file: File) {
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.length > 0);
    const cells = (l: string) => l.split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
    const headers = cells(lines[0] ?? "");
    const rows = lines.slice(1).map(cells);
    setCsv({ fileName: file.name, text, headers, rows });
    const guess = (h: string): "name" | "email" | "phone" | "skip" =>
      /e-?mail/i.test(h) ? "email" : /phone|mobile|tel/i.test(h) ? "phone" : /name/i.test(h) ? "name" : "skip";
    setMapping(Object.fromEntries(headers.map((h) => [h, guess(h)])));
  }

  async function confirmImport() {
    if (!csv) return;
    const col = (f: string) => csv.headers.find((h) => mapping[h] === f);
    const name = col("name");
    if (!name) return flash("Match a column to Name first");
    setImporting(true);
    try {
      const result = await apiFetch("/api/contacts/import", {
        method: "POST",
        body: JSON.stringify({ csv: csv.text, columnMap: { name, email: col("email"), phone: col("phone") } }),
      });
      setModal(null);
      setCsv(null);
      flash(`${result.imported} leads imported${result.skipped ? `, ${result.skipped} skipped` : ""}`);
      refresh();
    } catch (err) {
      flash((err as Error).message);
    } finally {
      setImporting(false);
    }
  }

  const dupPair = duplicates[0]?.contactIds.slice(0, 2).map((id) => contacts.find((c) => c.id === id)) ?? [];
  const [recA, recB] = dupPair;

  async function confirmMerge() {
    if (!recA || !recB) return;
    const chosen = (k: string) => (pick[k] === "a" ? recA : recB);
    await patchContact(recA.id, {
      name: chosen("name").name,
      pipelineStageId: chosen("stage").pipeline_stage_id,
      ...(chosen("source").source ? { source: chosen("source").source } : {}),
      ...(chosen("phone").phone ? { phone: chosen("phone").phone } : {}),
    });
    await apiFetch("/api/contacts/merge", { method: "POST", body: JSON.stringify({ primaryId: recA.id, duplicateId: recB.id }) });
    setModal(null);
    setPick({ name: "a", stage: "a", source: "a", phone: "a" });
    flash("Merged 2 leads into 1");
    refresh();
  }

  function saveView() {
    const name = [stages.find((s) => s.id === filters.stage)?.name, tagName(filters.tag)].filter(Boolean).join(" · ") || "Custom view";
    const next = [...views, { id: `v${Date.now()}`, name, ...filters }];
    setViews(next);
    setActiveView(next[next.length - 1].id);
    try {
      localStorage.setItem(VIEWS_KEY, JSON.stringify(next));
    } catch {
      /* views just won't persist */
    }
    setViewsOpen(false);
    flash(`Saved view "${name}"`);
  }

  const cardBody = (c: Contact) => (
    <>
    <Avatar name={c.name} />
    <div className="flex flex-col gap-1 min-w-0">
      <div className="text-sm font-semibold truncate">{c.name}</div>
      {c.tag_ids.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {c.tag_ids.map((id) => <TagPill key={id} id={id} />)}
        </div>
      )}
      <div className="text-[13px] font-medium text-muted">Active {shortDate(c.updated_at)}</div>
    </div>
    </>
  );

  function TagPill({ id }: { id: string }) {
    return (
      <span className="rounded-full px-2 py-0.5 text-[13px] font-medium text-ink whitespace-nowrap" style={{ background: tagColor(id) }}>
        {tagName(id)}
      </span>
    );
  }

  const fPill = (active: boolean) => `px-3 py-1 rounded-full text-[13px] font-medium ${active ? "bg-ink text-white" : "bg-surface-card text-ink"}`;

  return (
    <div className="relative">
      <div className="min-h-16 py-2 pl-4 pr-16 sm:pl-6 sm:pr-20 lg:pl-8 relative border-b border-hairline flex flex-wrap items-center justify-between gap-x-4 gap-y-2 shrink-0">
        <div className="text-[22px] font-semibold tracking-[-0.3px]">Leads / CRM</div>
        <div className="flex flex-wrap items-center gap-3">
          <button className={BTN} onClick={() => { setCsv(null); setModal("import"); }}>Import</button>
          <button className={BTN} onClick={exportCsv}>Export</button>
          <button className={BTN_DARK} onClick={() => openAdd()}>Add lead</button>
        </div>
        <div className="absolute right-4 sm:right-6 lg:right-8 top-1/2 -translate-y-1/2"><NotificationBell /></div>
      </div>

      <div className="p-4 sm:p-6 flex flex-col gap-4">
        <div className="relative z-[4] flex items-center justify-between flex-wrap gap-3">
          <SegmentedControl value={view} onChange={setView} options={[{ value: "board", label: "Board" }, { value: "list", label: "List" }]} />

          <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
            <SearchInput label="Search leads" placeholder="Search leads" value={search} onChange={setSearch} className="w-full sm:w-60" />

            <div className="relative">
              <button
                onClick={() => { setFilterOpen((o) => !o); setViewsOpen(false); }}
                className={`h-10 px-5 flex items-center gap-2 rounded-lg border bg-canvas text-sm font-semibold leading-none ${filterOpen ? "border-ink" : "border-hairline"}`}
              >
                <span>Filter</span>
                {filterCount > 0 && <span className="bg-ink text-white rounded-full px-2 py-0.5 text-[13px] font-medium leading-[1.4]">{filterCount}</span>}
              </button>
              {filterOpen && (
                <div className="absolute right-0 top-12 w-80 p-4 bg-canvas border border-hairline rounded-xl shadow-[0_4px_12px_rgba(0,0,0,0.08)] flex flex-col gap-4">
                  <div className="flex flex-col gap-2">
                    <div className="text-[13px] font-medium text-muted">Stage</div>
                    <div className="flex flex-wrap gap-2">
                      <button className={fPill(!filters.stage)} onClick={() => { setFilters({ ...filters, stage: "" }); setActiveView(""); }}>All</button>
                      {stages.map((s) => (
                        <button key={s.id} className={fPill(filters.stage === s.id)} onClick={() => { setFilters({ ...filters, stage: filters.stage === s.id ? "" : s.id }); setActiveView(""); }}>
                          {s.name}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-col gap-2">
                    <div className="text-[13px] font-medium text-muted">Tag</div>
                    <div className="flex flex-wrap gap-2">
                      <button className={fPill(!filters.tag)} onClick={() => { setFilters({ ...filters, tag: "" }); setActiveView(""); }}>All</button>
                      {tags.map((t) => (
                        <button key={t.id} className={fPill(filters.tag === t.id)} onClick={() => { setFilters({ ...filters, tag: filters.tag === t.id ? "" : t.id }); setActiveView(""); }}>
                          {t.name}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <button className="py-2 text-sm font-semibold text-muted" onClick={() => { setFilters({ stage: "", tag: "" }); setActiveView(""); }}>Clear</button>
                    <button className={BTN_DARK} onClick={() => setFilterOpen(false)}>Done</button>
                  </div>
                </div>
              )}
            </div>

            <div className="relative">
              <button
                aria-haspopup="menu"
                onClick={() => { setViewsOpen((o) => !o); setFilterOpen(false); }}
                className={`h-10 pl-5 pr-4 flex items-center gap-2 rounded-lg border bg-canvas text-sm font-semibold leading-none ${viewsOpen ? "border-ink" : "border-hairline"}`}
              >
                <span>{activeViewObj ? activeViewObj.name : "Views"}</span>
                <Icon name="chevronDown" />
              </button>
              {viewsOpen && (
                <div className="absolute right-0 top-12 w-72 p-2 bg-canvas border border-hairline rounded-xl shadow-[0_4px_12px_rgba(0,0,0,0.08)] flex flex-col gap-0.5">
                  <div className="px-3 pt-2 pb-1 text-[13px] font-medium text-muted">Saved views</div>
                  {[...presetViews, ...views].map((v) => (
                    <div key={v.id} className="group flex items-center rounded-md hover:bg-blue-500/10">
                      <button
                        onClick={() => pickView(v)}
                        className="grow min-w-0 flex items-center justify-between gap-3 px-3 py-2 text-sm text-left"
                        style={{ fontWeight: activeView === v.id ? 600 : 400 }}
                      >
                        <span className="truncate">{v.name}</span>
                        {activeView === v.id && <Icon name="check" stroke="#3b82f6" />}
                      </button>
                      {!v.id.startsWith("p:") && (
                        <button aria-label={`Delete view ${v.name}`} onClick={() => removeView(v.id)} className="mr-2 h-6 w-6 shrink-0 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 hover:bg-surface-card">
                          <Icon name="close" size={12} />
                        </button>
                      )}
                    </div>
                  ))}
                  {presetViews.length + views.length === 0 && <div className="px-3 py-2 text-sm text-muted">Filter your leads, then save the filter as a view.</div>}
                  {filterCount > 0 && (
                    <>
                      <div className="h-px bg-hairline my-1.5" />
                      <button onClick={saveView} className="flex items-center gap-2 px-3 py-2 rounded-md text-sm font-semibold text-left hover:bg-blue-500/10">
                        <Icon name="plus" />
                        <span>Save current filter as view</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {view === "board" ? (
          <ScrollArea orientation="horizontal" scrollbarVisibility="hover" viewportRef={boardRef} className="h-[calc(var(--app-h)-11rem)] min-h-96" contentClassName="flex h-full items-stretch gap-3">
            {stages.map((stage) => {
              const cards = shown.filter((c) => c.pipeline_stage_id === stage.id);
              return (
                <ScrollArea key={stage.id} data-stage-id={stage.id} scrollbarVisibility="hover"
                  className={`rounded-xl w-72 shrink-0 transition-colors ${overStage === stage.id ? "bg-hairline" : "bg-surface-card"}`} contentClassName="p-3 flex flex-col gap-3">
                  <div className="flex items-center justify-between px-1 pt-1">
                    <div className="text-base font-semibold">{stage.name}</div>
                    <div className="text-[13px] font-medium text-muted">{cards.length}</div>
                  </div>
                  <div className="flex flex-col gap-2">
                    {cards.map((c) => (
                      <button
                        key={c.id}
                        onPointerDown={(e) => startDrag(e, c.id)}
                        onClick={() => !suppressClick.current && setSelectedId(c.id)}
                        className={`w-full text-left bg-canvas border rounded-xl p-4 flex items-start gap-3 touch-none select-none ${drag?.id === c.id ? "opacity-40" : ""} ${selectedId === c.id ? "border-ink" : "border-hairline"}`}
                      >
                        {cardBody(c)}
                      </button>
                    ))}
                  </div>
                </ScrollArea>
              );
            })}
          </ScrollArea>
        ) : (
          <>
            {duplicates.length > 0 && (
              <div className="flex items-center gap-3 px-4 py-3 bg-surface-card rounded-xl">
                <div className="h-9 w-9 rounded-full bg-canvas flex items-center justify-center shrink-0">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#111111" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 8h12v12H8zM4 16V4h12" /></svg>
                </div>
                <div className="flex flex-col grow min-w-0">
                  <div className="text-sm font-semibold">{duplicates.reduce((n, d) => n + d.contactIds.length, 0)} possible duplicates found</div>
                  <div className="text-[13px] font-medium text-muted truncate">
                    {recA && recB ? `${recA.name} and ${recB.name} share the email ${duplicates[0].email}.` : "Some leads share an email address."}
                  </div>
                </div>
                <button className={BTN} onClick={() => setModal("merge")}>Review</button>
              </div>
            )}
            <DataTable
              data={shown}
              getRowId={(c) => c.id}
              onRowClick={(c) => setSelectedId(c.id)}
              getRowLabel={(c) => `Open ${c.name}`}
              rowClassName={(c) => (selectedId === c.id ? "bg-blue-500/[0.08]" : "")}
              density="compact"
              emptyMessage="No leads match this filter."
              columns={[
                {
                  key: "lead",
                  header: "Lead",
                  sortValue: (c) => c.name,
                  cell: (c) => (
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar name={c.name} />
                      <div className="flex flex-col min-w-0">
                        <div className="flex items-center gap-2">
                          <div className="text-sm font-semibold whitespace-nowrap">{c.name}</div>
                          {c.tag_ids.map((id) => <TagPill key={id} id={id} />)}
                          {dupIds.has(c.id) && (
                            <span className="bg-canvas border border-hairline rounded-full px-2 py-px text-[13px] font-medium whitespace-nowrap">Duplicate</span>
                          )}
                        </div>
                        <div className="text-[13px] font-medium text-muted truncate">{c.email ?? "—"}</div>
                      </div>
                    </div>
                  ),
                },
                {
                  key: "stage",
                  header: "Stage",
                  width: "18%",
                  sortValue: (c) => stageName(c.pipeline_stage_id),
                  cell: (c) => (
                    <span className="inline-block rounded-full px-3 py-1 text-[13px] font-medium text-ink" style={{ background: stageColor(c.pipeline_stage_id) }}>
                      {stageName(c.pipeline_stage_id)}
                    </span>
                  ),
                },
                { key: "source", header: "Source", width: "18%", hideBelow: "md", sortValue: (c) => c.source, cell: (c) => <div className="text-sm text-body">{c.source ?? "—"}</div> },
                { key: "updated", header: "Last activity", width: "18%", hideBelow: "sm", sortValue: (c) => c.updated_at, cell: (c) => <div className="text-sm text-body">{shortDate(c.updated_at)}</div> },
              ]}
            />
          </>
        )}
      </div>

      {selected && (
        <Drawer open modal={false} disablePointerDismissal onOpenChange={(o) => !o && setSelectedId(null)}>
          <Drawer.Content width="md" overlay={false} initialFocus={false}>
            <Drawer.Close />
            <Drawer.Header>
              <div className="flex items-center gap-3 min-w-0">
                <Avatar name={selected.name} />
                <div className="flex flex-col min-w-0">
                  <Drawer.Title>{selected.name}</Drawer.Title>
                  <Drawer.Description>{selected.email ?? "—"}</Drawer.Description>
                </div>
              </div>
            </Drawer.Header>

          <ScrollArea className="grow border-t border-hairline">
            <div className="p-6 flex flex-col gap-3">
              <div className="text-base font-semibold">Tags</div>
              <div className="flex flex-wrap items-center gap-2">
                {selectedTagIds.map((id) => (
                  <span key={id} className="inline-flex items-center gap-1 rounded-full pl-2 pr-1 py-0.5 text-[13px] font-medium text-ink" style={{ background: tagColor(id) }}>
                    <span>{tagName(id)}</span>
                    <button aria-label={`Remove ${tagName(id)}`} onClick={() => toggleTag(id)} className="h-4 w-4 rounded-full flex items-center justify-center">
                      <Icon name="close" size={12} />
                    </button>
                  </span>
                ))}
                <button onClick={() => setTagMenu((o) => !o)} className="px-2.5 py-0.5 rounded-full border border-dashed border-muted-soft bg-canvas text-[13px] font-medium text-muted">+ Tag</button>
              </div>
              {tagMenu && (
                <div className="p-3 border border-hairline rounded-xl flex flex-col gap-3">
                  <div className="flex flex-wrap gap-2">
                    {tags.map((t) => {
                      const on = selectedTagIds.includes(t.id);
                      return (
                        <button
                          key={t.id}
                          onClick={() => toggleTag(t.id)}
                          className={`px-3 py-0.5 rounded-full border text-[13px] font-medium text-ink ${on ? "border-ink" : "border-transparent"}`}
                          style={{ background: tagColor(t.id) }}
                        >
                          {t.name}
                        </button>
                      );
                    })}
                  </div>
                  <form onSubmit={createTag} className="flex gap-2">
                    <Input size="sm" placeholder="New tag" value={newTagName} onChange={(e) => setNewTagName(e.target.value)} className="grow" />
                    <button type="submit" className="h-9 px-3 rounded-lg border border-hairline text-sm font-semibold">Add</button>
                  </form>
                </div>
              )}
            </div>

            <div className="p-6 border-t border-hairline-soft flex flex-col gap-3">
              <div className="text-base font-semibold">Details</div>
              <EditRow label="Name" value={selected.name} onSave={(v) => (v.trim() ? patchContact(selected.id, { name: v.trim() }) : flash("Name can't be empty"))} />
              <EditRow label="Email" value={selected.email ?? ""} type="email" placeholder="Add email" onSave={(v) => patchContact(selected.id, { email: v.trim() })} />
              <EditRow label="Phone" value={selected.phone ?? ""} type="tel" placeholder="Add phone" onSave={(v) => patchContact(selected.id, { phone: v.trim() })} />
              <div className="flex justify-between items-center gap-3 text-sm">
                <span className="text-muted">Stage</span>
                <Select
                  value={selected.pipeline_stage_id}
                  onChange={(e) => patchContact(selected.id, { pipelineStageId: e.target.value }).then(() => apiFetch(`/api/contacts/${selected.id}/timeline`).then(setTimeline))}
                  className="rounded-full px-3 py-1 text-[13px] font-medium text-ink outline-none cursor-pointer"
                  style={{ background: stageColor(selected.pipeline_stage_id) }}
                >
                  {stages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </Select>
              </div>
            </div>

            <div className="p-6 border-t border-hairline-soft flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div className="text-base font-semibold">Custom fields</div>
                <a href="/dashboard/settings?tab=fields" className="py-2 text-sm font-semibold">Manage fields</a>
              </div>
              <EditRow label="Source" value={selected.source ?? ""} placeholder="Add source" onSave={(v) => patchContact(selected.id, { source: v.trim() })} />
              {fieldDefs.map((f) => (
                <EditRow
                  key={selected.id + f.id}
                  label={f.name}
                  value={fieldValues[f.name] ?? ""}
                  type={f.type === "number" ? "number" : "text"}
                  options={f.type === "dropdown" ? f.options : undefined}
                  placeholder="Add value"
                  onSave={(next) => patchContact(selected.id, { customFields: { ...fieldValues, [f.name]: next.trim() } })}
                />
              ))}
            </div>

            <div className="p-6 border-t border-hairline-soft flex flex-col gap-4">
              <div className="text-base font-semibold">Activity</div>
              <div className="flex gap-2">
                <input
                  aria-label="Add a note"
                  placeholder="Add a note about this lead"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && addNote()}
                  className={`grow min-w-0 ${FIELD}`}
                />
                <button className={BTN_DARK} onClick={addNote}>Add</button>
              </div>
              <div className="flex flex-col">
                {[...timeline.notes.map((n) => ({ ...n, kind: "note" as const })), ...timeline.activity.map((a) => ({ ...a, kind: "activity" as const }))]
                  .sort((a, b) => b.created_at - a.created_at)
                  .map((e, i, all) => (
                    <div key={e.id} className="flex gap-3">
                      <div className="flex flex-col items-center shrink-0">
                        <div className="h-7 w-7 rounded-full bg-surface-card flex items-center justify-center">
                          <Icon name={e.kind === "note" ? "file" : "check"} />
                        </div>
                        <div className="w-px grow min-h-4 my-1" style={{ background: i === all.length - 1 ? "transparent" : "#e5e7eb" }} />
                      </div>
                      <div className="flex flex-col pb-3 min-w-0">
                        <div className="text-sm">
                          {e.kind === "note" ? `Note added: ${e.body}` : (ACTIVITY_LABEL[e.type ?? ""] ?? (e.type ?? "").replaceAll("_", " "))}
                        </div>
                        <div className="text-[13px] font-medium text-muted-soft">{fullTime(e.created_at)}</div>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </ScrollArea>
          </Drawer.Content>
        </Drawer>
      )}

      {modal === "add" && (
        <DialogShell onClose={() => setModal(null)}>
          <form onSubmit={submitAdd} role="dialog" aria-label="Add lead" className="w-120 bg-canvas border border-hairline rounded-2xl shadow-[0_4px_12px_rgba(0,0,0,0.08)] flex flex-col">
            <div className="px-8 py-6 border-b border-hairline flex items-center justify-between">
              <div className="text-[22px] font-semibold tracking-[-0.3px] leading-[1.3]">Add lead</div>
              <button type="button" aria-label="Close" className={ROUND} onClick={() => setModal(null)}><Icon name="close" /></button>
            </div>
            <div className="px-8 py-6 flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <label className="text-[13px] font-medium text-body">Name</label>
                <Input autoFocus value={add.name} onChange={(e) => setAdd({ ...add, name: e.target.value })} />
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-[13px] font-medium text-body">Email</label>
                <Input type="email" value={add.email} onChange={(e) => setAdd({ ...add, email: e.target.value })} placeholder="Optional" />
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-[13px] font-medium text-body">Phone</label>
                <Input type="tel" value={add.phone} onChange={(e) => setAdd({ ...add, phone: e.target.value })} placeholder="Optional" />
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-[13px] font-medium text-body">Stage</label>
                <Select value={add.stageId} onChange={(e) => setAdd({ ...add, stageId: e.target.value })} className={FIELD}>
                  {stages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </Select>
              </div>
              {addError && <p className="text-[13px] text-error">{addError}</p>}
            </div>
            <div className="px-8 py-4 border-t border-hairline flex items-center justify-end gap-3">
              <button type="button" className={BTN} onClick={() => setModal(null)}>Cancel</button>
              <button type="submit" className={BTN_DARK}>Add lead</button>
            </div>
          </form>
        </DialogShell>
      )}

      {modal === "import" && (
        <DialogShell onClose={() => setModal(null)}>
          <div role="dialog" aria-label="Import leads" className="w-180 max-h-[112vh] bg-canvas border border-hairline rounded-2xl shadow-[0_4px_12px_rgba(0,0,0,0.08)] flex flex-col">
            <div className="px-8 py-6 border-b border-hairline flex items-center justify-between shrink-0">
              <div className="flex flex-col gap-1">
                <div className="text-[22px] font-semibold tracking-[-0.3px] leading-[1.3]">Import leads</div>
                <div className="text-sm text-muted">Upload a CSV, then match its columns to Leadreev fields.</div>
              </div>
              <button aria-label="Close" className={ROUND} onClick={() => setModal(null)}><Icon name="close" /></button>
            </div>
            <ScrollArea contentClassName="px-8 py-6 flex flex-col gap-6">
              {!csv ? (
                <button
                  onClick={() => fileRef.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const f = e.dataTransfer.files?.[0];
                    if (f) chooseFile(f);
                  }}
                  className="p-8 border border-dashed border-muted-soft rounded-xl bg-surface-soft flex flex-col items-center gap-3"
                >
                  <span className="h-9 w-9 rounded-full bg-canvas border border-hairline flex items-center justify-center"><Icon name="upload" /></span>
                  <span className="text-sm font-semibold">Drop a CSV file here</span>
                  <span className="text-[13px] font-medium text-muted">or click to choose a file. Up to 10,000 rows.</span>
                </button>
              ) : (
                <>
                  <div className="px-4 py-3 border border-hairline rounded-xl flex items-center gap-3">
                    <div className="h-9 w-9 rounded-full bg-surface-card flex items-center justify-center shrink-0"><Icon name="file" /></div>
                    <div className="flex flex-col grow min-w-0">
                      <div className="text-sm font-semibold truncate">{csv.fileName}</div>
                      <div className="text-[13px] font-medium text-muted">{csv.rows.length} rows, {csv.headers.length} columns</div>
                    </div>
                    <button className="py-2 text-sm font-semibold" onClick={() => setCsv(null)}>Remove</button>
                  </div>
                  <div className="flex flex-col gap-3">
                    <div className="text-base font-semibold">Match columns</div>
                    <DataTable
                      data={csv.headers.map((h, i) => ({ h, i }))}
                      getRowId={({ h, i }) => h + i}
                      density="compact"
                      columns={[
                        { key: "col", header: "CSV column", width: "28%", cell: ({ h }) => <div className="text-sm font-medium truncate">{h}</div> },
                        { key: "first", header: "First row", width: "34%", cell: ({ i }) => <div className="text-sm text-muted truncate">{csv.rows[0]?.[i] ?? ""}</div> },
                        {
                          key: "field",
                          header: "Leadreev field",
                          cell: ({ h }) => (
                            <Select
                              aria-label={`Field for ${h}`}
                              value={mapping[h] ?? "skip"}
                              onChange={(e) => setMapping({ ...mapping, [h]: e.target.value as "name" | "email" | "phone" | "skip" })}
                              className={FIELD}
                            >
                              <option value="name">Name</option>
                              <option value="email">Email</option>
                              <option value="phone">Phone</option>
                              <option value="skip">Skip column</option>
                            </Select>
                          ),
                        },
                      ]}
                    />
                  </div>
                </>
              )}
              <input
                ref={fileRef}
                type="file"
                accept=".csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) chooseFile(f);
                  e.target.value = "";
                }}
              />
            </ScrollArea>
            <div className="px-8 py-4 border-t border-hairline flex items-center justify-end gap-3 shrink-0">
              <button className={BTN} onClick={() => setModal(null)}>Cancel</button>
              <button
                onClick={confirmImport}
                disabled={!csv || importing}
                className={`${BTN_DARK} disabled:bg-surface-card disabled:text-muted-soft`}
              >
                {csv ? `Import ${csv.rows.length} leads` : "Import leads"}
              </button>
            </div>
          </div>
        </DialogShell>
      )}

      {modal === "merge" && recA && recB && (
        <DialogShell onClose={() => setModal(null)}>
          <div role="dialog" aria-label="Review duplicates" className="w-[880px] max-w-[95vw] bg-canvas border border-hairline rounded-2xl shadow-[0_4px_12px_rgba(0,0,0,0.08)] flex flex-col">
            <div className="px-8 py-6 border-b border-hairline flex items-center justify-between">
              <div className="flex flex-col gap-1">
                <div className="text-[22px] font-semibold tracking-[-0.3px] leading-[1.3]">Merge duplicate leads</div>
                <div className="text-sm text-muted">These two leads share {duplicates[0].email}. Pick the value to keep for each field.</div>
              </div>
              <button aria-label="Close" className={ROUND} onClick={() => setModal(null)}><Icon name="close" /></button>
            </div>
            <div className="px-8 py-6 flex flex-col gap-3">
              <div className="grid grid-cols-[120px_1fr_1fr] gap-3 items-center">
                <div />
                {[recA, recB].map((r, i) => (
                  <div key={r.id} className="flex items-center gap-3">
                    <Avatar name={r.name} />
                    <div className="flex flex-col">
                      <div className="text-sm font-semibold">Record {i === 0 ? "A" : "B"}</div>
                      <div className="text-[13px] font-medium text-muted">Created {shortDate(r.created_at)}</div>
                    </div>
                  </div>
                ))}
              </div>
              {(
                [
                  ["name", "Name", (r: Contact) => r.name],
                  ["stage", "Stage", (r: Contact) => stageName(r.pipeline_stage_id)],
                  ["source", "Source", (r: Contact) => r.source ?? "—"],
                  ["phone", "Phone", (r: Contact) => r.phone ?? "—"],
                ] as const
              ).map(([key, label, get]) => {
                const a = get(recA);
                const b = get(recB);
                const same = a === b;
                const cell = (side: "a" | "b", value: string) => {
                  const on = same || pick[key] === side;
                  return (
                    <button
                      onClick={() => setPick({ ...pick, [key]: side })}
                      className={`h-10 px-3.5 flex items-center justify-between text-left rounded-lg border text-sm font-medium ${on ? "bg-surface-card border-ink" : "bg-canvas border-hairline"}`}
                    >
                      <span>{value}</span>
                      {on && <Icon name="check" />}
                    </button>
                  );
                };
                return (
                  <div key={key} className="grid grid-cols-[120px_1fr_1fr] gap-3 items-center">
                    <div className="text-[13px] font-medium text-muted">{label}</div>
                    {cell("a", a)}
                    {cell("b", b)}
                  </div>
                );
              })}
            </div>
            <div className="px-8 py-4 border-t border-hairline flex items-center justify-between gap-3">
              <div className="text-[13px] font-medium text-muted">Notes, activity and tags from both records are kept.</div>
              <div className="flex gap-3">
                <button className={BTN} onClick={() => setModal(null)}>Cancel</button>
                <button className={BTN_DARK} onClick={confirmMerge}>Merge leads</button>
              </div>
            </div>
          </div>
        </DialogShell>
      )}

      {drag && (() => {
        const lead = contacts.find((c) => c.id === drag.id);
        return lead ? (
          <div
            className="fixed z-50 pointer-events-none bg-canvas border border-ink rounded-xl p-4 flex items-start gap-3 shadow-[0_8px_24px_rgba(0,0,0,0.18)] rotate-1"
            style={{ left: drag.x, top: drag.y, width: drag.w }}
          >
            {cardBody(lead)}
          </div>
        ) : null;
      })()}

      {toast && (
        <div role="status" className="fixed left-1/2 bottom-6 z-40 -translate-x-1/2 px-5 py-3 bg-ink text-white rounded-lg shadow-[0_4px_12px_rgba(0,0,0,0.08)] text-sm font-medium">
          {toast}
        </div>
      )}
    </div>
  );
}
