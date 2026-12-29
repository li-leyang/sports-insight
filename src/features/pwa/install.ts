/**
 * When to offer installing the app, and how. Pure, so the rules are tested without a browser.
 *
 * - "prompt": Chrome, Edge or Samsung Internet offered to install (`beforeinstallprompt`); a button opens it.
 * - "ios": Safari on iPhone or iPad, which has no prompt; the card says how (Share, then Add to Home Screen).
 * - "none": already installed and running from the home screen, or a browser that can't install (an app's
 *   built-in browser on iOS, say).
 */
export type InstallMode = "prompt" | "ios" | "none";

/**
 * Runs in the page's head, before any bundle: Chrome can offer to install before React is up, and the offer
 * only comes once per page. Holding it also keeps Chrome's own install bar away; the app shows its own card.
 */
export const INSTALL_SCRIPT = `addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__installPrompt=e})`;

/** Remembers that she closed the install card, so it never comes back on its own. */
export const INSTALL_DISMISSED_KEY = "si-install-dismissed";

/**
 * iPhone, iPod or iPad, in a browser that can add to the home screen (Safari, and Chrome or Edge on iOS).
 * iPads ask for the desktop site and say "Macintosh", but have a touch screen. Apps' built-in browsers
 * (Gmail, WeChat, Instagram) have no "Safari" in their user agent, and no Add to Home Screen.
 */
export function isIosBrowser(userAgent: string, maxTouchPoints: number): boolean {
  const ios = /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  return ios && /Safari\//.test(userAgent) && !/(FBAN|FBAV|Instagram|MicroMessenger|Line\/)/.test(userAgent);
}

export function installMode({
  standalone,
  canPrompt,
  ios,
}: {
  /** Running as the installed app. */
  standalone: boolean;
  /** The browser offered to install. */
  canPrompt: boolean;
  /** See `isIosBrowser`. */
  ios: boolean;
}): InstallMode {
  if (standalone) return "none";
  if (canPrompt) return "prompt";
  return ios ? "ios" : "none";
}

/** The card on Today shows until she closes it or installs; the account menu still has "Install app" after. */
export function showInstallCard(mode: InstallMode, dismissed: boolean): boolean {
  return mode !== "none" && !dismissed;
}
