"use client";

import { useEffect, useEffectEvent, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { edgeDay, type Edge } from "../edges";

/** How long a finger rests on a day before its edge lifts for dragging; moving sooner scrolls instead. */
const LONG_PRESS_MS = 450;
/** How far a resting finger may wander before it counts as a scroll. */
const SLOP_PX = 8;

export interface EdgeDrag {
  edge: Edge;
  /** The day under the pointer now (the edge snaps to whole days). */
  day: string;
}

/** The day cell under a point, if any. */
function dayAt(x: number, y: number): string | undefined {
  return document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-day]")?.dataset.day;
}

/**
 * Dragging the edges of trips, stays and events from day to day. A mouse (or pen) grabs an edge's grip; a
 * finger rests on the day for a moment, then drags. The edge snaps to the day under the pointer, Escape puts
 * it back, and letting go hands the edge and its day to `onDrop`. While a finger drags, the page doesn't scroll.
 * `onBegin` clears the way when an edge lifts (a day's card that would cover the days).
 */
export function useEdgeDrag(onDrop: (edge: Edge, day: string) => void, onBegin?: () => void) {
  const [drag, setDrag] = useState<EdgeDrag>();
  const press = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number; id: number }>(undefined);
  // The click that ends a drag lands on a day; it shouldn't also open it.
  const swallowClick = useRef(false);
  const dragging = drag !== undefined;

  const begin = (edge: Edge) => {
    onBegin?.();
    setDrag({ edge, day: edgeDay(edge) });
  };
  const cancelPress = () => {
    if (press.current) clearTimeout(press.current.timer);
    press.current = undefined;
  };

  const onMove = useEffectEvent((e: PointerEvent) => {
    const day = dayAt(e.clientX, e.clientY);
    if (day) setDrag((d) => (d && d.day !== day ? { ...d, day } : d));
  });
  const onUp = useEffectEvent(() => {
    const last = drag;
    setDrag(undefined);
    swallowClick.current = true;
    setTimeout(() => (swallowClick.current = false), 0);
    if (last) onDrop(last.edge, last.day);
  });

  useEffect(() => {
    if (!dragging) return;
    const end = () => setDrag(undefined);
    const escape = (e: KeyboardEvent) => e.key === "Escape" && end();
    const up = () => onUp();
    const move = (e: PointerEvent) => onMove(e);
    // A finger dragging an edge doesn't scroll the page, nor bring up the long-press menu.
    const still = (e: Event) => e.preventDefault();
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", up);
    document.addEventListener("pointercancel", end);
    document.addEventListener("keydown", escape);
    document.addEventListener("touchmove", still, { passive: false });
    document.addEventListener("contextmenu", still);
    return () => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", up);
      document.removeEventListener("pointercancel", end);
      document.removeEventListener("keydown", escape);
      document.removeEventListener("touchmove", still);
      document.removeEventListener("contextmenu", still);
    };
  }, [dragging]);
  useEffect(() => cancelPress, []);

  return {
    drag,
    /** For an edge's grip: a mouse or pen press grabs it at once. */
    grab: (edge: Edge) => (e: ReactPointerEvent) => {
      if (e.pointerType === "touch" || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      begin(edge);
    },
    /**
     * For a day: a finger resting on it lifts the edge `pick` finds under it (when there is one), and a finger
     * that moves first is scrolling.
     */
    press: (e: ReactPointerEvent, pick: () => Edge | undefined) => {
      if (e.pointerType !== "touch") return;
      cancelPress();
      const { clientX: x, clientY: y, pointerId: id } = e;
      const timer = setTimeout(() => {
        press.current = undefined;
        const edge = pick();
        if (!edge) return;
        navigator.vibrate?.(12);
        begin(edge);
      }, LONG_PRESS_MS);
      press.current = { timer, x, y, id };
    },
    /** For a day's pointer moves, ups and cancels: a finger that moves or lifts before the hold is done lets go. */
    release: (e: ReactPointerEvent) => {
      const p = press.current;
      if (!p || p.id !== e.pointerId) return;
      if (e.type === "pointermove" && Math.hypot(e.clientX - p.x, e.clientY - p.y) < SLOP_PX) return;
      cancelPress();
    },
    /** True for the click that ends a drag, which should not also open the day. */
    swallowClick: () => swallowClick.current,
  };
}
