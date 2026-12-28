import type { Locale } from "@/i18n/config";

/**
 * Nicknames as a list in the language's style: "绿军、我凯" in Chinese, "C's · Celts" in English. A note in
 * brackets ("哈士奇（调侃）") is muted, so it reads as a note rather than part of the name.
 */
export function NicknameList({ list, locale }: { list: string[]; locale: Locale }) {
  return list.map((nick, i) => {
    const [, name, note] = nick.match(/^(.*?)(（[^）]*）|\([^)]*\))?$/) ?? [nick, nick];
    return (
      <span key={nick}>
        {i > 0 && (locale === "zh" ? "、" : " · ")}
        {name}
        {note && <span className="text-white/45">{note}</span>}
      </span>
    );
  });
}
