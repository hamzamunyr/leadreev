"use client";

import { useEffect, useState } from "react";

// A public page opened inside a website's iframe (…?embed=1) drops its page chrome and reports its height,
// so the site can size the frame to fit instead of scrolling inside it.
export function useEmbedMode() {
  const [embed, setEmbed] = useState(false);
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("embed")) return;
    setEmbed(true);
    // Next's dev-only "N" badge would otherwise show up inside every embedded form and calendar.
    const hideBadge = document.createElement("style");
    hideBadge.textContent = "nextjs-portal{display:none!important}";
    document.head.appendChild(hideBadge);
    const send = () => window.parent.postMessage({ type: "leadreev-embed-height", height: document.documentElement.scrollHeight }, "*");
    const ro = new ResizeObserver(send);
    ro.observe(document.body);
    send();
    return () => ro.disconnect();
  }, []);
  return embed;
}
