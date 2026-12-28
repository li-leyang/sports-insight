/**
 * What fans call teams and players: US fans' nicknames on the English site, Chinese fans' on the Chinese
 * site. Edited by hand in data/nicknames.json, by ESPN id.
 */
import type { Locale } from "@/i18n/config";
import data from "../../data/nicknames.json";

interface Nicknames {
  name: string;
  en: string[];
  zh: string[];
}

const teams: Record<string, Nicknames> = data.teams;
const players: Record<string, Nicknames> = data.players;

export type NicknameKind = "team" | "player";

const of = (kind: NicknameKind, id: string) => (kind === "team" ? teams : players)[id];

/** The nicknames fans of a language use, most common first. */
export function nicknames(kind: NicknameKind, id: string, locale: Locale): string[] {
  return of(kind, id)?.[locale] ?? [];
}

/** Every nickname in both languages, so searching either finds the team or player. */
export function searchNicknames(kind: NicknameKind, id: string): string[] {
  const n = of(kind, id);
  return n ? [...n.en, ...n.zh] : [];
}
