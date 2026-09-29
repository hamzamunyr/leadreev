"use client";

// ScrollArea in the Fragments UI style, built on Base UI's real ScrollArea primitive
// (https://base-ui.com/react/components/scroll-area): a native scroll container with a slim
// custom scrollbar and optional edge fades.
//   orientation          vertical (default) | horizontal | both
//   scrollbarVisibility  auto (thumb while hovering/scrolling) | always | hover (hover or keyboard focus only)
//   showFades            gradient fades at whichever edges still have content beyond them
// className sizes/positions the area (it lands on the root); contentClassName lays out the children
// (padding, flex, gap). viewportRef points at the element that actually scrolls, for scrollTop /
// scrollTo / drag-scroll code.

import type { ComponentPropsWithoutRef, ReactNode, Ref } from "react";
import { ScrollArea as ScrollAreaPrimitive } from "@base-ui/react/scroll-area";

type Orientation = "vertical" | "horizontal" | "both";
type Visibility = "auto" | "always" | "hover";

const FADE = "24px";

// currentColor so the thumb follows whatever theme the area sits in (dashboard, booking page, ...).
const THUMB = "rounded-full bg-current/25 transition-colors hover:bg-current/40 active:bg-current/50";
const TRACK = {
  vertical: "w-2.5 flex justify-center p-0.5",
  horizontal: "h-2.5 flex flex-col justify-center p-0.5",
};
const VISIBILITY: Record<Visibility, string> = {
  auto: "opacity-0 pointer-events-none transition-opacity duration-150 data-hovering:opacity-100 data-hovering:pointer-events-auto data-scrolling:opacity-100 data-scrolling:pointer-events-auto data-scrolling:duration-0",
  always: "opacity-100 pointer-events-auto",
  hover: "opacity-0 pointer-events-none transition-opacity duration-150 data-hovering:opacity-100 data-hovering:pointer-events-auto",
};

function fadeMask(orientation: Orientation) {
  const y = `linear-gradient(to bottom, transparent 0, black min(${FADE}, var(--scroll-area-overflow-y-start, 0px)), black calc(100% - min(${FADE}, var(--scroll-area-overflow-y-end, ${FADE}))), transparent 100%)`;
  const x = `linear-gradient(to right, transparent 0, black min(${FADE}, var(--scroll-area-overflow-x-start, 0px)), black calc(100% - min(${FADE}, var(--scroll-area-overflow-x-end, ${FADE}))), transparent 100%)`;
  if (orientation === "vertical") return { maskImage: y, WebkitMaskImage: y };
  if (orientation === "horizontal") return { maskImage: x, WebkitMaskImage: x };
  return {
    maskImage: `${y}, ${x}`,
    WebkitMaskImage: `${y}, ${x}`,
    maskComposite: "intersect",
    WebkitMaskComposite: "source-in",
  } as React.CSSProperties;
}

export function ScrollArea({
  children,
  orientation = "vertical",
  scrollbarVisibility = "auto",
  showFades = false,
  className = "",
  contentClassName = "",
  viewportRef,
  dir,
  ref,
  ...rest
}: Omit<ComponentPropsWithoutRef<"div">, "className" | "children" | "dir"> & {
  ref?: Ref<HTMLDivElement>;
  children: ReactNode;
  orientation?: Orientation;
  scrollbarVisibility?: Visibility;
  showFades?: boolean;
  className?: string;
  contentClassName?: string;
  viewportRef?: Ref<HTMLDivElement>;
  dir?: string;
}) {
  const vertical = orientation !== "horizontal";
  const horizontal = orientation !== "vertical";
  // The scrollbars are absolutely positioned, so the root must be a positioning context; skip
  // `relative` when the caller already positions it (absolute/fixed/sticky would lose to it).
  const positioned = /(^|\s)(absolute|fixed|sticky|relative)(\s|$)/.test(className);
  const minH = /(^|\s)min-h-/.test(className) ? "" : "min-h-0";
  const minW = /(^|\s)min-w-/.test(className) ? "" : "min-w-0";
  return (
    <ScrollAreaPrimitive.Root {...rest} ref={ref} dir={dir} className={`group/scroll ${positioned ? "" : "relative"} flex ${minH} ${minW} flex-col overflow-hidden ${className}`}>
      <ScrollAreaPrimitive.Viewport
        ref={viewportRef}
        style={showFades ? fadeMask(orientation) : undefined}
        className={`min-h-0 w-full flex-1 overscroll-contain outline-none focus-visible:ring-2 focus-visible:ring-current/30 focus-visible:ring-inset ${vertical ? "" : "overflow-y-hidden"} ${horizontal ? "" : "overflow-x-hidden"}`}
      >
        {/* Base UI's Content defaults to min-width: fit-content, which lets a wide child (a board, a table) stretch a
            vertical-only area past its container instead of shrinking to it; only horizontal areas want that. */}
        <ScrollAreaPrimitive.Content className={contentClassName} style={horizontal ? undefined : { minWidth: 0 }}>{children}</ScrollAreaPrimitive.Content>
      </ScrollAreaPrimitive.Viewport>
      {vertical && (
        <ScrollAreaPrimitive.Scrollbar orientation="vertical" className={`${TRACK.vertical} ${VISIBILITY[scrollbarVisibility]} ${scrollbarVisibility === "hover" ? "group-focus-within/scroll:opacity-100" : ""}`}>
          <ScrollAreaPrimitive.Thumb className={`w-full ${THUMB}`} />
        </ScrollAreaPrimitive.Scrollbar>
      )}
      {horizontal && (
        <ScrollAreaPrimitive.Scrollbar orientation="horizontal" className={`${TRACK.horizontal} ${VISIBILITY[scrollbarVisibility]} ${scrollbarVisibility === "hover" ? "group-focus-within/scroll:opacity-100" : ""}`}>
          <ScrollAreaPrimitive.Thumb className={`h-full ${THUMB}`} />
        </ScrollAreaPrimitive.Scrollbar>
      )}
      {vertical && horizontal && <ScrollAreaPrimitive.Corner />}
    </ScrollAreaPrimitive.Root>
  );
}
