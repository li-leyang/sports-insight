import { PageHeader } from "@/components/ui/page-header";
import { ViewTabs } from "@/components/ui/view-tabs";
import type { Locale } from "@/i18n/config";
import { localePath } from "@/i18n/paths";
import type { Translate } from "@/i18n/translator";

/** The Prep tab's title and its two views: the next game, and the archive of games that are over. */
export function PrepTabHeader({ view, locale, t }: { view: "next" | "archive"; locale: Locale; t: Translate }) {
  return (
    <>
      <PageHeader title={t("prepTab.title")} subtitle={t("prepTab.subtitle")} className="mb-5" />
      <div className="mb-6">
        <ViewTabs
          label={t("prepTab.views")}
          tabs={[
            { href: localePath(locale, "/prep"), label: t("prepTab.next"), current: view === "next" },
            { href: localePath(locale, "/prep/archive"), label: t("prepTab.archive"), current: view === "archive" },
          ]}
        />
      </div>
    </>
  );
}
