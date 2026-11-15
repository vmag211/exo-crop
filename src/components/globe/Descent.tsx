"use client";

/**
 * The descent: plays once per session per field when the URL has ?from=welcome, then removes
 * that param (other params kept, no scroll). A fixed overlay over the already-rendered page. It starts
 * on the dark teal of the landing hero, the Earth turns up out of it, one slow eased camera move goes
 * from orbit to the field's point on the globe, and NASA satellite imagery of that spot resolves out of
 * the blur (any point on Earth) while a square lens closes in on it. Then it fades out to reveal the
 * Field Story. About 7 seconds. Skip button and Esc end it at once. The lens marks where the field is,
 * not its boundary: the data has a point and an acreage, no outline.
 *
 * Close-up imagery: NASA GIBS Landsat WELD tiles (see imagery.ts), two plates positioned on the
 * point's screen position every frame: a wide one (zoom 9) and a close one (zoom 12). The bundled
 * Blue Marble globe stays drawn underneath, so nothing ever shows a gap.
 *
 * It never blocks and never ends on a blank screen. In order:
 *   a) online and the tiles arrive in time: the close-up imagery, anywhere on Earth;
 *   b) offline or no tiles, and the point is inside the six counties: today's flat county map,
 *      faded in early so the blur of the 4096 px texture never shows;
 *   c) offline or no tiles anywhere else: the camera stops where Blue Marble still reads, the lens sits
 *      over the globe and the caption says close-up imagery needs internet.
 * No WebGL, a slow Earth texture (over 1.5 s) or reduced motion shows a still caption for 1 second.
 * Tiles are decided by the clock, never waited for: a slow connection changes what is shown, not how
 * long the descent lasts.
 */

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { preloadEarth } from "@/components/globe/earth";
import { GIBS_WELD, groundMetresPerPx } from "@/components/globe/imagery";
import { ImageryPlate, type PlateProgress } from "@/components/globe/ImageryPlate";
import {
  createEarthRenderer,
  diskRadius,
  projectToScreen,
  type EarthRenderer,
  type EarthView,
} from "@/components/globe/renderer";
import { HALO_BACKGROUND, HALO_RATIO, SKY_BACKGROUND, prefersReducedMotion } from "@/components/globe/sky";
import { buttonClass } from "@/components/shared/Button";
import { formatAcres } from "@/components/shared/format";
import { CountyBase } from "@/components/shared/geo/CountyBase";
import { SIX_COUNTY_BBOX, bboxAround, makeProjection } from "@/components/shared/geo/projection";
import { useLocale, useT } from "@/lib/i18n/client";

export type DescentProps = {
  field: { id: string; name: string; county: string; acres?: number; lat: number; lon: number };
};

const storageKey = (id: string) => `exo:descent:${id}`;

function hasPlayed(id: string): boolean {
  try {
    return window.sessionStorage.getItem(storageKey(id)) !== null;
  } catch {
    return false;
  }
}

function markPlayed(id: string): void {
  try {
    window.sessionStorage.setItem(storageKey(id), "1");
  } catch {
    // Storage blocked (private mode): the descent may play again, which is harmless.
  }
}

const noSubscribe = () => () => {};

export function Descent({ field }: DescentProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const fromWelcome = searchParams.get("from") === "welcome";
  const played = useSyncExternalStore(
    noSubscribe,
    () => hasPlayed(field.id),
    () => false,
  );
  const [done, setDone] = useState(false);

  const removeFromParam = useCallback(() => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("from");
    const qs = params.toString();
    router.replace(`${pathname}${qs ? `?${qs}` : ""}`, { scroll: false });
  }, [pathname, router, searchParams]);

  // Already played for this field this session: just tidy the URL.
  useEffect(() => {
    if (fromWelcome && played && !done) removeFromParam();
  }, [done, fromWelcome, played, removeFromParam]);

  const onEnd = useCallback(() => {
    markPlayed(field.id);
    setDone(true);
    removeFromParam();
  }, [field.id, removeFromParam]);

  if (!fromWelcome || played || done) return null;
  return <DescentOverlay field={field} onEnd={onEnd} />;
}

// Timeline, in milliseconds from mount. The whole thing is counted from mount, so a late Earth texture
// joins the move part-way and slow tiles change the picture, never the length.
const SPIN_END = 1200;
const POS_END = 3300; // the camera is centred on the field before it drops into the last 0.25 radii
const MOVE_END = 5600; // altitude settles; the lens reads over the picture until the fade
const LENS_IN_START = 4300;
const LENS_IN_END = 5300;
const FADE_START = 6400;
const TOTAL = 7000; // at most 7.2 s
const TEXTURE_TIMEOUT = 1500;
const STILL_FOR = 1000;

const ALT_START = 6.4; // Earth radii above the surface
const ALT_END = 0.012; // about 25 km: the county map's end altitude when the field has no acreage
const ALT_GLOBE_END = 0.05; // about 100 km half-height: where Blue Marble still reads
const ALT_WIDE_END = 0.034; // the zoom-9 tiles stay sharp down to here when the close tiles are late
const CAPTION_SWITCH_ALT = 0.45;
const FOV = 36;
const MAX_DPR = 1.5; // full-viewport canvas: keep fill rate modest on integrated GPUs

// The backdrop: the landing hero's dark teal at first, then the pale sky once the Earth fills the view.
const SKY_FROM = 2.5; // altitudes (Earth radii): sky layer 0 at SKY_FROM, 1 at SKY_TO
const SKY_TO = 0.6;

// Satellite imagery, by altitude (Earth radii). The wide plate fades in over Z9_*, the close one over Z12_*.
const Z9 = 9;
const Z12 = 12;
const PLATE_COLS = 5;
const PLATE_ROWS = 4; // 20 tiles per plate, 40 requests in all
const Z9_FROM = 0.09;
const Z9_TO = 0.045;
const Z12_FROM = 0.03;
const Z12_TO = 0.015;
const DECIDE_Z9_AT = 0.11; // is the wide plate ready? if not, fall back before it would have shown
const DECIDE_Z12_AT = 0.05; // is the close plate ready? if not, stop where the wide one is still sharp
const PLATE_READY = 0.7; // share of tiles that must have settled (loaded, or known to hold no data)
const PLATE_FADE_RATE = 2; // opacity per second at most: a layer never pops, whatever the altitude ramp
const IMG_KM_MIN = 6; // half-height of the end frame (km): z12 pixels stay about 2 to 3 screen px
const IMG_KM_MAX = 24;
const IMG_KM_DEFAULT = 12; // when the field has no usable acreage

// County map (fallback b): flat map frame (CSS "slice" fit, so it always covers the viewport).
const MAP_W = 1600;
const MAP_H = 900;
const MAP_KM = 24; // half-height of the frame (km) when the field has no acreage
const MAP_KM_MIN = 3;
const MAP_ZOOM = 1.5;
const MAP_FROM = 0.08; // the map fades in from this altitude, so the texture's blur never shows
const MAP_TO = 0.03;
const SQ_M_PER_ACRE = 4046.86;
const FRAME_PER_FIELD = 6; // the frame is about six field-widths across, so the field sits inside the lens
const KM_PER_ALT = 2070; // visible half-height in km per Earth radius of altitude at FOV 36

// The lens: a square viewfinder in screen pixels, centred on the field point.
const LENS = 168;
const LENS_FROM = 2.4; // starting scale: it closes in from wide to LENS

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const easeInOutCubic = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeInOutSine = (x: number) => (1 - Math.cos(Math.PI * x)) / 2;
const easeOutCubic = (x: number) => 1 - Math.pow(1 - x, 3);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
/** 0 at `from`, 1 at `to`, as an altitude falls from `from` to `to`. */
const rampDown = (alt: number, from: number, to: number) => clamp01((from - alt) / (from - to));

function inSixCounties(lat: number, lon: number): boolean {
  const b = SIX_COUNTY_BBOX;
  return lat >= b.south && lat <= b.north && lon >= b.west && lon <= b.east;
}

function usableAcres(acres: number | undefined): number | null {
  return typeof acres === "number" && Number.isFinite(acres) && acres > 0 ? acres : null;
}

/** Half-height of the imagery end frame in km: about six field-widths, at least 6 km, at most 24 km. */
function imageryFrameKm(acres: number | undefined): number {
  const a = usableAcres(acres);
  if (a === null) return IMG_KM_DEFAULT;
  const widthKm = Math.sqrt(a * SQ_M_PER_ACRE) / 1000;
  return Math.min(IMG_KM_MAX, Math.max(IMG_KM_MIN, widthKm * FRAME_PER_FIELD));
}

/** "13.300° N, 87.190° W": the second line for a live field whose county the server did not name. */
function formatCoords(lat: number, lon: number, westLetter = "W"): string {
  return `${Math.abs(lat).toFixed(3)}° ${lat >= 0 ? "N" : "S"}, ${Math.abs(lon).toFixed(3)}° ${lon >= 0 ? "E" : westLetter}`;
}

/** A plate is usable once most of its tiles have settled and the tile under the field point holds imagery. */
function plateReady(p: PlateProgress): boolean {
  return p.total > 0 && p.centre === "ready" && (p.loaded + p.empty) / p.total >= PLATE_READY;
}

const NO_TILES: PlateProgress = { total: 0, loaded: 0, empty: 0, failed: 0, centre: "pending" };

type Plan = "imagery" | "map" | "globe";
type NoImagery = "needs-internet" | "no-data";

/** Tiles are only worth fetching when online and the descent will actually fly. */
function wantsImagery(): boolean {
  return navigator.onLine !== false && !prefersReducedMotion();
}

function DescentOverlay({ field, onEnd }: DescentProps & { onEnd: () => void }) {
  const tr = useT();
  const locale = useLocale();
  const [phase, setPhase] = useState<"wait" | "fly" | "still">("wait");
  const [caption, setCaption] = useState<0 | 1>(0);
  const [plan, setPlan] = useState<Plan>("imagery");
  const [noImagery, setNoImagery] = useState<NoImagery | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const skyRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const haloRef = useRef<HTMLDivElement>(null);
  const plate9Ref = useRef<HTMLDivElement>(null);
  const plate12Ref = useRef<HTMLDivElement>(null);
  const creditRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<HTMLDivElement>(null);
  const lensRef = useRef<HTMLDivElement>(null);
  const skipRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const endRef = useRef<() => void>(() => {});
  const onEndRef = useRef(onEnd);
  const tiles9 = useRef<PlateProgress>(NO_TILES);
  const tiles12 = useRef<PlateProgress>(NO_TILES);

  useEffect(() => {
    onEndRef.current = onEnd;
  }, [onEnd]);

  // Server and first client render say "no tiles", so no <img> is ever in the server HTML (a tile that
  // finished loading before hydration would miss its load event); the tiles mount right after hydration.
  const online = useSyncExternalStore(noSubscribe, wantsImagery, () => false);
  const onProgress9 = useCallback((p: PlateProgress) => {
    tiles9.current = p;
  }, []);
  const onProgress12 = useCallback((p: PlateProgress) => {
    tiles12.current = p;
  }, []);

  const withMap = inSixCounties(field.lat, field.lon);
  const acres = formatAcres(field.acres, locale);
  const imageryAltEnd = useMemo(() => imageryFrameKm(field.acres) / KM_PER_ALT, [field.acres]);

  // Fallback (b): the flat county map, framed on the field: about six field-widths across (from its
  // acreage), so the lens sits on a clear patch of county and the globe's last frame matches it. With no
  // usable acreage the frame falls back to MAP_KM.
  const map = useMemo(() => {
    if (!withMap) return null;
    const acresValue = usableAcres(field.acres);
    let frameKm = MAP_KM;
    let altEnd = ALT_END;
    if (acresValue !== null) {
      const widthKm = Math.sqrt(acresValue * SQ_M_PER_ACRE) / 1000;
      frameKm = Math.min(MAP_KM, Math.max(MAP_KM_MIN, widthKm * FRAME_PER_FIELD));
      altEnd = frameKm / KM_PER_ALT;
    }
    const projection = makeProjection(bboxAround(field.lat, field.lon, frameKm), MAP_W, MAP_H);
    const [cx, cy] = projection.project([field.lon, field.lat]);
    return { projection, cx, cy, altEnd };
  }, [field.acres, field.lat, field.lon, withMap]);

  useEffect(() => {
    const mountAt = performance.now();
    // Remember where focus was (not Skip, not body) so it can be put back when the overlay ends.
    // A ref, so React's dev double-run of this effect does not overwrite it with Skip itself.
    const active = document.activeElement;
    if (active instanceof HTMLElement && active !== document.body && active !== skipRef.current) {
      returnFocusRef.current = active;
    }
    skipRef.current?.focus({ preventScroll: true });
    let ended = false;
    let raf = 0;
    let shownCaption: 0 | 1 = 0;
    let renderer: EarthRenderer | null = null;
    let canvas: HTMLCanvasElement | null = null;
    let w = window.innerWidth;
    let h = window.innerHeight;
    const timers: number[] = [];
    const startLon = field.lon + 50;
    const startLat = Math.max(-60, Math.min(60, field.lat - 8));
    const view: EarthView = { lon: startLon, lat: startLat, dist: 1 + ALT_START, fovY: FOV };

    // What the camera is doing, and what it has settled on. Starts as the imagery plan when online and
    // as fallback (b) or (c) when offline; the clock may later demote it (see the decisions in tick).
    const fallbackPlan: Exclude<Plan, "imagery"> = map ? "map" : "globe";
    const fallbackAlt = map ? map.altEnd : ALT_GLOBE_END;
    let planNow: Plan = navigator.onLine !== false ? "imagery" : fallbackPlan;
    // The camera's altitude is exp(lerp(logFrom, logTo, q)) where q is the eased move progress, rebased
    // to 0 whenever the end altitude changes so the altitude never jumps.
    let logFrom = Math.log(ALT_START);
    let logTo = Math.log(planNow === "imagery" ? imageryAltEnd : fallbackAlt);
    let progressFrom = 0;
    const retarget = (alt: number, progress: number, toAlt: number) => {
      logFrom = Math.log(alt);
      logTo = Math.log(Math.min(alt, toAlt));
      progressFrom = progress;
    };

    let decidedWide = false;
    let decidedClose = false;
    let closeAllowed = false;
    let shown9 = 0;
    let shown12 = 0;
    let mapStart = -1;
    let lastNow = mountAt;
    // One screen point, reused every frame (no per-frame allocation).
    const pt: Parameters<typeof projectToScreen>[5] = { x: 0, y: 0, visible: false, facing: 0 };

    const stop = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      for (const id of timers) window.clearTimeout(id);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
      renderer?.dispose();
      renderer = null;
      canvas?.remove();
      canvas = null;
    };
    const end = () => {
      if (ended) return;
      ended = true;
      stop();
      const back = returnFocusRef.current;
      if (back && back.isConnected) back.focus({ preventScroll: true });
      onEndRef.current();
    };
    endRef.current = end;

    function onResize() {
      w = window.innerWidth;
      h = window.innerHeight;
      renderer?.resize(w, h, MAX_DPR);
    }
    // A hidden tab never resumes a half-played intro: end it so the page is simply there.
    function onVisibility() {
      if (document.hidden) end();
    }
    document.addEventListener("visibilitychange", onVisibility);

    const still = () => {
      if (ended) return;
      setPhase("still");
      timers.push(window.setTimeout(end, STILL_FOR));
    };

    // Demote the plan to fallback (b) or (c): the camera finishes on the fallback's own end altitude.
    const demote = (alt: number, progress: number, tiles: PlateProgress) => {
      planNow = fallbackPlan;
      retarget(alt, progress, fallbackAlt);
      setPlan(fallbackPlan);
      setNoImagery(tiles.empty > 0 && tiles.failed === 0 && tiles.centre === "unusable" ? "no-data" : "needs-internet");
    };

    const placePlate = (el: HTMLDivElement | null, zoom: number, opacity: number, pxPerMetre: number) => {
      if (!el) return;
      if (opacity < 0.002) {
        if (el.style.opacity !== "0") el.style.opacity = "0";
        return;
      }
      const s = groundMetresPerPx(field.lat, zoom) * pxPerMetre; // screen px per tile px
      el.style.opacity = opacity.toFixed(3);
      el.style.transform = `translate(${pt.x.toFixed(2)}px, ${pt.y.toFixed(2)}px) scale(${s.toFixed(5)})`;
    };

    const tick = (now: number) => {
      raf = 0;
      if (ended || !renderer) return;
      // Counted from mount, so a slow texture shortens the move instead of extending the overlay.
      const t = Math.max(0, now - mountAt);
      const dt = Math.min(0.1, Math.max(0, (now - lastNow) / 1000));
      lastNow = now;

      // Camera: a slow turn, then the field is centred while the altitude falls, then the dive.
      const spinLon = startLon - 0.008 * Math.min(t, SPIN_END);
      const pPos = easeInOutCubic(clamp01((t - SPIN_END) / (POS_END - SPIN_END)));
      const pAlt = easeInOutSine(clamp01((t - SPIN_END) / (MOVE_END - SPIN_END)));
      view.lon = lerp(spinLon, field.lon, pPos);
      view.lat = lerp(startLat, field.lat, pPos);
      const q = progressFrom >= 1 ? 1 : clamp01((pAlt - progressFrom) / (1 - progressFrom));
      const alt = Math.exp(lerp(logFrom, logTo, q));
      view.dist = 1 + alt;
      if (!renderer.draw(view)) {
        end(); // context lost: never stall on a blank overlay
        return;
      }

      // Decisions, by altitude (so by the clock): is each plate of tiles ready in time?
      if (planNow === "imagery") {
        if (!decidedWide && alt <= DECIDE_Z9_AT) {
          decidedWide = true;
          if (!plateReady(tiles9.current)) demote(alt, pAlt, tiles9.current);
        }
        if (planNow === "imagery" && !decidedClose && alt <= DECIDE_Z12_AT) {
          decidedClose = true;
          if (plateReady(tiles12.current)) closeAllowed = true;
          else retarget(alt, pAlt, ALT_WIDE_END); // the wide tiles are sharp enough down to here
        }
      }

      const sky = skyRef.current;
      if (sky) sky.style.opacity = rampDown(alt, SKY_FROM, SKY_TO).toFixed(3);

      const halo = haloRef.current;
      if (halo) {
        const r = diskRadius(view, h);
        const big = r > 2 * Math.max(w, h);
        halo.style.opacity = big ? "0" : String(clamp01(alt / 0.4));
        if (!big) halo.style.transform = `translate(-50%, -50%) scale(${((r * 2 * HALO_RATIO) / 100).toFixed(3)})`;
      }

      const next: 0 | 1 = alt < CAPTION_SWITCH_ALT ? 1 : 0;
      if (next !== shownCaption) {
        shownCaption = next;
        setCaption(next);
      }

      if (planNow === "imagery") {
        // Satellite plates: the point's screen position and the ground scale at this altitude. Each
        // plate fades in over its altitude range, but only once it is ready, and never faster than
        // PLATE_FADE_RATE; the Earth underneath shows through until then.
        projectToScreen(field.lat, field.lon, view, w, h, pt);
        const pxPerMetre = h / 2 / (alt * KM_PER_ALT * 1000);
        const maxStep = PLATE_FADE_RATE * dt;
        const want9 = pt.visible && plateReady(tiles9.current) ? rampDown(alt, Z9_FROM, Z9_TO) : 0;
        const want12 = pt.visible && closeAllowed && plateReady(tiles12.current) ? rampDown(alt, Z12_FROM, Z12_TO) : 0;
        shown9 += Math.max(-maxStep, Math.min(maxStep, want9 - shown9));
        shown12 += Math.max(-maxStep, Math.min(maxStep, want12 - shown12));
        placePlate(plate9Ref.current, Z9, shown9, pxPerMetre);
        placePlate(plate12Ref.current, Z12, shown12, pxPerMetre);
        const credit = creditRef.current;
        if (credit) credit.style.opacity = shown9.toFixed(3);
      }

      if (planNow === "map" && map && mapRef.current) {
        const k = rampDown(alt, MAP_FROM, MAP_TO);
        if (k > 0 && mapStart < 0) mapStart = t;
        const zoom = 1 + (MAP_ZOOM - 1) * easeOutCubic(mapStart < 0 ? 0 : clamp01((t - mapStart) / (TOTAL - mapStart)));
        mapRef.current.style.opacity = k.toFixed(3);
        mapRef.current.style.transform = `scale(${zoom.toFixed(4)})`;
      }

      const lens = lensRef.current;
      if (lens) {
        const p = clamp01((t - LENS_IN_START) / (LENS_IN_END - LENS_IN_START));
        const scale = lerp(LENS_FROM, 1, easeOutCubic(p));
        lens.style.opacity = String(clamp01(p * 2.5));
        lens.style.transform = `translate(-50%, -50%) scale(${scale.toFixed(4)})`;
      }

      if (rootRef.current) rootRef.current.style.opacity = String(1 - clamp01((t - FADE_START) / (TOTAL - FADE_START)));

      if (t >= TOTAL) end();
      else raf = requestAnimationFrame(tick);
    };

    const fly = (img: HTMLImageElement) => {
      if (ended) return;
      const host = hostRef.current;
      if (!host) return still();
      canvas = document.createElement("canvas");
      canvas.className = "absolute inset-0 h-full w-full";
      canvas.setAttribute("aria-hidden", "true");
      try {
        renderer = createEarthRenderer(canvas, img);
      } catch {
        canvas = null;
        return still();
      }
      host.appendChild(canvas);
      renderer.resize(w, h, MAX_DPR);
      window.addEventListener("resize", onResize);
      if (planNow !== "imagery") {
        // Offline from the start: fallback (b) or (c), and say so when it is (c).
        setPlan(planNow);
        if (planNow === "globe") setNoImagery("needs-internet");
      }
      setPhase("fly");
      raf = requestAnimationFrame(tick);
    };

    if (prefersReducedMotion()) {
      Promise.resolve().then(still);
    } else {
      let settled = false;
      timers.push(
        window.setTimeout(() => {
          if (!settled) {
            settled = true;
            still();
          }
        }, TEXTURE_TIMEOUT),
      );
      preloadEarth().then(
        (img) => {
          if (settled) return;
          settled = true;
          fly(img);
        },
        () => {
          if (settled) return;
          settled = true;
          still();
        },
      );
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        end();
      } else if (e.key === "Tab") {
        // Modal: Skip is the only control, so Tab and Shift+Tab both stay on it.
        e.preventDefault();
        skipRef.current?.focus({ preventScroll: true });
      }
    };
    window.addEventListener("keydown", onKey);

    return () => {
      ended = true;
      window.removeEventListener("keydown", onKey);
      stop();
    };
  }, [field.lat, field.lon, imageryAltEnd, map]);

  // Live fields: the server names the county when it can; otherwise show where the point is.
  const county = typeof field.county === "string" ? field.county.trim() : "";
  const place = county || formatCoords(field.lat, field.lon, tr("globe.west"));
  const nameLine = (
    <>
      <span className="block font-display text-3xl font-semibold tracking-tight text-loam">{field.name}</span>
      <span className="mt-1 block text-base text-loam-2">
        {acres ? <span className="figure">{acres}</span> : null}
        {acres ? <span aria-hidden="true"> · </span> : null}
        {place}
      </span>
      {noImagery ? (
        <span className="mt-2 block text-sm text-muted">
          {noImagery === "no-data" ? tr("globe.descent.noImagery") : tr("globe.descent.offline")}
        </span>
      ) : null}
    </>
  );
  const watchedLine = (
    <span className="block font-display text-2xl font-semibold tracking-tight text-loam">
      {tr("globe.descent.watched")}
    </span>
  );

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label={tr("globe.descent.label")}
      className="fixed inset-0 z-[100] overflow-hidden bg-teal-deep"
    >
      {/* Dark teal (the landing hero) first, the pale sky once the Earth fills the view. */}
      <div
        ref={skyRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: SKY_BACKGROUND, opacity: 0 }}
      />
      <div
        ref={haloRef}
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 size-[100px] rounded-full"
        style={{ background: HALO_BACKGROUND, opacity: 0, transformOrigin: "center", willChange: "transform" }}
      />
      <div ref={hostRef} aria-hidden="true" className="absolute inset-0" />

      {online && phase !== "still" ? (
        <>
          <ImageryPlate
            ref={plate9Ref}
            lat={field.lat}
            lon={field.lon}
            zoom={Z9}
            cols={PLATE_COLS}
            rows={PLATE_ROWS}
            onProgress={onProgress9}
          />
          <ImageryPlate
            ref={plate12Ref}
            lat={field.lat}
            lon={field.lon}
            zoom={Z12}
            cols={PLATE_COLS}
            rows={PLATE_ROWS}
            onProgress={onProgress12}
          />
          <div
            ref={creditRef}
            className="pointer-events-none absolute bottom-4 left-6 max-w-[calc(100vw-3rem)] rounded-control border border-line bg-paper/90 px-3 py-1.5 text-[13px] leading-snug text-loam-2 shadow-card"
            style={{ opacity: 0 }}
          >
            Imagery: {GIBS_WELD.credit}. Your field may look different today.
          </div>
        </>
      ) : null}

      {map ? (
        <div
          ref={mapRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-cream"
          style={{ opacity: 0, transformOrigin: `${(map.cx / MAP_W) * 100}% ${(map.cy / MAP_H) * 100}%` }}
        >
          <svg
            viewBox={`0 0 ${MAP_W} ${MAP_H}`}
            preserveAspectRatio="xMidYMid slice"
            className="absolute inset-0 h-full w-full"
          >
            <CountyBase projection={map.projection} />
            <circle
              cx={map.cx}
              cy={map.cy}
              r={2}
              fill="var(--color-teal)"
              stroke="var(--color-paper)"
              strokeWidth={1.5}
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>
      ) : null}

      {/* The lens sits outside the scaled map layer, centred on the field point (every frame ends with
          the camera centred on it), so it keeps a crisp pixel size while the picture zooms underneath. */}
      <div
        ref={lensRef}
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2"
        style={{ width: LENS, height: LENS, opacity: 0, transformOrigin: "center", willChange: "transform, opacity" }}
      >
        <Lens tone={plan === "map" ? "ink" : "light"} />
        <div className="absolute left-1/2 top-full mt-3 -translate-x-1/2 whitespace-nowrap rounded-control border border-line bg-paper/90 px-2.5 py-0.5 text-[13px] font-medium text-loam-2 shadow-card">
          {tr("globe.descent.yourField")}
        </div>
      </div>

      <div className="absolute right-6 top-6">
        <button ref={skipRef} type="button" className={buttonClass("secondary", "sm")} onClick={() => endRef.current()}>
          {tr("globe.descent.skip")}
        </button>
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-16 flex justify-center px-6">
        <div
          aria-live="polite"
          className="max-w-[640px] rounded-card border border-line bg-paper/90 px-6 py-4 text-center shadow-card"
        >
          {phase === "still" ? (
            <div className="grid gap-3">
              {watchedLine}
              <div>{nameLine}</div>
            </div>
          ) : (
            <div className="grid">
              <div
                className="col-start-1 row-start-1 transition-opacity duration-[250ms] motion-reduce:transition-none"
                style={{ opacity: caption === 0 ? 1 : 0 }}
                aria-hidden={caption !== 0}
              >
                {watchedLine}
              </div>
              <div
                className="col-start-1 row-start-1 transition-opacity duration-[250ms] motion-reduce:transition-none"
                style={{ opacity: caption === 1 ? 1 : 0 }}
                aria-hidden={caption !== 1}
              >
                {nameLine}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * A square viewfinder: corner brackets, a faint frame, and crosshair ticks that stop short of the
 * centre. "ink" (teal) reads on the pale county map; "light" (white with a soft dark halo) reads on
 * satellite imagery and the dark-green and blue Earth.
 */
function Lens({ tone }: { tone: "ink" | "light" }) {
  const n = LENS;
  const arm = 30; // corner bracket length
  const inset = 1.5;
  const c = n / 2;
  const tick = 14;
  const gap = 10;
  const corners = [
    `M${inset} ${inset + arm}V${inset}H${inset + arm}`,
    `M${n - inset - arm} ${inset}H${n - inset}V${inset + arm}`,
    `M${n - inset} ${n - inset - arm}V${n - inset}H${n - inset - arm}`,
    `M${inset + arm} ${n - inset}H${inset}V${n - inset - arm}`,
  ];
  const light = tone === "light";
  const stroke = light ? "var(--color-paper)" : "var(--color-teal)";
  return (
    <svg
      width={n}
      height={n}
      viewBox={`0 0 ${n} ${n}`}
      className="block overflow-visible"
      style={
        light ? { filter: "drop-shadow(0 0 3px color-mix(in srgb, var(--color-teal-deep) 85%, transparent))" } : undefined
      }
    >
      <rect
        x={inset}
        y={inset}
        width={n - 2 * inset}
        height={n - 2 * inset}
        fill={`color-mix(in srgb, ${stroke} ${light ? 8 : 7}%, transparent)`}
        stroke={`color-mix(in srgb, ${stroke} ${light ? 60 : 35}%, transparent)`}
        strokeWidth={1}
        strokeDasharray="3 5"
      />
      <g fill="none" stroke={stroke} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
        {corners.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      <g stroke={stroke} strokeWidth={1.6} strokeLinecap="round">
        <path d={`M${c} ${c - gap - tick}V${c - gap}M${c} ${c + gap}V${c + gap + tick}`} />
        <path d={`M${c - gap - tick} ${c}H${c - gap}M${c + gap} ${c}H${c + gap + tick}`} />
      </g>
    </svg>
  );
}
