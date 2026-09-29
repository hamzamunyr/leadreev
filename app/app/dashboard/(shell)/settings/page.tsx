"use client";

import { Fragment, useEffect, useState } from "react";
import Link from "next/link";
import { initializePaddle, type Paddle } from "@paddle/paddle-js";
import { useSession } from "@/lib/useSession";
import { apiFetch } from "@/lib/api";
import { Card, Button, Input, Textarea, Badge, Avatar, Icon, IconButton, Toggle } from "@/components/ui";
import { isHexColor } from "@/lib/color";
import { Tabs, TabsContent } from "@/components/Tabs";
import { TableOfContents } from "@/components/TableOfContents";
import { NotificationBell } from "@/components/NotificationBell";
import { ColorPicker } from "@/components/ColorPicker";
import { Select } from "@/components/Select";
import { dialogs } from "@/components/Dialog";

type Tab = "profile" | "basic" | "availability" | "pipeline" | "tags" | "fields" | "forms" | "billing" | "integrations";

const DAYS = [
  { key: "mon", label: "Monday" },
  { key: "tue", label: "Tuesday" },
  { key: "wed", label: "Wednesday" },
  { key: "thu", label: "Thursday" },
  { key: "fri", label: "Friday" },
  { key: "sat", label: "Saturday" },
  { key: "sun", label: "Sunday" },
];
type DayHours = { on: boolean; start: string; end: string };
const DEFAULT_HOURS: Record<string, DayHours> = Object.fromEntries(
  DAYS.map((d) => [d.key, { on: !["sat", "sun"].includes(d.key), start: "09:00", end: "17:00" }])
);
const TIMEZONES: string[] = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.("timeZone") ?? ["UTC"];

const CATS: { id: Tab; label: string; heading: string; sub: string; group?: string }[] = [
  { id: "profile", label: "Profile", heading: "Profile", sub: "How you appear to your team and on your booking pages." },
  { id: "basic", group: "Booking", label: "Basic", heading: "Basic", sub: "The details visitors see on your booking page." },
  { id: "availability", group: "Booking", label: "Availability", heading: "Availability", sub: "Set the days, hours and time zone people can book you in." },
  { id: "pipeline", label: "Pipeline", heading: "Pipeline", sub: "The stages your leads move through in Leads / CRM." },
  { id: "tags", label: "Tags", heading: "Tags", sub: "Labels you can put on leads. Each tag has its own name and colour." },
  { id: "fields", label: "Custom fields", heading: "Custom fields", sub: "Extra details you can record on every lead." },
  { id: "forms", label: "Forms", heading: "Forms", sub: "Customize how your shareable forms look." },
  { id: "billing", label: "Billing", heading: "Billing", sub: "Your plan, payment method and invoices." },
  { id: "integrations", label: "Integrations", heading: "Integrations", sub: "Connect the tools you already use." },
];

interface EventType {
  id: string;
  name: string;
  slug: string;
  duration_minutes: number;
  description: string | null;
  location_type: "video" | "google_meet" | "phone" | "in_person";
  add_to_calendar?: number;
  form_id?: string | null;
  color?: string;
  color_secondary?: string;
  color_text?: string;
  color_card?: string;
}
const slugify = (v: string) => v.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");


interface TagRow {
  id: string;
  name: string;
  color: string;
}

interface FormRow {
  id: string;
  name: string;
  color: string;
  color_secondary: string;
  color_text: string;
  color_card: string;
}

const COLOR_PRESETS = ["#292929", "#3b82f6", "#8b5cf6", "#10b981", "#f97316", "#ec4899"];

// Colour field for the booking link and forms: the shared ColorPicker with a short explanation under it.
function ColorField({ label, hint, value, onChange, presets }: { label: string; hint: string; value: string; onChange: (v: string) => void; presets: string[] }) {
  return <ColorPicker label={label} helperText={hint} value={value} onChange={onChange} presets={presets} />;
}

const MAIN_PRESETS = ["#292929", "#3b82f6", "#8b5cf6", "#10b981", "#f97316", "#ec4899"];
const TEXT_PRESETS = ["#111111", "#292929", "#1e3a8a", "#4c1d95", "#064e3b", "#ffffff"];
const CARD_PRESETS = ["#ffffff", "#f8fafc", "#eff6ff", "#faf5ff", "#f0fdf4", "#111111"];
const TINT_PRESETS = ["#f5f5f5", "#dbeafe", "#ede9fe", "#d1fae5", "#ffedd5", "#fce7f3"];

// One row per form: pick an accent colour and save it.
function FormColorRow({ form, onSaved }: { form: FormRow; onSaved: () => void }) {
  const saved = { main: form.color ?? "#292929", tint: form.color_secondary ?? "#f5f5f5", text: form.color_text ?? "#111111", card: form.color_card ?? "#ffffff" };
  const [c, setC] = useState(saved);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const changed = (Object.keys(saved) as (keyof typeof saved)[]).some((k) => c[k].toLowerCase() !== saved[k].toLowerCase());

  async function save() {
    if (![c.main, c.tint, c.text, c.card].every(isHexColor)) return setState("error");
    setState("saving");
    try {
      await apiFetch(`/api/forms/${form.id}`, {
        method: "PATCH",
        body: JSON.stringify({ color: c.main, colorSecondary: c.tint, colorText: c.text, colorCard: c.card }),
      });
      setState("saved");
      onSaved();
      setTimeout(() => setState("idle"), 2000);
    } catch {
      setState("error");
    }
  }

  return (
    <div className="flex flex-col gap-5 px-4 py-4">
      <div className="flex items-center justify-between gap-3">
        <div className="text-sm font-medium truncate">{form.name}</div>
        <div className="flex items-center gap-3 shrink-0">
          {state === "saved" && <span className="text-sm text-success">Saved</span>}
          {state === "error" && <span className="text-sm text-error">Use hex colors like #292929</span>}
          <Button onClick={save} disabled={!changed || state === "saving"} className="h-8 px-3">{state === "saving" ? "Saving…" : "Save"}</Button>
        </div>
      </div>
      <ColorField label="Main color" hint="Submit button and the highlight around a field you're typing in." value={c.main} onChange={(v) => setC({ ...c, main: v })} presets={MAIN_PRESETS} />
      <ColorField label="Secondary color" hint="Field backgrounds, the page background and the card's shadow." value={c.tint} onChange={(v) => setC({ ...c, tint: v })} presets={TINT_PRESETS} />
      <ColorField label="Text color" hint="The color of the writing on the form." value={c.text} onChange={(v) => setC({ ...c, text: v })} presets={TEXT_PRESETS} />
      <ColorField label="Card color" hint="The background of the card that holds the form." value={c.card} onChange={(v) => setC({ ...c, card: v })} presets={CARD_PRESETS} />
    </div>
  );
}

interface ContactField {
  id: string;
  name: string;
  type: "text" | "number" | "dropdown";
  options: string[];
}

interface PipelineStage {
  id: string;
  name: string;
  position: number;
}

interface Subscription {
  plan: "free" | "pro" | "growth";
  status: string;
}

const PLANS = [
  { id: "free", name: "Free", price: "$0/mo" },
  { id: "pro", name: "Pro", price: "$25/mo" },
  { id: "growth", name: "Growth", price: "$59/mo" },
] as const;

export default function SettingsPage() {
  const session = useSession();
  const [tab, setTab] = useState<Tab>("profile");
  const [sub, setSub] = useState<Subscription | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [paddle, setPaddle] = useState<Paddle | null>(null);
  const [paddlePriceIds, setPaddlePriceIds] = useState<{ pro: string; growth: string } | null>(null);
  const [bio, setBio] = useState("");
  const [savingBio, setSavingBio] = useState(false);
  const [bioSaved, setBioSaved] = useState(false);
  const [portalLoading, setPortalLoading] = useState(false);
  const [hours, setHours] = useState<Record<string, DayHours>>(DEFAULT_HOURS);
  const [timezone, setTimezone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
  const [bufferMinutes, setBufferMinutes] = useState(0);
  const [maxPerDay, setMaxPerDay] = useState(0);
  const [eventTypes, setEventTypes] = useState<EventType[]>([]);
  const [etId, setEtId] = useState("new");
  const [etName, setEtName] = useState("");
  const [etSlug, setEtSlug] = useState("");
  const [slugState, setSlugState] = useState<"idle" | "checking" | "ok" | "taken">("idle");
  const [etDuration, setEtDuration] = useState(30);
  const [etDescription, setEtDescription] = useState("");
  const [etLocation, setEtLocation] = useState<EventType["location_type"]>("video");
  const [etAddToCalendar, setEtAddToCalendar] = useState(true);
  const [etColor, setEtColor] = useState("#292929");
  const [etTint, setEtTint] = useState("#f5f5f5");
  const [etText, setEtText] = useState("#111111");
  const [etCard, setEtCard] = useState("#ffffff");
  const [forms, setForms] = useState<{ id: string; name: string }[]>([]);
  const [etFormOn, setEtFormOn] = useState(false);
  const [etFormId, setEtFormId] = useState("");
  const [calendar, setCalendar] = useState<{ connected: boolean; email: string | null } | null>(null);
  const [etSaving, setEtSaving] = useState(false);
  const [etMsg, setEtMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [etCopied, setEtCopied] = useState(false);
  const [formList, setFormList] = useState<FormRow[]>([]);
  const [fieldList, setFieldList] = useState<ContactField[]>([]);
  const [newField, setNewField] = useState({ name: "", type: "text" as ContactField["type"], options: "" });
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [tagList, setTagList] = useState<TagRow[]>([]);
  const [tagUse, setTagUse] = useState<Record<string, number>>({});
  const [newTag, setNewTag] = useState("");
  const [tagError, setTagError] = useState<string | null>(null);
  const [stages, setStages] = useState<PipelineStage[]>([]);
  const [leadCounts, setLeadCounts] = useState<Record<string, number>>({});
  const [newStage, setNewStage] = useState("");
  const [removing, setRemoving] = useState<{ id: string; moveTo: string } | null>(null);
  const [stageError, setStageError] = useState<string | null>(null);
  const [savingAvail, setSavingAvail] = useState(false);
  const [availSaved, setAvailSaved] = useState(false);
  const [availConfigured, setAvailConfigured] = useState(true);
  const [availError, setAvailError] = useState<string | null>(null);

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tab");
    if (t === "availability" || t === "basic" || t === "pipeline" || t === "tags" || t === "fields" || t === "forms") setTab(t);
  }, []);

  function pickEventType(id: string, list: EventType[] = eventTypes) {
    const et = list.find((e) => e.id === id);
    setEtId(et ? et.id : "new");
    setEtName(et?.name ?? "");
    setEtSlug(et?.slug ?? "");
    setEtDuration(et?.duration_minutes ?? 30);
    setEtDescription(et?.description ?? "");
    setEtLocation(et?.location_type ?? "google_meet");
    setEtAddToCalendar(et ? et.add_to_calendar !== 0 : true);
    setEtColor(et?.color ?? "#292929");
    setEtTint(et?.color_secondary ?? "#f5f5f5");
    setEtText(et?.color_text ?? "#111111");
    setEtCard(et?.color_card ?? "#ffffff");
    setEtFormOn(Boolean(et?.form_id));
    setEtFormId(et?.form_id ?? "");
    setEtMsg(null);
  }

  useEffect(() => {
    if (!session) return;
    apiFetch("/api/forms").then(setForms).catch(() => {});
    apiFetch("/api/google/status").then(setCalendar).catch(() => setCalendar({ connected: false, email: null }));
    apiFetch("/api/event-types")
      .then((list: EventType[]) => {
        setEventTypes(list);
        pickEventType(list[0]?.id ?? "new", list);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  // Debounced check that the chosen booking URL is free (across all workspaces).
  useEffect(() => {
    const slug = slugify(etSlug);
    if (!slug) return setSlugState("idle");
    setSlugState("checking");
    const t = setTimeout(() => {
      apiFetch(`/api/event-types/slug-available?slug=${encodeURIComponent(slug)}${etId !== "new" ? `&exceptId=${etId}` : ""}`)
        .then((r) => setSlugState(r.available ? "ok" : "taken"))
        .catch(() => setSlugState("idle"));
    }, 350);
    return () => clearTimeout(t);
  }, [etSlug, etId]);

  const bookingPath = (id: string) => `/book/${eventTypes.find((e) => e.id === id)?.slug || id}`;

  async function loadStages() {
    const [list, contacts]: [PipelineStage[], { pipeline_stage_id: string }[]] = await Promise.all([apiFetch("/api/pipeline-stages"), apiFetch("/api/contacts")]);
    setStages(list);
    const counts: Record<string, number> = {};
    for (const c of contacts) counts[c.pipeline_stage_id] = (counts[c.pipeline_stage_id] ?? 0) + 1;
    setLeadCounts(counts);
  }

  useEffect(() => {
    if (session) loadStages().catch(() => {});
  }, [session]);

  async function loadForms() {
    setFormList(await apiFetch("/api/forms"));
  }

  useEffect(() => {
    if (session) loadForms().catch(() => {});
  }, [session]);

  async function loadFields() {
    setFieldList(await apiFetch("/api/contact-fields"));
  }

  useEffect(() => {
    if (session) loadFields().catch(() => {});
  }, [session]);

  async function addField(e: React.FormEvent) {
    e.preventDefault();
    setFieldError(null);
    if (!newField.name.trim()) return;
    try {
      await apiFetch("/api/contact-fields", {
        method: "POST",
        body: JSON.stringify({ name: newField.name, type: newField.type, options: newField.options.split(",") }),
      });
      setNewField({ name: "", type: "text", options: "" });
      await loadFields();
    } catch (err) {
      setFieldError((err as Error).message);
    }
  }

  async function removeField(f: ContactField) {
    if (!(await dialogs.confirm({ title: `Delete the "${f.name}" field?`, description: "It will no longer appear on leads.", confirmLabel: "Delete", danger: true }))) return;
    setFieldError(null);
    try {
      await apiFetch(`/api/contact-fields/${f.id}`, { method: "DELETE" });
      await loadFields();
    } catch (err) {
      setFieldError((err as Error).message);
    }
  }

  async function loadTags() {
    const [list, contacts]: [TagRow[], { tag_ids: string[] }[]] = await Promise.all([apiFetch("/api/tags"), apiFetch("/api/contacts")]);
    setTagList(list);
    const use: Record<string, number> = {};
    for (const c of contacts) for (const id of c.tag_ids ?? []) use[id] = (use[id] ?? 0) + 1;
    setTagUse(use);
  }

  useEffect(() => {
    if (session) loadTags().catch(() => {});
  }, [session]);

  const allColorsUsed = tagList.length >= 12; // the API hands out one of 12 colours per tag

  async function addTag(e: React.FormEvent) {
    e.preventDefault();
    setTagError(null);
    if (!newTag.trim()) return;
    try {
      await apiFetch("/api/tags", { method: "POST", body: JSON.stringify({ name: newTag }) });
      setNewTag("");
      await loadTags();
    } catch (err) {
      setTagError((err as Error).message);
    }
  }

  async function removeTag(t: TagRow) {
    const n = tagUse[t.id] ?? 0;
    if (!(await dialogs.confirm({ title: `Delete "${t.name}"?`, description: n ? `It will be removed from ${n} ${n === 1 ? "lead" : "leads"}.` : undefined, confirmLabel: "Delete", danger: true }))) return;
    setTagError(null);
    try {
      await apiFetch(`/api/tags/${t.id}`, { method: "DELETE" });
      await loadTags();
    } catch (err) {
      setTagError((err as Error).message);
    }
  }

  async function stageAction(run: () => Promise<unknown>) {
    setStageError(null);
    try {
      await run();
      await loadStages();
    } catch (err) {
      setStageError((err as Error).message);
    }
  }

  const renameStage = (st: PipelineStage, name: string) => {
    if (!name.trim() || name.trim() === st.name) return setStages((l) => l.map((x) => (x.id === st.id ? st : x)));
    return stageAction(() => apiFetch(`/api/pipeline-stages/${st.id}`, { method: "PATCH", body: JSON.stringify({ name }) }));
  };

  const moveStage = (index: number, dir: -1 | 1) => {
    const ids = stages.map((x) => x.id);
    [ids[index], ids[index + dir]] = [ids[index + dir], ids[index]];
    return stageAction(() => apiFetch("/api/pipeline-stages/order", { method: "PUT", body: JSON.stringify({ ids }) }));
  };

  async function saveEventType() {
    setEtMsg(null);
    if (!etName.trim()) return setEtMsg({ ok: false, text: "Give it a title." });
    const slug = slugify(etSlug || etName);
    if (!slug) return setEtMsg({ ok: false, text: "Enter a URL." });
    if (slugState === "taken") return setEtMsg({ ok: false, text: "That URL is not available. Try another." });
    if (![etColor, etTint, etText, etCard].every(isHexColor)) return setEtMsg({ ok: false, text: "Colors must be hex values like #292929." });
    if (etFormOn && !etFormId) return setEtMsg({ ok: false, text: "Pick a form, or turn the form off." });
    setEtSaving(true);
    try {
      const body = JSON.stringify({ name: etName.trim(), slug, durationMinutes: etDuration, description: etDescription.trim() || undefined, locationType: etLocation, addToCalendar: etAddToCalendar, formId: etFormOn ? etFormId : null, color: etColor, colorSecondary: etTint, colorText: etText, colorCard: etCard });
      const saved: EventType =
        etId === "new"
          ? await apiFetch("/api/event-types", { method: "POST", body })
          : await apiFetch(`/api/event-types/${etId}`, { method: "PATCH", body });
      const list = etId === "new" ? [...eventTypes, saved] : eventTypes.map((e) => (e.id === saved.id ? saved : e));
      setEventTypes(list);
      pickEventType(saved.id, list);
      setEtMsg({ ok: true, text: "Saved" });
    } catch (err) {
      setEtMsg({ ok: false, text: (err as Error).message });
    } finally {
      setEtSaving(false);
    }
  }

  useEffect(() => {
    if (!session) return;
    apiFetch("/api/availability")
      .then((a) => {
        if (!a?.weekly_hours) return setAvailConfigured(false);
        const parsed: Record<string, [string, string][]> = JSON.parse(a.weekly_hours);
        setHours(Object.fromEntries(DAYS.map((d) => {
          const r = parsed[d.key]?.[0];
          return [d.key, r ? { on: true, start: r[0], end: r[1] } : { ...DEFAULT_HOURS[d.key], on: false }];
        })));
        setTimezone(a.timezone || "UTC");
        setBufferMinutes(a.buffer_minutes ?? 0);
        setMaxPerDay(a.max_bookings_per_day ?? 0);
      })
      .catch(() => {});
  }, [session]);

  useEffect(() => {
    if (session) apiFetch("/api/billing/subscription").then(setSub);
  }, [session]);

  useEffect(() => {
    if (!session) return;
    apiFetch("/api/billing/checkout/paddle/config")
      .then(async (config: { clientToken: string; environment: "sandbox" | "production"; priceIds: { pro: string; growth: string } }) => {
        const instance = await initializePaddle({ token: config.clientToken, environment: config.environment });
        if (instance) setPaddle(instance);
        setPaddlePriceIds(config.priceIds);
      })
      .catch(() => {
        // Paddle not configured on this deployment — the billing tab just won't offer it.
      });
  }, [session]);

  useEffect(() => {
    if (session) apiFetch("/auth/profile").then((p) => setBio(p.bio ?? ""));
  }, [session]);

  if (!session) return null;
  const cur = CATS.find((c) => c.id === tab)!;

  async function saveBio() {
    setSavingBio(true);
    await apiFetch("/auth/profile", { method: "PATCH", body: JSON.stringify({ bio }) });
    setSavingBio(false);
    setBioSaved(true);
    setTimeout(() => setBioSaved(false), 2000);
  }

  async function saveAvailability() {
    setAvailError(null);
    const bad = DAYS.find((d) => hours[d.key].on && hours[d.key].start >= hours[d.key].end);
    if (bad) return setAvailError(`${bad.label}: the end time must be after the start time.`);
    setSavingAvail(true);
    try {
      const weeklyHours = Object.fromEntries(DAYS.filter((d) => hours[d.key].on).map((d) => [d.key, [[hours[d.key].start, hours[d.key].end]]]));
      await apiFetch("/api/availability", { method: "PUT", body: JSON.stringify({ weeklyHours, timezone, bufferMinutes, maxBookingsPerDay: maxPerDay || undefined }) });
      setAvailConfigured(true);
      setAvailSaved(true);
      setTimeout(() => setAvailSaved(false), 2000);
    } catch (err) {
      setAvailError((err as Error).message);
    } finally {
      setSavingAvail(false);
    }
  }

  async function connectGoogle() {
    try {
      const { url } = await apiFetch("/api/google/connect");
      window.location.assign(url);
    } catch (err) {
      dialogs.alert((err as Error).message);
    }
  }

  async function openBillingPortal() {
    setCheckoutError(null);
    setPortalLoading(true);
    try {
      const { url } = await apiFetch("/api/billing/portal");
      window.location.assign(url);
    } catch (err) {
      setCheckoutError((err as Error).message);
    } finally {
      setPortalLoading(false);
    }
  }

  async function upgrade(plan: "pro" | "growth") {
    setCheckoutError(null);
    if (!paddle || !paddlePriceIds) {
      setCheckoutError("Billing isn't available yet — try again in a moment.");
      return;
    }
    paddle.Checkout.open({
      items: [{ priceId: paddlePriceIds[plan], quantity: 1 }],
      customer: session ? { email: session.email } : undefined,
      customData: { organizationId: session!.organizationId },
      settings: { successUrl: `${window.location.origin}/dashboard/settings` },
    });
  }

  return (
    <div>
      <div className="h-16 pl-8 pr-20 relative border-b border-hairline flex items-center gap-3 shrink-0">
        <div className="text-[22px] font-semibold tracking-[-0.3px]">Settings</div>
        <div className="absolute right-8 top-1/2 -translate-y-1/2"><NotificationBell /></div>
      </div>

      <Tabs orientation="vertical" value={tab} onValueChange={(v) => setTab(v as Tab)} className="flex-row! gap-0!">
        <div className="w-56 shrink-0 p-4">
          <TableOfContents title="Settings" label="Settings sections">
            {CATS.map((c, i) =>
              !c.group ? (
                <TableOfContents.Item key={c.id} id={c.id} active={tab === c.id} onClick={() => setTab(c.id)}>{c.label}</TableOfContents.Item>
              ) : CATS[i - 1]?.group !== c.group ? (
                <TableOfContents.Group key={c.id} label={c.group}>
                  {CATS.filter((x) => x.group === c.group).map((x) => (
                    <TableOfContents.Item key={x.id} id={x.id} indent active={tab === x.id} onClick={() => setTab(x.id)}>{x.label}</TableOfContents.Item>
                  ))}
                </TableOfContents.Group>
              ) : null
            )}
          </TableOfContents>
        </div>

        <div className="flex-1 p-8 flex flex-col gap-8">
          <div className="flex flex-col gap-1">
            <h1 className="text-[28px] font-semibold tracking-[-0.5px]">{cur.heading}</h1>
            <div className="text-base text-muted">{cur.sub}</div>
          </div>

          <TabsContent value="profile">
            <div className="w-160 flex flex-col gap-6">
              <div className="flex items-center gap-4">
                <Avatar name={`user-${session.userId}`} size={48} />
                <div className="flex flex-col gap-1 grow">
                  <div className="text-base font-semibold">Profile photo</div>
                  <div className="text-sm text-muted">Generated once for your account. It never changes.</div>
                </div>
              </div>
              <div className="h-px bg-hairline" />
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium">Email</label>
                <Input value={session.email} disabled />
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium">Bio</label>
                <Textarea placeholder="A line about you, shown on your booking page" className="h-24" value={bio} onChange={(e) => setBio(e.target.value)} />
              </div>
              <div className="flex items-center gap-3">
                <Button className="self-start" onClick={saveBio} disabled={savingBio}>{savingBio ? "Saving…" : "Save changes"}</Button>
                {bioSaved && <span className="text-sm text-success">Saved</span>}
              </div>
            </div>
          </TabsContent>

          <TabsContent value="basic">
            <div className="w-160 flex flex-col gap-6">
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium">Event type</label>
                <Select
                  value={etId}
                  onChange={(e) => pickEventType(e.target.value)}
                  className="h-10 rounded-lg border border-hairline bg-canvas px-3 text-sm"
                >
                  {eventTypes.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                  <option value="new">+ New event type</option>
                </Select>
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium">Title</label>
                <Input
                  value={etName}
                  placeholder="30 min meeting"
                  onChange={(e) => {
                    setEtName(e.target.value);
                    if (etId === "new") setEtSlug(slugify(e.target.value));
                  }}
                />
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium">Description</label>
                <Textarea className="h-24" placeholder="A quick video meeting." value={etDescription} onChange={(e) => setEtDescription(e.target.value)} />
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium">URL</label>
                <div className={`flex items-center rounded-lg border overflow-hidden ${slugState === "taken" ? "border-error" : "border-hairline"}`}>
                  <span className="px-3 h-10 flex items-center bg-surface-soft text-sm text-muted border-r border-hairline whitespace-nowrap">
                    {typeof window !== "undefined" ? window.location.host : ""}/book/
                  </span>
                  <input value={etSlug} onChange={(e) => setEtSlug(slugify(e.target.value))} placeholder="30min" className="flex-1 h-10 px-3 text-sm outline-none bg-canvas" />
                </div>
                {slugState === "ok" && <div className="text-sm text-success">Available</div>}
                {slugState === "taken" && <div className="text-sm text-error">That URL is not available. Try another.</div>}
                {slugState === "checking" && <div className="text-sm text-muted">Checking…</div>}
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium">Duration</label>
                <div className="flex items-center gap-3">
                  <Input type="number" min={5} max={480} step={5} value={etDuration} onChange={(e) => setEtDuration(Number(e.target.value))} className="w-32" />
                  <span className="text-sm text-muted">minutes</span>
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium">Location</label>
                <Select
                  value={etLocation}
                  onChange={(e) => setEtLocation(e.target.value as EventType["location_type"])}
                  className="h-10 rounded-lg border border-hairline bg-canvas px-3 text-sm"
                >
                  <option value="google_meet">Google Meet</option>
                  <option value="video">Video call</option>
                  <option value="phone">Phone call</option>
                  <option value="in_person">In person</option>
                </Select>
              </div>
              <ColorField
                label="Main color"
                hint="Selected date, buttons and hover highlights on your booking page."
                value={etColor}
                onChange={setEtColor}
                presets={MAIN_PRESETS}
              />
              <ColorField
                label="Secondary color"
                hint="Available days and times, the page background and the card's shadow."
                value={etTint}
                onChange={setEtTint}
                presets={TINT_PRESETS}
              />
              <ColorField
                label="Text color"
                hint="The color of the writing on your booking page."
                value={etText}
                onChange={setEtText}
                presets={TEXT_PRESETS}
              />
              <ColorField
                label="Card color"
                hint="The background of the booking card that holds the calendar."
                value={etCard}
                onChange={setEtCard}
                presets={CARD_PRESETS}
              />
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium">Booking form</label>
                <label className="flex items-center gap-3 text-sm">
                  <Toggle checked={etFormOn} onChange={setEtFormOn} />
                  Ask guests to fill in a form after picking a time
                </label>
                {etFormOn &&
                  (forms.length === 0 ? (
                    <div className="text-sm text-muted">
                      You haven&apos;t created a form yet. <Link href="/dashboard/forms" className="underline">Create one in Forms</Link>, then come back.
                    </div>
                  ) : (
                    <Select
                      value={etFormId}
                      onChange={(e) => setEtFormId(e.target.value)}
                      className="h-10 rounded-lg border border-hairline bg-canvas px-3 text-sm"
                    >
                      <option value="">Select a form…</option>
                      {forms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                    </Select>
                  ))}
                {etFormOn && <div className="text-sm text-muted">Name and email are already asked, so those questions are skipped. Answers appear under that form&apos;s Responses.</div>}
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium">Add to calendar</label>
                {calendar?.connected ? (
                  <>
                    <label className="flex items-center gap-3 text-sm">
                      <Toggle checked={etAddToCalendar} onChange={setEtAddToCalendar} />
                      Add new bookings to {calendar.email ?? "my Google Calendar"}
                    </label>
                    <div className="text-sm text-muted">Bookings are added to your calendar with the guest invited, so you are the organizer.</div>
                  </>
                ) : (
                  <div className="flex items-center gap-3">
                    <Button variant="secondary" onClick={connectGoogle}>Connect Google Calendar</Button>
                    <span className="text-sm text-muted">Connect a calendar to add bookings to it automatically.</span>
                  </div>
                )}
              </div>
              <div className="flex items-center gap-3 flex-wrap">
                <Button onClick={saveEventType} disabled={etSaving}>{etSaving ? "Saving…" : "Save"}</Button>
                {etId !== "new" && (
                  <>
                    <a href={bookingPath(etId)} target="_blank" rel="noreferrer"><Button variant="secondary">View booking page</Button></a>
                    <Button
                      variant="secondary"
                      onClick={() => {
                        navigator.clipboard.writeText(`${window.location.origin}${bookingPath(etId)}`);
                        setEtCopied(true);
                        setTimeout(() => setEtCopied(false), 2000);
                      }}
                    >
                      {etCopied ? "Link copied" : "Copy link"}
                    </Button>
                  </>
                )}
                {etMsg && <span className={`text-sm ${etMsg.ok ? "text-success" : "text-error"}`}>{etMsg.text}</span>}
              </div>
            </div>
          </TabsContent>

          <TabsContent value="availability">
            <div className="w-160 flex flex-col gap-6">
              {!availConfigured && (
                <div className="rounded-lg bg-surface-card px-4 py-3 text-sm">
                  Your availability isn&apos;t saved yet, so your booking page shows no times. Check the hours below and press Save availability.
                </div>
              )}
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium">Time zone</label>
                <Select
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="h-10 rounded-lg border border-hairline bg-canvas px-3 text-sm"
                >
                  {(TIMEZONES.includes(timezone) ? TIMEZONES : [timezone, ...TIMEZONES]).map((z) => (
                    <option key={z} value={z}>{z.replace(/_/g, " ")}</option>
                  ))}
                </Select>
                <div className="text-sm text-muted">Your hours below are in this time zone. Visitors see them converted to their own.</div>
              </div>
              <div className="flex flex-col divide-y divide-hairline border border-hairline rounded-xl">
                {DAYS.map((d) => {
                  const h = hours[d.key];
                  const set = (patch: Partial<DayHours>) => setHours({ ...hours, [d.key]: { ...h, ...patch } });
                  return (
                    <div key={d.key} className="flex items-center gap-4 px-4 py-3">
                      <label className="flex items-center gap-3 w-36 text-sm font-medium">
                        <Toggle checked={h.on} onChange={(on) => set({ on })} label={d.label} />
                        {d.label}
                      </label>
                      {h.on ? (
                        <div className="flex items-center gap-2">
                          <Input type="time" value={h.start} onChange={(e) => set({ start: e.target.value })} className="w-32" />
                          <span className="text-muted">to</span>
                          <Input type="time" value={h.end} onChange={(e) => set({ end: e.target.value })} className="w-32" />
                        </div>
                      ) : (
                        <span className="text-sm text-muted-soft">Unavailable</span>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="grid grid-cols-2 gap-6">
                <div className="flex flex-col gap-2">
                  <label className="text-sm font-medium">Buffer between meetings (min)</label>
                  <Input type="number" min={0} value={bufferMinutes} onChange={(e) => setBufferMinutes(Math.max(0, Number(e.target.value)))} />
                </div>
                <div className="flex flex-col gap-2">
                  <label className="text-sm font-medium">Max bookings per day</label>
                  <Input type="number" min={0} value={maxPerDay} onChange={(e) => setMaxPerDay(Math.max(0, Number(e.target.value)))} />
                  <div className="text-sm text-muted">0 = no limit</div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Button className="self-start" onClick={saveAvailability} disabled={savingAvail}>{savingAvail ? "Saving…" : "Save availability"}</Button>
                {availSaved && <span className="text-sm text-success">Saved</span>}
                {availError && <span className="text-sm text-error">{availError}</span>}
              </div>
            </div>
          </TabsContent>

          <TabsContent value="pipeline">
            <div className="w-160 flex flex-col gap-6">
              <div className="flex flex-col divide-y divide-hairline border border-hairline rounded-xl">
                {stages.map((st, i) => (
                  <div key={st.id} className="px-4 py-3 flex flex-col gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex flex-col">
                        <button aria-label="Move up" disabled={i === 0} onClick={() => moveStage(i, -1)} className="h-5 w-6 flex items-center justify-center disabled:opacity-30 rotate-180"><Icon name="chevronDown" size={14} /></button>
                        <button aria-label="Move down" disabled={i === stages.length - 1} onClick={() => moveStage(i, 1)} className="h-5 w-6 flex items-center justify-center disabled:opacity-30"><Icon name="chevronDown" size={14} /></button>
                      </div>
                      <input
                        defaultValue={st.name}
                        key={st.id + st.name}
                        onBlur={(e) => renameStage(st, e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                        className="grow min-w-0 h-10 px-3 rounded-lg border border-hairline bg-canvas text-sm outline-none focus:border-ink"
                      />
                      <span className="text-sm text-muted w-16 text-right">{leadCounts[st.id] ?? 0} {(leadCounts[st.id] ?? 0) === 1 ? "lead" : "leads"}</span>
                      <IconButton
                        icon="trash"
                        label={`Delete ${st.name}`}
                        disabled={stages.length <= 1}
                        onClick={async () => {
                          if ((leadCounts[st.id] ?? 0) === 0) {
                            if (await dialogs.confirm({ title: `Delete the "${st.name}" stage?`, confirmLabel: "Delete", danger: true })) stageAction(() => apiFetch(`/api/pipeline-stages/${st.id}`, { method: "DELETE" }));
                          } else {
                            setRemoving({ id: st.id, moveTo: stages.find((x) => x.id !== st.id)!.id });
                          }
                        }}
                      />
                    </div>
                    {removing?.id === st.id && (
                      <div className="flex items-center gap-3 flex-wrap rounded-lg bg-surface-card px-3 py-2 text-sm">
                        <span>Move {leadCounts[st.id]} {leadCounts[st.id] === 1 ? "lead" : "leads"} to</span>
                        <Select
                          value={removing.moveTo}
                          onChange={(e) => setRemoving({ id: st.id, moveTo: e.target.value })}
                          className="h-8 rounded-md border border-hairline bg-canvas px-2 text-sm"
                        >
                          {stages.filter((x) => x.id !== st.id).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                        </Select>
                        <Button
                          className="h-8 px-3"
                          onClick={() => stageAction(() => apiFetch(`/api/pipeline-stages/${st.id}?moveTo=${removing.moveTo}`, { method: "DELETE" })).then(() => setRemoving(null))}
                        >
                          Move and delete
                        </Button>
                        <button className="text-muted" onClick={() => setRemoving(null)}>Cancel</button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
              <form
                className="flex gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newStage.trim()) return;
                  stageAction(() => apiFetch("/api/pipeline-stages", { method: "POST", body: JSON.stringify({ name: newStage }) })).then(() => setNewStage(""));
                }}
              >
                <Input placeholder="New stage name" value={newStage} onChange={(e) => setNewStage(e.target.value)} />
                <Button type="submit">Add stage</Button>
              </form>
              {stageError && <p className="text-sm text-error">{stageError}</p>}
              <p className="text-sm text-muted">Stages appear as columns in Leads / CRM, left to right in this order. New leads land in the first stage.</p>
            </div>
          </TabsContent>

          <TabsContent value="tags">
            <div className="w-160 flex flex-col gap-6">
              {tagList.length > 0 && (
                <div className="flex flex-col divide-y divide-hairline border border-hairline rounded-xl">
                  {tagList.map((t) => (
                    <div key={t.id} className="flex items-center gap-3 px-4 py-3">
                      <span className="rounded-full px-3 py-0.5 text-[13px] font-medium text-ink" style={{ background: t.color }}>{t.name}</span>
                      <span className="grow" />
                      <span className="text-sm text-muted">{tagUse[t.id] ?? 0} {(tagUse[t.id] ?? 0) === 1 ? "lead" : "leads"}</span>
                      <IconButton icon="trash" label={`Delete ${t.name}`} onClick={() => removeTag(t)} />
                    </div>
                  ))}
                </div>
              )}
              {tagList.length === 0 && <p className="text-sm text-muted">No tags yet. Add your first one below.</p>}
              {allColorsUsed ? (
                <p className="text-sm text-muted">You&apos;ve reached the limit of 12 tags. Delete one to add another.</p>
              ) : (
                <form onSubmit={addTag} className="flex flex-col gap-3">
                  <div className="flex gap-3">
                    <Input placeholder="New tag name" value={newTag} maxLength={30} onChange={(e) => setNewTag(e.target.value)} />
                    <Button type="submit">Add tag</Button>
                  </div>
                </form>
              )}
              {tagError && <p className="text-sm text-error">{tagError}</p>}
            </div>
          </TabsContent>

          <TabsContent value="forms">
            <div className="w-160 flex flex-col gap-6">
              {formList.length === 0 ? (
                <p className="text-sm text-muted">
                  You haven&apos;t created a form yet. <Link href="/dashboard/forms" className="underline">Create one in Forms</Link>.
                </p>
              ) : (
                <>
                  <div className="text-sm text-muted">Choose the colors of the form people fill in. It uses the same four colors as your booking page.</div>
                  <div className="flex flex-col divide-y divide-hairline border border-hairline rounded-xl">
                    {formList.map((f) => <FormColorRow key={f.id} form={f} onSaved={() => loadForms()} />)}
                  </div>
                </>
              )}
            </div>
          </TabsContent>

          <TabsContent value="fields">
            <div className="w-160 flex flex-col gap-6">
              <div className="flex flex-col divide-y divide-hairline border border-hairline rounded-xl">
                {fieldList.map((f) => (
                  <div key={f.id} className="flex items-center gap-3 px-4 py-3">
                    <div className="flex flex-col min-w-0 grow">
                      <span className="text-sm font-medium">{f.name}</span>
                      {f.type === "dropdown" && <span className="text-[13px] text-muted truncate">{f.options.join(", ")}</span>}
                    </div>
                    <span className="rounded-full bg-surface-card px-3 py-0.5 text-[13px] font-medium capitalize">{f.type}</span>
                    <IconButton icon="trash" label={`Delete ${f.name}`} onClick={() => removeField(f)} />
                  </div>
                ))}
                {fieldList.length === 0 && <div className="px-4 py-6 text-sm text-muted">No custom fields. Add one below.</div>}
              </div>
              <form onSubmit={addField} className="p-4 border border-hairline rounded-xl bg-surface-soft flex flex-col gap-4">
                <div className="flex flex-col gap-2">
                  <label htmlFor="cf-name" className="text-[13px] font-medium text-body">Field name</label>
                  <Input id="cf-name" placeholder="Company size" maxLength={40} value={newField.name} onChange={(e) => setNewField({ ...newField, name: e.target.value })} />
                </div>
                <div className="flex flex-col gap-2">
                  <div className="text-[13px] font-medium text-body">Type</div>
                  <div className="flex items-center self-start bg-canvas rounded-full p-1.5 gap-1 border border-hairline">
                    {(["text", "number", "dropdown"] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setNewField({ ...newField, type: t })}
                        className={`px-3 py-1 rounded-lg text-[13px] font-medium ${newField.type === t ? "bg-ink text-white" : "text-muted"}`}
                      >
                        {t[0].toUpperCase() + t.slice(1)}
                      </button>
                    ))}
                  </div>
                </div>
                {newField.type === "dropdown" && (
                  <div className="flex flex-col gap-2">
                    <label htmlFor="cf-options" className="text-[13px] font-medium text-body">Options, comma separated</label>
                    <Input id="cf-options" placeholder="Small, Medium, Large" value={newField.options} onChange={(e) => setNewField({ ...newField, options: e.target.value })} />
                  </div>
                )}
                <Button type="submit" className="self-start">Add field</Button>
              </form>
              {fieldError && <p className="text-sm text-error">{fieldError}</p>}
              <p className="text-sm text-muted">These fields show up on every lead in Leads / CRM. Deleting one hides it; values already saved on leads are kept.</p>
            </div>
          </TabsContent>

          <TabsContent value="billing">
            <div className="w-[720px] flex flex-col gap-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                {PLANS.map((p) => {
                  const isCurrent = sub?.plan === p.id;
                  return (
                    <Card key={p.id} bordered={!isCurrent} className={isCurrent ? "bg-[#101010] text-white" : ""}>
                      <div className="flex items-center justify-between">
                        <div className="text-lg font-semibold tracking-[-0.3px]">{p.name}</div>
                        {isCurrent && <Badge color="white">Current plan</Badge>}
                      </div>
                      <div className="text-[28px] font-semibold tracking-[-0.5px] mt-2">{p.price}</div>
                      {p.id !== "free" && !isCurrent && (
                        <Button variant="secondary" className="mt-4 w-full" onClick={() => upgrade(p.id)}>Upgrade</Button>
                      )}
                    </Card>
                  );
                })}
              </div>
              {sub && sub.plan !== "free" && (
                <div className="flex items-center gap-3">
                  <Button variant="secondary" onClick={openBillingPortal} disabled={portalLoading}>
                    {portalLoading ? "Opening…" : "Manage billing"}
                  </Button>
                  <span className="text-sm text-muted">Update your payment method, view invoices, or cancel.</span>
                </div>
              )}
              {checkoutError && <p className="text-sm text-muted">{checkoutError}</p>}
            </div>
          </TabsContent>

          <TabsContent value="integrations">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {[
                { name: "Google Calendar", desc: "Sync bookings and block busy times.", live: true, onConnect: connectGoogle },
                { name: "Resend", desc: "Send transactional booking emails. Configured by the account owner via a server secret.", live: false },
                { name: "Zapier", desc: "Send lead events to other tools.", live: false },
              ].map((app) => (
                <Card key={app.name}>
                  <div className="flex items-center justify-between mb-4">
                    <div className="h-9 w-9 rounded-full bg-surface-card flex items-center justify-center" />
                    <Badge color="gray">Not connected</Badge>
                  </div>
                  <div className="text-base font-semibold">{app.name}</div>
                  <div className="text-sm text-muted mt-1">{app.desc}</div>
                  {app.live ? (
                    <Button variant="secondary" className="mt-4 w-full" onClick={app.onConnect}>Connect</Button>
                  ) : (
                    <Button variant="secondary" className="mt-4 w-full" disabled>Coming soon</Button>
                  )}
                </Card>
              ))}
            </div>
          </TabsContent>
        </div>
      </Tabs>
    </div>
  );
}
