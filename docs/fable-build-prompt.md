# Build prompt: Exo Crop frontend (responsive website)

Paste everything below the line into Claude Fable, running in Claude Code inside `~/exo-crop`.

---

You are the lead frontend engineer and designer for **Exo Crop**, our entry for NASA Space Apps 2026 (Charlotte, NC local event), challenge **"Field Shift: Adapting Farms with NASA Data"**. The deadline is **Sunday Nov 15, 2026, 11:59 p.m. Eastern**. Your job is **the complete frontend**: every page, component and interaction of a polished **responsive website** (phone to ultrawide), built on the data and API contracts that already exist. Do not build or change backend code, the Python pipeline or the data files: they are owned by someone else (section 6 says what you can rely on). Read before you write.

## 0. What Exo Crop is

Exo Crop helps a grower choose a better crop rotation for one field. You find your field by address or USDA field ID. The site reads 25 years of NASA satellite data and USDA records for that field, tells its story in plain sentences, compares the current rotation with at least two alternatives ranked by what you care about, explains every recommendation with evidence and caveats, and gives the best days to plant the next crop. An assistant (Claude) explains anything in plain language, using only our numbers.

The challenge requires a decision-support tool that compares **at least three rotation strategies including the existing one**, and for each explains **why it was suggested, the evidence, the benefits, the information gaps, and the risks to check with local experts**, while highlighting **bare-field periods** and **vulnerable seasons**, offering **maps, timelines and scenario sliders**, explaining science terms and showing uncertainty. Treat those as hard UI requirements.

**Main product and demo:** fields in the Charlotte area (Mecklenburg, Union, Cabarrus, Rowan, Iredell, Stanly counties, NC). **Extension:** one "where this goes next" page for maize farmers in Choluteca, Honduras.

Judges score Impact, Creativity, Validity, Relevance and Presentation (1 to 5), plus Best Use of Data, Best Use of Science, Local Impact and the local Bosch "Invented for Life" award (economical, ecological, socially responsible). The interface is how they experience all of it.

## 1. Read first

- `.claude/CLAUDE.md` (project rules: pnpm only, ask before adding dependencies, offline demo from `data/`, small commits) and `AGENTS.md` (this Next.js version differs from your training data: read `node_modules/next/dist/docs/` before writing Next code).
- `docs/prd-frontend.md` section 6 (**data contracts**) and `src/lib/types.ts` (the TypeScript types for them). Where `docs/prd-frontend.md` says mobile, the responsive rule below applies.
- `src/lib/data.ts` (server-side loaders for `data/`), `src/lib/ranking.ts` (`rankStrategies`, the priority re-ranking), `data/README.md` (what each JSON file holds; current files are mock with the real shapes).
- `src/app/api/ask/route.ts` and `src/app/api/forecast/route.ts` (existing routes you call).

## 2. Hard constraints

- **Responsive, every viewport.** Primary target 1280 to 1920 px wide and a projector at 1280x720, but every page must also work from 360 px phones (portrait and landscape) through tablets to 2560 px ultrawide and short windows (1280x650). Mobile first with Tailwind breakpoints (sm/md/lg/xl), fluid big headings (clamp), no sideways page scroll (wide tables and charts scroll in their own box), tap targets of 44 px and inputs of 16 px on touch screens, sticky bars that never cover content. Below 1024 px the header links fold into a menu and the field rail becomes a sticky, sideways-scrolling tab bar of views.
- **Stack:** Next.js 16 App Router, TypeScript strict, Tailwind CSS 4, pnpm. No component library (no shadcn, no MUI). Server components by default; client components only where interaction needs them.
- **Offline demo:** every screen on the demo path works with the network off, reading the JSON in `data/` through `src/lib/data.ts`. Live calls (geocoder, field lookup, forecast, Claude) enhance the experience; each has a visible loading state and a graceful fallback, and none may block the demo.
- **Frontend only:** do not edit `pipeline/`, `scripts/`, `data/`, `src/app/api/**` or `src/lib/types.ts`. If you need a contract change, write it up for the lead instead of making it.
- **Dependencies:** ask the lead before adding any. Expected requests, one line of reason each: a map renderer (MapLibre GL JS) and a globe (globe.gl, or three.js directly). Prefer hand-built SVG for charts, strips, gauges and calendars.
- **Secrets:** none in client code. Never read or print `.env.local`.
- **Truth:** never invent a number, quote or statistic. Every figure shows its unit and source (dataset and years) from the data. Where data is missing, say so plainly.
- **Advice, not orders:** the site suggests; the grower and their extension agent decide. Say this calmly in the footer and on every recommendation.
- **Quality gate before each commit:** `pnpm lint && pnpm typecheck && pnpm build` pass. Small focused commits; push to `main` only when the build passes.

## 3. Visual design

Light, earthy, calm and credible: a working tool for growers that also reads as serious NASA science. Not a glossy dark dashboard, not a pastoral lifestyle brand.

**Palette (CSS custom properties and Tailwind theme tokens; use nothing else):**

| Token | Hex | Use |
|---|---|---|
| oat | #F6F3EA | page background |
| paper | #FFFFFF | cards, sheets |
| loam | #1F2A1F | text, rules |
| loam-2 | #3A473A | secondary text |
| muted | #5C6B5A | captions, meta |
| line | #DCD8CB | hairlines, borders |
| field-green | #2F6B3A | primary actions, selected states, links |
| sage | #A9BFA0 | crop cover, soft fills |
| sage-soft | #E4ECDD | selected backgrounds, chips |
| wheat | #D9B75E | medium risk |
| clay | #A0603A | high risk, erosion, "check locally" |
| sky | #6E9CC0 | water, rain, soil moisture |

Risk always reads low / medium / high as field-green / wheat / clay, **always with a word**, never colour alone. Text contrast at least 4.5:1 (loam text on wheat and sage; white text only on field-green and clay where it passes).

**Crop colours (fixed everywhere: strips, season bars, legends, maps):** corn #E3C04A, soybean #7FA35B, wheat #C9A46A, double-crop soybean #5E8A49, sorghum #B5744A, hay/pasture #8DB07A, cover crops (rye, clover, vetch) #3F7D4E with a fine stripe, bare soil = oat with a diagonal hatch in line. Map USDA Cropland Data Layer codes to these (1 corn, 5 soybeans, 24 winter wheat, 26 double-crop winter wheat/soybeans, 4 sorghum, 36/37 hay, 176 grassland/pasture).

**Type:** Red Hat Display 600 for headings (tight tracking), Red Hat Text 400/500 for body (16 px minimum, line height 1.5), Red Hat Mono for figures with units. Sentence case everywhere; no all-caps labels or letter-spaced eyebrows. Load fonts with `next/font` so they are bundled for offline use.

**Icons:** thin line icons (1.5 to 1.8 px stroke, round caps) on a 20 or 24 px grid, always beside a text label, never emoji.

**Surfaces:** oat page, white paper cards with a 1 px line border and a soft long shadow, 12 to 16 px radius. Ruled lists for evidence tables. One primary button style (field-green fill, white text, 48 px tall); secondary is white with a line border. Visible focus rings on everything interactive.

**Charts:** small, honest, labelled. Sentence title, units in the subtitle, source caption under the chart ("NASA GPM IMERG daily rainfall, 2000 to 2025, about 10 km cells"). Faint grid, labelled axes, emphasised latest point.

**Motion:** subtle. Rankings re-order with a 250 ms slide; the descent (5.2) is the only showpiece. Respect `prefers-reduced-motion` everywhere.

**Words:** speak to the grower directly ("your field", "what you grow now", "what matters most to you"); do not say "farmers" in the app. Plain verbs on buttons ("Find fields near here", "See why", "Plan the planting"). Every science term gets a one-sentence explanation behind "What does this mean?" (from `data/glossary.json`).

## 4. Information architecture

```
/                      Welcome: find your field
/field/[id]            Field workspace (left rail + main panel)
   ?view=story         Field story            (default)
   ?view=compare       Compare rotations      (the core screen)
   ?view=plant         When to plant
   ?view=ask           Ask Exo Crop
   ?view=map           Map and what-ifs
/field/[id]/rotation/[strategyId]   One rotation, explained
/data                  Our data (the interactive globe lives here)
/honduras              Where it goes next
```

Field workspace: a fixed left rail (240 px) with the field name, county, acres, a mini outline of the field and the five views as large labelled nav items; a main panel (content max about 1100 px); a slim header with the wordmark, "Change field" and "Our data". The descent (5.2) plays once when a field is chosen from the welcome page, then lands on `?view=story`.

## 5. Pages, part by part

Build each page against the current JSON in `data/` (mock data with the real shapes); it must keep working unchanged when real pipeline output replaces those files. Each section ends with "Done when".

### 5.1 Welcome: find your field (`/`)

- Left column (about 45 %): wordmark; headline **"Choose a better rotation for your field."**; one line "25 years of NASA satellite data, read for one field."; the search card.
- Search card with two tabs: **Address** (default) and **Field ID**.
  - Address: labelled input ("Farm or field address"), a list of matches, primary **Find fields near here**, secondary **Use my location** (browser geolocation with a clear message if denied).
  - Field ID: labelled input ("USDA field ID"), helper "A 15-digit ID from USDA Crop Sequence Boundaries, for example 371825010377646", button **Open field**.
- Right column (about 55 %): a light map of the six counties (bundled outlines, soft sage and oat relief, no online tiles). After a search it zooms to the area and draws nearby field outlines; hover shows acres and last year's crop; click selects and enables **Open this field**.
- "Or try an example field": the demo fields from `data/fields/index.json` as cards (county, rotation in words, acres).
- Footer: "Addresses matched with the US Census Geocoder. Field outlines from USDA NASS Crop Sequence Boundaries. Advice only: you make the call."
- No globe on this page.

Done when: example fields work offline; address and ID search call the section 6 routes when present and fall back to a friendly message plus the example fields when they are missing or fail.

### 5.2 The descent (transition after a field is chosen)

- A light, sunlit Earth (NASA Blue Marble texture, bundled; pale sky-to-cream background, soft atmosphere, no starfield), turning slowly, then one smooth camera move: orbit, North Carolina, the county, settling onto the field outline, cross-fading into Field Story. Under 4 seconds.
- A caption that changes with altitude: "NASA satellites have watched this field since 2000." then the field name and acres.
- **Skip** button and Esc. Plays once per session per field.
- Reduced motion or no WebGL: a still image with the caption for 1 second, then the page.

Done when: smooth on a 2019 Intel MacBook Pro (16 GB), skips cleanly, never blocks navigation.

### 5.3 Field story (`?view=story`)

- Top: field name, county, acres, soil description, one-sentence summary.
- **Crop history strip:** one block per year in crop colours with the year below; above it the rotation in words ("Your rotation: corn, then wheat with double-crop soybeans"); source caption (USDA Cropland Data Layer).
- **Five finding cards** in a 2-column grid from `findings`: headline, small chart by `chart.kind` (months strip, monthly bars, line, level, date range), level word where present, a confidence tag when low, a "What does this mean?" toggle, a source caption:
  1. Bare months; 2. Risky seasons; 3. Water trend; 4. Erosion risk; 5. Frost window.
- End button: **Compare rotations for this field**.

Done when: all five render with sources from the field JSON; missing data shows "Not enough data" and why.

### 5.4 Compare rotations (`?view=compare`, the core screen)

- Header "What matters most to you?" with multi-select **priority chips**: Save water, Build soil, Stop erosion, Add nitrogen, Feed livestock, Earn more. **Limits** as switches: I can irrigate, I have no-till equipment, I keep livestock, I can sell specialty crops. A "Reset" link.
- **3 to 5 rotation cards**, one wide card per row, re-ranked live with `rankStrategies` on every change (250 ms re-order). The current rotation is always shown and labelled **What you grow now**; the top card **Best fit for you**; cards that conflict with a limit fade back with the reason.
- Each card, laid out horizontally:
  - left: name in words, fit out of 100, one "why" sentence;
  - middle: **two-year season bars** (24 months, crop colours, bare soil hatched, month ticks). This is Exo Crop's signature visual: make it beautiful and exact;
  - right: labelled score bars in a fixed order (Water, Soil, Erosion, Nitrogen, Pests, Climate fit, Income), each with a word (Low / Fair / Good / Best);
  - actions: **See why**, **Plan the planting**, **Ask about this**.
- "Compare two": pick two cards to see them side by side with differences highlighted.
- When a scenario from the map view is active, a sage banner: "Showing a hotter, drier future: +2 °F, -10 % summer rain. Back to today."; scores come from `data/scenarios.json`.
- Note under the cards: "Income uses USDA NASS prices received in North Carolina (5-year marketing-year average) times yield. It is gross revenue, not profit."

Done when: chips visibly re-rank with a reason; the current rotation never disappears; every number traces to a source; scenarios replace card scores.

### 5.5 One rotation, explained (`/field/[id]/rotation/[strategyId]`)

- A white sheet (max about 860 px): rotation name as title, its season bars below.
- The five sections, in order: **Why we suggest it**; **The evidence** (ruled table: fact, value with unit in mono, source with years); **What you gain** (short bullets); **What we don't know**; **Check with your extension agent** (clay-tinted box).
- Actions: **Plan the planting**, **Ask about this**, **Back to compare**, **Share with your extension agent** (copies this page's link).

Done when: every strategy in the data opens with all five sections, units and sources.

### 5.6 When to plant (`?view=plant`)

- Crop selector (defaults to the next crop in the top rotation).
- Verdict headline: **"Best day to sow wheat: Mon, Nov 23"**.
- **Best-day calendar:** 14 tiles in a row (date, weekday, risk word, risk colour), best day outlined; clicking a tile shows its reasons beside the calendar.
- **Soil water bucket:** vertical gauge of root-zone water (sky), dashed "enough to plant" line, striped forecast-rain segment, and a plain verdict ("Wait for Sunday's rain" / "Ready to plant").
- "How sure are we?" expands to `modelNote`, "in X of the past Y years" wording, and the forecast source (live from `/api/forecast` when online, the saved snapshot offline).

Done when: renders from `planting`; updates from the live forecast when online; works offline.

### 5.7 Ask Exo Crop (`?view=ask`)

- Two columns: suggested questions on the left (from the field's `savedAnswers` plus a few generic ones), the conversation on the right.
- Answers on white cards labelled **"AI-written from NASA data"**, numbered source chips, typing indicator, clear errors.
- Calls `POST /api/ask` with `{ fieldId, question }`; the response has `mode` ("live" | "saved"), `answer`, `sources`, `label`. Do not change the route.
- Offline: suggested questions use saved answers; free typing shows "Live answers need internet. Try a suggested question."

Done when: suggested questions work offline; typed questions answer live with sources online.

### 5.8 Map and what-ifs (`?view=map`)

- A large map around the field (bundled outlines; no online tiles) with a layer switcher: **Water stress**, **Erosion risk**, **Frost-prone**, **Bare months**, each with a labelled legend and source (`data/maps/*.json`).
- A year slider for layers that change over time.
- **Named scenarios** (no continuous dial): Today, +1 °F summers, +2 °F summers, Drier summers (-10 %), Hotter and drier (+2 °F, -20 %). Choosing one updates the map and carries into Compare (scores from `data/scenarios.json`; keys like `t+2_r-10`).
- Clicking one of our fields on the map opens its story.

Done when: four layers draw offline with legends and sources; the scenario switch changes Compare.

### 5.9 Our data (`/data`)

- The interactive light globe (same look as the descent), draggable, beside a list of the NASA datasets: SMAP, GPM IMERG, MODIS/VIIRS, ECOSTRESS, GRACE-FO, SRTM, NASA POWER. Each: what it measures in one sentence, resolution, years, how Exo Crop uses it. Then the USDA sources (Cropland Data Layer, Crop Sequence Boundaries, SSURGO, NASS QuickStats) and Open-Meteo.
- "How the planting advice works": the look-alike-seasons baseline and the neural network, tested on years they never saw, described honestly.

Done when: every dataset the site uses is listed with what, where, when and why.

### 5.10 Where it goes next: Honduras (`/honduras`)

- Same design: three findings and three strategies (maize alone; maize with velvet bean cover crop; sorghum) with the five-part explanations, from `data/fields/choluteca.json`.
- Sky-tinted banner: "Coarser estimate: no field-level crop history here."

Done when: renders from the JSON and is linked from the workspace footer and `/data`.

## 6. Backend contracts the frontend relies on (do not build these)

- **Data files** in `data/` with the shapes in `src/lib/types.ts`, loaded through `src/lib/data.ts`: `fields/index.json`, `fields/<id>.json` (field, cropHistory, rotation, findings, strategies, planting, savedAnswers), `glossary.json`, `maps/<layer>.json`, `scenarios.json`, `forecast/<id>.json`.
- **`POST /api/ask`** and **`GET /api/forecast?fieldId=`**: built.
- **To be added by the backend owner** (build the UI against these shapes now, with mock responses behind a small client wrapper so swapping in the real routes is one line):
  - `GET /api/geocode?q=<address>` returns `{ matches: [{ label, lat, lon }] }` (US Census Geocoder).
  - `GET /api/field?lat=&lon=` and `GET /api/field?id=<csbid>` return `{ field: { csbid, acres, county, outline: GeoJSON Polygon, cropHistory: [{ year, crop }] } }` (USDA Crop Sequence Boundaries; IDs are 15-digit strings).
  - `GET /api/fields?bbox=<w,s,e,n>` returns `{ fields: [...same shape, without cropHistory] }` for the nearby outlines on the welcome map.
  - These can be slow (up to about 5 s): show loading states, and never block the example fields.

## 7. Copy anchors

- Hook (welcome page and descent): "Same field. Same rotation. Different climate." Sign-off: "From orbit to the furrow."
- The gap Exo Crop fills, worth making visible in the UI: two years of crop cover versus bare soil for one real field, ranked by the grower's own priorities, with NASA evidence behind every number.
- Honesty lines: "Gross revenue, not profit." "Satellites see kilometres, not your fence line: check locally."

## 8. How to work: run it as a large agent swarm

**I am explicitly asking you to use multi-agent orchestration for this build: use a workflow and fan out a large swarm of agents (about 15 to 25 per phase, more where the work splits cleanly).** The pages are independent and the deadline is tight. You are the lead: plan, split, merge and hold the quality bar. Agents build; you integrate.

### 8.1 Phase 0: lead only, before any fan-out

1. Read the section 1 files.
2. Build the **shared foundation yourself**, so every agent builds on the same base:
   - design tokens (section 3) in the global stylesheet and Tailwind theme, fonts via `next/font`;
   - the app shell: root layout, header, field workspace with the left rail, the responsive shell (mobile menu, field tab bar);
   - shared components: Button, Card, SourceCaption, WhatDoesThisMean, RiskLevel (word + colour), crop colour map and CropSwatch, SeasonBars (24-month bars), CropHistoryStrip, LoadingState, EmptyState, ErrorState, and the client wrapper for section 6 routes with mock fallbacks;
   - route stubs for every page in section 4.
3. Ask the lead to approve the dependency list (map renderer, globe) in one message. Do not wait to start Phase 1: agents build non-dependent parts first.
4. Commit the foundation; put the ownership map below into the workflow script.

### 8.2 Ownership map (one owner per file)

| Agent group | Owns |
|---|---|
| Welcome (5.1) | `src/app/page.tsx`, `src/components/welcome/**` |
| Descent + globe (5.2, globe in 5.9) | `src/components/globe/**`, `public/earth/**` |
| Field story (5.3) | `src/components/story/**` |
| Compare (5.4) | `src/components/compare/**` |
| Rotation sheet (5.5) | `src/app/field/[id]/rotation/**`, `src/components/rotation/**` |
| Plant (5.6) | `src/components/plant/**` |
| Ask (5.7) | `src/components/ask/**` |
| Map + scenarios (5.8) | `src/components/map/**`, `public/geo/**` |
| Our data page (5.9) | `src/app/data/**`, `src/components/data-page/**` |
| Honduras (5.10) | `src/app/honduras/**`, `src/components/honduras/**` |

Lead-only: `package.json`, `pnpm-lock.yaml`, `src/app/layout.tsx`, `src/app/field/[id]/page.tsx` and the workspace shell, global CSS and Tailwind theme, `src/components/shared/**`, `next.config.*`, `tsconfig.json`, `.claude/**`. Off-limits to everyone in this build: `src/app/api/**`, `src/lib/types.ts`, `src/lib/data.ts`, `src/lib/ranking.ts`, `pipeline/**`, `scripts/**`, `data/**`. Agents propose changes to lead-only files in their report.

### 8.3 Phase 1: build (the big fan-out)

- One agent per row, with the large pages split further: Compare into 3 (cards + ranking wiring; season bars polish; compare-two view), Field story into 2 (strip + summary; five finding cards), Map into 2 (layers + legends; scenarios + Compare hand-off), Plant into 2 (calendar; bucket + verdict), Welcome into 2 (search card + states; county map + nearby outlines). About 18 to 22 agents.
- Run builders with `isolation: 'worktree'`, each on its own branch from the foundation commit.
- Each builder follows sections 2 and 3 and its page spec exactly, builds against the current `data/`, adds no dependency without listing it, and returns a structured report: files changed, what works, open issues, proposed lead-only changes.
- Machine limits (2019 Intel MacBook Pro, 16 GB): builders may run `pnpm lint` and `pnpm typecheck` in their worktree but **never `pnpm build` or a dev server**. Only the lead and the Phase 2 verifiers run those, one at a time, at most two dev servers at once.

### 8.4 Phase 2: verify each page (adversarial, pipelined)

As each builder finishes, send its work straight to review without waiting for the others:
- 3 independent reviewers per page, each with a different lens: **spec and challenge requirements** (its "Done when", the five-part explanations, three or more strategies including the current one); **design and accessibility** (tokens only, contrast, words with colours, focus states, layout at 1280 and 1920 px); **truth and offline** (every number has a unit and source, nothing invented, works with the network off).
- A finding counts when at least 2 of 3 reviewers confirm it. Confirmed findings go back to the same builder for one fix round.

### 8.5 Phase 3: integrate (lead)

1. Merge branches into `main` one at a time: Welcome, Story, Compare, Rotation, Plant, Ask, Map, Data, Descent, Honduras.
2. After each merge: `pnpm lint && pnpm typecheck && pnpm build`. Resolve conflicts in favour of the spec; apply proposed lead-only changes.
3. Walk the full demo path in a browser at 1440x900 with the network off; screenshot every page.

### 8.6 Phase 4: judges and polish (second fan-out)

- In parallel: 5 judge agents, one per NASA criterion (Impact, Creativity, Validity, Relevance, Presentation), plus one for Bosch "Invented for Life" and one running `.claude/agents/evaluator.md`. Each scores 1 to 5 with evidence and lists its top 3 interface fixes.
- Fan out fix agents for confirmed fixes (worktrees, same ownership map), verify, merge, and finish with a final screenshot set at 1440x900 and 1920x1080.

### 8.7 Phase 5: make the design perfect (critique loop, until it passes)

Repeat until two rounds in a row produce no confirmed fixes:
1. Screenshot every page and key state (empty, loading, error, selected, scenario active) at 1440x900 and 1920x1080, network off.
2. Fan out design critics in parallel, one per lens, each looking at the screenshots and the code:
   - **Hierarchy and layout:** one clear focal point per screen, consistent grid and spacing scale, aligned edges and baselines, nothing cramped or floating, generous but purposeful white space.
   - **Typography:** the type scale is consistent, headings balanced, measures near 65 characters, figures tabular with units, no orphaned words in headlines.
   - **Colour and contrast:** tokens only, the earthy palette feels calm and warm, risk colours always paired with words, contrast passes everywhere.
   - **Data visuals:** season bars, crop strip, calendar, bucket and charts are exact, labelled, sourced and drawn to scale; legends match.
   - **Interaction and motion:** hover, focus, pressed, selected and disabled states on every control; re-rank and descent motion feel smooth; reduced motion respected.
   - **Words:** plain, specific, grower-facing; no jargon without "What does this mean?"; no "farmers"; buttons say what they do.
   - **First impression:** would a NASA judge and a Charlotte-area grower both understand the welcome page and the Compare screen within 10 seconds?
3. Keep only fixes that at least 2 critics confirm; fan out fixers (worktrees, ownership map), re-verify, merge.
4. Finish with a final screenshot set and a one-paragraph design rationale for the deck.

### 8.8 Design references (study these; borrow patterns, never copy code or assets)

- Ranking by goals, greyed-out poor fits, crop windows as bars: [PSA Cover Crop Species Selector](https://covercrop-selector.org/), [Midwest Cover Crops Council selector](https://midwestcovercrops.org/selector-tool/).
- Named risk levels with one-line definitions: [US Drought Monitor](https://droughtmonitor.unl.edu/), [Drought.gov North Carolina](https://www.drought.gov/states/north-carolina).
- Map layers, legends, timeline: [NASA Worldview](https://worldview.earthdata.nasa.gov/); named scenarios: [Climate Explorer](https://crt-climate-explorer.nemac.org/), [Probable Futures](https://probablefutures.org/maps/).
- Chart framing (sentence title, units, source footer): [Our World in Data](https://ourworldindata.org); satellite captions: [NASA Earth Observatory](https://science.nasa.gov/earth/earth-observatory/).
- Comparison patterns: [Apple compare](https://www.apple.com/iphone/compare/), [NN/g comparison tables](https://www.nngroup.com/articles/comparison-tables/), [Rewiring America calculator](https://homes.rewiringamerica.org/calculator), [FuelEconomy.gov compare](https://www.fueleconomy.gov/feg/findacar.shtml).
- Day tiles and sowing windows: [meteoblue sowing windows](https://www.meteoblue.com/en/weather/agriculture/sowing), [Weather Underground 10-day](https://www.wunderground.com/forecast/us/ia/ames).
- Honest uncertainty: [Predict](https://breast.predict.cam/), [Icon Array](https://www.iconarray.com/), [Google PAIR: explainability and trust](https://pair.withgoogle.com/chapter/explainability-trust/).
- Cited AI answers: [Perplexity](https://www.perplexity.ai/), [Consensus](https://consensus.app/).
- Plain language and expandable help: [GOV.UK question pages](https://design-system.service.gov.uk/patterns/question-pages/), [GOV.UK details](https://design-system.service.gov.uk/components/details/).
- Map craft and print feel: [USGS topoView](https://ngmdb.usgs.gov/topoview/viewer/), [swisstopo map](https://map.geo.admin.ch), [Felt](https://felt.com/), [The Old Farmer's Almanac](https://www.almanac.com).
- Globe motion (inspiration only, ours is light and earthy): Orbita (globe that moves on scroll with an attached data card) and Earth Jumping ("from orbit to the street" zoom) on [PrettySites](https://prettysites.io/).
- Avoid the generic white, Inter-font ag-SaaS look (Regrow, Indigo Ag, FBN).

### 8.9 Reporting

At the end of each phase, a few lines to the lead: what works, what still runs on mock data or mock routes, what is blocked and on whom, and agent count and cost so far. Never claim a page works without a build and a browser check behind it.
