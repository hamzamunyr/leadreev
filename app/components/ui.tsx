"use client";

import { Children, ButtonHTMLAttributes, CSSProperties, HTMLAttributes, InputHTMLAttributes, ReactNode, TextareaHTMLAttributes, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { ICON, type IconName } from "@/lib/icons";

// On/off switch (transitions.dev "Toggle"). The overshoot animation is switched on after the first click so
// switches don't all bounce once when the page loads.
export function Toggle({ checked, onChange, id, label, disabled }: { checked: boolean; onChange: (checked: boolean) => void; id?: string; label?: string; disabled?: boolean }) {
  const [touched, setTouched] = useState(false);
  return (
    <button
      type="button"
      role="switch"
      id={id}
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      data-on={checked}
      onClick={() => {
        setTouched(true);
        onChange(!checked);
      }}
      className={`t-toggle ${touched ? "is-init" : ""} inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full p-0.5 bg-hairline data-[on=true]:bg-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50`}
    >
      <span className="t-toggle-thumb pointer-events-none block h-4 w-4 rounded-full bg-canvas shadow-[0_1px_2px_rgba(0,0,0,0.2)]" />
    </button>
  );
}

// Kept for existing callers (the pricing page's monthly/yearly switch).
export function Switch({ checked, onCheckedChange, id }: { checked: boolean; onCheckedChange: (checked: boolean) => void; id?: string }) {
  return <Toggle checked={checked} onChange={onCheckedChange} id={id} />;
}

export function Icon({ name, size = 16, stroke = "#111111", strokeWidth = 2 }: { name: IconName; size?: number; stroke?: string; strokeWidth?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICON[name]} />
    </svg>
  );
}

// Built on Base UI's real Button primitive (proper focus/press/disabled state handling)
// instead of a plain <button>, same upgrade path as Switch/Tabs/Combobox. The external prop
// API (variant: "primary" | "secondary" | "ghost", icon) is kept byte-for-byte identical to
// the old version on purpose — this component is imported in ~20 files across the app, and
// preserving the contract makes this a safe drop-in swap instead of a multi-file rewrite.
// "outline", "destructive", and "link" are new additions, available for future use.
const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-lg text-sm font-semibold transition-colors outline-none select-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary: "bg-primary text-white hover:bg-primary-active",
        secondary: "bg-canvas text-ink border border-hairline hover:bg-surface-soft",
        ghost: "bg-transparent text-ink px-0 h-auto hover:opacity-70",
        outline: "border border-hairline bg-canvas text-ink hover:bg-surface-soft",
        destructive: "bg-error/10 text-error hover:bg-error/20",
        link: "bg-transparent text-ink px-0 h-auto underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-5",
        sm: "h-9 px-4 text-[13px]",
        lg: "h-11 px-6",
        icon: "h-10 w-10 px-0",
      },
    },
    defaultVariants: { variant: "primary", size: "default" },
  }
);

export function Button({
  variant = "primary",
  size = "default",
  className = "",
  icon,
  children,
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants> & { icon?: IconName }) {
  return (
    <ButtonPrimitive className={buttonVariants({ variant, size, className })} {...props}>
      {icon && <Icon name={icon} stroke={variant === "primary" ? "#ffffff" : variant === "destructive" ? "#ef4444" : "#111111"} />}
      {children}
    </ButtonPrimitive>
  );
}

export function IconButton({ icon, label, className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; label: string }) {
  return (
    <button
      aria-label={label}
      className={`h-9 w-9 shrink-0 rounded-full bg-canvas border border-hairline flex items-center justify-center hover:bg-surface-soft ${className}`}
      {...props}
    >
      <Icon name={icon} />
    </button>
  );
}

const INPUT_HEIGHT = { sm: "h-9", md: "h-10", lg: "h-12" } as const;

// Text input in the Fragments UI style: optional label (with * when required), helper / error text, start and end
// adornments inside the field, and a keyboard-shortcut hint. `className` styles the wrapper (e.g. its width);
// `inputClassName` / `inputStyle` reach the <input> itself. withFieldWrapper={false} drops the label and helper.
// Not for search boxes: those use SearchInput.
export function Input({
  label,
  helperText,
  error,
  size = "md",
  startAdornment,
  endAdornment,
  shortcut,
  shortcutBehavior = "display-only",
  withFieldWrapper = true,
  className = "",
  style,
  rootProps,
  inputClassName = "",
  inputStyle,
  onValueChange,
  onChange,
  id,
  required,
  disabled,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "size"> & {
  label?: string;
  helperText?: string;
  error?: boolean;
  size?: keyof typeof INPUT_HEIGHT;
  startAdornment?: ReactNode;
  endAdornment?: ReactNode;
  shortcut?: string;
  shortcutBehavior?: "display-only" | "focus-input";
  withFieldWrapper?: boolean;
  style?: CSSProperties;
  rootProps?: HTMLAttributes<HTMLDivElement>;
  inputClassName?: string;
  inputStyle?: CSSProperties;
  onValueChange?: (value: string) => void;
}) {
  const auto = useId();
  const inputId = id ?? auto;
  const ref = useRef<HTMLInputElement>(null);

  // "⌘K" / "Ctrl+K": focus the field from anywhere on the page.
  useEffect(() => {
    if (!shortcut || shortcutBehavior !== "focus-input") return;
    const key = shortcut.replace(/^(⌘|Ctrl+|⌃)/, "").toLowerCase();
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === key) {
        e.preventDefault();
        ref.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shortcut, shortcutBehavior]);

  const field = (
    <div
      className={`${INPUT_HEIGHT[size]} flex items-center gap-2 rounded-lg border bg-canvas px-3.5 text-sm text-ink focus-within:border-ink ${error ? "border-error" : "border-hairline"} ${disabled ? "opacity-50" : ""} ${withFieldWrapper ? "" : className}`}
      style={withFieldWrapper ? undefined : style}
    >
      {startAdornment && <span className="flex shrink-0 items-center text-muted">{startAdornment}</span>}
      <input
        ref={ref}
        id={inputId}
        required={required}
        disabled={disabled}
        aria-invalid={error || undefined}
        onChange={(e) => {
          onChange?.(e);
          onValueChange?.(e.target.value);
        }}
        {...props}
        style={inputStyle}
        className={`h-full min-w-0 grow bg-transparent outline-none placeholder:text-muted-soft ${inputClassName}`}
      />
      {endAdornment && <span className="flex shrink-0 items-center text-muted">{endAdornment}</span>}
      {shortcut && <kbd className="shrink-0 rounded border border-hairline bg-surface-soft px-1.5 py-0.5 font-sans text-[11px] text-muted">{shortcut}</kbd>}
    </div>
  );

  if (!withFieldWrapper) return field;
  return (
    <div {...rootProps} className={`flex min-w-0 flex-col gap-1.5 ${className}`} style={style}>
      {label && (
        <label htmlFor={inputId} className="text-sm font-medium">
          {label}
          {required && <span className="text-error"> *</span>}
        </label>
      )}
      {field}
      {helperText && <div className={`text-[13px] ${error ? "text-error" : "text-muted"}`}>{helperText}</div>}
    </div>
  );
}

export function Textarea({ label, helperText, error, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string; helperText?: string; error?: boolean }) {
  const box = (
    <textarea
      {...props}
      aria-invalid={error || undefined}
      className={`rounded-lg border bg-canvas px-3.5 py-2.5 text-sm text-ink outline-none focus:border-ink resize-none placeholder:text-muted-soft ${error ? "border-error" : "border-hairline"} ${props.className ?? ""}`}
    />
  );
  if (!label && !helperText) return box;
  return (
    <label className="flex flex-col gap-1.5">
      {label && <span className="text-sm font-medium">{label}{props.required && <span className="text-error"> *</span>}</span>}
      {box}
      {helperText && <span className={`text-[13px] ${error ? "text-error" : "text-muted"}`}>{helperText}</span>}
    </label>
  );
}

export function Card({ children, className = "", bordered = true }: { children: ReactNode; className?: string; bordered?: boolean }) {
  return (
    <div className={`rounded-xl bg-canvas ${bordered ? "border border-hairline" : ""} p-6 ${className}`}>{children}</div>
  );
}

const BADGE_COLORS: Record<string, string> = {
  green: "#34d399",
  orange: "#fb923c",
  pink: "#ec4899",
  violet: "#8b5cf6",
  amber: "#f59e0b",
  gray: "#f5f5f5",
  strong: "#e5e7eb",
  white: "#ffffff",
};

export function Badge({ children, color = "gray" }: { children: ReactNode; color?: keyof typeof BADGE_COLORS }) {
  const bg = BADGE_COLORS[color];
  return (
    <span
      className="inline-flex items-center rounded-full px-3 py-1 text-xs font-medium text-ink"
      style={{ background: bg, border: color === "white" ? "1px solid #e5e7eb" : undefined }}
    >
      {children}
    </span>
  );
}

// Shared by the bookings and forms embed dialogs — both offer the same iframe snippet.
export function EmbedSnippet({ src, height = 720 }: { src: string; height?: number }) {
  const [copied, setCopied] = useState(false);
  const snippet = `<iframe src="${src}" width="100%" height="${height}" frameborder="0" style="border:0"></iframe>`;

  return (
    <div className="flex flex-col gap-3">
      <pre className="rounded-lg bg-surface-card p-4 text-[13px] whitespace-pre-wrap break-all font-mono">{snippet}</pre>
      <div>
        <Button
          variant="secondary"
          onClick={async () => {
            await navigator.clipboard.writeText(snippet);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
        >
          {copied ? "Copied" : "Copy code"}
        </Button>
      </div>
    </div>
  );
}

export function Avatar({ src, name, size = 36 }: { src?: string; name: string; size?: number }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={name} style={{ width: size, height: size }} className="rounded-full bg-surface-card shrink-0 object-cover" />;
  }
  // Initials on a neutral disc: no third-party request, and nothing about a contact leaves the app.
  const words = name.replace(/@.*$/, "").split(/[\s._-]+/).filter(Boolean);
  const initials = ((words[0]?.[0] ?? "?") + (words.length > 1 ? words[words.length - 1][0] : "")).toUpperCase();
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size, fontSize: Math.max(11, Math.round(size * 0.36)) }}
      className="rounded-full bg-surface-card text-muted shrink-0 inline-flex items-center justify-center font-medium select-none"
    >
      {initials}
    </span>
  );
}

export function SegmentedControl<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const bar = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLSpanElement>(null);
  const painted = useRef(false);

  useLayoutEffect(() => {
    const move = (animate: boolean) => {
      const tab = bar.current?.querySelector<HTMLElement>('[aria-selected="true"]');
      const p = pill.current;
      if (!tab || !p) return;
      if (!animate) p.style.transition = "none";
      p.style.transform = `translateX(${tab.offsetLeft}px)`;
      p.style.width = `${tab.offsetWidth}px`;
      if (!animate) {
        void p.offsetWidth;
        p.style.transition = "";
      }
    };
    move(painted.current);
    painted.current = true;
    const onResize = () => move(false);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [value, options.length]);

  return (
    <div ref={bar} className="t-tabs" role="tablist">
      <span ref={pill} className="t-tabs-pill" aria-hidden="true" />
      {options.map((opt) => (
        <button key={opt.value} type="button" role="tab" aria-selected={value === opt.value} onClick={() => onChange(opt.value)} className="t-tab">
          {opt.label}
        </button>
      ))}
    </div>
  );
}

// A figure with its label and what it compares to. No icon: `icon` is accepted so existing callers keep working.
export function StatCard({ label, value, note, delta }: { label: string; value: string; note: string; delta?: string; icon?: IconName }) {
  return (
    <div className="flex flex-col gap-1 min-w-0">
      <div className="text-sm font-medium text-muted">{label}</div>
      <div className="flex items-baseline gap-2">
        <div className="text-[28px] font-semibold leading-tight tracking-[-0.5px] tabular-nums">{value}</div>
        {delta && <span className="text-[13px] font-medium text-success">{delta}</span>}
      </div>
      <div className="text-[13px] font-medium text-muted">{note}</div>
    </div>
  );
}

// Lays StatCards out as one panel with hairline dividers: 2 columns on phones, one row from tablet up.
export function StatRow({ children }: { children: ReactNode }) {
  const n = Children.toArray(children).length;
  return (
    <div
      style={{ "--n": n } as CSSProperties}
      className="rounded-xl border border-hairline grid grid-cols-2 lg:grid-cols-[repeat(var(--n),minmax(0,1fr))] gap-px bg-hairline overflow-hidden [&>*]:bg-canvas [&>*]:p-5 sm:[&>*]:p-6 [&>*:last-child:nth-child(odd)]:col-span-2 lg:[&>*:last-child:nth-child(odd)]:col-span-1"
    >
      {children}
    </div>
  );
}

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="h-16 shrink-0 px-4 sm:px-6 lg:px-8 border-b border-hairline flex items-center justify-between">
      <div className="text-[22px] font-semibold tracking-[-0.3px]">{title}</div>
      {children && <div className="flex items-center gap-3">{children}</div>}
    </div>
  );
}

export function EmptyState({ title, note }: { title: string; note?: string }) {
  return (
    <div className="py-12 text-center">
      <div className="text-sm font-medium text-ink">{title}</div>
      {note && <div className="mt-1 text-sm text-muted">{note}</div>}
    </div>
  );
}
