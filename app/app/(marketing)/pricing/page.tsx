import { headers } from "next/headers";
import { PricingClient } from "./PricingClient";

// We're deployed on Cloudflare Workers (not Vercel), so the edge already stamps every
// request with `cf-ipcountry` before it reaches this server component — no extra lookup
// needed. Cloudflare uses "XX" (or "T1" for Tor) when it can't determine a country; treat
// both as "unknown" and pass nothing to the client, so Paddle.PricePreview() falls back to
// its own IP-based geolocation instead of us guessing.
async function getCountryCode(): Promise<string | undefined> {
  const h = await headers();
  const country = h.get("cf-ipcountry");
  if (!country || country === "XX" || country === "T1") return undefined;
  return country;
}

export default async function PricingPage() {
  const countryCode = await getCountryCode();
  return <PricingClient countryCode={countryCode} />;
}
