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
import { giveAndGo } from "./give-and-go";
import { backdoorCut } from "./backdoor-cut";
import { pinDown } from "./pin-down";
import { staggerScreen } from "./stagger-screen";
import { flareScreen } from "./flare-screen";
import { backScreen } from "./back-screen";
import { uclaCut } from "./ucla-cut";
import { zipperCut } from "./zipper-cut";
import { floppy } from "./floppy";
import { hammer } from "./hammer";
import { chicagoAction } from "./chicago-action";
import { elevatorDoors } from "./elevator-doors";
import { ghostScreen } from "./ghost-screen";
import { isolation } from "./isolation";
import { postUp } from "./post-up";
import { driveAndKick } from "./drive-and-kick";
import { fiveOut } from "./five-out";
import { manToMan } from "./man-to-man";
import { helpDefense } from "./help-defense";
import { lowMan } from "./low-man";
import { closeout } from "./closeout";
import { doubleTeam } from "./double-team";
import { frontThePost } from "./front-the-post";
import { deny } from "./deny";
import { oneThreeOneZone } from "./one-three-one-zone";
import { boxAndOne } from "./box-and-one";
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
    giveAndGo,
    backdoorCut,
    pinDown,
    staggerScreen,
    flareScreen,
    backScreen,
    uclaCut,
    zipperCut,
    floppy,
    hammer,
    chicagoAction,
    elevatorDoors,
    ghostScreen,
    isolation,
    postUp,
    driveAndKick,
    fiveOut,
    manToMan,
    helpDefense,
    lowMan,
    closeout,
    doubleTeam,
    frontThePost,
    deny,
    oneThreeOneZone,
    boxAndOne,
  ].map((play) => [play.termId, play]),
);
