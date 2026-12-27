/**
 * Sorting, filtering and ranking for the stat tables, and their state in the URL:
 * `?sort=pts&dir=asc&teams=13,2&f=pts.gte.20,min.gte.15&cols=games,pts,tsPct&size=50&page=2`.
 * Pure, so the browser can run it on every change; unit tested in tests/unit/stat-table.test.ts.
 */
import type { ColumnFormat, ColumnGroup } from "./columns";

export interface TableColumn {
  key: string;
  format: ColumnFormat;
  better: "high" | "low";
  group: ColumnGroup;
  /** Shown until the reader picks their own columns. */
  shown?: boolean;
}

export interface TableRow {
  id: string;
  name: string;
  href: string;
  image?: string;
  /** The player's team, for the team filter and the row label; a team's own id for team rows. */
  teamId: string;
  /** e.g. "LAL" next to a player's name. */
  teamLabel?: string;
  /** Values in column order; null when there's nothing to show (no 3-point attempts, say). */
  values: (number | null)[];
  /** The same a week ago, for rank changes; absent for rows that didn't exist then. */
  weekAgo?: (number | null)[];
}

export interface Filter {
  key: string;
  op: "gte" | "lte";
  value: number;
}

export interface TableState {
  sort: string;
  dir: "asc" | "desc";
  teams: string[];
  filters: Filter[];
  /** The columns shown, in table order. */
  cols: string[];
  /** Rows per page (0 for all of them), and the page shown, from 1. */
  size: number;
  page: number;
}

/** Rows per page to choose from; 0 is all of them. */
export const PAGE_SIZES = [10, 20, 50, 100, 0] as const;
export const DEFAULT_PAGE_SIZE = 20;

/** The rows of one page, and how many pages there are (at least 1); `page` is clamped to them. */
export function pageOf<T>(
  rows: T[],
  size: number,
  page: number,
): { rows: T[]; page: number; pages: number; start: number } {
  if (!size) return { rows, page: 1, pages: 1, start: 0 };
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const shown = Math.min(Math.max(1, page), pages);
  const start = (shown - 1) * size;
  return { rows: rows.slice(start, start + size), page: shown, pages, start };
}

/** Page numbers to offer, with gaps: 1 … 4 5 6 … 26. */
export function pageLinks(page: number, pages: number): (number | "gap")[] {
  const wanted = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages));
  // Show a lone hidden page instead of a gap standing for it: 1 2 3, not 1 … 3.
  if (wanted.has(3)) wanted.add(2);
  if (wanted.has(pages - 2)) wanted.add(pages - 1);
  const sorted = [...wanted].sort((a, b) => a - b);
  return sorted.flatMap((n, i) => (i > 0 && n - sorted[i - 1] > 1 ? ["gap" as const, n] : [n]));
}

/** The columns shown until the reader picks their own. */
export const defaultCols = (columns: TableColumn[]) => columns.filter((c) => c.shown).map((c) => c.key);

/** Keys in table order, dropping unknown ones. */
const inOrder = (columns: TableColumn[], keys: Iterable<string>) => {
  const wanted = new Set(keys);
  return columns.filter((c) => wanted.has(c.key)).map((c) => c.key);
};

/** Best first: highest for most columns, lowest for turnovers, fouls and points allowed. */
export function defaultDir(columns: TableColumn[], sort: string): "asc" | "desc" {
  return columns.find((c) => c.key === sort)?.better === "low" ? "asc" : "desc";
}

/** Reads the table state from the URL, with defaults for what's missing or wrong. */
export function readState(
  params: URLSearchParams,
  columns: TableColumn[],
  defaults: { sort: string; filters: Filter[] },
): TableState {
  const keys = new Set(columns.map((c) => c.key));
  const sort = keys.has(params.get("sort") ?? "") ? (params.get("sort") as string) : defaults.sort;
  const askedDir = params.get("dir");
  const dir = askedDir === "asc" || askedDir === "desc" ? askedDir : defaultDir(columns, sort);
  const teams = (params.get("teams") ?? "").split(",").filter((t) => /^\d{1,4}$/.test(t));
  const filters = params.has("f")
    ? (params.get("f") ?? "").split(",").flatMap((part): Filter[] => {
        const [key, op, raw] = part.split(".");
        const value = Number(raw?.replace("_", "."));
        return keys.has(key) && (op === "gte" || op === "lte") && Number.isFinite(value) ? [{ key, op, value }] : [];
      })
    : defaults.filters;
  // An empty `cols` means none (only the sorted column shows); unknown keys alone fall back to the defaults.
  const asked = params.get("cols");
  const picked = inOrder(columns, (asked ?? "").split(","));
  const cols = asked === "" ? [] : picked.length ? picked : defaultCols(columns);
  const size = Number(params.get("size") ?? DEFAULT_PAGE_SIZE);
  const page = Number(params.get("page") ?? 1);
  return {
    sort,
    dir,
    teams,
    filters,
    cols,
    size: PAGE_SIZES.some((n) => n === size) ? size : DEFAULT_PAGE_SIZE,
    page: Number.isInteger(page) && page >= 1 ? page : 1,
  };
}

/** Writes the table state into the URL's query, keeping other parameters (the window, the view). */
export function writeState(
  params: URLSearchParams,
  state: TableState,
  columns: TableColumn[],
  defaults: { sort: string; filters: Filter[] },
): URLSearchParams {
  const next = new URLSearchParams(params);
  const set = (key: string, value: string | undefined) => (value ? next.set(key, value) : next.delete(key));
  set("sort", state.sort === defaults.sort ? undefined : state.sort);
  set("dir", state.dir === defaultDir(columns, state.sort) ? undefined : state.dir);
  set("teams", state.teams.join(","));
  const filters = state.filters.map((f) => `${f.key}.${f.op}.${String(f.value).replace(".", "_")}`).join(",");
  const defaultFilters = defaults.filters.map((f) => `${f.key}.${f.op}.${String(f.value).replace(".", "_")}`).join(",");
  if (filters === defaultFilters) next.delete("f");
  else next.set("f", filters);
  const cols = inOrder(columns, state.cols).join(",");
  if (cols === defaultCols(columns).join(",")) next.delete("cols");
  else next.set("cols", cols);
  set("size", state.size === DEFAULT_PAGE_SIZE ? undefined : String(state.size));
  set("page", state.page === 1 ? undefined : String(state.page));
  return next;
}

/** Rows that pass the team filter and every number filter. */
export function applyFilters(
  rows: TableRow[],
  columns: TableColumn[],
  state: Pick<TableState, "teams" | "filters">,
): TableRow[] {
  const index = new Map(columns.map((c, i) => [c.key, i]));
  const teams = new Set(state.teams);
  return rows.filter(
    (row) =>
      (!teams.size || teams.has(row.teamId)) &&
      state.filters.every((f) => {
        const v = row.values[index.get(f.key) ?? -1];
        return v !== null && v !== undefined && (f.op === "gte" ? v >= f.value : v <= f.value);
      }),
  );
}

/** Rows ordered by a column; rows without a value go last. */
export function sortRows(rows: TableRow[], columns: TableColumn[], sort: string, dir: "asc" | "desc"): TableRow[] {
  const i = columns.findIndex((c) => c.key === sort);
  const sign = dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = a.values[i];
    const y = b.values[i];
    if (x === null || x === undefined) return y === null || y === undefined ? a.name.localeCompare(b.name) : 1;
    if (y === null || y === undefined) return -1;
    return x === y ? a.name.localeCompare(b.name) : sign * (x - y);
  });
}

/** Display precision, so rows showing the same number share a rank. */
const shown = (v: number, format: ColumnFormat) =>
  format === "integer" ? Math.round(v) : format === "ratio" ? Math.round(v * 100) / 100 : Math.round(v * 10) / 10;

/**
 * Each row's rank (1 is best, ties share) on one column, among `rows`. `pick` chooses the values (now or
 * a week ago). Rows without a value have no rank.
 */
export function ranks(
  rows: TableRow[],
  column: TableColumn,
  index: number,
  pick: (row: TableRow) => (number | null)[] | undefined = (row) => row.values,
): Map<string, number> {
  const scored = rows
    .map((row) => ({ id: row.id, v: pick(row)?.[index] }))
    .filter((x): x is { id: string; v: number } => x.v !== null && x.v !== undefined)
    .map((x) => ({ id: x.id, v: shown(x.v, column.format) }));
  const ordered = scored.map((x) => x.v).sort((a, b) => (column.better === "high" ? b - a : a - b));
  return new Map(scored.map((x) => [x.id, ordered.indexOf(x.v) + 1]));
}

/** Places moved up (positive) or down since a week ago on a column, among the same rows. */
export function rankChanges(rows: TableRow[], column: TableColumn, index: number): Map<string, number> {
  const now = ranks(rows, column, index);
  const before = ranks(rows, column, index, (row) => row.weekAgo);
  const changes = new Map<string, number>();
  for (const [id, rank] of now) {
    const was = before.get(id);
    if (was !== undefined && was !== rank) changes.set(id, was - rank);
  }
  return changes;
}
