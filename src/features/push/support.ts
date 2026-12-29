/**
 * Whether this browser can take notifications, and what to tell her if not. Pure, unit tested in
 * tests/unit/push-support.test.ts.
 *
 * iPhone and iPad take web notifications only in the installed app (iOS 16.4 and later): in Safari the controls
 * explain how to install first.
 */
export type PushSupport = "ready" | "iosInstall" | "unsupported" | "denied" | "notSetUp";

export function pushSupport(env: {
  /** The site has VAPID keys. */
  configured: boolean;
  /** iPhone or iPad (see isIosBrowser in src/features/pwa/install.ts), in any browser. */
  ios: boolean;
  /** Running as the installed app. */
  standalone: boolean;
  hasServiceWorker: boolean;
  hasPushManager: boolean;
  hasNotification: boolean;
  permission?: NotificationPermission;
}): PushSupport {
  if (!env.configured) return "notSetUp";
  if (env.ios && !env.standalone) return "iosInstall";
  if (!env.hasServiceWorker || !env.hasPushManager || !env.hasNotification) return "unsupported";
  if (env.permission === "denied") return "denied";
  return "ready";
}

/** The VAPID public key (URL-safe base64) as PushManager.subscribe takes it. */
export function applicationServerKey(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** "iPhone", "Chrome on Mac": how the settings name a device. */
export function deviceName(userAgent: string, maxTouchPoints = 0): string {
  const os = /iPhone/.test(userAgent)
    ? "iPhone"
    : /iPad/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)
      ? "iPad"
      : /Android/.test(userAgent)
        ? "Android"
        : /Macintosh/.test(userAgent)
          ? "Mac"
          : /Windows/.test(userAgent)
            ? "Windows"
            : /Linux/.test(userAgent)
              ? "Linux"
              : undefined;
  const browser = /Edg\//.test(userAgent)
    ? "Edge"
    : /Firefox\//.test(userAgent)
      ? "Firefox"
      : /Chrome\//.test(userAgent)
        ? "Chrome"
        : /Safari\//.test(userAgent)
          ? "Safari"
          : undefined;
  if (os === "iPhone" || os === "iPad") return os;
  if (os && browser) return `${browser} on ${os}`;
  return os ?? browser ?? "Browser";
}
