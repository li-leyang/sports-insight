import { dropCoverage } from "./drop-coverage";
import { hedge } from "./hedge";
import { horns } from "./horns";
import { ice } from "./ice";
import { pickAndRoll } from "./pick-and-roll";
import { spainPickAndRoll } from "./spain-pick-and-roll";
import { switchPlay } from "./switch";
import { twoThreeZone } from "./two-three-zone";
import { pickAndPop } from "./pick-and-pop";
import { shortRoll } from "./short-roll";
import { slipScreen } from "./slip-screen";
import { highPickAndRoll } from "./high-pick-and-roll";
import { sidePickAndRoll } from "./side-pick-and-roll";
import { dragScreen } from "./drag-screen";
import { invertedPickAndRoll } from "./inverted-pick-and-roll";
import { dribbleHandoff } from "./dribble-handoff";
import { atTheLevel } from "./at-the-level";
import { blitz } from "./blitz";
import { scramSwitch } from "./scram-switch";
import type { Play } from "./types";

/** Every animated diagram, by glossary term id. Loaded with the board only (see ids.ts for the list on its own). */
export const PLAYS: Record<string, Play> = Object.fromEntries(
  [
    pickAndRoll,
    dropCoverage,
    hedge,
    switchPlay,
    ice,
    horns,
    twoThreeZone,
    spainPickAndRoll,
    pickAndPop,
    shortRoll,
    slipScreen,
    highPickAndRoll,
    sidePickAndRoll,
    dragScreen,
    invertedPickAndRoll,
    dribbleHandoff,
    atTheLevel,
    blitz,
    scramSwitch,
  ].map((play) => [play.termId, play]),
);
