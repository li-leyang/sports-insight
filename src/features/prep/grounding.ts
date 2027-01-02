/**
 * The site's own data on a game, written out for the model as grounding: the facts it can take as one reliable
 * source (ESPN, read by this app) and check against what it finds on the web. Pure, unit tested in
 * tests/unit/prep-grounding.test.ts; src/features/prep/grounding-data.ts gathers the facts.
 */
import { dateTimeFormat, numberFormat } from "@/lib/intl";

export interface PlayerFacts {
  id: string;
  name: string;
  zh?: string;
  jersey?: string;
  position?: string;
  age?: number;
  /** `YYYY-MM-DD`. */
  birthDate?: string;
  /** ESPN injury status, e.g. "Out" or "Day-To-Day". */
  injury?: string;
  startedLastGame: boolean;
  season?: StatFacts;
  last5?: StatFacts;
}

export interface StatFacts {
  games: number;
  min: number;
  pts: number;
  reb: number;
  ast: number;
  fgPct?: number;
  tpPct?: number;
}

export interface TeamStatFacts {
  games: number;
  pts: number;
  oppPts: number;
  ortg?: number;
  drtg?: number;
  netRtg?: number;
  pace?: number;
  tpPct?: number;
}

interface ResultFacts {
  /** `YYYY-MM-DD`, US Eastern. */
  day: string;
  opponent: string;
  home: boolean;
  won: boolean;
  score: string;
}

export interface TeamFacts {
  id: string;
  name: string;
  zh: string;
  abbreviation: string;
  record?: { overall: string; home?: string; road?: string };
  rank?: { conference: "east" | "west"; seed: number; division: string; divisionRank: number };
  standing?: { gamesBehind: string; streak: string; lastTen: string };
  coach?: { name: string; zh?: string };
  /** Newest first. */
  lastGames: ResultFacts[];
  /** Days since its last game before this one (1 is a back-to-back). */
  restDays?: number;
  next?: { day: string; opponent: string; home: boolean };
  season?: TeamStatFacts;
  last10?: TeamStatFacts;
  players: PlayerFacts[];
  /** The last two weeks, newest first. */
  transactions: { day: string; note: string }[];
}

/** One later season of a contract, as data/contracts.json has it. */
interface ContractYearFacts {
  /** The year the season ends: 2028 for 2027-28. */
  end: number;
  salary: number;
  option?: "player" | "team" | "mutual";
  guarantee?: "none" | "partial";
}

export interface MovePlayerFacts {
  name: string;
  zh?: string;
  /** His team on ESPN's rosters now (Chinese), which may not show a reported move yet. */
  team?: string;
  /** This season's salary and the seasons after, from the site's contracts. */
  salary?: number;
  later?: ContractYearFacts[];
  season?: StatFacts;
}

/** A recent trade or signing of either team, reported or official, with what the outlets wrote. */
export interface MoveFacts {
  topic: "trade" | "signing" | "extension" | "release";
  /** official: ESPN lists it or the team announced it; insider: Shams Charania reports it; reported: someone else. */
  status: "official" | "insider" | "reported" | "rumor";
  /** Who broke it. */
  reporter?: string;
  /** First reported, `YYYY-MM-DD` US Eastern. */
  day: string;
  /** The teams in it, Chinese. */
  teams: string[];
  headline: string;
  players: MovePlayerFacts[];
  sources: { outlet: string; day: string; title: string; reporter?: string; text?: string }[];
}

/** A team's payroll this season against the cap lines (the site's salary data, on ESPN's rosters as they are). */
export interface CapFacts {
  team: string;
  payroll: number;
  /** The highest line it's over, in Chinese; undefined when under the minimum. */
  over?: string;
  next?: { line: string; by: number };
}

interface CapLinesFacts {
  /** "2026-27". */
  season: string;
  cap: number;
  tax: number;
  firstApron: number;
  secondApron: number;
  projected?: boolean;
}

export interface GameFacts {
  id: string;
  /** ISO tip-off. */
  date: string;
  state: "pre" | "in" | "post";
  venue?: string;
  city?: string;
  neutralSite: boolean;
  note?: string;
  broadcasts: string[];
  home: TeamFacts;
  away: TeamFacts;
  /** This season's meetings, oldest first. */
  series: { day: string; home: string; away: string; score?: string }[];
  /** Trades and signings of either team in the last two weeks, most important first. */
  moves: MoveFacts[];
  /** Both teams' payrolls and the season's cap lines, when there are moves to weigh them by. */
  cap?: { lines?: CapLinesFacts; teams: CapFacts[] };
  /** All-time career milestones near or passed this season by players in the game. */
  milestones: string[];
  /** Data that couldn't be read this time, so the model knows the gap isn't "nothing to report". */
  missing: string[];
}

const one = (n: number | undefined) => (n === undefined || !Number.isFinite(n) ? "-" : n.toFixed(1));

/** "2026-12-30" in US Eastern time, the league's calendar. */
export function easternDay(iso: string): string {
  return dateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date(iso));
}

/** A tip-off in US Eastern and Beijing time, as the template's audience reads it. */
export function tipOffLine(iso: string): string {
  const at = new Date(iso);
  const fmt = (timeZone: string) =>
    dateTimeFormat("zh-CN", {
      timeZone,
      year: "numeric",
      month: "long",
      day: "numeric",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(at);
  return `美东时间 ${fmt("America/New_York")}（北京时间 ${fmt("Asia/Shanghai")}）`;
}

/** Days between two dates' birthdays, to flag birthdays within a week of the game. */
export function birthdayNear(birthDate: string, gameIso: string, withinDays = 7): string | undefined {
  const game = new Date(`${easternDay(gameIso)}T00:00:00Z`);
  const [, m, d] = birthDate.split("-").map(Number);
  if (!m || !d) return undefined;
  for (const year of [game.getUTCFullYear() - 1, game.getUTCFullYear(), game.getUTCFullYear() + 1]) {
    const birthday = Date.UTC(year, m - 1, d);
    const diff = Math.round((birthday - game.getTime()) / 86_400_000);
    if (Math.abs(diff) <= withinDays) {
      if (diff === 0) return "比赛当天生日";
      return diff > 0 ? `${diff} 天后生日` : `${-diff} 天前刚过生日`;
    }
  }
  return undefined;
}

function statLine(s: StatFacts | undefined): string {
  if (!s) return "-";
  const shooting = [
    s.fgPct !== undefined && `命中率 ${one(s.fgPct)}%`,
    s.tpPct !== undefined && `三分 ${one(s.tpPct)}%`,
  ]
    .filter(Boolean)
    .join(" ");
  return `${s.games}场 ${one(s.min)}分钟 ${one(s.pts)}分 ${one(s.reb)}板 ${one(s.ast)}助${shooting ? ` ${shooting}` : ""}`;
}

function teamStatLine(s: TeamStatFacts | undefined): string {
  if (!s) return "-";
  return [
    `${s.games}场`,
    `场均得分 ${one(s.pts)}`,
    `失分 ${one(s.oppPts)}`,
    s.ortg !== undefined && `进攻效率 ${one(s.ortg)}`,
    s.drtg !== undefined && `防守效率 ${one(s.drtg)}`,
    s.netRtg !== undefined && `净效率 ${s.netRtg > 0 ? "+" : ""}${one(s.netRtg)}`,
    s.pace !== undefined && `回合数 ${one(s.pace)}`,
    s.tpPct !== undefined && `三分命中率 ${one(s.tpPct)}%`,
  ]
    .filter(Boolean)
    .join("，");
}

function playerLine(p: PlayerFacts, gameIso: string): string {
  const name = p.zh ? `${p.zh}（${p.name}）` : p.name;
  const bits = [
    p.jersey && `#${p.jersey}`,
    p.position,
    p.age !== undefined && `${p.age}岁`,
    p.startedLastGame && "上场首发",
    p.injury && `伤病状态：${p.injury}`,
    p.birthDate && birthdayNear(p.birthDate, gameIso),
  ].filter(Boolean);
  return `- ${name}${bits.length ? ` | ${bits.join(" | ")}` : ""}\n  本赛季：${statLine(p.season)}；近5场：${statLine(p.last5)}`;
}

function teamSection(team: TeamFacts, role: "主队" | "客队", gameIso: string): string {
  const lines: string[] = [`## ${role}：${team.zh}（${team.name}，${team.abbreviation}）`];
  if (team.record) {
    const parts = [`总战绩 ${team.record.overall}`];
    if (team.record.home) parts.push(`主场 ${team.record.home}`);
    if (team.record.road) parts.push(`客场 ${team.record.road}`);
    lines.push(`- 战绩：${parts.join("，")}`);
  }
  if (team.rank) {
    const conf = team.rank.conference === "east" ? "东部" : "西部";
    lines.push(
      `- 排名：${conf}第${team.rank.seed}，${team.rank.division} 赛区第${team.rank.divisionRank}` +
        (team.standing ? `，落后${conf}榜首 ${team.standing.gamesBehind} 个胜场` : ""),
    );
  }
  if (team.standing) lines.push(`- 走势：当前 ${team.standing.streak}，近10场 ${team.standing.lastTen}`);
  if (team.coach) lines.push(`- 主教练：${team.coach.zh ? `${team.coach.zh}（${team.coach.name}）` : team.coach.name}`);
  if (team.restDays !== undefined) {
    lines.push(`- 休息：距上一场 ${team.restDays} 天${team.restDays === 1 ? "（背靠背）" : ""}`);
  }
  if (team.next)
    lines.push(`- 下一场：${team.next.day} ${team.next.home ? "主场对" : "客场挑战"} ${team.next.opponent}`);
  lines.push(`- 本赛季球队数据：${teamStatLine(team.season)}`);
  lines.push(`- 近10场球队数据：${teamStatLine(team.last10)}`);
  if (team.lastGames.length) {
    lines.push(`- 最近比赛（新到旧）：`);
    for (const g of team.lastGames) {
      lines.push(`  - ${g.day} ${g.home ? "主场对" : "客场挑战"} ${g.opponent}：${g.won ? "胜" : "负"} ${g.score}`);
    }
  }
  if (team.players.length) {
    lines.push(`- 阵容（ESPN 名单与伤病状态；数据为本站按 ESPN 技术统计汇总，常规赛）：`);
    lines.push(...team.players.map((p) => playerLine(p, gameIso)));
  }
  if (team.transactions.length) {
    lines.push(`- 近两周球队动态（ESPN 交易与签约记录）：`);
    lines.push(...team.transactions.map((t) => `  - ${t.day}：${t.note}`));
  }
  return lines.join("\n");
}

/** "$54,126,450". */
const dollars = (n: number) => `$${numberFormat("en-US").format(Math.round(n))}`;

const OPTION_ZH = { player: "球员选项", team: "球队选项", mutual: "双方选项" } as const;
const GUARANTEE_ZH = { none: "非保障", partial: "部分保障" } as const;
const seasonName = (end: number) => `${end - 1}-${String(end % 100).padStart(2, "0")}`;

/** "本赛季 $54,126,450；2027-28 $58,456,566（球员选项）" */
export function contractLine(p: Pick<MovePlayerFacts, "salary" | "later">): string | undefined {
  if (p.salary === undefined) return undefined;
  const later = (p.later ?? []).map((y) => {
    const marks = [y.option && OPTION_ZH[y.option], y.guarantee && GUARANTEE_ZH[y.guarantee]].filter(Boolean);
    return `${seasonName(y.end)} ${dollars(y.salary)}${marks.length ? `（${marks.join("，")}）` : ""}`;
  });
  return [`本赛季 ${dollars(p.salary)}`, ...later].join("；") + (later.length ? "" : "（本赛季后到期）");
}

const MOVE_ZH: Record<MoveFacts["topic"], string> = {
  trade: "交易",
  signing: "签约",
  extension: "续约",
  release: "裁员/买断",
};

/** How sure a move is, as the brief must say it. */
export function moveStatusZh(m: Pick<MoveFacts, "status" | "reporter">): string {
  switch (m.status) {
    case "official":
      return "官方（ESPN 交易记录已列出或球队已官宣）";
    case "insider":
      return `${m.reporter} 报道（ESPN 首席 NBA 内幕记者首发，视为已达成，不是传闻；尚待官方确认）`;
    case "reported":
      return `据 ${m.reporter} 报道（尚待官方确认）`;
    case "rumor":
      return "传闻（未注明信源）";
  }
}

function movesSection(moves: MoveFacts[], cap: GameFacts["cap"]): string[] {
  const lines = [
    "## 近期交易与签约（近 14 天；ESPN 官方交易记录常滞后一两天，所以这里也列出记者的报道，每条注明状态）",
  ];
  moves.forEach((m, i) => {
    lines.push(`### ${i + 1}. ${MOVE_ZH[m.topic]} · ${moveStatusZh(m)} · 首次报道 ${m.day}`);
    lines.push(`- 涉及球队：${m.teams.join("、") || "-"}`);
    lines.push(`- 标题：${m.headline}`);
    if (m.players.length) {
      lines.push(`- 涉及球员（合同为本站薪资数据；数据为本赛季常规赛，本站按 ESPN 技术统计汇总）：`);
      for (const p of m.players) {
        const contract = contractLine(p);
        const bits = [
          p.team && `ESPN 名单当前球队：${p.team}`,
          contract && `合同：${contract}`,
          p.season && `本赛季：${statLine(p.season)}`,
        ].filter(Boolean);
        lines.push(`  - ${p.zh ? `${p.zh}（${p.name}）` : p.name}${bits.length ? ` | ${bits.join(" | ")}` : ""}`);
      }
    }
    if (m.sources.length) lines.push(`- 各媒体原文（按时间，原文为英文；只能使用这里写到的细节）：`);
    for (const src of m.sources) {
      const who = [src.day, src.reporter && src.reporter !== src.outlet ? src.reporter : undefined]
        .filter(Boolean)
        .join("，");
      lines.push(`  - ${src.outlet}（${who}）《${src.title}》${src.text ? `：${src.text}` : ""}`);
    }
  });
  if (cap?.teams.length) {
    lines.push("", "## 薪资与工资帽（本站薪资数据，按 ESPN 当前名单；交易尚未反映到名单时是交易前的数字）");
    const l = cap.lines;
    if (l)
      lines.push(
        `- ${l.season} 赛季工资帽线${l.projected ? "（预测）" : ""}：工资帽 ${dollars(l.cap)}，奢侈税线 ${dollars(l.tax)}，第一土豪线 ${dollars(l.firstApron)}，第二土豪线 ${dollars(l.secondApron)}`,
      );
    for (const t of cap.teams)
      lines.push(
        `- ${t.team}：总薪资 ${dollars(t.payroll)}` +
          (t.over ? `，已超过${t.over}` : "，低于最低工资线") +
          (t.next ? `，距${t.next.line}还有 ${dollars(t.next.by)}` : ""),
      );
  }
  return lines;
}

/** The facts as a Markdown document in Chinese, the language of the brief. */
export function groundingText(facts: GameFacts): string {
  const where = [facts.venue, facts.city].filter(Boolean).join("，");
  const lines: (string | undefined)[] = [
    `# 本站数据（来自 ESPN，由本站读取；比赛编号 ${facts.id}）`,
    `- 对阵：${facts.away.zh} 客场挑战 ${facts.home.zh}（${facts.away.name} @ ${facts.home.name}）`,
    `- 开球：${tipOffLine(facts.date)}`,
    where ? `- 球馆：${where}${facts.neutralSite ? "（中立场地）" : ""}` : undefined,
    facts.note ? `- 赛事备注：${facts.note}` : undefined,
    facts.broadcasts.length ? `- 转播：${facts.broadcasts.join("，")}` : undefined,
    `- ESPN 比赛页：https://www.espn.com/nba/game/_/gameId/${facts.id}`,
    "",
    teamSection(facts.home, "主队", facts.date),
    "",
    teamSection(facts.away, "客队", facts.date),
  ];
  if (facts.series.length) {
    lines.push("", "## 本赛季交手");
    for (const g of facts.series)
      lines.push(`- ${g.day} ${g.away} @ ${g.home}${g.score ? `：${g.score}` : "（未赛）"}`);
  }
  if (facts.moves.length) lines.push("", ...movesSection(facts.moves, facts.cap));
  if (facts.milestones.length) {
    lines.push("", "## 生涯纪录与里程碑（历史榜单，本站按 ESPN 生涯数据实时更新）");
    lines.push(...facts.milestones.map((m) => `- ${m}`));
  }
  if (facts.missing.length) {
    lines.push("", `## 本次未能读取的数据`, `- ${facts.missing.join("，")}（不代表没有，请自行检索核实）`);
  }
  return lines.filter((l) => l !== undefined).join("\n");
}

/** Addresses the grounding itself gives, which links in the prep may use. */
export function groundingUrls(facts: GameFacts): string[] {
  return [`https://www.espn.com/nba/game/_/gameId/${facts.id}`];
}
