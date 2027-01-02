"use client";

import { History, PlugZap, ShieldAlert, Sparkles, Trash2, Wand2 } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Field, Input, Textarea } from "@/components/ui/field";
import { useOffline } from "@/features/pwa/offline-status";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { deletePrepAction } from "../actions";
import { readEvents, type FailureCode, type PrepEvent } from "../events";
import {
  DEFAULT_INPUT,
  INTERVIEWEES,
  MONOLOGUE_LENGTHS,
  NOTES_MAX,
  prepInputSchema,
  TONE_NOTE_MAX,
  TONES,
  type PrepInput,
} from "../inputs";
import { modelName, type Provider } from "../provider";
import { PREPS_PER_HOUR, type Quota } from "../quota";
import type { PrepSummary, SavedPrep } from "../store";
import { loadPrepMarkdown, PrepResult, type ResultView } from "./prep-result";

export interface WorkbenchProps {
  gameId: string;
  /** The provider the server writes with, or undefined when no model's key is set. */
  provider?: Provider;
  /** Prefilled from the game, shown in the form. */
  matchup: string;
  tipOff: string;
  list: PrepSummary[];
  open?: SavedPrep;
  quota: Quota;
  timeZone: string;
  /**
   * A stand-in while her preps load: the same form, inert, and an empty result, so the page doesn't move when
   * the real one streams in.
   */
  loading?: boolean;
}

const savedView = (prep: SavedPrep): ResultView => ({
  content: prep.content,
  sources: prep.sources,
  knownUrls: prep.knownUrls,
  searches: prep.searches,
  phase: prep.status === "running" ? "writing" : prep.status,
  reason: prep.error,
  createdAt: prep.createdAt,
  model: prep.model,
  webSearch: prep.webSearch,
});

/** Google's terms for the Gemini API's free ("unpaid") tier: how it uses what is sent. */
const GEMINI_TERMS_URL = "https://aistudio.google.com/docs/terms#data-use-unpaid";

/** Failures where the provider turned the run away before writing: nothing is saved and the run is given back. */
const TURNED_AWAY: FailureCode[] = ["provider_quota", "provider_busy"];

function Chip({
  type,
  name,
  checked,
  onChange,
  children,
}: {
  type: "radio" | "checkbox";
  name: string;
  checked: boolean;
  onChange: () => void;
  children: ReactNode;
}) {
  return (
    <label
      className={cn(
        "relative inline-flex h-9 cursor-pointer items-center rounded-full px-3.5 text-sm font-semibold whitespace-nowrap transition select-none has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-court-400",
        checked ? "bg-white text-ink-950" : "bg-white/[0.06] text-white/70 hover:bg-white/10 hover:text-white",
      )}
    >
      <input type={type} name={name} checked={checked} onChange={onChange} className="sr-only" />
      {children}
    </label>
  );
}

/** The form, the prep being written or opened, and her earlier preps for this game. */
export function PrepWorkbench(props: WorkbenchProps) {
  const { gameId, provider, matchup, tipOff, list, open, timeZone, loading } = props;
  const configured = provider !== undefined;
  const { t, locale } = useI18n();
  const router = useRouter();
  const pathname = usePathname();
  // Offline (or a copy kept for offline): her preps open, but writing one waits for the connection.
  const { offline } = useOffline();
  // A prep opened from the history fills the form with its choices, ready to write again (the page keys this
  // component by the open prep, so opening another starts it afresh).
  const [input, setInput] = useState<PrepInput>(open?.input ?? DEFAULT_INPUT);
  const [live, setLive] = useState<ResultView | undefined>();
  const [problem, setProblem] = useState<{ code: FailureCode; retryAt?: string } | undefined>();
  const [, startTransition] = useTransition();
  // Runs started here since the page loaded, so the quota counts them before the page reloads it.
  const [started, setStarted] = useState(0);
  const quota = {
    hourLeft: Math.max(0, props.quota.hourLeft - started),
    dayLeft: Math.max(0, props.quota.dayLeft - started),
  };
  const running = live !== undefined && ["grounding", "researching", "writing"].includes(live.phase);
  const pending = useRef("");
  const resultRef = useRef<HTMLDivElement>(null);

  const valid = prepInputSchema.safeParse(input).success;
  const outOfRuns = quota.hourLeft === 0 || quota.dayLeft === 0;

  async function generate() {
    loadPrepMarkdown();
    setProblem(undefined);
    pending.current = "";
    setLive({ content: "", sources: [], knownUrls: [], searches: [], phase: "grounding" });
    // On phones the result is below the form: bring it into view.
    if (!window.matchMedia("(min-width: 1024px)").matches) {
      requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }
    let response: Response;
    try {
      response = await fetch(`/api/games/${gameId}/prep`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input),
      });
    } catch {
      setLive(undefined);
      setProblem({ code: "api" });
      return;
    }
    if (!response.ok || !response.body) {
      const body = (await response.json().catch(() => ({}))) as { error?: FailureCode; retryAt?: string };
      setLive(undefined);
      setProblem({ code: body.error ?? "api", retryAt: body.retryAt });
      return;
    }
    let id: string | undefined;
    let ended = false;
    // Text arrives in many small pieces; the page takes them in once a frame.
    let frame = 0;
    const flushText = () => {
      frame = 0;
      const text = pending.current;
      pending.current = "";
      if (text) setLive((v) => v && { ...v, content: v.content + text });
    };
    const onEvent = (event: PrepEvent) => {
      if (event.type === "text") {
        pending.current += event.text;
        frame ||= requestAnimationFrame(flushText);
        return;
      }
      flushText();
      if (event.type === "started") {
        id = event.id;
        setStarted((n) => n + 1);
      }
      if (event.type === "done" || event.type === "error") ended = true;
      if (event.type === "error" && TURNED_AWAY.includes(event.code)) {
        // Nothing was written and the server gave the run back: say why, and leave the page as it was.
        id = undefined;
        setStarted((n) => n - 1);
        setProblem({ code: event.code, retryAt: event.retryAt });
        setLive(undefined);
        return;
      }
      setLive((v) => {
        if (!v) return v;
        switch (event.type) {
          case "started":
            return { ...v, createdAt: event.createdAt };
          case "phase":
            return { ...v, phase: event.phase };
          case "model":
            // Without web search there is no research step: it goes straight to writing.
            return {
              ...v,
              model: event.model,
              webSearch: event.webSearch,
              phase: !event.webSearch && v.phase === "researching" ? "writing" : v.phase,
            };
          case "search":
            return { ...v, searches: [...v.searches, event.query] };
          case "reset":
            return { ...v, content: "" };
          case "content":
            return { ...v, content: event.text };
          case "sources":
            return { ...v, sources: event.sources, knownUrls: event.knownUrls };
          case "done":
            return { ...v, phase: event.status, reason: event.reason };
          case "error":
            return { ...v, phase: "failed", reason: event.code };
          default:
            return v;
        }
      });
    };
    try {
      await readEvents(response.body, onEvent);
    } catch {
      // The connection dropped; the run carries on on the server and is saved.
    }
    if (frame) cancelAnimationFrame(frame);
    flushText();
    if (!ended) setLive((v) => v && { ...v, phase: "partial", reason: "interrupted" });
    // Open the saved copy, so a reload shows the same and the history lists it.
    if (id) {
      const saved = id;
      startTransition(() => {
        router.replace(`${pathname}?prep=${saved}`, { scroll: false });
        router.refresh();
      });
    }
  }

  const view = live ?? (open ? savedView(open) : undefined);
  const set = <K extends keyof PrepInput>(key: K, value: PrepInput[K]) => setInput((i) => ({ ...i, [key]: value }));
  const retryTime =
    problem?.retryAt &&
    new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : "en-US", {
      hour: "numeric",
      minute: "2-digit",
      timeZone,
    }).format(new Date(problem.retryAt));

  const form = (
    <Card>
      <CardHeader title={t("prep.title")} icon={<Sparkles className="size-4" />} />
      {!configured && (
        <div className="mb-5 flex gap-3 rounded-2xl bg-gold-400/10 px-4 py-3 text-sm text-gold-400" role="note">
          <PlugZap className="mt-0.5 size-4 shrink-0" />
          <span>
            <span className="block font-semibold">{t("prep.notConfigured")}</span>
            <span className="text-white/65">{t("prep.notConfiguredBody")}</span>
          </span>
        </div>
      )}
      <form
        className="grid grid-cols-1 gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid && configured && !running && !offline) void generate();
        }}
      >
        <dl className="grid grid-cols-1 gap-2 rounded-2xl bg-white/[0.04] px-4 py-3 text-sm">
          <div className="flex gap-3">
            <dt className="w-16 shrink-0 text-white/50">{t("prep.matchup")}</dt>
            <dd className="min-w-0 font-semibold">{matchup}</dd>
          </div>
          <div className="flex gap-3">
            <dt className="w-16 shrink-0 text-white/50">{t("prep.tipOff")}</dt>
            <dd className="min-w-0 font-semibold">{tipOff}</dd>
          </div>
        </dl>

        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium text-white/70">{t("prep.length")}</legend>
          <div className="flex flex-wrap gap-1.5">
            {MONOLOGUE_LENGTHS.map((l) => (
              <Chip key={l} type="radio" name="length" checked={input.length === l} onChange={() => set("length", l)}>
                <span className="tabular">{l}</span>
              </Chip>
            ))}
            <Chip type="radio" name="length" checked={input.length === "all"} onChange={() => set("length", "all")}>
              {t("prep.lengthAll")}
            </Chip>
          </div>
          {input.length === "all" && <p className="text-xs text-white/50">{t("prep.lengthAllHint")}</p>}
        </fieldset>

        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium text-white/70">{t("prep.tone")}</legend>
          <div className="flex flex-wrap gap-1.5">
            {TONES.map((tone) => (
              <Chip
                key={tone}
                type="radio"
                name="tone"
                checked={input.tone === tone}
                onChange={() => set("tone", tone)}
              >
                {t(`prep.tones.${tone}`)}
              </Chip>
            ))}
          </div>
          <Input
            aria-label={t("prep.toneNote")}
            placeholder={t("prep.toneNotePlaceholder")}
            value={input.toneNote}
            maxLength={TONE_NOTE_MAX}
            onChange={(e) => set("toneNote", e.target.value)}
          />
        </fieldset>

        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium text-white/70">{t("prep.interviewees")}</legend>
          <div className="flex flex-wrap gap-1.5">
            {INTERVIEWEES.map((who) => (
              <Chip
                key={who}
                type="checkbox"
                name="interviewees"
                checked={input.interviewees.includes(who)}
                onChange={() =>
                  set(
                    "interviewees",
                    input.interviewees.includes(who)
                      ? input.interviewees.filter((x) => x !== who)
                      : INTERVIEWEES.filter((x) => x === who || input.interviewees.includes(x)),
                  )
                }
              >
                {t(`prep.who.${who}`)}
              </Chip>
            ))}
          </div>
          {input.interviewees.length === 0 && <p className="text-xs text-rose-400">{t("prep.pickOne")}</p>}
        </fieldset>

        <Field label={t("prep.notes")} hint={t("prep.notesHint")}>
          <Textarea
            value={input.notes}
            maxLength={NOTES_MAX}
            rows={5}
            placeholder={t("prep.notesPlaceholder")}
            onChange={(e) => set("notes", e.target.value)}
          />
          <span className="-mt-1 text-right text-xs text-white/40 tabular">
            {input.notes.length} / {NOTES_MAX}
          </span>
        </Field>

        {provider === "gemini" && (
          <p role="note" className="-mt-2 flex gap-2.5 rounded-2xl bg-white/[0.04] px-3.5 py-3 text-xs/5 text-white/60">
            <ShieldAlert className="mt-0.5 size-4 shrink-0 text-gold-400" aria-hidden />
            <span>
              {t("prep.freeTierNotice")}{" "}
              <a
                href={GEMINI_TERMS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-sky-400 underline-offset-2 hover:underline"
              >
                {t("prep.freeTierTerms")}
              </a>
            </span>
          </p>
        )}

        <div className="grid gap-2">
          <Button
            type="submit"
            size="lg"
            disabled={loading || !configured || !valid || running || outOfRuns || offline}
          >
            <Wand2 className="size-5" />
            {running ? t("prep.generating") : open || live ? t("prep.regenerate") : t("prep.generate")}
          </Button>
          {configured && (
            <p className={cn("text-center text-xs text-white/50", loading && "invisible", offline && "text-gold-400")}>
              {offline
                ? t("offline.prepNote")
                : outOfRuns
                  ? t("prep.quotaOut")
                  : t("prep.quota", { n: quota.hourLeft, max: PREPS_PER_HOUR, day: quota.dayLeft })}
            </p>
          )}
          {problem && (
            <p role="alert" className="rounded-2xl bg-rose-400/10 px-4 py-3 text-sm text-rose-400">
              {t(`prep.errors.${problem.code}`, { time: retryTime ?? "" })}
            </p>
          )}
        </div>
      </form>
    </Card>
  );

  const history = list.length > 0 && (
    <Card>
      <CardHeader title={t("prep.history", { n: list.length })} icon={<History className="size-4" />} />
      <ul className="grid grid-cols-1 gap-1">
        {list.map((item) => {
          const current = open?.id === item.id && !live;
          const when = new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : "en-US", {
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
            timeZone,
          }).format(new Date(item.createdAt));
          return (
            <li key={item.id} className="flex items-center gap-1">
              <Link
                href={`${pathname}?prep=${item.id}`}
                scroll={false}
                aria-current={current ? "true" : undefined}
                className={cn(
                  "flex min-w-0 flex-1 items-center gap-3 rounded-2xl px-3 py-2.5 transition",
                  current ? "bg-white/10" : "hover:bg-white/[0.06]",
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{when}</span>
                  <span className="block truncate text-xs text-white/50">
                    {[
                      item.input.length === "all" ? t("prep.lengthAll") : item.input.length,
                      t(`prep.tones.${item.input.tone}`),
                      item.model && modelName(item.model),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                    item.status === "done"
                      ? "bg-mint-400/15 text-mint-400"
                      : item.status === "running"
                        ? "bg-sky-400/15 text-sky-400"
                        : "bg-gold-400/15 text-gold-400",
                  )}
                >
                  {t(`prep.status.${item.status}`)}
                </span>
              </Link>
              <form
                action={async () => {
                  await deletePrepAction(item.id);
                  if (open?.id === item.id) router.replace(pathname, { scroll: false });
                }}
              >
                <Button
                  type="submit"
                  variant="ghost"
                  size="icon"
                  disabled={offline}
                  className="size-9 text-white/40"
                  aria-label={t("prep.delete", { time: when })}
                >
                  <Trash2 className="size-4" />
                </Button>
              </form>
            </li>
          );
        })}
      </ul>
    </Card>
  );

  return (
    <div
      inert={loading}
      aria-busy={loading || undefined}
      className={cn(
        "grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]",
        loading && "animate-pulse",
      )}
    >
      <div className="grid grid-cols-1 gap-6 lg:sticky lg:top-24">
        {form}
        <div className="hidden lg:block">{history}</div>
      </div>
      <div ref={resultRef} className="grid min-w-0 scroll-mt-24 grid-cols-1 gap-6">
        {view ? (
          <PrepResult view={view} timeZone={timeZone} />
        ) : (
          <Card className="grid place-items-center gap-3 px-6 py-16 text-center">
            <span className="grid size-16 place-items-center rounded-full bg-white/5 text-court-400">
              <Sparkles className="size-7" />
            </span>
            <h3 className="text-lg font-semibold">{t("prep.emptyTitle")}</h3>
            <p className="max-w-md text-white/55">{t("prep.emptyBody")}</p>
          </Card>
        )}
        <div className="lg:hidden">{history}</div>
      </div>
    </div>
  );
}
