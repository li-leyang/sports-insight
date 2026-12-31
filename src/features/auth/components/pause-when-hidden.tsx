"use client";

import { type HTMLAttributes, useEffect, useRef } from "react";

/**
 * A box whose CSS animations pause while the tab is in the background (`data-paused`, see court-backdrop.tsx),
 * so a forgotten sign-in tab costs nothing.
 */
export function PauseWhenHidden(props: HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const sync = () => ref.current?.toggleAttribute("data-paused", document.hidden);
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);
  return <div ref={ref} {...props} />;
}
