"use client";

/**
 * The descent: plays once per session per field when the URL has ?from=welcome, then removes
 * that param (other params kept, no scroll). A fixed overlay over the already-rendered page:
 * the light Earth turns, one slow eased camera move goes from orbit to North Carolina, the county
 * and the field, then cross-fades into a flat map of the six counties where a square lens closes in
 * on the field's point, and fades out to reveal the Field Story. About 6 seconds. Skip button and
 * Esc end it at once. The lens marks where the field is, not its boundary: the data has a point
 * and an acreage, no outline.
 * Never blocks: no WebGL, a slow texture (over 1.5 s) or reduced motion shows a still
 * caption for 1 second instead.
 */

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { preloadEarth } from "@/components/globe/earth";
import { createEarthRenderer, diskRadius, type EarthRenderer, type EarthView } from "@/components/globe/renderer";
import { HALO_BACKGROUND, HALO_RATIO, SKY_BACKGROUND, prefersReducedMotion } from "@/components/globe/sky";
import { buttonClass } from "@/components/shared/Button";
import { formatAcres } from "@/components/shared/format";
import { CountyBase } from "@/components/shared/geo/CountyBase";
import { SIX_COUNTY_BBOX, bboxAround, makeProjection } from "@/components/shared/geo/projection";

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

// Timeline, in milliseconds from mount.
const SPIN_END = 1200;
const POSITION_END = 4300;
const MOVE_END = 5000;
const MAP_IN_START = 3700;
const MAP_IN_END = 4500;
const LENS_IN_START = 4100; // the lens closes in once the map is mostly there
const LENS_IN_END = 5100;
const FADE_START = 6000; // the settled lens reads for about 0.9 s before the fade
const TOTAL = 6600; // counted from mount: a late texture joins the move part-way, never extends it
const TEXTURE_TIMEOUT = 1500;
const STILL_FOR = 1000;

const ALT_START = 6.4; // Earth radii above the surface
const ALT_END = 0.012; // about 75 km: the end altitude when the field has no acreage
const CAPTION_SWITCH_ALT = 0.45;
const FOV = 36;
const MAX_DPR = 1.5; // full-viewport canvas: keep fill rate modest on integrated GPUs

// Flat map frame (CSS "slice" fit, so it always covers the viewport).
const MAP_W = 1600;
const MAP_H = 900;
const MAP_KM = 24; // half-height of the frame (km) when the field has no acreage
const MAP_KM_MIN = 3;
const MAP_ZOOM = 1.5;
const SQ_M_PER_ACRE = 4046.86;
const FRAME_PER_FIELD = 6; // the frame is about six field-widths across, so the field sits inside the lens
const KM_PER_ALT = 2070; // visible half-height in km per Earth radius of altitude at FOV 36

// The lens: a square viewfinder in screen pixels, centred on the field point.
const LENS = 168;
const LENS_FROM = 2.4; // starting scale: it closes in from wide to LENS

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const easeInOutCubic = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeOutCubic = (x: number) => 1 - Math.pow(1 - x, 3);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

function inSixCounties(lat: number, lon: number): boolean {
  const b = SIX_COUNTY_BBOX;
  return lat >= b.south && lat <= b.north && lon >= b.west && lon <= b.east;
}

function DescentOverlay({ field, onEnd }: DescentProps & { onEnd: () => void }) {
  const [phase, setPhase] = useState<"wait" | "fly" | "still">("wait");
  const [caption, setCaption] = useState<0 | 1>(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const haloRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<HTMLDivElement>(null);
  const lensRef = useRef<HTMLDivElement>(null);
  const skipRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const endRef = useRef<() => void>(() => {});
  const onEndRef = useRef(onEnd);

  useEffect(() => {
    onEndRef.current = onEnd;
  }, [onEnd]);

  const withMap = inSixCounties(field.lat, field.lon);
  const acres = formatAcres(field.acres);

  // The flat map is framed on the field: about six field-widths across (from its acreage), so the
  // lens sits on a clear patch of county and the globe's last frame matches it. With no usable
  // acreage the frame falls back to MAP_KM.
  const map = useMemo(() => {
    if (!withMap) return null;
    const acresValue =
      typeof field.acres === "number" && Number.isFinite(field.acres) && field.acres > 0 ? field.acres : null;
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
    const logAltStart = Math.log(ALT_START);
    const logAltEnd = Math.log(map ? map.altEnd : ALT_END);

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

    const tick = (now: number) => {
      raf = 0;
      if (ended || !renderer) return;
      // Counted from mount, so a slow texture shortens the move instead of extending the overlay.
      const t = Math.max(0, now - mountAt);

      // Camera: a slow turn, then one eased move to the field.
      const spinLon = startLon - 0.008 * Math.min(t, SPIN_END);
      const pPos = easeInOutCubic(clamp01((t - SPIN_END) / (POSITION_END - SPIN_END)));
      const pAlt = easeInOutCubic(clamp01((t - SPIN_END) / (MOVE_END - SPIN_END)));
      view.lon = lerp(spinLon, field.lon, pPos);
      view.lat = lerp(startLat, field.lat, pPos);
      const alt = Math.exp(lerp(logAltStart, logAltEnd, pAlt));
      view.dist = 1 + alt;
      if (!renderer.draw(view)) {
        end(); // context lost: never stall on a blank overlay
        return;
      }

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

      if (map && mapRef.current) {
        const k = clamp01((t - MAP_IN_START) / (MAP_IN_END - MAP_IN_START));
        const zoom = 1 + (MAP_ZOOM - 1) * easeOutCubic(clamp01((t - MAP_IN_START) / (TOTAL - MAP_IN_START)));
        mapRef.current.style.opacity = String(k);
        mapRef.current.style.transform = `scale(${zoom.toFixed(4)})`;
        const lens = lensRef.current;
        if (lens) {
          const p = clamp01((t - LENS_IN_START) / (LENS_IN_END - LENS_IN_START));
          const scale = lerp(LENS_FROM, 1, easeOutCubic(p));
          lens.style.opacity = String(clamp01(p * 2.5));
          lens.style.transform = `translate(-50%, -50%) scale(${scale.toFixed(4)})`;
        }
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
  }, [field.lat, field.lon, map]);

  const nameLine = (
    <>
      <span className="block font-display text-3xl font-semibold tracking-tight text-loam">{field.name}</span>
      <span className="mt-1 block text-base text-loam-2">
        {acres ? <span className="figure">{acres}</span> : null}
        {acres ? <span aria-hidden="true"> · </span> : null}
        {field.county}
      </span>
    </>
  );
  const watchedLine = (
    <span className="block font-display text-2xl font-semibold tracking-tight text-loam">
      NASA satellites have watched this field since 2000.
    </span>
  );

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label="Flying down to your field"
      className="fixed inset-0 z-[100] overflow-hidden"
      style={{ background: SKY_BACKGROUND }}
    >
      <div
        ref={haloRef}
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 size-[100px] rounded-full"
        style={{ background: HALO_BACKGROUND, opacity: 0, transformOrigin: "center", willChange: "transform" }}
      />
      <div ref={hostRef} aria-hidden="true" className="absolute inset-0" />

      {map ? (
        <div
          ref={mapRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-oat"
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
              fill="var(--color-field-green)"
              stroke="var(--color-paper)"
              strokeWidth={1.5}
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>
      ) : null}
      {map ? (
        // The lens sits outside the scaled map layer, centred on the field point (the map is framed on
        // it), so it keeps a crisp pixel size while the map zooms underneath.
        <div
          ref={lensRef}
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2"
          style={{ width: LENS, height: LENS, opacity: 0, transformOrigin: "center", willChange: "transform, opacity" }}
        >
          <Lens />
          <div className="absolute left-1/2 top-full mt-3 -translate-x-1/2 whitespace-nowrap rounded-control border border-line bg-paper/90 px-2.5 py-0.5 text-[13px] font-medium text-loam-2 shadow-card">
            Your field
          </div>
        </div>
      ) : null}

      <div className="absolute right-6 top-6">
        <button ref={skipRef} type="button" className={buttonClass("secondary", "sm")} onClick={() => endRef.current()}>
          Skip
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

/** A square viewfinder: corner brackets, a faint frame, and crosshair ticks that stop short of the centre. */
function Lens() {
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
  return (
    <svg width={n} height={n} viewBox={`0 0 ${n} ${n}`} className="block overflow-visible">
      <rect
        x={inset}
        y={inset}
        width={n - 2 * inset}
        height={n - 2 * inset}
        fill="color-mix(in srgb, var(--color-field-green) 7%, transparent)"
        stroke="color-mix(in srgb, var(--color-field-green) 35%, transparent)"
        strokeWidth={1}
        strokeDasharray="3 5"
      />
      <g fill="none" stroke="var(--color-field-green)" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
        {corners.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      <g stroke="var(--color-field-green)" strokeWidth={1.6} strokeLinecap="round">
        <path d={`M${c} ${c - gap - tick}V${c - gap}M${c} ${c + gap}V${c + gap + tick}`} />
        <path d={`M${c - gap - tick} ${c}H${c - gap}M${c + gap} ${c}H${c + gap + tick}`} />
      </g>
    </svg>
  );
}
