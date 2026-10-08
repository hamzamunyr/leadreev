// Blog pages for leadreev.com. Used by build-home.mjs.
// - site/content/blog.json is the text for the /blog index page
// - site/content/blog/<slug>.json is one post (title, description, date, category, excerpt, body)
//   body items: { type: "p", text } | { type: "h2", text } | { type: "ul", items: [...] }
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

export function blogPages({ root, brand, esc, head, final, renderPage }) {
  const { index, posts } = loadBlog(root);

  const cards = posts
    .map(
      (p) => `<a class="bcard rv" href="/blog/${esc(p.slug)}">
      <span class="bc-cat">${esc(p.category)}</span>
      <h3>${esc(p.title)}</h3>
      <p>${esc(p.excerpt)}</p>
      <span class="bc-foot"><span>${esc(formatDate(p.date))}</span><b>${esc(index.readMore)}</b></span>
    </a>`,
    )
    .join("\n    ");

  const indexMain = `<main>
<section class="wrap section page-top" id="posts">${head({ tag: index.tag, title: index.title, subtitle: index.subtitle }).replace("<h2", "<h1").replace("</h2>", "</h1>")}
  <div class="blog-grid">
    ${cards}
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
      }),
    },
  ];

  for (const p of posts) {
    const body = p.body
      .map((b) => {
        if (b.type === "h2") return `<h2>${esc(b.text)}</h2>`;
        if (b.type === "ul") return `<ul>${b.items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>`;
        return `<p>${esc(b.text)}</p>`;
      })
      .join("\n      ");
    const url = `${SITE}/blog/${p.slug}`;
    const jsonLd = JSON.stringify({
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: p.title,
      description: p.description,
      datePublished: p.date,
      author: { "@type": "Organization", name: brand },
      publisher: { "@type": "Organization", name: brand },
      mainEntityOfPage: url,
    }).replace(/</g, "\\u003c");

    const main = `<main>
<article class="wrap section page-top post">
  <a class="tlink back" href="/blog">${esc(index.backLabel)}</a>
  <div class="post-head">
    <span class="tag sm"><i></i>${esc(p.category)}</span>
    <h1 class="display">${esc(p.title)}</h1>
    <p class="post-meta">${esc(formatDate(p.date))} by ${esc(index.author)}</p>
  </div>
  <div class="post-body">
      ${body}
  </div>
</article>${final}
</main>`;

    pages.push({
      file: `public/blog/${p.slug}.html`,
      html: renderPage({
        title: `${p.title} | ${brand}`,
        description: p.description,
        url,
        main,
        prefix: "/",
        bodyClass: "home",
        extraHead: `<script type="application/ld+json">${jsonLd}</script>`,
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
    entry("/pricing", "weekly", "0.9"),
    entry("/blog", "weekly", "0.7"),
    ...posts.map((p) => entry(`/blog/${p.slug}`, "monthly", "0.6", p.date)),
    entry("/service-terms", "yearly", "0.4"),
    entry("/privacy", "yearly", "0.4"),
    entry("/terms", "yearly", "0.4"),
    entry("/cookies", "yearly", "0.3"),
    entry("/refund", "yearly", "0.4"),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join("\n")}\n</urlset>\n`;
}
