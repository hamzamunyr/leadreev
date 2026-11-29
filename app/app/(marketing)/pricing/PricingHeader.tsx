"use client";

import { useState } from "react";
import { FORM_URL, HOME_URL, navLinks } from "./content";

// Floating nav that matches the leadreev.com home page. All links go to the marketing site.
export function PricingHeader() {
  const [open, setOpen] = useState(false);

  return (
    <header className="fixed inset-x-0 top-6 z-50 px-5 md:px-4">
      <nav
        className={`mx-auto max-w-[900px] overflow-hidden rounded-[14px] bg-white shadow-[0_2px_12px_rgba(0,0,0,0.04)] transition-[height] duration-300 md:h-16 ${
          open ? "h-[346px]" : "h-16"
        }`}
      >
        <div className="flex h-16 items-center justify-between p-2.5">
          <a href={HOME_URL} className="flex items-center gap-2">
            <span className="flex size-11 items-center justify-center rounded-[10px] bg-black">
              <span className="size-3.5 rounded-full bg-white" />
            </span>
            <span className="pr-display text-[26px] font-medium leading-[1.2] tracking-[-0.02em]">Lead Reev</span>
          </a>
          <ul className="hidden items-center gap-[19px] md:flex">
            {navLinks.map((l) => (
              <li key={l.label}>
                <a href={l.href} className="text-base font-medium tracking-[-0.03em] transition-opacity hover:opacity-60">
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
          <a
            href={FORM_URL}
            className="hidden h-10 items-center rounded-[10px] bg-black px-[18px] text-base font-medium tracking-[-0.03em] text-white transition-transform hover:scale-[1.03] md:flex"
          >
            Get My Free Site
          </a>
          <button
            type="button"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
            className="mr-1 flex size-[30px] items-center justify-center rounded-md bg-black text-white md:hidden"
          >
            {open ? (
              <svg viewBox="0 0 16 16" width={14} height={14} fill="none" stroke="currentColor" strokeWidth={1.2} strokeLinecap="round" aria-hidden>
                <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
              </svg>
            ) : (
              <svg viewBox="0 0 16 16" width={16} height={16} fill="none" stroke="currentColor" strokeWidth={1.2} strokeLinecap="round" aria-hidden>
                <path d="M3 6h10M3 10h10" />
              </svg>
            )}
          </button>
        </div>
        <ul aria-hidden={!open} className="flex flex-col items-center gap-5 pt-[63px] md:hidden">
          {navLinks.map((l) => (
            <li key={l.label}>
              <a href={l.href} tabIndex={open ? 0 : -1} className="text-lg font-medium leading-6 tracking-[-0.03em]">
                {l.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
