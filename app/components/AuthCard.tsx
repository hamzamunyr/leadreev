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

export function GoogleIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.47a5.54 5.54 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.57-5.17 3.57-8.82Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.95-2.91l-3.88-3c-1.08.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.26v3.09A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.27 14.28A7.2 7.2 0 0 1 4.89 12c0-.79.14-1.56.38-2.28V6.63H1.26A12 12 0 0 0 0 12c0 1.94.46 3.77 1.26 5.37l4.01-3.09Z" />
      <path fill="#EA4335" d="M12 4.77c1.76 0 3.34.6 4.58 1.79l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.26 6.63l4.01 3.09C6.22 6.87 8.87 4.77 12 4.77Z" />
    </svg>
  );
}
