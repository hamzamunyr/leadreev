"use client";

// Drawer in the Fragments UI style: a panel that slides in from a screen edge and dims the page behind it.
// Built on the same Base UI dialog as components/Dialog.tsx (focus trap, Escape, outside click, aria), so the
// parts are shared: Drawer.Header / Title / Description / Body / Footer / Close are the Dialog ones.
//   <Drawer open onOpenChange><Drawer.Content side="right" width="md"><Drawer.Header>…</Drawer.Header>…</Drawer.Content></Drawer>

import { ReactNode } from "react";
import { Dialog as D } from "@base-ui/react/dialog";
import { Dialog } from "@/components/Dialog";

const zoomRoot = () => (typeof document === "undefined" ? null : document.querySelector<HTMLElement>(".app-zoom"));

const WIDTH = { sm: "w-90", md: "w-110", lg: "w-160" } as const;

const SIDE = {
  right: "right-0 top-0 h-(--app-h) border-l data-starting-style:translate-x-full data-ending-style:translate-x-full",
  left: "left-0 top-0 h-(--app-h) border-r data-starting-style:-translate-x-full data-ending-style:-translate-x-full",
  bottom: "left-1/2 -translate-x-1/2 bottom-0 max-h-[80vh] w-full max-w-[95vw] rounded-t-2xl border-t data-starting-style:translate-y-full data-ending-style:translate-y-full",
} as const;

// overlay={false} is for a non-modal drawer (Drawer modal={false}): no dimming, the page behind stays usable.
function Content({ children, side = "right", width = "md", initialFocus, overlay = true }: { children: ReactNode; side?: keyof typeof SIDE; width?: keyof typeof WIDTH; initialFocus?: boolean; overlay?: boolean }) {
  return (
    <D.Portal container={zoomRoot()}>
      {overlay && <D.Backdrop className="fixed inset-0 z-[100] bg-ink/40 transition-opacity duration-200 data-starting-style:opacity-0 data-ending-style:opacity-0" />}
      <D.Popup
        initialFocus={initialFocus}
        className={`fixed z-[101] flex flex-col bg-canvas border-hairline shadow-[0_4px_12px_rgba(0,0,0,0.08)] outline-none transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] ${side === "bottom" ? "" : WIDTH[width] + " max-w-[95vw]"} ${SIDE[side]}`}
      >
        {children}
      </D.Popup>
    </D.Portal>
  );
}

export const Drawer = Object.assign(D.Root, {
  Trigger: D.Trigger,
  Content,
  Close: Dialog.Close,
  Header: Dialog.Header,
  Title: Dialog.Title,
  Description: Dialog.Description,
  Body: Dialog.Body,
  Footer: Dialog.Footer,
});

// Wraps a panel that already has its own markup (used for the lead details panel): adds the overlay, slide-in,
// focus trap, Escape and outside-click close. `children` should fill the height (`h-full`).
export function DrawerShell({ children, onClose, side = "right" }: { children: ReactNode; onClose: () => void; side?: keyof typeof SIDE }) {
  return (
    <Drawer open onOpenChange={(o) => !o && onClose()}>
      <D.Portal container={zoomRoot()}>
        <D.Backdrop className="fixed inset-0 z-[100] bg-ink/40 transition-opacity duration-200 data-starting-style:opacity-0 data-ending-style:opacity-0" />
        <D.Popup className={`fixed z-[101] outline-none transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] ${SIDE[side].replace(/\bborder-[lrt]\b/, "")}`}>{children}</D.Popup>
      </D.Portal>
    </Drawer>
  );
}
