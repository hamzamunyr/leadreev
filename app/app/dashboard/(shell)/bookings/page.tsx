"use client";

import { useEffect, useState } from "react";
import { useSession } from "@/lib/useSession";
import { apiFetch } from "@/lib/api";
import { Button, Input, Card, Badge, SegmentedControl, IconButton, EmptyState, Avatar, EmbedSnippet } from "@/components/ui";
import { NotificationBell } from "@/components/NotificationBell";
import { Select } from "@/components/Select";
import { DialogShell, dialogs } from "@/components/Dialog";
import { DatePicker } from "@/components/DatePicker";

const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16]; // 8am - 5pm, 9 rows x 72px
// The calendar body is 648px tall (9 hourly rows x 72px) as in the design, but shrinks to fit shorter
// windows instead of forcing a page scroll; block positions are percentages of it so they stay aligned.
const GRID_H = "clamp(432px, calc(var(--app-h) - 300px), 648px)";
const GRID_LINES = {
  backgroundImage: "linear-gradient(to bottom, transparent calc(100% - 1px), #f3f4f6 calc(100% - 1px))",
  backgroundSize: `100% ${100 / 9}%`,
};
const DAY_START_HOUR = 8;

interface EventType {
  id: string;
  name: string;
  slug: string;
  duration_minutes: number;
}
interface Booking {
  id: string;
  attendee_name: string;
  attendee_email: string;
  start_at: number;
  end_at: number;
  status: string;
  event_type_id: string;
  event_type_name: string | null;
  duration_minutes: number | null;
  contact_stage: string | null;
  contact_source: string | null;
  location_type: string | null;
}

function startOfWeek(d: Date) {
  const day = (d.getDay() + 6) % 7; // 0 = Monday
  const start = new Date(d);
  start.setDate(d.getDate() - day);
  start.setHours(0, 0, 0, 0);
  return start;
}

type CalView = "day" | "week" | "month";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const LOCATION_LABEL: Record<string, string> = { video: "Video call", google_meet: "Google Meet", phone: "Phone call", in_person: "In person" };

function fmtTime(ms: number) {
  const d = new Date(ms);
  const h = d.getHours();
  const m = d.getMinutes();
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}
// "9:00 – 9:45 AM" when both ends share AM/PM, otherwise "11:30 AM – 12:15 PM".
function timeRange(startMs: number, endMs: number) {
  const s = fmtTime(startMs);
  const e = fmtTime(endMs);
  return s.slice(-2) === e.slice(-2) ? `${s.slice(0, -3)} – ${e}` : `${s} – ${e}`;
}
function bookingLabel(b: { event_type_name: string | null; attendee_name: string }) {
  return `${b.event_type_name ?? "Booking"} · ${b.attendee_name.split(" ")[0]}`;
}
function isPast(b: { end_at: number }) {
  return b.end_at < Date.now();
}
// Design status chip: solid green for upcoming, outlined white once it has happened.
function StatusChip({ past }: { past: boolean }) {
  return (
    <span
      className="shrink-0 rounded-full border px-3 py-1 text-[13px] font-medium text-ink"
      style={past ? { background: "#ffffff", borderColor: "#e5e7eb" } : { background: "#34d399", borderColor: "#34d399" }}
    >
      {past ? "Completed" : "Confirmed"}
    </span>
  );
}
// Design offsets each block 2px in from its hour lines.
function blockPos(top: number, height: number) {
  return { top: `calc(${top}% + 2px)`, height: `calc(${height}% - 4px)` };
}

function startOfDay(d: Date) {
  const s = new Date(d);
  s.setHours(0, 0, 0, 0);
  return s;
}

// The 6-row-max grid a month view draws, starting on the Sunday on/before the 1st (as in the design).
function monthGrid(anchor: Date) {
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const daysInMonth = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0).getDate();
  const rows = Math.ceil((first.getDay() + daysInMonth) / 7);
  const start = new Date(first.getFullYear(), first.getMonth(), 1 - first.getDay());
  return { start, rows, cells: Array.from({ length: rows * 7 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)) };
}

// What to fetch for the view being shown — month must cover its whole visible grid, including the
// trailing/leading days of neighbouring months.
function visibleRange(view: CalView, anchor: Date) {
  if (view === "day") {
    const s = startOfDay(anchor);
    return { from: s.getTime(), to: s.getTime() + 86400000 };
  }
  if (view === "week") {
    const s = startOfWeek(anchor);
    return { from: s.getTime(), to: s.getTime() + 7 * 86400000 };
  }
  const { start, rows } = monthGrid(anchor);
  return { from: start.getTime(), to: start.getTime() + rows * 7 * 86400000 };
}

function stepAnchor(view: CalView, anchor: Date, dir: -1 | 1) {
  if (view === "day") return new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + dir);
  if (view === "week") return new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + 7 * dir);
  return new Date(anchor.getFullYear(), anchor.getMonth() + dir, 1);
}

export default function BookingsPage() {
  const session = useSession();
  const [eventTypes, setEventTypes] = useState<EventType[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [view, setView] = useState<CalView>("week");
  const [anchor, setAnchor] = useState(() => new Date());
  const [selected, setSelected] = useState<Booking | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [showEmbed, setShowEmbed] = useState(false);
  const [calendarConnected, setCalendarConnected] = useState<boolean | null>(null);
  const [nbName, setNbName] = useState("");
  const [nbEmail, setNbEmail] = useState("");
  const [nbEventType, setNbEventType] = useState("");
  const [nbDate, setNbDate] = useState("");
  const [nbTime, setNbTime] = useState("");
  const [nbNewType, setNbNewType] = useState("Discovery call");
  const [nbError, setNbError] = useState<string | null>(null);
  const [nbBusy, setNbBusy] = useState(false);

  async function refresh() {
    const range = visibleRange(view, anchor);
    const [ets, bks] = await Promise.all([
      apiFetch("/api/event-types"),
      apiFetch(`/api/bookings?from=${range.from}&to=${range.to}`),
    ]);
    setEventTypes(ets);
    setBookings(bks);
    apiFetch("/api/google/status")
      .then((s) => setCalendarConnected(s.connected))
      .catch(() => setCalendarConnected(false));
    if (ets[0] && !nbEventType) setNbEventType(ets[0].id);
  }

  useEffect(() => {
    if (session) refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, view, anchor]);

  if (!session) return null;

  async function createBooking() {
    setNbError(null);
    if (eventTypes.length === 0 && !nbNewType.trim()) return setNbError("Give the event type a name.");
    if (!nbName.trim() || !nbEmail.trim() || !nbDate || !nbTime) return setNbError("Fill in the name, email, date and time.");
    const startAt = new Date(`${nbDate}T${nbTime}`);
    if (Number.isNaN(startAt.getTime())) return setNbError("That date or time isn't valid.");
    setNbBusy(true);
    try {
      let eventTypeId = nbEventType || eventTypes[0]?.id;
      if (!eventTypeId) {
        const name = nbNewType.trim();
        const created = await apiFetch("/api/event-types", {
          method: "POST",
          body: JSON.stringify({ name, slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-") }),
        });
        eventTypeId = created.id as string;
        setNbEventType(eventTypeId);
      }
      await apiFetch("/api/bookings", {
        method: "POST",
        body: JSON.stringify({ eventTypeId, name: nbName.trim(), email: nbEmail.trim(), startAt: startAt.toISOString() }),
      });
      setShowNew(false);
      setNbName("");
      setNbEmail("");
      setNbDate("");
      setNbTime("");
      setAnchor(startAt); // jump to the booking so it's visible on the calendar
    } catch (err) {
      setNbError((err as Error).message);
    } finally {
      setNbBusy(false);
    }
  }

  async function connectGoogle() {
    try {
      const { url } = await apiFetch("/api/google/connect");
      window.location.href = url;
    } catch (err) {
      dialogs.alert((err as Error).message);
    }
  }

  const weekStart = startOfWeek(anchor);
  const weekDates = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart);
    d.setDate(weekStart.getDate() + i);
    return d;
  });

  const M3 = (d: Date) => MONTHS[d.getMonth()].slice(0, 3);
  const title = (() => {
    if (view === "day") return `${DAYS[anchor.getDay()]}, ${MONTHS[anchor.getMonth()]} ${anchor.getDate()}, ${anchor.getFullYear()}`;
    if (view === "month") return `${MONTHS[anchor.getMonth()]} ${anchor.getFullYear()}`;
    const m = weekDates[0];
    const e = weekDates[6];
    if (m.getFullYear() !== e.getFullYear()) return `${M3(m)} ${m.getDate()}, ${m.getFullYear()} – ${M3(e)} ${e.getDate()}, ${e.getFullYear()}`;
    if (m.getMonth() !== e.getMonth()) return `${M3(m)} ${m.getDate()} – ${M3(e)} ${e.getDate()}, ${e.getFullYear()}`;
    return `${M3(m)} ${m.getDate()} – ${e.getDate()}, ${e.getFullYear()}`;
  })();

  function bookingsOn(date: Date) {
    const from = startOfDay(date).getTime();
    return bookings
      .filter((b) => b.start_at >= from && b.start_at < from + 86400000 && b.status !== "cancelled")
      .sort((a, b) => a.start_at - b.start_at);
  }

  function blocksFor(date: Date) {
    const dayStart = new Date(date);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(dayStart);
    dayEnd.setDate(dayStart.getDate() + 1);
    return bookings
      .filter((b) => b.start_at >= dayStart.getTime() && b.start_at < dayEnd.getTime() && b.status !== "cancelled")
      .map((b) => {
        const start = new Date(b.start_at);
        const minutesFromStart = (start.getHours() - DAY_START_HOUR) * 60 + start.getMinutes();
        const durationMin = (b.end_at - b.start_at) / 60000;
        return { booking: b, top: (minutesFromStart / (HOURS.length * 60)) * 100, height: (durationMin / (HOURS.length * 60)) * 100 };
      });
  }

  return (
    <div>
      <div className="min-h-16 py-2 pl-4 pr-16 sm:pl-6 sm:pr-20 lg:pl-8 relative border-b border-hairline flex flex-wrap items-center justify-between gap-x-4 gap-y-2 shrink-0">
        <div className="flex items-center gap-4">
          <div className="text-[22px] font-semibold tracking-[-0.3px]">Bookings</div>
          <button
            onClick={connectGoogle}
            className="flex items-center gap-2 rounded-full border border-hairline px-3 py-1 text-[13px] font-medium"
          >
            <span className={`h-2 w-2 rounded-full ${calendarConnected ? "bg-success" : "bg-muted-soft"}`} />
            <span>{calendarConnected === null ? "Checking…" : calendarConnected ? "Calendar synced" : "Connect calendar"}</span>
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {eventTypes[0] && (
            <a href={`/book/${eventTypes[0].id}`} target="_blank" rel="noreferrer" className="hidden md:block">
              <Button variant="secondary">View booking page</Button>
            </a>
          )}
          <Button variant="secondary" onClick={() => setShowEmbed(true)} disabled={!eventTypes[0]}>
            Embed
          </Button>
          <Button onClick={() => setShowNew(true)}>New booking</Button>
        </div>
        <div className="absolute right-4 sm:right-6 lg:right-8 top-1/2 -translate-y-1/2"><NotificationBell /></div>
      </div>

      <div className="flex flex-col lg:flex-row" style={{ minHeight: 700 }}>
        <div className="flex-1 p-4 sm:p-6 flex flex-col gap-4 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <IconButton icon="chevronLeft" label={`Previous ${view}`} onClick={() => setAnchor(stepAnchor(view, anchor, -1))} />
              <IconButton icon="chevronRight" label={`Next ${view}`} onClick={() => setAnchor(stepAnchor(view, anchor, 1))} />
              <div className="text-lg font-semibold">{title}</div>
            </div>
            <SegmentedControl value={view} onChange={setView} options={[{ value: "day", label: "Day" }, { value: "week", label: "Week" }, { value: "month", label: "Month" }]} />
          </div>

          {eventTypes.length === 0 && (
            <div className="rounded-xl bg-surface-soft px-4 py-3 text-sm text-muted">
              No event types yet. Add one below to start accepting bookings; your calendar will fill in as people book.
            </div>
          )}

          {view === "month" ? (
            <MonthView
              anchor={anchor}
              bookingsOn={bookingsOn}
              onPick={setSelected}
              selectedId={selected?.id}
              onOpenDay={(d) => {
                setAnchor(d);
                setView("day");
              }}
            />
          ) : view === "day" ? (
            <div className="border border-hairline rounded-xl overflow-hidden">
              <div className="grid border-b border-hairline bg-surface-soft" style={{ gridTemplateColumns: "56px minmax(0,1fr)", height: 56 }}>
                <div />
                <div className="flex flex-col items-center justify-center gap-0.5 border-l border-hairline-soft">
                  <div className="text-[13px] font-medium text-muted">{anchor.toLocaleDateString(undefined, { weekday: "short" })}</div>
                  <div className="text-base font-semibold">{anchor.getDate()}</div>
                </div>
              </div>
              <div className="grid" style={{ gridTemplateColumns: "56px minmax(0,1fr)", height: GRID_H }}>
                <div className="flex flex-col">
                  {HOURS.map((h) => (
                    <div key={h} className="flex-1 text-right pr-2 text-[13px] font-medium text-muted-soft">
                      {h % 12 === 0 ? 12 : h % 12} {h < 12 ? "AM" : "PM"}
                    </div>
                  ))}
                </div>
                <div className="relative border-l border-hairline-soft" style={GRID_LINES}>
                  {blocksFor(anchor).map(({ booking, top, height }) => {
                    const roomy = booking.end_at - booking.start_at >= 45 * 60000;
                    const range = timeRange(booking.start_at, booking.end_at);
                    const on = selected?.id === booking.id;
                    return (
                      <button
                        key={booking.id}
                        onClick={() => setSelected(booking)}
                        style={{ ...blockPos(top, height), minHeight: 24 }}
                        className={`absolute left-1 right-1 rounded-lg border px-2 py-1 text-left overflow-hidden flex items-center gap-3 ${on ? "bg-canvas border-ink" : "bg-surface-card border-surface-card"}`}
                      >
                        {roomy && <Avatar name={booking.attendee_name} size={36} />}
                        <div className="flex flex-col gap-0.5 min-w-0 grow">
                          {roomy ? (
                            <>
                              <div className="text-[13px] font-semibold text-ink truncate">{booking.event_type_name ?? "Booking"} · {booking.attendee_name}</div>
                              <div className="text-[13px] font-medium text-muted truncate">{range} · {LOCATION_LABEL[booking.location_type ?? "video"]}</div>
                            </>
                          ) : (
                            <div className="text-[13px] font-medium text-muted truncate">
                              <span className="font-semibold text-ink">{booking.event_type_name ?? "Booking"} · {booking.attendee_name}</span> · {range}
                            </div>
                          )}
                        </div>
                        {roomy && <StatusChip past={isPast(booking)} />}
                      </button>
                    );
                  })}
                  {bookingsOn(anchor).length === 0 && (
                    <div className="absolute inset-0 flex items-center justify-center text-sm text-muted">No bookings on this day</div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="border border-hairline rounded-xl overflow-x-auto [&>div]:min-w-[640px]">
              <div className="grid border-b border-hairline bg-surface-soft" style={{ gridTemplateColumns: `56px repeat(7, minmax(0,1fr))`, height: 56 }}>
                <div />
                {weekDates.map((d, i) => (
                  <div key={i} className="flex flex-col items-center justify-center gap-0.5 border-l border-hairline-soft">
                    <div className="text-[13px] font-medium text-muted">{DAY_LABELS[i]}</div>
                    <div className="text-base font-semibold">{d.getDate()}</div>
                  </div>
                ))}
              </div>
              <div className="grid" style={{ gridTemplateColumns: `56px repeat(7, minmax(0,1fr))`, height: GRID_H }}>
                <div className="flex flex-col">
                  {HOURS.map((h) => (
                    <div key={h} className="flex-1 text-right pr-2 text-[13px] font-medium text-muted-soft">
                      {h % 12 === 0 ? 12 : h % 12} {h < 12 ? "AM" : "PM"}
                    </div>
                  ))}
                </div>
                {weekDates.map((d, i) => (
                  <div key={i} className="relative border-l border-hairline-soft" style={GRID_LINES}>
                    {blocksFor(d).map(({ booking, top, height }) => {
                      const on = selected?.id === booking.id;
                      return (
                        <button
                          key={booking.id}
                          onClick={() => setSelected(booking)}
                          style={{ ...blockPos(top, height), minHeight: 24 }}
                          className={`absolute left-1 right-1 rounded-lg border px-2 py-1 text-left overflow-hidden flex flex-col items-start gap-0.5 ${on ? "bg-canvas border-ink" : "bg-surface-card border-surface-card"}`}
                        >
                          <div className="max-w-full text-[13px] font-medium text-ink truncate">{bookingLabel(booking)}</div>
                          {booking.end_at - booking.start_at >= 45 * 60000 && (
                            <div className="text-[13px] font-medium text-muted whitespace-nowrap">{fmtTime(booking.start_at)}</div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>

        <div className="w-full lg:w-80 shrink-0 border-t lg:border-t-0 lg:border-l border-hairline p-4 sm:p-6 flex flex-col gap-6">
          {selected ? (
            <>
              <div className="flex flex-col gap-3">
                <div className="self-start"><StatusChip past={isPast(selected)} /></div>
                <div className="text-2xl sm:text-[28px] font-semibold tracking-[-0.5px]">
                  {selected.event_type_name ?? "Booking"}
                </div>
                <div className="text-sm text-muted">
                  {DAYS[new Date(selected.start_at).getDay()].slice(0, 3)}, {M3(new Date(selected.start_at))} {new Date(selected.start_at).getDate()} · {timeRange(selected.start_at, selected.end_at)} ({Math.round((selected.end_at - selected.start_at) / 60000)} min)
                </div>
              </div>

              <div className="flex items-center gap-3">
                <Avatar name={selected.attendee_name} />
                <div className="flex flex-col min-w-0">
                  <div className="text-sm font-semibold truncate">{selected.attendee_name}</div>
                  <div className="text-[13px] font-medium text-muted truncate">{selected.attendee_email}</div>
                </div>
              </div>

              <div className="flex flex-col gap-3">
                <div className="flex justify-between text-sm">
                  <span className="text-muted">Location</span>
                  <span className="font-medium">{LOCATION_LABEL[selected.location_type ?? "video"]}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted">Source</span>
                  <span className="font-medium">{selected.contact_source ?? "—"}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted">Pipeline stage</span>
                  <span className="font-medium">{selected.contact_stage ?? "—"}</span>
                </div>
              </div>

              <div className="mt-auto flex flex-col gap-3">
                <Button
                  variant="secondary"
                  onClick={async () => {
                    await apiFetch(`/api/bookings/${selected.id}/cancel`, { method: "POST" });
                    setSelected(null);
                    refresh();
                  }}
                >
                  Cancel booking
                </Button>
              </div>
            </>
          ) : (
            <>
              <div className="text-base font-semibold">Google Calendar</div>
              <Button variant="secondary" onClick={connectGoogle}>Connect Google Calendar</Button>
              <div className="text-sm text-muted">Select a booking to see its details here.</div>
            </>
          )}
        </div>
      </div>

      {showEmbed && eventTypes[0] && (
        <DialogShell onClose={() => setShowEmbed(false)}>
          <Card className="w-160 flex flex-col gap-6">
            <div className="flex items-start justify-between">
              <div className="flex flex-col gap-1">
                <div className="text-[22px] font-semibold tracking-[-0.3px]">Embed your booking page</div>
                <div className="text-sm text-muted">Paste this into any site to take bookings there.</div>
              </div>
              <IconButton icon="close" label="Close" onClick={() => setShowEmbed(false)} />
            </div>
            <EmbedSnippet
              src={`${typeof window === "undefined" ? "" : window.location.origin}/book/${eventTypes[0].id}`}
            />
            <div className="flex justify-end">
              <Button onClick={() => setShowEmbed(false)}>Done</Button>
            </div>
          </Card>
        </DialogShell>
      )}

      {showNew && (
        <DialogShell onClose={() => setShowNew(false)}>
          <Card className="w-130 flex flex-col gap-6">
            <div className="flex items-center justify-between">
              <div className="text-[22px] font-semibold tracking-[-0.3px]">New booking</div>
              <IconButton icon="close" label="Close" onClick={() => setShowNew(false)} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium">Attendee name</label>
                <Input value={nbName} onChange={(e) => setNbName(e.target.value)} />
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium">Email</label>
                <Input value={nbEmail} onChange={(e) => setNbEmail(e.target.value)} />
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-sm font-medium">Event type</label>
              {eventTypes.length === 0 ? (
                <>
                  <Input value={nbNewType} onChange={(e) => setNbNewType(e.target.value)} placeholder="e.g. Discovery call" />
                  <span className="text-[13px] text-muted">You have no event types yet. This one will be created for you.</span>
                </>
              ) : (
                <Select className="h-10 rounded-lg border border-hairline bg-canvas px-3 text-sm" value={nbEventType} onChange={(e) => setNbEventType(e.target.value)}>
                  {eventTypes.map((et) => (
                    <option key={et.id} value={et.id}>{et.name}</option>
                  ))}
                </Select>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium">Date</label>
                <DatePicker value={nbDate} onChange={setNbDate} disabledDates={{ before: new Date() }} />
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium">Time</label>
                <Input type="time" value={nbTime} onChange={(e) => setNbTime(e.target.value)} />
              </div>
            </div>
            {nbError && <p className="text-sm text-error">{nbError}</p>}
            <div className="flex justify-end gap-3">
              <Button variant="secondary" onClick={() => setShowNew(false)}>Cancel</Button>
              <Button disabled={nbBusy} onClick={createBooking}>
                {nbBusy ? "Creating…" : "Create booking"}
              </Button>
            </div>
          </Card>
        </DialogShell>
      )}
    </div>
  );
}

// Month grid per the design: a day number in a pill (dark for today), up to two booking pills per
// cell, then "+N more". Clicking a cell or "+N more" drills into that day.
function MonthView({
  anchor,
  bookingsOn,
  onPick,
  onOpenDay,
  selectedId,
}: {
  selectedId?: string;
  anchor: Date;
  bookingsOn: (d: Date) => Booking[];
  onPick: (b: Booking) => void;
  onOpenDay: (d: Date) => void;
}) {
  const { cells, rows } = monthGrid(anchor);
  const todayKey = startOfDay(new Date()).getTime();
  const MONTH_HEAD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  return (
    <div className="border border-hairline rounded-xl overflow-hidden flex flex-col" style={{ height: "clamp(432px, calc(var(--app-h) - 300px), 736px)" }}>
      <div className="grid grid-cols-7 h-10 shrink-0 border-b border-hairline bg-surface-soft">
        {MONTH_HEAD.map((w) => (
          <div key={w} className="flex items-center justify-center text-[13px] font-medium text-muted">{w}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 grow" style={{ gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }}>
        {cells.map((d, i) => {
          const inMonth = d.getMonth() === anchor.getMonth();
          const isToday = startOfDay(d).getTime() === todayKey;
          const list = bookingsOn(d);
          const shown = rows <= 5 && list.length <= 3 ? list.length : Math.min(list.length, 2);
          return (
            <div
              key={i}
              role="button"
              tabIndex={0}
              aria-label={d.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
              onClick={() => onOpenDay(d)}
              onKeyDown={(e) => e.key === "Enter" && onOpenDay(d)}
              className={`border-l border-hairline-soft cursor-pointer hover:bg-surface-soft overflow-hidden p-2 flex flex-col items-start gap-1 ${i >= 7 ? "border-t" : ""}`}
            >
              <div
                className={`rounded-full px-2 text-sm font-semibold ${
                  isToday ? "bg-ink text-white" : inMonth ? "text-ink" : "text-muted-soft"
                }`}
              >
                {!inMonth && d.getDate() === 1 ? `${MONTHS[d.getMonth()].slice(0, 3)} ` : ""}
                {d.getDate()}
              </div>
              {list.slice(0, shown).map((b) => (
                <button
                  key={b.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    onPick(b);
                  }}
                  className={`max-w-full truncate rounded-full border px-2 py-0.5 text-left text-[13px] font-medium ${
                    selectedId === b.id ? "bg-canvas border-ink" : "bg-surface-card border-surface-card"
                  } ${inMonth ? "text-ink" : "text-muted-soft"}`}
                >
                  {bookingLabel(b)}
                </button>
              ))}
              {list.length > shown && (
                <span className={`px-2 text-[13px] font-semibold ${inMonth ? "text-ink" : "text-muted-soft"}`}>+{list.length - shown} more</span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
