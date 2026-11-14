// The two pieces of state behind the welcome map: the measured size of its frame, and the view
// that glides between the six-county overview and a search area.

import { useEffect, useRef, useState, type RefObject } from "react";

import type { Bbox } from "@/components/shared/geo/projection";
import { easeInOut, fitView, interpolateView, type Size, type View } from "@/components/welcome/map/view";

/**
 * The frame's size in CSS pixels. Until the browser has measured it (on the server and on the
 * first client render) this is `fallback`, which has the frame's default shape, so nothing jumps.
 */
export function useFrameSize<T extends HTMLElement>(fallback: Size): [RefObject<T | null>, Size] {
  const ref = useRef<T | null>(null);
  const [size, setSize] = useState<Size | null>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect;
      if (!box) return;
      const w = Math.round(box.width);
      const h = Math.round(box.height);
      if (w > 0 && h > 0) setSize((old) => (old && old.w === w && old.h === h ? old : { w, h }));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return [ref, size ?? fallback];
}

/** Somewhere the map can settle: an area to fit in the frame. `key` names it. */
export type ViewTarget = { key: string; bbox: Bbox; padding: number };

/** A target, or the exact view an interrupted move was showing when it was redirected. */
type Origin = ViewTarget | { key: "mid-move"; view: View };

type Move = { from: Origin; to: ViewTarget; progress: number };

const viewOf = (origin: Origin, size: Size): View =>
  "view" in origin ? origin.view : fitView(origin.bbox, size, origin.padding);

const shown = (move: Move, size: Size): View =>
  move.progress >= 1
    ? viewOf(move.to, size)
    : interpolateView(viewOf(move.from, size), viewOf(move.to, size), easeInOut(move.progress));

/**
 * The view to draw now. When `target.key` changes the view glides to the new target over
 * `durationMs` (straight there under prefers-reduced-motion). Targets are kept as areas, not
 * pixels, so resizing the window re-fits the view without replaying the move.
 */
export function useGlidingView(target: ViewTarget, size: Size, durationMs: number): { view: View; settled: View; moving: boolean } {
  const [move, setMove] = useState<Move>(() => ({ from: target, to: target, progress: 1 }));

  // A new target: start from whatever is on screen right now. (State derived from a changed prop
  // is set during render, so there is no frame at the destination before the move begins.)
  let current = move;
  if (move.to.key !== target.key) {
    const from: Origin = move.progress >= 1 ? move.to : { key: "mid-move", view: shown(move, size) };
    current = { from, to: target, progress: 0 };
    setMove(current);
  }

  const moving = current.progress < 1;
  const key = target.key;

  useEffect(() => {
    if (!moving) return;
    const instant = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const startedAt = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const progress = instant ? 1 : Math.min(1, Math.max(0, (now - startedAt) / durationMs));
      setMove((old) => (old.to.key === key ? { ...old, progress } : old));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [key, moving, durationMs]);

  return { view: shown(current, size), settled: viewOf(target, size), moving };
}
