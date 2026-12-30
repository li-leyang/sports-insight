import { createClient } from "@supabase/supabase-js";

/**
 * The Today brief's rows, written the way the ingest writes them (through the token-checked functions of the
 * local Supabase), for the brief's tests and the prep's recent moves. The same rows every time: tests running
 * side by side may each seed them.
 */

// The writer seeded by supabase/seed.sql, on the local Supabase only.
const TOKEN = process.env.E2E_BRIEF_WRITE_TOKEN ?? "local-brief-token";
const HOUR = 3_600_000;

export async function seedBrief() {
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false },
  });
  const now = Date.now();
  const ago = (hours: number) => new Date(now - hours * HOUR).toISOString();
  const call = async (fn: string, args: Record<string, unknown>) => {
    const { data, error } = await db.rpc(fn, { token: TOKEN, ...args });
    if (error) throw new Error(`${fn}: ${JSON.stringify(error)}`);
    return data;
  };
  const changeAt = ago(0.5);
  const item = (over: Record<string, unknown>) => ({
    kind: "news",
    summary: null,
    byline: null,
    reporter: null,
    paywalled: false,
    game_id: null,
    body: null,
    ...over,
  });
  await call("add_news_items", {
    items: [
      item({
        id: "e2e:athletic:derozan",
        source: "athletic",
        topic: "release",
        title: "DeMar DeRozan, Nuggets agree to part ways after less than half a season together: Sources",
        url: "https://www.nytimes.com/athletic/7894516/2026/12/28/demar-derozan-released-denver-nuggets-nba/",
        published_at: ago(3),
        reporter: "Shams Charania",
        paywalled: true,
        players: ["3978"],
        teams: ["7"],
      }),
      item({
        id: "e2e:hr:derozan",
        source: "hoopsrumors",
        topic: "release",
        title: "Nuggets Waive DeMar DeRozan",
        url: "https://www.hoopsrumors.com/2026/12/nuggets-waive-demar-derozan.html",
        published_at: ago(2.5),
        players: ["3978"],
        teams: ["7"],
      }),
      item({
        id: "txn:e2e:derozan",
        source: "espn-transactions",
        kind: "transaction",
        topic: "release",
        title: "Waived G DeMar DeRozan.",
        url: "https://www.espn.com/nba/transactions",
        published_at: ago(2),
        players: ["3978"],
        teams: ["7"],
        body: JSON.stringify([{ date: ago(2).slice(0, 10), teamId: "7", note: "Waived G DeMar DeRozan." }]),
      }),
      item({
        id: "e2e:hr:kuminga",
        source: "hoopsrumors",
        topic: "trade",
        title: "Warriors, Hawks Discussing Jonathan Kuminga Trade",
        url: "https://www.hoopsrumors.com/2026/12/warriors-hawks-discussing-jonathan-kuminga-trade.html",
        published_at: ago(1),
        reporter: "Marc Stein",
        players: ["4433247"],
        teams: ["9", "1"],
      }),
      // A trade Shams broke four hours ago, not yet on ESPN's transactions: it leads the brief, labeled his.
      item({
        id: "e2e:hr:markkanen",
        source: "hoopsrumors",
        topic: "trade",
        title: "Jazz To Trade Lauri Markkanen To Lakers",
        summary:
          "The Jazz are trading Lauri Markkanen to the Lakers for Austin Reaves and a 2031 first-round pick, reports Shams Charania of ESPN (Twitter link). E2E-TRADE-TEXT: the pick is top-four protected.",
        url: "https://www.hoopsrumors.com/2026/12/jazz-to-trade-lauri-markkanen-to-lakers.html",
        published_at: ago(4),
        reporter: "Shams Charania",
        players: ["4066336", "4066457"],
        teams: ["26", "13"],
      }),
      item({
        id: "e2e:espn:markkanen",
        source: "espn",
        topic: "trade",
        title: "Sources: Lakers land Lauri Markkanen from Jazz for Austin Reaves",
        url: "https://www.espn.com/nba/story/_/id/50999999/lakers-land-lauri-markkanen",
        published_at: ago(3.5),
        byline: "Shams Charania",
        reporter: "Shams Charania",
        players: ["4066336", "4066457"],
        teams: ["13", "26"],
        body: "The Utah Jazz are trading Lauri Markkanen to the Los Angeles Lakers, sources told ESPN's Shams Charania.\n\nE2E-ESPN-BODY: Utah gets Austin Reaves and a 2031 first-round pick.",
      }),
      item({
        id: "e2e:espn:curry",
        source: "espn",
        topic: "injury",
        title: "Warriors' Stephen Curry to have MRI on hyperextended knee",
        url: "https://www.espn.com/nba/story/_/id/50905088/warriors-stephen-curry-mri",
        published_at: ago(0.7),
        players: ["3975"],
        teams: ["9"],
      }),
      item({
        id: `injury:3975:${changeAt}`,
        source: "espn-injuries",
        kind: "injury",
        topic: "injury",
        title: "Stephen Curry (Knee): Not listed -> Day-To-Day",
        url: "https://www.espn.com/nba/player/_/id/3975",
        published_at: changeAt,
        players: ["3975"],
        teams: ["9"],
      }),
    ],
  });
  const story = (over: Record<string, unknown>) => ({
    status: "official",
    game_id: null,
    first_reporter: null,
    heat: {},
    ...over,
  });
  await call("replace_stories", {
    since: ago(72),
    stories: [
      story({
        id: "e2e:athletic:derozan",
        topic: "release",
        headline_id: "e2e:athletic:derozan",
        players: ["3978"],
        teams: ["7"],
        first_at: ago(3),
        last_at: ago(2),
        first_reporter: "Shams Charania",
        outlets: 3,
        score: 30,
        items: ["e2e:athletic:derozan", "e2e:hr:derozan", "txn:e2e:derozan"],
      }),
      story({
        id: "e2e:hr:markkanen",
        topic: "trade",
        status: "report",
        headline_id: "e2e:espn:markkanen",
        players: ["4066336", "4066457"],
        teams: ["26", "13"],
        first_at: ago(4),
        last_at: ago(3.5),
        first_reporter: "Shams Charania",
        outlets: 2,
        // Below the others: only being Shams's fresh trade puts it on top.
        score: 18,
        items: ["e2e:hr:markkanen", "e2e:espn:markkanen"],
      }),
      story({
        id: "e2e:hr:kuminga",
        topic: "trade",
        status: "report",
        headline_id: "e2e:hr:kuminga",
        players: ["4433247"],
        teams: ["9", "1"],
        first_at: ago(1),
        last_at: ago(1),
        first_reporter: "Marc Stein",
        outlets: 1,
        score: 25,
        items: ["e2e:hr:kuminga"],
      }),
      story({
        id: "e2e:espn:curry",
        topic: "injury",
        headline_id: "e2e:espn:curry",
        players: ["3975"],
        teams: ["9"],
        first_at: ago(0.7),
        last_at: changeAt,
        outlets: 2,
        score: 28,
        items: ["e2e:espn:curry", `injury:3975:${changeAt}`],
      }),
    ],
  });
  await call("save_injuries", {
    snapshot: [
      { player_id: "3975", team_id: "9", name: "Stephen Curry", status: "Day-To-Day", injury: "Knee" },
      { player_id: "4433247", team_id: "9", name: "Jonathan Kuminga", status: "Out", injury: "Shoulder" },
    ],
    changes: [
      {
        player_id: "3975",
        team_id: "9",
        name: "Stephen Curry",
        from_status: null,
        to_status: "Day-To-Day",
        injury: "Knee",
        changed_at: changeAt,
      },
    ],
  });
  const line = (pts: number, won: boolean) => ({
    pts,
    reb: 6,
    ast: 9,
    stl: 1,
    blk: 0,
    fgm: 15,
    fga: 26,
    tpm: 5,
    tpa: 11,
    ftm: 10,
    fta: 12,
    tov: 3,
    min: 37,
    score: won ? [121, 115] : [115, 121],
    won,
  });
  await call("save_performances", {
    perfs: [
      {
        game_id: "401999001",
        player_id: "3945274",
        team_id: "13",
        opponent_id: "2",
        played_at: ago(20),
        line: line(45, true),
        game_score: 34.1,
        flags: ["40pts"],
      },
      {
        game_id: "401999001",
        player_id: "4065648",
        team_id: "2",
        opponent_id: "13",
        played_at: ago(20),
        line: line(31, false),
        game_score: 22.4,
        flags: [],
      },
    ],
  });
  await call("add_media_episodes", {
    episodes: [
      {
        id: "e2e:zach-lowe:1",
        source: "zach-lowe",
        kind: "podcast",
        title: "E2E: Knicks Extend KAT, and the Unsung Heroes of the Season",
        url: "https://example.com/e2e/zach-lowe-1.mp3",
        published_at: ago(5),
        duration_seconds: 5354,
        players: [],
        teams: ["18"],
      },
    ],
  });
  await seedTakes(call, ago);
  // The short take the news job has Gemini write for a fresh big trade (src/features/brief/trade-card.ts).
  const take = (summary: string, reasons: [string, string], risk: string) => ({
    summary,
    grades: [
      { team: "13", grade: "B+", reason: reasons[0] },
      { team: "26", grade: "B", reason: reasons[1] },
    ],
    risk,
  });
  await call("set_brief_state", {
    key: "trade-cards",
    value: {
      cards: [
        {
          storyId: "e2e:hr:markkanen",
          model: "gemini-helium",
          at: ago(3.4),
          zh: take(
            "据 Shams Charania 报道，湖人送出里夫斯和 2031 年首轮签，从爵士换来马尔卡宁。",
            ["湖人补上锋线投射，和东契奇搭配更顺。", "爵士拿到年轻后卫和首轮签，重建更有底子。"],
            "马尔卡宁的合同还有两年，湖人的薪资空间会更紧。",
          ),
          en: take(
            "Per Shams Charania, the Lakers send Austin Reaves and a 2031 first to Utah for Lauri Markkanen.",
            [
              "The Lakers add frontcourt shooting next to Doncic.",
              "Utah gets a young guard and a first for the rebuild.",
            ],
            "Markkanen's deal runs two more years, tightening the Lakers' books.",
          ),
        },
      ],
      failed: {},
    },
  });
  await call("set_brief_state", {
    key: "x-trends",
    value: {
      fetchedAt: ago(0.1),
      items: [{ title: "Steph", url: "https://x.com/search?q=Steph", rank: 3, players: ["3975"], teams: ["9"] }],
    },
  });
  // Just brought up to date, so opening Today doesn't refresh it (tests that want that move the clock).
  await call("claim_brief_run", { job: "news", min_gap_seconds: 0, stale_seconds: 0 });
  await call("finish_brief_run", { job: "news", ok: true, detail: {} });
}

/**
 * Two digested episodes, as the takes job writes them (scripts/digest-takes.mts): First Take with Stephen A. Smith
 * and a guest the audio didn't name, and The Hoop Collective with Brian Windhorst. From real digests, shortened.
 */
async function seedTakes(
  call: (fn: string, args: Record<string, unknown>) => Promise<unknown>,
  ago: (hours: number) => string,
) {
  await call("add_media_episodes", {
    episodes: [
      {
        id: "e2e:first-take:1",
        source: "first-take",
        kind: "podcast",
        title: "E2E: What have you seen from LeBron with the 76ers so far?",
        url: "https://example.com/e2e/first-take-1.mp3",
        published_at: ago(6),
        duration_seconds: 2800,
        players: ["1966"],
        teams: ["20"],
      },
      {
        id: "e2e:hoop-collective:1",
        source: "hoop-collective",
        kind: "podcast",
        title: "E2E: KAT Extension Huge For Knicks",
        url: "https://example.com/e2e/hoop-collective-1.mp3?updated=1",
        published_at: ago(9),
        duration_seconds: 3899,
        players: ["3136195"],
        teams: ["18"],
      },
    ],
  });
  const take = (over: Record<string, unknown>) => ({
    players: [],
    teams: [],
    names: [],
    strong: false,
    check: "quote",
    ...over,
  });
  await call("save_episode_takes", {
    episode_id: "e2e:first-take:1",
    model: "gemini-helium",
    players: ["1966", "3059318"],
    teams: ["20"],
    takes: [
      take({
        speaker: "Stephen A. Smith",
        players: ["1966"],
        teams: ["20"],
        names: ["LeBron James", "Philadelphia 76ers"],
        zh: "Stephen A. Smith 称 LeBron James 为“长青史上最佳”，指出从未有人在如此漫长的职业生涯中保持如此巅峰状态。",
        en: "Stephen A. Smith calls LeBron James the GOAT of longevity: no one has been this great for this long.",
        quote: "There is no one who has been this great for this long.",
        at: 1115,
      }),
      take({
        speaker: "Stephen A. Smith",
        players: ["3059318"],
        teams: ["20"],
        names: ["Joel Embiid", "Philadelphia 76ers"],
        zh: "Stephen A. Smith 担心 76ers 的阵容深度，但预测只要 Joel Embiid 恢复七成状态，76ers 就能夺冠。",
        en: "Stephen A. Smith worries about the 76ers' depth but predicts a title if Joel Embiid gets back to 70 percent.",
        at: 1185,
        strong: true,
        check: "subject",
      }),
      take({
        zh: "嘉宾认为 76ers 拥有联盟最佳首发五人组。",
        en: "A guest says the 76ers have the best starting five in the league.",
        teams: ["20"],
        names: ["Philadelphia 76ers"],
        at: 1076,
      }),
    ],
  });
  await call("save_episode_takes", {
    episode_id: "e2e:hoop-collective:1",
    model: "gemini-helium",
    players: ["3136195"],
    teams: ["18"],
    takes: [
      take({
        speaker: "Brian Windhorst",
        players: ["3136195"],
        teams: ["18"],
        names: ["Karl-Anthony Towns", "New York Knicks"],
        zh: "Brian Windhorst 认为 Knicks 必须接受 Karl-Anthony Towns 的续约，因为 Towns 的身价只升不降。",
        en: "Brian Windhorst argues the Knicks had to accept Karl-Anthony Towns' extension because his value only rose.",
        quote: "With all due respect, the Knicks had to accept this deal.",
        at: 218,
      }),
    ],
  });
  await call("claim_brief_run", { job: "takes", min_gap_seconds: 0, stale_seconds: 0 });
  await call("finish_brief_run", { job: "takes", ok: true, detail: {} });
}
