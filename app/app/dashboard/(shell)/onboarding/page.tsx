"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "@/lib/useSession";
import { apiFetch } from "@/lib/api";
import { Icon, Button, Badge } from "@/components/ui";
import type { IconName } from "@/lib/icons";
import { NotificationBell } from "@/components/NotificationBell";
import { DataTable } from "@/components/DataTable";
import { Progress } from "@/components/Progress";

interface Status {
  steps: { connectCalendar: boolean; publishWebsite: boolean; addLead: boolean; setAvailability: boolean };
  complete: boolean;
}

const STEPS: { key: keyof Status["steps"]; title: string; desc: string; cta: string; href: string; icon: IconName }[] = [
  { key: "connectCalendar", title: "Connect your calendar", desc: "Sync Google so bookings never clash.", cta: "Connect calendar", href: "/dashboard/bookings", icon: "bookings" },
  { key: "setAvailability", title: "Set your availability", desc: "Choose the days and hours people can book you.", cta: "Set availability", href: "/dashboard/bookings", icon: "clock" },
  { key: "publishWebsite", title: "Publish your first website", desc: "Pick a template and go live in minutes.", cta: "Open websites", href: "/dashboard/websites", icon: "websites" },
  { key: "addLead", title: "Add your first lead", desc: "Add one by hand or import a CSV.", cta: "Add a lead", href: "/dashboard/crm", icon: "leads" },
];

export default function OnboardingPage() {
  const session = useSession();
  const [status, setStatus] = useState<Status | null>(null);

  useEffect(() => {
    if (session) apiFetch("/api/onboarding").then(setStatus);
  }, [session]);

  if (!session || !status) return null;

  const done = STEPS.filter((s) => status.steps[s.key]).length;
  const pct = (done / 4) * 100;

  return (
    <div>
      <div className="h-16 pl-4 pr-16 sm:pl-6 sm:pr-20 lg:pl-8 relative border-b border-hairline flex items-center justify-between shrink-0">
        <div className="text-sm font-medium text-muted">Getting started</div>
        {status.complete && (
          <Link href="/dashboard">
            <Button>Go to dashboard</Button>
          </Link>
        )}
        <div className="absolute right-4 sm:right-6 lg:right-8 top-1/2 -translate-y-1/2"><NotificationBell /></div>
      </div>

      <div className="p-4 sm:p-6 lg:p-8 flex flex-col gap-8">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl sm:text-[28px] font-semibold tracking-[-0.5px]">Get started with Leadreev</h1>
          <div className="text-base text-muted">Four quick steps to get your first leads and bookings flowing.</div>
        </div>

        <div className="border border-hairline rounded-xl p-4 sm:p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="flex flex-col gap-1">
              <div className="text-lg font-semibold">{done} of 4 complete</div>
              <div className="text-[13px] font-medium text-muted">
                {status.complete ? "Nice work. This step has been removed from your sidebar." : "Finish every step and Getting started leaves your sidebar."}
              </div>
            </div>
            {status.complete && <Badge color="green">All done</Badge>}
          </div>
          <Progress value={pct} tone={status.complete ? "success" : "accent"} label="Setup progress" />
        </div>

        <DataTable
          data={STEPS}
          getRowId={(s) => s.key}
          columns={[
            {
              key: "step",
              header: "Step",
              cell: (s) => {
                const on = status.steps[s.key];
                return (
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`h-9 w-9 rounded-full flex items-center justify-center shrink-0 ${on ? "bg-emerald-500" : "bg-surface-card"}`}>
                      <Icon name={on ? "check" : s.icon} stroke={on ? "#ffffff" : "#111111"} />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <div className={`text-base font-semibold ${on ? "text-muted" : ""}`}>{s.title}</div>
                      <div className="text-[13px] font-medium text-muted">{s.desc}</div>
                    </div>
                  </div>
                );
              },
            },
            {
              key: "status",
              header: "Status",
              width: "140px",
              hideBelow: "sm",
              cell: (s) => {
                const on = status.steps[s.key];
                return <Badge color={on ? "green" : "gray"}>{on ? "Complete" : "To do"}</Badge>;
              },
            },
            {
              key: "cta",
              header: null,
              label: "Action",
              width: "160px",
              align: "right",
              cell: (s) => (
                <Link href={s.href}>
                  <Button variant="secondary">{s.cta}</Button>
                </Link>
              ),
            },
          ]}
        />
      </div>
    </div>
  );
}
