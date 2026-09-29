"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui";
import { dashboardUrl, PROD_DASHBOARD_URL } from "@/lib/api";

export default function WelcomePage() {
  // Starts at the production URL so the server render and the first client render agree, then
  // corrects itself once mounted (which is the only point the real hostname is known).
  const [href, setHref] = useState(PROD_DASHBOARD_URL);
  useEffect(() => setHref(dashboardUrl()), []);

  return (
    <main className="app-zoom mx-auto flex min-h-[125vh] max-w-sm flex-col items-center justify-center gap-4 px-4 text-center">
      <div className="h-12 w-12 rounded-full bg-success/10 flex items-center justify-center">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#16a34a" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 6L9 17l-5-5" />
        </svg>
      </div>
      <h1 className="text-xl font-semibold">You&apos;re all set</h1>
      <p className="text-sm text-muted">Your subscription is active. Head into your dashboard to get started.</p>
      <a href={href}>
        <Button className="mt-2">Go to dashboard</Button>
      </a>
    </main>
  );
}
