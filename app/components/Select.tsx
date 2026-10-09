"use client";

// Select in the Fragments UI style: a button that opens a list and returns the one option picked (no typing;
// for a searchable list use Combobox). Drop-in for the native <select>: same <option> / <optgroup> children,
// `value`, `disabled` and `onChange={(e) => e.target.value}`. Also takes `options`, `label`, `helperText`,
// `error`, `size`, `variant="ghost"`, `maxVisibleItems`, `onValueChange`.
// The list is positioned with plain CSS under the field (not computed) because computed positioning drifts
// inside the app's zoomed layout; popupFit only decides whether it opens up or down.

import { Children, CSSProperties, isValidElement, ReactNode, useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { popupFit } from "@/lib/popupFit";

import { ScrollArea } from "@/components/ScrollArea";
interface Item {
  value: string;
  label: string;
  disabled?: boolean;
  group?: string;
}

function collect(children: ReactNode, out: Item[] = [], group?: string) {
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    const p = child.props as { value?: string; label?: string; disabled?: boolean; children?: ReactNode };
    if (child.type === "option") {
      const label = Children.toArray(p.children).join("");
      out.push({ value: p.value ?? label, label, disabled: p.disabled, group });
    } else if (child.type === "optgroup") collect(p.children, out, p.label);
    else if (p.children) collect(p.children, out, group);
  });
  return out;
}

const HEIGHT = { sm: "h-9", md: "h-10", lg: "h-12" } as const;
const ROW = 36;
const LAYOUT = /^(w-|min-w-|max-w-|flex-|grow|shrink|sm:|md:|lg:|col-span)/;

export function Select({
  value,
  defaultValue = "",
  onChange,
  onValueChange,
  options,
  children,
  label,
  helperText,
  error,
  disabled,
  required,
  name,
  id,
  placeholder = "Select…",
  size = "md",
  variant = "outline",
  maxVisibleItems = 6,
  className = "",
  style,
  "aria-label": ariaLabel,
}: {
  value?: string;
  defaultValue?: string;
  onChange?: (e: { target: { value: string }; currentTarget: { value: string } }) => void;
  onValueChange?: (value: string) => void;
  options?: { value: string; label: string; disabled?: boolean }[];
  children?: ReactNode;
  label?: string;
  helperText?: string;
  error?: string | boolean;
  disabled?: boolean;
  required?: boolean;
  name?: string;
  id?: string;
  placeholder?: string;
  size?: keyof typeof HEIGHT;
  variant?: "outline" | "ghost";
  maxVisibleItems?: number;
  className?: string;
  style?: CSSProperties;
  "aria-label"?: string;
}) {
  const auto = useId();
  const uid = id ?? auto;
  const items: Item[] = options ?? collect(children);
  const [inner, setInner] = useState(defaultValue);
  const current = value ?? inner;
  const selected = items.find((i) => i.value === current);

  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [fit, setFit] = useState({ up: false, right: false });
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: "", t: 0 });

  const listHeight = Math.min(items.length, maxVisibleItems + (items.length > maxVisibleItems ? 0.5 : 0)) * ROW + 8;

  function show() {
    if (disabled || !box.current) return;
    setFit(popupFit(box.current, Math.max(box.current.offsetWidth, 160), listHeight));
    setActive(Math.max(0, items.findIndex((i) => i.value === current)));
    setOpen(true);
  }

  function pick(item: Item) {
    if (item.disabled) return;
    setInner(item.value);
    onChange?.({ target: { value: item.value }, currentTarget: { value: item.value } });
    onValueChange?.(item.value);
    setOpen(false);
  }

  function step(from: number, dir: 1 | -1) {
    for (let i = from + dir; i >= 0 && i < items.length; i += dir) if (!items[i].disabled) return i;
    return from;
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (disabled) return;
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault();
        show();
      }
      return;
    }
    if (e.key === "Escape") setOpen(false);
    else if (e.key === "Tab") setOpen(false);
    else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => step(a, 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => step(a, -1));
    } else if (e.key === "Home") {
      e.preventDefault();
      setActive(step(-1, 1));
    } else if (e.key === "End") {
      e.preventDefault();
      setActive(step(items.length, -1));
    }
    else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (items[active]) pick(items[active]);
    } else if (e.key.length === 1) {
      // typeahead: jump to the next option starting with what was typed
      const now = Date.now();
      typed.current.text = now - typed.current.t < 600 ? typed.current.text + e.key.toLowerCase() : e.key.toLowerCase();
      typed.current.t = now;
      const i = items.findIndex((it, idx) => idx > (typed.current.text.length > 1 ? active - 1 : active) && !it.disabled && it.label.toLowerCase().startsWith(typed.current.text));
      const j = i >= 0 ? i : items.findIndex((it) => !it.disabled && it.label.toLowerCase().startsWith(typed.current.text));
      if (j >= 0) setActive(j);
    }
  }

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  useEffect(() => {
    if (open) list.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const pill = className.includes("rounded-full");
  const tokens = className.split(/\s+/).filter(Boolean);
  const wrapClass = pill ? "" : tokens.filter((t) => LAYOUT.test(t)).join(" ");
  const heightClass = tokens.find((t) => /^h-\d+$/.test(t)) ?? HEIGHT[size];
  const message = typeof error === "string" ? error : helperText;

  const triggerClass = pill
    ? `${className} inline-flex items-center gap-1 text-left`
    : `${heightClass} w-full min-w-0 flex items-center justify-between gap-2 rounded-lg px-3.5 text-left text-sm outline-none focus-visible:border-ink ${
        variant === "ghost" ? "border border-transparent bg-transparent hover:bg-surface-soft" : `border bg-canvas ${error ? "border-error" : "border-hairline"}`
      }`;

  return (
    <div className={`flex min-w-0 flex-col gap-1.5 ${wrapClass}`} style={pill ? undefined : style}>
      {label && (
        <label htmlFor={uid} className="text-sm font-medium">
          {label}
          {required && <span className="text-error"> *</span>}
        </label>
      )}
      <div ref={box} className="relative">
        <button
          id={uid}
          type="button"
          role="combobox"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={`${uid}-list`}
          aria-activedescendant={open && active >= 0 ? `${uid}-opt-${active}` : undefined}
          aria-label={ariaLabel}
          aria-invalid={error ? true : undefined}
          disabled={disabled}
          onClick={() => (open ? setOpen(false) : show())}
          onKeyDown={onKeyDown}
          style={pill ? style : undefined}
          className={`${triggerClass} disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer`}
        >
          <span className={selected ? "" : "text-muted-soft"}>{selected ? selected.label : placeholder}</span>
          <ChevronDown className="size-4 shrink-0 text-muted" aria-hidden="true" />
        </button>
        {name && <input type="hidden" name={name} value={current} />}

        {open && (
          <ScrollArea
            ref={list}
            id={`${uid}-list`}
            role="listbox"
            style={{ maxHeight: listHeight }}
            className={`absolute z-[120] min-w-40 w-full rounded-lg border border-hairline bg-canvas text-ink shadow-lg ${fit.right ? "right-0" : "left-0"} ${fit.up ? "bottom-full mb-1.5" : "top-full mt-1.5"}`}
            contentClassName="p-1"
          >
            {items.map((item, i) => (
              <div key={item.value + i}>
                {item.group && item.group !== items[i - 1]?.group && <div className="px-2 py-1.5 text-xs text-muted">{item.group}</div>}
                <div
                  id={`${uid}-opt-${i}`}
                  data-index={i}
                  role="option"
                  aria-selected={item.value === current}
                  aria-disabled={item.disabled || undefined}
                  onMouseEnter={() => !item.disabled && setActive(i)}
                  onClick={() => pick(item)}
                  className={`flex min-h-9 cursor-default items-center justify-between gap-2 rounded-md py-1.5 pl-2 pr-2 text-sm select-none ${active === i ? "bg-surface-soft" : ""} ${item.disabled ? "opacity-50" : ""}`}
                >
                  <span>{item.label}</span>
                  {item.value === current && <Check className="size-3.5 shrink-0" aria-hidden="true" />}
                </div>
              </div>
            ))}
            {items.length === 0 && <div className="px-3 py-3 text-center text-sm text-muted">No options</div>}
          </ScrollArea>
        )}
      </div>
      {message && <div className={`text-[13px] ${error ? "text-error" : "text-muted"}`}>{message}</div>}
    </div>
  );
}
