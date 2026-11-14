# Exo Crop: frontend PRD

For: frontend design and build. Companion to `docs/spec.md` (full product spec).
Deadline: **Sunday Nov 15, 11:59 p.m.** Status: decided, ready to design.

---

## 1. What we're building

Exo Crop helps a farmer choose a better **crop rotation** for a field. You pick a field near Charlotte, NC, and the app:

1. shows what was planted there each year (the current rotation),
2. tells the field's story from 25 years of NASA satellite data,
3. lets the farmer set priorities (save water, build soil, earn more…),
4. compares the current rotation with at least two alternatives and ranks them,
5. shows the best days to plant the next crop,
6. explains anything in plain language with an AI assistant (Claude).

It's a **supportive tool**: it suggests and explains, and the farmer and local experts decide. That message has to be visible in the UI.

### Who uses it
- **Primary:** a farmer near Charlotte (corn, soybeans, wheat, hay). Not technical, may be on a phone in a truck. Needs plain words and big, clear answers.
- **Secondary:** an extension agent advising farmers. Wants the evidence and sources.
- **Judges:** will click through it in about 2 minutes. The first screen has to make sense immediately.

---

## 2. Hard constraints

- **Stack:** Next.js 16 App Router, TypeScript strict, Tailwind CSS 4, pnpm. `@/*` maps to `src/*`. Read `AGENTS.md`: this Next version differs from older docs.
- **No component library** (no shadcn), and **no default shadcn/Tailwind look**. The look should be distinctive and fit the subject: soil, fields, satellites.
- **Works fully offline on the demo path.** All data comes from local JSON in `data/`. No map tiles, CDN fonts or images loaded from the internet at runtime. Bundle fonts and images.
- **Mobile first** (about 390 px wide), and must also look good projected on a laptop for judges.
- **Accessible:** keyboard reachable, visible focus, 4.5:1 contrast, and never colour alone for meaning (pair colour with text or icon). Colour-blind safe palette for risk scales.
- **Ask before adding any dependency** (project rule). Expected: a map library, a chart approach, and optionally a globe library. Propose them first.
- **Copy:** plain language, short sentences, no jargon without an explanation.

---

## 3. Pages and navigation

| Route | Page | Priority |
|---|---|---|
| `/` | Home: pick a field | P0 |
| `/field/[id]` | Field workspace with 4 tabs: **Story · Compare · Plant · Ask** | P0 (Ask is P1) |
| `/map` | Maps and scenarios | P1 |
| `/honduras` | Honduras extension | P1 |

There are three demo fields (`id`s like `union-corn`, `rowan-soy`, `iredell-wheat`), so `/field/[id]` can be statically generated for those three.

**Persistent UI on field pages:** field name and county, a tab bar, and a small "Advice only: check with your extension agent" note (a footer line or info chip).

**Main demo path (design for this first):**
Home → pick a field → **Story** → **Compare** (move a priority slider, ranking changes) → **Plant** (best day) → **Ask** a question.

---

## 4. Features and screens

Priorities: **P0** must ship Sunday · **P1** should ship · **P2** if time allows.

### F1 · Home: pick a field (P0)
**User goal:** get to "my field" in one tap.
- Hero: product name, one-line promise ("Choose a better rotation for your field, using 25 years of NASA data"), short supporting line.
- Three demo field cards: name, county, current rotation in short form ("Corn → Soybean"), a tiny crop-history strip. Tap to open.
- Optional: map of the six counties with the three fields marked (can share the F8 map component).
- Optional P2: the 3D globe as the hero (see F9).

### F2 · Field Story tab (P0)
**User goal:** understand what is happening on this field.
- **Crop history strip:** one block per year (2015–2025), coloured and labelled by crop, with the detected rotation named above it ("Your rotation: Corn → Soybean").
- **Five finding cards**, each with: a headline in plain words, a small chart, a "What does this mean?" toggle explaining the science term, and a source line ("NASA SMAP soil moisture, 2015–2025").
  1. **Bare months:** a 12-month strip, green for crop cover and brown for bare soil. "Your field is bare December to April."
  2. **Risky seasons:** a monthly bar or heat strip of dry-spell and heat-wave frequency. "Dry spells in June–July are twice as common since 2010."
  3. **Water trend:** a line chart since 2000 for rain or soil moisture, with the trend direction marked.
  4. **Erosion risk:** a low/medium/high level, with slope and soil type as reasons.
  5. **Frost window:** last spring frost and first fall frost dates on a calendar bar.
- **States:** a loading skeleton; and "Not enough data" for a finding, showing why.

### F3 · Priorities and limits (P0)
Lives on the **Compare** tab, as a side panel on desktop and a collapsible drawer on mobile.
- **Six priority sliders** (0–5 or low/med/high): Save water · Build soil · Reduce erosion · Add nitrogen · Forage for livestock · Extra income.
- **Four limit switches:** Irrigation available · No-till equipment · Livestock on farm · Market for specialty crops nearby.
- Changing anything **re-ranks the strategies instantly**, with a short animated reorder (respect reduced motion).
- "Reset to balanced" link.

### F4 · Compare rotations (P0, the core screen)
**User goal:** see the options side by side and understand why.
- **At least three strategy cards:** the **current rotation** (always shown, labelled "Current") plus alternatives, sorted by fit to priorities. The top card is marked "Best fit for your priorities".
- **Each card shows:**
  - name and sequence ("Corn → Wheat / double-crop soybean + crimson clover"),
  - an overall fit score,
  - **score bars** for water use, soil building, erosion cover, nitrogen, pest-cycle break, heat/frost fit and market, each with a label, not colour alone,
  - one-line summary.
- **Expand a card** to see the **five required sections**, which are a core challenge requirement, so make them prominent:
  1. **Why we suggested it**
  2. **Evidence**: numbers with source chips (tap a chip for the source name and years)
  3. **Benefits**
  4. **What we don't know** (information gaps)
  5. **Check locally**: risks to confirm with an extension agent
- **Compare mode** (nice to have): two strategies in columns, showing differences only.
- **Scenario chip:** if a scenario from F8 is active ("+2°C summers"), show it at the top with a clear button.

### F5 · Plant tab (P0)
**User goal:** know when to plant the next crop in the chosen rotation.
- **Crop selector:** defaults to the next crop in the top strategy.
- **A. Best-day calendar:** the next 14 days as tiles, each coloured by dry-spell risk (low/medium/high, with labels), and the best day outlined and called out: "Best day to sow wheat: Thu, Nov 23."
- **C. Soil water bucket:** a vertical gauge of current root-zone water, a dashed "enough to plant" line, and a striped segment for forecast rain over the next days. Plain caption: "Soil is at 62% of what wheat needs. About 18 mm of rain is forecast this week."
- **Tap a day** for its top reasons (2–3 bullets from the model).
- A small "How sure are we?" note: the model checked against past seasons, with a link to a short explanation.

### F6 · Honduras extension (P1)
A single page with the same pattern, simplified: the Choluteca story in 3 findings and 3 strategy cards (maize alone · maize + velvet bean cover crop · sorghum). A clear banner: "Coarser estimate: no field-level crop history here."

### F7 · Ask tab (P1)
**User goal:** ask anything about this field or a strategy.
- A chat-style panel with **suggested question chips** ("Why is clover ranked first?", "What is NDVI?", "What if I can't irrigate?").
- Answers are short (under ~80 words), labelled **"AI-written from NASA data"**, with source chips.
- An "Explain this" button on finding and strategy cards jumps to Ask with that question filled in.
- **Offline:** suggested questions have saved answers, and free typing shows "Live answers need internet. Try a suggested question." Online, it calls `POST /api/ask`, which is built separately.
- **States:** typing indicator, error ("Couldn't get an answer. Try a suggested question."), empty state with the chips.

### F8 · Maps and scenarios (P1)
- A map of the six counties with the demo fields marked, using **bundled county outlines** and **no online tiles**.
- **Layer switcher** with four heatmaps: Water stress · Erosion risk · Frost-prone · Bare-soil months. Each has a legend with labelled ends.
- **Time slider** across years.
- **Scenario sliders:** summer temperature +0 / +1 / +2 °C and rainfall 0 / −10 / −20%. Changing a scenario updates the map and carries the scenario into Compare (F4).
- Clicking a cell or field opens that field's Story.

### F9 · 3D globe (P2)
A spinning Earth coloured by long-term rainfall or soil-moisture change, which flies to Charlotte, then Honduras. Used as the Home hero or video opener. The Earth image is bundled. It must load in under 3 s on a 2019 Intel MacBook, so give it a static image fallback.

---

## 5. Global UI patterns

- **Source chips:** every number shown can reveal its source (dataset, years, resolution). Same component everywhere.
- **"What does this mean?" explainers** for: evapotranspiration, NDVI, soil moisture anomaly, frost risk, water balance, cover crop, nitrogen fixing. Text comes from `data/glossary.json`.
- **Risk scale:** a three-level scale (low / medium / high) with text labels, used the same way in the calendar, maps and score bars.
- **Uncertainty:** where data is thin, show a muted "Low confidence" tag and say why.
- **Advice disclaimer:** short and calm, not a scary banner.
- **Empty, loading and error states** for every data-driven component.
- **Units:** inches, °F and acres for the US pages, with metric on hover or in a toggle. Honduras uses metric.

---

## 6. Data contracts (build against mock JSON now)

The data pipeline will write these files to `data/`. Create mock versions with the same shapes so the UI can be built before real data lands. Field names are fixed. Tell the lead if you need a change.

```ts
// data/fields/index.json
type FieldIndex = { id: string; name: string; county: string; lat: number; lon: number; rotationLabel: string }[];

// data/fields/<id>.json
type Field = {
  id: string; name: string; county: string; lat: number; lon: number; acres?: number;
  cropHistory: { year: number; crop: string }[];          // from USDA CDL
  rotation: { label: string; sequence: string[] };         // e.g. "Corn → Soybean", ["corn","soybean"]
  findings: Finding[];                                     // F2, five items
  strategies: Strategy[];                                  // F4, 3+ items, includes the current one
  planting: Planting;                                      // F5
  savedAnswers: { question: string; answer: string; sources: Source[] }[]; // F7 offline
};

type Source = { dataset: string; provider: "NASA" | "USDA" | "Open-Meteo" | "FAO" | "CoCoRaHS"; years?: string; resolution?: string; url: string };

type Finding = {
  id: "bare-months" | "risky-seasons" | "water-trend" | "erosion" | "frost";
  headline: string;               // plain-language sentence
  level?: "low" | "medium" | "high";
  confidence: "high" | "medium" | "low";
  glossaryKey?: string;
  chart: { kind: "months" | "monthlyBars" | "line" | "level" | "dateRange"; data: unknown };
  sources: Source[];
};

type Strategy = {
  id: string; name: string; sequence: string[]; isCurrent: boolean;
  summary: string;
  scores: Record<"water" | "soil" | "erosion" | "nitrogen" | "pests" | "climateFit" | "market", number>; // 0–100
  why: string; evidence: { text: string; source: Source }[];
  benefits: string[]; gaps: string[]; checkLocally: string[];
};
// Overall fit = weighted sum of scores using the F3 priority sliders (compute in the frontend).

type Planting = {
  crop: string;
  days: { date: string; risk: number; level: "low" | "medium" | "high"; reasons: string[] }[]; // 14 days
  bestDate: string;
  bucket: { currentPct: number; plantLinePct: number; forecastMm: number; capacityMm: number };
  modelNote: string;
};

// data/glossary.json
type Glossary = Record<string, { term: string; plain: string }>;

// data/maps/<layer>.json  (F8; layer = water-stress | erosion | frost | bare-months)
type MapLayer = { layer: string; years: number[]; grid: { lat: number; lon: number; values: number[] }[]; legend: { low: string; high: string } };

// data/scenarios.json  (F8 → F4)
type Scenarios = Record<string /* e.g. "t+2_r-10" */, Record<string /* fieldId */, Record<string /* strategyId */, Strategy["scores"]>>>;
```

---

## 7. Content you can use now (example copy)

- Hero: **"Choose a better rotation for your field."** Sub: "Exo Crop reads 25 years of NASA satellite data for your field and compares your current rotation with better options."
- Finding: "Your field is bare **December to April**. Bare soil washes away in winter storms."
- Strategy why: "Your field is bare all winter and June dry spells are getting more common. Crimson clover covers the soil through winter and adds nitrogen for next year's corn."
- Check locally: "A cover crop can delay corn planting in a wet spring. Ask your extension agent about termination timing."
- Plant: "Best day to sow wheat: **Thursday, Nov 23**. The soil is still dry, but steady rain is forecast early next week."
- Disclaimer: "Exo Crop suggests options from NASA and USDA data. You and your local experts make the call."

---

## 8. Definition of done (frontend)

- Demo path works end to end on the three demo fields with the network off.
- Moving a priority slider visibly re-ranks strategies.
- Every strategy card shows all five sections; every number has a source chip.
- Works at 390 px and on a projector at 1280 px; no horizontal scroll.
- Keyboard navigable with visible focus; meaning never by colour alone.
- `pnpm lint && pnpm typecheck && pnpm build` pass.
- Screens are good enough to screenshot for the 7-slide deck and record for the 30-second video.

## 9. Not in scope

Accounts or login, saving farms, real text messages, live satellite updates, editing crop facts, languages other than English (Spanish only if time allows on Honduras).

## 10. Open questions for the designer

- Visual direction: write it into the Design section of `.claude/CLAUDE.md` before building screens.
- Map and chart libraries to propose (must work offline).
- Whether the globe is worth it versus a strong static hero.
