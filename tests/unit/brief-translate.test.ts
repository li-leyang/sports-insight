import { describe, expect, it } from "vitest";
import type { NewsItem, Story } from "@/features/brief/model";
import {
  BATCH_SIZE,
  BATCHES_PER_RUN,
  batchesOf,
  CALL_GAP_MS,
  isDue,
  MAX_TRIES,
  nextState,
  pendingItems,
  readTranslateState,
  readTranslations,
  shortName,
  translatePrompt,
  type BatchEntry,
  type NameEntry,
} from "@/features/brief/translate";

const NOW = Date.UTC(2026, 11, 30, 9);
const ago = (hours: number) => new Date(NOW - hours * 3_600_000).toISOString();

const item = (id: string, over: Partial<NewsItem> = {}): NewsItem => ({
  id,
  source: "espn",
  kind: "news",
  topic: "other",
  title: `Headline ${id}`,
  publishedAt: ago(1),
  players: [],
  teams: [],
  ...over,
});

const story = (head: NewsItem, over: Partial<Story> = {}): Story & { itemRows: NewsItem[] } => ({
  id: head.id,
  topic: "injury",
  status: "official",
  headlineId: head.id,
  players: [],
  teams: [],
  firstAt: ago(2),
  lastAt: ago(1),
  outlets: 2,
  score: 10,
  heat: {},
  items: [head.id],
  itemRows: [head],
  ...over,
});

const curry: NameEntry = { en: "Stephen Curry", zh: "斯蒂芬·库里", enShort: "Curry", zhShort: "库里" };
const warriors: NameEntry = { en: "Warriors", zh: "勇士", enShort: "Warriors", zhShort: "勇士" };

describe("pendingItems", () => {
  it("takes the headline items without a translation, the page's first stories first", () => {
    const low = story(item("low"), { score: 5 });
    const high = story(item("high"), { score: 20 });
    const done = story(item("done", { zh: { title: "已译", model: "m" } }), { score: 30 });
    expect(pendingItems([low, high, done], NOW, { tries: {} }).map((i) => i.id)).toEqual(["high", "low"]);
  });

  it("skips what the page already shows in Chinese, stories it no longer shows and items that failed twice", () => {
    const injury = story(item("injury:1", { kind: "injury" }));
    const txn = story(item("txn:1", { kind: "transaction" }));
    const old = story(item("old"), { lastAt: ago(49) });
    const failing = story(item("failing"));
    const once = story(item("once"));
    const pending = pendingItems([injury, txn, old, failing, once], NOW, {
      tries: { failing: MAX_TRIES, once: 1 },
    });
    expect(pending.map((i) => i.id)).toEqual(["once"]);
  });

  it("only translates the headline, not every outlet's item", () => {
    const head = item("head");
    const other = item("other");
    const s = { ...story(head), items: ["head", "other"], itemRows: [head, other] };
    expect(pendingItems([s], NOW, { tries: {} }).map((i) => i.id)).toEqual(["head"]);
  });
});

describe("isDue and batchesOf", () => {
  it("asks at most every half hour, at once for a full batch, never while out of quota", () => {
    const recent = { tries: {}, lastCallAt: new Date(NOW - CALL_GAP_MS / 2).toISOString() };
    expect(isDue(0, { tries: {} }, NOW)).toBe(false);
    expect(isDue(3, { tries: {} }, NOW)).toBe(true);
    expect(isDue(3, recent, NOW)).toBe(false);
    expect(isDue(3, { ...recent, lastCallAt: new Date(NOW - CALL_GAP_MS).toISOString() }, NOW)).toBe(true);
    expect(isDue(BATCH_SIZE, recent, NOW)).toBe(true);
    expect(isDue(BATCH_SIZE, { tries: {}, retryAt: new Date(NOW + 60_000).toISOString() }, NOW)).toBe(false);
  });

  it("puts many items in a request, and caps the requests a run", () => {
    const ids = Array.from({ length: 95 }, (_, i) => i);
    const batches = batchesOf(ids);
    expect(batches).toHaveLength(BATCHES_PER_RUN);
    expect(batches.every((b) => b.length === BATCH_SIZE)).toBe(true);
    expect(batches.flat()).toEqual(ids.slice(0, BATCH_SIZE * BATCHES_PER_RUN));
    expect(batchesOf([1, 2, 3])).toEqual([[1, 2, 3]]);
  });
});

describe("translatePrompt", () => {
  it("gives the site's names once for the batch, and every item a short key with its dek", () => {
    const batch: BatchEntry[] = [
      {
        item: { id: "a", title: "Warriors' Stephen Curry to have MRI", summary: "Curry hurt his knee." },
        names: [curry, warriors],
      },
      { item: { id: "b", title: "Curry day-to-day" }, names: [curry] },
    ];
    const prompt = translatePrompt(batch);
    expect(prompt.match(/Stephen Curry = 斯蒂芬·库里 \(alone: Curry = 库里\)/g)).toHaveLength(1);
    expect(prompt).toContain("- Warriors = 勇士\n");
    expect(prompt).toContain('"key": "1"');
    expect(prompt).toContain('"dek": "Curry hurt his knee."');
    expect(prompt).toContain('"key": "2"');
    expect(prompt).not.toContain('"id"');
  });
});

describe("readTranslations", () => {
  const batch: BatchEntry[] = [
    { item: { id: "a", title: "Warriors' Stephen Curry to have MRI on knee" }, names: [curry, warriors] },
    { item: { id: "b", title: "Board of governors meets in New York" }, names: [] },
    { item: { id: "c", title: "Curry listed day-to-day" }, names: [curry] },
  ];

  it("keeps good translations by item, a summary only when there is one", () => {
    const { ok, bad } = readTranslations(
      {
        items: [
          { key: "1", title: "勇士库里将接受膝盖核磁共振检查", summary: "库里在比赛中扭伤膝盖。" },
          { key: "2", title: "联盟理事会在纽约召开会议", summary: "" },
          { key: "3", title: "斯蒂芬·库里出战成疑", summary: "" },
        ],
      },
      batch,
    );
    expect(bad).toEqual([]);
    expect(ok.get("a")).toEqual({ title: "勇士库里将接受膝盖核磁共振检查", summary: "库里在比赛中扭伤膝盖。" });
    expect(ok.get("b")).toEqual({ title: "联盟理事会在纽约召开会议" });
    expect(ok.get("c")?.title).toBe("斯蒂芬·库里出战成疑");
  });

  it("refuses a name the site doesn't use, English left as is, and missing answers", () => {
    const { ok, bad } = readTranslations(
      {
        items: [
          { key: "1", title: "勇士柯瑞将接受膝盖核磁共振检查", summary: "" },
          { key: "2", title: "Board of governors meets", summary: "" },
        ],
      },
      batch,
    );
    expect([...ok.keys()]).toEqual([]);
    expect(bad).toEqual(["a", "b", "c"]);
  });

  it("puts in the site's names for those left in English before checking", () => {
    const { ok, bad } = readTranslations(
      { items: [{ key: "1", title: "Warriors Stephen Curry 将接受膝盖核磁共振检查", summary: "Curry 扭伤膝盖。" }] },
      batch.slice(0, 1),
      (zh, i) => {
        expect(i).toBe(0);
        return zh.replace("Warriors Stephen Curry ", "勇士斯蒂芬·库里").replace("Curry ", "库里");
      },
    );
    expect(bad).toEqual([]);
    expect(ok.get("a")).toEqual({ title: "勇士斯蒂芬·库里将接受膝盖核磁共振检查", summary: "库里扭伤膝盖。" });
  });

  it("counts an answer that isn't the JSON asked for against every item", () => {
    expect(readTranslations(undefined, batch).bad).toEqual(["a", "b", "c"]);
    expect(readTranslations({ items: "no" }, batch).bad).toEqual(["a", "b", "c"]);
  });
});

describe("the job's state", () => {
  it("remembers when it asked, counts failures, and forgets items no longer waiting", () => {
    const state = nextState(
      { tries: { gone: 1, again: 1 }, lastCallAt: ago(2) },
      { asked: ago(0), bad: ["again", "new"], pending: ["again", "new", "fine"] },
    );
    expect(state).toEqual({ lastCallAt: ago(0), retryAt: undefined, tries: { again: 2, new: 1 } });
  });

  it("reads a stored state, whatever was stored", () => {
    expect(readTranslateState(undefined)).toEqual({ tries: {} });
    expect(readTranslateState({ lastCallAt: "nope", tries: { a: 1, b: "x" } })).toEqual({
      lastCallAt: undefined,
      retryAt: undefined,
      tries: { a: 1 },
    });
  });
});

describe("shortName", () => {
  it("is a player's last name, without Jr., and the Chinese after the dot", () => {
    expect(shortName("Stephen Curry", "斯蒂芬·库里")).toEqual({ enShort: "Curry", zhShort: "库里" });
    expect(shortName("Jaren Jackson Jr.", "小贾伦·杰克逊")).toEqual({ enShort: "Jackson", zhShort: "杰克逊" });
    expect(shortName("Nene", "内内")).toEqual({ enShort: "Nene", zhShort: "内内" });
  });
});
