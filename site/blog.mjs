// Blog pages for leadreev.com. Used by build-home.mjs.
// - site/content/blog.json is the text for the /blog index page
// - site/content/blog/<slug>.json is one post:
//     title, description (120 to 155 characters), seoTitle (optional, 60 characters or fewer),
//     date, category, excerpt, body
//   body items: { type: "p", text } | { type: "h2", text } | { type: "ul", items: [...] }
//     | { type: "cta", text, label } -- a real link to the booking page, not just plain text
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const SITE = "https://leadreev.com";

export function loadBlog(root) {
  const index = JSON.parse(readFileSync(join(root, "content/blog.json"), "utf8"));
  const dir = join(root, "content/blog");
  const posts = readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => ({ slug: f.replace(/\.json$/, ""), ...JSON.parse(readFileSync(join(dir, f), "utf8")) }))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.slug.localeCompare(b.slug)));
  return { index, posts };
}

const formatDate = (iso) =>
  new Date(iso + "T00:00:00Z").toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });

// Cards that link to posts. Used on the blog index, the home page and under every post.
export function postCards(posts, index, esc) {
  return posts
    .map(
      (p) => `<a class="bcard rv" href="/blog/${esc(p.slug)}">
      <span class="bc-cat">${esc(p.category)}</span>
      <h3>${esc(p.title)}</h3>
      <p>${esc(p.excerpt)}</p>
      <span class="bc-foot"><span>${esc(formatDate(p.date))}</span><b>${esc(index.readMore)}</b></span>
    </a>`,
    )
    .join("\n    ");
}

export function blogPages({ root, brand, esc, head, final, renderPage, crumbs, calUrl }) {
  const { index, posts } = loadBlog(root);

  const indexCrumbs = crumbs([
    { name: "Home", href: "/", url: `${SITE}/` },
    { name: index.tag, url: index.meta.url },
  ]);

  const indexMain = `<main id="main">
<section class="wrap section page-top" id="posts">${indexCrumbs.html}${head({ tag: index.tag, title: index.title, subtitle: index.subtitle }).replace("<h2", "<h1").replace("</h2>", "</h1>")}
  <h2 class="sr-only">All posts</h2>
  <div class="blog-grid">
    ${postCards(posts, index, esc)}
  </div>
</section>${final}
</main>`;

  const pages = [
    {
      file: "public/blog.html",
      html: renderPage({
        title: index.meta.title,
        description: index.meta.description,
        url: index.meta.url,
        main: indexMain,
        prefix: "/",
        bodyClass: "home",
        extraHead: indexCrumbs.ld,
      }),
    },
  ];

  // A paragraph can link to another page with [text](/path) -- esc() first (so nothing in the
  // link text or URL is treated as markup), then turn the still-intact brackets into a real <a>.
  const linkify = (text) => esc(text).replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');

  for (const p of posts) {
    const body = p.body
      .map((b) => {
        if (b.type === "h2") return `<h2>${esc(b.text)}</h2>`;
        if (b.type === "ul") return `<ul>${b.items.map((i) => `<li>${linkify(i)}</li>`).join("")}</ul>`;
        if (b.type === "cta") return `<p class="post-cta"><a class="btn btn-dark btn-lg" href="${esc(calUrl)}">${esc(b.label)}</a><span>${esc(b.text)}</span></p>`;
        return `<p>${linkify(b.text)}</p>`;
      })
      .join("\n      ");
    const url = `${SITE}/blog/${p.slug}`;
    const jsonLd = JSON.stringify({
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: p.title,
      description: p.description,
      image: `${SITE}/og-image.png`,
      datePublished: p.date,
      dateModified: p.updated || p.date,
      author: { "@type": "Organization", name: brand },
      publisher: { "@type": "Organization", name: brand, logo: { "@type": "ImageObject", url: `${SITE}/apple-touch-icon.png` } },
      mainEntityOfPage: { "@type": "WebPage", "@id": url },
    }).replace(/</g, "\\u003c");

    const postCrumbs = crumbs([
      { name: "Home", href: "/", url: `${SITE}/` },
      { name: index.tag, href: "/blog", url: index.meta.url },
      { name: p.title, url },
    ]);
    const others = posts.filter((o) => o.slug !== p.slug);

    const main = `<main id="main">
<article class="wrap section page-top post">
  ${postCrumbs.html}
  <div class="post-head">
    <span class="tag sm"><i></i>${esc(p.category)}</span>
    <h1 class="display">${esc(p.title)}</h1>
    <p class="post-meta">${esc(formatDate(p.date))} by ${esc(index.author)}</p>
  </div>
  <div class="post-body">
      ${body}
  </div>
</article>
${
  others.length
    ? `<section class="wrap more-posts"><h2 class="display">${esc(index.moreTitle)}</h2>
  <div class="blog-grid">
    ${postCards(others, index, esc)}
  </div>
</section>`
    : ""
}${final}
</main>`;

    pages.push({
      file: `public/blog/${p.slug}.html`,
      html: renderPage({
        title: p.seoTitle || `${p.title} | ${brand}`,
        description: p.description,
        url,
        main,
        prefix: "/",
        bodyClass: "home",
        extraHead: `<script type="application/ld+json">${jsonLd}</script>\n${postCrumbs.ld}`,
      }),
    });
  }
  return { pages, posts, index };
}

export function sitemapXml(posts) {
  const entry = (path, freq, priority, lastmod) =>
    `  <url>\n    <loc>${SITE}${path}</loc>\n${lastmod ? `    <lastmod>${lastmod}</lastmod>\n` : ""}    <changefreq>${freq}</changefreq>\n    <priority>${priority}</priority>\n  </url>`;
  const entries = [
    entry("/", "weekly", "1.0"),
    entry("/demos", "monthly", "0.8"),
    entry("/what-you-get", "monthly", "0.8"),
    entry("/contact", "monthly", "0.5"),
    entry("/pricing", "weekly", "0.9"),
    entry("/blog", "weekly", "0.7"),
    ...posts.map((p) => entry(`/blog/${p.slug}`, "monthly", "0.6", p.updated || p.date)),
    entry("/service-terms", "yearly", "0.4"),
    entry("/privacy", "yearly", "0.4"),
    entry("/terms", "yearly", "0.4"),
    entry("/cookies", "yearly", "0.3"),
    entry("/refund", "yearly", "0.4"),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join("\n")}\n</urlset>\n`;
}
