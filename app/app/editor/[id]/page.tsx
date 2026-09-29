"use client";

import { useEffect, useState, use, useCallback, useRef } from "react";
import Link from "next/link";
import { useSession } from "@/lib/useSession";
import { publicSiteUrl } from "@/lib/siteUrl";
import { saveThumbnail } from "@/lib/thumbnail";
import { resolveEmbeds, slotState, type SlotKind } from "@/lib/embeds";
import { apiFetch } from "@/lib/api";
import { Button, Input, Badge, Icon, IconButton, SegmentedControl, Textarea } from "@/components/ui";
import type { IconName } from "@/lib/icons";
import { SearchInput } from "@/components/SearchInput";
import { Select } from "@/components/Select";
import { dialogs, DialogHost } from "@/components/Dialog";
import { DatePicker } from "@/components/DatePicker";
import { Progress } from "@/components/Progress";

import { ScrollArea } from "@/components/ScrollArea";
type BlockType =
  | "text"
  | "richText"
  | "image"
  | "button"
  | "form"
  | "countdown"
  | "popup"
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
  props: Record<string, string>; // row: columns = column count, items = JSON ColumnItem[][]
}

// A row's columns hold simple content only — text/image/button — not another row or a form.
// One level of nesting covers what "Add a Row" actually needs; letting rows contain rows would
// need a fully recursive block tree for no real use case.
type ColumnItemType = "text" | "image" | "button";
interface ColumnItem {
  type: ColumnItemType;
  text?: string;
  src?: string;
  label?: string;
}

function parseColumns(raw: string | undefined, count: number): ColumnItem[][] {
  let cols: ColumnItem[][] = [];
  if (raw) {
    try {
      cols = JSON.parse(raw) as ColumnItem[][];
    } catch {
      cols = [];
    }
  }
  while (cols.length < count) cols.push([]);
  return cols.slice(0, count);
}
interface Page {
  id: string;
  updated_at?: number;
  slug: string;
  title: string;
  position: number;
  blocks: string;
  html: string | null;
  seo_title: string | null;
  seo_description: string | null;
  seo_image_url: string | null;
  ad_pixel_id: string | null;
  ai_chat: string | null;
}
interface Website {
  id: string;
  name: string;
  status: "draft" | "published";
  thumbnail_at?: number | null;
  pages: Page[];
}

// Only the block types the published page can actually render — see app/w/[slug]/page.tsx.
// The design's palette also shows Section/Columns/Video/Divider, which this renderer has no
// case for, so offering them here would add blocks that silently draw nothing.
const ROW_COLUMN_COUNTS = [1, 2, 3, 4, 5, 6];

const PALETTE: { group: string; items: { type: BlockType; label: string; columns?: number; props?: Record<string, string> }[] }[] = [
  {
    group: "Layout",
    items: ROW_COLUMN_COUNTS.map((n) => ({ type: "row" as const, label: `${n} Column${n > 1 ? "s" : ""}`, columns: n })),
  },
  {
    // Headline/Sub-Headline/Paragraph are all a "text" block — the block already has a style
    // dropdown in its settings (added when text styling was built) — these are just one-click
    // shortcuts to that dropdown's three values, not new block types.
    group: "Text",
    items: [
      { type: "text", label: "Headline", props: { style: "heading" } },
      { type: "text", label: "Sub-Headline", props: { style: "subheading" } },
      { type: "text", label: "Paragraph", props: { style: "body" } },
      { type: "bulletList", label: "Bullet list" },
      { type: "richText", label: "Rich Text" },
    ],
  },
  {
    group: "Content blocks",
    items: [
      { type: "image", label: "Image" },
      { type: "button", label: "Button" },
      { type: "divider", label: "Divider" },
      { type: "countdown", label: "Countdown" },
      { type: "popup", label: "Popup" },
      { type: "navMenu", label: "Navigation Menu" },
      { type: "progressBar", label: "Progress Bar" },
    ],
  },
  {
    group: "Social proof",
    items: [
      { type: "testimonials", label: "Testimonials" },
      { type: "faq", label: "FAQ" },
      { type: "socialIcons", label: "Social icons" },
      { type: "pricingTable", label: "Pricing Table" },
    ],
  },
  {
    group: "Custom",
    items: [
      { type: "numberCounter", label: "Number Counter" },
      { type: "qrCode", label: "QR Code" },
      { type: "svg", label: "SVG" },
    ],
  },
  { group: "Form blocks", items: [{ type: "form", label: "Form" }] },
];

const DEFAULT_ITEMS: Partial<Record<BlockType, string>> = {
  bulletList: JSON.stringify(["First point", "Second point", "Third point"]),
  faq: JSON.stringify([{ q: "Question one?", a: "Answer one." }]),
  testimonials: JSON.stringify([{ quote: "This changed how we work.", name: "Jane Doe", role: "Founder" }]),
  socialIcons: JSON.stringify([{ platform: "Twitter", url: "https://twitter.com" }]),
  pricingTable: JSON.stringify([
    { name: "Starter", price: "$19/mo", features: ["1 project", "Email support"], cta: "Get started" },
    { name: "Pro", price: "$49/mo", features: ["Unlimited projects", "Priority support"], cta: "Get started" },
  ]),
  navMenu: JSON.stringify([
    { label: "Home", url: "#" },
    { label: "About", url: "#" },
    { label: "Contact", url: "#" },
  ]),
};

const DEFAULT_RICH_TEXT = "Write your paragraph here. Leave a blank line to start a new one.\n\nUse **bold** or *italic* by wrapping words like that.";

const DEFAULT_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="#111111" stroke-width="2"><circle cx="12" cy="12" r="9"/></svg>';

// ponytail: drag-and-drop (reordering, palette-to-canvas, palette-to-column) is locked off for
// now — adding blocks and reordering still work via click-to-add and the up/down block controls.
// Flip to true to bring dragging back; every drag handler already guards on dragId/dragNewType
// being set, which never happens while the elements aren't draggable, so no other code needs to
// change.
const DRAG_AND_DROP_ENABLED = false;

const DEVICES = [
  { value: "desktop", label: "Desktop", width: 848 },
  { value: "tablet", label: "Tablet", width: 640 },
  { value: "mobile", label: "Mobile", width: 390 },
];

// What width an AI-written page is laid out at. Desktop is a real desktop viewport (the preview is
// scaled down to fit), so the layout matches what visitors see instead of a cramped 848px version.
const VIEWPORT_WIDTH: Record<string, number> = { desktop: 1280, tablet: 768, mobile: 390 };

// A name that reads like a heading but edits in place; saves when you click away or press Enter.
function InlineName({ value, label, className, onSave }: { value: string; label: string; className: string; onSave: (v: string) => Promise<void> }) {
  return (
    <input
      key={value}
      defaultValue={value}
      aria-label={label}
      maxLength={80}
      onBlur={(e) => {
        const next = e.target.value.trim();
        if (!next) e.target.value = value;
        else if (next !== value) onSave(next).catch(() => (e.target.value = value));
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        if (e.key === "Escape") {
          (e.target as HTMLInputElement).value = value;
          (e.target as HTMLInputElement).blur();
        }
      }}
      className={`${className} min-w-0 truncate rounded-md border border-transparent hover:border-hairline focus:border-ink bg-transparent px-2 py-1 outline-none`}
    />
  );
}

export default function WebsiteEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const session = useSession();
  const [website, setWebsite] = useState<Website | null>(null);
  const [pageId, setPageId] = useState<string | null>(null);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [history, setHistory] = useState<Block[][]>([]);
  const [future, setFuture] = useState<Block[][]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  // A "secondary" layer selected from the Layers panel: a specific column, or a specific item
  // inside a column, on the currently-selected row block. Row settings already have per-column /
  // per-item editing (RowEditor) — this just lets the Layers tree jump straight to one.
  const [layerFocus, setLayerFocus] = useState<{ col: number; item: number | null } | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  // A new block being dragged in from the palette, as opposed to `dragId`, which is an existing
  // canvas block being reordered.
  const [dragNewType, setDragNewType] = useState<{ type: BlockType; columns?: number; props?: Record<string, string> } | null>(null);
  const [dragOverCanvas, setDragOverCanvas] = useState(false);
  const [device, setDevice] = useState("desktop");
  // Which drawer the toolbar has open, when no block is selected. Selecting a block always wins
  // — its settings replace whatever drawer was open, matching the reference toolbar's behavior
  // of insert/page/SEO/tracking icons opening a panel that a canvas selection then takes over.
  const [openDrawer, setOpenDrawer] = useState<"add" | "layers" | "pages" | "seo" | "tracking" | "ai" | "embeds" | null>("add");
  const [forms, setForms] = useState<{ id: string; name: string }[]>([]);
  const [eventTypes, setEventTypes] = useState<{ id: string; name: string }[]>([]);
  const [slotBusy, setSlotBusy] = useState<SlotKind | null>(null);
  const [slotError, setSlotError] = useState<string | null>(null);
  useEffect(() => {
    if (!session) return;
    apiFetch("/api/forms").then(setForms).catch(() => {});
    apiFetch("/api/event-types").then(setEventTypes).catch(() => {});
  }, [session]);
  const [layersSearch, setLayersSearch] = useState("");
  const [rowsExpanded, setRowsExpanded] = useState<Record<string, boolean>>({});
  // Lovable-style chat: each message edits the page in place (AI sees the current blocks and
  // returns the updated list) rather than the old one-shot "describe and replace everything".
  // History is session-only — not persisted, since there's no chat-thread storage for this yet.
  const [aiMessages, setAiMessages] = useState<{ role: "user" | "assistant"; text: string }[]>([]);
  const [aiInput, setAiInput] = useState("");
  const [aiSending, setAiSending] = useState(false);
  // Set once the AI has written real HTML for this page — from then on the canvas previews that
  // document in an iframe instead of the block list, and the manual block palette/layers are
  // hidden. Pages built before this change keep rendering the old block-based way (html is null).
  const [pageHtml, setPageHtml] = useState<string | null>(null);
  const pictureOf = useRef<string | null>(null); // the HTML the Websites-page picture was last made from
  const [canvasWidth, setCanvasWidth] = useState(1000);
  const [canvasHeight, setCanvasHeight] = useState(600);
  const observer = useRef<ResizeObserver | null>(null);
  // Tracks the canvas width so the desktop preview can be scaled to fit it.
  const canvasRef = useCallback((el: HTMLDivElement | null) => {
    observer.current?.disconnect();
    if (!el) return;
    const measure = () => {
      setCanvasWidth(Math.max(320, el.clientWidth - 32)); // minus the canvas padding
      setCanvasHeight(Math.max(320, el.clientHeight - 32)); // minus the canvas padding
    };
    measure();
    observer.current = new ResizeObserver(measure);
    observer.current.observe(el);
  }, []);
  const [seo, setSeo] = useState({ title: "", description: "", image: "" });
  const [pixel, setPixel] = useState("");
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const [dirty, setDirty] = useState(false);

  const loadPage = useCallback((page: Page) => {
    setPageId(page.id);
    setBlocks(JSON.parse(page.blocks));
    setPageHtml(page.html ?? null);
    try {
      setAiMessages(page.ai_chat ? JSON.parse(page.ai_chat) : []);
    } catch {
      setAiMessages([]);
    }
    // The palette drawer defaults to open, but code-based pages have no palette to show — open
    // the AI chat instead, since it's the only way to edit one of these pages.
    setOpenDrawer(page.html ? "ai" : "add");
    setSeo({ title: page.seo_title ?? "", description: page.seo_description ?? "", image: page.seo_image_url ?? "" });
    setPixel(page.ad_pixel_id ?? "");
    setHistory([]);
    setFuture([]);
    setSelected(null);
    setDirty(false);
  }, []);

  useEffect(() => {
    if (!session) return;
    apiFetch(`/api/websites/${id}`).then((w: Website) => {
      setWebsite(w);
      if (w.pages[0]) loadPage(w.pages[0]);
    });
  }, [session, id, loadPage]);

  // A nav link clicked inside the preview can't really navigate (see withInertNav) — instead it
  // posts the slug it would have gone to, and if that's one of this site's own pages, switch the
  // editor to it. This is the only way page-to-page nav links in the preview do anything at all.
  useEffect(() => {
    if (!website) return;
    const handler = (e: MessageEvent) => {
      if (e.data?.type !== "leadreev-preview-nav") return;
      const slug = String(e.data.slug ?? "");
      const target = website.pages.find((p) => p.slug === slug);
      if (target && target.id !== pageId) loadPage(target);
    };
    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, [website, pageId, loadPage]);

  // Autosave — the design's header shows a persistent "All changes saved" state rather than a
  // save button, so edits have to persist on their own.
  useEffect(() => {
    if (!dirty || !pageId) return;
    setSaveState("saving");
    const t = setTimeout(async () => {
      await apiFetch(`/api/website-pages/${pageId}`, {
        method: "PATCH",
        body: JSON.stringify({
          blocks,
          seoTitle: seo.title,
          seoDescription: seo.description,
          seoImageUrl: seo.image,
          adPixelId: pixel,
        }),
      });
      setSaveState("saved");
      setDirty(false);
    }, 800);
    return () => clearTimeout(t);
  }, [dirty, blocks, seo, pixel, pageId]);

  // The card on the Websites page shows a picture of the site. Keep it current automatically: make it when the
  // site is first created, and again a moment after every change to the page (AI edits, connecting a form...).
  // Only the first page is pictured, and nothing is redone if the saved picture is already newer than the page.
  useEffect(() => {
    if (!website || !pageHtml || website.pages[0]?.id !== pageId) return;
    if (pictureOf.current === pageHtml) return;
    const first = website.pages[0];
    if (pictureOf.current === null && website.thumbnail_at && website.thumbnail_at >= (first.updated_at ?? 0)) {
      pictureOf.current = pageHtml;
      return;
    }
    const t = setTimeout(() => {
      pictureOf.current = pageHtml;
      saveThumbnail(id, pageHtml);
    }, 2500);
    return () => clearTimeout(t);
  }, [pageHtml, website, pageId, id]);

  if (!session || !website || !pageId) return null;

  const page = website.pages.find((p) => p.id === pageId)!;
  const block = blocks.find((b) => b.id === selected) ?? null;
  const deviceWidth = DEVICES.find((d) => d.value === device)!.width;
  // Desktop fills the whole canvas (never narrower than 1280px, scaled down only if the canvas is smaller);
  // tablet and mobile keep their fixed device widths.
  const viewportWidth = device === "desktop" ? Math.max(1280, canvasWidth) : (VIEWPORT_WIDTH[device] ?? 1280);
  const zoom = Math.min(1, canvasWidth / viewportWidth);
  const publicUrl = publicSiteUrl(page.slug);
  const isCodePage = pageHtml != null;

  function commit(next: Block[]) {
    setHistory((h) => [...h.slice(-49), blocks]);
    setFuture([]);
    setBlocks(next);
    setDirty(true);
  }

  function selectBlock(id: string | null, focus?: { col: number; item: number | null } | null) {
    setSelected(id);
    setLayerFocus(id ? focus ?? null : null);
  }

  function undo() {
    if (history.length === 0) return;
    setFuture((f) => [blocks, ...f]);
    setBlocks(history[history.length - 1]);
    setHistory((h) => h.slice(0, -1));
    setDirty(true);
  }

  function redo() {
    if (future.length === 0) return;
    setHistory((h) => [...h, blocks]);
    setBlocks(future[0]);
    setFuture((f) => f.slice(1));
    setDirty(true);
  }

  function addBlock(type: BlockType, columns?: number, atIndex?: number, initialProps?: Record<string, string>) {
    let props: Record<string, string> = {};
    if (type === "row") {
      const n = columns ?? 2;
      props = { columns: String(n), items: JSON.stringify(Array.from({ length: n }, () => [])) };
    } else if (type === "richText") {
      props = { text: DEFAULT_RICH_TEXT };
    } else if (type === "svg") {
      props = { markup: DEFAULT_SVG };
    } else if (type === "numberCounter") {
      props = { value: "100", label: "Happy customers" };
    } else if (type === "qrCode") {
      props = { data: "https://example.com" };
    } else if (type === "progressBar") {
      props = { percent: "60", label: "Progress" };
    } else {
      const items = DEFAULT_ITEMS[type];
      if (items) props = { items };
    }
    props = { ...props, ...initialProps };
    const nb: Block = { id: crypto.randomUUID(), type, props };
    const next = [...blocks];
    next.splice(atIndex ?? next.length, 0, nb);
    commit(next);
    selectBlock(nb.id);
  }

  function addColumnItem(rowBlockId: string, colIndex: number, itemType: ColumnItemType) {
    const row = blocks.find((b) => b.id === rowBlockId);
    if (!row) return;
    const count = Number(row.props.columns) || 2;
    const columns = parseColumns(row.props.items, count);
    columns[colIndex] = [...(columns[colIndex] ?? []), { type: itemType }];
    patchBlock(rowBlockId, { items: JSON.stringify(columns) });
    setDragNewType(null);
  }

  function patchBlock(blockId: string, props: Record<string, string>) {
    commit(blocks.map((b) => (b.id === blockId ? { ...b, props: { ...b.props, ...props } } : b)));
  }

  function removeBlock(blockId: string) {
    commit(blocks.filter((b) => b.id !== blockId));
    setSelected(null);
  }

  function moveBlock(blockId: string, dir: -1 | 1) {
    const i = blocks.findIndex((b) => b.id === blockId);
    const target = i + dir;
    if (target < 0 || target >= blocks.length) return;
    const next = [...blocks];
    [next[i], next[target]] = [next[target], next[i]];
    commit(next);
  }

  function reorderBlock(draggedId: string, dropOnId: string) {
    if (draggedId === dropOnId) return;
    const from = blocks.findIndex((b) => b.id === draggedId);
    const to = blocks.findIndex((b) => b.id === dropOnId);
    if (from === -1 || to === -1) return;
    const next = [...blocks];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    commit(next);
  }

  async function addPage() {
    const title = await dialogs.prompt({ title: "New page", label: "Page name", confirmLabel: "Add page" });
    if (!title) return;
    const slug = `${page.slug}-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    await apiFetch(`/api/websites/${id}/pages`, {
      method: "POST",
      body: JSON.stringify({ title, slug, position: website!.pages.length }),
    });
    const fresh: Website = await apiFetch(`/api/websites/${id}`);
    setWebsite(fresh);
  }

  async function sendAiMessage() {
    const text = aiInput.trim();
    if (!text || aiSending) return;
    setAiMessages((m) => [...m, { role: "user", text }]);
    setAiInput("");
    setAiSending(true);
    try {
      const result: { page: Page; reply: string } = await apiFetch(`/api/website-pages/${pageId}/chat`, {
        method: "POST",
        body: JSON.stringify({ message: text }),
      });
      setPageHtml(result.page.html ?? null);
      setSelected(null);
      setAiMessages((m) => [...m, { role: "assistant", text: result.reply }]);
    } catch (err) {
      setAiMessages((m) => [...m, { role: "assistant", text: `Couldn't make that change: ${(err as Error).message}` }]);
    } finally {
      setAiSending(false);
    }
  }

  // Connect a form / booking page to a spot on the page (or empty it), then save and refresh the picture.
  // itemId === "create" makes a brand new form / booking page first — it's a real row, so it also shows
  // up in Forms / Bookings from then on, same as one made from those pages directly.
  async function setSlot(kind: SlotKind, itemId: string | null) {
    setSlotBusy(kind);
    setSlotError(null);
    try {
      const updated = await apiFetch(`/api/website-pages/${pageId}/slot`, { method: "POST", body: JSON.stringify({ kind, id: itemId }) });
      setPageHtml(updated.html ?? null);
      if (itemId === "create") {
        if (kind === "form") apiFetch("/api/forms").then(setForms).catch(() => {});
        else apiFetch("/api/event-types").then(setEventTypes).catch(() => {});
      }
    } catch (err) {
      setSlotError((err as Error).message);
    } finally {
      setSlotBusy(null);
    }
  }

  async function publish() {
    if (pageHtml) {
      const empty = (["form", "booking"] as const).filter((k) => slotState(pageHtml, k).present && !slotState(pageHtml, k).id);
      if (
        empty.length &&
        !(await dialogs.confirm({
          title: `This page still has an empty ${empty.map((k) => (k === "form" ? "form" : "booking calendar")).join(" and ")} spot`,
          description: "Visitors will see a placeholder there instead of a real one. Connect it from Form & booking, or publish anyway.",
          confirmLabel: "Publish anyway",
        }))
      )
        return;
    }
    await apiFetch(`/api/websites/${id}/publish`, { method: "POST" });
    setWebsite({ ...website!, status: "published" });
  }

  return (
    <div className="app-zoom flex flex-col h-[125vh]">
      <DialogHost />
      <div className="h-16 px-8 border-b border-hairline flex items-center justify-between shrink-0 gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <Link href="/dashboard/websites">
            <IconButton icon="chevronLeft" label="Back to websites" />
          </Link>
          <InlineName
            label="Website name"
            value={website.name}
            className="text-[22px] font-semibold tracking-[-0.3px] w-96"
            onSave={async (name) => {
              await apiFetch(`/api/websites/${id}`, { method: "PATCH", body: JSON.stringify({ name }) });
              setWebsite({ ...website, name });
            }}
          />
          <div className="flex items-center gap-2 pl-3 shrink-0">
            {saveState === "saved" && !dirty && <Icon name="successCircle" stroke="#10b981" />}
            <div className="text-[13px] font-medium text-muted">
              {saveState === "saving" || dirty ? "Saving…" : saveState === "saved" ? "All changes saved" : ""}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <Badge color={website.status === "published" ? "green" : "gray"}>
            {website.status === "published" ? "Live" : "Draft"}
          </Badge>
          {website.status === "published" && (
            <a href={publicUrl} target="_blank" rel="noreferrer">
              <Button variant="secondary">Preview</Button>
            </a>
          )}
          <Button onClick={publish}>{website.status === "published" ? "Republish" : "Publish"}</Button>
        </div>
      </div>

      <div className="h-14 px-4 border-b border-hairline flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-1.5">
          {!isCodePage && (
            <>
              <ToolbarButton
                icon="plus"
                label="Add block"
                active={openDrawer === "add" && !block}
                onClick={() => {
                  setSelected(null);
                  setOpenDrawer(openDrawer === "add" ? null : "add");
                }}
              />
              <ToolbarButton
                icon="layers"
                label="Layers"
                active={openDrawer === "layers" && !block}
                onClick={() => {
                  setSelected(null);
                  setOpenDrawer(openDrawer === "layers" ? null : "layers");
                }}
              />
            </>
          )}
          {isCodePage && (
            <ToolbarButton
              icon="forms"
              label="Form & booking"
              active={openDrawer === "embeds" && !block}
              onClick={() => {
                setSelected(null);
                setOpenDrawer(openDrawer === "embeds" ? null : "embeds");
              }}
            />
          )}
          <ToolbarButton
            icon="file"
            label="Pages"
            active={openDrawer === "pages" && !block}
            onClick={() => {
              setSelected(null);
              setOpenDrawer(openDrawer === "pages" ? null : "pages");
            }}
          />
          <ToolbarButton
            icon="search"
            label="SEO"
            active={openDrawer === "seo" && !block}
            onClick={() => {
              setSelected(null);
              setOpenDrawer(openDrawer === "seo" ? null : "seo");
            }}
          />
          <ToolbarButton
            icon="conversion"
            label="Tracking"
            active={openDrawer === "tracking" && !block}
            onClick={() => {
              setSelected(null);
              setOpenDrawer(openDrawer === "tracking" ? null : "tracking");
            }}
          />
        </div>
        <SegmentedControl value={device} onChange={setDevice} options={DEVICES} />
        <div className="flex items-center gap-1.5">
          {!isCodePage && (
            <>
              <IconButton icon="chevronLeft" label="Undo" onClick={undo} disabled={history.length === 0} />
              <IconButton icon="chevronRight" label="Redo" onClick={redo} disabled={future.length === 0} />
            </>
          )}
          <Button
            variant="secondary"
            onClick={() => {
              setSelected(null);
              setOpenDrawer(openDrawer === "ai" ? null : "ai");
            }}
          >
            <Icon name="ai" />
            Build with AI
          </Button>
        </div>
      </div>

      <div className="flex grow min-h-0">
        <ScrollArea orientation="both" viewportRef={canvasRef} className="grow bg-surface-soft bg-[radial-gradient(#e5e7eb_1px,transparent_1px)] bg-size-[16px_16px]" contentClassName="p-4 flex flex-col items-center gap-6">
          {isCodePage ? (
            <div
              className="shrink-0 overflow-hidden rounded-xl border border-hairline bg-canvas"
              style={{ width: viewportWidth * zoom, height: canvasHeight }}
            >
              <iframe
                key={pageHtml}
                srcDoc={withInertNav(injectBase(resolveEmbeds(pageHtml ?? ""), "https://example.invalid/"))}
                title="Page preview"
                // No `allow-same-origin`: a srcDoc iframe with no sandbox at all inherits the
                // PARENT page's origin (this dashboard) by spec, meaning AI-written script would
                // otherwise have same-origin access to the real app — this keeps it fully isolated.
                sandbox="allow-scripts allow-forms allow-popups"
                className="bg-canvas block border-0 max-w-none"
                style={{ width: viewportWidth, height: canvasHeight / zoom, transform: `scale(${zoom})`, transformOrigin: "top left" }}
              />
            </div>
          ) : (
          <div
            className={`bg-canvas border rounded-xl p-8 flex flex-col transition-all ${
              dragOverCanvas ? "border-blue-500" : "border-hairline"
            }`}
            style={{ width: deviceWidth }}
            onDragOver={(e) => {
              // Only relevant when the list is empty — a non-empty list is handled by the
              // per-block handlers below, which know exactly which block to insert before.
              if (!dragNewType || blocks.length > 0) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = "copy";
              setDragOverCanvas(true);
            }}
            onDragLeave={() => setDragOverCanvas(false)}
            onDrop={(e) => {
              if (!dragNewType || blocks.length > 0) return;
              e.preventDefault();
              addBlock(dragNewType.type, dragNewType.columns, 0, dragNewType.props);
              setDragNewType(null);
              setDragOverCanvas(false);
            }}
          >
            {blocks.length === 0 ? (
              <div className="py-16 flex flex-col items-center gap-2 text-center pointer-events-none">
                <div className="text-lg font-semibold">Your page is empty</div>
                <div className="text-sm text-muted">Drag a block in from the panel on the right, or click one to add it.</div>
              </div>
            ) : (
              blocks.map((b, index) => (
                <div
                  key={b.id}
                  draggable={DRAG_AND_DROP_ENABLED}
                  onClick={() => selectBlock(b.id)}
                  onDragStart={(e) => {
                    setDragId(b.id);
                    selectBlock(b.id);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDragEnd={() => {
                    setDragId(null);
                    setDragOverId(null);
                  }}
                  onDragOver={(e) => {
                    if (!dragId && !dragNewType) return;
                    if (dragId === b.id) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = dragNewType ? "copy" : "move";
                    setDragOverId(b.id);
                  }}
                  onDragLeave={() => setDragOverId((cur) => (cur === b.id ? null : cur))}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragId) {
                      reorderBlock(dragId, b.id);
                    } else if (dragNewType) {
                      addBlock(dragNewType.type, dragNewType.columns, index, dragNewType.props);
                    }
                    setDragId(null);
                    setDragNewType(null);
                    setDragOverId(null);
                  }}
                  style={{
                    marginTop: getMarginSides(b.props).top,
                    marginRight: getMarginSides(b.props).right,
                    marginBottom: getMarginSides(b.props).bottom,
                    marginLeft: getMarginSides(b.props).left,
                  }}
                  className={`group/block relative rounded-lg p-3 cursor-grab active:cursor-grabbing select-none border-2 transition-[border-color,box-shadow] ${
                    selected === b.id ? "border-blue-500" : "border-transparent hover:border-hairline"
                  } ${dragId === b.id ? "opacity-40" : ""} ${
                    dragOverId === b.id && dragId !== b.id ? "shadow-[0_-2px_0_0_#3b82f6]" : ""
                  }`}
                >
                  <div
                    className="absolute left-1 top-1/2 -translate-y-1/2 -translate-x-full pr-1 opacity-0 group-hover/block:opacity-100 text-muted-soft"
                    aria-hidden="true"
                  >
                    ⠿
                  </div>
                  <div
                    style={{
                      paddingTop: getPaddingSides(b.props).top,
                      paddingRight: getPaddingSides(b.props).right,
                      paddingBottom: getPaddingSides(b.props).bottom,
                      paddingLeft: getPaddingSides(b.props).left,
                    }}
                  >
                    <BlockPreview
                      block={b}
                      dragNewType={dragNewType}
                      onColumnDrop={(colIndex, itemType) => addColumnItem(b.id, colIndex, itemType)}
                    />
                  </div>
                  {selected === b.id && (
                    <div className="absolute -top-3 right-2 flex items-center gap-1 bg-canvas border border-hairline rounded-full px-1 py-0.5 shadow-sm">
                      <button onClick={(e) => { e.stopPropagation(); moveBlock(b.id, -1); }} className="px-1.5 text-muted hover:text-ink" aria-label="Move up">↑</button>
                      <button onClick={(e) => { e.stopPropagation(); moveBlock(b.id, 1); }} className="px-1.5 text-muted hover:text-ink" aria-label="Move down">↓</button>
                      <button onClick={(e) => { e.stopPropagation(); removeBlock(b.id); }} className="px-1.5 text-error" aria-label="Delete block">✕</button>
                    </div>
                  )}
                </div>
              ))
            )}
            {blocks.length > 0 && dragNewType && (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "copy";
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  addBlock(dragNewType.type, dragNewType.columns, blocks.length, dragNewType.props);
                  setDragNewType(null);
                }}
                className="h-10 rounded-lg border-2 border-dashed border-blue-500/40 flex items-center justify-center text-[13px] text-muted"
              >
                Drop here to add at the end
              </div>
            )}
          </div>
          )}
        </ScrollArea>

        {(block || openDrawer) && (
          <ScrollArea className="w-80 shrink-0 border-l border-hairline" contentClassName="p-6 flex flex-col gap-6 h-full">
            {block ? (
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <div className="text-base font-semibold capitalize">{block.type} settings</div>
                  <button
                    onClick={() => {
                      setSelected(null);
                      setOpenDrawer("add");
                    }}
                    className="text-[13px] font-medium text-muted hover:text-ink"
                  >
                    All blocks
                  </button>
                </div>
                <BlockSettings block={block} focus={layerFocus} onChange={(props) => patchBlock(block.id, props)} />
                <SpacingEditor block={block} onChange={(props) => patchBlock(block.id, props)} />
                <Button variant="ghost" onClick={() => removeBlock(block.id)}>
                  Delete block
                </Button>
              </div>
            ) : openDrawer === "add" ? (
              <div className="flex flex-col gap-6">
                {PALETTE.map((group) => (
                  <div key={group.group} className="flex flex-col gap-3">
                    <div className="text-base font-semibold">{group.group}</div>
                    <div className="grid grid-cols-2 gap-3">
                      {group.items.map((item) => (
                        <button
                          key={item.label}
                          draggable={DRAG_AND_DROP_ENABLED}
                          onDragStart={(e) => {
                            setDragNewType({ type: item.type, columns: item.columns, props: item.props });
                            e.dataTransfer.effectAllowed = "copy";
                          }}
                          onDragEnd={() => {
                            setDragNewType(null);
                            setDragOverId(null);
                            setDragOverCanvas(false);
                          }}
                          onClick={() => addBlock(item.type, item.columns, undefined, item.props)}
                          className="flex flex-col gap-2 group cursor-grab active:cursor-grabbing"
                        >
                          <div className="h-14 rounded-lg bg-surface-card border border-hairline p-1.5 flex flex-col justify-center gap-1 group-hover:border-blue-500 group-hover:bg-blue-500/10">
                            {item.columns ? <RowThumb columns={item.columns} /> : <BlockThumb type={item.type} />}
                          </div>
                          <div className="text-[13px] font-medium text-left">{item.label}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : openDrawer === "layers" ? (
              <LayersPanel
                blocks={blocks}
                selected={selected}
                layerFocus={layerFocus}
                search={layersSearch}
                onSearch={setLayersSearch}
                rowsExpanded={rowsExpanded}
                onToggleRow={(id) => setRowsExpanded((cur) => ({ ...cur, [id]: !cur[id] }))}
                onSelect={(id) => selectBlock(id)}
                onSelectColumn={(id, col, item) => selectBlock(id, { col, item })}
                onDelete={removeBlock}
                dragId={dragId}
                dragOverId={dragOverId}
                onDragStart={setDragId}
                onDragOverRow={setDragOverId}
                onDrop={reorderBlock}
                onDragEnd={() => {
                  setDragId(null);
                  setDragOverId(null);
                }}
              />
            ) : openDrawer === "pages" ? (
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <div className="text-base font-semibold">Pages</div>
                  <div className="text-[13px] font-medium text-muted">{website.pages.length}</div>
                </div>
                <div className="flex flex-col gap-1">
                  {website.pages.map((p, i) => (
                    <button
                      key={p.id}
                      onClick={() => loadPage(p)}
                      className={`relative text-left flex items-center gap-3 px-3.5 py-2 rounded-lg text-sm ${
                        p.id === pageId ? "bg-surface-soft font-semibold" : "text-muted font-medium"
                      }`}
                    >
                      {p.id === pageId && <span className="absolute left-1 top-2.5 h-4 w-0.75 rounded-full bg-blue-500" />}
                      <span className="w-4 text-[13px] text-muted">{i + 1}</span>
                      <span className="truncate">{p.title}</span>
                    </button>
                  ))}
                </div>
                <Button variant="secondary" onClick={addPage}>
                  Add page
                </Button>
              </div>
            ) : openDrawer === "seo" ? (
              <div className="flex flex-col gap-4">
                <div className="text-base font-semibold">Search and sharing</div>
                <label className="flex flex-col gap-2">
                  <span className="text-sm font-medium">Meta title</span>
                  <Input value={seo.title} onChange={(e) => { setSeo({ ...seo, title: e.target.value }); setDirty(true); }} />
                </label>
                <label className="flex flex-col gap-2">
                  <span className="text-sm font-medium">Meta description</span>
                  <Textarea
                    rows={3}
                    value={seo.description}
                    onChange={(e) => { setSeo({ ...seo, description: e.target.value }); setDirty(true); }}
                   
                  />
                </label>
                <label className="flex flex-col gap-2">
                  <span className="text-sm font-medium">Social preview image URL</span>
                  <Input value={seo.image} onChange={(e) => { setSeo({ ...seo, image: e.target.value }); setDirty(true); }} />
                </label>
              </div>
            ) : openDrawer === "ai" ? (
              <div className="flex flex-col gap-3 h-full">
                <div className="text-base font-semibold">Build with AI</div>
                <ScrollArea className="flex-1" contentClassName="flex flex-col gap-3">
                  {aiMessages.length === 0 ? (
                    <div className="text-sm text-muted">
                      Describe what you want on this page, or ask for a change — &ldquo;add a countdown above the
                      form&rdquo;, &ldquo;make the headline bigger&rdquo;. I&apos;ll edit the page directly.
                    </div>
                  ) : (
                    aiMessages.map((m, i) => (
                      <div
                        key={i}
                        className={`max-w-[85%] rounded-lg px-3 py-2 text-sm whitespace-pre-wrap ${
                          m.role === "user" ? "self-end bg-ink text-white" : "self-start bg-surface-soft text-ink"
                        }`}
                      >
                        {m.text}
                      </div>
                    ))
                  )}
                  {aiSending && (
                    <div className="self-start rounded-lg px-3 py-2 text-sm bg-surface-soft text-muted">Thinking…</div>
                  )}
                </ScrollArea>
                <div className="flex flex-col gap-2 pt-2 border-t border-hairline-soft shrink-0">
                  <Textarea
                    rows={2}
                    value={aiInput}
                    onChange={(e) => setAiInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        sendAiMessage();
                      }
                    }}
                    placeholder="Describe a change…"
                   
                  />
                  <Button onClick={sendAiMessage} disabled={aiSending || !aiInput.trim()}>
                    <Icon name="ai" stroke="#ffffff" />
                    {aiSending ? "Working…" : "Send"}
                  </Button>
                </div>
              </div>
            ) : openDrawer === "embeds" && pageHtml ? (
              <div className="flex flex-col gap-6">
                <div className="text-base font-semibold">Form & booking</div>
                <div className="text-sm text-muted">Choose what appears in the form and calendar spots on this page.</div>
                {(["form", "booking"] as const).map((kind) => {
                  const state = slotState(pageHtml, kind);
                  const items = kind === "form" ? forms : eventTypes;
                  return (
                    <div key={kind} className="flex flex-col gap-2">
                      <label className="text-sm font-medium">{kind === "form" ? "Form" : "Booking calendar"}</label>
                      <Select
                        value={state.id ?? ""}
                        disabled={slotBusy === kind}
                        onChange={(e) => setSlot(kind, e.target.value || null)}
                        className="h-10 rounded-lg border border-hairline bg-canvas px-3 text-sm"
                      >
                        <option value="">{state.present ? "Empty spot" : "Not on this page yet"}</option>
                        {items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                        <option value="create">+ Create new {kind === "form" ? "form" : "booking page"}</option>
                      </Select>
                      {items.length === 0 && (
                        <div className="text-[13px] text-muted">
                          {kind === "form" ? "No forms yet. Create one in Forms." : "No booking pages yet. Create one in Settings → Booking → Basic."}
                        </div>
                      )}
                      <button
                        type="button"
                        className="self-start text-[13px] font-semibold underline"
                        onClick={() => {
                          setAiInput(`Put something else in the ${kind === "form" ? "form" : "booking calendar"} spot: `);
                          setOpenDrawer("ai");
                        }}
                      >
                        Put something else there
                      </button>
                    </div>
                  );
                })}
                {slotError && <p className="text-sm text-error">{slotError}</p>}
              </div>
            ) : openDrawer === "tracking" ? (
              <div className="flex flex-col gap-6">
                <div className="flex flex-col gap-3">
                  <div className="text-base font-semibold">Tracking pixel</div>
                  <Input
                    placeholder="Facebook / Google pixel ID"
                    value={pixel}
                    onChange={(e) => { setPixel(e.target.value); setDirty(true); }}
                  />
                </div>
                {website.status === "published" ? (
                  <div className="flex flex-col gap-3">
                    <div className="text-base font-semibold">Share preview</div>
                    <a href={publicUrl} target="_blank" rel="noreferrer" className="text-sm text-blue-600 break-all underline">
                      {publicUrl}
                    </a>
                    <div className="text-base font-semibold">QR code</div>
                    <img
                      className="h-32 w-32 rounded-lg border border-hairline"
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(publicUrl)}`}
                      alt="QR code for the published page"
                    />
                  </div>
                ) : (
                  <div className="text-sm text-muted">Publish this page to get its link and QR code.</div>
                )}
              </div>
            ) : null}
          </ScrollArea>
        )}
      </div>
    </div>
  );
}

// What the block looks like on the real published page, so the canvas is a preview rather than
// a list of inputs.
function BlockPreview({
  block,
  dragNewType,
  onColumnDrop,
}: {
  block: Block;
  dragNewType?: { type: BlockType; columns?: number; props?: Record<string, string> } | null;
  onColumnDrop?: (colIndex: number, itemType: ColumnItemType) => void;
}) {
  switch (block.type) {
    case "text": {
      const content = block.props.text || <span className="text-muted-soft">Empty text block</span>;
      if (block.props.style === "heading") return <h2 className="text-2xl font-semibold">{content}</h2>;
      if (block.props.style === "subheading") return <h3 className="text-lg font-semibold text-muted">{content}</h3>;
      return <p className="text-body">{content}</p>;
    }
    case "richText":
      return (
        <div className="flex flex-col gap-3 text-body">
          {(block.props.text || "").split(/\n\n+/).map((para, i) => (
            <p key={i}>{formatInline(para)}</p>
          ))}
        </div>
      );
    case "divider":
      return <hr className="border-hairline" />;
    case "bulletList":
      return (
        <ul className="list-disc pl-5 flex flex-col gap-1 text-body">
          {parseList<string>(block.props.items).map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      );
    case "faq":
      return (
        <div className="flex flex-col gap-2">
          {parseList<{ q: string; a: string }>(block.props.items).map((item, i) => (
            <div key={i} className="rounded-lg border border-hairline p-3">
              <div className="font-semibold text-sm">{item.q}</div>
              <div className="text-sm text-muted mt-1">{item.a}</div>
            </div>
          ))}
        </div>
      );
    case "testimonials":
      return (
        <div className="flex flex-col gap-3">
          {parseList<{ quote: string; name: string; role: string }>(block.props.items).map((item, i) => (
            <div key={i} className="rounded-lg bg-surface-card p-3">
              <div className="text-sm italic">&ldquo;{item.quote}&rdquo;</div>
              <div className="text-[13px] font-semibold mt-1">{item.name}</div>
            </div>
          ))}
        </div>
      );
    case "socialIcons":
      return (
        <div className="flex items-center gap-3">
          {parseList<{ platform: string; url: string }>(block.props.items).map((item, i) => (
            <span key={i} className="text-sm font-semibold underline">
              {item.platform}
            </span>
          ))}
        </div>
      );
    case "image":
      return block.props.src ? (
        <img src={block.props.src} alt="" draggable={false} className="w-full rounded-lg" />
      ) : (
        <div className="h-32 rounded-lg bg-surface-card flex items-center justify-center text-sm text-muted">Image</div>
      );
    case "button":
      return <Button className="w-full">{block.props.label || "Continue"}</Button>;
    case "countdown":
      return (
        <div className="rounded-lg bg-surface-card p-4 text-center text-sm font-semibold">
          {block.props.endsAt ? `Ends ${new Date(block.props.endsAt).toLocaleString()}` : "Countdown — set an end time"}
        </div>
      );
    case "popup":
      return <div className="rounded-lg bg-surface-card p-4 text-sm">{block.props.text || "Popup message"}</div>;
    case "form":
      return (
        <div className="flex flex-col gap-2">
          <div className="h-10 rounded-lg border border-hairline px-3.5 flex items-center text-sm text-muted-soft">Name</div>
          <div className="h-10 rounded-lg border border-hairline px-3.5 flex items-center text-sm text-muted-soft">Email</div>
          <Button className="w-full">Submit</Button>
        </div>
      );
    case "row": {
      const count = Number(block.props.columns) || 2;
      const columns = parseColumns(block.props.items, count);
      const droppableType =
        dragNewType && (dragNewType.type === "text" || dragNewType.type === "image" || dragNewType.type === "button")
          ? (dragNewType.type as ColumnItemType)
          : null;
      return (
        <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}>
          {columns.map((col, i) => (
            <div
              key={i}
              onDragOver={(e) => {
                if (!droppableType || !onColumnDrop) return;
                e.preventDefault();
                e.stopPropagation();
                e.dataTransfer.dropEffect = "copy";
              }}
              onDrop={(e) => {
                if (!droppableType || !onColumnDrop) return;
                e.preventDefault();
                e.stopPropagation();
                onColumnDrop(i, droppableType);
              }}
              style={{ padding: Number(block.props.colPadding ?? 8) }}
              className={`flex flex-col gap-2 min-h-16 rounded-lg border border-dashed transition-colors ${
                droppableType ? "border-blue-500 bg-blue-500/5" : "border-hairline"
              }`}
            >
              {col.length === 0 ? (
                <div className="text-[13px] text-muted-soft text-center py-2">
                  {droppableType ? "Drop here" : "Empty column"}
                </div>
              ) : (
                col.map((item, j) => <ColumnItemPreview key={j} item={item} />)
              )}
            </div>
          ))}
        </div>
      );
    }
    case "svg":
      return <img src={svgToDataUri(block.props.markup ?? "")} alt="" className="max-w-full" />;
    case "numberCounter":
      return <NumberCounterView value={Number(block.props.value) || 0} label={block.props.label ?? ""} />;
    case "qrCode":
      return block.props.data ? (
        <img
          src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(block.props.data)}`}
          alt="QR code"
          className="h-32 w-32 mx-auto"
        />
      ) : (
        <div className="h-32 w-32 mx-auto rounded bg-surface-card flex items-center justify-center text-[13px] text-muted">
          Set a URL or text
        </div>
      );
    case "pricingTable":
      return (
        <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${Math.min(parseList<{ name: string }>(block.props.items).length, 4) || 1}, minmax(0, 1fr))` }}>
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
      );
    case "navMenu":
      return (
        <div className="flex items-center justify-center gap-6">
          {parseList<{ label: string; url: string }>(block.props.items).map((item, i) => (
            <span key={i} className="text-sm font-semibold">
              {item.label}
            </span>
          ))}
        </div>
      );
    case "progressBar": {
      const pct = Math.max(0, Math.min(100, Number(block.props.percent) || 0));
      return (
        <Progress value={pct} label={block.props.label || undefined} />
      );
    }
  }
}

// A count-up animation on mount is exactly the kind of thing a static preview can't show — real
// enough to be worth the hook, small enough not to need a library.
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

// Renders an author-supplied SVG as an <img> via a data URI rather than injecting it into the DOM
// (dangerouslySetInnerHTML or a literal <svg> tag). Browsers never execute <script> or event
// handlers embedded in an SVG loaded as an image source — only inline, DOM-attached SVG can run
// script — so this is the safe way to let someone paste arbitrary SVG markup.
function svgToDataUri(markup: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
}

// A srcDoc iframe with no <base> of its own resolves every relative link, form action, and asset
// URL against the URL of the page that SET the srcDoc — i.e. this editor — not against the site
// being previewed. Without this, clicking a relative link in the AI-generated page would try to
// navigate within the dashboard's own path space. Inserted right after <head> so it wins.
function injectBase(html: string, baseHref: string): string {
  const base = `<base href="${baseHref}">`;
  return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => `${m}${base}`) : `${base}${html}`;
}

// The editor's preview is a look-but-don't-navigate canvas, not a live site — the way every real
// page builder (Webflow, Framer, Squarespace) treats its own preview. A sandboxed iframe still
// navigates ITSELF freely on a link click or form submit (sandbox only restricts navigating the
// *parent*), and even with a dead `<base>` domain, an absolute URL the AI wrote would still work
// — so this is the real fix: block every click on an <a> and every form submit inside the preview
// outright, rather than relying on the base URL alone to make navigation harmless.
//
// This has to be the FIRST thing the document runs, not the last: a page can be hundreds of KB, and
// while the parser is still working through the rest of the body, its links are already clickable.
// A script placed at the end of <body> (as this used to be) leaves a real window where a click lands
// as a genuine navigation attempt before the blocking listener ever gets registered — the capturing
// listener itself doesn't need any element to exist yet, so there's no reason to wait for one.
function withInertNav(html: string): string {
  const script = `<script>
    document.addEventListener("click", function (e) {
      var a = e.target && e.target.closest && e.target.closest("a");
      if (!a) return;
      var href = a.getAttribute("href") || "";
      // A same-page "#section" link (nav, mobile menu, "Contact us \\u2192" etc.) is real content, not
      // navigation away from the editor - scroll to it manually. The page has an injected <base>, so
      // the browser's own default anchor handling would try to actually load that fake URL instead of
      // just jumping within the document. A link to one of THIS site's own other pages (/w/slug) can't
      // really navigate either, but tells the editor which page it was headed to, so clicking it does
      // what a person testing the site expects: switch the editor over to that page.
      e.preventDefault();
      if (href.charAt(0) === "#" && href.length > 1) {
        var target = document.getElementById(href.slice(1));
        if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      var m = href.match(/^\\/w\\/([^/#?]+)/);
      if (m) window.parent.postMessage({ type: "leadreev-preview-nav", slug: m[1] }, "*");
    }, true);
    document.addEventListener("submit", function (e) { e.preventDefault(); }, true);
  </script>`;
  return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => `${m}${script}`) : `${script}${html}`;
}

function ColumnItemPreview({ item }: { item: ColumnItem }) {
  if (item.type === "image")
    return item.src ? (
      <img src={item.src} alt="" draggable={false} className="w-full rounded" />
    ) : (
      <div className="h-16 rounded bg-canvas flex items-center justify-center text-[13px] text-muted">Image</div>
    );
  if (item.type === "button") return <Button className="w-full">{item.label || "Continue"}</Button>;
  return <p className="text-[13px] text-body">{item.text || <span className="text-muted-soft">Empty text</span>}</p>;
}

function BlockSettings({
  block,
  focus,
  onChange,
}: {
  block: Block;
  focus?: { col: number; item: number | null } | null;
  onChange: (props: Record<string, string>) => void;
}) {
  switch (block.type) {
    case "text":
      return (
        <div className="flex flex-col gap-4">
          <label className="flex flex-col gap-2">
            <span className="text-sm font-medium">Style</span>
            <Select
              value={block.props.style ?? "body"}
              onChange={(e) => onChange({ style: e.target.value })}
              className="h-10 rounded-lg border border-hairline bg-canvas px-3 text-sm"
            >
              <option value="body">Paragraph</option>
              <option value="heading">Heading</option>
              <option value="subheading">Subheading</option>
            </Select>
          </label>
          <label className="flex flex-col gap-2">
            <span className="text-sm font-medium">Text</span>
            <Textarea
              rows={4}
              value={block.props.text ?? ""}
              onChange={(e) => onChange({ text: e.target.value })}
             
            />
          </label>
        </div>
      );
    case "richText":
      return (
        <label className="flex flex-col gap-2">
          <span className="text-sm font-medium">Text</span>
          <Textarea
            rows={8}
            value={block.props.text ?? ""}
            onChange={(e) => onChange({ text: e.target.value })}
           
          />
          <span className="text-[13px] text-muted">
            Blank line = new paragraph. **bold** and *italic* for emphasis.
          </span>
        </label>
      );
    case "divider":
      return <p className="text-sm text-muted">A plain horizontal rule. Nothing to configure.</p>;
    case "bulletList":
    case "faq":
    case "testimonials":
    case "socialIcons":
    case "pricingTable":
    case "navMenu":
      return <ListEditor key={block.id} block={block} onChange={onChange} />;
    case "image":
      return (
        <label className="flex flex-col gap-2">
          <span className="text-sm font-medium">Image URL</span>
          <Input value={block.props.src ?? ""} onChange={(e) => onChange({ src: e.target.value })} />
        </label>
      );
    case "button":
      return (
        <label className="flex flex-col gap-2">
          <span className="text-sm font-medium">Button label</span>
          <Input value={block.props.label ?? ""} onChange={(e) => onChange({ label: e.target.value })} />
        </label>
      );
    case "countdown":
      return (
        <label className="flex flex-col gap-2">
          <span className="text-sm font-medium">Timer ends on</span>
          <div className="flex gap-2">
            <DatePicker
              value={(block.props.endsAt ?? "").slice(0, 10)}
              onChange={(d) => onChange({ endsAt: `${d}T${(block.props.endsAt ?? "").slice(11, 16) || "00:00"}` })}
              className="grow"
            />
            <Input type="time" value={(block.props.endsAt ?? "").slice(11, 16)} onChange={(e) => onChange({ endsAt: `${(block.props.endsAt ?? "").slice(0, 10)}T${e.target.value}` })} className="w-32" />
          </div>
        </label>
      );
    case "popup":
      return (
        <label className="flex flex-col gap-2">
          <span className="text-sm font-medium">Popup message</span>
          <Input value={block.props.text ?? ""} onChange={(e) => onChange({ text: e.target.value })} />
        </label>
      );
    case "form":
      return <p className="text-sm text-muted">Captures name and email, and creates a CRM lead on submit.</p>;
    case "row":
      return (
        <RowEditor
          key={`${block.id}-${focus?.col ?? "x"}-${focus?.item ?? "x"}`}
          block={block}
          initialCol={focus?.col}
          initialItem={focus?.item}
          onChange={onChange}
        />
      );
    case "svg":
      return (
        <label className="flex flex-col gap-2">
          <span className="text-sm font-medium">SVG markup</span>
          <textarea
            rows={8}
            value={block.props.markup ?? ""}
            onChange={(e) => onChange({ markup: e.target.value })}
            className="rounded-lg border border-hairline bg-canvas px-3.5 py-2.5 text-[13px] font-mono outline-none focus:border-ink resize-none"
          />
          <span className="text-[13px] text-muted">
            Rendered as an image, not inserted into the page — scripts inside an SVG never run this way.
          </span>
        </label>
      );
    case "numberCounter":
      return (
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-2">
            <span className="text-sm font-medium">Number</span>
            <Input type="number" value={block.props.value ?? "0"} onChange={(e) => onChange({ value: e.target.value })} />
          </label>
          <label className="flex flex-col gap-2">
            <span className="text-sm font-medium">Label</span>
            <Input value={block.props.label ?? ""} onChange={(e) => onChange({ label: e.target.value })} />
          </label>
        </div>
      );
    case "qrCode":
      return (
        <label className="flex flex-col gap-2">
          <span className="text-sm font-medium">URL or text to encode</span>
          <Input value={block.props.data ?? ""} onChange={(e) => onChange({ data: e.target.value })} />
        </label>
      );
    case "progressBar":
      return (
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-2">
            <span className="text-sm font-medium">Percent (0–100)</span>
            <Input
              type="number"
              min={0}
              max={100}
              value={block.props.percent ?? "0"}
              onChange={(e) => onChange({ percent: e.target.value })}
            />
          </label>
          <label className="flex flex-col gap-2">
            <span className="text-sm font-medium">Label</span>
            <Input value={block.props.label ?? ""} onChange={(e) => onChange({ label: e.target.value })} />
          </label>
        </div>
      );
  }
}

// Editing content inside each column reuses the flat text/image/button settings above, keyed by
// column index rather than block id since column content has no id of its own.
function RowEditor({
  block,
  initialCol,
  initialItem,
  onChange,
}: {
  block: Block;
  initialCol?: number;
  initialItem?: number | null;
  onChange: (props: Record<string, string>) => void;
}) {
  const count = Number(block.props.columns) || 2;
  const columns = parseColumns(block.props.items, count);
  const [activeCol, setActiveCol] = useState(initialCol ?? 0);
  const [activeItem, setActiveItem] = useState(initialItem ?? 0);

  function save(next: ColumnItem[][]) {
    onChange({ items: JSON.stringify(next) });
  }

  function addItem(type: ColumnItemType) {
    const next = columns.map((c, i) => (i === activeCol ? [...c, { type }] : c));
    save(next);
    setActiveItem(next[activeCol].length - 1);
  }

  function patchItem(patch: Partial<ColumnItem>) {
    const next = columns.map((c, i) => (i === activeCol ? c.map((it, j) => (j === activeItem ? { ...it, ...patch } : it)) : c));
    save(next);
  }

  function removeItem() {
    const next = columns.map((c, i) => (i === activeCol ? c.filter((_, j) => j !== activeItem) : c));
    save(next);
    setActiveItem(0);
  }

  const item = columns[activeCol]?.[activeItem];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-1.5">
        {columns.map((_, i) => (
          <button
            key={i}
            onClick={() => {
              setActiveCol(i);
              setActiveItem(0);
            }}
            className={`rounded-full px-3 py-1 text-[13px] font-medium ${
              activeCol === i ? "bg-ink text-white" : "bg-surface-card text-muted"
            }`}
          >
            Column {i + 1}
          </button>
        ))}
      </div>

      {columns[activeCol]?.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {columns[activeCol].map((_, i) => (
            <button
              key={i}
              onClick={() => setActiveItem(i)}
              className={`h-8 w-8 rounded-lg text-[13px] font-medium border ${
                activeItem === i ? "border-ink" : "border-hairline text-muted"
              }`}
            >
              {i + 1}
            </button>
          ))}
        </div>
      )}

      {item ? (
        <div className="flex flex-col gap-3">
          {item.type === "text" && (
            <label className="flex flex-col gap-2">
              <span className="text-sm font-medium">Text</span>
              <Textarea
                rows={3}
                value={item.text ?? ""}
                onChange={(e) => patchItem({ text: e.target.value })}
               
              />
            </label>
          )}
          {item.type === "image" && (
            <label className="flex flex-col gap-2">
              <span className="text-sm font-medium">Image URL</span>
              <Input value={item.src ?? ""} onChange={(e) => patchItem({ src: e.target.value })} />
            </label>
          )}
          {item.type === "button" && (
            <label className="flex flex-col gap-2">
              <span className="text-sm font-medium">Button label</span>
              <Input value={item.label ?? ""} onChange={(e) => patchItem({ label: e.target.value })} />
            </label>
          )}
          <Button variant="ghost" onClick={removeItem}>
            Remove from column
          </Button>
        </div>
      ) : (
        <p className="text-sm text-muted">This column is empty.</p>
      )}

      <div className="flex flex-col gap-2 pt-2 border-t border-hairline-soft">
        <span className="text-sm font-medium">Add to column {activeCol + 1}</span>
        <div className="grid grid-cols-3 gap-2">
          <Button variant="secondary" onClick={() => addItem("text")}>+ Text</Button>
          <Button variant="secondary" onClick={() => addItem("image")}>+ Image</Button>
          <Button variant="secondary" onClick={() => addItem("button")}>+ Button</Button>
        </div>
      </div>
    </div>
  );
}

// A toolbar icon that toggles its own drawer open/closed. IconButton doesn't expose the icon's
// stroke color, so this is a small variant rather than a prop bolted onto it for one caller.
function ToolbarButton({
  icon,
  label,
  active,
  onClick,
}: {
  icon: IconName;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
      className={`h-9 w-9 shrink-0 rounded-lg flex items-center justify-center ${
        active ? "bg-ink" : "hover:bg-surface-soft"
      }`}
    >
      <Icon name={icon} stroke={active ? "#ffffff" : "#111111"} />
    </button>
  );
}

function RowThumb({ columns }: { columns: number }) {
  return (
    <div className="flex items-stretch gap-1 h-full">
      {Array.from({ length: columns }, (_, i) => (
        <div key={i} className="flex-1 rounded bg-canvas border border-hairline" />
      ))}
    </div>
  );
}

function BlockThumb({ type }: { type: BlockType }) {
  if (type === "image")
    return <div className="h-full rounded bg-canvas flex items-center justify-center"><Icon name="file" /></div>;
  if (type === "button") return <div className="h-4 w-3/5 mx-auto rounded bg-ink" />;
  if (type === "form")
    return (
      <>
        <div className="h-2 rounded bg-canvas border border-hairline" />
        <div className="h-2 rounded bg-canvas border border-hairline" />
        <div className="h-2 w-2/5 rounded bg-ink" />
      </>
    );
  if (type === "countdown") return <div className="h-4 w-4/5 mx-auto rounded bg-canvas border border-hairline" />;
  if (type === "popup") return <div className="h-6 w-4/5 mx-auto rounded bg-canvas border border-hairline" />;
  if (type === "divider") return <div className="h-px w-full mx-auto bg-hairline self-center" />;
  if (type === "richText")
    return (
      <>
        <div className="h-1.5 w-full rounded bg-hairline" />
        <div className="h-1.5 w-4/5 rounded bg-hairline" />
        <div className="h-1.5 w-3/5 rounded bg-hairline" />
      </>
    );
  if (type === "bulletList")
    return (
      <>
        <div className="h-1.5 w-4/5 rounded bg-hairline" />
        <div className="h-1.5 w-3/5 rounded bg-hairline" />
        <div className="h-1.5 w-2/3 rounded bg-hairline" />
      </>
    );
  if (type === "faq" || type === "testimonials")
    return <div className="h-full w-full rounded bg-canvas border border-hairline" />;
  if (type === "row") return <RowThumb columns={2} />;
  if (type === "socialIcons")
    return (
      <div className="flex items-center justify-center gap-1.5 h-full">
        <div className="h-3 w-3 rounded-full bg-hairline" />
        <div className="h-3 w-3 rounded-full bg-hairline" />
        <div className="h-3 w-3 rounded-full bg-hairline" />
      </div>
    );
  if (type === "pricingTable")
    return (
      <div className="flex gap-1 h-full">
        <div className="flex-1 rounded bg-canvas border border-hairline" />
        <div className="flex-1 rounded bg-canvas border border-hairline" />
      </div>
    );
  if (type === "navMenu")
    return (
      <div className="flex items-center justify-center gap-2 h-full">
        <div className="h-1.5 w-4 rounded bg-hairline" />
        <div className="h-1.5 w-4 rounded bg-hairline" />
        <div className="h-1.5 w-4 rounded bg-hairline" />
      </div>
    );
  if (type === "progressBar")
    return (
      <div className="h-1.5 w-4/5 mx-auto self-center rounded-full bg-hairline overflow-hidden">
        <div className="h-full w-3/5 bg-ink" />
      </div>
    );
  if (type === "numberCounter")
    return <div className="text-sm font-semibold text-center self-center w-full">123</div>;
  if (type === "qrCode")
    return (
      <div className="h-full w-8 mx-auto rounded bg-canvas border border-hairline grid grid-cols-2 gap-0.5 p-1 self-center">
        <div className="bg-hairline rounded-[1px]" />
        <div className="bg-hairline rounded-[1px]" />
        <div className="bg-hairline rounded-[1px]" />
        <div className="bg-canvas" />
      </div>
    );
  if (type === "svg") return <Icon name="file" />;
  return (
    <>
      <div className="h-1.5 w-1/2 rounded bg-ink" />
      <div className="h-1.5 w-11/12 rounded bg-hairline" />
      <div className="h-1.5 w-3/4 rounded bg-hairline" />
    </>
  );
}

function parseList<T>(raw: string | undefined): T[] {
  if (!raw) return [];
  try {
    return JSON.parse(raw) as T[];
  } catch {
    return [];
  }
}

// Rich text's only formatting: **bold** and *italic*. Builds real React elements from plain
// substrings — never dangerouslySetInnerHTML — so there's no HTML-injection surface even though
// the content is user-authored and shown to every visitor of a published page.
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

// Shared editor for the four list-shaped blocks (bullet list, FAQ, testimonials, social icons).
// A raw JSON textarea rather than a per-field repeater UI — the item shapes differ per block
// type (string vs {q,a} vs {quote,name,role}), and a full repeater for each would be a lot of
// near-duplicate form code for content that's edited rarely, not continuously.
// Applies to every block type, on top of whatever BlockSettings renders for that type — spacing
// isn't a property of any one block's content, so it lives outside the per-type switch.
// Old shape from before per-side control existed: a single marginBottom and a single uniform
// padding. Reading through these getters means every block saved before this change still
// renders exactly as it did — a bare block gets its old 24px bottom margin, nothing else.
function getMarginSides(props: Record<string, string>) {
  return {
    top: Number(props.marginTop ?? 0),
    right: Number(props.marginRight ?? 0),
    bottom: Number(props.marginBottom ?? 24),
    left: Number(props.marginLeft ?? 0),
  };
}
function getPaddingSides(props: Record<string, string>) {
  const legacy = props.padding;
  return {
    top: Number(props.paddingTop ?? legacy ?? 0),
    right: Number(props.paddingRight ?? legacy ?? 0),
    bottom: Number(props.paddingBottom ?? legacy ?? 0),
    left: Number(props.paddingLeft ?? legacy ?? 0),
  };
}

// A plain number, not a boxed input — click it to edit. This is what keeps the diagram reading
// as a diagram instead of a form; a bordered input per side made eight little boxes compete with
// the box-model drawing they were meant to sit inside of.
function SpacingInput({ value, onChange }: { value: number; onChange: (v: string) => void }) {
  return (
    <span className="inline-flex items-baseline gap-0.5">
      <input
        type="number"
        min={0}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-6 border-0 bg-transparent text-center text-[13px] font-medium text-ink outline-none rounded focus:bg-canvas [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      <span className="text-[10px] text-muted-soft">px</span>
    </span>
  );
}

function SpacingEditor({ block, onChange }: { block: Block; onChange: (props: Record<string, string>) => void }) {
  const margin = getMarginSides(block.props);
  const padding = getPaddingSides(block.props);

  return (
    <div className="flex flex-col gap-3 pt-2 border-t border-hairline-soft">
      <span className="text-sm font-medium">Margin &amp; padding</span>

      <div className="rounded-lg border border-hairline bg-surface-soft p-3">
        <div className="grid grid-cols-[44px_1fr_44px] grid-rows-[24px_auto_24px] items-center justify-items-center">
          <div className="justify-self-start text-[10px] font-semibold tracking-wide text-muted-soft">MARGIN</div>
          <SpacingInput value={margin.top} onChange={(v) => onChange({ marginTop: v })} />
          <div />

          <SpacingInput value={margin.left} onChange={(v) => onChange({ marginLeft: v })} />

          <div className="w-full rounded border border-dashed border-hairline bg-canvas px-2 py-2">
            <div className="grid grid-cols-[36px_1fr_36px] grid-rows-[22px_auto_22px] items-center justify-items-center">
              <div className="justify-self-start text-[10px] font-semibold tracking-wide text-muted-soft">PADDING</div>
              <SpacingInput value={padding.top} onChange={(v) => onChange({ paddingTop: v })} />
              <div />

              <SpacingInput value={padding.left} onChange={(v) => onChange({ paddingLeft: v })} />
              <div className="h-7 w-12 rounded bg-canvas border border-hairline" />
              <SpacingInput value={padding.right} onChange={(v) => onChange({ paddingRight: v })} />

              <div />
              <SpacingInput value={padding.bottom} onChange={(v) => onChange({ paddingBottom: v })} />
              <div />
            </div>
          </div>

          <SpacingInput value={margin.right} onChange={(v) => onChange({ marginRight: v })} />

          <div />
          <SpacingInput value={margin.bottom} onChange={(v) => onChange({ marginBottom: v })} />
          <div />
        </div>
      </div>

      {block.type === "row" && (
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] text-muted">Column padding (px)</span>
          <Input
            type="number"
            min={0}
            value={block.props.colPadding ?? "8"}
            onChange={(e) => onChange({ colPadding: e.target.value })}
          />
        </label>
      )}
    </div>
  );
}

const LAYER_ICON: Partial<Record<BlockType, IconName>> = {
  row: "dashboard",
  image: "file",
  svg: "file",
  qrCode: "file",
  button: "conversion",
  form: "forms",
};

function blockLayerLabel(block: Block): string {
  switch (block.type) {
    case "text":
      return block.props.text?.slice(0, 40) || (block.props.style === "heading" ? "Headline" : block.props.style === "subheading" ? "Sub-Headline" : "Paragraph");
    case "richText":
      return "Rich Text";
    case "button":
      return block.props.label || "Button";
    case "row":
      return `${Number(block.props.columns) || 2} Column Row`;
    case "bulletList":
      return "Bullet List";
    case "faq":
      return "FAQ";
    case "testimonials":
      return "Testimonials";
    case "socialIcons":
      return "Social Icons";
    case "svg":
      return "SVG";
    case "numberCounter":
      return "Number Counter";
    case "qrCode":
      return "QR Code";
    case "pricingTable":
      return "Pricing Table";
    case "navMenu":
      return "Navigation Menu";
    case "progressBar":
      return "Progress Bar";
    default:
      return block.type[0].toUpperCase() + block.type.slice(1);
  }
}

function columnItemLayerLabel(item: ColumnItem): string {
  if (item.type === "image") return "Image";
  if (item.type === "button") return item.label || "Button";
  return item.text?.slice(0, 30) || "Text";
}

// A structural view of the same blocks the canvas renders, for finding and selecting a block by
// name rather than scrolling — Page is the only root since this builder has no separate Popup
// layer or section grouping. Row blocks expand to show their columns, and each column expands to
// its items; selecting a column or item jumps the row's settings panel (RowEditor) straight to
// it via `layerFocus`, since column items have no id of their own to select more directly.
function LayersPanel({
  blocks,
  selected,
  layerFocus,
  search,
  onSearch,
  rowsExpanded,
  onToggleRow,
  onSelect,
  onSelectColumn,
  onDelete,
  dragId,
  dragOverId,
  onDragStart,
  onDragOverRow,
  onDrop,
  onDragEnd,
}: {
  blocks: Block[];
  selected: string | null;
  layerFocus: { col: number; item: number | null } | null;
  search: string;
  onSearch: (v: string) => void;
  rowsExpanded: Record<string, boolean>;
  onToggleRow: (id: string) => void;
  onSelect: (id: string) => void;
  onSelectColumn: (rowBlockId: string, col: number, item: number | null) => void;
  onDelete: (id: string) => void;
  dragId: string | null;
  dragOverId: string | null;
  onDragStart: (id: string) => void;
  onDragOverRow: (id: string) => void;
  onDrop: (draggedId: string, dropOnId: string) => void;
  onDragEnd: () => void;
}) {
  const q = search.trim().toLowerCase();
  const filtered = q ? blocks.filter((b) => blockLayerLabel(b).toLowerCase().includes(q)) : blocks;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="text-base font-semibold">Layers</div>
        <div className="text-[13px] font-medium text-muted">{blocks.length}</div>
      </div>

      <SearchInput placeholder="Search layers" value={search} onChange={onSearch} />

      <div className="flex flex-col">
        <div className="text-[13px] font-semibold px-1 py-1.5">Page</div>
        {filtered.length === 0 ? (
          <div className="text-[13px] text-muted px-1 py-2">No layers match &ldquo;{search}&rdquo;.</div>
        ) : (
          filtered.map((b) => {
            const isRow = b.type === "row";
            const expanded = isRow && !!rowsExpanded[b.id];
            const count = isRow ? Number(b.props.columns) || 2 : 0;
            const cols = isRow ? parseColumns(b.props.items, count) : [];
            return (
              <div key={b.id}>
                <div
                  draggable={DRAG_AND_DROP_ENABLED}
                  onDragStart={() => onDragStart(b.id)}
                  onDragEnd={onDragEnd}
                  onDragOver={(e) => {
                    if (!dragId || dragId === b.id) return;
                    e.preventDefault();
                    onDragOverRow(b.id);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragId) onDrop(dragId, b.id);
                  }}
                  onClick={() => onSelect(b.id)}
                  className={`group/layer flex items-center gap-1.5 pl-1 pr-1.5 py-1.5 rounded-lg cursor-pointer select-none ${
                    selected === b.id ? "bg-surface-soft" : "hover:bg-surface-soft"
                  } ${dragId === b.id ? "opacity-40" : ""} ${dragOverId === b.id && dragId !== b.id ? "shadow-[0_-2px_0_0_#3b82f6]" : ""}`}
                >
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isRow) onToggleRow(b.id);
                    }}
                    className={`h-5 w-5 flex items-center justify-center shrink-0 text-muted-soft ${isRow ? "" : "invisible"}`}
                    aria-label={expanded ? "Collapse" : "Expand"}
                  >
                    <span className={`inline-block transition-transform ${expanded ? "rotate-90" : ""}`}>
                      <Icon name="chevronRight" />
                    </span>
                  </button>
                  <span className="text-muted-soft shrink-0">
                    <Icon name={LAYER_ICON[b.type] ?? "file"} />
                  </span>
                  <span className={`flex-1 min-w-0 truncate text-sm ${selected === b.id ? "font-semibold text-blue-600" : ""}`}>
                    {blockLayerLabel(b)}
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDelete(b.id);
                    }}
                    className="opacity-0 group-hover/layer:opacity-100 h-6 w-6 flex items-center justify-center rounded text-muted-soft hover:text-error shrink-0"
                    aria-label="Delete layer"
                  >
                    <Icon name="trash" />
                  </button>
                </div>
                {expanded && (
                  <div className="pl-9 flex flex-col">
                    {cols.map((col, i) => {
                      const colSelected = selected === b.id && layerFocus?.col === i && layerFocus?.item == null;
                      return (
                        <div key={i}>
                          <div
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectColumn(b.id, i, null);
                            }}
                            className={`flex items-center gap-1.5 px-1.5 py-1 rounded-lg cursor-pointer text-[13px] ${
                              colSelected ? "bg-surface-soft font-semibold text-blue-600" : "text-muted hover:bg-surface-soft"
                            }`}
                          >
                            <span className="truncate">
                              Column {i + 1}
                              {col.length === 0 ? " — empty" : ""}
                            </span>
                          </div>
                          {col.length > 0 && (
                            <div className="pl-5 flex flex-col">
                              {col.map((item, j) => {
                                const itemSelected = selected === b.id && layerFocus?.col === i && layerFocus?.item === j;
                                return (
                                  <div
                                    key={j}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onSelectColumn(b.id, i, j);
                                    }}
                                    className={`flex items-center gap-1.5 px-1.5 py-1 rounded-lg cursor-pointer text-[13px] truncate ${
                                      itemSelected ? "bg-surface-soft font-semibold text-blue-600" : "text-muted hover:bg-surface-soft"
                                    }`}
                                  >
                                    <span className="text-muted-soft shrink-0">
                                      <Icon name={item.type === "image" ? "file" : item.type === "button" ? "conversion" : "file"} />
                                    </span>
                                    <span className="truncate">{columnItemLayerLabel(item)}</span>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

function ListEditor({ block, onChange }: { block: Block; onChange: (props: Record<string, string>) => void }) {
  const [raw, setRaw] = useState(block.props.items ?? "[]");
  const [invalid, setInvalid] = useState(false);

  const hints: Record<string, string> = {
    bulletList: '["First point", "Second point"]',
    faq: '[{"q": "Question?", "a": "Answer."}]',
    testimonials: '[{"quote": "...", "name": "Jane Doe", "role": "Founder"}]',
    socialIcons: '[{"platform": "Twitter", "url": "https://twitter.com/you"}]',
    pricingTable: '[{"name": "Pro", "price": "$49/mo", "features": ["Feature one"], "cta": "Get started"}]',
    navMenu: '[{"label": "Home", "url": "#"}]',
  };

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium">Items (JSON)</span>
      <textarea
        rows={8}
        value={raw}
        onChange={(e) => {
          setRaw(e.target.value);
          try {
            JSON.parse(e.target.value);
            setInvalid(false);
            onChange({ items: e.target.value });
          } catch {
            setInvalid(true);
          }
        }}
        className={`rounded-lg border bg-canvas px-3.5 py-2.5 text-[13px] font-mono outline-none resize-none ${
          invalid ? "border-error" : "border-hairline focus:border-ink"
        }`}
      />
      {invalid ? (
        <span className="text-[13px] text-error">Not valid JSON — not saved yet.</span>
      ) : (
        <span className="text-[13px] text-muted">Shape: {hints[block.type]}</span>
      )}
    </div>
  );
}
