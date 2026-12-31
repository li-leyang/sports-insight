import "server-only";

import { cookies } from "next/headers";
import { connection } from "next/server";
import { cache } from "react";
import { FOLDED_COOKIE, readFolded } from "./folded-cookie";

/**
 * The cards she folded on Today, saved by <FoldButton> in a cookie: read on the server, so a folded card comes in
 * folded and nothing moves once the page has loaded.
 */
export const foldedCards = cache(async (): Promise<ReadonlySet<string>> => {
  await connection();
  return readFolded((await cookies()).get(FOLDED_COOKIE)?.value);
});
