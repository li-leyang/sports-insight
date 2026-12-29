"use client";

import { Download, Share, X } from "lucide-react";
import { useState } from "react";
import { BrandMark } from "@/components/layout/brand-mark";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { dismissCard, promptInstall, useInstall } from "../install-store";

/**
 * Offers to install the app, on Today, in the page (never over it). Closing it, or installing, is remembered
 * for good; the account menu keeps "Install app" for later. Never shown in the installed app.
 */
export function InstallCard() {
  const { t } = useI18n();
  const { known, mode, card } = useInstall();
  // Before the browser is asked (the server, hydration), Safari's card is there but shows only on the pages
  // INSTALL_SCRIPT marked for it, so it takes its place with the first paint, not once React is up.
  if (known && !card) return null;
  const ios = !known || mode === "ios";
  return (
    <aside
      aria-label={t("pwa.installTitle")}
      className={cn(
        "flex items-start gap-3 rounded-card glass p-4 transition duration-300 ease-out motion-reduce:transition-none starting:opacity-0",
        !known && "hidden [html[data-install-card=ios]_&]:flex",
      )}
    >
      <BrandMark />
      <div className="grid min-w-0 flex-1 gap-1">
        <p className="font-semibold">{t("pwa.installTitle")}</p>
        {ios ? (
          <IosSteps />
        ) : (
          <>
            <p className="text-sm text-white/60">{t("pwa.installBody")}</p>
            <Button size="sm" className="mt-2 justify-self-start" onClick={() => void promptInstall()}>
              <Download className="size-4" /> {t("pwa.install")}
            </Button>
          </>
        )}
      </div>
      <button
        type="button"
        onClick={dismissCard}
        aria-label={t("pwa.dismiss")}
        className="-m-1 grid size-8 shrink-0 place-items-center rounded-full text-white/45 hover:bg-white/10 hover:text-white"
      >
        <X className="size-4" />
      </button>
    </aside>
  );
}

/** "Tap [Share icon] Share, then Add to Home Screen", with the icon Safari shows. */
function IosSteps({ className }: { className?: string }) {
  const { t } = useI18n();
  const mark = "\u0000";
  const [before, after] = t("pwa.iosSteps", { share: mark }).split(mark);
  return (
    <p className={cn("text-sm text-white/60", className)}>
      {before}
      <Share aria-label={t("pwa.share")} role="img" className="mx-0.5 inline size-4 -translate-y-px text-sky-400" />
      {after}
    </p>
  );
}

/**
 * "Install app" in the account menu: Chrome's install dialog, or on iPhone the steps right below it.
 * Hidden where the app can't be installed, and in the installed app.
 */
export function InstallMenuItem() {
  const { t } = useI18n();
  const { mode } = useInstall();
  const [steps, setSteps] = useState(false);
  if (mode === "none") return null;
  return (
    <>
      <button
        type="button"
        aria-expanded={mode === "ios" ? steps : undefined}
        onClick={() => (mode === "prompt" ? void promptInstall() : setSteps(!steps))}
        className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left font-medium hover:bg-white/10"
      >
        <Download className="size-4" /> {t("pwa.installMenu")}
      </button>
      {steps && <IosSteps className="px-3 pb-2.5" />}
    </>
  );
}
