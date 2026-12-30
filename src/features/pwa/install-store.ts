"use client";

import { useSyncExternalStore } from "react";
import { INSTALL_DISMISSED_KEY, installMode, isIosBrowser, type InstallMode, showInstallCard } from "./install";

/** Chrome's install offer. Not in TypeScript's DOM types yet. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

declare global {
  interface Window {
    /** Set by INSTALL_SCRIPT if the offer came before this code loaded. */
    __installPrompt?: BeforeInstallPromptEvent;
  }
}

interface State {
  /** False on the server and while hydrating, before the browser has been asked. */
  known: boolean;
  mode: InstallMode;
  /** The card on Today is up. */
  card: boolean;
}

let offer: BeforeInstallPromptEvent | undefined;
let installed = false;
let state: State = { known: true, mode: "none", card: false };
const listeners = new Set<() => void>();

function dismissed(): boolean {
  try {
    return localStorage.getItem(INSTALL_DISMISSED_KEY) !== null;
  } catch {
    return false;
  }
}

function compute() {
  const standalone =
    installed ||
    matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const mode = installMode({
    standalone,
    canPrompt: offer !== undefined,
    ios: isIosBrowser(navigator.userAgent, navigator.maxTouchPoints),
  });
  const card = showInstallCard(mode, dismissed());
  if (mode !== state.mode || card !== state.card) state = { known: true, mode, card };
  listeners.forEach((listener) => listener());
}

let started = false;
function start() {
  if (started) return;
  started = true;
  offer = window.__installPrompt;
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    offer = event as BeforeInstallPromptEvent;
    compute();
  });
  window.addEventListener("appinstalled", () => {
    installed = true;
    offer = undefined;
    compute();
  });
  compute();
}

function subscribe(listener: () => void) {
  start();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const UNKNOWN: State = { known: false, mode: "none", card: false };

/** How the app can be installed here, and whether the card is up. Unknown on the server and while hydrating. */
export function useInstall(): State {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => UNKNOWN,
  );
}

/** Opens the browser's install dialog; whatever she picks, the card doesn't come back. */
export async function promptInstall() {
  const current = offer;
  if (!current) return;
  // An offer works once.
  offer = undefined;
  window.__installPrompt = undefined;
  await current.prompt();
  const { outcome } = await current.userChoice;
  if (outcome === "accepted") installed = true;
  dismissCard();
}

export function dismissCard() {
  try {
    localStorage.setItem(INSTALL_DISMISSED_KEY, new Date().toISOString());
  } catch {
    // Private mode: the card may come back next time, nothing worse.
  }
  compute();
}
