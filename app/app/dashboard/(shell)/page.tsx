"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "@/lib/useSession";
import { apiFetch } from "@/lib/api";
import { StatCard, StatRow, Avatar } from "@/components/ui";
import { DataTable, type Column } from "@/components/DataTable";
import { NotificationBell } from "@/components/NotificationBell";

interface Summary {
  leads: number;
  activeWebsites: number;
  upcomingBookings: number;
  conversionRate: string;
}
interface ActivityRow {
  type: string;
  data: string;
  created_at: number;
  contact_name: string;
}

const ACTION_LABEL: Record<string, string> = {
  created: "was added as a new lead",
  stage_changed: "moved to a new pipeline stage",
  tag_added: "had a tag added",
  tag_removed: "had a tag removed",
  note_added: "got a new note",
  merged: "was merged with a duplicate",
};

function timeAgo(ms: number) {
  const s = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (s < 60) return "Just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} d ago`;
  return new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

const COLUMNS: Column<ActivityRow>[] = [
  {
    key: "event",
    header: "Activity",
    cell: (a) => (
      <div className="flex items-center gap-3 min-w-0">
        <Avatar name={a.contact_name} size={32} />
        <div className="text-sm min-w-0">
          <span className="font-medium">{a.contact_name}</span> <span className="text-muted">{ACTION_LABEL[a.type] ?? a.type.replaceAll("_", " ")}</span>
        </div>
      </div>
    ),
  },
  {
    key: "when",
    header: "When",
    width: "120px",
    align: "right",
    sortValue: (a) => a.created_at,
    cell: (a) => (
      <time dateTime={new Date(a.created_at).toISOString()} title={new Date(a.created_at).toLocaleString()} className="text-[13px] text-muted whitespace-nowrap tabular-nums">
        {timeAgo(a.created_at)}
      </time>
    ),
  },
];

export default function DashboardPage() {
  const session = useSession();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [activity, setActivity] = useState<ActivityRow[] | null>(null);

  useEffect(() => {
    if (!session) return;
    apiFetch("/api/dashboard-summary").then(setSummary).catch(() => {});
    apiFetch("/api/activity").then(setActivity).catch(() => setActivity([]));
  }, [session]);

  if (!session) return null;

  const today = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  const dash = "–";

  return (
    <div className="p-4 sm:p-6 lg:p-8 flex flex-col gap-6 lg:gap-8 max-w-[1200px] mx-auto w-full">
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1 min-w-0">
          <h1 className="text-2xl sm:text-2xl sm:text-[28px] font-semibold tracking-[-0.5px]">Overview</h1>
          <div className="text-sm sm:text-base text-muted">{today}</div>
        </div>
        <NotificationBell />
      </div>

      <StatRow>
        <StatCard label="Total leads" value={summary ? summary.leads.toLocaleString() : dash} note="All time" />
        <StatCard label="Upcoming bookings" value={summary ? summary.upcomingBookings.toLocaleString() : dash} note="Scheduled ahead" />
        <StatCard label="Active websites" value={summary ? summary.activeWebsites.toLocaleString() : dash} note="Published" />
        <StatCard label="Conversion rate" value={summary ? `${summary.conversionRate}%` : dash} note="Visitors to form submits" />
      </StatRow>

      <section aria-labelledby="recent-activity" className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <h2 id="recent-activity" className="text-lg font-semibold">
            Recent activity
          </h2>
          <Link href="/dashboard/crm" className="text-sm font-medium text-ink underline underline-offset-4 decoration-hairline hover:decoration-ink transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ink rounded">
            View all leads
          </Link>
        </div>
        <DataTable
          columns={COLUMNS}
          data={activity ?? []}
          loading={activity === null}
          skeletonRows={4}
          getRowId={(a) => `${a.created_at}-${a.type}-${a.contact_name}`}
          emptyMessage="No activity yet. Publish a website or add a lead to see it here."
        />
      </section>
    </div>
  );
}
