"use client";

import { KeyboardEvent, ReactNode, useMemo, useState } from "react";

export interface Column<T> {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  /** Makes the header a sort button. Return the value rows are ordered by. */
  sortValue?: (row: T) => string | number | null | undefined;
  /** Column width, e.g. "120px". Columns without one share the remaining space. */
  width?: string;
  align?: "right";
  /** Screen-reader name for a column with no visible header (e.g. row actions). */
  label?: string;
  /** Hides the column on narrower screens: "sm" hides it under 640px, "md" under 768px, "lg" under 1024px. */
  hideBelow?: "sm" | "md" | "lg";
}

// Table in the Fragments UI DataTable style: real <table> markup, sortable headers, clickable rows (mouse and
// keyboard), striped rows, a skeleton while loading and an empty message that keeps the headers in place.
const HIDE = { sm: "hidden sm:table-cell", md: "hidden md:table-cell", lg: "hidden lg:table-cell" } as const;

export function DataTable<T>({
  columns,
  data,
  getRowId,
  onRowClick,
  getRowLabel,
  rowClassName,
  loading,
  skeletonRows = 6,
  emptyMessage = "Nothing to show",
  striped,
  density = "regular",
}: {
  columns: Column<T>[];
  data: T[];
  getRowId: (row: T) => string;
  onRowClick?: (row: T) => void;
  getRowLabel?: (row: T) => string;
  rowClassName?: (row: T) => string;
  loading?: boolean;
  skeletonRows?: number;
  emptyMessage?: ReactNode;
  striped?: boolean;
  density?: "compact" | "regular";
}) {
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);

  const rows = useMemo(() => {
    const col = sort && columns.find((c) => c.key === sort.key);
    if (!sort || !col?.sortValue) return data;
    const val = col.sortValue;
    return [...data].sort((a, b) => {
      const x = val(a), y = val(b);
      if (x == null && y == null) return 0;
      if (x == null) return 1; // empty values always last
      if (y == null) return -1;
      const r = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: "base" });
      return r * sort.dir;
    });
  }, [data, columns, sort]);

  const pad = density === "compact" ? "px-4 sm:px-6 py-3" : "px-4 sm:px-6 py-3 sm:py-4";
  const toggleSort = (key: string) => setSort((s) => (s?.key !== key ? { key, dir: 1 } : s.dir === 1 ? { key, dir: -1 } : null));
  const onKey = (e: KeyboardEvent, row: T) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onRowClick?.(row);
    }
  };

  return (
    <div className="border border-hairline rounded-xl">
      <table className="w-full border-collapse text-left">
        <thead>
          <tr className="bg-surface-soft border-b border-hairline [&>th:first-child]:rounded-tl-xl [&>th:last-child]:rounded-tr-xl">
            {columns.map((c) => {
              const active = sort?.key === c.key;
              return (
                <th
                  key={c.key}
                  scope="col"
                  style={c.width ? { width: c.width } : undefined}
                  aria-sort={active ? (sort.dir === 1 ? "ascending" : "descending") : c.sortValue ? "none" : undefined}
                  className={`px-4 sm:px-6 py-3 text-[13px] font-medium text-muted ${c.align === "right" ? "text-right" : ""} ${c.hideBelow ? HIDE[c.hideBelow] : ""}`}
                >
                  {c.sortValue ? (
                    <button type="button" onClick={() => toggleSort(c.key)} className={`inline-flex items-center gap-1 hover:text-ink ${active ? "text-ink" : ""}`}>
                      {c.header}
                      <span aria-hidden="true" className="text-[11px]">{active ? (sort.dir === 1 ? "↑" : "↓") : ""}</span>
                    </button>
                  ) : c.header ? (
                    c.header
                  ) : (
                    <span className="sr-only">{c.label}</span>
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {loading ? (
            Array.from({ length: skeletonRows }, (_, i) => (
              <tr key={i} className="border-b border-hairline-soft last:border-b-0">
                {columns.map((c) => (
                  <td key={c.key} className={`${pad} ${c.hideBelow ? HIDE[c.hideBelow] : ""}`}>
                    <div className="h-4 w-3/4 max-w-40 animate-pulse rounded bg-surface-card" />
                  </td>
                ))}
              </tr>
            ))
          ) : rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-4 sm:px-6 py-12 text-center text-sm text-muted">{emptyMessage}</td>
            </tr>
          ) : (
            rows.map((row, i) => (
              <tr
                key={getRowId(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={onRowClick ? (e) => onKey(e, row) : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                aria-label={onRowClick ? getRowLabel?.(row) : undefined}
                className={`border-b border-hairline-soft last:border-b-0 ${striped && i % 2 ? "bg-surface-soft/60" : ""} ${onRowClick ? "cursor-pointer hover:bg-surface-soft focus-visible:bg-surface-soft outline-none" : ""} ${rowClassName?.(row) ?? ""}`}
              >
                {columns.map((c) => (
                  <td key={c.key} className={`${pad} align-middle ${c.align === "right" ? "text-right" : ""} ${c.hideBelow ? HIDE[c.hideBelow] : ""}`}>{c.cell(row)}</td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
