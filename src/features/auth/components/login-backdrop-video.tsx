"use client";

import { useEffect, useRef, useState } from "react";
import { LOGIN_VIDEO_DIR, pickLoginVideo, type LoginVideo } from "../login-video";

interface NetworkInformation {
  saveData?: boolean;
  effectiveType?: string;
  addEventListener?: (type: "change", listener: () => void) => void;
  removeEventListener?: (type: "change", listener: () => void) => void;
}

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const PORTRAIT = "(orientation: portrait)";

function currentPick(): LoginVideo | null {
  const connection = (navigator as Navigator & { connection?: NetworkInformation }).connection;
  return pickLoginVideo({
    reducedMotion: matchMedia(REDUCED_MOTION).matches,
    saveData: connection?.saveData,
    effectiveType: connection?.effectiveType,
    portrait: matchMedia(PORTRAIT).matches,
    width: innerWidth,
    height: innerHeight,
    pixelRatio: devicePixelRatio,
  });
}

/**
 * The moving court over the poster (login-backdrop.tsx). Nothing loads until the page has: the poster is the
 * first paint and the LCP image, and the video fades in over it once it plays. It never plays with reduced
 * motion, Save-Data or a slow connection (`pickLoginVideo`), and pauses while the tab is hidden. Decorative:
 * hidden from assistive technology, muted, no controls.
 */
export function LoginBackdropVideo() {
  const [video, setVideo] = useState<LoginVideo | null>(null);
  const [playing, setPlaying] = useState(false);
  const ref = useRef<HTMLVideoElement>(null);

  // Once the page has loaded, and again when motion, orientation or the connection changes.
  useEffect(() => {
    const update = () => setVideo(currentPick());
    const start = () => update();
    if (document.readyState === "complete") start();
    else addEventListener("load", start, { once: true });
    const queries = [matchMedia(REDUCED_MOTION), matchMedia(PORTRAIT)];
    queries.forEach((q) => q.addEventListener("change", update));
    const connection = (navigator as Navigator & { connection?: NetworkInformation }).connection;
    connection?.addEventListener?.("change", update);
    return () => {
      removeEventListener("load", start);
      queries.forEach((q) => q.removeEventListener("change", update));
      connection?.removeEventListener?.("change", update);
    };
  }, []);

  // Plays while the tab is in view, and pauses while it is hidden.
  useEffect(() => {
    const el = ref.current;
    if (!el || !video) return;
    el.muted = true;
    const sync = () => {
      if (document.hidden) el.pause();
      else el.play().catch(() => {}); // A browser that refuses autoplay keeps the poster.
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, [video]);

  if (!video) return null;
  return (
    <video
      key={video}
      ref={ref}
      muted
      loop
      playsInline
      preload="auto"
      disablePictureInPicture
      disableRemotePlayback
      tabIndex={-1}
      aria-hidden
      data-video={video}
      data-playing={playing || undefined}
      onPlaying={() => setPlaying(true)}
      className="absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-700 data-playing:opacity-100"
    >
      <source src={`${LOGIN_VIDEO_DIR}/${video}.webm`} type="video/webm" />
      <source src={`${LOGIN_VIDEO_DIR}/${video}.mp4`} type="video/mp4" />
    </video>
  );
}
