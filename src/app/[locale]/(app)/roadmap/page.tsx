import type { Metadata } from "next";
import {
  Plane,
  Radio,
  Shirt,
  Smartphone,
  MessageSquareText,
  NotebookPen,
  TrendingUp,
  UserRound,
  WandSparkles,
  type LucideIcon,
} from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("roadmap.title") };
}

const ITEMS: {
  key: "interview" | "live" | "travel" | "trends" | "voice" | "app" | "feedback" | "players" | "style";
  icon: LucideIcon;
}[] = [
  { key: "interview", icon: UserRound },
  { key: "live", icon: Radio },
  { key: "travel", icon: Plane },
  { key: "trends", icon: TrendingUp },
  { key: "voice", icon: WandSparkles },
  { key: "app", icon: Smartphone },
  { key: "feedback", icon: MessageSquareText },
  { key: "players", icon: NotebookPen },
  { key: "style", icon: Shirt },
];

/** What is planned next, so she knows what is coming and what isn't there yet. */
export default async function RoadmapPage() {
  const t = await getT();
  return (
    <>
      <PageHeader title={t("roadmap.title")} subtitle={t("roadmap.subtitle")} />
      <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {ITEMS.map(({ key, icon: Icon }) => (
          <li key={key} className="flex gap-4 rounded-[var(--radius-card)] glass p-5">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-white/5 text-court-400">
              <Icon className="size-5" aria-hidden />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <h2 className="font-semibold text-white">{t(`roadmap.items.${key}.title`)}</h2>
                <span className="rounded-full bg-white/5 px-2 py-0.5 text-xs text-white/55">
                  {t("roadmap.planned")}
                </span>
              </div>
              <p className="mt-1 text-sm leading-relaxed text-white/60">{t(`roadmap.items.${key}.body`)}</p>
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}
