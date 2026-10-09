"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import { StatCard, Badge } from "@/components/ui";

interface OrgRow {
  id: string;
  name: string;
  created_at: number;
  plan: "free" | "standard";
  status: string;
  lead_count: number;
  website_count: number;
}

export default function AdminDashboardPage() {
  const [orgs, setOrgs] = useState<OrgRow[] | null>(null);

  useEffect(() => {
    apiFetch("/admin/organizations").then(setOrgs).catch(() => {});
  }, []);

  const paying = orgs?.filter((o) => o.plan === "standard" && o.status === "active").length ?? 0;
  const totalLeads = orgs?.reduce((sum, o) => sum + o.lead_count, 0) ?? 0;
  const recent = orgs?.slice(0, 8) ?? [];

  return (
    <div>
      <div className="h-16 px-8 border-b border-hairline flex items-center shrink-0">
        <div className="text-[22px] font-semibold tracking-[-0.3px]">Dashboard</div>
      </div>

      <div className="p-8 flex flex-col gap-8">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
          <StatCard label="Organizations" value={orgs ? String(orgs.length) : "…"} note="All time" icon="leads" />
          <StatCard label="Paying customers" value={orgs ? String(paying) : "…"} note="Active on the Lead Reev System" icon="conversion" />
          <StatCard label="Total leads captured" value={orgs ? String(totalLeads) : "…"} note="Across every organization" icon="websites" />
        </div>

        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="text-lg font-semibold">Recent organizations</div>
            <Link href="/admin/organizations" className="text-sm font-semibold">
              View all
            </Link>
          </div>
          <div className="flex flex-col gap-2">
            {recent.map((o) => (
              <Link
                key={o.id}
                href={`/admin/organizations/${o.id}`}
                className="flex items-center justify-between rounded-xl border border-hairline px-5 py-4 hover:bg-surface-soft"
              >
                <div className="flex flex-col gap-0.5">
                  <div className="text-sm font-semibold">{o.name}</div>
                  <div className="text-[13px] text-muted">{new Date(o.created_at).toLocaleDateString()}</div>
                </div>
                <Badge color={o.plan === "standard" && o.status === "active" ? "green" : "gray"}>
                  {o.plan === "standard" && o.status === "active" ? "Paying" : "Free"}
                </Badge>
              </Link>
            ))}
            {orgs && orgs.length === 0 && <div className="text-sm text-muted">No organizations yet.</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
