"use client";

import { useEffect, useId, useRef, useState } from "react";
import { HexColorPicker } from "react-colorful";
import { isHexColor } from "@/lib/color";

const SIZE = { sm: "h-8 w-8", md: "h-10 w-10", lg: "h-12 w-12" } as const;

// Colour picker in the Fragments UI style: a swatch that opens a visual picker, plus a hex field.
// Controlled: the parent owns the value (a "#RRGGBB" string; while typing it may be partial).
export function ColorPicker({
  label,
  value,
  onChange,
  helperText,
  error,
  disabled,
  size = "md",
  showInput = true,
  presets,
}: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  helperText?: string;
  error?: boolean;
  disabled?: boolean;
  size?: keyof typeof SIZE;
  showInput?: boolean;
  presets?: string[];
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const valid = isHexColor(value);
  const bad = error || !valid;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="flex flex-col gap-1.5">
      {label && <label htmlFor={id} className="text-sm font-medium">{label}</label>}
      <div ref={box} className="relative flex items-center gap-2">
        <button
          type="button"
          disabled={disabled}
          aria-label={`Pick ${label?.toLowerCase() ?? "color"}`}
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className={`${SIZE[size]} shrink-0 rounded-lg border border-hairline p-1 bg-canvas disabled:opacity-50 disabled:cursor-not-allowed`}
        >
          <span className="block h-full w-full rounded-md border border-black/10" style={{ background: valid ? value : "transparent" }} />
        </button>

        {showInput && (
          <div className={`flex h-10 items-center rounded-lg border bg-canvas px-3 focus-within:border-ink ${bad ? "border-error" : "border-hairline"} ${disabled ? "opacity-50" : ""}`}>
            <span className="text-sm text-muted">#</span>
            <input
              id={id}
              disabled={disabled}
              value={value.replace("#", "")}
              maxLength={7}
              placeholder="292929"
              aria-label={label ? `${label} hex code` : "Hex code"}
              aria-invalid={bad}
              onChange={(e) => onChange("#" + e.target.value.replace(/[^0-9a-fA-F]/g, "").slice(0, 6))}
              onBlur={() => {
                // 3-digit shorthand like "f80" means "ff8800"
                const hex = value.replace("#", "");
                if (hex.length === 3) onChange("#" + hex.split("").map((c) => c + c).join(""));
              }}
              className="w-24 bg-transparent pl-1 text-sm uppercase outline-none"
            />
          </div>
        )}

        {open && !disabled && (
          <div className="absolute left-0 top-full z-40 mt-2 flex w-56 flex-col gap-3 rounded-xl border border-hairline bg-canvas p-3 shadow-[0_4px_12px_rgba(0,0,0,0.08)]">
            <HexColorPicker color={valid ? value : "#292929"} onChange={onChange} style={{ width: "100%", height: 160 }} />
            {presets && (
              <div className="flex flex-wrap gap-2">
                {presets.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Use ${c}`}
                    onClick={() => onChange(c)}
                    className={`h-6 w-6 rounded-full border-2 ${value.toLowerCase() === c ? "border-ink" : "border-hairline"}`}
                    style={{ background: c }}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
      {!valid ? (
        <div className="text-[13px] text-error">Enter a 6-digit color code, like 3B82F6.</div>
      ) : helperText ? (
        <div className={`text-[13px] ${error ? "text-error" : "text-muted"}`}>{helperText}</div>
      ) : null}
    </div>
  );
}
