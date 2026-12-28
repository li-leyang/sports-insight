/**
 * What fans call teams and players: US fans' nicknames on the English site, Chinese fans' on the Chinese
 * site, and a team's Hong Kong and Taiwan name (塞尔提克 for the Celtics). Edited by hand in
 * data/nicknames.json, by ESPN id.
 */
import type { Locale } from "@/i18n/config";
import data from "../../data/nicknames.json";

interface Nicknames {
  name: string;
  en: string[];
  zh: string[];
  /** Teams only: the Hong Kong and Taiwan name, where it differs from the mainland's. */
  zhAlt?: string[];
}

const teams: Record<string, Nicknames> = data.teams;
const players: Record<string, Nicknames> = data.players;

export type NicknameKind = "team" | "player";

const of = (kind: NicknameKind, id: string) => (kind === "team" ? teams : players)[id];

/** The nicknames fans of a language use, most common first. */
export function nicknames(kind: NicknameKind, id: string, locale: Locale): string[] {
  return of(kind, id)?.[locale] ?? [];
}

/** A team's Hong Kong and Taiwan names, for the Chinese site. */
export function regionalNames(id: string): string[] {
  return teams[id]?.zhAlt ?? [];
}

/** Every nickname in both languages (and Hong Kong and Taiwan names), so searching any finds the team or player. */
export function searchNicknames(kind: NicknameKind, id: string): string[] {
  const n = of(kind, id);
  return n ? [...n.en, ...n.zh, ...(n.zhAlt ?? [])] : [];
}

/** Every player with a nickname, the retired stars included. */
export function nicknamedPlayers(): { id: string; name: string }[] {
  return Object.entries(players).map(([id, n]) => ({ id, name: n.name }));
}
