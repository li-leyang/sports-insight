import { MessageSquareQuote, Play } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { TimeAgo } from "@/components/ui/time-ago";
import { intlLocale, type Locale } from "@/i18n/config";
import { localePath } from "@/i18n/paths";
import type { Translate } from "@/i18n/translator";
import { modelName } from "@/lib/ai/model-name";
import { cn } from "@/lib/cn";
import type { CommentatorsView, RunStamp, TakeView } from "../api";
import { BriefSection, foldOf } from "./section";
import { dateTimeFormat } from "@/lib/intl";

const external = { target: "_blank", rel: "noopener noreferrer" } as const;

/** "SAS" for Stephen A. Smith, "BW" for Brian Windhorst, "HC" for The Hoop Collective. */
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter((w) => /^[\p{L}\p{N}]/u.test(w) && !/^the$/i.test(w))
    .map((w) => w[0])
    .slice(0, 3)
    .join("")
    .toUpperCase();

/** One take: what was argued, the speaker's words, who it is about, and the episode at that moment. */
function Take({ take, locale, t }: { take: TakeView; locale: Locale; t: Translate }) {
  const chips = [
    ...take.players.map((p) => ({ key: `p${p.id}`, name: p.name, href: `/players/${p.id}` })),
    ...take.teams.map((x) => ({ key: `t${x.id}`, name: x.name, href: `/teams/${x.id}` })),
  ];
  return (
    <li className="grid grid-cols-1 gap-2 rounded-2xl bg-white/[0.04] p-3">
      <p className="text-sm leading-relaxed text-pretty text-white/85" lang={locale === "zh" ? "zh-CN" : "en"}>
        {take.summary}
      </p>
      {take.quote && (
        <blockquote
          lang="en"
          className="border-l-2 border-court-400/60 pl-2.5 text-[13px] leading-snug text-white/60 italic"
        >
          “{take.quote}”
        </blockquote>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        {chips.length > 0 && (
          <span className="flex min-w-0 flex-wrap gap-1">
            {chips.map((c) => (
              <Link
                key={c.key}
                href={localePath(locale, c.href)}
                className="max-w-36 truncate rounded-full bg-white/[0.06] px-2 py-0.5 text-[11px] text-white/65 hover:text-court-300"
              >
                {c.name}
              </Link>
            ))}
          </span>
        )}
        {/* On a narrow phone the show's name gives way, never the day or the moment to listen from (a long name, a
            few days back and over an hour in don't fit 320px whole). */}
        <span className="ml-auto flex max-w-full min-w-0 items-center gap-1.5 text-xs text-white/45">
          {take.person !== take.show && (
            <span className="max-w-40 min-w-0 truncate" title={take.episodeTitle}>
              {take.show}
            </span>
          )}
          {take.person !== take.show && <span aria-hidden>·</span>}
          <TimeAgo at={take.publishedAt} className="shrink-0 whitespace-nowrap" />
          <a
            href={take.url}
            {...external}
            title={`${take.episodeTitle} · ${t("brief.listenAt", { time: take.time })}`}
            aria-label={t("brief.listenAt", { time: take.time })}
            className="ml-1 inline-flex shrink-0 items-center gap-1 rounded-full bg-court-400/15 px-2 py-0.5 font-medium whitespace-nowrap text-court-300 tabular hover:bg-court-400/25"
          >
            <Play className="size-3 fill-current" aria-hidden />
            {take.time}
          </a>
        </span>
      </div>
    </li>
  );
}

/**
 * 评论员观点: what Stephen A. Smith, Brian Windhorst and the other shows' voices argued in their latest episodes,
 * grouped by person, each take with the moment to listen from. Marked as AI-generated, with the model.
 */
export function CommentatorsCard({
  view,
  updatedAt,
  locale,
  t,
  more = true,
  title,
  id = "commentators",
  folded,
  className,
}: {
  view: CommentatorsView;
  updatedAt?: RunStamp;
  locale: Locale;
  t: Translate;
  more?: boolean;
  title?: string;
  id?: string;
  /** Foldable (Today), and whether she left it folded. */
  folded?: boolean;
  className?: string;
}) {
  const takes = view.groups.reduce((n, g) => n + g.takes.length, 0);
  const time =
    view.generatedAt &&
    dateTimeFormat(intlLocale[locale], {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(view.generatedAt));
  return (
    <BriefSection
      id={id}
      className={className}
      fold={foldOf(
        id,
        folded,
        takes
          ? [
              t("fold.takes", { n: takes }),
              view.groups
                .map((g) => g.person)
                .slice(0, 3)
                .join(", "),
            ]
          : [],
      )}
      title={title ?? t("brief.commentators")}
      icon={<MessageSquareQuote className="size-4" />}
      updatedAt={updatedAt}
      cadence="hours"
      // The hourly job looks for new episodes and often finds none: "checked 10 min ago · latest episode 5 hr ago".
      verb="checked"
      latest={view.latestEpisodeAt ? { at: view.latestEpisodeAt, label: "brief.latestEpisode" } : undefined}
      more={more ? { href: localePath(locale, "/news#commentators"), label: t("brief.allTakes") } : undefined}
    >
      {view.groups.length ? (
        <>
          <div className="grid gap-5">
            {view.groups.map((g) => (
              <section key={g.person} aria-label={g.person} className="grid gap-2">
                <div className="flex items-center gap-2">
                  <span
                    aria-hidden
                    className={cn(
                      "grid size-7 shrink-0 place-items-center rounded-full text-[11px] font-bold",
                      g.featured ? "bg-gold-400/15 text-gold-400" : "bg-white/[0.07] text-white/60",
                    )}
                  >
                    {initials(g.person)}
                  </span>
                  <h3 className="truncate text-sm font-semibold" lang="en">
                    {g.person}
                  </h3>
                </div>
                <ul className="grid gap-2">
                  {g.takes.map((take) => (
                    <Take key={take.key} take={take} locale={locale} t={t} />
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <p className="mt-4 text-xs leading-relaxed text-pretty text-white/40">
            {view.model && time
              ? t("brief.takesAi", { model: modelName(view.model), time })
              : t("brief.takesAiNoModel")}
          </p>
        </>
      ) : (
        <EmptyState icon={<MessageSquareQuote />} title={t("brief.noTakes")} body={t("brief.noTakesBody")} />
      )}
    </BriefSection>
  );
}
