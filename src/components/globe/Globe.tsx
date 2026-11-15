"use client";

/**
 * The interactive Earth: a draggable, zoomable, sunlit NASA Blue Marble globe. Used on /data (light
 * tone, a framed square on a pale sky) and in the landing hero (dark tone, no frame, on a deep
 * teal section).
 *
 * - Drag with a pointer (with a little inertia), or focus it and use the arrow keys. On a touch
 *   screen a sideways drag turns it and an up-or-down swipe scrolls the page (touch-action: pan-y),
 *   so the globe never traps the page on a phone. Zoom with the
 *   + and - buttons, the + and - keys, a two-finger pinch, or a trackpad pinch (ctrl or cmd plus
 *   wheel). A plain wheel is never captured: it scrolls the page.
 * - Markers are plain DOM dots positioned every frame; near ones merge into count circles. A tap
 *   (a pointer-up within 6 px and 350 ms of the pointer-down) on a dot opens its card; a tap on
 *   land opens a spot card that can analyze that point.
 * - It turns slowly on its own ("intro": about eight seconds, "until-touched": until the first
 *   touch), then rests and the render loop idles. Reduced motion: no auto-rotation, no inertia,
 *   instant moves.
 * - No WebGL or no texture: a still image of the texture with a caption.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { EARTH_CREDIT, EARTH_SRC, landAt, preloadEarth } from "@/components/globe/earth";
import { normLon, pickLatLon } from "@/components/globe/geo3d";
import { GlobeCard, placeGlobeCard, type GlobeCardTarget } from "@/components/globe/GlobeCard";
import { declutter, type DeclutterPoint, type DeclutterResult, type GlobeMarker } from "@/components/globe/markers";
import {
  createEarthRenderer,
  diskRadius,
  projectToScreen,
  type EarthRenderer,
  type EarthView,
  type ScreenPoint,
} from "@/components/globe/renderer";
import {
  HALO_BACKGROUND,
  HALO_DARK,
  HALO_DARK_RATIO,
  HALO_RATIO,
  SKY_BACKGROUND,
  prefersReducedMotion,
} from "@/components/globe/sky";

export type { GlobeMarker } from "@/components/globe/markers";

export type GlobeProps = {
  className?: string;
  /** Places to mark with a dot. Up to about a thousand: near ones merge into count circles. */
  markers?: GlobeMarker[];
  /** Where the globe faces at first. Defaults to North Carolina. */
  focus?: { lat: number; lon: number };
  /** "light": a framed square on a pale sky. "dark": no frame, for a deep teal section. Default light. */
  tone?: "light" | "dark";
  /** Click any land to open a card that can analyze that spot. Default true. */
  pickSpots?: boolean;
  /** Show the credit and hint under the globe. Default true. */
  caption?: boolean;
  /** "intro": turn for about eight seconds, then rest. "until-touched": turn until first touched. Default "intro". */
  autoTurn?: "intro" | "until-touched";
  /** Camera distance in Earth radii, 1.55 (close) to 4.6 (far). Default 4.2 light, 3.3 dark. */
  initialDist?: number;
};

/** The middle of the six Exo Crop counties, North Carolina. */
const NORTH_CAROLINA = { lat: 35.43, lon: -80.58 };
const EMPTY_MARKERS: GlobeMarker[] = [];
const EMPTY_RESULT: DeclutterResult = { singles: [], clusters: [] };

const FOV = 36;
const DIST_MIN = 1.55;
const DIST_MAX = 4.6;
const DIST_LIGHT = 4.2;
const DIST_DARK = 3.3;
const ZOOM_STEP = 0.78; // one + or - press multiplies the distance by this (or its inverse)
const CLUSTER_STEP = 0.7; // a cluster click zooms in by this much
const FLY_ZOOM_CAP = 2.6; // flying to a marker zooms in to at most this distance
const AUTO_DEG_PER_MS = 0.003; // 3 degrees a second
const AUTO_SETTLE_MS = 8000; // the intro turn lasts about this long, then the globe rests
const KEY_STEP_LON = 15;
const KEY_STEP_LAT = 10;
const MAX_LAT = 75;
const BASE_TAU = 90; // ms: how quickly the view eases toward its target
const FLY_TAU = 170; // slower for flights to a marker or cluster
const ZOOM_TAU = 130;
const DRAG_SLOP = 4; // px of movement before a press becomes a drag
const CLICK_PX = 6;
const CLICK_MS = 350;
const CLUSTER_PX = 26; // markers closer than this on screen merge
const CLUSTER_POOL = 60;
const LIST_MAX = 60;
const CENTRE_PICK_PX = 40;
// A featured dot carries a white label chip (left-[11px] in the markup). A click on the chip is a
// click on the marker: the hit area reaches from the dot's left edge to a little past the chip.
const CHIP_LEFT = 11;
const CHIP_PAD = 4;
const CHIP_REACH = 14;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const clampLat = (lat: number) => clamp(lat, -MAX_LAT, MAX_LAT);
const clampDist = (d: number) => clamp(d, DIST_MIN, DIST_MAX);
const clusterSize = (count: number) => 22 + Math.min(6, Math.floor(Math.log2(Math.max(2, count))));

type Motion = {
  view: EarthView;
  targetLon: number;
  targetLat: number;
  targetDist: number;
  vLon: number;
  vLat: number;
  tau: number;
  auto: boolean;
  reduced: boolean;
  dragging: boolean;
  moved: boolean;
  pinching: boolean;
  pinched: boolean;
  pinchBase: number;
  pinchDist0: number;
  pointerId: number;
  lastX: number;
  lastY: number;
  lastT: number;
  downX: number;
  downY: number;
  downT: number;
};

type Buf = {
  src: GlobeMarker[];
  pts: DeclutterPoint[];
  facing: Float32Array;
  state: Uint8Array;
  shown: Uint8Array;
  lastX: Float32Array;
  lastY: Float32Array;
  lastOp: Float32Array;
  /** The label chip's width in px per featured marker, measured once it first shows (0 = not yet). */
  chipW: Float32Array;
  singles: number[];
  clusters: DeclutterResult["clusters"];
};

type Api = {
  openMarker: (index: number, keyboard: boolean) => void;
  closeCard: (returnFocus: boolean) => void;
  zoomBy: (factor: number) => void;
  placeCardNow: () => void;
  hot: (index: number) => void;
};

type OpenCard = { target: GlobeCardTarget; keyboard: boolean; id: number };

function makeBuf(src: GlobeMarker[]): Buf {
  const n = src.length;
  return {
    src,
    pts: src.map((mk) => ({ x: 0, y: 0, visible: false, featured: !!mk.featured })),
    facing: new Float32Array(n),
    state: new Uint8Array(n),
    shown: new Uint8Array(n),
    lastX: new Float32Array(n).fill(Number.NaN),
    lastY: new Float32Array(n).fill(Number.NaN),
    lastOp: new Float32Array(n).fill(Number.NaN),
    chipW: new Float32Array(n),
    singles: [],
    clusters: [],
  };
}

/**
 * Dot classes. Featured: wheat with a paper ring. Others: tone-dependent. The marker wrapper is the
 * `group` and carries data-hot while the pointer or keyboard focus is on its dot: the dot grows and
 * takes a two-tone ring (a paper ring with a teal-deep gap, readable on ocean, land and cloud alike),
 * so a keyboard user can see which marker has focus.
 */
function dotClass(featured: boolean, dark: boolean): string {
  const base =
    "absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 transition-transform duration-150 " +
    "group-data-[hot]:scale-125 group-data-[hot]:ring-2 group-data-[hot]:ring-paper " +
    "group-data-[hot]:ring-offset-2 group-data-[hot]:ring-offset-teal-deep motion-reduce:transition-none";
  if (featured) return `${base} size-3.5 border-paper bg-wheat shadow-[0_0_0_4px_rgb(217_183_94/0.3)]`;
  return dark ? `${base} size-2.5 border-teal-soft bg-paper` : `${base} size-2.5 border-paper bg-teal shadow-card`;
}

function ZoomIcon({ plus }: { plus: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
      <path d={plus ? "M3 8h10M8 3v10" : "M3 8h10"} />
    </svg>
  );
}

export function Globe({
  className = "",
  markers = EMPTY_MARKERS,
  focus = NORTH_CAROLINA,
  tone = "light",
  pickSpots = true,
  caption = true,
  autoTurn = "intro",
  initialDist,
}: GlobeProps) {
  const dark = tone === "dark";
  const startDist = clampDist(initialDist ?? (dark ? DIST_DARK : DIST_LIGHT));
  const [mode, setMode] = useState<"loading" | "live" | "still">("loading");
  const [card, setCard] = useState<OpenCard | null>(null);
  const [zoomLimits, setZoomLimits] = useState({ canIn: startDist > DIST_MIN + 0.005, canOut: startDist < DIST_MAX - 0.005 });
  const frameRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const haloRef = useRef<HTMLDivElement>(null);
  const haloWrapRef = useRef<HTMLDivElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const hoverRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<HTMLDivElement>(null);
  const markerEls = useRef<(HTMLDivElement | null)[]>([]);
  const clusterEls = useRef<(HTMLDivElement | null)[]>([]);
  const cardAnchorRef = useRef<HTMLDivElement | null>(null);
  const cardTargetRef = useRef<GlobeCardTarget | null>(null);
  const apiRef = useRef<Api | null>(null);
  const scheduleRef = useRef<() => void>(() => {});
  const markersRef = useRef(markers);
  const focusRef = useRef(focus);
  const pickSpotsRef = useRef(pickSpots);

  useEffect(() => {
    markersRef.current = markers;
    scheduleRef.current();
  }, [markers]);

  useEffect(() => {
    pickSpotsRef.current = pickSpots;
  }, [pickSpots]);

  useEffect(() => {
    const frameEl = frameRef.current;
    const hostEl = hostRef.current;
    const surfaceEl = surfaceRef.current;
    if (!frameEl || !hostEl || !surfaceEl) return;
    // Plain constants keep their narrowed type inside the function declarations below.
    const frame: HTMLDivElement = frameEl;
    const host: HTMLDivElement = hostEl;
    const surface: HTMLDivElement = surfaceEl;
    let cancelled = false;
    let renderer: EarthRenderer | null = null;
    let canvas: HTMLCanvasElement | null = null;
    let earthImg: HTMLImageElement | null = null;
    let raf = 0;
    let settle = 0;
    let last = 0;
    let onScreen = true;
    let cssW = 1;
    let cssH = 1;
    let buf: Buf | null = null;
    let hotIndex = -1;
    let hoverCluster = false;
    let cardSeq = 0;
    let decorDist = -1;
    let decorH = -1;
    let fadeWidth = 0;
    let lastFade = -1;
    let lastOpen = false;
    const clusterShown: { text: string; size: number; on: boolean }[] = [];
    for (let i = 0; i < CLUSTER_POOL; i++) clusterShown.push({ text: "", size: 0, on: false });
    // Start clean: if this effect re-runs (the tone changed), earlier dots and circles must not linger.
    for (const el of markerEls.current) if (el) el.style.visibility = "hidden";
    for (const el of clusterEls.current) if (el) el.style.visibility = "hidden";
    const point: ScreenPoint = { x: 0, y: 0, visible: false, facing: 0 };
    const pointers = new Map<number, { x: number; y: number }>();
    const start = focusRef.current;
    const reduced = prefersReducedMotion();
    const m: Motion = {
      view: { lon: start.lon, lat: clampLat(start.lat), dist: startDist, fovY: FOV },
      targetLon: start.lon,
      targetLat: clampLat(start.lat),
      targetDist: startDist,
      vLon: 0,
      vLat: 0,
      tau: BASE_TAU,
      auto: !reduced,
      reduced,
      dragging: false,
      moved: false,
      pinching: false,
      pinched: false,
      pinchBase: startDist,
      pinchDist0: 1,
      pointerId: -1,
      lastX: 0,
      lastY: 0,
      lastT: 0,
      downX: 0,
      downY: 0,
      downT: 0,
    };

    // ---- the frame's decoration: the halo follows the zoom, the dark tone fades at the frame ----

    function syncDecor(): void {
      const v = m.view;
      if (v.dist === decorDist && cssH === decorH) return;
      decorDist = v.dist;
      decorH = cssH;
      const halo = haloRef.current;
      if (halo) {
        const w = Math.min(400, diskRadius(v, 1) * 2 * (dark ? HALO_DARK_RATIO : HALO_RATIO) * 100);
        halo.style.width = `${w.toFixed(2)}%`;
      }
      if (!dark) return;
      // With no frame, a zoomed-in disk would end in a hard rectangle: fade it out in a soft circle.
      const half = Math.min(cssW, cssH) / 2;
      const ratio = diskRadius(v, cssH) / half;
      // The glow belongs to the limb: once the limb leaves the frame the glow goes too.
      const wrap = haloWrapRef.current;
      if (wrap) wrap.style.opacity = clamp((1.3 - ratio) / 0.3, 0, 1).toFixed(2);
      fadeWidth = clamp((ratio - 0.98) * 0.6, 0, 0.14);
      const q = Math.round(fadeWidth * 1000);
      if (q === lastFade) return;
      lastFade = q;
      const mask =
        fadeWidth > 0
          ? `radial-gradient(circle closest-side at 50% 50%, #000 ${((1 - fadeWidth) * 100).toFixed(1)}%, transparent 100%)`
          : "";
      host.style.maskImage = mask;
      host.style.webkitMaskImage = mask;
    }

    // ---- markers, clusters, hover label ----------------------------------------------------

    function setHot(next: number): void {
      if (next === hotIndex) return;
      if (hotIndex >= 0) markerEls.current[hotIndex]?.removeAttribute("data-hot");
      hotIndex = next;
      if (next >= 0) markerEls.current[next]?.setAttribute("data-hot", "true");
      const label = hoverRef.current;
      if (label) {
        const mk = next >= 0 ? markersRef.current[next] : undefined;
        label.textContent = mk && !mk.featured ? mk.label : "";
        if (!mk || mk.featured) label.style.visibility = "hidden";
      }
      surface.style.cursor = next >= 0 || hoverCluster ? "pointer" : "";
    }

    function placeOverlay(): void {
      const list = markersRef.current;
      const n = list.length;
      if (!buf || buf.src !== list) {
        buf = makeBuf(list);
        hotIndex = -1;
        for (const el of markerEls.current) el?.removeAttribute("data-hot");
      }
      const b = buf;
      const v = m.view;
      const half = Math.min(cssW, cssH) / 2;
      const cx = cssW / 2;
      const cy = cssH / 2;
      for (let i = 0; i < n; i++) {
        const mk = list[i];
        projectToScreen(mk.lat, mk.lon, v, cssW, cssH, point);
        const p = b.pts[i];
        p.x = point.x;
        p.y = point.y;
        p.visible = point.visible && point.x > -24 && point.x < cssW + 24 && point.y > -24 && point.y < cssH + 24;
        b.facing[i] = point.facing;
      }
      const res = n > 0 ? declutter(b.pts, CLUSTER_PX) : EMPTY_RESULT;
      b.state.fill(0);
      for (let s = 0; s < res.singles.length; s++) b.state[res.singles[s]] = 1;
      b.singles = res.singles;

      for (let i = 0; i < n; i++) {
        const el = markerEls.current[i];
        if (!el) continue;
        let op = 0;
        if (b.state[i] === 1) {
          const p = b.pts[i];
          op = Math.min(1, b.facing[i] * 5);
          if (fadeWidth > 0) op *= clamp((1 - Math.hypot(p.x - cx, p.y - cy) / half) / fadeWidth, 0, 1);
          if (op < 0.02) {
            op = 0;
            b.state[i] = 0;
          } else {
            if (!(Math.abs(p.x - b.lastX[i]) <= 0.05) || !(Math.abs(p.y - b.lastY[i]) <= 0.05)) {
              el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`;
              b.lastX[i] = p.x;
              b.lastY[i] = p.y;
            }
            if (!(Math.abs(op - b.lastOp[i]) <= 0.01)) {
              el.style.opacity = op.toFixed(2);
              b.lastOp[i] = op;
            }
            if (!b.shown[i]) {
              el.style.visibility = "visible";
              b.shown[i] = 1;
            }
            // The chip's width does not change while the dot turns, so it is read once (a layout
            // read). hitTest uses it so that a click on the chip opens the marker.
            if (b.chipW[i] === 0 && b.pts[i].featured) {
              const chip = el.lastElementChild;
              if (chip instanceof HTMLElement) b.chipW[i] = chip.offsetWidth;
            }
            continue;
          }
        }
        if (b.shown[i]) {
          el.style.visibility = "hidden";
          el.style.opacity = "0";
          b.shown[i] = 0;
          b.lastOp[i] = 0;
          b.lastX[i] = Number.NaN;
        }
      }

      // Count circles from a fixed pool. If more than the pool would show, the biggest win.
      let clusters = res.clusters;
      if (clusters.length > CLUSTER_POOL) clusters = [...clusters].sort((a, c) => c.members.length - a.members.length).slice(0, CLUSTER_POOL);
      b.clusters = clusters;
      for (let k = 0; k < CLUSTER_POOL; k++) {
        const el = clusterEls.current[k];
        if (!el) continue;
        const shown = clusterShown[k];
        const c = clusters[k];
        let on = false;
        if (c) {
          let op = 1;
          if (fadeWidth > 0) op = clamp((1 - Math.hypot(c.x - cx, c.y - cy) / half) / fadeWidth, 0, 1);
          if (op >= 0.02) {
            on = true;
            el.style.transform = `translate3d(${c.x.toFixed(1)}px, ${c.y.toFixed(1)}px, 0)`;
            el.style.opacity = op.toFixed(2);
            const text = String(c.members.length);
            const size = clusterSize(c.members.length);
            const disc = el.firstElementChild as HTMLElement | null;
            if (disc && (shown.text !== text || shown.size !== size)) {
              disc.textContent = text;
              disc.style.width = `${size}px`;
              disc.style.height = `${size}px`;
              shown.text = text;
              shown.size = size;
            }
            if (!shown.on) el.style.visibility = "visible";
          }
        }
        if (!on && shown.on) el.style.visibility = "hidden";
        shown.on = on;
      }

      // The hover label follows its dot (featured dots carry their own label chip).
      const label = hoverRef.current;
      if (label) {
        if (hotIndex >= 0 && b.state[hotIndex] === 1 && !list[hotIndex].featured) {
          const p = b.pts[hotIndex];
          label.style.transform = `translate3d(${(p.x + 12).toFixed(1)}px, ${p.y.toFixed(1)}px, 0) translateY(-50%)`;
          label.style.visibility = "visible";
        } else if (label.style.visibility !== "hidden") {
          label.style.visibility = "hidden";
        }
      }
    }

    /** The dot or count circle under (x, y) in frame pixels, if any. */
    function hitTest(x: number, y: number): { kind: "single"; index: number } | { kind: "cluster"; index: number } | null {
      const b = buf;
      if (!b) return null;
      let best: { kind: "single"; index: number } | { kind: "cluster"; index: number } | null = null;
      let bestD = Infinity;
      for (let k = 0; k < b.clusters.length; k++) {
        if (!clusterShown[k]?.on) continue;
        const c = b.clusters[k];
        const r = clusterSize(c.members.length) / 2 + 4;
        const d = (c.x - x) ** 2 + (c.y - y) ** 2;
        if (d <= r * r && d < bestD) {
          bestD = d;
          best = { kind: "cluster", index: k };
        }
      }
      for (let s = 0; s < b.singles.length; s++) {
        const i = b.singles[s];
        if (b.state[i] !== 1) continue;
        const pt = b.pts[i];
        const r = pt.featured ? 14 : 12;
        let d = (pt.x - x) ** 2 + (pt.y - y) ** 2;
        let hit = d <= r * r;
        // A featured dot also answers on its label chip. The chip is drawn above the dots and count
        // circles around it, so where they overlap it wins (distance 0).
        const w = b.chipW[i];
        if (pt.featured && w > 0 && x >= pt.x - CHIP_REACH && x <= pt.x + CHIP_LEFT + w + CHIP_PAD && Math.abs(y - pt.y) <= CHIP_REACH) {
          hit = true;
          d = 0;
        }
        if (hit && d < bestD) {
          bestD = d;
          best = { kind: "single", index: i };
        }
      }
      return best;
    }

    // ---- the card ---------------------------------------------------------------------------

    function placeCardNow(): void {
      const anchor = cardAnchorRef.current;
      const target = cardTargetRef.current;
      if (!anchor || !target) return;
      const lat = target.kind === "marker" ? target.marker.lat : target.lat;
      const lon = target.kind === "marker" ? target.marker.lon : target.lon;
      projectToScreen(lat, lon, m.view, cssW, cssH, point);
      const inFrame = point.x > -40 && point.x < cssW + 40 && point.y > -40 && point.y < cssH + 40;
      placeGlobeCard(anchor, point.x, point.y, cssW, cssH, point.visible && inFrame);
    }

    function openCard(target: GlobeCardTarget, keyboard: boolean): void {
      cardTargetRef.current = target;
      lastOpen = true;
      setCard({ target, keyboard, id: ++cardSeq });
      schedule();
    }

    function closeCard(returnFocus: boolean): void {
      if (!cardTargetRef.current) return;
      cardTargetRef.current = null;
      lastOpen = false;
      setCard(null);
      if (returnFocus) surface.focus();
    }

    // ---- camera moves -----------------------------------------------------------------------

    function syncZoomButtons(): void {
      const canIn = m.targetDist > DIST_MIN + 0.005;
      const canOut = m.targetDist < DIST_MAX - 0.005;
      setZoomLimits((prev) => (prev.canIn === canIn && prev.canOut === canOut ? prev : { canIn, canOut }));
    }

    function zoomTo(dist: number): void {
      m.targetDist = clampDist(dist);
      if (m.reduced) m.view.dist = m.targetDist;
      syncZoomButtons();
      schedule();
    }

    function flyTo(lat: number, lon: number, dist?: number): void {
      m.auto = false;
      m.vLon = 0;
      m.vLat = 0;
      m.targetLat = clampLat(lat);
      m.targetLon = m.view.lon + normLon(lon - m.view.lon);
      if (dist !== undefined) m.targetDist = clampDist(dist);
      m.tau = FLY_TAU;
      if (m.reduced) {
        m.view.lon = m.targetLon;
        m.view.lat = m.targetLat;
        m.view.dist = m.targetDist;
      }
      syncZoomButtons();
      schedule();
    }

    function openMarker(index: number, keyboard: boolean): void {
      const mk = markersRef.current[index];
      if (!mk) return;
      flyTo(mk.lat, mk.lon, Math.min(m.targetDist, FLY_ZOOM_CAP));
      openCard({ kind: "marker", marker: mk }, keyboard);
    }

    function openSpot(lat: number, lon: number, keyboard: boolean): void {
      if (!earthImg) return;
      openCard({ kind: "spot", lat, lon, surface: landAt(earthImg, lat, lon) }, keyboard);
    }

    /** Fly to the middle of a cluster and zoom in one step; at full zoom open its nearest member. */
    function openCluster(k: number, x: number, y: number): void {
      const c = buf?.clusters[k];
      const list = markersRef.current;
      if (!c) return;
      if (m.targetDist <= DIST_MIN + 0.02) {
        let best = c.members[0];
        let bestD = Infinity;
        for (const i of c.members) {
          const p = buf!.pts[i];
          const d = (p.x - x) ** 2 + (p.y - y) ** 2;
          if (d < bestD) {
            bestD = d;
            best = i;
          }
        }
        openMarker(best, false);
        return;
      }
      // The mean direction of the members on the sphere (so groups across the date line work).
      let sx = 0;
      let sy = 0;
      let sz = 0;
      for (const i of c.members) {
        const la = (list[i].lat * Math.PI) / 180;
        const lo = (list[i].lon * Math.PI) / 180;
        sx += Math.cos(la) * Math.sin(lo);
        sy += Math.sin(la);
        sz += Math.cos(la) * Math.cos(lo);
      }
      const lat = (Math.atan2(sy, Math.hypot(sx, sz)) * 180) / Math.PI;
      const lon = (Math.atan2(sx, sz) * 180) / Math.PI;
      flyTo(lat, lon, m.targetDist * CLUSTER_STEP);
    }

    function onTap(x: number, y: number): void {
      const hit = hitTest(x, y);
      if (hit?.kind === "single") {
        openMarker(hit.index, false);
        return;
      }
      if (hit?.kind === "cluster") {
        openCluster(hit.index, x, y);
        return;
      }
      if (pickSpotsRef.current) {
        const spot = pickLatLon(m.view, cssW, cssH, x, y);
        if (spot) {
          openSpot(spot.lat, spot.lon, false);
          return;
        }
      }
      closeCard(false);
    }

    /** Enter or Space: the nearest dot within a short way of the centre, else the spot at the centre. */
    function openCentre(): void {
      const b = buf;
      if (b) {
        let best = -1;
        let bestD = CENTRE_PICK_PX * CENTRE_PICK_PX;
        for (let s = 0; s < b.singles.length; s++) {
          const i = b.singles[s];
          if (b.state[i] !== 1) continue;
          const d = (b.pts[i].x - cssW / 2) ** 2 + (b.pts[i].y - cssH / 2) ** 2;
          if (d <= bestD) {
            bestD = d;
            best = i;
          }
        }
        if (best >= 0) {
          openMarker(best, true);
          return;
        }
      }
      if (pickSpotsRef.current) openSpot(m.view.lat, normLon(m.view.lon), true);
    }

    // ---- the frame loop ---------------------------------------------------------------------

    const tick = (now: number) => {
      raf = 0;
      if (!renderer) return;
      const dt = last ? Math.min(64, now - last) : 16;
      last = now;
      const v = m.view;
      let moving = m.dragging || m.pinching;
      if (!m.dragging && !m.pinching) {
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
          const k = 1 - Math.exp(-dt / m.tau);
          v.lon += (m.targetLon - v.lon) * k;
          v.lat += (m.targetLat - v.lat) * k;
          moving = true;
        } else {
          m.tau = BASE_TAU;
          if (m.auto) {
            v.lon -= AUTO_DEG_PER_MS * dt; // Earth turns west to east, so the view drifts west.
            m.targetLon = v.lon;
            moving = true;
          }
        }
      }
      if (Math.abs(m.targetDist - v.dist) > 0.0008) {
        v.dist += (m.targetDist - v.dist) * (1 - Math.exp(-dt / ZOOM_TAU));
        moving = true;
      } else {
        v.dist = m.targetDist;
      }
      renderer.draw(v);
      syncDecor();
      placeOverlay();
      placeCardNow();
      if (moving) schedule();
      else last = 0;
    };

    function schedule() {
      if (raf || !renderer || !onScreen || document.hidden) return;
      raf = requestAnimationFrame(tick);
    }
    scheduleRef.current = schedule;

    // The turn pauses while the pointer is over the globe or the keyboard is on it: a dot (and its
    // label chip) must not drift away from the pointer that is aiming at it. Like a press, it does
    // not resume ("until-touched" means exactly that).
    const stopAuto = () => {
      m.auto = false;
    };

    apiRef.current = {
      openMarker,
      closeCard,
      zoomBy: (factor) => {
        m.auto = false;
        zoomTo(m.targetDist * factor);
      },
      placeCardNow,
      // Focus on a marker's list button (a keyboard or screen-reader user) pauses the turn as well,
      // so the ring on its dot does not drift. The list sits outside the surface, so focusin there
      // does not reach stopAuto.
      hot: (index) => {
        if (index >= 0) stopAuto();
        setHot(index);
      },
    };

    // ---- input ------------------------------------------------------------------------------

    /** Degrees of arc per CSS pixel at the centre of the disk. */
    const degPerPx = () => 180 / Math.PI / Math.max(40, diskRadius(m.view, cssH));

    const local = (e: { clientX: number; clientY: number }) => {
      const r = surface.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      try {
        surface.setPointerCapture(e.pointerId);
      } catch {
        // A pointer that is already gone: nothing to capture.
      }
      m.auto = false;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        m.dragging = true;
        m.moved = false;
        m.pinched = false;
        m.pointerId = e.pointerId;
        m.vLon = 0;
        m.vLat = 0;
        m.targetLon = m.view.lon;
        m.targetLat = m.view.lat;
        m.tau = BASE_TAU;
        m.lastX = m.downX = e.clientX;
        m.lastY = m.downY = e.clientY;
        m.lastT = m.downT = e.timeStamp;
      } else if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        m.dragging = false;
        m.pinching = true;
        m.pinched = true;
        m.pinchDist0 = Math.max(10, Math.hypot(a.x - b.x, a.y - b.y));
        m.pinchBase = m.targetDist;
      }
      schedule();
    };

    const onPointerMove = (e: PointerEvent) => {
      const p = pointers.get(e.pointerId);
      if (p) {
        p.x = e.clientX;
        p.y = e.clientY;
      }
      if (m.pinching && pointers.size >= 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.max(10, Math.hypot(a.x - b.x, a.y - b.y));
        const dist = clampDist(m.pinchBase * (m.pinchDist0 / d));
        m.targetDist = dist;
        m.view.dist = dist;
        syncZoomButtons();
        schedule();
        return;
      }
      if (m.dragging && e.pointerId === m.pointerId) {
        if (!m.moved) {
          if (Math.hypot(e.clientX - m.downX, e.clientY - m.downY) <= DRAG_SLOP) return;
          m.moved = true;
          m.lastX = e.clientX;
          m.lastY = e.clientY;
          m.lastT = e.timeStamp;
          return;
        }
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
        schedule();
        return;
      }
      if (e.pointerType === "mouse" && pointers.size === 0 && buf) {
        const { x, y } = local(e);
        const hit = hitTest(x, y);
        hoverCluster = hit?.kind === "cluster";
        const next = hit?.kind === "single" ? hit.index : -1;
        if (next !== hotIndex) {
          setHot(next);
          schedule();
        } else {
          surface.style.cursor = next >= 0 || hoverCluster ? "pointer" : "";
        }
      }
    };

    const endPointer = (e: PointerEvent, cancelled: boolean) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.delete(e.pointerId);
      if (m.pinching) {
        if (pointers.size < 2) {
          m.pinching = false;
          const rest = [...pointers.entries()][0];
          if (rest) {
            // One finger left: carry on dragging from where it is, without a jump.
            m.dragging = true;
            m.moved = true;
            m.pointerId = rest[0];
            m.lastX = rest[1].x;
            m.lastY = rest[1].y;
            m.lastT = e.timeStamp;
            m.vLon = 0;
            m.vLat = 0;
          }
        }
        schedule();
        return;
      }
      if (!m.dragging || e.pointerId !== m.pointerId) return;
      m.dragging = false;
      m.pointerId = -1;
      // No inertia after a pause, after a plain tap, or when motion is reduced.
      if (m.reduced || !m.moved || e.timeStamp - m.lastT > 90) {
        m.vLon = 0;
        m.vLat = 0;
      }
      const cap = 0.5;
      m.vLon = clamp(m.vLon, -cap, cap);
      m.vLat = clamp(m.vLat, -cap, cap);
      const isTap =
        !cancelled &&
        !m.pinched &&
        Math.hypot(e.clientX - m.downX, e.clientY - m.downY) <= CLICK_PX &&
        e.timeStamp - m.downT <= CLICK_MS;
      if (isTap) {
        const { x, y } = local(e);
        onTap(x, y);
      }
      schedule();
    };
    const onPointerUp = (e: PointerEvent) => endPointer(e, false);
    const onPointerCancel = (e: PointerEvent) => endPointer(e, true);
    const onPointerLeave = () => {
      if (hotIndex >= 0 || hoverCluster) {
        hoverCluster = false;
        setHot(-1);
        surface.style.cursor = "";
        schedule();
      }
    };

    // A trackpad pinch arrives as a wheel event with ctrlKey set (cmd+wheel is browser zoom on a
    // Mac): zoom the globe instead. A plain wheel is left alone so the page keeps scrolling.
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      m.auto = false;
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      zoomTo(m.targetDist * Math.exp(clamp(dy, -60, 60) * 0.01));
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (lastOpen) {
          e.preventDefault();
          closeCard(false);
        }
        return;
      }
      // Modified keys (Cmd/Alt+Left is Back, Ctrl+plus is browser zoom) belong to the browser.
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      let dLon = 0;
      let dLat = 0;
      if (e.key === "ArrowLeft") dLon = -KEY_STEP_LON;
      else if (e.key === "ArrowRight") dLon = KEY_STEP_LON;
      else if (e.key === "ArrowUp") dLat = KEY_STEP_LAT;
      else if (e.key === "ArrowDown") dLat = -KEY_STEP_LAT;
      else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        m.auto = false;
        zoomTo(m.targetDist * ZOOM_STEP);
        return;
      } else if (e.key === "-" || e.key === "_") {
        e.preventDefault();
        m.auto = false;
        zoomTo(m.targetDist / ZOOM_STEP);
        return;
      } else if (e.key === "Enter") {
        e.preventDefault();
        m.auto = false;
        openCentre();
        return;
      } else if (e.key === " ") {
        // Space acts on key-up, like a button: opening the card moves focus into it, and the
        // matching key-up must not land on (and press) the card's own button.
        e.preventDefault();
        m.auto = false;
        return;
      } else return;
      e.preventDefault();
      m.auto = false;
      m.vLon = 0;
      m.vLat = 0;
      m.tau = BASE_TAU;
      m.targetLon += dLon;
      m.targetLat = clampLat(m.targetLat + dLat);
      if (m.reduced) {
        m.view.lon = m.targetLon;
        m.view.lat = m.targetLat;
      }
      schedule();
    };

    // A press anywhere outside the globe and its card (the dark globe has no frame, so its corners
    // count as outside) closes the card. Presses on the globe itself are handled by onTap.
    const onDocPointerDown = (e: PointerEvent) => {
      if (!cardTargetRef.current || !(e.target instanceof Node)) return;
      const t = e.target;
      if (surface.contains(t) || cardAnchorRef.current?.contains(t) || controlsRef.current?.contains(t)) return;
      closeCard(false);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === " " && !e.altKey && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        openCentre();
      }
    };

    const resize = new ResizeObserver(([entry]) => {
      cssW = Math.max(1, entry.contentRect.width);
      cssH = Math.max(1, entry.contentRect.height);
      renderer?.resize(cssW, cssH);
      decorH = -1;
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
          renderer = createEarthRenderer(
            canvas,
            img,
            () => {
              last = 0;
              schedule();
            },
            { tone },
          );
        } catch {
          canvas = null;
          setMode("still");
          return;
        }
        earthImg = img;
        host.appendChild(canvas);
        const rect = frame.getBoundingClientRect();
        cssW = Math.max(1, rect.width);
        cssH = Math.max(1, rect.height);
        renderer.resize(cssW, cssH);
        resize.observe(frame);
        seen.observe(frame);
        document.addEventListener("visibilitychange", onVisibility);
        document.addEventListener("pointerdown", onDocPointerDown);
        surface.addEventListener("pointerdown", onPointerDown);
        surface.addEventListener("pointermove", onPointerMove);
        surface.addEventListener("pointerup", onPointerUp);
        surface.addEventListener("pointercancel", onPointerCancel);
        surface.addEventListener("pointerleave", onPointerLeave);
        surface.addEventListener("pointerenter", stopAuto);
        surface.addEventListener("focusin", stopAuto);
        surface.addEventListener("keydown", onKeyDown);
        surface.addEventListener("keyup", onKeyUp);
        surface.addEventListener("wheel", onWheel, { passive: false });
        setMode("live");
        schedule();
        // "intro": a short turn, then the globe settles: the render loop idles and the page stays
        // calm beside the reading text. The turn eases out through the same inertia a drag release
        // uses, so it does not stop with a jolt. "until-touched" turns until the first touch.
        if (autoTurn === "intro") {
          settle = window.setTimeout(() => {
            if (!m.auto) return;
            m.auto = false;
            m.vLon = -AUTO_DEG_PER_MS;
            schedule();
          }, AUTO_SETTLE_MS);
        }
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
      document.removeEventListener("pointerdown", onDocPointerDown);
      surface.removeEventListener("pointerdown", onPointerDown);
      surface.removeEventListener("pointermove", onPointerMove);
      surface.removeEventListener("pointerup", onPointerUp);
      surface.removeEventListener("pointercancel", onPointerCancel);
      surface.removeEventListener("pointerleave", onPointerLeave);
      surface.removeEventListener("pointerenter", stopAuto);
      surface.removeEventListener("focusin", stopAuto);
      surface.removeEventListener("keydown", onKeyDown);
      surface.removeEventListener("keyup", onKeyUp);
      surface.removeEventListener("wheel", onWheel);
      renderer?.dispose();
      renderer = null;
      canvas?.remove();
      scheduleRef.current = () => {};
      apiRef.current = null;
      cardTargetRef.current = null;
      setCard(null);
    };
  }, [tone, autoTurn, startDist, dark]);

  const onCardReady = useCallback(() => apiRef.current?.placeCardNow(), []);
  const onCardClose = useCallback(() => apiRef.current?.closeCard(true), []);

  // The marker list for the screen reader: featured places first, at most LIST_MAX.
  const listed = useMemo(() => {
    const items = markers.map((mk, index) => ({ mk, index }));
    return [...items.filter((it) => it.mk.featured), ...items.filter((it) => !it.mk.featured)].slice(0, LIST_MAX);
  }, [markers]);

  if (mode === "still") {
    return (
      <figure className={className}>
        {dark ? (
          <div className="overflow-hidden rounded-[50%] border border-paper/20" style={{ background: "var(--color-teal-deep)" }}>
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
        ) : (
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
        )}
        <figcaption className={dark ? "mt-3 text-[13px] leading-[1.45] text-paper/70" : "mt-3 text-sm text-muted"}>
          A still view of Earth: the turning globe could not start in this browser. {EARTH_CREDIT}.
        </figcaption>
      </figure>
    );
  }

  const live = mode === "live";
  const markerNames =
    markers.length === 0
      ? ""
      : markers.length <= 6
        ? ` Marked: ${markers.map((mk) => mk.label).join(", ")}.`
        : ` ${markers.length} places are marked: use the list of places that follows the globe.`;
  const haloRatio = dark ? HALO_DARK_RATIO : HALO_RATIO;
  const haloSize = `${(diskRadius({ lon: 0, lat: 0, dist: startDist, fovY: FOV }, 1) * 2 * haloRatio * 100).toFixed(2)}%`;
  const hint =
    markers.length > 0 && pickSpots
      ? "Click a dot to open a field, or any land to analyze that spot."
      : markers.length > 0
        ? "Click a dot to open a field."
        : pickSpots
          ? "Click any land to analyze that spot."
          : "";
  const control =
    "inline-flex size-8 items-center justify-center rounded-control border transition-colors pointer-coarse:size-11 disabled:cursor-not-allowed disabled:opacity-40 " +
    (dark
      ? "border-paper/25 bg-paper/10 text-paper not-disabled:hover:bg-paper/20 focus-visible:outline-paper"
      : "border-line bg-paper text-loam not-disabled:hover:border-sage not-disabled:hover:bg-teal-soft");

  return (
    <figure className={className}>
      <div
        ref={frameRef}
        className={`relative aspect-square w-full select-none ${dark ? "" : "overflow-hidden rounded-card border border-line shadow-card"}`}
        style={dark ? undefined : { background: SKY_BACKGROUND }}
      >
        <div ref={haloWrapRef} aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div
            ref={haloRef}
            className="absolute left-1/2 top-1/2 aspect-square -translate-x-1/2 -translate-y-1/2 rounded-full transition-opacity duration-[250ms] motion-reduce:transition-none"
            style={{ width: haloSize, background: dark ? HALO_DARK : HALO_BACKGROUND, opacity: live ? 1 : 0 }}
          />
        </div>
        <div
          ref={hostRef}
          aria-hidden="true"
          className="absolute inset-0 transition-opacity duration-[250ms] motion-reduce:transition-none"
          style={{ opacity: live ? 1 : 0 }}
        />
        {mode === "loading" ? <span className="sr-only">Loading the globe</span> : null}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          {markers.map((mk, i) => (
            <div
              key={i}
              ref={(el) => {
                markerEls.current[i] = el;
              }}
              className="group absolute left-0 top-0 transition-opacity duration-150 motion-reduce:transition-none"
              style={{ visibility: "hidden", opacity: 0, zIndex: mk.featured ? 2 : 1 }}
            >
              <span className={dotClass(!!mk.featured, dark)} />
              {mk.featured ? (
                <span className="absolute left-[11px] top-0 -translate-y-1/2 whitespace-nowrap rounded-control border border-line bg-paper px-2 py-0.5 text-[13px] font-medium leading-5 text-loam shadow-card">
                  {mk.label}
                </span>
              ) : null}
            </div>
          ))}
          {Array.from({ length: CLUSTER_POOL }, (_, k) => (
            <div
              key={k}
              ref={(el) => {
                clusterEls.current[k] = el;
              }}
              className="absolute left-0 top-0 z-[1]"
              style={{ visibility: "hidden", opacity: 0 }}
            >
              <span
                className={`figure absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 text-[12px] font-semibold leading-none ${
                  dark ? "border-teal-soft bg-paper text-teal-deep" : "border-paper bg-teal text-paper shadow-card"
                }`}
                style={{ width: 24, height: 24 }}
              />
            </div>
          ))}
          <div
            ref={hoverRef}
            className="absolute left-0 top-0 z-[3] whitespace-nowrap rounded-control border border-line bg-paper px-2 py-0.5 text-[13px] font-medium leading-5 text-loam shadow-card"
            style={{ visibility: "hidden" }}
          />
        </div>
        <div
          ref={surfaceRef}
          tabIndex={0}
          role="application"
          aria-roledescription="interactive globe"
          aria-label={`Globe of the Earth from NASA Blue Marble imagery. Drag it, or use the arrow keys, to turn it. Plus and minus zoom. Enter opens the spot at the centre.${markerNames}`}
          className={`absolute inset-0 cursor-grab touch-pan-y active:cursor-grabbing focus-visible:-outline-offset-4 ${
            dark ? "rounded-full focus-visible:outline-paper" : "rounded-card"
          }`}
        />
        {card ? (
          <GlobeCard
            key={card.id}
            target={card.target}
            anchorRef={cardAnchorRef}
            onClose={onCardClose}
            onReady={onCardReady}
            focusIn={card.keyboard}
          />
        ) : null}
        {live ? (
          <div ref={controlsRef} className="absolute bottom-3 right-3 z-10 flex flex-col gap-1.5">
            <button
              type="button"
              aria-label="Zoom in"
              disabled={!zoomLimits.canIn}
              onClick={() => apiRef.current?.zoomBy(ZOOM_STEP)}
              className={control}
            >
              <ZoomIcon plus />
            </button>
            <button
              type="button"
              aria-label="Zoom out"
              disabled={!zoomLimits.canOut}
              onClick={() => apiRef.current?.zoomBy(1 / ZOOM_STEP)}
              className={control}
            >
              <ZoomIcon plus={false} />
            </button>
          </div>
        ) : null}
      </div>
      {listed.length > 0 ? (
        <ul className="sr-only" aria-label="Places marked on the globe">
          {listed.map(({ mk, index }) => (
            <li key={index}>
              <button
                type="button"
                tabIndex={mk.featured ? 0 : -1}
                onClick={(e) => apiRef.current?.openMarker(index, e.detail === 0)}
                onFocus={() => apiRef.current?.hot(index)}
                onBlur={() => apiRef.current?.hot(-1)}
              >
                {mk.label}
                {mk.detail ? `, ${mk.detail}` : ""}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {caption ? (
        <figcaption className={dark ? "mt-3 text-[13px] leading-[1.45] text-paper/60" : "mt-3 text-sm text-muted"}>
          {dark
            ? `${EARTH_CREDIT}. Drag to turn, pinch or use + and − to zoom.${hint ? ` ${hint}` : ""}`
            : `${EARTH_CREDIT}. Drag the globe, or focus it and use the arrow keys, to turn it.`}
        </figcaption>
      ) : null}
    </figure>
  );
}
