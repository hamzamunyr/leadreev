"use client";

// Progress in the Fragments UI style: a bar (or a ring, CircularProgress) showing how far along something is.
// value 0-100 (or min/max); value={null} is indeterminate. role="meter" is for readings where reaching the top
// is not a win (seats used); tone "neutral" pairs with it.

const TONE = { accent: "bg-primary", neutral: "bg-muted", success: "bg-success", warning: "bg-[#f59e0b]", danger: "bg-error" } as const;
const STROKE = { accent: "#111111", neutral: "#6b7280", success: "#10b981", warning: "#f59e0b", danger: "#ef4444" } as const;
const BAR = { sm: "h-1", md: "h-2", lg: "h-3" } as const;
const RING = { sm: 24, md: 40, lg: 64 } as const;

type Tone = keyof typeof TONE;

function pct(value: number | null | undefined, min: number, max: number) {
  return value == null ? null : Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
}

export function Progress({
  value,
  min = 0,
  max = 100,
  size = "md",
  tone = "accent",
  label,
  showValue,
  formatValue,
  role = "progressbar",
  className = "",
}: {
  value: number | null | undefined;
  min?: number;
  max?: number;
  size?: keyof typeof BAR;
  tone?: Tone;
  label?: string;
  showValue?: boolean;
  formatValue?: (percent: number) => string;
  role?: "progressbar" | "meter";
  className?: string;
}) {
  const p = pct(value, min, max);
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      {(label || (showValue && p !== null)) && (
        <div className="flex items-center justify-between text-[13px] font-medium">
          <span>{label}</span>
          {showValue && p !== null && <span className="text-muted">{formatValue ? formatValue(p) : `${Math.round(p)}%`}</span>}
        </div>
      )}
      <div
        role={role}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value ?? undefined}
        className={`${BAR[size]} w-full overflow-hidden rounded-full bg-surface-card`}
      >
        {p === null ? (
          <div className={`progress-sweep h-full w-2/5 rounded-full ${TONE[tone]}`} style={{ animation: "progress-sweep 1.4s ease-in-out infinite" }} />
        ) : (
          <div className={`h-full rounded-full ${TONE[tone]} transition-[width] duration-500`} style={{ width: `${p}%` }} />
        )}
      </div>
    </div>
  );
}

export function CircularProgress({
  value,
  min = 0,
  max = 100,
  size = "md",
  tone = "accent",
  showValue,
  label,
}: {
  value: number | null | undefined;
  min?: number;
  max?: number;
  size?: keyof typeof RING;
  tone?: Tone;
  showValue?: boolean;
  label?: string;
}) {
  const p = pct(value, min, max);
  const d = RING[size];
  const stroke = size === "sm" ? 3 : 4;
  const r = (d - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: d, height: d }} role="progressbar" aria-label={label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value ?? undefined}>
      <svg width={d} height={d} className={`-rotate-90 ${p === null ? "animate-spin" : ""}`}>
        <circle cx={d / 2} cy={d / 2} r={r} fill="none" stroke="#f5f5f5" strokeWidth={stroke} />
        <circle
          cx={d / 2}
          cy={d / 2}
          r={r}
          fill="none"
          stroke={STROKE[tone]}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - (p ?? 25) / 100)}
          style={{ transition: "stroke-dashoffset 500ms ease" }}
        />
      </svg>
      {showValue && p !== null && <span className="absolute text-[11px] font-semibold">{Math.round(p)}%</span>}
    </div>
  );
}
