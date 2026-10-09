"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";

// Paddle only lets a transaction's checkout link point at an approved domain (never
// app.leadreev.com, which isn't approved) -- leadreev.com/pay is that approved page. Paddle
// appends ?_ptxn=<transaction id> to the link it emails out, and once Paddle.js is initialized
// here it reads that param and opens the overlay checkout for it automatically; no explicit
// Checkout.open call is needed.
export default function PayPage() {
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiFetch("/billing/checkout/paddle/public-config")
      .then(async (config: { clientToken: string; environment: "sandbox" | "production" }) => {
        if (cancelled) return;
        const { initializePaddle } = await import("@paddle/paddle-js");
        await initializePaddle({ token: config.clientToken, environment: config.environment });
      })
      .catch(() => {
        if (!cancelled) setError("Couldn't load checkout. Use the link from your invoice email again, or reply to that email for help.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--color-canvas)] px-6">
      <div className="text-center">
        <div className="mb-3 flex items-center justify-center gap-2">
          <span className="h-6 w-6 rounded-full bg-[var(--color-ink)]" />
          <span className="text-lg font-semibold tracking-tight">Lead Reev</span>
        </div>
        <p className="text-sm text-[var(--color-muted)]">{error ?? "Opening secure checkout…"}</p>
      </div>
    </main>
  );
}
