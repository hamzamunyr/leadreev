// Builds the home page, the demo sites page, the blog (index + posts), the sitemap and llms.txt.
// Text lives in site/content/home.json, blog.json and blog/*.json.
// Run from the repo root: node site/build-home.mjs
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { blogPages, loadBlog, postCards, sitemapXml } from "./blog.mjs";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const c = JSON.parse(readFileSync(join(root, "content/home.json"), "utf8"));
// Real build date, reused for the WebSite schema's dateModified and the visible footer note.
const buildDate = new Date().toISOString().slice(0, 10);
// Google tag + PostHog snippets live in their own file so the page can be rebuilt from scratch.
// CSS is inlined into every page: no render-blocking request, which matters most on slow mobile.
const css = ["site.css", "home.css"].map((f) => readFileSync(join(root, "public/assets", f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ").trim()).join("");
// Scripts are cached for a year; the hash in the URL changes whenever the file does.
const ver = (f) => createHash("md5").update(readFileSync(join(root, "public/assets", f))).digest("hex").slice(0, 8);
// Guard: the same demo site must not be listed twice (compare host and path, ignoring case and a trailing slash).
const seenDemos = new Set();
for (const d of c.demos.items) {
  const key = d.url.toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/\/+$/, "");
  if (seenDemos.has(key)) throw new Error("Duplicate demo site: " + d.url);
  seenDemos.add(key);
}
const analytics = readFileSync(join(root, "content/analytics.html"), "utf8").trim();

const esc = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const svg = (d, size = 20, sw = 1.8) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const icons = {
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
  star: '<path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.9L12 17.8 5.8 21.1 7 14.2 2 9.3l6.9-1z"/>',
  inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5.1L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.7 4H7.3a2 2 0 0 0-1.8 1.1z"/>',
  chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  refresh: '<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 21v-5h5"/><path d="M3 12A9 9 0 0 1 18.5 5.8L21 8"/><path d="M21 3v5h-5"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  arrow: '<path d="M4.5 12h15M13.5 6l6 6-6 6"/>',
  chevron: '<path d="M6 9l6 6 6-6"/>',
};

const ctaBtn = (label, cls = "btn-dark btn-lg") =>
  `<button type="button" class="btn ${cls}" data-open-form>${esc(label)}</button>`;

const hrefFor = (href, prefix) => (href.startsWith("#") ? prefix + href : href);

const renderNav = (p) => `
<div class="blur" aria-hidden="true"></div>
<header>
  <nav class="nav wide" id="nav">
    <div class="nav-row">
      <a class="brand" href="/"><span class="mark"><span></span></span><b>${esc(c.brand)}</b></a>
      <div class="links">
        ${c.nav.links.map((l) => `<a href="${esc(hrefFor(l.href, p))}">${esc(l.label)}</a>`).join("\n        ")}
      </div>
      <div class="nav-cta">
        ${ctaBtn(c.nav.cta, "btn-dark")}
      </div>
      <button class="burger" id="burger" type="button" aria-label="Open menu" aria-expanded="false">
        <svg class="h" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" aria-hidden="true"><path d="M3 6h10M3 10h10"/></svg>
        <svg class="x" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9"/></svg>
      </button>
    </div>
    <div class="mlinks">
      ${c.nav.links.map((l) => `<a href="${esc(hrefFor(l.href, p))}">${esc(l.label)}</a>`).join("\n      ")}
    </div>
  </nav>
</header>`;

const hero = `
<section class="wrap hero">
  <div class="hero-in">
    <span class="tag"><i></i>${esc(c.hero.badge)}</span>
    <h1 class="display">${esc(c.hero.title)}</h1>
    <p class="lede">${esc(c.hero.subtitle)}</p>
    <div class="actions">
      ${ctaBtn(c.hero.primaryCta)}
      <a class="tlink" href="${esc(c.hero.secondaryHref)}">${esc(c.hero.secondaryCta)}</a>
    </div>
    <ul class="feats">
      ${c.hero.perks.map((p) => `<li>${svg(icons.check, 16, 2)}${esc(p)}</li>`).join("\n      ")}
    </ul>
  </div>
  <div class="stage">
    <div class="mock">
      <div class="mock-h"><b class="display">${esc(c.hero.mock.title)}</b><span class="pill">${esc(c.hero.mock.pill)}</span></div>
      ${c.hero.mock.rows
        .map(
          (r, i) =>
            `<div class="row"><span class="av"></span><div class="bars"><div class="bar ${i % 2 ? "m" : "s"}"></div><div class="bar ${i % 2 ? "s" : "m"} t"></div></div><span class="st${i ? " g" : ""}">${esc(r.state)}</span></div>`,
        )
        .join("\n      ")}
    </div>
  </div>
  <div class="stats">
    ${c.stats.map((s) => `<div><b class="display">${esc(s.value)}</b><p>${esc(s.label)}</p></div>`).join("\n    ")}
  </div>
</section>`;

const head = (s) => `
    <div class="head">
      <span class="tag sm"><i></i>${esc(s.tag)}</span>
      <h2 class="display">${esc(s.title)}</h2>
      ${s.subtitle ? `<p>${esc(s.subtitle)}</p>` : ""}
    </div>`;

const demoTones = ["a", "b", "c"];
const demoGrid = `
  <div class="demo-grid">
    ${c.demos.items
      .map(
        (d, i) => `<article class="demo rv" data-trade="${esc(d.trade)}">
      ${
        d.image
          ? `<div class="shot has-img"><div class="browser"><i></i><i></i><i></i></div><img src="${esc(d.image)}" alt="Screenshot of the ${esc(d.trade)} demo website" width="720" height="540" ${i === 0 ? "fetchpriority=\"high\"" : "loading=\"lazy\""} decoding="async"></div>`
          : `<div class="shot ${demoTones[i % 3]}" role="img" aria-label="Placeholder screenshot of a ${esc(d.trade)} website">
        <div class="browser"><i></i><i></i><i></i></div>
        <div class="shot-body"><div class="sb-h"></div><div class="sb-p"></div><div class="sb-p s"></div><div class="sb-btn"></div></div>
      </div>`
      }
      <div class="demo-meta"><div><b>${esc(d.trade)}</b><span>${esc(d.name)}</span></div>
        ${d.url ? `<a class="tlink" href="${esc(d.url)}" target="_blank" rel="noopener">${esc(c.demos.linkLabel)}</a>` : ""}
      </div>
    </article>`,
      )
      .join("\n    ")}
  </div>`;

// Filter chips by trade. Hidden until home.js runs, so without JavaScript every demo is simply shown.
const trades = [...new Set(c.demos.items.map((d) => d.trade))];
const demoFilter = `<div class="filters" data-filters hidden role="group" aria-label="Filter demo sites by business type"><button type="button" class="chip" data-trade="" aria-pressed="true">All</button>${trades
  .map((t) => `<button type="button" class="chip" data-trade="${esc(t)}" aria-pressed="false">${esc(t)}</button>`)
  .join("")}</div>`;

const renderDemosMain = () => `<main id="main">
<section class="wrap section page-top" id="demos">${demoCrumbs.html}${head(c.demos).replace("<h2", "<h1").replace("</h2>", "</h1>")}${demoFilter}${demoGrid}
</section>${final}
</main>`;

const whatHead = head(c.whatYouGet);
const what = `
<section class="wrap section" id="what-you-get">${whatHead}
  <div class="grid">
    ${c.whatYouGet.items
      .map(
        (it) => `<div class="gcard rv"><span class="gi">${svg(icons[it.icon], 26)}</span><div><h3>${esc(it.title)}</h3><p>${esc(it.text)}</p></div></div>`,
      )
      .join("\n    ")}
  </div>
</section>`;

const how = `
<section class="wrap section" id="how">${head(c.how)}
  <div class="steps">
    ${c.how.steps
      .map((s, i) => `<div class="step rv"><span class="num">${i + 1}</span><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></div>`)
      .join("\n    ")}
  </div>
</section>`;

const guarantee = `
<section class="wrap guarantee-wrap">
  <div class="guarantee rv"><b class="display">${esc(c.guarantee.title)}</b><span>${esc(c.guarantee.text)}</span></div>
</section>`;

const faq = `
<section class="wrap section" id="faq">${head(c.faq)}
  <div class="faq">
    ${c.faq.items
      .map(
        (f) => `<div class="qa"><button type="button" class="q" aria-expanded="false"><span>${esc(f.q)}</span>${svg('<path d="M12 5v14M5 12h14"/>', 18, 1.6)}</button><div class="a"><div><p>${esc(f.a)}</p></div></div></div>`,
      )
      .join("\n    ")}
  </div>
</section>`;

// Background of the final band: the demo screenshots in rows that drift left and right.
// home.js builds the tiles in the browser (so the page HTML stays small), shuffles them on each
// visit and gives every tile alt text. Small copies in assets/demos/thumbs/ keep it light.
const thumbFor = (image) => {
  const thumb = image.replace("/demos/", "/demos/thumbs/");
  return existsSync(join(root, "public" + thumb)) ? thumb : image;
};
const demosWithImage = c.demos.items.filter((d) => d.image);
const gallery = demosWithImage.length
  ? `<div class="band-gallery" aria-hidden="true" data-rows="8" data-tiles="14" data-images="${esc(demosWithImage.map((d) => thumbFor(d.image)).join("|"))}" data-alts="${esc(demosWithImage.map((d) => `${d.trade} demo website built by ${c.brand}`).join("|"))}"></div>`
  : "";

const final = `
<section class="cta cta-wrap">
  <div class="band rv">${gallery}<div class="band-in">
    <h2 class="display">${esc(c.final.title)}</h2>
    <p>${esc(c.final.text)}</p>
    ${ctaBtn(c.final.cta, "btn-light btn-lg")}
  </div></div>
</section>`;

const renderFooter = (p) => `
<footer>
  <div class="ft">
    <div>
      <a class="brand" href="/"><span class="mark"><span></span></span><b>${esc(c.brand)}</b></a>
      <p>${esc(c.footer.tagline)}</p>
    </div>
    ${c.footer.columns
      .map((col) => `<div><h3>${esc(col.title)}</h3><ul>${col.links.map((l) => `<li><a href="${esc(hrefFor(l.href, p))}">${esc(l.label)}</a></li>`).join("")}</ul></div>`)
      .join("\n    ")}
  </div>
  <div class="fb">© <span data-year>2026</span> ${esc(c.footer.copyright)} · Page last updated ${esc(buildDate)}</div>
</footer>`;

const f = c.form;
const modal = `
<dialog id="lead-dialog" aria-labelledby="lead-title">
  <form id="lead-form" method="dialog" novalidate>
    <button type="button" class="dlg-x" data-close-form aria-label="${esc(f.close)}">${svg('<path d="M5 5l14 14M19 5L5 19"/>', 18, 1.8)}</button>
    <h2 id="lead-title" class="display">${esc(f.title)}</h2>
    <p class="dlg-intro">${esc(f.intro)}</p>
    <label>${esc(f.fields.name)}<input name="name" autocomplete="name" required maxlength="100" aria-label="${esc(f.fields.name)}"></label>
    <label>${esc(f.fields.businessName)}<input name="businessName" autocomplete="organization" required maxlength="120" aria-label="${esc(f.fields.businessName)}"></label>
    <label>${esc(f.fields.trade)}<select name="trade" required aria-label="${esc(f.fields.trade)}"><option value="" disabled selected>${esc(f.tradePlaceholder)}</option>${f.trades.map((t) => `<option>${esc(t)}</option>`).join("")}</select></label>
    <label>${esc(f.fields.city)}<input name="city" autocomplete="address-level2" required maxlength="80" aria-label="${esc(f.fields.city)}"></label>
    <label>${esc(f.fields.phone)}<input name="phone" type="tel" inputmode="tel" autocomplete="tel" required maxlength="30" aria-label="${esc(f.fields.phone)}"></label>
    <p class="dlg-consent">${esc(f.consent)}</p>
    <p class="dlg-consent">${esc(f.consentLinks).replace("{privacy}", `<a href="/privacy" target="_blank" rel="noopener">${esc(f.consentPrivacy)}</a>`).replace("{terms}", `<a href="/service-terms" target="_blank" rel="noopener">${esc(f.consentTerms)}</a>`)}</p>
    <input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" aria-label="Leave this field blank">
    <p class="dlg-err" id="lead-err" role="alert" hidden>${esc(f.error)} <a href="${esc(c.settings.calUrl)}">${esc(f.errorLink)}</a></p>
    <button class="btn btn-dark btn-lg" type="submit" id="lead-submit" data-label="${esc(f.submit)}" data-sending="${esc(f.sending)}">${esc(f.submit)}</button>
  </form>
</dialog>`;

const sticky = `
<div class="sticky-bar">
  ${c.settings.phone ? `<a class="btn btn-light" href="tel:${esc(c.settings.phone.replace(/[^+\d]/g, ""))}">${esc(c.settings.phoneLabel)}</a>` : ""}
  ${ctaBtn(c.nav.cta, "btn-dark")}
</div>`;

const renderPage = ({ title, description, url, main, prefix, bodyClass, extraHead = "", brand = c.brand }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${url ? `<link rel="canonical" href="${esc(url)}">` : ""}
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(brand)}">
<meta name="application-name" content="${esc(brand)}">
<meta property="og:image" content="https://leadreev.com/og-image.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="https://leadreev.com/og-image.png">
${url ? `<meta property="og:url" content="${esc(url)}">` : ""}
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon-48.png" sizes="48x48" type="image/png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="llms.txt" href="/llms.txt">
<link rel="preload" href="/assets/fonts/Inter-500.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/InterDisplay-500.woff2" as="font" type="font/woff2" crossorigin>
${analytics}
<style>${css}</style>
${extraHead}
</head>
<body class="${bodyClass}" data-cal="${esc(c.settings.calUrl)}" data-api="${esc(c.settings.apiUrl)}">
<a class="skip-link" href="#main">Skip to content</a>
${renderNav(prefix)}
${main}
${renderFooter(prefix)}
${sticky}
${modal}
<script src="/assets/home.js?v=${ver("home.js")}" defer></script>
<script src="/assets/consent.js?v=${ver("consent.js")}" defer></script>
</body>
</html>
`;

// Breadcrumbs: a visible trail with links, plus BreadcrumbList data for Google.
// items: [{ name, href?, url }]. The last item is the current page and has no link.
const crumbs = (items) => {
  const html = `<nav class="crumbs" aria-label="Breadcrumb"><ol>${items
    .map((it, i) => (i < items.length - 1 ? `<li><a href="${esc(it.href)}">${esc(it.name)}</a></li>` : `<li aria-current="page">${esc(it.name)}</li>`))
    .join("")}</ol></nav>`;
  const data = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: it.url })),
  };
  return { html, ld: `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>` };
};
const demoCrumbs = crumbs([
  { name: "Home", href: "/", url: "https://leadreev.com/" },
  { name: c.demos.tag, url: c.demosPage.url },
]);
const whatCrumbs = crumbs([
  { name: "Home", href: "/", url: "https://leadreev.com/" },
  { name: c.whatYouGet.tag, url: c.whatPage.url },
]);
const contactCrumbs = crumbs([
  { name: "Home", href: "/", url: "https://leadreev.com/" },
  { name: c.contactPage.tag, url: c.contactPage.url },
]);
const renderContactMain = () => `<main id="main">
<section class="wrap section page-top" id="contact">${contactCrumbs.html}
  <div class="head">
    <span class="tag sm"><i></i>${esc(c.contactPage.tag)}</span>
    <h1 class="display">${esc(c.contactPage.heading)}</h1>
    <p>${esc(c.contactPage.subtitle)}</p>
  </div>
  <div class="actions">
    <a class="btn btn-dark btn-lg" href="mailto:hello@leadreev.com">${esc(c.contactPage.emailLabel)}</a>
    <a class="tlink" href="${esc(c.settings.calUrl)}">${esc(c.contactPage.bookLabel)}</a>
  </div>
</section>${final}
</main>`;
const renderWhatMain = () => `<main id="main">
<section class="wrap section page-top" id="what-you-get">${whatCrumbs.html}${whatHead.replace("<h2", "<h1").replace("</h2>", "</h1>")}
  <h2 class="sr-only">What's included</h2>
  <div class="grid">
    ${c.whatYouGet.items
      .map((it) => `<div class="gcard rv"><span class="gi">${svg(icons[it.icon], 26)}</span><div><h3>${esc(it.title)}</h3><p>${esc(it.text)}</p></div></div>`)
      .join("\n    ")}
  </div>
</section>${final}
</main>`;

// FAQ data for Google, taken from the same questions shown on the page.
const faqSchema = JSON.stringify({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: c.faq.items.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
}).replace(/</g, "\\u003c");

// Latest posts on the home page, so every post is linked from more than one page.
const blogData = loadBlog(root);
const blogSection = `
<section class="wrap section" id="blog">${head({ tag: blogData.index.tag, title: blogData.index.title, subtitle: blogData.index.subtitle })}
  <div class="blog-grid">
    ${postCards(blogData.posts, blogData.index, esc)}
  </div>
</section>`;

const notFoundMain = `<main id="main">
<section class="wrap section page-top">
  <div class="head">
    <span class="tag sm"><i></i>${esc(c.notFound.tag)}</span>
    <h1 class="display">${esc(c.notFound.title)}</h1>
    <p>${esc(c.notFound.text)}</p>
    <div class="actions">
      ${c.notFound.links.map((l, i) => `<a class="${i === 0 ? "btn btn-dark btn-lg" : "tlink"}" href="${esc(l.href)}">${esc(l.label)}</a>`).join("\n      ")}
    </div>
  </div>
</section>
</main>`;

// Tells Google the site name. The alternate names cover the other ways people write the brand.
// Two separate top-level objects (each with its own @type) rather than one @graph-wrapped
// script: functionally identical, but avoids tools that flag a @graph wrapper's lack of its
// own @type (the wrapper is a container, not an entity, so it was never meant to have one).
const websiteSchema = JSON.stringify({
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": "https://leadreev.com/#website",
  name: c.brand,
  alternateName: ["Leadreev", "LeadReev"],
  url: "https://leadreev.com/",
  inLanguage: "en-US",
  dateModified: buildDate,
}).replace(/</g, "\\u003c");
const organizationSchema = JSON.stringify({
  "@context": "https://schema.org",
  "@type": "Organization",
  "@id": "https://leadreev.com/#organization",
  name: c.brand,
  url: "https://leadreev.com/",
  email: "hello@leadreev.com",
  logo: "https://leadreev.com/apple-touch-icon.png",
  description: c.meta.description,
}).replace(/</g, "\\u003c");

const pages = [
  {
    file: "public/index.html",
    html: renderPage({
      title: c.meta.title,
      description: c.meta.description,
      url: c.meta.url,
      main: `<main id="main">${hero}${how}${guarantee}${faq}${final}\n</main>`,
      prefix: "",
      bodyClass: "home",
      extraHead: `<script type="application/ld+json">${websiteSchema}</script>\n<script type="application/ld+json">${organizationSchema}</script>\n<script type="application/ld+json">${faqSchema}</script>`,
    }),
  },
  {
    file: "public/demos.html",
    html: renderPage({
      title: c.demosPage.title,
      description: c.demosPage.description,
      url: c.demosPage.url,
      main: renderDemosMain(),
      prefix: "/",
      bodyClass: "home",
      extraHead: demoCrumbs.ld,
    }),
  },
];

pages.push({
  file: "public/contact.html",
  html: renderPage({
    title: c.contactPage.title,
    description: c.contactPage.description,
    url: c.contactPage.url,
    main: renderContactMain(),
    prefix: "/",
    bodyClass: "home",
    extraHead: contactCrumbs.ld,
  }),
});

pages.push({
  file: "public/what-you-get.html",
  html: renderPage({
    title: c.whatPage.title,
    description: c.whatPage.description,
    url: c.whatPage.url,
    main: renderWhatMain(),
    prefix: "/",
    bodyClass: "home",
    extraHead: whatCrumbs.ld,
  }),
});

const blog = blogPages({ root, brand: c.brand, esc, head, final, renderPage, crumbs });
pages.push(...blog.pages);
pages.push({
  file: "public/404.html",
  html: renderPage({
    title: c.notFound.title + " | " + c.brand,
    description: c.notFound.description,
    url: "",
    main: notFoundMain,
    prefix: "/",
    bodyClass: "home",
  }),
});
mkdirSync(join(root, "public/blog"), { recursive: true });

for (const { file, html } of pages) {
  // Guard: no em dashes, arrows, or the old brand spelling in visible text.
  const pageText = html
    .replace(/<script[\s\S]*?<\/script>/g, "")
    .replace(/<style[\s\S]*?<\/style>/g, "")
    .replace(/<[^>]+>/g, " ");
  const bad = pageText.match(/[\u2014\u2013\u2192\u2190]|Leadreev/);
  if (bad) throw new Error("Disallowed text in " + file + ": " + bad[0]);
  writeFileSync(join(root, file), html);
  console.log("Wrote site/" + file + " (" + html.length + " bytes)");
}

writeFileSync(join(root, "public/sitemap.xml"), sitemapXml(blog.posts));
console.log("Wrote site/public/sitemap.xml (" + (blog.posts.length + 11) + " urls)");

const llms = [
  "# " + c.brand,
  "",
  "> " + c.meta.description,
  "",
  "## Pages",
  "- [Home](https://leadreev.com/): " + c.hero.title,
  "- [Demo sites](https://leadreev.com/demos): " + c.demos.subtitle,
  "- [What you get](https://leadreev.com/what-you-get): " + c.whatYouGet.subtitle,
  "- [Pricing](https://leadreev.com/pricing): " + c.pricing.planName + " for " + c.pricing.price + c.pricing.per + ", " + c.pricing.setup + ".",
  "- [Blog](https://leadreev.com/blog): " + blog.index.subtitle,
  "- [Contact](https://leadreev.com/contact): " + c.contactPage.subtitle,
  "",
  "## Blog posts",
  ...blog.posts.map((p) => "- [" + p.title + "](https://leadreev.com/blog/" + p.slug + "): " + p.description),
  "",
  "## Legal",
  "- [Service Terms](https://leadreev.com/service-terms)",
  "- [Privacy](https://leadreev.com/privacy)",
  "- [Terms](https://leadreev.com/terms)",
  "- [Cookies](https://leadreev.com/cookies)",
  "- [Refunds](https://leadreev.com/refund)",
  "",
].join("\n");
writeFileSync(join(root, "public/llms.txt"), llms);
console.log("Wrote site/public/llms.txt");
