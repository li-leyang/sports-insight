/**
 * The sign-in page's video background: which file to play, or none, from what the device says about itself.
 * Pure, so the rules are tested without a browser (tests/unit/login-video.test.ts).
 *
 * The footage is a royalty-free Mixkit clip, a drone shot over a public court (docs/credits.md). It is slowed,
 * graded dark and made into a 14.8-second loop whose seam dips to dark halfway through, so frame one is an
 * ordinary frame and matches the poster.
 */

/** Where the files live: `public/login-video/v1/`, served with a year-long immutable cache (next.config.ts). */
export const LOGIN_VIDEO_DIR = "/login-video/v1";

/** The video files, each as WebM (VP9) and MP4 (H.264), no audio. */
export type LoginVideo = "court-portrait-720" | "court-landscape-720" | "court-landscape-1080";

/** The posters, the page's first paint and its LCP image; also all that shows when the video doesn't play. */
export const LOGIN_POSTERS = {
  portrait: { src: `${LOGIN_VIDEO_DIR}/poster-portrait-720.jpg`, width: 720, height: 1280 },
  landscape: [
    { src: `${LOGIN_VIDEO_DIR}/poster-landscape-1280.jpg`, width: 1280, height: 720 },
    { src: `${LOGIN_VIDEO_DIR}/poster-landscape-1920.jpg`, width: 1920, height: 1080 },
  ],
} as const;

/** Connections too slow to spend about a megabyte on a background. */
const SLOW_CONNECTIONS = new Set(["slow-2g", "2g", "3g"]);

export interface DeviceHints {
  reducedMotion: boolean;
  /** `navigator.connection.saveData`, where the browser has it. */
  saveData?: boolean;
  /** `navigator.connection.effectiveType`, where the browser has it. */
  effectiveType?: string;
  portrait: boolean;
  /** The viewport in CSS pixels, and the device pixel ratio. */
  width: number;
  height: number;
  pixelRatio: number;
}

/**
 * The file to play, or null to keep the poster: with reduced motion, Save-Data or a slow connection. Portrait
 * screens get the court turned upright at 720p; small landscape screens (a phone on its side) and screens that
 * draw 1280 pixels across or fewer get 720p; the rest 1080p.
 */
export function pickLoginVideo(hints: DeviceHints): LoginVideo | null {
  if (hints.reducedMotion || hints.saveData) return null;
  if (hints.effectiveType && SLOW_CONNECTIONS.has(hints.effectiveType)) return null;
  if (hints.portrait) return "court-portrait-720";
  const small = Math.min(hints.width, hints.height) <= 500 || hints.width * hints.pixelRatio <= 1280;
  return small ? "court-landscape-720" : "court-landscape-1080";
}
