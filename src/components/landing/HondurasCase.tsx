// Landing section: Choluteca, Honduras as the highlighted sample case. A full-bleed dark teal band
// below the hero: the same method where there is no USDA crop history.
//
// Server component. Reads the frozen file data/fields/choluteca.json (a LoadedField), passed in by
// the page, so it works offline. Every number comes from that file or from the map maths below:
// nothing is invented, and a missing piece says so instead of disappearing.
//
// The locator is the bundled NASA Blue Marble texture used as a CSS background, cropped by
// percentages (see CROP below), so it needs no network call and no client code.
// Texture: public/earth/blue-marble-5400.jpg (5400 x 2700, equirectangular, lon -180..180, lat 90..-90).
// Source: https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-topography-bathymetry/

import Link from "next/link";

import { CropSwatch } from "@/components/shared/CropSwatch";
import { CROP_KIND_ORDER, type CropKind } from "@/components/shared/crops";
import { sourceLine } from "@/components/shared/format";
import { Icon } from "@/components/shared/Icon";
import { RiskLevel } from "@/components/shared/RiskLevel";
import { RotationName } from "@/components/shared/RotationName";
import { seasonBarsNote, SeasonBars } from "@/components/shared/SeasonBars";
import { fieldHref } from "@/components/shared/nav";
import { layoutSeasons } from "@/components/shared/seasons";
import { EARTH_CREDIT, EARTH_SRC } from "@/components/globe/earth";
import type { LoadedField } from "@/lib/content";
import { getLocale, getT } from "@/lib/i18n/server";
import { makeT, translateDynamic } from "@/lib/i18n/translate";
import type { Finding, FindingId, Source, Strategy } from "@/lib/types";

/** The three findings shown here, in this order. */
const SHOWN_FINDINGS: readonly FindingId[] = ["risky-seasons", "water-trend", "erosion"];

// --- The locator map ---------------------------------------------------------------------------

/** The texture is 5400 x 2700 px, equirectangular: the full width is 360 degrees, the full height 180. */
const TEXTURE = { lonMin: -180, lonSpan: 360, latMax: 90, latSpan: 180 } as const;

/** The frame is 4:3: its height is this many frame-widths. */
const FRAME_HEIGHT = 0.75;

/**
 * The crop: 30 degrees of longitude (102 W to 72 W) across a 4:3 frame. A 4:3 frame at the texture's
 * own proportions then shows 22.5 degrees of latitude (30 x 0.75), centred on 13 N: 24.25 N to
 * 1.75 N, shown as 24.3 N to 1.8 N. That keeps the picture undistorted (a 30 x 30 degree crop in a
 * 4:3 frame would be stretched). The texture holds 15 px per degree, so this crop is about 450 source
 * px across and is drawn at roughly 1x: a tighter crop would be an upscale and look soft.
 */
const CROP = (() => {
  const lonMin = -102;
  const lonMax = -72;
  const lonSpan = lonMax - lonMin;
  const latSpan = lonSpan * FRAME_HEIGHT;
  const latCentre = 13;
  const latMax = latCentre + latSpan / 2;
  return { lonMin, lonMax, lonSpan, latMax, latMin: latMax - latSpan, latSpan };
})();

/**
 * CSS for the cropped background, in percent. The image is scaled to `imageW` frame-widths wide (the
 * texture's 360 degrees over the crop's longitude span). The crop's top-left corner sits at `offset` frame-widths
 * from the image's top-left, and `background-position: p%` shifts the image by p% of (image - frame),
 * so p = offset / (image - frame), per axis.
 */
function cropBackground(): { backgroundSize: string; backgroundPosition: string } {
  const imageW = TEXTURE.lonSpan / CROP.lonSpan;
  const imageH = imageW * (TEXTURE.latSpan / TEXTURE.lonSpan);
  const offsetX = ((CROP.lonMin - TEXTURE.lonMin) / TEXTURE.lonSpan) * imageW;
  const offsetY = ((TEXTURE.latMax - CROP.latMax) / TEXTURE.latSpan) * imageH;
  const x = (offsetX / (imageW - 1)) * 100;
  const y = (offsetY / (imageH - FRAME_HEIGHT)) * 100;
  return {
    backgroundSize: `${(imageW * 100).toFixed(2)}% auto`,
    backgroundPosition: `${x.toFixed(3)}% ${y.toFixed(3)}%`,
  };
}

/** A point's position inside the cropped frame, in percent. Null when it falls outside the crop. */
function framePosition(lat: number, lon: number): { x: number; y: number } | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const x = ((lon - CROP.lonMin) / CROP.lonSpan) * 100;
  const y = ((CROP.latMax - lat) / CROP.latSpan) * 100;
  if (x < 0 || x > 100 || y < 0 || y > 100) return null;
  return { x, y };
}

/**
 * Rough middle of Honduras, only to put the country's name on the map (not data about the field). The
 * tag sits just above this point so that, in the wide frame, it clears the Choluteca label below it.
 */
const HONDURAS_LABEL_AT = { lat: 14.9, lon: -86.6 } as const;

function degrees(value: number, positive: string, negative: string): string {
  return `${Math.abs(value).toFixed(2)}° ${value >= 0 ? positive : negative}`;
}

async function Locator({ lat, lon, place }: { lat: number; lon: number; place: string }) {
  const t = await getT();
  const W = t("landing.honduras.dirW");
  const N = t("landing.honduras.dirN");
  const dot = framePosition(lat, lon);
  const country = framePosition(HONDURAS_LABEL_AT.lat, HONDURAS_LABEL_AT.lon);
  const bg = cropBackground();
  const coords = `${degrees(lat, N, t("landing.honduras.dirS"))}, ${degrees(lon, t("landing.honduras.dirE"), W)}`;
  // Put the label on whichever side of the dot has room.
  const labelOnLeft = dot ? dot.x > 70 : false;

  return (
    <figure className="m-0">
      <div
        role="img"
        aria-label={`${t("landing.honduras.mapLabel", { from: `${Math.abs(CROP.lonMin)}° ${W}`, to: `${Math.abs(CROP.lonMax)}° ${W}` })}${dot ? t("landing.honduras.mapLabelPlace", { place, coords }) : ""}.`}
        className="relative aspect-[4/3] w-full overflow-hidden rounded-card bg-teal ring-1 ring-inset ring-paper/15"
        style={{ backgroundImage: `url(${EARTH_SRC})`, backgroundRepeat: "no-repeat", ...bg }}
      >
        {/* A soft vignette so the edges settle into the band. */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,color-mix(in_srgb,var(--color-teal-deep)_55%,transparent)_100%)]"
        />

        {country ? (
          <span
            aria-hidden="true"
            className="absolute -translate-x-1/2 -translate-y-full whitespace-nowrap rounded bg-teal-deep/60 px-2 py-0.5 text-[12px] font-semibold uppercase tracking-[0.14em] text-paper"
            style={{ left: `${country.x.toFixed(2)}%`, top: `${country.y.toFixed(2)}%` }}
          >
            Honduras
          </span>
        ) : null}

        {dot ? (
          <>
            <span
              aria-hidden="true"
              className="absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-wheat/70 motion-safe:animate-ping"
              style={{ left: `${dot.x.toFixed(2)}%`, top: `${dot.y.toFixed(2)}%` }}
            />
            <span
              aria-hidden="true"
              className="absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-paper bg-wheat shadow-lift"
              style={{ left: `${dot.x.toFixed(2)}%`, top: `${dot.y.toFixed(2)}%` }}
            />
            <span
              aria-hidden="true"
              className="absolute inline-flex h-7 -translate-y-1/2 items-center whitespace-nowrap rounded-full bg-paper px-3 text-[13px] font-semibold text-loam shadow-lift"
              style={{
                top: `${dot.y.toFixed(2)}%`,
                ...(labelOnLeft
                  ? { right: `calc(${(100 - dot.x).toFixed(2)}% + 16px)` }
                  : { left: `calc(${dot.x.toFixed(2)}% + 16px)` }),
              }}
            >
              {place}
            </span>
          </>
        ) : null}

        <span className="figure absolute bottom-2.5 left-2.5 rounded bg-teal-deep/70 px-2 py-0.5 text-[12px] text-paper">
          {coords}
        </span>
      </div>
      <figcaption className="mt-3 text-[13px] leading-snug text-paper/60">
        {EARTH_CREDIT}.{" "}
        {t("landing.honduras.frame", {
          lonFrom: `${Math.abs(CROP.lonMin)}° ${W}`,
          lonTo: `${Math.abs(CROP.lonMax)}° ${W}`,
          latFrom: `${CROP.latMax.toFixed(1)}° ${N}`,
          latTo: `${CROP.latMin.toFixed(1)}° ${N}`,
        })}
      </figcaption>
    </figure>
  );
}

// --- Resolution --------------------------------------------------------------------------------

/**
 * A rough size in kilometres for a Source resolution string, only to find the coarsest one.
 * "~300 km" -> 300, "0.1° (~10 km)" -> 10, "250 m" -> 0.25, "0.5° × 0.625°" -> about 69 (1° is about 111 km).
 * The text shown to the reader is always the source's own string, never this estimate.
 */
function resolutionKm(resolution: string): number | null {
  const km = [...resolution.matchAll(/(\d+(?:\.\d+)?)\s*km/gi)].map((m) => Number(m[1]));
  if (km.length > 0) return Math.max(...km);
  const metres = [...resolution.matchAll(/(\d+(?:\.\d+)?)\s*m\b/gi)].map((m) => Number(m[1]));
  if (metres.length > 0) return Math.max(...metres) / 1000;
  const deg = [...resolution.matchAll(/(\d+(?:\.\d+)?)\s*°/g)].map((m) => Number(m[1]));
  if (deg.length > 0) return Math.max(...deg) * 111;
  return null;
}

/** The coarsest resolution any finding source gives, with a short dataset name; null if none states one. */
function coarsestSource(findings: readonly Finding[]): { resolution: string; short: string } | null {
  let best: { source: Source; km: number } | null = null;
  for (const f of findings) {
    for (const s of Array.isArray(f.sources) ? f.sources : []) {
      if (!s || typeof s.resolution !== "string" || typeof s.dataset !== "string") continue;
      const km = resolutionKm(s.resolution);
      if (km !== null && (!best || km > best.km)) best = { source: s, km };
    }
  }
  if (!best) return null;
  const words = best.source.dataset.replace(/\s*\(.*$/, "").split(/\s+/);
  const short = words[0] === best.source.provider && words.length > 1 ? `${words[0]} ${words[1]}` : words[0];
  return { resolution: best.source.resolution as string, short };
}

// --- Pieces ------------------------------------------------------------------------------------

function ChangeRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <li className="grid grid-cols-1 gap-1 py-3.5 sm:grid-cols-[148px_minmax(0,1fr)] sm:gap-4">
      <span className="text-[15px] font-medium text-paper">{label}</span>
      <span className="text-[15px] leading-snug text-paper/80">{children}</span>
    </li>
  );
}

function SourceLink({ source }: { source: Source }) {
  const text = sourceLine(source);
  if (!source.url) return <>{text}</>;
  return (
    <a href={source.url} target="_blank" rel="noreferrer" className="text-muted underline decoration-line hover:text-teal">
      {text}
    </a>
  );
}

async function FindingRow({ finding }: { finding: Finding }) {
  const locale = await getLocale();
  const t = makeT(locale);
  const hasSource = Array.isArray(finding.sources) && finding.sources.length > 0;
  // The source itself is named once in the card's foot; a row only says what is specific to it.
  const notes = [
    hasSource ? null : t("landing.honduras.noSource"),
    finding.confidence
      ? t("landing.honduras.confidence", {
          level: translateDynamic(locale, `landing.confidence.${finding.confidence}`, finding.confidence),
        })
      : null,
  ].filter((n): n is string => n !== null);
  return (
    <li className="py-5 first:pt-0 last:pb-0">
      <div className="flex items-start justify-between gap-5">
        <p className="m-0 text-[17px] font-medium leading-snug text-loam">{finding.headline}</p>
        {finding.level ? <RiskLevel level={finding.level} className="shrink-0" /> : null}
      </div>
      {notes.length > 0 ? <p className="mt-2 text-[13px] leading-snug text-muted">{notes.join(" ")}</p> : null}
    </li>
  );
}

/** The first source of each shown finding, one per dataset, in the order the findings appear. */
function uniqueFirstSources(findings: readonly Finding[]): Source[] {
  const seen = new Set<string>();
  const out: Source[] = [];
  for (const f of findings) {
    const first = Array.isArray(f.sources) ? f.sources[0] : undefined;
    if (!first || typeof first.dataset !== "string" || seen.has(first.dataset)) continue;
    seen.add(first.dataset);
    out.push(first);
  }
  return out;
}

async function FindingsCard({ findings }: { findings: Finding[] }) {
  const t = await getT();
  const shown = SHOWN_FINDINGS.map((id) => findings.find((f) => f.id === id)).filter((f): f is Finding => !!f);
  const sources = uniqueFirstSources(shown);
  return (
    <div className="rounded-card bg-paper p-5 text-loam shadow-lift sm:p-7">
      <h3 className="text-[22px] leading-tight">{t("landing.honduras.findings.title")}</h3>
      <p className="mt-1.5 text-[15px] text-loam-2">{t("landing.honduras.findings.subtitle")}</p>
      {shown.length > 0 ? (
        <>
          <ul className="m-0 mt-5 list-none divide-y divide-line p-0">
            {shown.map((f) => (
              <FindingRow key={f.id} finding={f} />
            ))}
          </ul>
          {sources.length > 0 ? (
            <p className="mt-5 border-t border-line pt-3 text-[13px] leading-snug text-muted">
              {t("landing.honduras.sources")}{" "}
              {sources.map((s, i) => (
                <span key={s.dataset}>
                  {i > 0 ? "; " : ""}
                  <SourceLink source={s} />
                </span>
              ))}
              .
            </p>
          ) : null}
        </>
      ) : (
        <p className="mt-5 rounded-control bg-teal-soft px-4 py-3 text-[15px] text-loam-2">
          {t("landing.honduras.findings.empty")}
        </p>
      )}
    </div>
  );
}

async function RotationsCard({ strategies }: { strategies: Strategy[] }) {
  const t = await getT();
  const current = strategies.find((s) => s.isCurrent);
  const ordered = current ? [current, ...strategies.filter((s) => s !== current)] : strategies;

  const kinds = new Set<CropKind>();
  for (const s of ordered) {
    for (const seg of layoutSeasons(s.sequence, "choluteca").segments) kinds.add(seg.kind);
  }

  return (
    <div className="rounded-card bg-paper p-5 text-loam shadow-lift sm:p-7">
      <h3 className="text-[22px] leading-tight">{t("landing.honduras.rotations.title")}</h3>
      <p className="mt-1.5 text-[15px] text-loam-2">
        {t("landing.honduras.rotations.subtitle")}
      </p>

      {ordered.length > 0 ? (
        <>
          <ul className="m-0 mt-4 list-none divide-y divide-line p-0">
            {ordered.map((s, i) => (
              <li key={s.id} className="py-4 first:pt-1 last:pb-1">
                <div className="mb-2.5 flex items-center gap-3">
                  <h4 className="text-[16px] font-semibold leading-snug">
                    <RotationName name={s.name} />
                  </h4>
                  {s.isCurrent ? (
                    <span className="shrink-0 rounded-full bg-teal-soft px-2.5 py-0.5 text-[12px] font-medium text-teal">
                      {t("landing.evidence.today")}
                    </span>
                  ) : null}
                </div>
                {typeof s.summary === "string" && s.summary ? (
                  <p className="mb-3 mt-0 text-[14px] leading-snug text-loam-2">{s.summary}</p>
                ) : null}
                <SeasonBars sequence={s.sequence} region="choluteca" size="sm" yearLabels={i === 0} />
              </li>
            ))}
          </ul>
          <ul className="m-0 mt-4 flex list-none flex-wrap gap-x-4 gap-y-1.5 p-0">
            {CROP_KIND_ORDER.filter((k) => kinds.has(k)).map((k) => (
              <li key={k}>
                <CropSwatch kind={k} label={k === "corn" ? t("landing.honduras.maize") : undefined} />
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[13px] leading-snug text-muted">{seasonBarsNote(await getLocale())}</p>
        </>
      ) : (
        <p className="mt-5 rounded-control bg-teal-soft px-4 py-3 text-[15px] text-loam-2">
          {t("landing.honduras.rotations.empty")}
        </p>
      )}
    </div>
  );
}

// --- The section -------------------------------------------------------------------------------

const FOCUS_ON_DARK = "focus-visible:outline-paper";

export async function HondurasCase({ field }: { field: LoadedField | null }) {
  const t = await getT();
  const findings: Finding[] =
    field && Array.isArray(field.findings) ? field.findings.filter((f) => f && typeof f.id === "string") : [];
  const strategies: Strategy[] =
    field && Array.isArray(field.strategies)
      ? field.strategies.filter((s) => s && typeof s.id === "string" && typeof s.name === "string" && Array.isArray(s.sequence))
      : [];

  const note = field?._meta?.cropHistoryNote;
  const mock = field?._meta?.mock === true;
  const coarse = field?._meta?.coarse === true;
  const widest = coarsestSource(findings);
  const hasPlace = !!field && Number.isFinite(field.lat) && Number.isFinite(field.lon);

  return (
    <section id="honduras" aria-labelledby="honduras-heading" className="scroll-mt-20 bg-teal-deep py-16 text-paper md:py-24">
      <div className="mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-10">
        <header>
          <p className="m-0 text-[14px] font-medium text-teal-soft">{t("landing.honduras.eyebrow")}</p>
          <div className="mt-4 flex flex-wrap items-start gap-x-5 gap-y-2">
            <h2
              id="honduras-heading"
              className="m-0 max-w-[20ch] font-display text-[clamp(1.875rem,1.2rem+2.8vw,2.75rem)] font-semibold leading-[1.06] tracking-[-0.03em] text-paper"
            >
              {t("landing.honduras.heading")}
            </h2>
            {mock ? (
              <span
                title={t("landing.evidence.samplePillTitle")}
                className="mt-2 shrink-0 rounded-full border border-paper/25 px-2.5 py-0.5 text-[12px] text-paper/80"
              >
                {t("landing.evidence.samplePill")}
              </span>
            ) : null}
          </div>
          <p className="mt-6 max-w-[34em] text-[18px] leading-relaxed text-paper/80">
            {t("landing.honduras.lede")}
          </p>
          {note ? (
            <p className="mt-3 max-w-[34em] text-[16px] leading-relaxed text-paper/80">
              {note}
            </p>
          ) : null}
        </header>

        {field ? (
          <div className="mt-10 grid grid-cols-1 items-start gap-10 md:mt-14 lg:grid-cols-12 lg:gap-12">
            <div className="flex flex-col gap-8 self-start lg:sticky lg:top-24 lg:col-span-5">
              {hasPlace ? <Locator lat={field.lat} lon={field.lon} place="Choluteca" /> : null}

              <div>
                <h3 className="m-0 text-[16px] font-semibold text-paper">{t("landing.honduras.changes.title")}</h3>
                <ul className="m-0 mt-2 list-none divide-y divide-paper/10 border-y border-paper/10 p-0">
                  <ChangeRow label={t("landing.honduras.changes.history")}>{t("landing.honduras.changes.historyValue")}</ChangeRow>
                  <ChangeRow label={t("landing.honduras.changes.rain")}>{t("landing.honduras.changes.rainValue")}</ChangeRow>
                  <ChangeRow label={t("landing.honduras.changes.detail")}>
                    {coarse
                      ? widest
                        ? t("landing.honduras.changes.coarserWith", { resolution: widest.resolution, name: widest.short })
                        : t("landing.honduras.changes.coarser")
                      : t("landing.honduras.changes.notCoarser")}
                  </ChangeRow>
                </ul>
              </div>
            </div>

            <div className="flex min-w-0 flex-col gap-6 lg:col-span-7">
              <FindingsCard findings={findings} />
              <RotationsCard strategies={strategies} />
            </div>
          </div>
        ) : (
          <p className="mt-10 max-w-[62ch] rounded-card border border-paper/25 px-5 py-4 text-[16px] text-paper/80">
            {t("landing.honduras.loadError")}
          </p>
        )}

        <div className="mt-12 flex flex-wrap items-center gap-x-8 gap-y-4">
          <Link
            href="/honduras"
            className={`inline-flex h-12 items-center gap-2 rounded-control bg-paper px-5 font-medium text-teal-deep no-underline hover:bg-teal-soft ${FOCUS_ON_DARK}`}
          >
            {t("landing.marker.choluteca.link")}
            <Icon name="arrowRight" />
          </Link>
          {field ? (
            <Link
              href={fieldHref("choluteca", { fromWelcome: true })}
              className={`inline-flex h-12 items-center gap-2 rounded-control border border-paper/40 px-5 font-medium text-paper no-underline hover:bg-paper/10 ${FOCUS_ON_DARK}`}
            >
              {t("landing.honduras.openField")}
            </Link>
          ) : null}
          <a
            href="#top"
            className={`text-[16px] text-paper/80 underline hover:text-paper ${FOCUS_ON_DARK}`}
          >
            {t("landing.honduras.anySpot")}
          </a>
        </div>
      </div>
    </section>
  );
}
