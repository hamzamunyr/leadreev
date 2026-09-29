"use client";

// TableOfContents in the Fragments UI style: a titled list that marks the current section. Items can be
// indented (subsections), and Groups fold their children under a label with an optional count.
//   <TableOfContents title="Settings"><TableOfContents.Item id="profile" active onClick={…}>Profile</TableOfContents.Item>…
// An Item with no onClick and no href scrolls to the element with that id, so it also works as a page index.

import { createContext, ReactNode, useContext, useState } from "react";
import { ChevronDown } from "lucide-react";

const Ctx = createContext({ hideSubItems: false });

function TableOfContentsRoot({
  children,
  label = "Table of contents",
  title = "On This Page",
  hideTitle = false,
  hideSubItems = false,
  className = "",
}: {
  children: ReactNode;
  label?: string;
  title?: string;
  hideTitle?: boolean;
  hideSubItems?: boolean;
  className?: string;
}) {
  return (
    <nav aria-label={label} className={`flex flex-col gap-2 ${className}`}>
      {!hideTitle && <div className="px-3 text-[13px] font-semibold text-ink">{title}</div>}
      <Ctx.Provider value={{ hideSubItems }}>
        <ul className="flex flex-col gap-0.5">{children}</ul>
      </Ctx.Provider>
    </nav>
  );
}

function Item({ id, children, active, indent, href, onClick }: { id: string; children: ReactNode; active?: boolean; indent?: boolean; href?: string; onClick?: () => void }) {
  const { hideSubItems } = useContext(Ctx);
  if (indent && hideSubItems) return null;
  const cls = `block w-full rounded-lg py-1.5 pr-3 text-left text-sm transition-colors ${indent ? "pl-7" : "pl-3"} ${
    active ? "bg-surface-card font-semibold text-ink" : "font-medium text-muted hover:text-ink"
  }`;
  return (
    <li>
      {href ? (
        <a href={href} aria-current={active ? "location" : undefined} className={cls}>{children}</a>
      ) : (
        <button
          type="button"
          aria-current={active ? "location" : undefined}
          onClick={onClick ?? (() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }))}
          className={cls}
        >
          {children}
        </button>
      )}
    </li>
  );
}

function Group({ label, trailing, children, defaultOpen = true }: { label: string; trailing?: ReactNode; children: ReactNode; defaultOpen?: boolean }) {
  const { hideSubItems } = useContext(Ctx);
  const [open, setOpen] = useState(defaultOpen);
  if (hideSubItems) return null;
  return (
    <li>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-2 rounded-lg py-1.5 pl-3 pr-3 text-left text-sm font-medium text-muted hover:text-ink"
      >
        <ChevronDown className={`size-3.5 transition-transform ${open ? "" : "-rotate-90"}`} aria-hidden="true" />
        <span className="grow">{label}</span>
        {trailing && <span className="text-[13px] text-muted-soft">{trailing}</span>}
      </button>
      {open && <ul className="flex flex-col">{children}</ul>}
    </li>
  );
}

export const TableOfContents = Object.assign(TableOfContentsRoot, { Item, Group });
