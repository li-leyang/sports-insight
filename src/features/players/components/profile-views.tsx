"use client";

import { useState } from "react";
import { joinSentences } from "@/i18n/format";
import { cn } from "@/lib/cn";
import { type HexagonAxis, ProfileHexagon } from "./profile-hexagon";

/** One comparison, ready to show: everything localized on the server. */
export interface ProfileViewData {
  key: "position" | "league";
  /** "同位置". */
  label: string;
  axes: HexagonAxis[];
  /** Strengths and weak spot, or "". */
  summary: string;
  /** The dashed ring's name in the legend. */
  median: string;
  note: string;
}

/**
 * The hexagon against the player's position or the whole league, with a switch between them when both are
 * there. The first view is shown first.
 */
export function ProfileViews({
  views,
  name,
  caption,
  compareLabel,
  footnote,
}: {
  views: ProfileViewData[];
  name: string;
  caption: string;
  compareLabel: string;
  footnote: string;
}) {
  const [key, setKey] = useState(views[0]?.key);
  const shown = views.find((v) => v.key === key) ?? views[0];
  if (!shown) return null;
  return (
    <div className="mt-3 grid gap-4">
      {shown.summary && <p className="text-sm text-white/60">{shown.summary}</p>}
      {views.length > 1 && (
        <div role="group" aria-label={compareLabel} className="flex items-center gap-2">
          <span className="text-xs text-white/45">{compareLabel}</span>
          <div className="inline-flex rounded-full bg-white/[0.06] p-1">
            {views.map((v) => (
              <button
                key={v.key}
                type="button"
                aria-pressed={v.key === shown.key}
                onClick={() => setKey(v.key)}
                className={cn(
                  "h-7 rounded-full px-3 text-xs font-semibold transition",
                  v.key === shown.key ? "bg-white text-ink-950" : "text-white/65 hover:text-white",
                )}
              >
                {v.label}
              </button>
            ))}
          </div>
        </div>
      )}
      <ProfileHexagon axes={shown.axes} name={name} caption={caption} median={shown.median} />
      <p className="text-xs leading-relaxed text-white/40">{joinSentences([shown.note, footnote])}</p>
    </div>
  );
}
