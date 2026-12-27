import Image from "next/image";
import type { Locale } from "@/i18n/config";
import type { Translate } from "@/i18n/translator";
import { type Coach, type CoachingStaff, coachName } from "../coaches";

/** Head coach first, with how long they've been an NBA head coach; then the assistants, lead roles first. */
export function CoachingStaffView({ staff, locale, t }: { staff: CoachingStaff; locale: Locale; t: Translate }) {
  const { head, assistants } = staff;
  return (
    <div className="grid gap-5">
      {head && (
        <div className="flex items-center gap-4 rounded-2xl bg-white/[0.04] p-3 sm:p-4">
          <Avatar coach={head} headshot={head.headshot} className="size-16 text-lg" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium tracking-wide text-gold-400 uppercase">
              {t("coaches.headCoach")}
              {head.interim && (
                <span className="ml-2 rounded-full bg-gold-400/15 px-2 py-0.5 tracking-normal normal-case">
                  {t("coaches.interim")}
                </span>
              )}
            </p>
            <Names coach={head} locale={locale} className="text-xl" />
            {head.experience !== undefined && (
              <p className="mt-0.5 text-sm text-white/55">
                {head.experience === 0 ? t("coaches.firstSeason") : t("coaches.season", { n: head.experience + 1 })}
              </p>
            )}
          </div>
        </div>
      )}
      {assistants.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-medium text-white/60">
            {t("coaches.assistants")} · {assistants.length}
          </h3>
          <ul className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
            {assistants.map((a, i) => (
              <li key={`${a.name}-${i}`} className="flex items-center gap-3 rounded-2xl p-2">
                <Avatar coach={a} className="size-10 text-sm" />
                <div className="min-w-0 flex-1">
                  <Names coach={a} locale={locale} />
                  {a.role && <p className="truncate text-xs text-gold-400">{t(`coaches.role.${a.role}`)}</p>}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** The name in the reader's language; in Chinese, the English name follows in small type for reference. */
function Names({ coach, locale, className }: { coach: Coach; locale: Locale; className?: string }) {
  const name = coachName(coach, locale);
  return (
    <p className="min-w-0 truncate">
      <span className={`font-semibold ${className ?? ""}`}>{name}</span>
      {name !== coach.name && <span className="ml-2 text-xs text-white/45">{coach.name}</span>}
    </p>
  );
}

function Avatar({ coach, headshot, className }: { coach: Coach; headshot?: string; className: string }) {
  const initials = coach.name
    .split(/\s+/)
    .filter((w) => /^[A-Z]/.test(w) && !/^(?:Jr|Sr|II|III)\.?$/.test(w))
    .map((w) => w[0])
    .slice(0, 2)
    .join("");
  return (
    <span
      aria-hidden
      className={`relative grid shrink-0 place-items-center overflow-hidden rounded-full bg-white/8 font-semibold text-white/60 ${className}`}
    >
      {headshot ? <Image src={headshot} alt="" fill sizes="64px" className="object-cover object-top" /> : initials}
    </span>
  );
}
