import { ChevronDown, Globe, Languages, Lock } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/card";
import { getLocale, getT } from "@/i18n/server";
import { modelName } from "@/lib/ai/model-name";
import { formatDay } from "@/lib/format";
import { optionalRead } from "@/lib/supabase/optional";
import { sourceOf } from "../sources";
import { readPlayerReports } from "../store";
import { dateTimeFormat } from "@/lib/intl";

const external = { target: "_blank", rel: "noopener noreferrer" } as const;

/** The day an instant falls on in a time zone, `YYYY-MM-DD`. */
const dayIn = (iso: string, timeZone: string) => dateTimeFormat("en-CA", { timeZone }).format(new Date(iso));

/**
 * "Public reports": what reputable outlets published about a player off the court (the brief's items the news job
 * classed as off-court and tagged with him), each with its outlet, day and link. Only what was published: no rumor
 * sites, no social media, nothing written by a model but the marked translation of a headline.
 */
export async function PlayerReports({ player, timeZone }: { player: string; timeZone: string }) {
  const [read, locale, t] = await Promise.all([
    optionalRead(`off-court reports for ${player}`, () => readPlayerReports(player), []),
    getLocale(),
    getT(),
  ]);
  return (
    <Card>
      <CardHeader title={t("playerNotes.publicTitle")} icon={<Globe className="size-4" />} className="mb-1" />
      <p className="mb-4 text-xs text-white/45">{t("playerNotes.publicHint")}</p>
      {read.failed ? (
        <p className="text-sm text-white/55">{t("playerNotes.publicFailed")}</p>
      ) : read.data.length === 0 ? (
        <p className="text-sm text-white/55">{t("playerNotes.publicEmpty")}</p>
      ) : (
        <ol className="divide-y divide-white/[0.06]">
          {read.data.map((item) => {
            const source = sourceOf(item.source);
            const zh = locale === "zh" ? item.zh : undefined;
            return (
              <li key={item.id} className="grid gap-1.5 py-3 first:pt-0 last:pb-0" data-testid="public-report">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-white/50">
                  <span className="inline-flex items-center gap-1 font-medium text-white/65">
                    {item.paywalled && <Lock className="size-3" aria-label={t("brief.paywalled")} />}
                    {source ? (locale === "zh" ? source.zh : source.name) : item.source}
                  </span>
                  <span aria-hidden>·</span>
                  <time dateTime={item.publishedAt} className="tabular">
                    {formatDay(dayIn(item.publishedAt, timeZone), locale, { weekday: undefined, year: "numeric" })}
                  </time>
                </div>
                <h3 className="text-[15px] leading-snug font-semibold text-pretty" lang={zh ? "zh-CN" : "en"}>
                  <a href={item.url} {...external} className="hover:text-court-300">
                    {zh?.title ?? item.title}
                  </a>
                </h3>
                {zh && (
                  <details className="group/original text-xs text-white/45">
                    <summary
                      className="inline-flex cursor-pointer list-none items-center gap-1 rounded-full select-none hover:text-white/70 [&::-webkit-details-marker]:hidden"
                      title={zh.model ? modelName(zh.model) : undefined}
                    >
                      <Languages className="size-3" aria-hidden />
                      {t("brief.aiTranslated")}
                      <span aria-hidden>·</span>
                      <span className="group-open/original:hidden">{t("brief.original")}</span>
                      <span className="hidden group-open/original:inline">{t("brief.hideOriginal")}</span>
                      <ChevronDown className="size-3 transition-transform group-open/original:rotate-180" aria-hidden />
                    </summary>
                    <p className="mt-1.5 text-[13px] leading-snug text-pretty text-white/60" lang="en">
                      {item.title}
                    </p>
                  </details>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}
