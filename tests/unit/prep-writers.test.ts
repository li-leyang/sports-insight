import type { AddressInfo, Server } from "node:net";
import Anthropic from "@anthropic-ai/sdk";
import { GoogleGenAI } from "@google/genai";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Research } from "@/features/prep/prompt";
import { writeWithClaude } from "@/features/prep/writers/claude";
import { nextPacificMidnight, retryAt, searchState, writeWithGemini } from "@/features/prep/writers/gemini";
import type { WriteRequest } from "@/features/prep/writers/types";
// A plain JavaScript helper, shared with the end-to-end tests.
import { startMock } from "../e2e/mock-ai.mjs";

/**
 * Both writers, with the real SDKs, against the stand-in APIs (tests/e2e/mock-ai.mjs): what they send, and
 * how they turn each provider's stream and errors into text, searches, sources and an outcome.
 */
let server: Server;
let base = "";

beforeAll(async () => {
  server = await startMock(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));
beforeEach(() => {
  searchState.unavailableUntil = 0;
});

const USER = [
  "- 独白目标时长：2:30。",
  "- 受访对象类型：主队跟队记者（Home Team Beat Reporter）",
  "ESPN 比赛页：https://www.espn.com/nba/game/_/gameId/401",
].join("\n");

function request(marker = "", models = ["gemini-helium", "gemini-3.5-flash-lite"]) {
  const events: { type: string; value?: unknown }[] = [];
  const modes: Research[] = [];
  let text = "";
  const req: WriteRequest = {
    prompt: (research) => {
      modes.push(research);
      return { system: `system ${research}`, user: `${USER}\n${marker}` };
    },
    models,
    signal: new AbortController().signal,
    sink: {
      model: (model, webSearch) => events.push({ type: "model", value: { model, webSearch } }),
      text: (delta) => {
        text += delta;
      },
      reset: () => {
        text = "";
        events.push({ type: "reset" });
      },
      search: (q) => events.push({ type: "search", value: q }),
      fetch: (u) => events.push({ type: "fetch", value: u }),
      known: (u) => events.push({ type: "known", value: u }),
      source: (u, title) => events.push({ type: "source", value: { url: u, title } }),
    },
  };
  return { req, events, modes, text: () => text };
}

const gemini = () => new GoogleGenAI({ apiKey: "test", httpOptions: { baseUrl: base, retryOptions: { attempts: 1 } } });

async function sent(contains: string) {
  return (await (await fetch(`${base}/requests?contains=${encodeURIComponent(contains)}`)).json()) as {
    url: string;
    body: Record<string, unknown>;
  };
}

describe("Gemini writer", () => {
  it("on the free tier, falls back from Google Search to writing from the site's data", async () => {
    const { req, events, modes, text } = request("free-tier-run");
    const result = await writeWithGemini(gemini(), req);
    expect(result.outcome).toEqual({ status: "done" });
    expect(result.webSearch).toBe(false);
    expect(result.model).toBe("gemini-helium");
    expect(modes).toEqual(["google", "none"]);
    expect(events.find((e) => e.type === "model")?.value).toEqual({ model: "gemini-helium", webSearch: false });
    expect(text()).toMatch(/^# 赛前深度研究简报/);
    // The thought summary isn't part of the prep.
    expect(text()).not.toContain("Planning the brief");
    // Without search it links only the site's game page.
    expect(text()).toContain("[ESPN](https://www.espn.com/nba/game/_/gameId/401)");
    const body = (await sent("free-tier-run")).body as { systemInstruction: unknown; tools?: unknown };
    expect(JSON.stringify(body.systemInstruction)).toContain("system none");
    expect(body.tools).toBeUndefined();
    // And the next run skips straight to writing without search.
    const again = request("second-run");
    await writeWithGemini(gemini(), again.req);
    expect(again.modes).toEqual(["none"]);
  });

  it("with Google Search, lists the grounding's pages as sources, at the addresses they redirect to", async () => {
    const { req, events, text } = request("E2E_SEARCH_OK");
    const result = await writeWithGemini(gemini(), req);
    expect(result).toMatchObject({ outcome: { status: "done" }, webSearch: true });
    expect(events.filter((e) => e.type === "search").map((e) => e.value)).toEqual([
      "e2e injury report tonight",
      "e2e starting lineup",
    ]);
    // Cited first by the text, so first in the list.
    expect(events.filter((e) => e.type === "source").map((e) => e.value)).toEqual([
      { url: "https://www.nba.com/news/e2e-injury-report", title: "nba.com" },
      { url: "https://www.espn.com/nba/story/_/id/1/e2e-pregame-preview", title: "espn.com" },
    ]);
    expect(text()).toContain("（ESPN）");
    const body = (await sent("E2E_SEARCH_OK")).body as { tools: unknown[] };
    expect(body.tools).toEqual([{ googleSearch: {} }]);
  });

  it("out of free quota on every model: fails without writing, with when to come back", async () => {
    const { req, text } = request("E2E_FREE_QUOTA");
    const result = await writeWithGemini(gemini(), req);
    expect(result.outcome).toMatchObject({ status: "failed", code: "provider_quota" });
    expect(text()).toBe("");
    // A daily quota: back at midnight in Los Angeles.
    const at = result.outcome.status === "failed" ? Date.parse(result.outcome.retryAt ?? "") : 0;
    expect(at).toBe(nextPacificMidnight(Date.now()).getTime());
  });

  it("busy: tries the next model, then says it is busy", async () => {
    const { req } = request("E2E_BUSY");
    expect((await writeWithGemini(gemini(), req)).outcome).toEqual({ status: "failed", code: "provider_busy" });
  });

  it("a model it doesn't know (the stand-in only refuses by marker) still writes", async () => {
    const { req } = request("other-model", ["gemini-x"]);
    expect((await writeWithGemini(gemini(), req)).model).toBe("gemini-x");
  });
});

describe("Gemini quota errors", () => {
  const error = (details: unknown[]) => `got status: 429 . ${JSON.stringify({ error: { code: 429, details } })}`;
  const now = Date.parse("2026-12-29T20:00:00Z");

  it("come back after the retry delay", () => {
    expect(retryAt(error([{ "@type": "RetryInfo", retryDelay: "36.2s" }]), now)).toBe("2026-12-29T20:00:37.000Z");
  });

  it("come back at midnight Pacific for a daily quota", () => {
    expect(
      retryAt(error([{ violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier" }] }]), now),
    ).toBe("2026-12-30T08:00:00.000Z");
  });

  it("come back in a minute otherwise", () => {
    expect(retryAt("not json", now)).toBe("2026-12-29T20:01:00.000Z");
  });
});

describe("Claude writer", () => {
  it("researches with web search and fetch, off the sites that forbid it, and cites what it read", async () => {
    const client = new Anthropic({ apiKey: "test", baseURL: base, maxRetries: 0 });
    const { req, events, modes, text } = request("claude-run", ["claude-opus-5-5"]);
    const result = await writeWithClaude(client, req);
    expect(result).toMatchObject({ outcome: { status: "done" }, model: "claude-opus-5-5", webSearch: true });
    expect(modes).toEqual(["claude"]);
    expect(text()).toContain("[ESPN](https://www.espn.com/nba/story/_/id/1/e2e-pregame-preview)");
    expect(events.filter((e) => e.type === "search").map((e) => e.value)).toEqual(["e2e injury report tonight"]);
    expect(events.filter((e) => e.type === "source").map((e) => (e.value as { url: string }).url)).toEqual([
      "https://www.nba.com/news/e2e-injury-report",
      "https://www.espn.com/nba/story/_/id/1/e2e-pregame-preview",
    ]);
    const { body, headers } = (await sent("claude-run")) as unknown as {
      body: { model: string; fallbacks: string; tools: { name: string; blocked_domains?: string[] }[] };
      headers: Record<string, string | null>;
    };
    expect(body.model).toBe("claude-opus-5-5");
    expect(body.fallbacks).toBe("default");
    expect(headers["anthropic-beta"]).toContain("server-side-fallback-2026-07-01");
    expect(body.tools.map((t) => t.name)).toEqual(["web_search", "web_fetch"]);
    expect(body.tools[0].blocked_domains).toEqual(["stats.nba.com", "spotrac.com"]);
  });
});
