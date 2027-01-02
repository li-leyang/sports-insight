import { CircleAlert, CircleCheck, CircleHelp } from "lucide-react";
import type { ClaimStatus } from "../verify/types";

/** How each fact-check status looks: mint for verified, gold for unverified, rose for a conflict. */
export const STATUS_STYLE: Record<ClaimStatus, { text: string; bg: string; ring: string; Icon: typeof CircleCheck }> = {
  verified: { text: "text-mint-400", bg: "bg-mint-400/12", ring: "decoration-mint-400/70", Icon: CircleCheck },
  unverified: { text: "text-gold-400", bg: "bg-gold-400/12", ring: "decoration-gold-400/70", Icon: CircleHelp },
  conflict: { text: "text-rose-400", bg: "bg-rose-400/12", ring: "decoration-rose-400/80", Icon: CircleAlert },
};
