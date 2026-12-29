/**
 * The Commentators section's order: takes grouped by who said them (the show, when the audio didn't make that
 * clear), Stephen A. Smith and Brian Windhorst first, then whoever spoke most recently (people before a show). Pure, unit tested in
 * tests/unit/takes-group.test.ts.
 */
import type { StoredTake } from "./schema";

/** Shown first, in this order, whenever they have takes. */
export const FEATURED_PEOPLE = ["Stephen A. Smith", "Brian Windhorst"] as const;

export interface DigestLike {
  episodeId: string;
  source: string;
  publishedAt: string;
  takes: StoredTake[];
}

export interface Grouped<D extends DigestLike> {
  person: string;
  featured: boolean;
  /** Credited to the show: the audio didn't make clear who spoke. */
  show: boolean;
  /** Newest episode first; an episode's takes in the order they come up. */
  takes: { digest: D; take: StoredTake }[];
}

/**
 * The groups, at most `people` of them with at most `perPerson` takes each. `showName` names a source's show,
 * which is credited for takes without a speaker.
 */
export function groupTakes<D extends DigestLike>(
  digests: D[],
  showName: (source: string) => string,
  { people, perPerson }: { people: number; perPerson: number },
): Grouped<D>[] {
  const byPerson = new Map<string, Grouped<D>>();
  const newestFirst = [...digests].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  for (const digest of newestFirst)
    for (const take of [...digest.takes].sort((a, b) => a.at - b.at)) {
      const person = take.speaker ?? showName(digest.source);
      const group = byPerson.get(person) ?? {
        person,
        featured: (FEATURED_PEOPLE as readonly string[]).includes(person),
        show: !take.speaker,
        takes: [],
      };
      group.takes.push({ digest, take });
      byPerson.set(person, group);
    }
  const rank = (g: Grouped<D>) => {
    const i = (FEATURED_PEOPLE as readonly string[]).indexOf(g.person);
    return i === -1 ? FEATURED_PEOPLE.length : i;
  };
  return [...byPerson.values()]
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        b.takes[0].digest.publishedAt.localeCompare(a.takes[0].digest.publishedAt) ||
        // In the same episode, the people named before the show's own credit.
        Number(a.show) - Number(b.show),
    )
    .slice(0, people)
    .map((g) => ({ ...g, takes: g.takes.slice(0, perPerson) }));
}

/** The episode's address at the take's moment: a media fragment, which browsers' players start from. */
export function linkAt(url: string, seconds: number): string {
  return `${url.split("#")[0]}#t=${seconds}`;
}
