/**
 * The colors of a contract season's marks, the same everywhere salaries show (the Salaries page and the player
 * page): whose option it is, a salary not fully guaranteed, and the free agency a contract ends in. The words
 * carry the meaning; the color only groups them.
 */
import type { YearMark } from "./model";

export type MarkKind = YearMark | "ufa" | "rfa";

/** A tinted chip or cell. */
export const MARK_TONE: Record<MarkKind, string> = {
  playerOption: "bg-violet-400/12 text-violet-400",
  teamOption: "bg-sky-400/12 text-sky-400",
  mutualOption: "bg-white/[0.08] text-white/75",
  nonGuaranteed: "bg-gold-400/12 text-gold-400",
  partiallyGuaranteed: "bg-gold-400/12 text-gold-400",
  ufa: "bg-mint-400/12 text-mint-400",
  rfa: "bg-rose-400/12 text-rose-400",
};

/** A solid swatch, for legends. */
export const MARK_SWATCH: Record<MarkKind, string> = {
  playerOption: "bg-violet-400",
  teamOption: "bg-sky-400",
  mutualOption: "bg-white/60",
  nonGuaranteed: "bg-gold-400",
  partiallyGuaranteed: "bg-gold-400",
  ufa: "bg-mint-400",
  rfa: "bg-rose-400",
};

/** A mark's text color alone. */
export const MARK_TEXT: Record<MarkKind, string> = {
  playerOption: "text-violet-400",
  teamOption: "text-sky-400",
  mutualOption: "text-white/75",
  nonGuaranteed: "text-gold-400",
  partiallyGuaranteed: "text-gold-400",
  ufa: "text-mint-400",
  rfa: "text-rose-400",
};
