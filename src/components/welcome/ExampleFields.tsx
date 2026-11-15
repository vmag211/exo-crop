// "Or try an example field": three fields from three different regions as large cards, then (when there are more) a
// compact list of every example field grouped by country and state or department. Plain
// server-rendered links to the workspace: no client JavaScript and no data fetch of their own, so
// they work even when search is down or the network is off. A long list folds into a native
// <details>, which also needs no script.
//
// The field index may carry optional keys (acres, region, country, admin, currentCrop). Each is
// read defensively and shown only when present: nothing here is ever invented.

import Link from "next/link";

import { CARD_CLASS } from "@/components/shared/Card";
import { CropLegend } from "@/components/shared/CropSwatch";
import { Icon } from "@/components/shared/Icon";
import { CROP_STYLES, cropLabel, historyParts, type CropKind } from "@/components/shared/crops";
import { formatAcres } from "@/components/shared/format";
import { fieldHref } from "@/components/shared/nav";
import { RotationName } from "@/components/shared/RotationName";
import type { LoadedField } from "@/lib/content";
import type { Locale } from "@/lib/i18n/locales";
import { makeT, type TFunction } from "@/lib/i18n/translate";
import { isRegion, REGION_LABEL } from "@/lib/regions";
import type { FieldSummary } from "@/lib/types";

export type ExampleField = { summary: FieldSummary; field: LoadedField | null };

/** How many fields get a large card; the rest are in the grouped list. */
const FEATURED = 3;
/** Above this many fields the grouped list starts folded. */
const FOLD_AFTER = 12;

/** "Soybean → Corn → Wheat / double-crop soybean" -> "Soybean, then corn, then wheat, then double-crop soybean". */
export function rotationInWords(label: string, t: TFunction = makeT("en")): string {
  const steps = label
    .split(/\s*(?:→|\/)\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (steps.length === 0) return "";
  // "Maize every year" already says it: do not add a second "every year".
  const everyYear = t("welcome.examples.everyYear");
  if (steps.length === 1 && (/\bevery year$/i.test(steps[0]) || steps[0].toLowerCase().endsWith(everyYear.toLowerCase()))) return steps[0][0].toUpperCase() + steps[0].slice(1);
  const lowered = steps.map((s, i) => (i === 0 ? s[0].toUpperCase() + s.slice(1) : s.toLowerCase()));
  return lowered.length === 1 ? `${lowered[0]} ${everyYear}` : lowered.join(t("welcome.examples.then"));
}

/** The crop history of a field file, tolerant of partial pipeline output: only well-formed rows. */
function historyOf(field: LoadedField | null): { year: number; crop: string }[] {
  const history = field?.cropHistory;
  if (!Array.isArray(history)) return [];
  return history.filter((h) => h && typeof h.year === "number" && typeof h.crop === "string");
}

/** The crop kinds that appear in any example field's history (for the shared legend). */
export function historyKinds(examples: readonly ExampleField[]): CropKind[] {
  const kinds = new Set<CropKind>();
  for (const { field } of examples) {
    for (const h of historyOf(field)) {
      for (const p of historyParts(h.crop)) if (p.kind) kinds.add(p.kind);
    }
  }
  return [...kinds];
}

// ---------------------------------------------------------------------------
// Reading an example field (summary plus optional file) into what the cards and rows show.

type Extras = Partial<{ acres: number; region: string; country: string; admin: string; currentCrop: string }>;

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

/** The optional index keys, each checked at run time: an older or hand-edited index may lack them or hold odd values. */
function readExtras(summary: FieldSummary): Extras {
  const raw: FieldSummary & Extras = summary;
  return {
    acres: typeof raw.acres === "number" && Number.isFinite(raw.acres) ? raw.acres : undefined,
    region: text(raw.region),
    country: text(raw.country),
    admin: text(raw.admin),
    currentCrop: text(raw.currentCrop),
  };
}

// USPS state and district codes. Used only to read a trailing ", NC" or ", North Carolina" in a
// county label, so that fields from an index without country or admin keys still group sensibly.
const US_STATES: Record<string, string> = Object.fromEntries(
  (
    "AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|" +
    "DC District of Columbia|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|" +
    "KS Kansas|KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|" +
    "MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|" +
    "NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|" +
    "PA Pennsylvania|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|" +
    "VT Vermont|VA Virginia|WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming"
  )
    .split("|")
    .map((entry) => [entry.slice(0, 2), entry.slice(3)]),
);

function usState(label: string): string | null {
  const t = label.trim();
  if (!t) return null;
  if (US_STATES[t]) return US_STATES[t];
  const lower = t.toLowerCase();
  return Object.values(US_STATES).find((name) => name.toLowerCase() === lower) ?? null;
}

function same(a: string | undefined, b: string | undefined): boolean {
  return !!a && !!b && a.toLowerCase() === b.toLowerCase();
}

/** "cornbelt" -> "Corn Belt" (a known region key), "dry_corridor" -> "Dry corridor" (any other key). */
function regionName(region: string): string {
  if (isRegion(region)) return REGION_LABEL[region];
  const spaced = region.replace(/[-_]+/g, " ").trim();
  return spaced ? spaced[0].toUpperCase() + spaced.slice(1) : spaced;
}

const OTHER_PLACES = "Other places";

type Place = {
  /** Group heading, first level. */
  country: string;
  /** Group heading, second level (state, department or region), when known. */
  admin: string | null;
  /** The county or town on its own, without the country or state the heading already says. */
  local: string;
};

function placeOf(summary: FieldSummary, extras: Extras): Place {
  const county = text(summary.county) ?? "";
  const cut = county.lastIndexOf(",");
  const head = cut > 0 ? county.slice(0, cut).trim() : "";
  const tail = cut > 0 ? county.slice(cut + 1).trim() : "";
  // A trailing state only counts when the field is (or may be) in the United States.
  const state = tail && (!extras.country || same(extras.country, "United States")) ? usState(tail) : null;

  let country = extras.country;
  let tailIsHeading = false;
  if (state) {
    country ??= "United States";
    tailIsHeading = true;
  } else if (head && tail) {
    if (same(tail, extras.country) || same(tail, extras.admin)) tailIsHeading = true;
    else if (!country) {
      country = tail;
      tailIsHeading = true;
    }
  }
  const admin = extras.admin ?? state ?? (extras.region ? regionName(extras.region) : null);
  return { country: country ?? OTHER_PLACES, admin, local: tailIsHeading ? head : county };
}

/** The place line on a large card: the state or department when known, otherwise the county, plus the country. */
function cardPlace(summary: FieldSummary, extras: Extras): string {
  const base = extras.admin ?? text(summary.county) ?? "";
  if (extras.country && !base.toLowerCase().includes(extras.country.toLowerCase())) {
    return base ? `${base}, ${extras.country}` : extras.country;
  }
  return base;
}

/** "1 acre", "62 acres", or null when the size is unknown (never guessed). */
function acresText(acres: number | undefined, t: TFunction, locale: Locale): string | null {
  if (acres === 1) return t("welcome.examples.oneAcre");
  return formatAcres(acres, locale);
}

type Item = {
  id: string;
  name: string;
  /** The growing region key from the index (for example "cornbelt"), or null when the index has none. */
  region: string | null;
  /** Large-card place line. */
  place: string;
  /** Grouping and list-row place. */
  where: Place;
  /** The rotation in words, or null when neither the file nor the index has one. */
  rotation: string | null;
  acres: string | null;
  history: { year: number; crop: string }[];
  /** Words from the field file when its crop history is not a USDA record (for example, assumed). */
  historyNote: string | null;
  isSample: boolean;
};

function toItem({ summary, field }: ExampleField, t: TFunction, locale: Locale = "en"): Item {
  const extras = readExtras(summary);
  const label = text(field?.rotation?.label) ?? text(summary.rotationLabel);
  const words = label ? rotationInWords(label, t) : "";
  const rotation =
    words || (extras.currentCrop ? t("welcome.examples.currentCrop", { crop: cropLabel(extras.currentCrop, locale) }) : null);
  return {
    id: summary.id,
    name: text(summary.name) ?? text(field?.name) ?? text(summary.county) ?? summary.id,
    region: extras.region ?? null,
    place: cardPlace(summary, extras),
    where: placeOf(summary, extras),
    rotation,
    acres: acresText(typeof field?.acres === "number" ? field.acres : extras.acres, t, locale),
    history: historyOf(field),
    historyNote: text(field?._meta?.cropHistoryNote) ?? null,
    isSample: field?._meta?.mock === true,
  };
}

/**
 * The fields that get a large card: the first field of each distinct region, in the order the index
 * first names the regions, until FEATURED are chosen. That way the cards show the range (Piedmont,
 * Corn Belt, Plains, ...) instead of three neighbours. Fields without a region never count as a
 * region of their own; if there are fewer regions than cards, or none at all (an older index), the
 * remaining cards are filled in index order, so the result is the plain first FEATURED fields.
 */
export function pickFeatured<T extends { region: string | null }>(items: readonly T[]): T[] {
  const chosen: T[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    if (chosen.length >= FEATURED) break;
    if (item.region === null || seen.has(item.region)) continue;
    seen.add(item.region);
    chosen.push(item);
  }
  for (const item of items) {
    if (chosen.length >= FEATURED) break;
    if (!chosen.includes(item)) chosen.push(item);
  }
  return chosen;
}

// ---------------------------------------------------------------------------
// Pieces.

function SamplePill({ t }: { t: TFunction }) {
  return (
    <span className="inline-flex shrink-0 items-center rounded-full border border-line bg-cream px-2 py-0.5 text-[12px] text-loam-2">
      {t("landing.evidence.samplePill")}
    </span>
  );
}

function HistoryStrip({ history, t }: { history: readonly { year: number; crop: string }[]; t: TFunction }) {
  const years = [...history].sort((a, b) => a.year - b.year);
  if (years.length === 0) return null;
  const first = years[0].year;
  const last = years[years.length - 1].year;
  const spoken = years.map((y) => `${y.year} ${historyParts(y.crop).map((p) => p.name).join(t("welcome.examples.thenShort"))}`).join(", ");
  return (
    <div>
      <div role="img" aria-label={t("welcome.examples.historyLabel", { first: String(first), last: String(last), spoken })} className="flex gap-[3px]">
        {years.map((y) => (
          <div key={y.year} aria-hidden="true" className="flex h-7 min-w-0 flex-1 overflow-hidden rounded-[5px] border border-line">
            {historyParts(y.crop).map((p, i) => (
              <div key={i} className={`min-w-0 flex-1 ${p.kind ? CROP_STYLES[p.kind].fillClass : "bg-paper"}`} />
            ))}
          </div>
        ))}
      </div>
      <p aria-hidden="true" className="figure mt-1.5 flex justify-between text-[13px] text-muted">
        <span>{first}</span>
        <span>{last}</span>
      </p>
    </div>
  );
}

function FeaturedCard({ item, index, t }: { item: Item; index: number; t: TFunction }) {
  const titleId = `example-title-${index}`;
  const descId = `example-desc-${index}`;
  const noteId = `example-note-${index}`;
  const showsNote = item.history.length > 0 && item.historyNote !== null;
  return (
    <li className="flex">
      <Link
        href={fieldHref(item.id, { fromWelcome: true })}
        aria-labelledby={titleId}
        aria-describedby={showsNote ? `${descId} ${noteId}` : descId}
        className={`${CARD_CLASS} group flex w-full flex-col p-6 text-loam no-underline transition-[border-color,box-shadow,translate] duration-150 hover:-translate-y-0.5 hover:border-sage hover:shadow-lift motion-reduce:transform-none motion-reduce:hover:translate-none focus-visible:rounded-card!`}
      >
        <div className="flex items-start justify-between gap-3">
          <h3 id={titleId} className="font-display text-[20px] font-semibold leading-tight tracking-tight">
            {item.name}
          </h3>
          {item.isSample ? <SamplePill t={t} /> : null}
        </div>

        <div id={descId}>
          {item.place ? <p className="mt-1.5 text-[15px] leading-snug text-loam-2">{item.place}</p> : null}
          <p className="mt-4 min-h-[3rem] text-[16px] leading-snug text-loam">
            <span className="sr-only">{t("welcome.examples.rotationSr")} </span>
            {item.rotation ? <RotationName name={item.rotation} /> : <span className="text-muted">{t("welcome.examples.noRotation")}</span>}
          </p>
        </div>

        <div className="mt-4">
          {item.history.length > 0 ? (
            <>
              <HistoryStrip history={item.history} t={t} />
              {showsNote ? (
                <p id={noteId} className="mt-2 text-[13px] leading-snug text-muted">
                  {item.historyNote}
                </p>
              ) : null}
            </>
          ) : (
            <p className="text-[15px] text-muted">{t("welcome.examples.noHistory")}</p>
          )}
        </div>

        <div className="mt-auto pt-5">
          <div className="flex items-center justify-between gap-4 border-t border-line pt-4">
            {item.acres ? <span className="figure text-[16px] font-medium text-loam">{item.acres}</span> : null}
            <span className="ml-auto inline-flex items-center gap-1.5 text-[16px] font-medium text-teal">
              {t("welcome.search.open")}
              <Icon name="arrowRight" className="transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none" />
            </span>
          </div>
        </div>
      </Link>
    </li>
  );
}

type Group = { key: string; country: string; admin: string | null; items: Item[] };

/** Countries in the order the index first names them, then state or department within each, then fields in index order. */
function groupByPlace(items: readonly Item[]): Group[] {
  const countries = new Map<string, Map<string, Group>>();
  for (const item of items) {
    const { country, admin } = item.where;
    const states = countries.get(country) ?? new Map<string, Group>();
    countries.set(country, states);
    const key = admin ?? "";
    const group = states.get(key) ?? { key: `${country}|${key}`, country, admin, items: [] };
    states.set(key, group);
    group.items.push(item);
  }
  const groups = [...countries.values()].flatMap((states) => [...states.values()]);
  // Fields with no known country come last, not wherever the index happened to put them.
  return [...groups.filter((g) => g.country !== OTHER_PLACES), ...groups.filter((g) => g.country === OTHER_PLACES)];
}

const ROW_GRID = "grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-0.5 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,2fr)_7rem] md:gap-x-6";

function GroupedList({ items, t }: { items: readonly Item[]; t: TFunction }) {
  const countryName = (country: string) =>
    country === OTHER_PLACES
      ? t("welcome.examples.otherPlaces")
      : country === "United States"
        ? t("welcome.examples.unitedStates")
        : country;
  const groups = groupByPlace(items);
  return (
    <div className="grid gap-7">
      {groups.map((group, g) => {
        const headingId = `example-group-${g}`;
        return (
          <section key={group.key} aria-labelledby={headingId}>
            <h3 id={headingId} className="text-[14px] font-medium leading-snug text-muted">
              {group.admin ? `${countryName(group.country)} · ${group.admin}` : countryName(group.country)}
            </h3>
            <ul className={`${CARD_CLASS} mt-2 divide-y divide-line overflow-hidden`}>
              {group.items.map((item) => (
                <li
                  key={item.id}
                  className={`${ROW_GRID} relative px-5 py-3 transition-colors duration-150 hover:bg-teal-soft has-[:focus-visible]:bg-teal-soft`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Link
                      href={fieldHref(item.id, { fromWelcome: true })}
                      className="block min-w-0 truncate text-[16px] font-medium text-loam no-underline after:absolute after:inset-0 hover:text-teal"
                    >
                      {item.name}
                    </Link>
                    {item.isSample ? <SamplePill t={t} /> : null}
                  </span>
                  <span className="min-w-0 truncate text-[15px] text-loam-2">
                    {item.where.local || <span className="text-muted">{t("welcome.examples.noPlace")}</span>}
                  </span>
                  {/* No size recorded: the rotation takes the size column too, so there is no blank band. */}
                  <span className={`min-w-0 text-[15px] leading-snug text-loam-2${item.acres ? "" : " col-span-2"}`}>
                    {item.rotation ? <RotationName name={item.rotation} /> : <span className="text-muted">{t("welcome.examples.noRotation")}</span>}
                  </span>
                  {item.acres ? <span className="figure text-right text-[15px] text-loam">{item.acres}</span> : null}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

export function ExampleFields({ examples, locale = "en" }: { examples: readonly ExampleField[]; locale?: Locale }) {
  const t = makeT(locale);
  const items = examples.map((example) => toItem(example, t, locale));
  const featured = pickFeatured(items);
  const total = items.length;
  return (
    <div>
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
        {featured.map((item, i) => (
          <FeaturedCard key={item.id} item={item} index={i} t={t} />
        ))}
      </ul>

      {total > FEATURED ? (
        total > FOLD_AFTER ? (
          <details className="group mt-8">
            <summary className="inline-flex min-h-11 list-none items-center gap-2 text-[16px] font-medium text-teal [&::-webkit-details-marker]:hidden">
              <span className="group-open:hidden">{t("welcome.examples.showAll", { count: total })}</span>
              <span className="hidden group-open:inline">{t("welcome.examples.hideAll", { count: total })}</span>
              <Icon name="chevronDown" className="transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none" />
            </summary>
            <div className="mt-5">
              <GroupedList items={items} t={t} />
            </div>
          </details>
        ) : (
          <div className="mt-8">
            <h3 className="mb-5 text-[16px] font-medium text-loam-2">{t("welcome.examples.allByPlace", { count: total })}</h3>
            <GroupedList items={items} t={t} />
          </div>
        )
      ) : null}
    </div>
  );
}

/** Shared legend for the strips on the large cards (kinds that appear in those histories). */
export function ExampleLegend({ examples }: { examples: readonly ExampleField[] }) {
  // The same fields as the cards: pick on the items, then map back to the examples by id.
  const t = makeT("en");
  const ids = new Set(pickFeatured(examples.map((example) => toItem(example, t))).map((item) => item.id));
  const kinds = historyKinds(examples.filter(({ summary }) => ids.has(summary.id)));
  if (kinds.length === 0) return null;
  return <CropLegend kinds={kinds} />;
}
