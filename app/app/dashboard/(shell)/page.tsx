"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "@/lib/useSession";
import { apiFetch } from "@/lib/api";
import { StatCard, Avatar, Badge, EmptyState } from "@/components/ui";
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

export default function DashboardPage() {
  const session = useSession();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [activity, setActivity] = useState<ActivityRow[]>([]);

  useEffect(() => {
    if (!session) return;
    apiFetch("/api/dashboard-summary").then(setSummary);
    apiFetch("/api/activity").then(setActivity);
  }, [session]);

  if (!session) return null;

  const name = session.email.split("@")[0];

  return (
    <div>
      <div className="p-8 flex flex-col gap-8">
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-[28px] font-semibold tracking-[-0.5px]">Welcome back, {name}</h1>
            <div className="text-base text-muted">Here is what is happening across your websites and bookings this week.</div>
          </div>
          <NotificationBell />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <StatCard label="Total leads" value={summary?.leads.toString() ?? "…"} note="All time" icon="leads" />
          <StatCard label="Upcoming bookings" value={summary?.upcomingBookings.toString() ?? "…"} note="Scheduled ahead" icon="bookings" />
          <StatCard label="Active websites" value={summary?.activeWebsites.toString() ?? "…"} note="Published" icon="websites" />
          <StatCard label="Conversion rate" value={`${summary?.conversionRate ?? "0"}%`} note="Visitors to form submits" icon="conversion" />
        </div>

        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="text-lg font-semibold">Recent activity</div>
            <Link href="/dashboard/crm" className="text-sm font-semibold">
              View all leads
            </Link>
          </div>
          <div className="flex flex-col gap-3">
            {activity.length === 0 && <EmptyState title="No activity yet" note="Publish a website or add a lead to see it here." />}
            {activity.map((a, i) => (
              <div key={i} className="bg-surface-card rounded-xl p-6 flex items-center gap-4">
                <Avatar name={a.contact_name} />
                <div className="flex flex-col gap-1 grow min-w-0">
                  <div className="text-base">
                    <span className="font-semibold">{a.contact_name}</span> {ACTION_LABEL[a.type] ?? a.type}
                  </div>
                  <div className="text-[13px] font-medium text-muted">{new Date(a.created_at).toLocaleString()}</div>
                </div>
                <Badge>{a.type.replaceAll("_", " ")}</Badge>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
