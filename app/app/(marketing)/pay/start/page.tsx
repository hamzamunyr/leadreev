"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui";
import { apiFetch, dashboardUrl } from "@/lib/api";

// Right after signup: open Paddle checkout for the paid plan. If the visitor closes it, or
// billing isn't available, they continue on the free plan (limited; see PLAN_LIMITS in the API).
// organizationId goes in customData so the Paddle webhook can upgrade the right account.
export default function StartCheckoutPage() {
  const [message, setMessage] = useState("Opening secure checkout…");
  const [declined, setDeclined] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const goToApp = () => { window.location.href = dashboardUrl(); };
    (async () => {
      try {
        const [config, me] = await Promise.all([apiFetch("/api/billing/checkout/paddle/config"), apiFetch("/auth/me")]);
        const { initializePaddle } = await import("@paddle/paddle-js");
        const paddle = await initializePaddle({
          token: config.clientToken,
          environment: config.environment,
          eventCallback: (e) => {
            if (e.name === "checkout.completed") window.location.href = "/welcome";
            if (e.name === "checkout.closed") { setDeclined(true); setMessage("No problem. You can start on the free plan and upgrade any time."); }
          },
        });
        if (cancelled || !paddle) return;
        paddle.Checkout.open({
          items: [{ priceId: config.priceIds.standard, quantity: 1 }],
          customer: { email: me.email },
          customData: { organizationId: config.organizationId },
          settings: { successUrl: `${window.location.origin}/welcome` },
        });
      } catch {
        // Not signed in or billing not configured: don't block the new account.
        if (!cancelled) goToApp();
      }
    })();
    return () => { cancelled = true; };
  }, []);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--color-canvas)] px-6">
      <div className="flex flex-col items-center gap-4 text-center">
        <span className="text-lg font-semibold tracking-tight">Lead Reev</span>
        <p className="text-sm text-[var(--color-muted)]">{message}</p>
        {declined && (
          <Button variant="secondary" onClick={() => { window.location.href = dashboardUrl(); }}>
            Continue with the free plan
          </Button>
        )}
      </div>
    </main>
  );
}
