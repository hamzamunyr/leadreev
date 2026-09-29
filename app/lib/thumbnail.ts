import { apiFetch } from "./api";

// Forces every scroll-reveal / animation to its finished state so the picture shows the whole first screen.
const FREEZE_CSS = `<style>*,*::before,*::after{animation:none!important;transition:none!important;opacity:1!important;transform:none!important}</style>`;

// Draws a site's HTML in a hidden frame and returns a small JPEG data URL of its first screen, or null.
export async function captureThumbnail(html: string): Promise<string | null> {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  // Same-origin so the DOM can be read, and scriptless so the site's own code can't run here.
  frame.setAttribute("sandbox", "allow-same-origin");
  frame.style.cssText = "position:fixed;left:-10000px;top:0;width:1280px;height:800px;border:0;visibility:hidden";
  frame.srcdoc = html.includes("</head>") ? html.replace("</head>", FREEZE_CSS + "</head>") : FREEZE_CSS + html;
  document.body.appendChild(frame);
  try {
    await new Promise<void>((resolve) => {
      frame.onload = () => resolve();
      setTimeout(resolve, 8000);
    });
    const doc = frame.contentDocument;
    if (!doc?.body) return null;
    await Promise.race([doc.fonts?.ready, new Promise((r) => setTimeout(r, 2000))]);
    await new Promise((r) => setTimeout(r, 800)); // let images settle
    const { default: html2canvas } = await import("html2canvas");
    const canvas = await html2canvas(doc.documentElement, {
      width: 1280,
      height: 800,
      windowWidth: 1280,
      windowHeight: 800,
      scale: 0.5,
      useCORS: true,
      backgroundColor: "#ffffff",
      logging: false,
    });
    return canvas.toDataURL("image/jpeg", 0.72);
  } catch {
    return null;
  } finally {
    frame.remove();
  }
}

// Capture and save in one go. Never throws: a missing picture just leaves the placeholder.
export async function saveThumbnail(websiteId: string, html: string) {
  const image = await captureThumbnail(html);
  if (!image) return null;
  try {
    await apiFetch(`/api/websites/${websiteId}/thumbnail`, { method: "PUT", body: JSON.stringify({ image }) });
    return image;
  } catch {
    return null;
  }
}
