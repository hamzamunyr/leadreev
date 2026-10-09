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
  { href: "/admin", label: "Dashboard", icon: "dashboard" },
  { href: "/admin/organizations", label: "Organizations", icon: "leads" },
];

// Same shell as the customer dashboard (DashboardShell) — sidebar, shared components, same
// tokens — but its own nav and a "Staff" badge instead of "Workspace owner", since this is the
// internal admin.leadreev.com, not a tenant's dashboard.
export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [session, setSession] = useState<{ email: string; userId: string } | null>(null);

  useEffect(() => {
    apiFetch("/auth/me").then(setSession).catch(() => {});
  }, []);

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
        <nav className="flex min-h-0 grow flex-col">
          <ScrollArea className="grow" contentClassName="flex flex-col gap-1 p-4">
            {NAV.map((item) => {
              const active = pathname === item.href || (item.href !== "/admin" && pathname?.startsWith(item.href));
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
                </Link>
              );
            })}
          </ScrollArea>
        </nav>
        <div className="p-4 border-t border-hairline flex items-center gap-3 shrink-0">
          {session ? <Avatar name={`user-${session.userId}`} /> : <div className="h-9 w-9 rounded-full bg-surface-card shrink-0" />}
          <div className="flex flex-col min-w-0">
            <div className="text-sm font-medium truncate">{session?.email ?? "…"}</div>
            <div className="text-[13px] font-medium text-muted">Staff</div>
          </div>
        </div>
      </aside>
      <ScrollArea className="flex-1 min-w-0 bg-canvas">
        <main>{children}</main>
      </ScrollArea>
    </div>
  );
}
