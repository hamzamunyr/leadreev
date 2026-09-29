"use client";

import { useEffect, useRef } from "react";
import { Icon } from "@/components/ui";

const num = (name: string, fb: number) => {
  const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
  return Number.isFinite(v) ? v : fb;
};

// Minimal cubic-bezier sampler so the JS easing matches the CSS variables.
function bezier(str: string) {
  const m = str.match(/cubic-bezier\(([-\d.]+),\s*([-\d.]+),\s*([-\d.]+),\s*([-\d.]+)\)/);
  if (!m) return (t: number) => t;
  const [x1, y1, x2, y2] = m.slice(1).map(parseFloat);
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  return (t: number) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let s = t;
    for (let i = 0; i < 8; i++) {
      const dx = ((ax * s + bx) * s + cx) * s - t;
      const d = (3 * ax * s + 2 * bx) * s + cx;
      if (Math.abs(dx) < 1e-6 || d === 0) break;
      s -= dx / d;
    }
    return ((ay * s + by) * s + cy) * s;
  };
}

// Search box with the transitions.dev "Input clear with dissolve" effect on its clear (×) button.
export function SearchInput({ value, onChange, placeholder = "Search", label, className = "" }: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  label?: string;
  className?: string;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const mirror = useRef<HTMLDivElement>(null);
  const phold = useRef<HTMLDivElement>(null);
  const glow = useRef<HTMLDivElement>(null);
  const clearing = useRef(false);

  // The mirror shows the typed text. It is set imperatively (not as React children) so the text can
  // outlive the value while the clear animation plays.
  useEffect(() => {
    if (value && mirror.current) mirror.current.textContent = value.replace(/ /g, " ");
  }, [value]);

  function buildGlow(text: string) {
    const el = input.current!;
    const ctx = document.createElement("canvas").getContext("2d")!;
    ctx.font = getComputedStyle(el).font;
    const width = wrap.current!.clientWidth || 280;
    const padLeft = parseFloat(getComputedStyle(el).paddingLeft) || 12;
    const spread = num("--glow-spread", 1.5);
    const layers: string[] = [];
    let x = 0;
    text.split(/(\s+)/).forEach((seg) => {
      const segW = ctx.measureText(seg).width;
      if (seg.trim()) {
        const cx = padLeft + x + segW / 2;
        const hw = Math.max(segW * 0.45, 8) * spread;
        [[0, 0.8, 7, 0.22], [hw * 0.45, 0.55, 8, 0.18], [-hw * 0.4, 0.65, 6, 0.16], [hw * 0.15, 0.9, 5, 0.14]].forEach(([dx, rwm, rh, a]) => {
          const lx = (((cx + dx) / width) * 100).toFixed(2);
          layers.push(`radial-gradient(ellipse ${Math.max(hw * rwm, 2).toFixed(1)}px ${rh}px at ${lx}% 100%, rgba(0,0,0,${a}), transparent)`);
        });
      }
      x += segW;
    });
    return layers.join(", ");
  }

  function clear() {
    const w = wrap.current, el = input.current, mir = mirror.current, ph = phold.current, gl = glow.current;
    if (clearing.current || !value || !w || !el || !mir || !ph || !gl) return;
    clearing.current = true;
    const keepFocus = document.activeElement === el;
    const total = num("--clear-dur", 1000);
    const outDur = num("--clear-out-dur", 400);
    const inDur = num("--clear-in-dur", 400);
    const outFly = num("--clear-out-fly", 12);
    const inFly = num("--clear-in-fly", 12);
    const blur = num("--clear-blur", 2);
    const delay = num("--glow-delay", 50);
    const peakAt = num("--glow-peak-at", 0.15);
    const gOp = num("--glow-opacity", 0.42);
    const css = getComputedStyle(document.documentElement);
    const easeOut = bezier(css.getPropertyValue("--clear-out-ease"));
    const easeIn = bezier(css.getPropertyValue("--clear-in-ease"));

    mir.textContent = value.replace(/ /g, " ");
    w.classList.add("is-clearing");
    gl.style.background = buildGlow(mir.textContent);
    ph.style.transform = `translateY(-${inFly}px)`;
    ph.style.opacity = "0.9";
    ph.style.filter = `blur(${blur}px)`;
    onChange("");

    const t0 = performance.now();
    (function tick(now: number) {
      const elapsed = now - t0;
      const eo = easeOut(Math.min(1, elapsed / outDur));
      mir.style.transform = `translateY(${(eo * outFly).toFixed(1)}px)`;
      mir.style.opacity = (1 - eo).toFixed(3);
      mir.style.filter = `blur(${(eo * blur).toFixed(1)}px)`;
      const ei = easeIn(Math.min(1, elapsed / inDur));
      ph.style.transform = `translateY(${(-inFly + ei * inFly).toFixed(1)}px)`;
      ph.style.opacity = (0.9 + ei * 0.1).toFixed(3);
      ph.style.filter = `blur(${(blur - ei * blur).toFixed(1)}px)`;
      let g = 0;
      if (elapsed > delay) {
        const gp = Math.min(1, (elapsed - delay) / Math.max(1, total - delay));
        g = gp < peakAt ? gp / peakAt : 1 - (gp - peakAt) / (1 - peakAt);
      }
      gl.style.opacity = (g * gOp).toFixed(3);
      if (elapsed < total) return void requestAnimationFrame(tick);
      w.classList.remove("is-clearing");
      mir.style.cssText = "";
      ph.style.cssText = "";
      mir.textContent = "";
      gl.style.opacity = "0";
      gl.style.background = "";
      clearing.current = false;
      if (keepFocus) requestAnimationFrame(() => el.focus({ preventScroll: true }));
    })(performance.now());
  }

  return (
    <div ref={wrap} className={`t-clear ${value ? "has-value" : ""} h-10 rounded-lg border border-hairline bg-canvas focus-within:border-ink ${className}`}>
      <input
        ref={input}
        aria-label={label ?? placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-full w-full bg-transparent pl-9 pr-9 text-sm outline-none"
      />
      <div ref={mirror} className="t-clear-mirror pl-9 pr-9 text-sm text-ink" aria-hidden="true" />
      <div ref={phold} className="t-clear-placeholder pl-9 pr-9 text-sm text-muted-soft" aria-hidden="true">{placeholder}</div>
      <div ref={glow} className="t-clear-glow" aria-hidden="true" />
      <span className="absolute left-3 top-1/2 -translate-y-1/2 z-[4] pointer-events-none"><Icon name="search" /></span>
      {value && (
        <button
          type="button"
          aria-label="Clear search"
          onPointerDown={(e) => document.activeElement === input.current && e.preventDefault()}
          onClick={clear}
          className="absolute right-2 top-1/2 -translate-y-1/2 z-[4] h-6 w-6 rounded-full flex items-center justify-center hover:bg-surface-soft"
        >
          <Icon name="close" size={14} />
        </button>
      )}
    </div>
  );
}
