"use client";

import { useEffect, useState, use } from "react";
import { API_BASE } from "@/lib/api";
import { Button, Input } from "@/components/ui";
import { resolveEmbeds } from "@/lib/embeds";

type BlockType =
  | "text"
  | "richText"
  | "image"
  | "form"
  | "button"
  | "popup"
  | "countdown"
  | "divider"
  | "bulletList"
  | "faq"
  | "testimonials"
  | "socialIcons"
  | "row"
  | "svg"
  | "numberCounter"
  | "qrCode"
  | "pricingTable"
  | "navMenu"
  | "progressBar";

interface Block {
  id: string;
  type: BlockType;
  props: Record<string, string>; // list-shaped blocks JSON-encode their list into props.items
}
interface PublicPage {
  id: string;
  title: string;
  blocks: string;
  html: string | null;
}

type ColumnItemType = "text" | "image" | "button";
interface ColumnItem {
  type: ColumnItemType;
  text?: string;
  src?: string;
  label?: string;
}

export default function PublicWebsitePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const [page, setPage] = useState<PublicPage | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [formData, setFormData] = useState({ name: "", email: "" });

  useEffect(() => {
    fetch(`${API_BASE}/public/w/${slug}`)
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then(setPage)
      .catch(() => setNotFound(true));
  }, [slug]);

  if (notFound) return <main className="p-8 text-center text-muted">Page not found.</main>;
  if (!page) return null;

  if (page.html) {
    const withBase = injectBase(resolveEmbeds(page.html, { hideEmpty: true }), `${window.location.origin}/w/${slug}/`);
    return (
      <iframe
        srcDoc={withLeadFormBridge(withBase, `${API_BASE}/public/w/${slug}/submit`)}
        title={page.title}
        // allow-same-origin keeps the lead-capture form's fetch() using this site's real origin
        // (required for the API's CORS allowlist to accept it) — safe here since this page holds
        // no session/auth data of its own to expose, unlike the dashboard editor's own preview.
        sandbox="allow-scripts allow-forms allow-same-origin allow-popups"
        style={{ position: "fixed", inset: 0, width: "100%", height: "100%", border: "none" }}
      />
    );
  }

  const blocks: Block[] = JSON.parse(page.blocks);

  async function submitForm(e: React.FormEvent) {
    e.preventDefault();
    await fetch(`${API_BASE}/public/w/${slug}/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(formData),
    });
    setSubmitted(true);
  }

  return (
    <main className="mx-auto max-w-xl px-4 py-16">
      {blocks.map((block) => (
        <div
          key={block.id}
          style={{
            marginTop: Number(block.props.marginTop ?? 0),
            marginRight: Number(block.props.marginRight ?? 0),
            marginBottom: Number(block.props.marginBottom ?? 24),
            marginLeft: Number(block.props.marginLeft ?? 0),
            paddingTop: Number(block.props.paddingTop ?? block.props.padding ?? 0),
            paddingRight: Number(block.props.paddingRight ?? block.props.padding ?? 0),
            paddingBottom: Number(block.props.paddingBottom ?? block.props.padding ?? 0),
            paddingLeft: Number(block.props.paddingLeft ?? block.props.padding ?? 0),
          }}
        >
          {block.type === "text" &&
            (block.props.style === "heading" ? (
              <h2 className="text-2xl font-semibold">{block.props.text}</h2>
            ) : block.props.style === "subheading" ? (
              <h3 className="text-lg font-semibold text-muted">{block.props.text}</h3>
            ) : (
              <p className="text-body">{block.props.text}</p>
            ))}
          {block.type === "image" && block.props.src && <img src={block.props.src} alt="" className="w-full rounded-lg" />}
          {block.type === "button" && <Button className="w-full">{block.props.label ?? "Continue"}</Button>}
          {block.type === "countdown" && block.props.endsAt && <Countdown endsAt={block.props.endsAt} />}
          {block.type === "popup" && <div className="rounded-lg bg-surface-card p-4 text-sm">{block.props.text}</div>}
          {block.type === "richText" && (
            <div className="flex flex-col gap-3 text-body">
              {(block.props.text || "").split(/\n\n+/).map((para, i) => (
                <p key={i}>{formatInline(para)}</p>
              ))}
            </div>
          )}
          {block.type === "divider" && <hr className="border-hairline" />}
          {block.type === "bulletList" && (
            <ul className="list-disc pl-5 flex flex-col gap-1 text-body">
              {parseList(block.props.items).map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          )}
          {block.type === "faq" && (
            <div className="flex flex-col gap-2">
              {parseList<{ q: string; a: string }>(block.props.items).map((item, i) => (
                <details key={i} className="rounded-lg border border-hairline p-4">
                  <summary className="font-semibold cursor-pointer">{item.q}</summary>
                  <p className="mt-2 text-sm text-body">{item.a}</p>
                </details>
              ))}
            </div>
          )}
          {block.type === "testimonials" && (
            <div className="flex flex-col gap-4">
              {parseList<{ quote: string; name: string; role: string }>(block.props.items).map((item, i) => (
                <div key={i} className="rounded-lg bg-surface-card p-4">
                  <p className="text-body italic">&ldquo;{item.quote}&rdquo;</p>
                  <p className="mt-2 text-sm font-semibold">
                    {item.name}
                    {item.role && <span className="font-normal text-muted"> — {item.role}</span>}
                  </p>
                </div>
              ))}
            </div>
          )}
          {block.type === "socialIcons" && (
            <div className="flex items-center justify-center gap-4">
              {parseList<{ platform: string; url: string }>(block.props.items).map((item, i) => (
                <a key={i} href={item.url} target="_blank" rel="noreferrer" className="text-sm font-semibold underline">
                  {item.platform}
                </a>
              ))}
            </div>
          )}
          {block.type === "row" && (
            <div
              className="grid gap-6"
              style={{ gridTemplateColumns: `repeat(${Number(block.props.columns) || 2}, minmax(0, 1fr))` }}
            >
              {parseList<ColumnItem[]>(block.props.items).map((col, i) => (
                <div key={i} className="flex flex-col gap-3" style={{ padding: Number(block.props.colPadding ?? 8) }}>
                  {col.map((item, j) => (
                    <ColumnItemView key={j} item={item} />
                  ))}
                </div>
              ))}
            </div>
          )}
          {block.type === "svg" && <img src={svgToDataUri(block.props.markup ?? "")} alt="" className="max-w-full" />}
          {block.type === "numberCounter" && (
            <NumberCounterView value={Number(block.props.value) || 0} label={block.props.label ?? ""} />
          )}
          {block.type === "qrCode" && block.props.data && (
            <img
              src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(block.props.data)}`}
              alt="QR code"
              className="h-32 w-32 mx-auto"
            />
          )}
          {block.type === "pricingTable" && (
            <div
              className="grid gap-4"
              style={{
                gridTemplateColumns: `repeat(${Math.min(parseList<{ name: string }>(block.props.items).length, 4) || 1}, minmax(0, 1fr))`,
              }}
            >
              {parseList<{ name: string; price: string; features: string[]; cta: string }>(block.props.items).map((tier, i) => (
                <div key={i} className="rounded-lg border border-hairline p-4 flex flex-col gap-3">
                  <div className="text-base font-semibold">{tier.name}</div>
                  <div className="text-2xl font-semibold">{tier.price}</div>
                  <ul className="flex flex-col gap-1 text-sm text-body">
                    {(tier.features ?? []).map((f, j) => (
                      <li key={j}>• {f}</li>
                    ))}
                  </ul>
                  <Button className="w-full mt-auto">{tier.cta || "Get started"}</Button>
                </div>
              ))}
            </div>
          )}
          {block.type === "navMenu" && (
            <nav className="flex items-center justify-center gap-6">
              {parseList<{ label: string; url: string }>(block.props.items).map((item, i) => (
                <a key={i} href={item.url} className="text-sm font-semibold">
                  {item.label}
                </a>
              ))}
            </nav>
          )}
          {block.type === "progressBar" && (
            <div className="flex flex-col gap-1.5">
              {block.props.label && <div className="text-[13px] font-medium">{block.props.label}</div>}
              <div className="h-2 rounded-full bg-surface-card overflow-hidden">
                <div
                  className="h-full rounded-full bg-ink"
                  style={{ width: `${Math.max(0, Math.min(100, Number(block.props.percent) || 0))}%` }}
                />
              </div>
            </div>
          )}
          {block.type === "form" &&
            (submitted ? (
              <p className="text-sm text-success">Thanks — we&apos;ll be in touch.</p>
            ) : (
              <form onSubmit={submitForm} className="flex flex-col gap-3">
                <Input placeholder="Name" value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} required />
                <Input placeholder="Email" type="email" value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} required />
                <Button type="submit">Submit</Button>
              </form>
            ))}
        </div>
      ))}
    </main>
  );
}

function NumberCounterView({ value, label }: { value: number; label: string }) {
  const [display, setDisplay] = useState(0);
  useEffect(() => {
    setDisplay(0);
    const duration = 800;
    const start = performance.now();
    let frame: number;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      setDisplay(Math.round(value * t));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return (
    <div className="text-center">
      <div className="text-3xl font-semibold">{display.toLocaleString()}</div>
      {label && <div className="text-sm text-muted">{label}</div>}
    </div>
  );
}

// AI-written pages are told (see the system prompt in api/src/services/websites.ts) to mark a
// lead-capture form with id="lead-form" rather than writing their own submit handling. This
// injects the one handler that actually wires it to the CRM, before the closing </body> — or at
// the end of the document if the AI didn't write one. Runs inside the iframe's own document, so
// it never touches the dashboard/app's own DOM.
function withLeadFormBridge(html: string, submitUrl: string): string {
  const script = `<script>
    document.addEventListener("submit", function (e) {
      var form = e.target;
      if (!form || form.id !== "lead-form") return;
      e.preventDefault();
      var data = Object.fromEntries(new FormData(form));
      fetch(${JSON.stringify(submitUrl)}, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      })
        .then(function () {
          form.innerHTML = "<p>Thanks — we will be in touch.</p>";
        })
        .catch(function () {
          form.innerHTML = "<p>Something went wrong — please try again.</p>";
        });
    });
  </script>`;
  return /<\/body>/i.test(html) ? html.replace(/<\/body>/i, `${script}</body>`) : `${html}${script}`;
}

// A srcDoc iframe with no <base> of its own resolves relative links/assets against the URL of
// the page that SET the srcDoc, not the site being shown — without this, a relative link in the
// AI-generated page would resolve against this Next.js app's own routes instead of the public site.
function injectBase(html: string, baseHref: string): string {
  const base = `<base href="${baseHref}">`;
  return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => `${m}${base}`) : `${base}${html}`;
}

// Renders as an <img> via a data URI rather than injecting it into the DOM — browsers never
// execute <script> or event handlers embedded in an SVG loaded as an image source, only inline,
// DOM-attached SVG can run script — so this is the safe way to let someone paste arbitrary
// SVG markup that every visitor of a published page will load.
function svgToDataUri(markup: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
}

function ColumnItemView({ item }: { item: ColumnItem }) {
  if (item.type === "image") return item.src ? <img src={item.src} alt="" className="w-full rounded-lg" /> : null;
  if (item.type === "button") return <Button className="w-full">{item.label || "Continue"}</Button>;
  return <p className="text-body">{item.text}</p>;
}

function parseList<T = string>(raw: string | undefined): T[] {
  if (!raw) return [];
  try {
    return JSON.parse(raw) as T[];
  } catch {
    return [];
  }
}

// Rich text's only formatting: **bold** and *italic*. Builds real React elements from plain
// substrings — never dangerouslySetInnerHTML — so a visitor-facing page has no HTML-injection
// surface even though this content is author-supplied.
function formatInline(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const regex = /\*\*(.+?)\*\*|\*(.+?)\*/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) parts.push(text.slice(lastIndex, match.index));
    if (match[1] !== undefined) parts.push(<strong key={key++}>{match[1]}</strong>);
    else if (match[2] !== undefined) parts.push(<em key={key++}>{match[2]}</em>);
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < text.length) parts.push(text.slice(lastIndex));
  return parts;
}

function Countdown({ endsAt }: { endsAt: string }) {
  const [remaining, setRemaining] = useState("");
  useEffect(() => {
    const tick = () => {
      const diff = new Date(endsAt).getTime() - Date.now();
      if (diff <= 0) return setRemaining("Ended");
      const h = Math.floor(diff / 3_600_000);
      const m = Math.floor((diff % 3_600_000) / 60_000);
      const s = Math.floor((diff % 60_000) / 1000);
      setRemaining(`${h}h ${m}m ${s}s`);
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [endsAt]);
  return <div className="text-center text-lg font-semibold">{remaining}</div>;
}
