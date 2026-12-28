/**
 * The game behind a hot-list story: when, where and how it went, for the teams and players the story names.
 * Pure, unit tested in tests/unit/trending.test.ts.
 */
import type { BoxScore, Game } from "@/lib/nba/types";

const HOUR = 60 * 60 * 1000;
/** A finished game stays the story for a day and a half: overnight in the US is the next day in China. */
const AFTER = 36 * HOUR;
/** An upcoming game is the story from a day before tip-off ("缺席今日对阵快船的比赛"). */
const BEFORE = 24 * HOUR;
/** About how long a game lasts, so a finished one is measured from its end. */
const LENGTH = 2.5 * HOUR;

/**
 * The game a story is about, among the last day and a half's and the next day's: one between two teams it
 * names first, then a game going on, then the one nearest to now. Undefined when none of its teams plays in
 * that window (trade talk in the summer, a retired star).
 */
export function storyGame(teams: string[], games: Game[], now: number): Game | undefined {
  const named = new Set(teams);
  const candidates = games.flatMap((g) => {
    const start = new Date(g.date).getTime();
    const sides = [g.home.team.id, g.away.team.id].filter((id) => named.has(id)).length;
    if (sides === 0) return [];
    if (g.state === "pre" && start - now > BEFORE) return [];
    if (g.state === "post" && now - (start + LENGTH) > AFTER) return [];
    const distance = g.state === "in" ? 0 : g.state === "post" ? Math.abs(now - (start + LENGTH)) : start - now;
    return [{ g, sides, distance }];
  });
  candidates.sort((a, b) => b.sides - a.sides || a.distance - b.distance);
  return candidates[0]?.g;
}

export interface StoryLine {
  playerId: string;
  pts: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
}

/** The named players' lines in the game's box score, in the order the story names them. */
export function storyLines(players: string[], box: BoxScore | undefined): StoryLine[] {
  if (!box) return [];
  const played = new Map(box.teams.flatMap((t) => t.players).map((p) => [p.id, p]));
  return players.flatMap((id) => {
    const p = played.get(id);
    return p ? [{ playerId: id, pts: p.pts, reb: p.reb, ast: p.ast, stl: p.stl, blk: p.blk }] : [];
  });
}

/** Words of a game: a score, a stat line, a result, playing or missing it, an injury in it. */
const GAME_ZH =
  /\d+分|篮板|助攻|盖帽|抢断|大帽|\d+投\d+中|命中|三分|绝杀|加时|逆转|击败|力克|险胜|大胜|惨败|[赢输胜负]|领先|落后|出战|缺席|复出|登场|首发|替补|首节|次节|三节|末节|半场|赛后|今日|今天|受伤|伤势|伤退|崴/;
const GAME_EN =
  /\b(\d+[- ]\d+|pts|points|rebounds|assists|blocks|triple-double|double-double|beat|beats|beaten|defeat|defeats|win|wins|won|loss|loses|lost|comeback|overtime|buzzer|game|tonight|playing|injury|injured|scores|scored|dunk|ejected)\b/i;

/** Words of something else: the past, a career, an interview, a prediction, a deal. They win over game words. */
const NOT_GAME_ZH = /\d{2,4}年|当年|生涯|回忆|谈|采访|广告|预测|交易|签约|续约|合同|选秀|传闻|方案/;
const NOT_GAME_EN =
  /\b(19|20)\d{2}\b|\b(career|trade|traded|signs|signed|contract|extension|draft|rumor|predict\w*)\b/i;

/**
 * Whether a story is about a game, so its game says when, where and how: "杨瀚森全场1投1中" is, "卢谈16年总决赛"
 * (a coach on 2016) and "老詹发布父子同台的广告短片" (an ad) aren't. `context` is Google's news headlines;
 * only the title can say it is about something else.
 */
export function aboutAGame(title: string, context = ""): boolean {
  if (NOT_GAME_ZH.test(title) || NOT_GAME_EN.test(title)) return false;
  const text = `${title} ${context}`;
  return GAME_ZH.test(text) || GAME_EN.test(text);
}
