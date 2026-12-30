/** Which of Today's cards she folded: their ids, dot-separated, in a cookie for a year (src/lib/folded.ts). */
export const FOLDED_COOKIE = "si-folded";

const ID = /^[a-z][a-z0-9-]{0,39}$/;

/** The folded card ids in a cookie's value, whatever it holds. */
export function readFolded(value: string | undefined): Set<string> {
  return new Set(
    (value ?? "")
      .split(".")
      .filter((id) => ID.test(id))
      .slice(0, 30),
  );
}

/** The cookie's value with `id` folded or not. */
export function writeFolded(value: string | undefined, id: string, folded: boolean): string {
  const ids = readFolded(value);
  if (folded) ids.add(id);
  else ids.delete(id);
  return [...ids].sort().join(".");
}
