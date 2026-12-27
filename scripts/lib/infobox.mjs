/**
 * Reads the basketball infobox of an English Wikipedia player article: draft, career years, teams and the
 * career totals it lists (points, rebounds, assists and so on). Used for former players, whose ESPN pages
 * often lack the draft and, before about 1980, every stat.
 * Unit tested in tests/unit/infobox-parser.test.ts.
 */

/** The `{{Infobox basketball biography ...}}` template, balanced over nested templates. */
export function infoboxOf(wikitext) {
  const start = wikitext.search(/\{\{\s*Infobox basketball biography/i);
  if (start === -1) return undefined;
  let depth = 0;
  for (let i = start; i < wikitext.length - 1; i++) {
    const pair = wikitext.slice(i, i + 2);
    if (pair === "{{") {
      depth++;
      i++;
    } else if (pair === "}}") {
      depth--;
      i++;
      if (depth === 0) return wikitext.slice(start, i + 1);
    }
  }
  return undefined;
}

/** Top-level `| key = value` fields of a template (pipes inside nested templates and links are kept). */
export function fieldsOf(template) {
  const body = template.replace(/^\{\{[^|]*\|/, "").replace(/\}\}$/, "");
  const fields = {};
  let depth = 0;
  let current = "";
  const flush = () => {
    const eq = current.indexOf("=");
    if (eq > 0) fields[current.slice(0, eq).trim()] = current.slice(eq + 1).trim();
    current = "";
  };
  for (let i = 0; i < body.length; i++) {
    const pair = body.slice(i, i + 2);
    const opens = pair === "{{" || pair === "[[";
    if (opens || pair === "}}" || pair === "]]") {
      depth += opens ? 1 : -1;
      current += pair;
      i++;
    } else if (body[i] === "|" && depth === 0) flush();
    else current += body[i];
  }
  flush();
  return fields;
}

/** Wikitext to plain text: links to their label, templates and references dropped. */
export function plain(value = "") {
  return value
    .replace(/<ref[^>]*\/>|<ref[^>]*>[\s\S]*?<\/ref>/g, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<br\s*\/?>/g, " ")
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/\{\{[^{}]*\}\}/g, "")
    .replace(/'''?/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const STAT_KEYS = [
  [/^points?$/i, "pts"],
  [/^rebounds?$/i, "reb"],
  [/^assists?$/i, "ast"],
  [/^steals?$/i, "stl"],
  [/^blocks?$/i, "blk"],
];

/** "21,791 (24.3 ppg)" to { total: 21791, perGame: 24.3 }. */
function statValue(text) {
  const total = /^([\d,]+)/.exec(text)?.[1];
  const perGame = /\(([\d.]+)\s*[a-z]+\)/i.exec(text)?.[1];
  return total
    ? { total: Number(total.replaceAll(",", "")), perGame: perGame ? Number(perGame) : undefined }
    : undefined;
}

const year = (v) => (/^\d{4}$/.test(plain(v)) ? Number(plain(v)) : undefined);

/**
 * The parts of a player's infobox the app shows, or undefined without one:
 * `{ draft?: { year, round?, pick?, team }, from?, to?, position?, number?, teams: string[], stats: { pts?: {...} } }`.
 * The team list keeps the player's NBA teams in order, without repeats.
 */
export function parseInfobox(wikitext) {
  const box = infoboxOf(wikitext);
  if (!box) return undefined;
  const f = fieldsOf(box);
  const stats = {};
  for (let n = 1; n <= 8; n++) {
    const label = plain(f[`stat_label${n}`]);
    const key = STAT_KEYS.find(([re]) => re.test(label))?.[1];
    const value = key && statValue(plain(f[`stat_value${n}`]));
    if (key && value && (f.stats_league ?? "NBA").includes("NBA")) stats[key] = value;
  }
  const teams = [];
  for (let n = 1; n <= 20; n++) {
    const team = plain(f[`team${n}`]);
    if (team && !teams.includes(team)) teams.push(team);
  }
  const draftYear = year(f.draft_year);
  const draftTeam = plain(f.draft_team);
  return {
    draft:
      draftYear && draftTeam
        ? {
            year: draftYear,
            round: Number(plain(f.draft_round)) || undefined,
            pick: Number(plain(f.draft_pick)) || undefined,
            team: draftTeam,
          }
        : undefined,
    from: year(f.career_start),
    to: year(f.career_end),
    position: plain(f.career_position) || undefined,
    number: plain(f.career_number) || undefined,
    teams,
    stats,
  };
}
