// Tier data for the public pricing page. Mirrors the plans actually sold — see
// prd.md section 3. Edit copy/features here; Paddle price IDs are never hardcoded —
// they're fetched at runtime from /billing/checkout/paddle/public-config so sandbox vs.
// live and any future price changes never require a redeploy of this file.
export interface Tier {
  name: string;
  description: string;
  features: string[];
  // Which config bucket this tier's real price comes from. null = no Paddle price at all
  // (the Free tier just links to signup — there's nothing to check out).
  planKey: "pro" | "growth" | null;
  // Set on both paid prices (monthly and yearly) in Paddle directly — 14 days, requires a
  // payment method upfront. This is UI copy only; the actual trial behavior (first charge
  // deferred, $0 due at checkout) comes from Paddle's own `trial_period` on the price.
  trialDays?: number;
  // USD monthly-equivalent, shown instantly on first render (no "…" flash while the live,
  // localized price loads from Paddle). Once PricePreview resolves, NumberFlow animates from
  // this to the real value — for a US/USD visitor they're usually identical anyway. Update
  // these by hand whenever the catalog price changes (see the Paddle price IDs in api/env.ts).
  fallbackPrice?: { month: number; year: number };
}

export const TIERS: Tier[] = [
  {
    name: "Free",
    description: "For trying Leadreev out.",
    features: ["1 website (500 visits/mo)", "100 leads", "1 booking event type", "~10 AI actions/mo", "Leadreev branding"],
    planKey: null,
  },
  {
    name: "Pro",
    description: "For solo founders and small teams.",
    features: ["Unlimited websites & leads", "Custom domain", "Full booking features", "~1,000 automation runs/mo", "~200 AI actions/mo", "No branding"],
    planKey: "pro",
    trialDays: 14,
    fallbackPrice: { month: 25, year: 20 },
  },
  {
    name: "Growth",
    description: "For growing teams that need more room.",
    features: ["Everything in Pro", "Multiple seats", "Higher automation & AI limits", "Priority support"],
    planKey: "growth",
    trialDays: 14,
    fallbackPrice: { month: 59, year: 47.2 },
  },
];
