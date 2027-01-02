/**
 * A prep's web check as it is saved (pregame_preps.verification) and shown: each factual claim the check found
 * in the prep, how it was checked (the site's data, or Google Search) and what came of it. Shared by the server
 * and the browser; `readVerification` reads a saved one back, whatever an older version wrote.
 */
import { z } from "zod";

/** Bumped when the check changes enough that an earlier result shouldn't be reused for the same prep. */
export const CHECK_VERSION = 1;

export const SECTIONS = ["brief", "monologue", "questions"] as const;
export type Section = (typeof SECTIONS)[number];

/** 已核实 / 未核实 / 与资料冲突. */
const CLAIM_STATUSES = ["verified", "unverified", "conflict"] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

/** Why the Google Search step didn't run (the claims are then checked against the site's data only). */
const OFFLINE_REASONS = ["limit", "quota", "busy", "error", "off", "time"] as const;
export type OfflineReason = (typeof OFFLINE_REASONS)[number];

const source = z.object({ url: z.string(), title: z.string().optional() });

const claim = z.object({
  id: z.string(),
  /** Shown as "#3", in the order the claims come in the prep. */
  n: z.number(),
  section: z.enum(SECTIONS),
  /** The claim's words in the prep, as they are now (after a correction). */
  quote: z.string(),
  status: z.enum(CLAIM_STATUSES),
  /** What checked it: the site's data, Google Search, or nothing (the search didn't run, or it was over the cap). */
  by: z.enum(["data", "web", "none"]),
  /** Which of the site's numbers it was held against. */
  basis: z.string().optional(),
  /** The prep's words before they were corrected from the site's data. */
  original: z.string().optional(),
});

const webLine = z.object({
  id: z.string(),
  status: z.enum(CLAIM_STATUSES),
  /** The line of Google-grounded text for this claim, as the model wrote it (shown unchanged). */
  text: z.string(),
  sources: z.array(source),
});

const verification = z.object({
  version: z.number(),
  state: z.enum(["running", "done", "offline", "failed"]),
  offline: z.enum(OFFLINE_REASONS).optional(),
  /** For `failed`: why ("busy", "quota", "error"). */
  error: z.string().optional(),
  /** When the search frees up again, when it was turned away (ISO). */
  retryAt: z.string().optional(),
  startedAt: z.string(),
  checkedAt: z.string().optional(),
  /** What was checked: the prep's text, the site's data and the check's setup, hashed. Same hash, same answer. */
  inputHash: z.string().optional(),
  /** The Google Search step's input (its claims and model), hashed: the same claims reuse its answer. */
  searchHash: z.string().optional(),
  checkModel: z.string().optional(),
  claims: z.array(claim),
  /** The site's own page for the numbers (ESPN's game page), and when they were read. */
  data: z.object({ url: z.string(), at: z.string() }).optional(),
  /** The Google Search step: its grounded answer, line by line, the searches and Google's Search Suggestions. */
  web: z
    .object({
      model: z.string(),
      lines: z.array(webLine),
      queries: z.array(z.string()),
      suggestionsHtml: z.string().optional(),
    })
    .optional(),
});

export type CheckedClaim = z.infer<typeof claim>;
export type WebLine = z.infer<typeof webLine>;
export type Verification = z.infer<typeof verification>;

/** A saved check, or undefined when there is none or it can't be read. */
export function readVerification(value: unknown): Verification | undefined {
  const parsed = verification.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

/** How many claims of each status, overall or in one section. */
export function tally(claims: CheckedClaim[], section?: Section): Record<ClaimStatus, number> {
  const out: Record<ClaimStatus, number> = { verified: 0, unverified: 0, conflict: 0 };
  for (const c of claims) if (!section || c.section === section) out[c.status]++;
  return out;
}
