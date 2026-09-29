"use client";

// Adapted from shadcn/ui's Combobox (base-nova style, built on Base UI's real Combobox
// primitive — https://base-ui.com/react/components/combobox). Kept: the actual accessible
// combobox behavior from @base-ui/react. Replaced: shadcn's own Button/Input/Textarea/
// InputGroup component family (this project has its own — components/ui.tsx — pulling in a
// second, differently-styled Button would fragment the design system) and shadcn's CSS
// variable tokens (--popover, --accent, --input, --ring etc., which this project's
// globals.css doesn't define) with this project's actual tokens (ink/muted/hairline/canvas/
// surface-soft/primary/error). Also replaced the doc-site-only `IconPlaceholder` (a demo
// utility for showcasing multiple icon libraries on shadcn's own site) with plain lucide-react
// icons, since that's the icon library already used elsewhere in this app. Open/close
// transitions use plain Tailwind opacity/scale utilities instead of the `tailwindcss-animate`
// plugin (not installed here) — same visual effect, zero extra dependency.

import * as React from "react";
import { Combobox as ComboboxPrimitive } from "@base-ui/react";
import { ChevronDown, X, Check } from "lucide-react";

import { ScrollArea } from "@/components/ScrollArea";
function cx(...classes: (string | false | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}

// Base UI's `className` prop accepts a plain string OR a state-based render function
// (`(state) => string`). None of our usages here need the function form, so this narrows
// it back to a plain string for our own wrapper components' prop types.
type StringClass<T> = Omit<T, "className"> & { className?: string };

const Combobox = ComboboxPrimitive.Root;
const ComboboxValue = ComboboxPrimitive.Value;
const ComboboxCollection = ComboboxPrimitive.Collection;

function ComboboxInput({
  className,
  showClear = false,
  ...props
}: StringClass<ComboboxPrimitive.Input.Props> & { showClear?: boolean }) {
  return (
    <div className={cx("relative flex items-center", className)}>
      <ComboboxPrimitive.Input
        className="h-10 w-full rounded-lg border border-hairline bg-canvas px-3.5 pr-16 text-sm text-ink outline-none focus:border-ink"
        {...props}
      />
      <div className="absolute right-2 flex items-center gap-1">
        {showClear && (
          <ComboboxPrimitive.Clear className="flex size-6 items-center justify-center rounded text-muted hover:text-ink" aria-label="Clear">
            <X className="size-3.5" />
          </ComboboxPrimitive.Clear>
        )}
        <ComboboxPrimitive.Trigger className="flex size-6 items-center justify-center rounded text-muted hover:text-ink" aria-label="Toggle suggestions">
          <ChevronDown className="size-4" />
        </ComboboxPrimitive.Trigger>
      </div>
    </div>
  );
}

function ComboboxContent({
  className,
  side = "bottom",
  sideOffset = 6,
  align = "start",
  ...props
}: StringClass<ComboboxPrimitive.Popup.Props> &
  Pick<ComboboxPrimitive.Positioner.Props, "side" | "align" | "sideOffset" | "alignOffset" | "anchor">) {
  return (
    <ComboboxPrimitive.Portal>
      <ComboboxPrimitive.Positioner side={side} sideOffset={sideOffset} align={align} className="z-50">
        <ComboboxPrimitive.Popup
          className={cx(
            "w-(--anchor-width) max-h-(--available-height) overflow-hidden rounded-lg border border-hairline bg-canvas text-ink shadow-lg",
            "transition-[opacity,transform] duration-150 data-open:opacity-100 data-open:scale-100 data-closed:opacity-0 data-closed:scale-95",
            className
          )}
          {...props}
        />
      </ComboboxPrimitive.Positioner>
    </ComboboxPrimitive.Portal>
  );
}

function ComboboxList({ className, ...props }: StringClass<ComboboxPrimitive.List.Props>) {
  return (
    <ScrollArea className="max-h-72">
      <ComboboxPrimitive.List className={cx("p-1 data-empty:p-0", className)} {...props} />
    </ScrollArea>
  );
}

function ComboboxItem({ className, children, ...props }: StringClass<ComboboxPrimitive.Item.Props>) {
  return (
    <ComboboxPrimitive.Item
      className={cx(
        "relative flex cursor-default items-center gap-2 rounded-md py-1.5 pr-8 pl-2 text-sm outline-none select-none",
        "data-highlighted:bg-surface-soft data-disabled:pointer-events-none data-disabled:opacity-50",
        className
      )}
      {...props}
    >
      {children}
      <ComboboxPrimitive.ItemIndicator className="pointer-events-none absolute right-2 flex size-4 items-center justify-center">
        <Check className="size-3.5" />
      </ComboboxPrimitive.ItemIndicator>
    </ComboboxPrimitive.Item>
  );
}

function ComboboxGroup({ className, ...props }: StringClass<ComboboxPrimitive.Group.Props>) {
  return <ComboboxPrimitive.Group className={cx(className)} {...props} />;
}

function ComboboxLabel({ className, ...props }: StringClass<ComboboxPrimitive.GroupLabel.Props>) {
  return <ComboboxPrimitive.GroupLabel className={cx("px-2 py-1.5 text-xs text-muted", className)} {...props} />;
}

function ComboboxEmpty({ className, ...props }: StringClass<ComboboxPrimitive.Empty.Props>) {
  return (
    <ComboboxPrimitive.Empty
      className={cx("hidden w-full justify-center py-3 text-center text-sm text-muted group-data-empty/combobox-content:flex", className)}
      {...props}
    />
  );
}

function ComboboxSeparator({ className, ...props }: StringClass<ComboboxPrimitive.Separator.Props>) {
  return <ComboboxPrimitive.Separator className={cx("-mx-1 my-1 h-px bg-hairline", className)} {...props} />;
}

function ComboboxChips({ className, ...props }: StringClass<ComboboxPrimitive.Chips.Props>) {
  return (
    <ComboboxPrimitive.Chips
      className={cx(
        "flex min-h-10 flex-wrap items-center gap-1.5 rounded-lg border border-hairline bg-canvas px-2.5 py-1.5 text-sm focus-within:border-ink",
        className
      )}
      {...props}
    />
  );
}

function ComboboxChip({ className, children, showRemove = true, ...props }: StringClass<ComboboxPrimitive.Chip.Props> & { showRemove?: boolean }) {
  return (
    <ComboboxPrimitive.Chip
      className={cx("flex h-6 items-center gap-1 rounded bg-surface-soft px-2 text-xs font-medium text-ink", className)}
      {...props}
    >
      {children}
      {showRemove && (
        <ComboboxPrimitive.ChipRemove className="-mr-0.5 flex size-4 items-center justify-center rounded text-muted hover:text-ink" aria-label="Remove">
          <X className="size-3" />
        </ComboboxPrimitive.ChipRemove>
      )}
    </ComboboxPrimitive.Chip>
  );
}

function ComboboxChipsInput({ className, ...props }: StringClass<ComboboxPrimitive.Input.Props>) {
  return <ComboboxPrimitive.Input className={cx("min-w-16 flex-1 bg-transparent text-sm outline-none", className)} {...props} />;
}

function useComboboxAnchor() {
  return React.useRef<HTMLDivElement | null>(null);
}

export {
  Combobox,
  ComboboxInput,
  ComboboxContent,
  ComboboxList,
  ComboboxItem,
  ComboboxGroup,
  ComboboxLabel,
  ComboboxCollection,
  ComboboxEmpty,
  ComboboxSeparator,
  ComboboxChips,
  ComboboxChip,
  ComboboxChipsInput,
  ComboboxValue,
  useComboboxAnchor,
};
