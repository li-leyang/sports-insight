import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { StatLine } from "@/lib/nba/types";

export interface StatColumn {
  key: keyof StatLine;
  label: string;
  /** Bold, larger value, e.g. points. */
  strong?: boolean;
  /** Hidden on phones to keep the table within the screen. */
  wide?: boolean;
}

export interface StatTableRow {
  key: string;
  label: ReactNode;
  stats: StatLine;
  /** Draws attention, e.g. the next opponent. */
  highlight?: boolean;
  /** Bold text, e.g. a combined total row. */
  bold?: boolean;
}

/**
 * Compact stats table. Phones show the core columns; wider screens show them all.
 * With `collapseAfter`, extra rows stay hidden behind a "show all" toggle that works without JavaScript.
 */
export function StatTable({
  columns,
  rows,
  collapseAfter,
  showAllLabel,
  labelWidth,
}: {
  columns: StatColumn[];
  rows: StatTableRow[];
  collapseAfter?: number;
  showAllLabel?: string;
  /** Fixed label column width (Tailwind classes). Tables sharing it line up column by column. */
  labelWidth?: string;
}) {
  const collapsible = collapseAfter !== undefined && rows.length > collapseAfter;
  return (
    <div className="group">
      <div className="-mx-2 scrollbar-none overflow-x-auto">
        <table className={cn("w-full text-sm", labelWidth && "table-fixed")}>
          <thead className="text-xs text-white/40">
            <tr>
              <th className={cn("px-2 py-1", labelWidth)} />
              {columns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className={cn("px-2 py-1 text-right font-medium whitespace-nowrap", c.wide && "hidden sm:table-cell")}
                >
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr
                key={row.key}
                className={cn(
                  "border-t border-white/5",
                  row.highlight && "bg-court-500/10",
                  row.bold && "font-semibold",
                  collapsible && i >= collapseAfter && "hidden group-has-[:checked]:table-row",
                )}
              >
                <th scope="row" className="truncate px-2 py-2.5 text-left font-normal">
                  {row.label}
                </th>
                {columns.map((c) => (
                  <td
                    key={c.key}
                    className={cn(
                      "px-2 py-2.5 text-right whitespace-nowrap tabular",
                      c.strong ? "text-base font-bold" : "text-white/80",
                      c.wide && "hidden sm:table-cell",
                    )}
                  >
                    {row.stats[c.key] ?? "-"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {collapsible && (
        <label className="mt-3 flex h-10 cursor-pointer items-center justify-center rounded-full bg-white/[0.06] text-sm font-semibold text-white/70 select-none group-has-[:checked]:hidden hover:bg-white/10 hover:text-white">
          <input type="checkbox" className="sr-only" />
          {showAllLabel}
        </label>
      )}
    </div>
  );
}
