import { Lock } from "lucide-react";
import Link from "next/link";
import { TimeAgo } from "@/components/ui/time-ago";
import { Pieces } from "@/features/transactions/components/transaction-list";
import type { Locale } from "@/i18n/config";
import { localePath } from "@/i18n/paths";
import type { Translate } from "@/i18n/translator";
import { cn } from "@/lib/cn";
import type { InjuryLine, SourceChip, StoryView } from "../api";
import { storyAnchor } from "../model";
import { Tag } from "./section";

const external = { target: "_blank", rel: "noopener noreferrer" } as const;

function Chip({ source, t }: { source: SourceChip; t: Translate }) {
  const body = (
    <>
      {source.paywalled && <Lock className="size-3" aria-label={t("brief.paywalled")} />}
      {source.name}
    </>
  );
  const style =
    "inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2 py-0.5 text-xs font-medium text-white/65";
  return source.url ? (
    <a href={source.url} {...external} className={cn(style, "hover:bg-white/10 hover:text-white")}>
      {body}
    </a>
  ) : (
    <span className={style}>{body}</span>
  );
}

/** "库明加（森林狼）肩部：每日观察 → 缺阵" */
export function InjuryText({ line, t }: { line: InjuryLine; t: Translate }) {
  return (
    <>
      {line.part && <span className="text-white/55">{line.part} · </span>}
      {line.from ?? t("brief.notListed")} →{" "}
      <span className="font-semibold text-white">{line.to ?? t("brief.cleared")}</span>
    </>
  );
}

/**
 * Stories, most important first: the heaviest source's English headline with its outlet named, a report marked as
 * one, in Chinese what ESPN's records say, every outlet with it as a link, and who broke it.
 */
export function StoryList({ stories, locale, t }: { stories: StoryView[]; locale: Locale; t: Translate }) {
  return (
    <ol className="grid gap-1">
      {stories.map((s, i) => {
        const others = s.sources.slice(1);
        return (
          <li
            key={s.id}
            // A notification about the story opens News at it (src/features/push/payload.ts).
            id={storyAnchor(s.id)}
            className={cn(
              "grid scroll-mt-24 gap-1.5 py-3 first:pt-0 last:pb-0 target:rounded-xl target:bg-court-500/[0.08]",
              i > 0 && "border-t border-white/[0.06]",
            )}
          >
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-white/50">
              {s.report ? (
                <Tag className="bg-amber-400/15 text-amber-300">{t("brief.report")}</Tag>
              ) : s.topic === "trade" || s.topic === "signing" || s.topic === "release" || s.topic === "extension" ? (
                <Tag className="bg-emerald-400/15 text-emerald-300">{t("brief.official")}</Tag>
              ) : null}
              {s.mine && <Tag className="bg-court-500/15 text-court-300">{t("brief.forYou")}</Tag>}
              <span className="font-medium text-white/65">{s.source.name}</span>
              <span aria-hidden>·</span>
              <TimeAgo at={s.lastAt} />
            </div>
            <h3 className="text-[15px] leading-snug font-semibold text-pretty sm:text-base" lang="en">
              {s.url ? (
                <a href={s.url} {...external} className="hover:text-court-300">
                  {s.headline}
                </a>
              ) : (
                s.headline
              )}
            </h3>
            {s.structured && (
              <p className="text-sm leading-relaxed text-white/75">
                {"pieces" in s.structured ? (
                  <Pieces pieces={s.structured.pieces} locale={locale} />
                ) : (
                  <>
                    <Link
                      href={localePath(locale, `/players/${s.structured.injury.player.id}`)}
                      className="font-medium text-white hover:text-court-300"
                    >
                      {s.structured.injury.player.name}
                    </Link>
                    <span className="text-white/55">（{s.structured.injury.team}）</span>
                    <InjuryText line={s.structured.injury} t={t} />
                  </>
                )}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-white/50">
              {s.players.map((p) => (
                <Link
                  key={p.id}
                  href={localePath(locale, `/players/${p.id}`)}
                  className="rounded-full bg-court-500/10 px-2 py-0.5 font-medium text-court-300 hover:bg-court-500/20"
                >
                  {p.name}
                </Link>
              ))}
              {others.length > 0 && (
                <>
                  <span className="ml-0.5">{t("brief.alsoFrom")}</span>
                  {others.slice(0, 5).map((c) => (
                    <Chip key={c.name} source={c} t={t} />
                  ))}
                  {others.length > 5 && <span>+{others.length - 5}</span>}
                </>
              )}
              {s.credit && (
                <span className="basis-full sm:basis-auto">{t("brief.firstReported", { name: s.credit })}</span>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
