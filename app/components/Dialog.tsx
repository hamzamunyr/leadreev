"use client";

// Dialog in the Fragments UI style, on Base UI's Dialog (focus trap, Escape, focus return, aria wiring).
//   <Dialog open onOpenChange><Dialog.Content><Dialog.Header><Dialog.Title/>…</Dialog.Header><Dialog.Body/><Dialog.Footer/></Dialog.Content></Dialog>
// Plus `dialogs.confirm / alert / prompt`: promise-based replacements for the browser's confirm(), alert() and
// prompt(). Mount <DialogHost /> once inside the app shell.

import { ReactNode, useEffect, useState } from "react";
import { Dialog as D } from "@base-ui/react/dialog";
import { Button, Icon, Input } from "@/components/ui";

import { ScrollArea } from "@/components/ScrollArea";
// Dialogs open inside the app's zoomed wrapper so they scale with the rest of the page.
const zoomRoot = () => (typeof document === "undefined" ? null : document.querySelector<HTMLElement>(".app-zoom"));

const WIDTH = { sm: "w-105", md: "w-130", lg: "w-180" } as const;

function Content({ children, width = "md", initialFocus, className = "" }: { children: ReactNode; width?: keyof typeof WIDTH; initialFocus?: boolean; className?: string }) {
  return (
    <D.Portal container={zoomRoot()}>
      <D.Backdrop className="fixed inset-0 z-[100] bg-ink/40 transition-opacity duration-150 data-starting-style:opacity-0 data-ending-style:opacity-0" />
      <D.Popup
        initialFocus={initialFocus}
        className={`fixed left-1/2 top-1/2 z-[101] -translate-x-1/2 -translate-y-1/2 max-w-[95vw] max-h-[110vh] flex flex-col bg-canvas border border-hairline rounded-2xl shadow-[0_4px_12px_rgba(0,0,0,0.08)] outline-none transition duration-150 data-starting-style:opacity-0 data-starting-style:scale-95 data-ending-style:opacity-0 data-ending-style:scale-95 ${WIDTH[width]} ${className}`}
      >
        {children}
      </D.Popup>
    </D.Portal>
  );
}

const Close = ({ asChild: _asChild, children, ...props }: { asChild?: boolean; children?: ReactNode } & Omit<D.Close.Props, "className" | "children">) =>
  children ? (
    <D.Close {...props}>{children}</D.Close>
  ) : (
    <D.Close aria-label="Close" className="absolute right-4 top-4 h-9 w-9 rounded-full flex items-center justify-center hover:bg-surface-soft" {...props}>
      <Icon name="close" />
    </D.Close>
  );

const Header = ({ children }: { children: ReactNode }) => <div className="px-8 pt-6 pb-4 pr-16 flex flex-col gap-1 shrink-0">{children}</div>;
const Title = ({ children }: { children: ReactNode }) => <D.Title className="text-[22px] font-semibold tracking-[-0.3px] leading-[1.3]">{children}</D.Title>;
const Description = ({ children }: { children: ReactNode }) => <D.Description className="text-sm text-muted">{children}</D.Description>;
const Body = ({ children, className = "" }: { children: ReactNode; className?: string }) => <ScrollArea contentClassName={`px-8 py-2 text-sm ${className}`}>{children}</ScrollArea>;
const Footer = ({ children }: { children: ReactNode }) => <div className="px-8 py-5 flex items-center justify-end gap-3 shrink-0">{children}</div>;

export const Dialog = Object.assign(D.Root, { Trigger: D.Trigger, Content, Close, Header, Title, Description, Body, Footer });

// Wraps a modal that already has its own card markup: adds the overlay, focus trap, Escape and aria that a
// bare fixed <div> lacks. `children` is the existing card.
export function DialogShell({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return (
    <D.Root open onOpenChange={(o) => !o && onClose()}>
      <D.Portal container={zoomRoot()}>
        <D.Backdrop className="fixed inset-0 z-[100] bg-ink/40" />
        <D.Popup className="fixed left-1/2 top-1/2 z-[101] -translate-x-1/2 -translate-y-1/2 max-w-[95vw] outline-none">{children}</D.Popup>
      </D.Portal>
    </D.Root>
  );
}

// ---- imperative API ----------------------------------------------------------------------------------

type Req =
  | { kind: "confirm"; title: string; description?: string; confirmLabel: string; danger: boolean; resolve: (v: boolean) => void }
  | { kind: "alert"; title: string; description?: string; resolve: () => void }
  | { kind: "prompt"; title: string; label?: string; defaultValue: string; confirmLabel: string; resolve: (v: string | null) => void };

let push: ((r: Req) => void) | null = null;

export const dialogs = {
  confirm(o: { title: string; description?: string; confirmLabel?: string; danger?: boolean }): Promise<boolean> {
    if (!push) return Promise.resolve(window.confirm([o.title, o.description].filter(Boolean).join("\n")));
    return new Promise((resolve) => push!({ kind: "confirm", confirmLabel: o.confirmLabel ?? "Confirm", danger: o.danger ?? false, ...o, resolve }));
  },
  alert(o: string | { title: string; description?: string }): Promise<void> {
    const r = typeof o === "string" ? { title: o } : o;
    if (!push) return Promise.resolve(void window.alert(r.title));
    return new Promise((resolve) => push!({ kind: "alert", ...r, resolve }));
  },
  prompt(o: { title: string; label?: string; defaultValue?: string; confirmLabel?: string }): Promise<string | null> {
    if (!push) return Promise.resolve(window.prompt(o.title, o.defaultValue));
    return new Promise((resolve) => push!({ kind: "prompt", confirmLabel: o.confirmLabel ?? "OK", defaultValue: o.defaultValue ?? "", ...o, resolve }));
  },
};

export function DialogHost() {
  const [req, setReq] = useState<Req | null>(null);
  const [text, setText] = useState("");

  useEffect(() => {
    push = (r) => {
      setText(r.kind === "prompt" ? r.defaultValue : "");
      setReq(r);
    };
    return () => {
      push = null;
    };
  }, []);

  function finish(ok: boolean) {
    if (!req) return;
    if (req.kind === "confirm") req.resolve(ok);
    else if (req.kind === "alert") req.resolve();
    else req.resolve(ok ? text : null);
    setReq(null);
  }

  return (
    <Dialog open={!!req} onOpenChange={(o) => !o && finish(false)}>
      {req && (
        <Dialog.Content width="sm">
          <Dialog.Header>
            <Dialog.Title>{req.title}</Dialog.Title>
            {"description" in req && req.description && <Dialog.Description>{req.description}</Dialog.Description>}
          </Dialog.Header>
          {req.kind === "prompt" && (
            <form
              id="dialog-prompt"
              onSubmit={(e) => {
                e.preventDefault();
                finish(true);
              }}
            >
              <Dialog.Body>
                <Input label={req.label} autoFocus value={text} onChange={(e) => setText(e.target.value)} />
              </Dialog.Body>
            </form>
          )}
          <Dialog.Footer>
            {req.kind !== "alert" && <Button variant="secondary" onClick={() => finish(false)}>Cancel</Button>}
            <Button
              variant={req.kind === "confirm" && req.danger ? "destructive" : "primary"}
              type={req.kind === "prompt" ? "submit" : "button"}
              form={req.kind === "prompt" ? "dialog-prompt" : undefined}
              onClick={req.kind === "prompt" ? undefined : () => finish(true)}
            >
              {req.kind === "alert" ? "OK" : req.confirmLabel}
            </Button>
          </Dialog.Footer>
        </Dialog.Content>
      )}
    </Dialog>
  );
}
