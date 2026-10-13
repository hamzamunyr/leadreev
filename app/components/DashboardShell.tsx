"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ReactNode, useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { ICON, type IconName } from "@/lib/icons";
import { Avatar } from "./ui";
import { DialogHost } from "@/components/Dialog";

import { ScrollArea } from "@/components/ScrollArea";
const NAV: { href: string; label: string; icon: IconName }[] = [
  { href: "/dashboard", label: "Dashboard", icon: "dashboard" },
  { href: "/dashboard/ai", label: "AI assistant", icon: "ai" },
  { href: "/dashboard/crm", label: "Leads / CRM", icon: "leads" },
  { href: "/dashboard/websites", label: "Websites", icon: "websites" },
  { href: "/dashboard/bookings", label: "Bookings", icon: "bookings" },
  { href: "/dashboard/forms", label: "Forms", icon: "forms" },
  { href: "/dashboard/automations", label: "Automations", icon: "automations" },
  { href: "/dashboard/reviews", label: "Reviews", icon: "star" },
  { href: "/dashboard/templates", label: "Marketplace", icon: "marketplace" },
  { href: "/dashboard/settings", label: "Settings", icon: "settings" },
];

export function DashboardShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [onboarding, setOnboarding] = useState<{ complete: boolean; doneCount: number } | null>(null);
  const [session, setSession] = useState<{ email: string; userId: string } | null>(null);

  useEffect(() => {
    apiFetch("/api/onboarding")
      .then((data) => setOnboarding({ complete: data.complete, doneCount: Object.values(data.steps).filter(Boolean).length }))
      .catch(() => {});
  }, [pathname]);

  // The account doesn't change between pages, so load it once; the footer then never blinks out.
  useEffect(() => {
    apiFetch("/auth/me")
      .then(setSession)
      .catch(() => {});
  }, []);

  const showStart = onboarding && !onboarding.complete;
  const ringCircumference = 50.27;
  const ringOffset = onboarding ? (ringCircumference * (1 - onboarding.doneCount / 4)).toFixed(2) : "0";

  const items = [
    ...(showStart ? [{ href: "/dashboard/onboarding", label: "Getting started", icon: "gettingStarted" as IconName, ring: true }] : []),
    ...NAV.map((n) => ({ ...n, ring: false })),
  ];

  return (
    <div className="app-zoom flex h-[125vh] overflow-hidden">
      <DialogHost />
      <aside className="w-60 shrink-0 h-full bg-surface-soft border-r border-hairline flex flex-col">
        <div className="h-16 px-6 flex items-center gap-3 shrink-0">
          <div className="h-7 w-7 rounded-full bg-primary flex items-center justify-center">
            <div className="h-2.5 w-2.5 rounded-full bg-white" />
          </div>
          <div className="text-[22px] font-semibold tracking-[-0.3px]">Leadreev</div>
        </div>
        <nav className="flex min-h-0 grow flex-col"><ScrollArea className="grow" contentClassName="flex flex-col gap-1 p-4">
          {items.map((item) => {
            const active = pathname === item.href || (item.href !== "/dashboard" && pathname?.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3.5 py-2 rounded-lg text-sm font-medium ${
                  active ? "bg-canvas text-ink shadow-[0_1px_2px_rgba(0,0,0,0.05)]" : "text-muted"
                }`}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={active ? "#111111" : "#6b7280"} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d={ICON[item.icon]} />
                </svg>
                <span>{item.label}</span>
                {item.ring && (
                  <svg role="img" aria-label={`${onboarding?.doneCount ?? 0} of 4 complete`} width="20" height="20" viewBox="0 0 20 20" fill="none" className="ml-auto shrink-0">
                    <circle cx="10" cy="10" r="8" stroke="#e5e7eb" strokeWidth={2} />
                    <circle cx="10" cy="10" r="8" stroke="#111111" strokeWidth={2} strokeLinecap="round" strokeDasharray={ringCircumference} strokeDashoffset={ringOffset} transform="rotate(-90 10 10)" />
                  </svg>
                )}
              </Link>
            );
          })}
        </ScrollArea></nav>
        <div className="p-4 border-t border-hairline flex items-center gap-3 shrink-0">
          {session ? <Avatar name={`user-${session.userId}`} /> : <div className="h-9 w-9 rounded-full bg-surface-card shrink-0" />}
          <div className="flex flex-col min-w-0">
            <div className="text-sm font-medium truncate">{session?.email ?? "…"}</div>
            <div className="text-[13px] font-medium text-muted">Workspace owner</div>
          </div>
        </div>
      </aside>
      <ScrollArea className="flex-1 min-w-0 bg-canvas">
        <main>{children}</main>
      </ScrollArea>
    </div>
  );
}
