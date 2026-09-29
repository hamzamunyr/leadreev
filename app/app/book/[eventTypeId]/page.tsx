"use client";

import { useEffect, useMemo, useState, use } from "react";
import { API_BASE } from "@/lib/api";
import { onAccent } from "@/lib/color";
import { useEmbedMode } from "@/lib/useEmbedMode";
import { FormFields, type FormField } from "@/components/FormFields";
import { Button, Input, Icon, IconButton, Avatar } from "@/components/ui";

import { ScrollArea } from "@/components/ScrollArea";
interface PublicEventType {
  id: string;
  name: string;
  durationMinutes: number;
  description: string | null;
  locationType: "video" | "google_meet" | "phone" | "in_person";
  hostName: string;
  hostUserId: string;
  color: string;
  colorSecondary: string;
  colorText: string;
  colorCard: string;
  form: { title: string; subtitle: string | null; fields: FormField[] } | null;
  openWeekdays: boolean[]; // index 0 = Sunday, matches Date#getDay()
}
interface DaySlot {
  start: string;
  open: boolean;
}

const LOCATION_LABEL: Record<PublicEventType["locationType"], string> = {
  video: "Video call",
  google_meet: "Google Meet",
  phone: "Phone call",
  in_person: "In person",
};
const LOCATION_ICON: Record<PublicEventType["locationType"], "video" | "phone" | "mapPin"> = {
  video: "video",
  google_meet: "video",
  phone: "phone",
  in_person: "mapPin",
};

// A short, common list rather than every IANA zone — matches what a real visitor would scan for;
// the visitor's own detected zone is always included even if it's not on this list.
const TIMEZONES = [
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "UTC",
  "Europe/London",
  "Europe/Berlin",
  "Asia/Kolkata",
  "Asia/Tokyo",
  "Australia/Sydney",
];

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}
function tzShortLabel(tz: string) {
  try {
    const part = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "short" })
      .formatToParts(new Date())
      .find((p) => p.type === "timeZoneName");
    return part?.value ?? tz;
  } catch {
    return tz;
  }
}

export default function PublicBookingPage({ params }: { params: Promise<{ eventTypeId: string }> }) {
  const { eventTypeId } = use(params);
  const embed = useEmbedMode();
  const pad = embed ? "p-4" : "p-8"; // an embedded calendar sits inside the site's own panel, so it needs less padding
  const [eventType, setEventType] = useState<PublicEventType | null>(null);
  const [notFound, setNotFound] = useState(false);

  const [viewMonth, setViewMonth] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  });
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [slots, setSlots] = useState<DaySlot[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);

  const [timezone, setTimezone] = useState(
    typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "UTC"
  );
  const [tzOpen, setTzOpen] = useState(false);
  const [hour12, setHour12] = useState(true);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [formAnswers, setFormAnswers] = useState<Record<string, string>>({});
  const [phone, setPhone] = useState("");
  const [status, setStatus] = useState<"idle" | "confirmed" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${API_BASE}/public/book/${eventTypeId}`)
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then(setEventType)
      .catch(() => setNotFound(true));
  }, [eventTypeId]);

  useEffect(() => {
    if (!selectedDate || !eventType) return;
    let stale = false;
    setLoadingSlots(true);
    fetch(`${API_BASE}/public/book/${eventType.id}/slots?date=${selectedDate}`)
      .then((res) => res.json())
      .then((data) => !stale && setSlots((data.slots ?? []).filter((s: DaySlot) => s.open)))
      .catch(() => !stale && setSlots([]))
      .finally(() => !stale && setLoadingSlots(false));
    return () => {
      stale = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventType?.id, selectedDate]);

  const tzZones = useMemo(() => Array.from(new Set([timezone, ...TIMEZONES])), [timezone]);

  const monthGrid = useMemo(() => {
    if (!eventType) return [];
    const { year, month } = viewMonth;
    const first = new Date(year, month, 1);
    const startOffset = first.getDay(); // 0 = Sunday
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const today = todayStr();
    const cells: { key: string; label: string; dateStr: string | null; disabled: boolean; selected: boolean }[] = [];
    for (let i = 0; i < startOffset; i++) cells.push({ key: `pad-${i}`, label: "", dateStr: null, disabled: true, selected: false });
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const weekday = new Date(year, month, d).getDay();
      const disabled = dateStr < today || !eventType.openWeekdays[weekday];
      cells.push({ key: dateStr, label: String(d), dateStr, disabled, selected: dateStr === selectedDate });
    }
    return cells;
  }, [eventType, viewMonth, selectedDate]);

  const canGoPrevMonth = useMemo(() => {
    const d = new Date();
    return !(viewMonth.year === d.getFullYear() && viewMonth.month === d.getMonth());
  }, [viewMonth]);

  function pickDate(dateStr: string) {
    setSelectedDate(dateStr);
    setSelectedSlot(null);
  }

  async function confirmBooking(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSlot) return;
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/public/book/${eventType?.id ?? eventTypeId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          phone: phone || undefined,
          startAt: selectedSlot,
          formAnswers: eventType?.form ? formAnswers : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setStatus("confirmed");
    } catch (err) {
      setError((err as Error).message);
      setStatus("error");
    }
  }

  if (notFound) return <main className="p-8 text-center text-muted">This booking page doesn&apos;t exist.</main>;
  if (!eventType) return null;

  if (status === "confirmed") {
    return (
      <PageShell theme={eventType} embed={embed}>
        <div className="w-full max-w-md rounded-2xl border border-hairline bg-(--card) p-10 text-center shadow-(--card-shadow)">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-success/10">
            <Icon name="successCircle" size={28} stroke="#10b981" />
          </div>
          <h1 className="text-xl font-semibold">You&apos;re booked!</h1>
          <p className="mt-2 text-sm text-(--muted)">
            {selectedSlot && new Date(selectedSlot).toLocaleString("en-US", { dateStyle: "full", timeStyle: "short", timeZone: timezone })}
          </p>
          <p className="text-[13px] text-(--muted-soft)">{tzShortLabel(timezone)}</p>
        </div>
      </PageShell>
    );
  }
  const slotLabel = (iso: string) => {
    const t = new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12, timeZone: timezone });
    return hour12 ? t.replace(" ", "").toLowerCase() : t.replace(/^24/, "00");
  };

  const accent = eventType.color || "#292929";

  const step = selectedSlot ? "details" : "select";

  const info = (
    <div className={`w-full md:w-70 shrink-0 ${pad} border-b md:border-b-0 md:border-r border-hairline flex flex-col gap-4`}>
      {step === "details" && (
        <button type="button" onClick={() => setSelectedSlot(null)} className="flex items-center gap-1 text-sm font-medium text-(--muted) hover:text-(--text) self-start">
          <Icon name="chevronLeft" size={16} stroke="#6b7280" />
          Back
        </button>
      )}
      <div className="flex items-center gap-3">
        <Avatar name={`user-${eventType.hostUserId}`} size={36} />
        <div className="text-sm font-medium text-(--muted)">{eventType.hostName}</div>
      </div>
      <div className="text-[28px] font-semibold tracking-[-0.5px] leading-tight">{eventType.name}</div>
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2 text-sm font-medium text-(--text)">
          <Icon name="clock" stroke="#6b7280" />
          <span>{eventType.durationMinutes} min</span>
        </div>
        <div className="flex items-center gap-2 text-sm font-medium text-(--text)">
          <Icon name={LOCATION_ICON[eventType.locationType]} stroke="#6b7280" />
          <span>{LOCATION_LABEL[eventType.locationType]}</span>
        </div>
        {selectedSlot && (
          <div className="flex items-start gap-2 text-sm font-medium text-(--text)">
            <Icon name="bookings" stroke="#6b7280" />
            <span>
              {new Date(selectedSlot).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: timezone })}
              <br />
              {new Date(selectedSlot).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: timezone })} - {new Date(new Date(selectedSlot).getTime() + eventType.durationMinutes * 60000).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: timezone })}
            </span>
          </div>
        )}
        {selectedSlot && (
          <div className="flex items-center gap-2 text-sm font-medium text-(--text)">
            <Icon name="globe" stroke="#6b7280" />
            <span>{timezone}</span>
          </div>
        )}
      </div>
      {eventType.description && <div className="text-sm text-(--muted)">{eventType.description}</div>}
    </div>
  );

  if (step === "details") {
    return (
      <PageShell theme={eventType} embed={embed}>
        <div className="w-full max-w-200 flex flex-col md:flex-row rounded-2xl border border-hairline bg-(--card) shadow-(--card-shadow) overflow-hidden">
          {info}
          <form onSubmit={confirmBooking} className={`flex-1 ${pad} flex flex-col gap-5`}>
            <div className="text-lg font-semibold">Enter your details</div>
            <div className="flex flex-col gap-2">
              <label htmlFor="bp-name" className="text-sm font-medium">Your name</label>
              <Input id="bp-name" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
            </div>
            <div className="flex flex-col gap-2">
              <label htmlFor="bp-email" className="text-sm font-medium">Email address</label>
              <Input id="bp-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div className="flex flex-col gap-2">
              <label htmlFor="bp-phone" className="text-sm font-medium">Phone number <span className="text-(--muted-soft) font-normal">(optional)</span></label>
              <Input id="bp-phone" type="tel" placeholder="+1 555 123 4567" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            {eventType.form && (
              <div className="flex flex-col gap-5 pt-2 border-t border-hairline">
                <div className="text-base font-semibold pt-4">{eventType.form.title}</div>
                {eventType.form.subtitle && <p className="text-sm text-(--muted) -mt-3">{eventType.form.subtitle}</p>}
                <FormFields fields={eventType.form.fields} answers={formAnswers} set={(id, v) => setFormAnswers((a) => ({ ...a, [id]: v }))} />
              </div>
            )}
            {error && <p className="text-[13px] text-error">{error}</p>}
            <div className="flex items-center gap-3 mt-2">
              <Button type="button" variant="secondary" onClick={() => setSelectedSlot(null)}>Back</Button>
              <Button type="submit" style={{ background: accent, color: onAccent(accent) }}>Confirm booking</Button>
            </div>
          </form>
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell theme={eventType} embed={embed}>
      <div className="w-full max-w-250 flex flex-col md:flex-row rounded-2xl border border-hairline bg-(--card) shadow-(--card-shadow) overflow-hidden">
        {info}

        {/* Calendar + timezone */}
        <div className={`relative w-full md:w-100 shrink-0 ${pad} border-b md:border-b-0 md:border-r border-hairline flex flex-col gap-4`}>
          <div className="text-base font-semibold">Select a date</div>
          {!eventType.openWeekdays.some(Boolean) && (
            <div className="rounded-lg bg-surface-card px-3 py-2 text-sm text-(--muted)">
              {eventType.hostName} hasn&apos;t set their available hours yet, so no times can be booked.
            </div>
          )}
          <div className="flex items-center justify-between">
            <div className="text-base font-semibold">
              {new Date(viewMonth.year, viewMonth.month, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" })}
            </div>
            <div className="flex items-center gap-2">
              <IconButton
                icon="chevronLeft"
                label="Previous month"
                disabled={!canGoPrevMonth}
                onClick={() => setViewMonth((v) => (v.month === 0 ? { year: v.year - 1, month: 11 } : { year: v.year, month: v.month - 1 }))}
              />
              <IconButton
                icon="chevronRight"
                label="Next month"
                onClick={() => setViewMonth((v) => (v.month === 11 ? { year: v.year + 1, month: 0 } : { year: v.year, month: v.month + 1 }))}
              />
            </div>
          </div>
          <div className="grid grid-cols-7 gap-1">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((w) => (
              <div key={w} className="text-center text-[13px] font-medium text-(--muted)">{w}</div>
            ))}
            {monthGrid.map((cell) => (
              <button
                key={cell.key}
                type="button"
                disabled={cell.disabled}
                onClick={() => cell.dateStr && pickDate(cell.dateStr)}
                style={
                  cell.selected
                    ? { background: accent, color: onAccent(accent) }
                    : !cell.disabled
                      ? { background: "var(--tint)" }
                      : undefined
                }
                className={`h-10 rounded-lg text-sm font-medium ${
                  cell.selected
                    ? ""
                    : cell.disabled
                      ? "text-(--muted-soft) cursor-default"
                      : "text-(--text) hover:brightness-95"
                }`}
              >
                {cell.label}
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2 text-[13px] font-medium text-(--muted)">
              <Icon name="globe" size={16} stroke="#6b7280" />
              <span>
                Times shown in your timezone: <span className="text-(--text) font-semibold">{tzShortLabel(timezone)}</span>
              </span>
            </div>
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={tzOpen}
              onClick={() => setTzOpen((o) => !o)}
              className={`w-full h-10 px-3.5 flex items-center justify-between rounded-lg border bg-(--card) text-sm font-medium ${
                tzOpen ? "border-blue-500" : "border-hairline"
              }`}
            >
              <span className="truncate">{timezone}</span>
              <Icon name="chevronDown" size={16} stroke="#6b7280" />
            </button>
          </div>
          {tzOpen && (
            <ScrollArea
              role="listbox"
              aria-label="Time zone"
              className="absolute left-8 right-8 bottom-4 rounded-xl border border-hairline bg-(--card) shadow-(--card-shadow) z-10 max-h-64" contentClassName="p-2 flex flex-col gap-1"
            >
              {tzZones.map((tz) => (
                <button
                  key={tz}
                  type="button"
                  role="option"
                  aria-selected={tz === timezone}
                  onClick={() => {
                    setTimezone(tz);
                    setTzOpen(false);
                  }}
                  className={`h-10 px-3 flex items-center justify-between rounded-lg text-left text-sm ${
                    tz === timezone ? "bg-blue-500/10 font-semibold" : "font-medium hover:bg-surface-soft"
                  }`}
                >
                  <span className="truncate">{tz}</span>
                  {tz === timezone && <Icon name="check" size={16} stroke="#3b82f6" />}
                </button>
              ))}
            </ScrollArea>
          )}
        </div>

        {/* Times for the chosen date, like Cal.com / Calendly: appears once a date is picked */}
        {selectedDate && (
          <div className={`w-full md:w-64 shrink-0 ${pad} flex flex-col gap-4`}>
            <div className="flex items-center justify-between gap-2">
              <div className="text-base">
                <span className="font-semibold">{new Date(`${selectedDate}T00:00:00`).toLocaleDateString("en-US", { weekday: "short" })}</span>{" "}
                <span className="text-(--muted)">{ordinal(Number(selectedDate.slice(8)))}</span>
              </div>
              <div className="flex rounded-lg bg-surface-card p-1 text-sm">
                {[true, false].map((h12) => (
                  <button
                    key={String(h12)}
                    type="button"
                    onClick={() => setHour12(h12)}
                    className={`px-2.5 py-1 rounded-md ${hour12 === h12 ? "bg-(--card) font-medium shadow-sm" : "text-(--muted)"}`}
                  >
                    {h12 ? "12h" : "24h"}
                  </button>
                ))}
              </div>
            </div>
            <ScrollArea scrollbarVisibility="hover" className="max-h-[30rem]" contentClassName="flex flex-col gap-2">
              {loadingSlots && <div className="text-sm text-(--muted)">Loading times…</div>}
              {!loadingSlots && slots.length === 0 && <div className="text-sm text-(--muted)">No times available this day.</div>}
              {!loadingSlots &&
                slots.map((s) => (
                  <button
                    key={s.start}
                    type="button"
                    onClick={() => setSelectedSlot(s.start)}
                    style={{ background: "var(--tint)" }}
                    className="h-[52px] shrink-0 rounded-xl border border-transparent text-base font-medium text-(--text) hover:border-(--accent) transition-colors"
                  >
                    {slotLabel(s.start)}
                  </button>
                ))}
            </ScrollArea>
          </div>
        )}
      </div>
    </PageShell>
  );
}

function ordinal(n: number) {
  const v = n % 100;
  return n + (["th", "st", "nd", "rd"][(v - 20) % 10] || ["th", "st", "nd", "rd"][v] || "th");
}

// Four colours style the whole page: main (selected date, buttons, hover), secondary (available days and
// times, page background, card shadow), text, and the card background.
function PageShell({ children, theme, embed }: { children: React.ReactNode; theme: PublicEventType; embed: boolean }) {
  const accent = theme.color || "#292929";
  const tint = theme.colorSecondary || "#f5f5f5";
  const text = theme.colorText || "#111111";
  return (
    <div
      className={embed ? "flex items-center justify-center" : "min-h-screen flex items-center justify-center p-6 md:p-16"}
      style={
        {
          "--accent": accent,
          "--tint": tint,
          "--text": text,
          "--card": theme.colorCard || "#ffffff",
          "--muted": `color-mix(in srgb, ${text} 60%, transparent)`,
          "--muted-soft": `color-mix(in srgb, ${text} 38%, transparent)`,
          "--card-shadow": embed ? "none" : `0 8px 32px color-mix(in srgb, ${tint} 70%, black 12%)`,
          background: embed ? "transparent" : `color-mix(in srgb, ${tint} 35%, white)`,
          color: text,
        } as React.CSSProperties
      }
    >
      {children}
    </div>
  );
}
