"use client";

import { ArrowDown, ArrowUp, Check, ChevronDown, ChevronLeft, ChevronRight, Columns3, Plus, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { COLUMN_GROUPS, formatValue, type PlayerColumnKey, type TeamColumnKey } from "../columns";
import {
  applyFilters,
  defaultCols,
  defaultDir,
  type Filter,
  PAGE_SIZES,
  pageLinks,
  pageOf,
  rankChanges,
  ranks,
  readState,
  sortRows,
  type TableColumn,
  type TableRow,
  type TableState,
  writeState,
} from "../table";

export interface TeamOption {
  id: string;
  name: string;
  logo?: string;
  conference?: "east" | "west";
}

/** Counts that rank nothing interesting on their own. */
const unranked = new Set(["games", "min"]);

type ColumnKey = PlayerColumnKey | TeamColumnKey;
/** Column keys come from PLAYER_COLUMNS and TEAM_COLUMNS, which have labels in the messages. */
const labelKey = (key: string, length: "short" | "long") => `statCols.${key as ColumnKey}.${length}` as const;

function rankTone(rank: number, count: number): string {
  if (count < 15) return "text-white/40";
  if (rank <= 5) return "text-mint-400";
  if (rank > count - 5) return "text-rose-400";
  return "text-white/40";
}

/** A panel that opens from a button and closes on Escape or a tap outside it. */
function usePopover() {
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !panel.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  return { open, setOpen, panel, id };
}

/** A checkbox row in a picker panel. */
function Choice({
  on,
  onToggle,
  title,
  children,
}: {
  on: boolean;
  onToggle: () => void;
  title?: string;
  children: ReactNode;
}) {
  return (
    <label
      title={title}
      className={cn(
        "flex min-w-0 cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm",
        on ? "bg-court-400/15 text-white" : "text-white/70 hover:bg-white/[0.05]",
      )}
    >
      <input type="checkbox" checked={on} onChange={onToggle} className="sr-only" />
      <span
        className={cn(
          "grid size-4 shrink-0 place-items-center rounded border",
          on ? "border-court-400 bg-court-400 text-ink-950" : "border-white/25",
        )}
      >
        {on && <Check className="size-3" strokeWidth={3} />}
      </span>
      {children}
    </label>
  );
}

/** Pick teams: search, East or West at once, or one by one. */
function TeamPicker({
  teams,
  chosen,
  onChange,
}: {
  teams: TeamOption[];
  chosen: string[];
  onChange: (ids: string[]) => void;
}) {
  const { t } = useI18n();
  const { open, setOpen, panel, id } = usePopover();
  const [query, setQuery] = useState("");
  const shown = teams.filter((team) => team.name.toLowerCase().includes(query.trim().toLowerCase()));
  const toggle = (teamId: string) =>
    onChange(chosen.includes(teamId) ? chosen.filter((x) => x !== teamId) : [...chosen, teamId]);
  const conference = (c: "east" | "west") =>
    onChange(teams.filter((team) => team.conference === c).map((team) => team.id));
  const label = !chosen.length
    ? t("statsView.allTeams")
    : chosen.length === 1
      ? (teams.find((team) => team.id === chosen[0])?.name ?? "")
      : t("statsView.teamsChosen", { n: chosen.length });
  return (
    <div ref={panel} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className={cn(
          "flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition",
          chosen.length
            ? "text-court-200 bg-court-400/15 ring-1 ring-court-400/40"
            : "bg-white/[0.06] text-white/75 hover:text-white",
        )}
      >
        {t("statsView.teams")}: {label}
        <ChevronDown className="size-4" />
      </button>
      {open && (
        <div
          id={id}
          role="group"
          aria-label={t("statsView.teams")}
          className="absolute top-11 left-0 z-30 w-[min(22rem,calc(100vw-2rem))] rounded-2xl bg-ink-800 p-3 shadow-2xl ring-1 ring-white/10"
        >
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("statsView.searchTeams")}
            aria-label={t("statsView.searchTeams")}
            className="mb-2 h-9 w-full rounded-xl bg-white/[0.06] px-3 text-sm outline-none placeholder:text-white/35 focus:ring-2 focus:ring-court-400/50"
          />
          <div className="mb-2 flex gap-1.5">
            {(["east", "west"] as const).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => conference(c)}
                className="h-8 rounded-full bg-white/[0.06] px-3 text-xs font-semibold text-white/75 hover:text-white"
              >
                {t(`statsView.${c}`)}
              </button>
            ))}
            <button
              type="button"
              onClick={() => onChange([])}
              className="ml-auto h-8 rounded-full px-3 text-xs font-semibold text-white/55 hover:text-white"
            >
              {t("statsView.clear")}
            </button>
          </div>
          <ul className="grid max-h-72 grid-cols-2 gap-0.5 overflow-y-auto">
            {shown.map((team) => {
              const on = chosen.includes(team.id);
              return (
                <li key={team.id}>
                  <Choice on={on} onToggle={() => toggle(team.id)}>
                    {team.logo && <Image src={team.logo} alt="" width={18} height={18} unoptimized />}
                    <span className="truncate">{team.name}</span>
                  </Choice>
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="mt-2 h-9 w-full rounded-full bg-white text-sm font-semibold text-ink-950"
          >
            {t("statsView.done")}
          </button>
        </div>
      )}
    </div>
  );
}

/** The name in a column's long label, before its explanation: "True shooting percentage". */
const longName = (long: string) => long.split(/[:：]/)[0];

/**
 * Choose the table's columns, section by section, or all or none at once; "Default" brings back the box
 * score set. With none chosen, the table still shows the column it is sorted by.
 */
function ColumnPicker({
  columns,
  chosen,
  onChange,
}: {
  columns: TableColumn[];
  chosen: string[];
  onChange: (keys: string[]) => void;
}) {
  const { locale, t } = useI18n();
  const { open, setOpen, panel, id } = usePopover();
  const toggle = (key: string) => onChange(chosen.includes(key) ? chosen.filter((k) => k !== key) : [...chosen, key]);
  const groups = COLUMN_GROUPS.map((group) => ({ group, items: columns.filter((c) => c.group === group) })).filter(
    (g) => g.items.length,
  );
  return (
    <div ref={panel} className="sm:relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className="flex h-9 items-center gap-1.5 rounded-full bg-white/[0.06] px-3.5 text-sm font-medium text-white/75 hover:text-white"
      >
        <Columns3 className="size-4" />
        {t("statsView.columns", { n: chosen.length })}
        <ChevronDown className="size-4" />
      </button>
      {open && (
        <div
          id={id}
          role="group"
          aria-label={t("statsView.columnsLabel")}
          className="fixed inset-x-4 top-20 bottom-28 z-30 flex flex-col rounded-2xl bg-ink-800 p-3 shadow-2xl ring-1 ring-white/10 sm:absolute sm:inset-x-auto sm:top-11 sm:bottom-auto sm:left-0 sm:max-h-[min(34rem,70dvh)] sm:w-[34rem]"
        >
          <div className="mb-2 flex gap-1.5">
            <button
              type="button"
              onClick={() => onChange(columns.map((c) => c.key))}
              className="h-8 rounded-full bg-white/[0.06] px-3 text-xs font-semibold text-white/75 hover:text-white"
            >
              {t("statsView.selectAll")}
            </button>
            <button
              type="button"
              onClick={() => onChange([])}
              className="h-8 rounded-full bg-white/[0.06] px-3 text-xs font-semibold text-white/75 hover:text-white"
            >
              {t("statsView.selectNone")}
            </button>
          </div>
          <div className="-mx-1 grid min-h-0 flex-1 gap-3 overflow-y-auto px-1">
            {groups.map(({ group, items }) => (
              <section key={group} aria-label={t(`statsView.group.${group}`)}>
                <h3 className="mb-1 px-2 text-xs font-semibold tracking-wide text-white/45 uppercase">
                  {t(`statsView.group.${group}`)}
                </h3>
                <ul className="grid grid-cols-2 gap-0.5 sm:grid-cols-3">
                  {items.map((c) => {
                    const short = t(labelKey(c.key, "short"));
                    const name = longName(t(labelKey(c.key, "long")));
                    return (
                      <li key={c.key}>
                        <Choice on={chosen.includes(c.key)} onToggle={() => toggle(c.key)} title={name}>
                          <span className="truncate">
                            {short}
                            {/* "TS% True shooting percentage"; Chinese labels are full names already ("真实命中率"). */}
                            {locale !== "zh" && !name.toLowerCase().includes(short.toLowerCase()) && (
                              <>
                                {/* A real space, so it reads "TS% True shooting percentage". */}{" "}
                                <span className="ml-1 text-xs text-white/40">{name}</span>
                              </>
                            )}
                          </span>
                        </Choice>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => onChange(defaultCols(columns))}
              className="h-9 rounded-full bg-white/[0.06] px-4 text-sm font-semibold text-white/75 hover:text-white"
            >
              {t("statsView.defaultColumns")}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="h-9 flex-1 rounded-full bg-white text-sm font-semibold text-ink-950"
            >
              {t("statsView.done")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** "Points ≥ 20": choose a column, a direction and a number. */
function AddFilter({
  columns,
  initial,
  onAdd,
}: {
  columns: TableColumn[];
  /** The column chosen at first: the one the table is sorted by. */
  initial: string;
  onAdd: (f: Filter) => void;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(initial);
  const [op, setOp] = useState<Filter["op"]>("gte");
  const [value, setValue] = useState("");
  const field = "h-9 rounded-xl bg-white/[0.06] px-2.5 text-sm outline-none focus:ring-2 focus:ring-court-400/50";
  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-9 items-center gap-1.5 rounded-full bg-white/[0.06] px-3.5 text-sm font-medium text-white/75 hover:text-white"
      >
        <Plus className="size-4" />
        {t("statsView.addFilter")}
      </button>
    );
  return (
    <form
      className="flex flex-wrap items-center gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        const n = Number(value);
        if (!Number.isFinite(n) || value.trim() === "") return;
        onAdd({ key, op, value: n });
        setOpen(false);
        setValue("");
      }}
    >
      <select
        aria-label={t("statsView.addFilter")}
        value={key}
        onChange={(e) => setKey(e.target.value)}
        className={field}
      >
        {columns.map((c) => (
          <option key={c.key} value={c.key}>
            {t(labelKey(c.key, "short"))} - {longName(t(labelKey(c.key, "long")))}
          </option>
        ))}
      </select>
      <select aria-label="≥ / ≤" value={op} onChange={(e) => setOp(e.target.value as Filter["op"])} className={field}>
        <option value="gte">{t("statsView.atLeast")}</option>
        <option value="lte">{t("statsView.atMost")}</option>
      </select>
      <input
        type="number"
        inputMode="decimal"
        step="any"
        required
        autoFocus
        aria-label={t("statsView.filterValue")}
        placeholder={t("statsView.filterValue")}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className={cn(field, "w-24")}
      />
      <button type="submit" className="h-9 rounded-full bg-white px-3.5 text-sm font-semibold text-ink-950">
        {t("statsView.apply")}
      </button>
      <button
        type="button"
        onClick={() => setOpen(false)}
        aria-label={t("common.cancel")}
        className="grid size-9 place-items-center rounded-full text-white/55 hover:text-white"
      >
        <X className="size-4" />
      </button>
    </form>
  );
}

/** "21-40 of 311", page links with gaps, and rows per page. */
function Pager({
  page,
  pages,
  size,
  first,
  last,
  total,
  onPage,
  onSize,
}: {
  page: number;
  pages: number;
  size: number;
  first: number;
  last: number;
  total: number;
  onPage: (page: number) => void;
  onSize: (size: number) => void;
}) {
  const { t } = useI18n();
  const button = (on: boolean) =>
    cn(
      "grid h-8 min-w-8 place-items-center rounded-full px-2 text-sm font-medium tabular-nums transition",
      on ? "bg-white text-ink-950" : "text-white/65 hover:bg-white/10 hover:text-white disabled:opacity-30",
    );
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm">
      <span className="text-xs text-white/45 tabular-nums">{t("statsView.pageRange", { first, last, total })}</span>
      {pages > 1 && (
        <nav
          aria-label={t("statsView.pages")}
          // Phones: its own centered row under the range and the page size.
          className="order-last flex w-full items-center justify-center gap-0.5 sm:order-none sm:w-auto"
        >
          <button
            type="button"
            className={button(false)}
            disabled={page === 1}
            onClick={() => onPage(page - 1)}
            aria-label={t("statsView.previousPage")}
          >
            <ChevronLeft className="size-4" />
          </button>
          {pageLinks(page, pages).map((n, i) =>
            n === "gap" ? (
              <span key={`gap-${i}`} aria-hidden className="w-6 text-center text-white/35">
                …
              </span>
            ) : (
              <button
                key={n}
                type="button"
                className={button(n === page)}
                aria-current={n === page ? "page" : undefined}
                aria-label={t("statsView.pageN", { n })}
                onClick={() => onPage(n)}
              >
                {n}
              </button>
            ),
          )}
          <button
            type="button"
            className={button(false)}
            disabled={page === pages}
            onClick={() => onPage(page + 1)}
            aria-label={t("statsView.nextPage")}
          >
            <ChevronRight className="size-4" />
          </button>
        </nav>
      )}
      <label className="flex items-center gap-2 text-xs text-white/45">
        {t("statsView.perPage")}
        <select
          value={size}
          onChange={(e) => onSize(Number(e.target.value))}
          className="h-8 rounded-full bg-white/[0.06] px-2.5 text-sm text-white/80 outline-none focus:ring-2 focus:ring-court-400/50"
        >
          {PAGE_SIZES.map((n) => (
            <option key={n} value={n}>
              {n ? n : t("statsView.allRows")}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

/**
 * A sortable, filterable table of players or teams: filter by team (several at once) and by any number
 * ("points ≥ 20"), choose the columns, and see each value's rank among the
 * rows shown and how the sorted column's rank moved in a week. The state lives in the URL.
 */
export function StatTable({
  kind,
  columns,
  rows,
  teams,
  defaults,
}: {
  kind: "players" | "teams";
  columns: TableColumn[];
  rows: TableRow[];
  teams: TeamOption[];
  defaults: { sort: string; filters: Filter[] };
}) {
  const { t } = useI18n();
  const pathname = usePathname();
  const params = useSearchParams();
  // Read from the URL once; afterwards the table owns its state and mirrors it into the URL.
  const [state, setState] = useState(() => readState(new URLSearchParams(params.toString()), columns, defaults));
  const scroller = useRef<HTMLDivElement>(null);
  const corner = useRef<HTMLTableCellElement>(null);
  // Columns scrolled into view (by focus, say) stop just right of the sticky name column, not under it.
  useEffect(() => {
    const box = scroller.current;
    const cell = corner.current;
    if (!box || !cell) return;
    const observer = new ResizeObserver(() => {
      box.style.scrollPaddingLeft = `${cell.getBoundingClientRect().width}px`;
    });
    observer.observe(cell);
    return () => observer.disconnect();
  }, []);
  const update = (next: Partial<TableState>) => {
    // Any change but turning the page starts again from the first one.
    const merged = { ...state, page: 1, ...next };
    setState(merged);
    const query = writeState(new URLSearchParams(window.location.search), merged, columns, defaults).toString();
    // The URL keeps the view shareable without asking the server for the page again.
    window.history.replaceState(null, "", query ? `${pathname}?${query}` : pathname);
  };
  // The sorted column always shows, even if it isn't among the chosen ones.
  const visible = columns.filter((c) => state.cols.includes(c.key) || c.key === state.sort);
  const filtered = applyFilters(rows, columns, state);
  const sorted = sortRows(filtered, columns, state.sort, state.dir);
  const shown = pageOf(sorted, state.size, state.page);
  const sortIndex = columns.findIndex((c) => c.key === state.sort);
  const sortColumn = columns[sortIndex];
  const rankMaps = new Map(visible.map((c) => [c.key, ranks(filtered, c, columns.indexOf(c))]));
  const moves = sortColumn ? rankChanges(filtered, sortColumn, sortIndex) : new Map<string, number>();
  const label = (key: string) => t(labelKey(key, "short"));
  const setSort = (key: string) =>
    update(
      key === state.sort ? { dir: state.dir === "asc" ? "desc" : "asc" } : { sort: key, dir: defaultDir(columns, key) },
    );

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <TeamPicker teams={teams} chosen={state.teams} onChange={(ids) => update({ teams: ids })} />
        <ColumnPicker columns={columns} chosen={state.cols} onChange={(keys) => update({ cols: keys })} />
        {state.filters.map((f, i) => {
          const text = `${label(f.key)} ${t(f.op === "gte" ? "statsView.atLeast" : "statsView.atMost")} ${f.value}`;
          return (
            <span
              key={`${f.key}-${f.op}-${f.value}`}
              className="text-court-200 flex h-9 items-center gap-1 rounded-full bg-court-400/15 pr-1 pl-3.5 text-sm font-medium ring-1 ring-court-400/40"
            >
              {text}
              <button
                type="button"
                aria-label={t("statsView.remove", { label: text })}
                onClick={() => update({ filters: state.filters.filter((_, j) => j !== i) })}
                className="grid size-7 place-items-center rounded-full hover:bg-white/10"
              >
                <X className="size-3.5" />
              </button>
            </span>
          );
        })}
        <AddFilter
          key={state.sort}
          columns={columns}
          initial={state.sort}
          onAdd={(f) => update({ filters: [...state.filters, f] })}
        />
        <span className="ml-auto text-xs text-white/45 tabular">
          {t("statsView.rows", { shown: sorted.length, total: rows.length })}
        </span>
      </div>

      {sorted.length ? (
        <div ref={scroller} className="-mx-4 scroll-fade-x-end overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <table className="w-full min-w-max border-separate border-spacing-0 text-sm">
            <thead>
              <tr className="text-xs text-white/50">
                <th ref={corner} className="sticky left-0 z-10 bg-ink-900 py-2 pr-3 text-left font-medium">
                  {t(kind === "players" ? "statsView.player" : "statsView.team")}
                </th>
                {sortColumn && (
                  <th aria-hidden className="px-2.5 py-2 text-right font-medium text-court-300 sm:hidden">
                    {label(sortColumn.key)}
                  </th>
                )}
                {visible.map((c) => {
                  const on = c.key === state.sort;
                  return (
                    <th
                      key={c.key}
                      scope="col"
                      aria-sort={on ? (state.dir === "asc" ? "ascending" : "descending") : undefined}
                      className="px-1 py-2 text-right font-medium"
                    >
                      <button
                        type="button"
                        onClick={() => setSort(c.key)}
                        title={t(labelKey(c.key, "long"))}
                        className={cn(
                          "inline-flex items-center gap-0.5 rounded-full px-2 py-1 whitespace-nowrap transition hover:bg-white/10 hover:text-white",
                          on && "bg-court-500/20 text-court-300",
                        )}
                      >
                        {label(c.key)}
                        {on &&
                          (state.dir === "asc" ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {shown.rows.map((row, i) => {
                const move = moves.get(row.id);
                return (
                  <tr key={row.id} className="group">
                    <th
                      scope="row"
                      className="sticky left-0 z-10 border-t border-white/5 bg-ink-900 py-1.5 pr-3 text-left font-medium group-hover:bg-ink-800"
                    >
                      <span className="flex items-center gap-2">
                        <span className="w-6 text-right text-xs text-white/40 tabular-nums">{shown.start + i + 1}</span>
                        <span
                          className={cn(
                            "w-7 text-[11px] font-semibold tabular-nums",
                            move === undefined ? "" : move > 0 ? "text-mint-400" : "text-rose-400",
                          )}
                          title={move === undefined ? undefined : t("statsView.weekChange")}
                        >
                          {move === undefined ? "" : `${move > 0 ? "▲" : "▼"}${Math.abs(move)}`}
                        </span>
                        <span
                          className={cn(
                            "relative hidden shrink-0 overflow-hidden bg-white/8 sm:block",
                            kind === "players" ? "size-7 rounded-full" : "size-6",
                          )}
                        >
                          {row.image && (
                            <Image
                              src={row.image}
                              alt=""
                              fill
                              sizes="28px"
                              unoptimized={kind === "teams"}
                              className={kind === "players" ? "object-cover object-top" : "object-contain"}
                            />
                          )}
                        </span>
                        <Link href={row.href} className="max-w-[7.5rem] truncate hover:text-court-300 sm:max-w-[14rem]">
                          {row.name}
                        </Link>
                        {row.teamLabel && (
                          <span data-team className="hidden text-xs text-white/40 sm:inline">
                            {row.teamLabel}
                          </span>
                        )}
                      </span>
                    </th>
                    {sortColumn && (
                      // On phones the sorted value also sits next to the name, visible without scrolling (screen readers get the real column).
                      <td
                        aria-hidden
                        className="border-t border-white/5 bg-court-500/[0.06] px-2.5 py-1.5 text-right font-semibold whitespace-nowrap tabular-nums sm:hidden"
                      >
                        {row.values[sortIndex] == null
                          ? "-"
                          : formatValue(row.values[sortIndex] as number, sortColumn.format)}
                      </td>
                    )}
                    {visible.map((c) => {
                      const v = row.values[columns.indexOf(c)];
                      const rank = rankMaps.get(c.key)?.get(row.id);
                      return (
                        <td
                          key={c.key}
                          className={cn(
                            "border-t border-white/5 px-2.5 py-1.5 text-right whitespace-nowrap tabular-nums group-hover:bg-ink-800",
                            c.key === state.sort && "bg-court-500/[0.06]",
                          )}
                        >
                          {v === null || v === undefined ? (
                            <span className="text-white/30">-</span>
                          ) : (
                            <>
                              <span className="font-semibold">{formatValue(v, c.format)}</span>
                              {rank !== undefined && !unranked.has(c.key) && (
                                <span
                                  className={cn(
                                    "ml-1.5 inline-block w-6 text-left text-xs",
                                    rankTone(rank, filtered.length),
                                  )}
                                >
                                  {rank}
                                </span>
                              )}
                            </>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="py-6 text-center text-white/50">{t("statsView.noRows")}</p>
      )}
      {sorted.length > 0 && (
        <Pager
          page={shown.page}
          pages={shown.pages}
          size={state.size}
          first={shown.start + 1}
          last={shown.start + shown.rows.length}
          total={sorted.length}
          onPage={(page) => {
            update({ page });
            // Back to the top of the table, so the new page reads from its first row.
            scroller.current?.scrollIntoView({ block: "nearest" });
          }}
          onSize={(size) => update({ size })}
        />
      )}
    </div>
  );
}
