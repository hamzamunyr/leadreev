"use client";

import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import NumberFlow from "@number-flow/react";
import { initializePaddle, type Paddle } from "@paddle/paddle-js";
import { apiFetch } from "@/lib/api";
import { TIERS } from "@/lib/paddleTiers";
import { Button, Switch } from "@/components/ui";
import { PublicFooter } from "@/components/PublicFooter";

type Interval = "month" | "year";

interface PublicPaddleConfig {
  clientToken: string;
  environment: "sandbox" | "production";
  priceIds: {
    pro: { month: string; year: string };
    growth: { month: string; year: string };
  };
}

interface Session {
  email: string;
  organizationId: string;
}

export function PricingClient({ countryCode }: { countryCode?: string }) {
  const router = useRouter();
  const switchId = useId();
  const [interval, setInterval] = useState<Interval>("year");
  const [paddle, setPaddle] = useState<Paddle | null>(null);
  const [config, setConfig] = useState<PublicPaddleConfig | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  // Raw numeric monthly-equivalent totals (major units, e.g. 25 for $25.00), NOT formatted
  // strings — this is what makes the NumberFlow digit-flip animation possible/safe: NumberFlow
  // formats the number itself via Intl.NumberFormat given the currencyCode, the same safe path
  // as the plain (non-animated) formatting used elsewhere. We never re-parse an already-formatted
  // string; this number comes straight from Paddle's raw `totals.total` (divided for yearly).
  const [monthlyEquivalents, setMonthlyEquivalents] = useState<Record<string, number>>({});
  const [currencyCode, setCurrencyCode] = useState<string>("USD");
  const [error, setError] = useState<string | null>(null);

  // Optional session lookup — never redirects. This page must work for anonymous visitors;
  // we only use the session (if any) to prefill checkout email and attribute the subscription.
  useEffect(() => {
    apiFetch("/auth/me")
      .then(setSession)
      .catch(() => setSession(null));
  }, []);

  useEffect(() => {
    apiFetch("/billing/checkout/paddle/public-config")
      .then(async (cfg: PublicPaddleConfig) => {
        setConfig(cfg);
        const instance = await initializePaddle({ token: cfg.clientToken, environment: cfg.environment });
        if (instance) setPaddle(instance);
      })
      .catch(() => setError("Pricing isn't available right now — please try again shortly."));
  }, []);

  useEffect(() => {
    if (!paddle || !config) return;
    const items = [
      { priceId: config.priceIds.pro.month, quantity: 1 },
      { priceId: config.priceIds.pro.year, quantity: 1 },
      { priceId: config.priceIds.growth.month, quantity: 1 },
      { priceId: config.priceIds.growth.year, quantity: 1 },
    ];
    paddle
      .PricePreview({
        items,
        ...(countryCode ? { address: { countryCode } } : {}),
      })
      .then((res) => {
        const byId: Record<string, number> = {};
        for (const line of res.data.details.lineItems) {
          // Always the RAW numeric total (minor units, e.g. "2500" = $25.00) — never Paddle's
          // pre-formatted string. This is what NumberFlow animates between on toggle/currency
          // change; NumberFlow does its own Intl.NumberFormat-based formatting from this number
          // plus currencyCode below, so correctness is preserved the same way the earlier
          // non-animated version was, just via NumberFlow's formatter instead of ours directly.
          const minorUnits = Number(line.totals.total);
          byId[line.price.id] = line.price.billingCycle?.interval === "year" ? minorUnits / 12 / 100 : minorUnits / 100;
        }
        setMonthlyEquivalents(byId);
        setCurrencyCode(res.data.currencyCode);
      })
      .catch(() => {
        // Price preview failing isn't fatal — the tiers still render, just without a live price.
      });
  }, [paddle, config, countryCode]);

  function priceIdFor(planKey: "pro" | "growth"): string | null {
    if (!config) return null;
    return config.priceIds[planKey][interval];
  }

  function subscribe(planKey: "pro" | "growth" | null) {
    setError(null);
    if (!planKey) {
      router.push("/signup");
      return;
    }
    const priceId = priceIdFor(planKey);
    if (!paddle || !priceId) {
      setError("Checkout isn't ready yet — try again in a moment.");
      return;
    }
    if (!session) {
      // We need an account to attribute the subscription to — send them to sign up first,
      // carrying the plan choice so Settings can pick it back up after they're in.
      router.push(`/signup?plan=${planKey}&interval=${interval}`);
      return;
    }
    paddle.Checkout.open({
      items: [{ priceId, quantity: 1 }],
      customer: { email: session.email },
      customData: { organizationId: session.organizationId },
      settings: {
        displayMode: "overlay",
        variant: "one-page",
        successUrl: `${window.location.origin}/welcome`,
      },
    });
  }

  return (
    <main className="mx-auto max-w-5xl px-6 py-16 flex flex-col gap-10">
      <div className="flex flex-col items-center gap-2 text-center">
        <h1 className="text-4xl font-semibold tracking-[-0.5px] text-balance">Simple pricing that scales with you</h1>
        <p className="text-muted text-pretty">Start free. Upgrade when you need more room.</p>

        <div className="flex items-center gap-4 mt-6 mb-4 bg-surface-soft border border-hairline rounded-md w-fit p-3">
          <label htmlFor={switchId} className={`text-sm transition-colors cursor-pointer ${interval === "month" ? "text-ink font-medium" : "text-muted"}`}>
            Monthly
          </label>
          <Switch id={switchId} checked={interval === "year"} onCheckedChange={(checked) => setInterval(checked ? "year" : "month")} />
          <div className="flex items-center gap-2">
            <label htmlFor={switchId} className={`text-sm transition-colors cursor-pointer ${interval === "year" ? "text-ink font-medium" : "text-muted"}`}>
              Yearly
            </label>
            <span className="px-2 py-0.5 text-[10px] font-bold rounded-full uppercase bg-primary text-white">Save 20%</span>
          </div>
        </div>
      </div>

      {error && <p className="text-center text-sm text-error">{error}</p>}

      <div className="grid lg:grid-cols-3 gap-4 items-stretch">
        {TIERS.map((tier) => {
          const priceId = tier.planKey ? priceIdFor(tier.planKey) : null;
          const fallback = tier.fallbackPrice?.[interval];
          const numericPrice = (priceId ? monthlyEquivalents[priceId] : undefined) ?? fallback;
          const isFeatured = tier.planKey === "pro";
          return (
            <div
              key={tier.name}
              className={`rounded-lg p-8 flex flex-col border transition-all ${
                isFeatured ? "bg-[#101010] text-white scale-105 shadow-2xl z-10 border-transparent" : "bg-surface-soft border-hairline"
              }`}
            >
              <div className="text-left mb-8">
                <div className="flex items-center gap-2">
                  <h4 className="font-bold text-lg">{tier.name}</h4>
                  {isFeatured && <span className="px-2 py-0.5 text-[10px] font-bold rounded-full uppercase bg-white text-ink">Most popular</span>}
                </div>
                <p className={`text-sm ${isFeatured ? "text-white/60" : "text-muted"}`}>{tier.description}</p>
              </div>

              <div className="mb-8 text-left">
                <div className="flex items-baseline gap-1">
                  <span className={`text-4xl font-bold tabular-nums ${isFeatured ? "text-white" : "text-ink"}`}>
                    {tier.planKey === null || numericPrice !== undefined ? (
                      <NumberFlow
                        value={tier.planKey === null ? 0 : numericPrice!}
                        format={{ style: "currency", currency: currencyCode, minimumFractionDigits: 0, maximumFractionDigits: 2 }}
                      />
                    ) : (
                      "…"
                    )}
                  </span>
                  {tier.planKey && <span className={`text-sm ${isFeatured ? "text-white/60" : "text-muted"}`}>/mo</span>}
                </div>
                {tier.trialDays && (
                  <p className={`text-xs mt-1 font-medium ${isFeatured ? "text-white/80" : "text-ink"}`}>{tier.trialDays}-day free trial, cancel anytime</p>
                )}
              </div>

              <Button
                variant={isFeatured ? "primary" : "secondary"}
                className={`w-full mb-8 h-14 rounded-lg ${isFeatured ? "bg-white/10 border border-white/20 text-white hover:bg-white/20" : ""}`}
                onClick={() => subscribe(tier.planKey)}
              >
                {tier.planKey === null ? "Start free" : tier.trialDays ? `Start ${tier.trialDays}-day free trial` : `Get ${tier.name}`}
              </Button>

              <div className={`space-y-4 pt-8 border-t text-left ${isFeatured ? "border-white/20" : "border-hairline"}`}>
                {tier.features.map((f) => (
                  <div key={f} className={`flex items-center gap-3 text-sm ${isFeatured ? "text-white/80" : "text-muted"}`}>
                    <Check className="size-4 shrink-0" />
                    {f}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <PublicFooter />
    </main>
  );
}
