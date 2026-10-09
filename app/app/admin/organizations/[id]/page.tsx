"use client";

import { useEffect, useState, use } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import { Card, Badge, Icon } from "@/components/ui";

interface Detail {
  org: { id: string; name: string; created_at: number };
  subscription: { plan: "free" | "standard"; status: string; current_period_end: number | null } | null;
  users: { id: string; email: string; role: string; created_at: number }[];
  websites: { id: string; name: string; status: string; created_at: number }[];
  leadCount: number;
}

export default function AdminOrganizationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch(`/admin/organizations/${id}`).then(setDetail).catch((err) => setError(err.message));
  }, [id]);

  if (error) return <div className="p-8 text-sm text-error">{error}</div>;
  if (!detail) return null;

  const paying = detail.subscription?.plan === "standard" && detail.subscription?.status === "active";

  return (
    <div>
      <div className="h-16 px-8 border-b border-hairline flex items-center gap-3 shrink-0">
        <Link href="/admin/organizations" className="text-muted hover:text-ink">
          <Icon name="chevronLeft" />
        </Link>
        <div className="text-[22px] font-semibold tracking-[-0.3px]">{detail.org.name}</div>
        <Badge color={paying ? "green" : "gray"}>{paying ? "Paying" : "Free"}</Badge>
      </div>

      <div className="p-8 flex flex-col gap-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
          <Card>
            <div className="text-[13px] font-medium text-muted">Plan</div>
            <div className="text-lg font-semibold mt-1">
              {detail.subscription?.status === "active" ? (detail.subscription.plan === "standard" ? "Lead Reev System — $167/mo" : `Active (${detail.subscription.plan})`) : "No active plan"}
            </div>
            {detail.subscription?.status === "active" && detail.subscription?.current_period_end && (
              <div className="text-[13px] text-muted mt-1">Renews {new Date(detail.subscription.current_period_end).toLocaleDateString()}</div>
            )}
          </Card>
          <Card>
            <div className="text-[13px] font-medium text-muted">Leads</div>
            <div className="text-lg font-semibold mt-1">{detail.leadCount}</div>
          </Card>
          <Card>
            <div className="text-[13px] font-medium text-muted">Created</div>
            <div className="text-lg font-semibold mt-1">{new Date(detail.org.created_at).toLocaleDateString()}</div>
          </Card>
        </div>

        <div className="flex flex-col gap-3">
          <div className="text-lg font-semibold">Websites</div>
          {detail.websites.length === 0 ? (
            <div className="text-sm text-muted">No websites yet.</div>
          ) : (
            <div className="flex flex-col gap-2">
              {detail.websites.map((w) => (
                <div key={w.id} className="flex items-center justify-between rounded-xl border border-hairline px-5 py-3">
                  <div className="text-sm font-medium">{w.name}</div>
                  <Badge color={w.status === "published" ? "green" : "gray"}>{w.status === "published" ? "Live" : "Draft"}</Badge>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-3">
          <div className="text-lg font-semibold">Users</div>
          <div className="flex flex-col gap-2">
            {detail.users.map((u) => (
              <div key={u.id} className="flex items-center justify-between rounded-xl border border-hairline px-5 py-3">
                <div className="text-sm font-medium">{u.email}</div>
                <div className="text-[13px] text-muted capitalize">{u.role}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
