"use client";

import { RotateCw, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";

/** This page's build; the service worker carries the same (see src/app/sw.js). */
const PAGE_VERSION = process.env.SW_BUILD_ID;
/** How often an open app looks for a new deploy, besides each time it comes back to the screen. */
const CHECK_EVERY_MS = 30 * 60 * 1000;
const MIN_GAP_MS = 60 * 1000;

/** Asks a service worker which deploy it is from. */
function versionOf(worker: ServiceWorker): Promise<string | undefined> {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = (event) => resolve(event.data);
    worker.postMessage({ type: "GET_VERSION" }, [channel.port2]);
    setTimeout(() => resolve(undefined), 3000);
  });
}

/**
 * Installs the service worker and brings each deploy in:
 * - Opening the app loads pages from the network, so it is current; a new worker found then takes over quietly.
 * - An app left open (phones keep it for days) checks for a new deploy when it comes back to the screen. Then a
 *   small toast offers to reload, and the next page she opens reloads into the new version anyway.
 * Production builds only: in development the build files aren't hashed, and caching them would break reloading.
 */
export function ServiceWorkerUpdates() {
  return (
    <Suspense>
      <Updates />
    </Suspense>
  );
}

function Updates() {
  const { t } = useI18n();
  const pathname = usePathname();
  const [waiting, setWaiting] = useState<ServiceWorker>();
  const [hidden, setHidden] = useState(false);
  const reloading = useRef(false);
  const shownAt = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const sw = navigator.serviceWorker;
    let registration: ServiceWorkerRegistration | undefined;
    let lastCheck = Date.now();

    async function settle(worker: ServiceWorker) {
      // No worker ran this page (first install): nothing to swap.
      if (!sw.controller) return;
      if ((await versionOf(worker)) === PAGE_VERSION) worker.postMessage({ type: "SKIP_WAITING" });
      else setWaiting(worker);
    }

    sw.register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then((reg) => {
        registration = reg;
        if (reg.waiting) void settle(reg.waiting);
        reg.addEventListener("updatefound", () => {
          const worker = reg.installing;
          worker?.addEventListener("statechange", () => {
            if (worker.state === "installed") void settle(worker);
          });
        });
      })
      .catch((error) => console.warn("Service worker not registered:", error));

    function check() {
      if (document.visibilityState !== "visible" || !registration || Date.now() - lastCheck < MIN_GAP_MS) return;
      lastCheck = Date.now();
      registration.update().catch(() => {});
    }
    const onControllerChange = () => {
      if (reloading.current) window.location.reload();
    };
    document.addEventListener("visibilitychange", check);
    sw.addEventListener("controllerchange", onControllerChange);
    const timer = setInterval(check, CHECK_EVERY_MS);
    return () => {
      document.removeEventListener("visibilitychange", check);
      sw.removeEventListener("controllerchange", onControllerChange);
      clearInterval(timer);
    };
  }, []);

  function reload() {
    if (!waiting) return;
    reloading.current = true;
    waiting.postMessage({ type: "SKIP_WAITING" });
  }

  // Moving to another page after a new version came in loads that page from the new version.
  useEffect(() => {
    if (!waiting) return;
    if (shownAt.current === undefined) shownAt.current = pathname;
    else if (pathname !== shownAt.current) reload();
  });

  if (!waiting || hidden) return null;
  return (
    <div
      role="status"
      className="fixed top-[calc(4.5rem+env(safe-area-inset-top))] right-[calc(0.75rem+env(safe-area-inset-right))] left-[calc(0.75rem+env(safe-area-inset-left))] z-50 flex items-center gap-3 rounded-2xl bg-ink-900 py-2.5 pr-2.5 pl-4 shadow-[var(--shadow-glow)] ring-1 ring-white/10 transition duration-300 ease-out motion-reduce:transition-none lg:top-20 lg:right-10 lg:left-auto lg:w-96 starting:-translate-y-2 starting:opacity-0"
    >
      <RotateCw className="size-4 shrink-0 text-court-300" />
      <p className="min-w-0 flex-1 text-sm font-medium">{t("pwa.update")}</p>
      <Button size="sm" onClick={reload}>
        {t("pwa.reload")}
      </Button>
      <button
        type="button"
        onClick={() => setHidden(true)}
        aria-label={t("pwa.dismiss")}
        className="grid size-8 shrink-0 place-items-center rounded-full text-white/45 hover:bg-white/10 hover:text-white"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
