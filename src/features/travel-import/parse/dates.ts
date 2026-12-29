/** Dates and times as booking emails print them, read into `YYYY-MM-DD` and `HH:mm`. */

const MONTHS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

const MONTH =
  "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";

const pad = (n: number) => String(n).padStart(2, "0");

function day(y: number, m: number, d: number): string | undefined {
  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 2000 || y > 2100) return undefined;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCMonth() !== m - 1) return undefined;
  return `${y}-${pad(m)}-${pad(d)}`;
}

const monthOf = (name: string) => MONTHS[name.toLowerCase().slice(0, 3)];

const PATTERNS: { re: RegExp; read: (m: RegExpExecArray) => string | undefined }[] = [
  // 2027-03-05
  { re: /\b(\d{4})-(\d{2})-(\d{2})\b/g, read: (m) => day(+m[1], +m[2], +m[3]) },
  // March 5, 2027 · Mar 05 2027 · Mar-05-2027 · Sep 03, 2024
  {
    re: new RegExp(`\\b${MONTH}[ -](\\d{1,2})(?:st|nd|rd|th)?,?[ -](\\d{4})\\b`, "gi"),
    read: (m) => day(+m[3], monthOf(m[1]), +m[2]),
  },
  // 5 March 2027 · 05 Mar 2027 · 5-Mar-2027
  {
    re: new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?[ -]${MONTH},?[ -](\\d{2,4})\\b`, "gi"),
    read: (m) => day(+m[3], monthOf(m[2]), +m[1]),
  },
  // 03/05/2027 (US month first)
  { re: /\b(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})\b/g, read: (m) => day(+m[3], +m[1], +m[2]) },
];

export interface Found {
  value: string;
  index: number;
}

/** Every date in the text, in order. */
export function findDates(text: string): Found[] {
  const found: Found[] = [];
  for (const { re, read } of PATTERNS) {
    re.lastIndex = 0;
    for (let m = re.exec(text); m; m = re.exec(text)) {
      const value = read(m);
      if (value && !found.some((f) => f.index <= m!.index && m!.index < f.index + 10))
        found.push({ value, index: m.index });
    }
  }
  return found.sort((a, b) => a.index - b.index);
}

export const findDate = (text: string): string | undefined => findDates(text)[0]?.value;

/** A date without a year ("Sat, Mar 6", "6 Mar"), placed in the year that keeps it closest after `near`. */
export function findDateNear(text: string, near: string): string | undefined {
  const full = findDate(text);
  if (full) return full;
  const m =
    new RegExp(`\\b${MONTH} (\\d{1,2})\\b`, "i").exec(text) ?? new RegExp(`\\b(\\d{1,2}) ${MONTH}\\b`, "i").exec(text);
  if (!m) return undefined;
  const [month, d] = /^\d/.test(m[1]) ? [monthOf(m[2]), +m[1]] : [monthOf(m[1]), +m[2]];
  const year = Number(near.slice(0, 4));
  const candidate = day(year, month, d);
  if (!candidate) return undefined;
  // Mid-trip dates never go back more than a couple of months: a "Jan 2" after "Dec 30" is next year.
  return candidate < addDays(near, -60) ? day(year + 1, month, d) : candidate;
}

const TIME = /\b(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?|noon)?(?=[^a-z0-9]|$)/gi;

/** Every clock time in the text, as `HH:mm`. Bare numbers count only with a colon or am/pm. */
export function findTimes(text: string): Found[] {
  const found: Found[] = [];
  TIME.lastIndex = 0;
  for (let m = TIME.exec(text); m; m = TIME.exec(text)) {
    const [, h, min, mer] = m;
    if (!min && !mer) continue;
    // "2027" or a day of the month followed by am/pm can't be a time; neither can "12:30" inside a date.
    let hour = Number(h);
    const minute = Number(min ?? 0);
    if (minute > 59) continue;
    const meridiem = mer?.toLowerCase().replace(/\./g, "");
    if (meridiem === "noon") hour = 12;
    else if (meridiem) {
      if (hour < 1 || hour > 12) continue;
      if (meridiem === "pm" && hour !== 12) hour += 12;
      if (meridiem === "am" && hour === 12) hour = 0;
    } else if (hour > 23) continue;
    found.push({ value: `${pad(hour)}:${pad(minute)}`, index: m.index });
  }
  return found;
}

export const findTime = (text: string): string | undefined => findTimes(text)[0]?.value;

export function addDays(isoDay: string, n: number): string {
  const d = new Date(`${isoDay}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/**
 * A schema.org date-time as local wall-clock `YYYY-MM-DDTHH:mm`. A time with an offset is the local time
 * where it applies, so the offset is just dropped; a UTC time ("Z") is moved into `timeZone` when known.
 */
export function wallClock(value: string, timeZone?: string): string | undefined {
  const m = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}):(\d{2}))?(?::\d{2}(?:\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i.exec(
    value.trim(),
  );
  if (!m) return undefined;
  const [, date, h = "00", min = "00", zone] = m;
  if (zone?.toUpperCase() === "Z" && timeZone) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(`${date}T${h}:${min}:00Z`));
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
    return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
  }
  return `${date}T${h}:${min}`;
}
