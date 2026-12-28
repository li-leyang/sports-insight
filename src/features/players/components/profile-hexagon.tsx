"use client";

import { useState } from "react";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";

export interface HexagonAxis {
  /** "得分". */
  label: string;
  /** 1-99. */
  pct: number;
  /** The numbers behind it: "28.4 分". */
  detail: string;
}

const SIZE = { width: 360, height: 330 };
const CENTER = { x: 180, y: 168 };
const RADIUS = 108;
/** Rings at these percentiles; 50, the league median, is dashed and named in the legend. */
const RINGS = [25, 50, 75, 100];

/** The point at `pct` along the spoke of axis `i` of `n`, the first straight up. */
function point(i: number, n: number, pct: number) {
  const angle = -Math.PI / 2 + (2 * Math.PI * i) / n;
  const r = (RADIUS * pct) / 100;
  return { x: CENTER.x + r * Math.cos(angle), y: CENTER.y + r * Math.sin(angle) };
}
const path = (points: { x: number; y: number }[]) =>
  points.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join("") + "Z";

/**
 * A player's six percentiles as a hexagon over rings at 25, 50 (the median), 75 and 100. Each corner
 * is labeled with its axis and percentile; hovering or focusing one shows the numbers behind it. A table
 * of the same is there for screen readers.
 */
export function ProfileHexagon({
  axes,
  name,
  caption,
  median,
}: {
  axes: HexagonAxis[];
  /** The player's series, in the legend. */
  name: string;
  caption: string;
  /** What the dashed 50 ring is the median of: the league, or the position. */
  median: string;
}) {
  const { t } = useI18n();
  const pctLabel = (n: number) => t("player.profile.percentile", { n });
  const [active, setActive] = useState<number>();
  const n = axes.length;
  const shape = axes.map((a, i) => point(i, n, a.pct));
  const shown = active === undefined ? undefined : axes[active];
  const at = active === undefined ? undefined : shape[active];

  return (
    <div className="grid gap-3">
      <div className="relative mx-auto w-full max-w-[380px]">
        <svg
          viewBox={`0 0 ${SIZE.width} ${SIZE.height}`}
          className="w-full overflow-visible"
          role="img"
          aria-label={caption}
          onPointerLeave={() => setActive(undefined)}
        >
          {RINGS.map((ring) => (
            <path
              key={ring}
              d={path(axes.map((_, i) => point(i, n, ring)))}
              fill="none"
              className={cn("pointer-events-none", ring === 50 ? "stroke-white/35" : "stroke-white/10")}
              strokeWidth={ring === 50 ? 1.5 : 1}
              strokeDasharray={ring === 50 ? "4 4" : undefined}
            />
          ))}
          {axes.map((_, i) => {
            const end = point(i, n, 100);
            return (
              <line
                key={i}
                x1={CENTER.x}
                y1={CENTER.y}
                x2={end.x}
                y2={end.y}
                className="pointer-events-none stroke-white/10"
              />
            );
          })}
          <path
            d={path(shape)}
            className="pointer-events-none fill-chart/20 stroke-chart"
            strokeWidth={2}
            strokeLinejoin="round"
          />
          {axes.map((a, i) => {
            const label = point(i, n, 128);
            const anchor = Math.abs(label.x - CENTER.x) < 4 ? "middle" : label.x > CENTER.x ? "start" : "end";
            const above = label.y < CENTER.y - 10;
            return (
              <g
                key={a.label}
                tabIndex={0}
                role="button"
                aria-label={`${a.label}: ${pctLabel(a.pct)}, ${a.detail}`}
                onPointerEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(undefined)}
                className="cursor-default outline-none"
              >
                {/* A target bigger than the mark. */}
                <circle cx={shape[i].x} cy={shape[i].y} r={18} fill="transparent" />
                <circle
                  cx={shape[i].x}
                  cy={shape[i].y}
                  r={active === i ? 6 : 4.5}
                  className="fill-chart stroke-card"
                  strokeWidth={2}
                />
                <text
                  x={label.x}
                  y={above ? label.y - 6 : label.y}
                  textAnchor={anchor}
                  className={cn("text-[13px] font-medium", active === i ? "fill-white" : "fill-white/65")}
                >
                  {a.label}
                </text>
                <text
                  x={label.x}
                  y={(above ? label.y - 6 : label.y) + 19}
                  textAnchor={anchor}
                  className="fill-white text-[17px] font-bold tabular"
                >
                  {a.pct}
                </text>
              </g>
            );
          })}
        </svg>
        {shown && at && (
          <div
            role="tooltip"
            className="pointer-events-none absolute z-10 w-max max-w-56 rounded-xl bg-ink-800 px-3 py-2 text-sm shadow-[var(--shadow-glow)] ring-1 ring-white/10"
            style={{
              left: `${(at.x / SIZE.width) * 100}%`,
              top: `${(at.y / SIZE.height) * 100}%`,
              transform: `translate(-50%, ${at.y > CENTER.y ? "calc(-100% - 14px)" : "14px"})`,
            }}
          >
            <p className="font-semibold">
              {shown.label} · {pctLabel(shown.pct)}
            </p>
            <p className="text-white/60 tabular">{shown.detail}</p>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-xs text-white/60">
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="h-2.5 w-4 rounded-[3px] border-2 border-chart bg-chart/20" />
          {name}
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="w-4 border-t-[1.5px] border-dashed border-white/50" />
          {median}
        </span>
      </div>
      {/* Hidden in a box of its own: a table's rows don't take the clipping of sr-only on the table. */}
      <div className="sr-only">
        <table>
          <caption>{caption}</caption>
          <tbody>
            {axes.map((a) => (
              <tr key={a.label}>
                <th scope="row">{a.label}</th>
                <td>{pctLabel(a.pct)}</td>
                <td>{a.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
