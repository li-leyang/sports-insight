"use client";

import { CloudDownload } from "lucide-react";
import { useEffect, useState } from "react";
import { Card, CardHeader } from "@/components/ui/card";
import { useI18n } from "@/i18n/client";
import { pageKind, type PageKind } from "../offline-pages";
import { savedAtLabel } from "../offline-time";
import { askWorker, type OfflineStatus, type SavedGame } from "../offline-worker";

/** The pages of a saved game the offline page links to, in this order: the rest are a tap away from them. */
const LINKED: PageKind[] = ["prep", "postgame", "game", "today"];

/**
 * On the offline page: the games she saved for offline, each with links to its kept pages, so a page she never
 * kept leads on to one she did. Nothing when none is saved (or there is no service worker).
 */
export function SavedOfflineList() {
  const { t, locale } = useI18n();
  const [games, setGames] = useState<[string, SavedGame][]>();
  useEffect(() => {
    void askWorker<OfflineStatus>({ type: "OFFLINE_STATUS" }, 3000).then((status) =>
      setGames(Object.entries(status?.games ?? {}).sort(([, a], [, b]) => a.tipOff - b.tipOff)),
    );
  }, []);
  const rows = (games ?? []).flatMap(([id, game]) => {
    // A kept page of each kind in this language, the game's own first (its prep over the tab's, its post-game
    // page over the post-game tab). A game saved in the other language only has none.
    const gameId = id.split(":")[0];
    const links = LINKED.flatMap((kind) => {
      const kept = game.pages.filter((p) => p.saved && pageKind(p.key) === kind && p.key.startsWith(`/${locale}`));
      const page = kept.find((p) => p.key.includes(gameId)) ?? kept[0];
      return page ? [{ kind, href: page.key }] : [];
    });
    return links.length ? [{ id, game, links }] : [];
  });
  if (!rows.length) return null;
  return (
    <Card className="mx-auto mt-6 w-full max-w-md">
      <CardHeader title={t("offline.savedList")} icon={<CloudDownload className="size-4" />} />
      <ul className="grid gap-4">
        {rows.map(({ id, game, links }) => (
          <li key={id} className="grid gap-2">
            <p className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate font-semibold">{game.label}</span>
              <span className="shrink-0 text-xs text-white/50">
                {savedAtLabel(new Date(game.savedAt), new Date(), locale)}
              </span>
            </p>
            <div className="flex flex-wrap gap-1.5">
              {links.map((link) => (
                // A full page load, which the service worker answers from her kept copy.
                <a
                  key={link.kind}
                  href={link.href}
                  className="inline-flex h-9 items-center rounded-full bg-white/[0.08] px-3.5 text-sm font-semibold hover:bg-white/15"
                >
                  {t(`offline.kinds.${link.kind}`)}
                </a>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
