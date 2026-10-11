import type { Metadata } from "next";
import { content, FORM_URL, HOME_URL, legalLinks } from "./content";
import { PricingFaq } from "./PricingFaq";
import { PricingHeader } from "./PricingHeader";

export const metadata: Metadata = {
  title: content.meta.title,
  description: content.meta.description,
  alternates: { canonical: `${HOME_URL}/pricing` },
  openGraph: {
    title: content.meta.title,
    description: content.meta.description,
    url: `${HOME_URL}/pricing`,
    type: "website",
    siteName: "Lead Reev",
    images: [{ url: `${HOME_URL}/og-image.png`, width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary_large_image",
    images: [`${HOME_URL}/og-image.png`],
  },
};

// Inter Display is the headline font on the home page. It is served by the marketing site, so the
// absolute URL works on both domains; if it fails to load, headlines fall back to Inter.
const fontCss = `
@font-face{font-family:"Inter Display";src:url("${HOME_URL}/assets/fonts/InterDisplay-500.woff2") format("woff2");font-weight:500;font-style:normal;font-display:swap}
.pr-display{font-family:"Inter Display",var(--font-inter),system-ui,sans-serif;letter-spacing:-.03em}
`;

function Check() {
  return (
    <span className="mt-px flex size-5 shrink-0 items-center justify-center rounded-full bg-[#1dcc5d]/20 text-[#1dcc5d]">
      <svg viewBox="0 0 24 24" width={14} height={14} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M20 6L9 17l-5-5" />
      </svg>
    </span>
  );
}

// Data for Google: the FAQ shown on the page and the breadcrumb trail. JSON.stringify output is made safe for a script tag.
const safeJson = (data: unknown) => JSON.stringify(data).replace(/</g, "\\u003c");

const breadcrumbData = {
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: [
    { "@type": "ListItem", position: 1, name: "Home", item: `${HOME_URL}/` },
    { "@type": "ListItem", position: 2, name: "Pricing", item: `${HOME_URL}/pricing` },
  ],
};

// Service + Offer: the one concrete, stated price. Lives here, not in a FAQ, so Google and AI
// answers can pick up "$167/month" directly rather than guessing from prose.
const serviceData = {
  "@context": "https://schema.org",
  "@type": "Service",
  name: "Lead Reev System",
  serviceType: "Website design and lead management system for local service businesses",
  provider: { "@type": "Organization", "@id": `${HOME_URL}/#organization`, name: "Lead Reev" },
  areaServed: "US",
  audience: { "@type": "Audience", audienceType: "Local service businesses" },
  url: `${HOME_URL}/pricing`,
  offers: {
    "@type": "Offer",
    url: `${HOME_URL}/pricing`,
    price: "167",
    priceCurrency: "USD",
    availability: "https://schema.org/InStock",
    priceSpecification: { "@type": "UnitPriceSpecification", price: "167", priceCurrency: "USD", unitText: "MONTH" },
  },
};

export default function PricingPage() {
  const { hero, plan, groups, notes, guarantee, faq } = content;

  return (
    <div className="min-h-screen bg-[#f8f8f8] font-medium tracking-[-0.03em] text-black">
      <style>{fontCss}</style>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJson(breadcrumbData) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJson(serviceData) }} />
      <PricingHeader />

      <main className="mx-auto max-w-[1152px] px-5 pb-8 pt-[128px] md:px-6 md:pt-[151px]">
        <nav aria-label="Breadcrumb" className="mb-8 text-sm text-black/60">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li>
              <a href={HOME_URL} className="text-black underline underline-offset-[3px]">
                Home
              </a>
            </li>
            <li aria-hidden className="opacity-50">
              /
            </li>
            <li aria-current="page">Pricing</li>
          </ol>
        </nav>
        <section className="flex flex-col items-center gap-5 text-center">
          <h1 className="pr-display text-[clamp(38px,5vw,54px)] font-medium leading-[1.1]">{hero.title}</h1>
          <p className="max-w-[520px] text-balance text-lg leading-[27px] text-black/60">{hero.subtitle}</p>
        </section>

        {/* The one plan */}
        <section className="mx-auto mt-[54px] max-w-[520px] rounded-[20px] bg-black p-3.5 text-white">
          <div className="flex flex-col rounded-[14px] bg-white/20 p-6 md:p-8">
            <div className="text-lg tracking-[-0.04em]">{plan.name}</div>
            <div className="mt-8 flex items-baseline gap-1.5">
              <span className="pr-display text-5xl font-medium leading-none md:text-[56px]">{plan.price}</span>
              <span className="text-sm opacity-60">{plan.per}</span>
            </div>
            <p className="mt-3.5 text-lg text-white/60">{plan.setup}</p>
            <a
              href={FORM_URL}
              className="mt-7 flex h-12 items-center justify-center rounded-[10px] bg-white text-base font-medium tracking-[-0.03em] text-black transition-transform hover:scale-[1.02]"
            >
              {plan.cta}
            </a>
          </div>
        </section>

        <ul className="mx-auto mt-6 flex max-w-[520px] flex-col items-center gap-1.5 text-center text-sm leading-5 text-black/60">
          {notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>

        {/* What is included */}
        <section className="mt-[54px] grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {groups.map((g) => (
            <div key={g.title} className="rounded-[14px] bg-white p-6">
              <h2 className="pr-display text-2xl font-medium leading-[1.2] tracking-[-0.04em]">{g.title}</h2>
              <ul className="mt-5 flex flex-col gap-2.5">
                {g.items.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-base leading-[22px]">
                    <Check />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>

        <div className="mx-auto mt-10 flex max-w-[1000px] flex-wrap items-center justify-center gap-x-3.5 gap-y-1.5 rounded-[14px] bg-white px-6 py-5 text-center">
          <b className="pr-display text-xl font-medium">{guarantee.title}</b>
          <span className="text-xl text-black/60">{guarantee.text}</span>
        </div>

        <section className="mt-[104px]">
          <h2 className="pr-display text-center text-[clamp(36px,4.2vw,48px)] font-medium leading-[1.2]">{faq.title}</h2>
          <PricingFaq items={faq.items} />
        </section>
      </main>

      <footer className="px-5 pb-9 pt-16">
        <div className="mx-auto flex max-w-[1152px] flex-col gap-4 border-t border-black/[0.08] pt-6 text-sm text-black/60 md:flex-row md:items-center md:justify-between">
          <span>© {new Date().getFullYear()} Lead Reev. All rights reserved.</span>
          <nav className="flex flex-wrap gap-x-5 gap-y-2">
            {legalLinks.map((l) => (
              <a key={l.label} href={l.href} className="hover:text-black">
                {l.label}
              </a>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  );
}
