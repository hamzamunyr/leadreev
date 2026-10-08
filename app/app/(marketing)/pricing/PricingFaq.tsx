"use client";

import { useState } from "react";

interface FaqItem {
  readonly q: string;
  readonly a: string;
}

function Row({ q, a }: FaqItem) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-[14px] border border-black/[0.08] bg-white">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-[68px] w-full items-center justify-between gap-4 px-[22px] py-[18px] text-left text-lg font-medium tracking-[-0.04em] text-black"
      >
        <span>{q}</span>
        <svg
          viewBox="0 0 24 24"
          width={18}
          height={18}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.6}
          strokeLinecap="round"
          aria-hidden
          className={`shrink-0 transition-transform duration-200 ${open ? "rotate-45" : ""}`}
        >
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>
      <div className={`grid transition-[grid-template-rows] duration-300 ease-out ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
        <div className="overflow-hidden">
          <p className="px-[22px] pb-5 text-base leading-6 text-black/60">{a}</p>
        </div>
      </div>
    </div>
  );
}

export function PricingFaq({ items }: { items: readonly FaqItem[] }) {
  return (
    <div className="mx-auto mt-[54px] flex max-w-[760px] flex-col gap-3.5">
      {items.map((item) => (
        <Row key={item.q} {...item} />
      ))}
    </div>
  );
}
