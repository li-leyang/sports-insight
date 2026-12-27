import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { GlossaryView } from "@/features/glossary/components/glossary-view";
import { GLOSSARY_CATEGORIES, type GlossaryCategory } from "@/features/glossary/terms";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("glossary.title") };
}

/** Basketball tactics and terms in English and Chinese, searchable in both. */
export default async function GlossaryPage({ searchParams }: PageProps<"/[locale]/glossary">) {
  const t = await getT();
  return (
    <div className="grid grid-cols-1">
      <PageHeader title={t("glossary.title")} subtitle={t("glossary.subtitle")} />
      <Suspense fallback={<Skeleton className="h-[640px] rounded-[var(--radius-card)]" />}>
        <GlossaryFromQuery searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function GlossaryFromQuery({ searchParams }: Pick<PageProps<"/[locale]/glossary">, "searchParams">) {
  const { q, cat, both } = await searchParams;
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const category = first(cat);
  return (
    <GlossaryView
      initial={{
        q: first(q) ?? "",
        category: GLOSSARY_CATEGORIES.includes(category as GlossaryCategory)
          ? (category as GlossaryCategory)
          : undefined,
        both: first(both) === "1",
      }}
    />
  );
}
