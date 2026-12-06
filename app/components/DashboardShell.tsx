"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ReactNode, useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { ICON, type IconName } from "@/lib/icons";
import { Avatar } from "./ui";
import { DialogHost } from "@/components/Dialog";
import { Drawer } from "@/components/Drawer";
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

type Item = { href: string; label: string; icon: IconName; ring: boolean };
type Onboarding = { complete: boolean; doneCount: number };
type Session = { email: string; userId: string };

const RING = 50.27;

function Brand() {
  return (
    <div className="flex items-center gap-3">
      <div className="h-7 w-7 rounded-full bg-primary flex items-center justify-center">
        <div className="h-2.5 w-2.5 rounded-full bg-white" />
      </div>
      <div className="text-[22px] font-semibold tracking-[-0.3px]">Leadreev</div>
    </div>
  );
}

// The sidebar contents, shared by the fixed desktop sidebar and the mobile drawer.
function SidebarBody({ items, pathname, onboarding, session, onNavigate }: { items: Item[]; pathname: string | null; onboarding: Onboarding | null; session: Session | null; onNavigate?: () => void }) {
  const ringOffset = onboarding ? (RING * (1 - onboarding.doneCount / 4)).toFixed(2) : "0";
  return (
    <>
      <nav aria-label="Main" className="flex min-h-0 grow flex-col">
        <ScrollArea className="grow" contentClassName="flex flex-col gap-1 p-4">
          {items.map((item) => {
            const active = pathname === item.href || (item.href !== "/dashboard" && !!pathname?.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-3 px-3.5 py-2.5 lg:py-2 rounded-lg text-sm font-medium transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ink ${
                  active ? "bg-canvas text-ink shadow-[0_0_0_1px_var(--color-hairline)]" : "text-muted hover:bg-canvas/70 hover:text-ink"
                }`}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
                  <path d={ICON[item.icon]} />
                </svg>
                <span>{item.label}</span>
                {item.ring && (
                  <svg role="img" aria-label={`${onboarding?.doneCount ?? 0} of 4 complete`} width="20" height="20" viewBox="0 0 20 20" fill="none" className="ml-auto shrink-0">
                    <circle cx="10" cy="10" r="8" stroke="#e5e7eb" strokeWidth={2} />
                    <circle cx="10" cy="10" r="8" stroke="#111111" strokeWidth={2} strokeLinecap="round" strokeDasharray={RING} strokeDashoffset={ringOffset} transform="rotate(-90 10 10)" />
                  </svg>
                )}
              </Link>
            );
          })}
        </ScrollArea>
      </nav>
      <div className="p-4 border-t border-hairline flex items-center gap-3 shrink-0">
        {session ? <Avatar name={session.email} /> : <div className="h-9 w-9 rounded-full bg-surface-card shrink-0" />}
        <div className="flex flex-col min-w-0">
          <div className="text-sm font-medium truncate">{session?.email ?? ""}</div>
          <div className="text-[13px] font-medium text-muted">Workspace owner</div>
        </div>
      </div>
    </>
  );
}

export function DashboardShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [onboarding, setOnboarding] = useState<Onboarding | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  // The menu is open only for the page it was opened on, so navigating closes it without an effect.
  const menuOpen = menuFor === pathname;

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
  const items: Item[] = [
    ...(showStart ? [{ href: "/dashboard/onboarding", label: "Getting started", icon: "gettingStarted" as IconName, ring: true }] : []),
    ...NAV.map((n) => ({ ...n, ring: false })),
  ];

  return (
    <div className="app-zoom flex h-(--app-h) overflow-hidden flex-col lg:flex-row">
      <DialogHost />

      {/* Phones and tablets: a slim top bar that opens the same navigation in a drawer. */}
      <header className="lg:hidden h-14 shrink-0 px-4 flex items-center justify-between border-b border-hairline bg-canvas">
        <Link href="/dashboard" aria-label="Leadreev dashboard">
          <Brand />
        </Link>
        <Drawer open={menuOpen} onOpenChange={(o) => setMenuFor(o ? pathname : null)}>
          <Drawer.Trigger
            aria-label="Open menu"
            className="h-10 w-10 -mr-2 rounded-lg flex items-center justify-center text-ink hover:bg-surface-card transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ink"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </Drawer.Trigger>
          <Drawer.Content side="left" width="sm">
            <div className="sr-only">
              <Drawer.Title>Menu</Drawer.Title>
            </div>
            <div className="h-14 px-6 flex items-center shrink-0 border-b border-hairline">
              <Brand />
            </div>
            <div className="flex min-h-0 grow flex-col bg-surface-soft">
              <SidebarBody items={items} pathname={pathname} onboarding={onboarding} session={session} onNavigate={() => setMenuFor(null)} />
            </div>
          </Drawer.Content>
        </Drawer>
      </header>

      <aside className="hidden lg:flex w-60 shrink-0 h-full bg-surface-soft border-r border-hairline flex-col">
        <div className="h-16 px-6 flex items-center shrink-0">
          <Brand />
        </div>
        <SidebarBody items={items} pathname={pathname} onboarding={onboarding} session={session} />
      </aside>

      <ScrollArea className="flex-1 min-w-0 min-h-0 bg-canvas">
        <main>{children}</main>
      </ScrollArea>
    </div>
  );
}
