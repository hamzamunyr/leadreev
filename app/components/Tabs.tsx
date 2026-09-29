"use client";

// Adapted from shadcn/ui's Tabs (base-nova style, built on Base UI's real Tabs primitive —
// https://base-ui.com/react/components/tabs). Kept: the actual accessible tab-panel behavior
// from @base-ui/react (keyboard nav, ARIA wiring, active-panel state). Replaced: shadcn's CVA
// variant helper (not worth a new dependency for a two-variant list — plain conditional
// classNames do the same job, matching the pattern already used in Combobox.tsx/Switch) and
// shadcn's CSS variable tokens (--muted, --foreground, --ring, --background, which this
// project's globals.css doesn't define) with this project's actual tokens (ink/muted/canvas/
// surface-soft/primary).

import { Tabs as TabsPrimitive } from "@base-ui/react/tabs";

function cx(...classes: (string | false | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}

type StringClass<T> = Omit<T, "className"> & { className?: string };

function Tabs({ className, orientation = "horizontal", ...props }: StringClass<TabsPrimitive.Root.Props>) {
  return (
    <TabsPrimitive.Root
      orientation={orientation}
      className={cx("group/tabs flex gap-2 data-horizontal:flex-col", className)}
      {...props}
    />
  );
}

function TabsList({
  className,
  variant = "default",
  ...props
}: StringClass<TabsPrimitive.List.Props> & { variant?: "default" | "line" }) {
  return (
    <TabsPrimitive.List
      data-variant={variant}
      className={cx(
        "group/tabs-list inline-flex w-fit items-center justify-center rounded-lg p-[3px] text-muted",
        "group-data-horizontal/tabs:h-9 group-data-vertical/tabs:h-fit group-data-vertical/tabs:flex-col",
        variant === "line" ? "gap-1 bg-transparent" : "bg-surface-soft",
        className
      )}
      {...props}
    />
  );
}

function TabsTrigger({ className, ...props }: StringClass<TabsPrimitive.Tab.Props>) {
  return (
    <TabsPrimitive.Tab
      className={cx(
        "relative inline-flex h-[calc(100%-1px)] flex-1 items-center justify-center gap-1.5 rounded-md border border-transparent px-3 py-1 text-sm font-medium whitespace-nowrap text-muted transition-all outline-none",
        "group-data-vertical/tabs:w-full group-data-vertical/tabs:justify-start hover:text-ink disabled:pointer-events-none disabled:opacity-50",
        "data-active:bg-canvas data-active:text-ink data-active:shadow-sm",
        "group-data-[variant=line]/tabs-list:data-active:bg-transparent group-data-[variant=line]/tabs-list:data-active:shadow-none",
        "after:absolute after:bg-primary after:opacity-0 after:transition-opacity",
        "group-data-horizontal/tabs:after:inset-x-0 group-data-horizontal/tabs:after:bottom-[-5px] group-data-horizontal/tabs:after:h-0.5",
        "group-data-vertical/tabs:after:inset-y-0 group-data-vertical/tabs:after:-right-1 group-data-vertical/tabs:after:w-0.5",
        "group-data-[variant=line]/tabs-list:data-active:after:opacity-100",
        className
      )}
      {...props}
    />
  );
}

function TabsContent({ className, ...props }: StringClass<TabsPrimitive.Panel.Props>) {
  return <TabsPrimitive.Panel className={cx("flex-1 text-sm outline-none", className)} {...props} />;
}

export { Tabs, TabsList, TabsTrigger, TabsContent };
