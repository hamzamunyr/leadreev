// Where a popup opened under an anchor fits on screen. `w`/`h` are the popup's size in the page's own CSS px;
// the app runs at 80% zoom, so they are converted to on-screen px before comparing with the viewport.
export function popupFit(anchor: HTMLElement, w: number, h: number) {
  const zoomEl = anchor.closest<HTMLElement>(".app-zoom");
  const z = zoomEl ? parseFloat(getComputedStyle(zoomEl).zoom) || 1 : 1;
  const r = anchor.getBoundingClientRect();
  const below = window.innerHeight - r.bottom;
  return {
    up: below < h * z + 8 && r.top > below,
    right: r.left + w * z > window.innerWidth - 8 && r.right - w * z >= 8,
  };
}
