/**
 * Parses NBA honors out of an English Wikipedia player article (the infobox "highlights" list).
 * Used by scripts/sync-player-honors.mjs; kept free of I/O so it can be unit tested.
 */

/**
 * Honor keys (see src/features/players/honors.ts) and how Wikipedia names them, tested against the
 * line's text with links reduced to their targets and labels. First match wins, so specific names come first.
 */
const HONORS = [
  ["cupMvp", /NBA Cup MVP|In-Season Tournament MVP/i],
  ["cupChampion", /NBA Cup champion|In-Season Tournament champion/i],
  ["cupAllTournament", /NBA Cup All-Tournament|In-Season Tournament All-Tournament/i],
  ["allStarMvp", /All-Star Game (?:Kobe Bryant )?(?:MVP|Most Valuable Player)/i],
  ["wcfMvp", /Western Conference finals (?:MVP|Most Valuable Player)/i],
  ["ecfMvp", /Eastern Conference finals (?:MVP|Most Valuable Player)/i],
  ["finalsMvp", /(?<!conference )Finals (?:MVP|Most Valuable Player)/i],
  ["mvp", /NBA Most Valuable Player/i],
  ["champion", /NBA champion(?!ship)/i],
  ["allRookie1", /All-Rookie First Team/i],
  ["allRookie2", /All-Rookie Second Team/i],
  ["allDefensive1", /All-Defensive First Team/i],
  ["allDefensive2", /All-Defensive Second Team/i],
  ["allNba1", /All-NBA First Team/i],
  ["allNba2", /All-NBA Second Team/i],
  ["allNba3", /All-NBA Third Team/i],
  ["dpoy", /Defensive Player of the Year/i],
  ["roy", /Rookie of the Year/i],
  ["clutch", /Clutch Player of the Year/i],
  ["mip", /Most Improved Player/i],
  ["sixthMan", /Sixth Man of the Year/i],
  ["threePoint", /Three-Point (?:Contest|Shootout)/i],
  ["dunk", /Slam Dunk Contest/i],
  ["nba75", /75th Anniversary Team/i],
  ["scoring", /scoring (?:champion|leader)/i],
  ["rebounding", /rebounding (?:champion|leader)|rebounds leader/i],
  ["assists", /assists (?:champion|leader)/i],
  ["steals", /steals (?:champion|leader)/i],
  ["blocks", /blocks (?:champion|leader)/i],
  ["allStar", /NBA All-Star(?! Game)/i],
];

/** Lines about college, high school, international play or other leagues. Acronyms match case and whole words. */
const OTHER_LEAGUES =
  /\b(?:NCAA|ABA|WNBA|FIBA|NBL)\b|G League|EuroLeague|Olympic|[Cc]ollege|[Hh]igh school|Parade|McDonald's/;

/** All-Star Weekend side events and roles, which aren't All-Star selections. */
const SIDE_EVENTS = /Rising Stars?|Skills Challenge|Shooting Stars|Celebrity|Captain|H-O-R-S-E|HORSE/i;

/** Honors with no season in the infobox, and the season they were given. */
const FIXED_SEASON = { nba75: 2022 };

/** The infobox `highlights` value: bullet lines up to the next infobox parameter. */
export function highlights(wikitext) {
  const m = /\|\s*highlights\s*=([\s\S]*?)\n\s*\|\s*[a-z_]+\s*=/i.exec(wikitext);
  return m ? m[1].split("\n").filter((line) => line.trim().startsWith("*")) : [];
}

/** Text of a line with links as "target label" and templates removed, for matching honor names. */
function plain(line) {
  return line
    .replace(/\{\{efn[\s\S]*?\}\}/g, "")
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$1 $2")
    .replace(/\[\[([^\]]+)\]\]/g, "$1")
    .replace(/''/g, "");
}

/**
 * Season end years in a line. {{nbay|2008|end}} and {{nbay|2008}} are the 2008-09 season (2009);
 * {{nasg|2005}}, [[2012 NBA Finals|2012]] and a bare 2012 are that year. "A–B" spans every year between.
 * `calendarShift` is added to plain years for events held before New Year (the NBA Cup in December).
 */
export function seasonsIn(line, calendarShift = 0) {
  const body = line.replace(/^[^(]*\(/, "(").replace(/\{\{efn[\s\S]*?\}\}/g, "");
  const tokens = [
    ...body.matchAll(
      /\{\{\s*nbay\s*\|\s*(\d{4})[^}]*\}\}|\{\{\s*nasg\s*\|\s*(\d{4})[^}]*\}\}|\[\[[^\]|]*\|(\d{4})\]\]|\b(\d{4})\b/g,
    ),
  ].map((m) => ({
    year: m[1] ? Number(m[1]) + 1 : Number(m[2] ?? m[3] ?? m[4]) + calendarShift,
    start: m.index,
    end: m.index + m[0].length,
  }));
  const years = new Set();
  tokens.forEach((t, i) => {
    years.add(t.year);
    const next = tokens[i + 1];
    if (next && /^\s*[–-]\s*$/.test(body.slice(t.end, next.start))) {
      for (let y = t.year + 1; y < next.year; y++) years.add(y);
    }
  });
  return [...years].filter((y) => y >= 1947 && y <= 2100).sort((a, b) => a - b);
}

/** Honors in an article: key to season end years. Lines about college, high school or other leagues are skipped. */
export function parseHonors(wikitext) {
  const honors = {};
  for (const line of highlights(wikitext)) {
    const text = plain(line);
    // Every NBA honor names the league in its text or link ("All-NBA", "NBA Rookie of the Year Award").
    if (!/NBA/.test(text) || OTHER_LEAGUES.test(text) || SIDE_EVENTS.test(text)) continue;
    const key = HONORS.find(([, pattern]) => pattern.test(text))?.[0];
    if (!key) continue;
    const seasons = FIXED_SEASON[key] ? [FIXED_SEASON[key]] : seasonsIn(line, key.startsWith("cup") ? 1 : 0);
    if (seasons.length) honors[key] = [...new Set([...(honors[key] ?? []), ...seasons])].sort((a, b) => a - b);
  }
  return honors;
}
