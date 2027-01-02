/**
 * One player's moves in ESPN's transaction notes: each time he joined a team, left one, or stayed on a new
 * contract, with when and how. The player page's career path (src/features/players/career-path.ts) is built from
 * these, his season-by-season rows and his draft. Pure, unit tested in tests/unit/career-path.test.ts.
 */
import type { Transaction } from "@/lib/nba/types";
import { normalizeName } from "@/i18n/names";
import { forNote } from "./feed";
import { type Asset, type Contract, parseSentence, type Resolvers, sentences, type TeamRef } from "./parse";

/** How he got to a team. */
export type JoinHow =
  /** Signed as a free agent, or his draft pick signed (the contract says which). */
  | "signed"
  /** Claimed off waivers. */
  | "claimed"
  /** Traded there. */
  | "trade"
  /** His draft rights were traded there, before he signed. */
  | "draftRights"
  /** Signed by his old team and traded there in the same deal. */
  | "signAndTrade";

/** How he left a team. */
export type LeaveHow = "trade" | "waived" | "released" | "retired" | "offerSheet";

/** A new deal with the team he is on: re-signed, extended, converted from a two-way, or a second 10-day. */
export type StayHow = "reSigned" | "extension" | "converted" | "signed" | "offerSheetMatched" | "option";

/** A move on a day (`YYYY-MM-DD`); teams are ESPN ids, `from` and `to` when the note names an NBA team. */
export type PlayerMove =
  | { type: "join"; date: string; team: string; how: JoinHow; from?: string; contract?: Contract }
  | { type: "leave"; date: string; team: string; how: LeaveHow; to?: string }
  | { type: "stay"; date: string; team: string; how: StayHow; contract?: Contract };

const EXTENSIONS = new Set<Contract["type"]>([
  "extension",
  "veteranExtension",
  "rookieExtension",
  "multiyearExtension",
]);

const isHim = (id: string) => (a: Asset) => (a.kind === "person" || a.kind === "rights") && a.person.id === id;

/**
 * "Signed F LeBron James and traded him to Miami for two future first-round draft picks": a sign-and-trade the
 * parser leaves as written. The signed player goes to the team named; what comes back ("for F Kevin Durant") joins.
 */
const SIGN_AND_TRADE =
  /^Signed (.+?)(?: to an? [\w\s-]+? contract)? and traded (?:him|them)\b.*?\bto (?:the )?((?:[A-Z][\w.]*\s?){1,3}?)(?:\s+for\s+(.+))?$/;

/** Trades the parser can't read to the end ("for G Andrew Wiggins and Minnesota's first-rounder"). */
const LOOSE_ACQUIRED =
  /^(?:Acquired|Received)\s+(.+?)(?:\s+from\s+(?:the\s+)?((?:[A-Z][\w.]*\s?){1,3}?))?\s+(?:in exchange for|for)\s+(.+)$/;
const LOOSE_TRADED = /^Traded\s+(.+?)\s+to\s+(?:the\s+)?((?:[A-Z][\w.]*\s?){1,3}?)\s+(?:in exchange for|for)\s+(.+)$/;

/** Whether a list of people ("F Kevin Durant and a protected first-round draft pick") names him. */
function names(text: string, playerId: string, resolve: Resolvers): boolean {
  return text
    .split(/,\s+(?:and\s+)?|\s+and\s+/)
    .some(
      (part) => resolve.player(part.trim().replace(/^(?:[A-Z]{1,2}(?:-[A-Z])?s?)\s+/, ""), resolve.year) === playerId,
    );
}

/**
 * His moves in the notes, oldest first. Notes that don't name him, or name him in a sentence the parser can't
 * read, add nothing: a move ESPN wrote in an unusual way is left out rather than guessed.
 */
export function movesOf(notes: Transaction[], playerId: string, resolve: Resolvers): PlayerMove[] {
  const out: PlayerMove[] = [];
  const him = isHim(playerId);
  for (const note of [...notes].sort((a, b) => a.date.localeCompare(b.date))) {
    const own = note.teamId;
    if (!own) continue;
    const at = forNote(resolve, note);
    const date = note.date.slice(0, 10);
    const add = (m: PlayerMove) => out.push(m);
    const trade = (from: TeamRef | undefined, to: TeamRef | undefined, how: JoinHow = "trade") => {
      if (from?.id) add({ type: "leave", date, team: from.id, how: "trade", to: to?.id });
      if (to?.id) add({ type: "join", date, team: to.id, how, from: from?.id });
    };
    const ownRef: TeamRef = { name: own, id: own };
    const teamRef = (name?: string): TeamRef | undefined => {
      const id = name && at.team(name.trim(), at.year);
      return id ? { name: name!.trim(), id } : undefined;
    };
    const looseTrade = (text: string) => {
      let m = text.match(LOOSE_ACQUIRED);
      if (m && names(m[1], playerId, at)) return trade(teamRef(m[2]), ownRef);
      if (m && names(m[3], playerId, at)) return trade(ownRef, teamRef(m[2]));
      m = text.match(LOOSE_TRADED);
      if (m && names(m[1], playerId, at)) return trade(ownRef, teamRef(m[2]));
      if (m && names(m[3], playerId, at)) return trade(teamRef(m[2]), ownRef);
    };
    for (const text of sentences(note.note)) {
      const s = parseSentence(text, at);
      if (!s) {
        const m = text.match(SIGN_AND_TRADE);
        const to = m && at.team(m[2].trim(), at.year);
        if (m && to && names(m[1], playerId, at)) trade(ownRef, { name: m[2], id: to }, "signAndTrade");
        else if (m && to && m[3] && names(m[3], playerId, at)) trade({ name: m[2], id: to }, ownRef, "signAndTrade");
        else if (!m) looseTrade(text);
        continue;
      }
      switch (s.verb) {
        case "signed":
        case "reSigned":
          for (const deal of s.deals)
            if (deal.people.some((p) => p.id === playerId)) {
              const contract = deal.contract;
              const extension = contract && EXTENSIONS.has(contract.type);
              if (s.verb === "reSigned" || extension)
                add({ type: "stay", date, team: own, how: extension ? "extension" : "reSigned", contract });
              else add({ type: "join", date, team: own, how: "signed", contract });
            }
          break;
        case "converted":
          if (s.people.some((p) => p.id === playerId))
            add({ type: "stay", date, team: own, how: "converted", contract: s.contract });
          break;
        case "option":
          if (s.people.some((p) => p.id === playerId)) add({ type: "stay", date, team: own, how: "option" });
          break;
        case "claimed":
          if (s.people.some((p) => p.id === playerId)) add({ type: "join", date, team: own, how: "claimed" });
          break;
        case "waived":
        case "released":
          if (s.people.some((p) => p.id === playerId)) add({ type: "leave", date, team: own, how: s.verb });
          break;
        case "retired":
          if (s.people.some((p) => p.id === playerId)) add({ type: "leave", date, team: own, how: "retired" });
          break;
        case "offerSheet":
          if (s.people.some((p) => p.id === playerId)) {
            if (s.matched) add({ type: "stay", date, team: own, how: "offerSheetMatched" });
            else {
              add({ type: "leave", date, team: own, how: "offerSheet", to: s.by?.id });
              if (s.by?.id) add({ type: "join", date, team: s.by.id, how: "signed", from: own });
            }
          }
          break;
        case "acquired":
          if (s.get.some(him)) trade(s.from, ownRef, s.get.find(him)?.kind === "rights" ? "draftRights" : "trade");
          else if (s.give?.some(him) && !s.multiTeam) trade(ownRef, s.from);
          break;
        case "traded":
          if (s.give.some(him)) trade(ownRef, s.to, s.give.find(him)?.kind === "rights" ? "draftRights" : "trade");
          else if (s.get?.some(him)) trade(s.to, ownRef, s.get.find(him)?.kind === "rights" ? "draftRights" : "trade");
          break;
        case "multiTrade":
          for (const leg of s.get) if (leg.assets.some(him)) trade(leg.from, ownRef);
          for (const leg of s.sent) if (leg.assets.some(him)) trade(ownRef, leg.to);
          break;
        case "received":
          if (s.assets.some(him)) trade(s.from, s.team);
          break;
      }
    }
  }
  return dedupe(out);
}

/** Every team in a trade may note it: the same move on the same day counts once. */
function dedupe(moves: PlayerMove[]): PlayerMove[] {
  const seen = new Map<string, PlayerMove>();
  for (const m of moves) {
    const key = `${m.date}|${m.type}|${m.team}|${m.type === "stay" ? m.how : ""}`;
    const had = seen.get(key);
    // Keep the one that says more: where he came from or went, or what kind of contract.
    if (!had || detail(m) > detail(had)) seen.set(key, m);
  }
  return [...seen.values()];
}

function detail(m: PlayerMove): number {
  if (m.type === "join") return (m.from ? 2 : 0) + (m.contract ? 1 : 0) + (m.how === "draftRights" ? 1 : 0);
  if (m.type === "leave") return m.to ? 2 : 0;
  return m.contract ? 1 : 0;
}

/** True when a note may name him: his last name is in it (cheap, before parsing). */
export function mayName(note: string, name: string): boolean {
  const last = normalizeName(name)
    .replace(/\s+(jr|sr|ii|iii|iv)$/, "")
    .split(" ")
    .pop();
  return Boolean(last) && ` ${normalizeName(note)} `.includes(` ${last} `);
}
