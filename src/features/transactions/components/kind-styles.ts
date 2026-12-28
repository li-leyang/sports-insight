import type { Kind } from "../parse";

/** Each kind of move's tag colors, shared by the feed's tags and its filter. */
export const KIND_STYLES: Record<Kind, string> = {
  signing: "bg-mint-400/15 text-mint-400",
  release: "bg-rose-400/15 text-rose-400",
  trade: "bg-gold-400/15 text-gold-400",
  gLeague: "bg-sky-400/15 text-sky-400",
  injury: "bg-court-400/15 text-court-300",
  suspension: "bg-rose-400/10 text-rose-300",
  staff: "bg-violet-400/15 text-violet-400",
  other: "bg-white/[0.08] text-white/65",
};
