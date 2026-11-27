"use client";

import type { ReactNode } from "react";
import Link from "next/link";

// Shared shell for the login/signup pages: a card centered on the page — same layout
// language as the rest of the marketing/auth pages, just built on the app's own Button/Input
// kit instead of a separate component system.
export function AuthCard({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-screen w-full items-center justify-center bg-canvas p-4 sm:p-6">
      <div className="flex w-full max-w-sm flex-col gap-4 rounded-2xl bg-white p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col items-center gap-2">
          <div className="h-9 w-9 rounded-full bg-primary flex items-center justify-center">
            <div className="h-3 w-3 rounded-full bg-white" />
          </div>
          <div className="text-lg font-semibold tracking-[-0.3px]">Leadreev</div>
        </div>
        {children}
      </div>
    </main>
  );
}

// Pill tabs mirroring the reference component's login/signup mode switcher. Signup is a
// separate route here (its own multi-step org + OTP flow), so the tab navigates instead of
// swapping local state. Uses next/link (not router.push) so Next prefetches the target route
// on mount/hover — a plain router.push on click has nothing prefetched yet, so the first
// navigation has to fetch the RSC payload cold, which is what showed up as lag.
export function ModeTabs({ active }: { active: "login" | "signup" }) {
  return (
    <div className="flex rounded-xl bg-surface-soft p-1 text-sm font-medium">
      <Link
        href="/login"
        prefetch
        className={`flex-1 rounded-lg py-2 text-center transition-colors ${active === "login" ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink"}`}
      >
        Log in
      </Link>
      <Link
        href="/signup"
        prefetch
        className={`flex-1 rounded-lg py-2 text-center transition-colors ${active === "signup" ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink"}`}
      >
        Sign up
      </Link>
    </div>
  );
}
