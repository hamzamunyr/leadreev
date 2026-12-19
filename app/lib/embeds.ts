import { SELF_HOSTED } from "./api";

// Sites can embed a connected form or booking page. The stored HTML refers to them as
// "embed:form:<id>" / "embed:booking:<id>"; this turns those into real URLs when the page is shown.
export type SlotKind = "form" | "booking";

// The public form and booking pages are served by the app, on localhost while testing.
function appOrigin() {
  const local = typeof window !== "undefined" && (SELF_HOSTED || ["localhost", "127.0.0.1"].includes(window.location.hostname));
  return local ? window.location.origin : "https://app.leadreev.com";
}

// The AI writes a fixed year in the footer ("© 2025"). Wrap it so it always shows the current year, and
// keep a range's first year ("© 2020-2025" becomes "© 2020-<this year>").
function autoYear(html: string) {
  const year = new Date().getFullYear();
  const out = html.replace(
    /(©|&copy;)\s*((?:19|20)\d\d)(?:\s*(-|–|—|&ndash;|&mdash;)\s*(?:19|20)\d\d)?/gi,
    (_m, sign: string, first: string, dash?: string) =>
      dash ? `${sign} ${first}${dash}<span data-year>${year}</span>` : `${sign} <span data-year>${year}</span>`
  );
  if (out === html) return html;
  const script = "<script>document.querySelectorAll('[data-year]').forEach(function(e){e.textContent=new Date().getFullYear()})</script>";
  return /<\/body>/i.test(out) ? out.replace(/<\/body>/i, () => script + "</body>") : out + script;
}

// hideEmpty: visitors shouldn't see the "Form goes here" placeholder; the owner does, in the editor.
export function resolveEmbeds(html: string, opts: { hideEmpty?: boolean } = {}) {
  let out = autoYear(html).replace(/embed:(form|booking):([0-9a-f-]+)/gi, (_m, kind: string, id: string) => `${appOrigin()}/${kind === "form" ? "f" : "book"}/${id}?embed=1`);
  // The embedded pages report their height; this sizes the matching frame so nothing scrolls inside it.
  if (/embed:(form|booking):/i.test(html)) {
    const listener =
      "<script>addEventListener('message',function(e){var d=e.data;if(!d||d.type!=='leadreev-embed-height')return;document.querySelectorAll('iframe').forEach(function(f){if(f.contentWindow===e.source)f.style.height=d.height+'px'})})</script>";
    out = /<\/body>/i.test(out) ? out.replace(/<\/body>/i, () => listener + "</body>") : out + listener;
  }
  if (opts.hideEmpty) out = out.replace(/<\/head>/i, "<style>[data-slot][data-empty]{display:none!important}</style></head>");
  return out;
}

// What a page's slot currently holds: nothing there, an empty placeholder, or a connected item's id.
export function slotState(html: string, kind: SlotKind): { present: boolean; id: string | null } {
  const slot = html.match(new RegExp(`<div[^>]*data-slot="${kind}"[^>]*>[\\s\\S]*?</div>`, "i"));
  if (!slot) return { present: false, id: null };
  return { present: true, id: slot[0].match(new RegExp(`embed:${kind}:([0-9a-f-]+)`, "i"))?.[1] ?? null };
}
