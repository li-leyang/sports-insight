import { Crown } from "lucide-react";
import type { Locale } from "@/i18n/config";
import type { Translate } from "@/i18n/translator";
import { isPercent, type Owner, ownerName, type OwnerNote, type TeamOwnership } from "../owners";

/**
 * The owners on one line, under the arena: everyone with a name and their stake or role, except small
 * minority partners, who are counted ("+4 minority owners") so a long partner list doesn't crowd the header.
 */
export function OwnerLine({ ownership, locale, t }: { ownership: TeamOwnership; locale: Locale; t: Translate }) {
  const minority = ownership.owners.filter((o) => o.note === "minority");
  // A team whose owners are all minority partners (none today) still lists them.
  const shown =
    minority.length < ownership.owners.length
      ? ownership.owners.filter((o) => o.note !== "minority")
      : ownership.owners;
  const hidden = ownership.owners.length - shown.length;
  return (
    <p className="mt-2 flex items-start gap-1.5 text-sm text-white/60">
      <Crown className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span className="min-w-0">
        <span className="sr-only">{t("owners.label")}: </span>
        {shown.map((o, i) => (
          <span key={`${o.name}-${i}`}>
            {i > 0 && <span className="text-white/30"> · </span>}
            <OwnerName owner={o} locale={locale} t={t} />
          </span>
        ))}
        {hidden > 0 && (
          <span className="whitespace-nowrap text-white/45"> · {t("owners.moreMinority", { n: hidden })}</span>
        )}
        {ownership.pendingSale && (
          <span className="ml-2 rounded-full bg-gold-400/20 px-2 py-0.5 text-xs font-semibold text-gold-400">
            {t("owners.salePending")}
          </span>
        )}
      </span>
    </p>
  );
}

/** "Mark Walter (majority owner)"; the English name is the tooltip in Chinese. */
function OwnerName({ owner, locale, t }: { owner: Owner; locale: Locale; t: Translate }) {
  const name = ownerName(owner, locale);
  const note = owner.note && (isPercent(owner.note) ? owner.note : t(`owners.note.${owner.note as OwnerNote}`));
  return (
    <span title={name !== owner.name ? owner.name : undefined}>
      <span className="font-medium text-white/85">{name}</span>
      {note && <span className="text-white/50"> ({note})</span>}
    </span>
  );
}
