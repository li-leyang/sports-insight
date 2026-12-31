import { dropCoverage } from "./drop-coverage";
import { hedge } from "./hedge";
import { horns } from "./horns";
import { ice } from "./ice";
import { pickAndRoll } from "./pick-and-roll";
import { spainPickAndRoll } from "./spain-pick-and-roll";
import { switchPlay } from "./switch";
import { twoThreeZone } from "./two-three-zone";
import type { Play } from "./types";

/** Every animated diagram, by glossary term id. Loaded with the board only (see ids.ts for the list on its own). */
export const PLAYS: Record<string, Play> = Object.fromEntries(
  [pickAndRoll, dropCoverage, hedge, switchPlay, ice, horns, twoThreeZone, spainPickAndRoll].map((play) => [
    play.termId,
    play,
  ]),
);
