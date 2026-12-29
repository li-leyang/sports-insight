import { Card } from "@/components/ui/card";
import type { Translate } from "@/i18n/translator";

/** The terms each view uses, in order. */
const TERMS = {
  teams: ["cap", "minimum", "tax", "firstApron", "secondApron", "deadMoney", "twoWay", "estimate"],
  players: ["playerOption", "teamOption", "mutualOption", "guarantee", "ufa", "rfa", "rookieScale", "twoWay"],
} as const;

/** What the salary cap's terms mean, under the table: the lines and dead money, or the contract kinds. */
export function SalaryGlossary({ view, t }: { view: keyof typeof TERMS; t: Translate }) {
  return (
    <Card>
      <h2 className="text-sm font-semibold">{t("salaries.glossary.title")}</h2>
      <dl className="mt-4 grid gap-x-8 gap-y-4 text-sm sm:grid-cols-2">
        {TERMS[view].map((term) => (
          <div key={term} className="grid gap-1">
            <dt className="font-medium text-white/85">{t(`salaries.glossary.${term}.term`)}</dt>
            <dd className="leading-relaxed text-white/55">{t(`salaries.glossary.${term}.body`)}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
