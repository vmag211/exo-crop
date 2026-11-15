"use client";

/**
 * The interactive light globe (same look as the descent): draggable, slowly turning, sunlit
 * NASA Blue Marble on a pale sky-to-cream background. Used on /data.
 * Drag with a pointer (with a little inertia) or focus it and use the arrow keys. It turns
 * slowly on its own for about eight seconds, or until touched, then rests and the render loop
 * idles. Reduced motion: no auto-rotation and no inertia.
 * No WebGL or no texture: a still image of the texture in a rounded frame, with a caption.
 */

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

import { EARTH_CREDIT, EARTH_SRC, preloadEarth } from "@/components/globe/earth";
import {
  createEarthRenderer,
  diskRadius,
  projectToScreen,
  type EarthRenderer,
  type EarthView,
  type ScreenPoint,
} from "@/components/globe/renderer";
import { HALO_BACKGROUND, HALO_RATIO, SKY_BACKGROUND, prefersReducedMotion } from "@/components/globe/sky";

export type GlobeProps = {
  className?: string;
  /** Places to mark with a labelled dot. */
  markers?: { lat: number; lon: number; label: string }[];
  /** Where the globe faces at first. Defaults to North Carolina. */
  focus?: { lat: number; lon: number };
};

/** The middle of the six Exo Crop counties, North Carolina. */
const NORTH_CAROLINA = { lat: 35.43, lon: -80.58 };
const FOV = 36;
const DIST = 4.2;
const AUTO_DEG_PER_MS = 0.003; // 3 degrees a second
const AUTO_SETTLE_MS = 8000; // the intro turn lasts about this long, then the globe rests
const KEY_STEP_LON = 15;
const KEY_STEP_LAT = 10;
const MAX_LAT = 75;

type Motion = {
  view: EarthView;
  targetLon: number;
  targetLat: number;
  vLon: number;
  vLat: number;
  auto: boolean;
  reduced: boolean;
  dragging: boolean;
  pointerId: number;
  lastX: number;
  lastY: number;
  lastT: number;
};

const clampLat = (lat: number) => Math.max(-MAX_LAT, Math.min(MAX_LAT, lat));

export function Globe({ className = "", markers = [], focus = NORTH_CAROLINA }: GlobeProps) {
  const [mode, setMode] = useState<"loading" | "live" | "still">("loading");
  const frameRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const markerRefs = useRef<(HTMLDivElement | null)[]>([]);
  const motionRef = useRef<Motion | null>(null);
  const scheduleRef = useRef<() => void>(() => {});
  const markersRef = useRef(markers);
  const focusRef = useRef(focus);

  useEffect(() => {
    markersRef.current = markers;
    scheduleRef.current();
  }, [markers]);

  useEffect(() => {
    const frame = frameRef.current;
    const host = hostRef.current;
    if (!frame || !host) return;
    let cancelled = false;
    let renderer: EarthRenderer | null = null;
    let canvas: HTMLCanvasElement | null = null;
    let raf = 0;
    let settle = 0;
    let last = 0;
    let onScreen = true;
    let cssW = 1;
    let cssH = 1;
    const point: ScreenPoint = { x: 0, y: 0, visible: false, facing: 0 };
    const start = focusRef.current;
    const reduced = prefersReducedMotion();
    const m: Motion = {
      view: { lon: start.lon, lat: clampLat(start.lat), dist: DIST, fovY: FOV },
      targetLon: start.lon,
      targetLat: clampLat(start.lat),
      vLon: 0,
      vLat: 0,
      auto: !reduced,
      reduced,
      dragging: false,
      pointerId: -1,
      lastX: 0,
      lastY: 0,
      lastT: 0,
    };
    motionRef.current = m;

    const placeMarkers = () => {
      const list = markersRef.current;
      for (let i = 0; i < list.length; i++) {
        const el = markerRefs.current[i];
        if (!el) continue;
        projectToScreen(list[i].lat, list[i].lon, m.view, cssW, cssH, point);
        el.style.transform = `translate3d(${point.x.toFixed(1)}px, ${point.y.toFixed(1)}px, 0)`;
        el.style.opacity = point.visible ? String(Math.min(1, point.facing * 5)) : "0";
        el.style.visibility = point.visible ? "visible" : "hidden";
      }
    };

    const tick = (now: number) => {
      raf = 0;
      if (!renderer) return;
      const dt = last ? Math.min(64, now - last) : 16;
      last = now;
      const v = m.view;
      let moving = m.dragging;
      if (!m.dragging) {
        if (Math.abs(m.vLon) + Math.abs(m.vLat) > 0.0004) {
          v.lon += m.vLon * dt;
          v.lat = clampLat(v.lat + m.vLat * dt);
          const decay = Math.exp(-dt / 320);
          m.vLon *= decay;
          m.vLat *= decay;
          m.targetLon = v.lon;
          m.targetLat = v.lat;
          moving = true;
        } else if (Math.abs(m.targetLon - v.lon) > 0.01 || Math.abs(m.targetLat - v.lat) > 0.01) {
          const k = 1 - Math.exp(-dt / 90);
          v.lon += (m.targetLon - v.lon) * k;
          v.lat += (m.targetLat - v.lat) * k;
          moving = true;
        } else if (m.auto) {
          v.lon -= AUTO_DEG_PER_MS * dt; // Earth turns west to east, so the view drifts west.
          m.targetLon = v.lon;
          moving = true;
        }
      }
      renderer.draw(v);
      placeMarkers();
      if (moving) schedule();
      else last = 0;
    };

    function schedule() {
      if (raf || !renderer || !onScreen || document.hidden) return;
      raf = requestAnimationFrame(tick);
    }
    scheduleRef.current = schedule;

    const resize = new ResizeObserver(([entry]) => {
      cssW = Math.max(1, entry.contentRect.width);
      cssH = Math.max(1, entry.contentRect.height);
      renderer?.resize(cssW, cssH);
      schedule();
    });
    const seen = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      if (onScreen) schedule();
    });
    const onVisibility = () => {
      if (!document.hidden) schedule();
    };

    preloadEarth().then(
      (img) => {
        if (cancelled) return;
        canvas = document.createElement("canvas");
        canvas.className = "absolute inset-0 h-full w-full";
        canvas.setAttribute("aria-hidden", "true");
        try {
          renderer = createEarthRenderer(canvas, img, () => {
            last = 0;
            schedule();
          });
        } catch {
          canvas = null;
          setMode("still");
          return;
        }
        host.appendChild(canvas);
        const rect = frame.getBoundingClientRect();
        cssW = Math.max(1, rect.width);
        cssH = Math.max(1, rect.height);
        renderer.resize(cssW, cssH);
        resize.observe(frame);
        seen.observe(frame);
        document.addEventListener("visibilitychange", onVisibility);
        setMode("live");
        schedule();
        // A short intro, then the globe settles: the render loop idles and the page stays calm
        // beside the reading text. Drag and the arrow keys still turn it. The turn eases out
        // through the same inertia a drag release uses, so it does not stop with a jolt.
        settle = window.setTimeout(() => {
          if (!m.auto) return;
          m.auto = false;
          m.vLon = -AUTO_DEG_PER_MS;
          schedule();
        }, AUTO_SETTLE_MS);
      },
      () => {
        if (!cancelled) setMode("still");
      },
    );

    return () => {
      cancelled = true;
      window.clearTimeout(settle);
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      resize.disconnect();
      seen.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      renderer?.dispose();
      renderer = null;
      canvas?.remove();
      scheduleRef.current = () => {};
      motionRef.current = null;
    };
  }, []);

  /** Degrees of arc per CSS pixel at the centre of the disk. */
  const degPerPx = () => {
    const m = motionRef.current;
    const el = frameRef.current;
    if (!m || !el) return 0.3;
    return 180 / Math.PI / Math.max(40, diskRadius(m.view, el.clientHeight));
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    const m = motionRef.current;
    if (!m || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    m.auto = false;
    m.dragging = true;
    m.pointerId = e.pointerId;
    m.vLon = 0;
    m.vLat = 0;
    m.lastX = e.clientX;
    m.lastY = e.clientY;
    m.lastT = e.timeStamp;
    scheduleRef.current();
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const m = motionRef.current;
    if (!m || !m.dragging || e.pointerId !== m.pointerId) return;
    const k = degPerPx();
    const dLon = -(e.clientX - m.lastX) * k;
    const dLat = (e.clientY - m.lastY) * k;
    const dt = Math.max(1, e.timeStamp - m.lastT);
    m.view.lon += dLon;
    m.view.lat = clampLat(m.view.lat + dLat);
    m.targetLon = m.view.lon;
    m.targetLat = m.view.lat;
    // Smoothed velocity in degrees per millisecond, for the inertia after release.
    m.vLon = m.vLon * 0.4 + (dLon / dt) * 0.6;
    m.vLat = m.vLat * 0.4 + (dLat / dt) * 0.6;
    m.lastX = e.clientX;
    m.lastY = e.clientY;
    m.lastT = e.timeStamp;
    scheduleRef.current();
  };

  const onPointerEnd = (e: PointerEvent<HTMLDivElement>) => {
    const m = motionRef.current;
    if (!m || !m.dragging || e.pointerId !== m.pointerId) return;
    m.dragging = false;
    m.pointerId = -1;
    // No inertia after a pause, or when motion is reduced.
    if (m.reduced || e.timeStamp - m.lastT > 90) {
      m.vLon = 0;
      m.vLat = 0;
    }
    const cap = 0.5;
    m.vLon = Math.max(-cap, Math.min(cap, m.vLon));
    m.vLat = Math.max(-cap, Math.min(cap, m.vLat));
    scheduleRef.current();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    // Modified arrows (Cmd/Alt+Left is Back) belong to the browser.
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const m = motionRef.current;
    if (!m) return;
    let dLon = 0;
    let dLat = 0;
    if (e.key === "ArrowLeft") dLon = -KEY_STEP_LON;
    else if (e.key === "ArrowRight") dLon = KEY_STEP_LON;
    else if (e.key === "ArrowUp") dLat = KEY_STEP_LAT;
    else if (e.key === "ArrowDown") dLat = -KEY_STEP_LAT;
    else return;
    e.preventDefault();
    m.auto = false;
    m.vLon = 0;
    m.vLat = 0;
    m.targetLon += dLon;
    m.targetLat = clampLat(m.targetLat + dLat);
    if (m.reduced) {
      m.view.lon = m.targetLon;
      m.view.lat = m.targetLat;
    }
    scheduleRef.current();
  };

  if (mode === "still") {
    return (
      <figure className={className}>
        <div className="overflow-hidden rounded-card border border-line shadow-card" style={{ background: SKY_BACKGROUND }}>
          {/* A plain img: the bundled texture, no optimisation server needed offline. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={EARTH_SRC}
            alt="A flat map of the whole Earth from NASA Blue Marble imagery"
            width={5400}
            height={2700}
            className="block h-auto w-full"
          />
        </div>
        <figcaption className="mt-3 text-sm text-muted">
          A still view of Earth: the turning globe could not start in this browser. {EARTH_CREDIT}.
        </figcaption>
      </figure>
    );
  }

  const markerNames = markers.map((mk) => mk.label).join(", ");
  const haloSize = `${(diskRadius({ lon: 0, lat: 0, dist: DIST, fovY: FOV }, 1) * 2 * HALO_RATIO * 100).toFixed(2)}%`;

  return (
    <figure className={className}>
      <div
        ref={frameRef}
        tabIndex={0}
        role="img"
        aria-roledescription="interactive globe"
        aria-label={`Globe of the Earth from NASA Blue Marble imagery. Drag it, or use the arrow keys, to turn it.${
          markerNames ? ` Marked: ${markerNames}.` : ""
        }`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onKeyDown={onKeyDown}
        className="relative aspect-square w-full cursor-grab touch-none select-none overflow-hidden rounded-card border border-line shadow-card focus-visible:rounded-card active:cursor-grabbing"
        style={{ background: SKY_BACKGROUND }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 aspect-square -translate-x-1/2 -translate-y-1/2 rounded-full transition-opacity duration-[250ms] motion-reduce:transition-none"
          style={{ width: haloSize, background: HALO_BACKGROUND, opacity: mode === "live" ? 1 : 0 }}
        />
        <div
          ref={hostRef}
          aria-hidden="true"
          className="absolute inset-0 transition-opacity duration-[250ms] motion-reduce:transition-none"
          style={{ opacity: mode === "live" ? 1 : 0 }}
        />
        {mode === "loading" ? <span className="sr-only">Loading the globe</span> : null}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          {markers.map((mk, i) => (
            <div
              key={`${mk.label}-${mk.lat}-${mk.lon}`}
              ref={(el) => {
                markerRefs.current[i] = el;
              }}
              className="absolute left-0 top-0 transition-opacity duration-150 motion-reduce:transition-none"
              style={{ visibility: "hidden", opacity: 0 }}
            >
              <span className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-paper bg-field-green shadow-card" />
              <span className="absolute left-2.5 top-0 -translate-y-1/2 whitespace-nowrap rounded-control border border-line bg-paper/90 px-2 py-0.5 text-[13px] font-medium leading-5 text-loam shadow-card">
                {mk.label}
              </span>
            </div>
          ))}
        </div>
      </div>
      <figcaption className="mt-3 text-sm text-muted">
        {EARTH_CREDIT}. Drag the globe, or focus it and use the arrow keys, to turn it.
      </figcaption>
    </figure>
  );
}
