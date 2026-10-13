"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { Icon } from "@/components/ui";
import type { IconName } from "@/lib/icons";

import { ScrollArea } from "@/components/ScrollArea";
interface Notification {
  id: string;
  type: "booking" | "lead" | "limit";
  title: string;
  body: string | null;
  link: string | null;
  created_at: number;
  read_at: number | null;
}

const TYPE_ICON: Record<Notification["type"], IconName> = { booking: "bookings", lead: "leads", limit: "settings" };

function timeAgo(ms: number) {
  const s = Math.floor((Date.now() - ms) / 1000);
  if (s < 60) return "Just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

// Bell for the top right of the dashboard: only important things (new bookings, new leads, plan limits),
// not an activity feed. Checked once a minute and whenever the tab comes back into view.
export function NotificationBell() {
  const router = useRouter();
  const [items, setItems] = useState<Notification[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    apiFetch("/api/notifications")
      .then((d: { items: Notification[]; unread: number }) => {
        setItems(d.items);
        setUnread(d.unread);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 60_000);
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function markAll() {
    setItems((l) => l.map((n) => ({ ...n, read_at: n.read_at ?? Date.now() })));
    setUnread(0);
    await apiFetch("/api/notifications/read", { method: "POST", body: "{}" }).catch(() => {});
  }

  async function openItem(n: Notification) {
    setOpen(false);
    if (!n.read_at) {
      setItems((l) => l.map((x) => (x.id === n.id ? { ...x, read_at: Date.now() } : x)));
      setUnread((c) => Math.max(0, c - 1));
      apiFetch("/api/notifications/read", { method: "POST", body: JSON.stringify({ id: n.id }) }).catch(() => {});
    }
    if (n.link) router.push(n.link);
  }

  return (
    <div ref={box} className="relative">
      <button
        aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="relative h-9 w-9 rounded-full bg-canvas border border-hairline flex items-center justify-center hover:bg-surface-soft"
      >
        <Icon name="bell" />
        <span className="t-badge" data-open={unread > 0}>
          <span className="t-badge-dot flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-error px-1 text-[11px] font-semibold leading-none text-white ring-2 ring-canvas">
            {unread > 9 ? "9+" : unread || ""}
          </span>
        </span>
      </button>

      {open && (
        // ScrollArea's own `position: relative` (set by its Base UI root, not by our className)
        // wins over an `absolute` class passed straight to it, since that comes from the
        // primitive's internal styling rather than a Tailwind utility — so the positioning has to
        // live on this wrapper instead, with ScrollArea just filling it.
        <div className="absolute right-0 top-12 z-40 w-96">
          <ScrollArea className="max-h-[70vh] rounded-xl border border-hairline bg-canvas shadow-[0_4px_12px_rgba(0,0,0,0.08)]">
            <div className="flex items-center justify-between px-4 py-3 border-b border-hairline">
              <div className="text-base font-semibold">Notifications</div>
              {unread > 0 && <button onClick={markAll} className="text-[13px] font-semibold text-muted hover:text-ink">Mark all as read</button>}
            </div>
            {items.length === 0 ? (
              <div className="px-4 py-10 text-center text-sm text-muted">You&apos;re all caught up. Important things will show up here.</div>
            ) : (
              items.map((n) => (
                <button key={n.id} onClick={() => openItem(n)} className={`w-full flex items-start gap-3 px-4 py-3 text-left border-b border-hairline-soft last:border-b-0 hover:bg-surface-soft ${n.read_at ? "" : "bg-blue-500/[0.06]"}`}>
                  <span className="h-8 w-8 shrink-0 rounded-full bg-surface-card flex items-center justify-center"><Icon name={TYPE_ICON[n.type]} /></span>
                  <span className="flex flex-col min-w-0 grow">
                    <span className={`text-sm ${n.read_at ? "font-medium" : "font-semibold"}`}>{n.title}</span>
                    {n.body && <span className="text-[13px] text-muted truncate">{n.body}</span>}
                    <span className="text-[13px] font-medium text-muted-soft">{timeAgo(n.created_at)}</span>
                  </span>
                  {!n.read_at && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-blue-500" aria-hidden="true" />}
                </button>
              ))
            )}
          </ScrollArea>
        </div>
      )}
    </div>
  );
}
