"use client";

import { Check, CloudDownload, CloudOff, LoaderCircle, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import type { OfflineBundle } from "../offline-bundle";
import { pagesByKind } from "../offline-pages";
import { useOffline } from "../offline-status";
import { savedAtLabel } from "../offline-time";
import { askWorker, canSaveOffline, onSaveEvents, type OfflineStatus, type SavedGame } from "../offline-worker";

/** Her next covered game is saved by itself when it is this close. */
const AUTO_BEFORE_MS = 36 * 3_600_000;
const AUTO_AFTER_MS = 4 * 3_600_000;

/**
 * "Save for offline" for the game on the Prep tab: what it keeps (her prep, the post-game page, both teams and
 * their players, Today), whether each is kept now, and when it was saved. Her next covered game saves by itself
 * once it is a day and a half away; a saved game saves again when a new prep is written. The service worker
 * does the saving (src/features/pwa/service-worker.js), so it carries on while she moves around the app.
 */
export function SaveOffline({
  bundle,
  userKey,
  covered,
}: {
  bundle: Pick<OfflineBundle, "id" | "label" | "tipOff" | "urls">;
  userKey: string;
  /** She covers the game: it saves by itself as it gets close. */
  covered: boolean;
}) {
  const { t, locale } = useI18n();
  const { offline } = useOffline();
  const [supported, setSupported] = useState<boolean>();
  const [saved, setSaved] = useState<SavedGame>();
  const [loaded, setLoaded] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number }>();

  const load = useCallback(async () => {
    const status = await askWorker<OfflineStatus>({ type: "OFFLINE_STATUS", user: userKey });
    const game = status?.games[bundle.id];
    setSaved(game);
    setProgress(status?.jobs[bundle.id]);
    setLoaded(true);
    return { game, running: status?.jobs[bundle.id] !== undefined };
  }, [bundle.id, userKey]);

  const save = useCallback(() => {
    setProgress({ done: 0, total: bundle.urls.length });
    // Asks the browser not to clear the saved pages when the phone runs low on space.
    void navigator.storage?.persist?.().catch(() => false);
    void askWorker(
      {
        type: "SAVE_GAME",
        user: userKey,
        dpr: window.devicePixelRatio,
        game: { id: bundle.id, label: bundle.label, tipOff: bundle.tipOff, urls: bundle.urls },
      },
      300_000,
    ).then(load);
  }, [bundle, userKey, load]);

  useEffect(() => {
    let live = true;
    void canSaveOffline().then(async (yes) => {
      if (!live) return;
      setSupported(yes);
      if (!yes) return;
      const { game, running } = await load();
      // Saves by itself: her covered game once it is close, and a saved game again once it keeps something new
      // (a prep written since). Once per page view.
      if (!live || running || !navigator.onLine || document.documentElement.dataset.offlineSaved) return;
      const untilTip = Date.parse(bundle.tipOff) - Date.now();
      const soon = covered && untilTip < AUTO_BEFORE_MS && untilTip > -AUTO_AFTER_MS;
      const known = new Set(game?.pages.map((p) => p.key));
      const grown = game !== undefined && bundle.urls.some((url) => !known.has(url));
      if ((soon && !game) || grown) save();
    });
    const stop = onSaveEvents((event) => {
      if (event.game !== bundle.id) return;
      if (event.type === "offline-progress") setProgress({ done: event.done, total: event.total });
      else void load();
    });
    return () => {
      live = false;
      stop();
    };
    // Again when the pages change (a prep written here): the saved game then keeps one more.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bundle.id, bundle.urls.join("\n"), load]);

  const pages = saved?.pages ?? bundle.urls.map((key) => ({ key, saved: false }));
  const kinds = pagesByKind(pages);
  const missing = saved ? saved.pages.filter((p) => !p.saved).length : 0;
  const saving = progress !== undefined;

  const status =
    supported === false
      ? t("offline.unsupported")
      : saving
        ? t("offline.saving", { done: progress.done, total: progress.total })
        : saved
          ? missing
            ? t("offline.partial", { n: missing })
            : t("offline.savedAt", { time: savedAtLabel(new Date(saved.savedAt), new Date(), locale) })
          : offline
            ? t("offline.offlineHint")
            : t("offline.body");

  const action =
    supported && loaded ? (
      <Button
        type="button"
        size="sm"
        variant={saved ? "secondary" : "primary"}
        disabled={saving || offline}
        onClick={save}
      >
        {saving ? (
          <LoaderCircle className="size-4 animate-spin" aria-hidden />
        ) : saved ? (
          <RefreshCw className="size-4" aria-hidden />
        ) : (
          <CloudDownload className="size-4" aria-hidden />
        )}
        {saved ? t("offline.update") : t("offline.save")}
      </Button>
    ) : (
      <span aria-hidden className="block h-9" />
    );

  return (
    <Card role="region" aria-label={t("offline.title")} className="grid gap-3">
      <CardHeader
        title={t("offline.title")}
        icon={supported === false ? <CloudOff className="size-4" /> : <CloudDownload className="size-4" />}
        action={action}
        className="mb-0 min-h-9"
      />
      <p
        role="status"
        className={cn("min-h-5 text-sm", saved && !missing && !saving ? "text-mint-400" : "text-white/65")}
      >
        {supported === undefined ? " " : status}
      </p>
      {saving && (
        <div className="h-1 overflow-hidden rounded-full bg-white/10" aria-hidden>
          <div
            className="h-full rounded-full bg-court-400 transition-[width] duration-300"
            style={{ width: `${progress.total ? (100 * progress.done) / progress.total : 0}%` }}
          />
        </div>
      )}
      <ul aria-label={t("offline.available")} className="flex flex-wrap gap-1.5">
        {kinds.map(({ kind, saved: n, total }) => {
          const all = saved !== undefined && n === total;
          const label =
            kind !== "players"
              ? t(`offline.kinds.${kind}`)
              : saved && !all
                ? t("offline.kinds.players", { n, total })
                : t("offline.kinds.playersAll", { total });
          return (
            <li
              key={kind}
              className={cn(
                "inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-semibold",
                all ? "bg-mint-400/15 text-mint-400" : "bg-white/[0.06] text-white/55",
              )}
            >
              {all && <Check className="size-3.5" strokeWidth={3} aria-hidden />}
              {label}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
