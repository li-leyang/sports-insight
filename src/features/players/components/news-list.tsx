import { ExternalLink } from "lucide-react";
import type { Locale } from "@/i18n/config";
import { intlLocale } from "@/i18n/config";
import type { NewsItem } from "@/lib/nba/types";
import { dateTimeFormat } from "@/lib/intl";

export function NewsList({ news, locale }: { news: NewsItem[]; locale: Locale }) {
  const fmt = dateTimeFormat(intlLocale[locale], { month: "short", day: "numeric" });
  return (
    <ul className="grid gap-1">
      {news.slice(0, 5).map((n) => (
        <li key={n.id}>
          <a
            href={n.url}
            target="_blank"
            rel="noreferrer"
            className="group flex items-start gap-3 rounded-2xl p-2 transition hover:bg-white/5"
          >
            <span className="min-w-0 flex-1">
              <span className="block font-medium group-hover:text-court-300">{n.headline}</span>
              <span className="mt-0.5 block text-xs text-white/45">{fmt.format(new Date(n.published))}</span>
            </span>
            <ExternalLink className="mt-1 size-4 shrink-0 text-white/30" />
          </a>
        </li>
      ))}
    </ul>
  );
}
