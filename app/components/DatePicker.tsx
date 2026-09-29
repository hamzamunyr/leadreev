"use client";

// DatePicker in the Fragments UI style: a trigger showing the chosen date that opens one calendar
// (react-day-picker) in a popover. Value is a "YYYY-MM-DD" string, "" when nothing is picked.

import { useId, useRef, useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { DayPicker, type Matcher } from "react-day-picker";
import "react-day-picker/style.css";
import { Icon } from "@/components/ui";
import { popupFit } from "@/lib/popupFit";

const pad = (n: number) => String(n).padStart(2, "0");
export const toDateString = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromDateString = (s: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : undefined;
};

export function DatePicker({
  value,
  onChange,
  placeholder = "Pick a date",
  label,
  helperText,
  error,
  disabled,
  size = "md",
  disabledDates,
  numberOfMonths = 1,
  className = "",
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  label?: string;
  helperText?: string;
  error?: string | boolean;
  disabled?: boolean;
  size?: "sm" | "md";
  disabledDates?: Matcher | Matcher[];
  numberOfMonths?: number;
  className?: string;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ up: false, right: false });
  const date = fromDateString(value);
  const message = typeof error === "string" ? error : helperText;

  return (
    <div ref={wrap} className={`relative flex flex-col gap-1.5 ${className}`}>
      {label && <label htmlFor={id} className="text-sm font-medium">{label}</label>}
      <Popover.Root
        open={open}
        onOpenChange={(o) => {
          if (o && wrap.current) setFit(popupFit(wrap.current, 60 + numberOfMonths * 290, 360));
          setOpen(o);
        }}
      >
        <Popover.Trigger
          id={id}
          disabled={disabled}
          className={`${size === "sm" ? "h-9" : "h-10"} w-full min-w-40 flex items-center gap-2 rounded-lg border bg-canvas px-3.5 text-left text-sm outline-none focus:border-ink disabled:opacity-50 disabled:cursor-not-allowed ${error ? "border-error" : "border-hairline"} ${date ? "text-ink" : "text-muted-soft"}`}
        >
          <Icon name="bookings" />
          {date ? date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : placeholder}
        </Popover.Trigger>
        <Popover.Portal container={wrap}>
          <Popover.Positioner side="bottom" align="start" sideOffset={6} className={`absolute! [transform:none]! z-[110] ${fit.right ? "right-0! left-auto!" : "left-0!"} ${fit.up ? "bottom-full! top-auto! mb-1.5" : "top-full! mt-1.5"}`}>
            <Popover.Popup className="rounded-xl border border-hairline bg-canvas p-2 shadow-[0_4px_12px_rgba(0,0,0,0.08)] outline-none">
              <DayPicker
                mode="single"
                selected={date}
                defaultMonth={date}
                numberOfMonths={numberOfMonths}
                disabled={disabledDates}
                onSelect={(d) => {
                  if (!d) return;
                  onChange(toDateString(d));
                  setOpen(false);
                }}
              />
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
      {message && <div className={`text-[13px] ${error ? "text-error" : "text-muted"}`}>{message}</div>}
    </div>
  );
}
