// Content for the /pricing page. The plan, groups, notes, guarantee and FAQ answers are copied from
// site/content/home.json (the home page). If you change them there, change them here too.
// This file is only used by the pricing folder, so it is safe to edit without touching billing code.

const HOME = "https://leadreev.com";

export const content = {
  "meta": {
    "title": "Pricing | $0 Setup, $167 a Month | Lead Reev",
    "description": "One simple price for local service businesses: a free custom website plus the Lead Reev System for $167 a month. No setup fee. 30 day money back guarantee."
  },
  "hero": {
    "title": "One simple price",
    "subtitle": "The Lead Reev System costs $167 a month with no setup fee. Everything is included: a free custom website, lead capture, reviews, CRM and reporting."
  },
  "plan": {
    "name": "The Lead Reev System",
    "price": "$167",
    "per": "/month",
    "setup": "$0 setup fee",
    "cta": "Get My Free Site"
  },
  "groups": [
    {
      "title": "Your Website",
      "items": [
        "Custom site, up to 5 pages",
        "Hosting, domain and security",
        "Local SEO setup",
        "Weekly blog post",
        "Unlimited updates"
      ]
    },
    {
      "title": "Lead Capture",
      "items": [
        "AI chatbot, 24/7",
        "Missed call text back",
        "Online booking",
        "Instant lead alerts",
        "Quote follow up",
        "Lead inbox app"
      ]
    },
    {
      "title": "Reviews and Reputation",
      "items": [
        "Review requests",
        "Review monitoring and replies",
        "Google Business Profile setup",
        "Reviews shown on your site"
      ]
    },
    {
      "title": "CRM and Automation",
      "items": [
        "CRM",
        "Up to 3 custom automations",
        "Monthly newsletter",
        "Old customer revival campaign"
      ]
    },
    {
      "title": "Reporting and Support",
      "items": [
        "Monthly lead report",
        "Done for you setup",
        "Support reply within 24 hours"
      ]
    }
  ],
  "notes": [
    "Includes up to 500 texts a month.",
    "One extra job a month pays for it many times over."
  ],
  "guarantee": {
    "title": "30 day money back guarantee.",
    "text": "Price locked for life."
  },
  "faq": {
    "title": "Questions we hear a lot",
    "items": [
      {
        "q": "Is the website really free?",
        "a": "Yes. We build your website at no cost. You pay $0 to get started. You only pay $167 a month for the Lead Reev System that runs your leads."
      },
      {
        "q": "Is there a contract?",
        "a": "No long contract. You pay month to month. Your price is locked for life, so it never goes up."
      },
      {
        "q": "How long does it take?",
        "a": "Most sites go live in 7 days. It starts with a quick 30 minute call."
      }
    ]
  }
} as const;

// Where the "Get My Free Site" button goes -- straight to booking, no lead-capture form.
export const FORM_URL = "https://cal.com/hamzamunyr/30min";

export const navLinks = [
  { label: "Demo Sites", href: `${HOME}/demos` },
  { label: "What You Get", href: `${HOME}/what-you-get` },
  { label: "Pricing", href: `${HOME}/pricing` },
  { label: "FAQ", href: `${HOME}/#faq` },
  { label: "Blog", href: `${HOME}/blog` },
] as const;

export const legalLinks = [
  { label: "Privacy", href: `${HOME}/privacy` },
  { label: "Terms", href: `${HOME}/terms` },
  { label: "Cookies", href: `${HOME}/cookies` },
  { label: "Refunds", href: `${HOME}/refund` },
  { label: "Service Terms", href: `${HOME}/service-terms` },
] as const;

export const HOME_URL = HOME;
