/** The Trending matcher's names, built from the repo's data files (src/features/trending/offline-lexicon.ts). */
import { offlineLexicon } from "@/features/trending/offline-lexicon";

const names = offlineLexicon("data");
export const lex = names.lex;
export const teamOf = names.teamOf;
