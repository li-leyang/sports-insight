/**
 * Writes 今日要点's digest in the news job (digest.ts): one request when the top stories changed meaningfully, at
 * most one an hour, on the translations' models. Nothing without GEMINI_API_KEY; during a live window it waits,
 * as the translations do, so the post-game tool has the free quota.
 */
import "server-only";

import { liveBusyUntil } from "@/features/schedule/live";
import { siteZhNames } from "@/i18n/site-zh-names";
import { geminiClient } from "@/lib/gemini/client";
import { askJson } from "./ask-json";
import {
  DIGEST_SCHEMA,
  DIGEST_SYSTEM,
  type DigestEntry,
  type DigestState,
  digestPrompt,
  digestStories,
  isDigestDue,
  MIN_BULLETS,
  readDigest,
  readDigestState,
} from "./digest";
import type { NewsItem, Story } from "./model";
import { setState, type Writer } from "./store";
import { TRANSLATE_MODELS } from "./translate";
import { namesOf } from "./translate-job";

/** A story's texts, the headline's first, a few outlets' at most. */
function entryOf(s: Story & { itemRows: NewsItem[] }): DigestEntry {
  const head = s.itemRows.find((i) => i.id === s.headlineId);
  const items = [...(head ? [head] : []), ...s.itemRows.filter((i) => i !== head)].slice(0, 4);
  return {
    storyId: s.id,
    headlineId: s.headlineId,
    texts: items.map((i) => ({ title: i.title, summary: i.summary, zhTitle: i.zh?.title, zhSummary: i.zh?.summary })),
    names: namesOf(s),
  };
}

/** Writes the digest when due; returns how many bullets it stored. Never throws (logged). */
export async function writeDigest(
  w: Writer,
  stories: (Story & { itemRows: NewsItem[] })[],
  stateValue: unknown,
  now: Date,
): Promise<{ bullets: number; skipped?: string }> {
  try {
    const state = readDigestState(stateValue);
    const top = digestStories(stories, now.getTime());
    const from = top.map((s) => ({ storyId: s.id, headlineId: s.headlineId }));
    if (!isDigestDue(from, state, now.getTime())) return { bullets: 0, skipped: "not due" };
    const ai = geminiClient();
    if (!ai) return { bullets: 0, skipped: "no key" };
    const busy = await liveBusyUntil(w).catch((error: unknown) => {
      console.error("Brief: reading the live window failed", error);
      return undefined;
    });
    if (busy) {
      console.log(`Brief: the digest waits for the live window to end at ${busy}`);
      return { bullets: 0, skipped: "live window" };
    }
    const entries = top.map(entryOf);
    let next: DigestState = { ...state, lastCallAt: now.toISOString(), retryAt: undefined };
    try {
      const answer = await askJson(ai, {
        models: TRANSLATE_MODELS,
        system: DIGEST_SYSTEM,
        prompt: digestPrompt(entries),
        schema: DIGEST_SCHEMA,
      });
      if ("retryAt" in answer) {
        next = { ...next, retryAt: answer.retryAt };
        return { bullets: 0, skipped: `out of quota until ${answer.retryAt}` };
      }
      if ("busy" in answer) return { bullets: 0, skipped: "busy" };
      // The site's names for any the model left in English, before the checks.
      const bullets = readDigest(answer.raw, entries, (zh, i) => siteZhNames(zh, top[i]));
      // Too few good bullets: the old digest stays, and the next try waits its turn.
      if (bullets.length < MIN_BULLETS) {
        console.error(`Brief: the digest had ${bullets.length} good bullets, kept the old one`);
        return { bullets: 0, skipped: "bad answer" };
      }
      next = { ...next, digest: { at: now.toISOString(), model: answer.model, bullets, from } };
      return { bullets: bullets.length };
    } finally {
      await setState(w, "news-digest", next);
    }
  } catch (error) {
    console.error("Brief: writing the digest failed", error);
    return { bullets: 0, skipped: "failed" };
  }
}
