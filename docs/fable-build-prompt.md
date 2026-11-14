# Build prompt: Exo Crop (desktop website)

Paste everything below the line into Claude Fable, running in Claude Code inside `~/exo-crop`.

---

You are the lead engineer and designer finishing **Exo Crop**, our entry for NASA Space Apps 2026 (Charlotte, NC local event), challenge **"Field Shift: Adapting Farms with NASA Data"**. The submission deadline is **Sunday Nov 15, 2026, 11:59 p.m. Eastern**. Build a polished, working **desktop website**, then help produce the deck and video. Work in this repo; read before you write.

## 0. What Exo Crop is

Exo Crop helps a grower choose a better crop rotation for one field. You find your field by address or USDA field ID. The site reads 25 years of NASA satellite data and USDA records for that field, tells its story in plain sentences, compares the current rotation with at least two alternatives ranked by what you care about, explains every recommendation with evidence and caveats, and gives the best days to plant the next crop. An assistant (Claude) explains anything in plain language, using only our numbers.

The challenge asks for exactly this: a decision-support tool that compares **at least three rotation strategies including the existing one**, and for each explains **why it was suggested, the evidence, the benefits, the information gaps, and the risks to check with local experts**, while highlighting **bare-field periods**, **vulnerable seasons**, and offering **maps, timelines and scenario sliders**, with science terms explained and uncertainty shown. Treat those as hard requirements.

**Main product and demo:** fields in the Charlotte area (Mecklenburg, Union, Cabarrus, Rowan, Iredell, Stanly counties, NC). **Extension:** one "where this goes next" page for maize farmers in Choluteca, Honduras.

**Judging targets:** NASA's five criteria (Impact, Creativity, Validity, Relevance, Presentation, each 1 to 5), the global awards Best Use of Data, Best Use of Science and Local Impact, and the local **Bosch "Invented for Life"** award (economical: benefits society, feasible, robust; ecological: conserves the environment; socially responsible: improves lives, safe to use).

## 1. Read first

- `.claude/CLAUDE.md` (project rules: pnpm only, ask before adding dependencies, offline demo from `data/`, source URL comment next to every NASA/USDA call, small commits) and `AGENTS.md` (this Next.js version differs from your training data: read `node_modules/next/dist/docs/` before writing Next code).
- `docs/spec.md` (product spec), `docs/prd-frontend.md` (screens and **data contracts, section 6**), `docs/api-setup.md`.
- `src/lib/types.ts`, `src/lib/data.ts`, `src/lib/ranking.ts`, `src/app/api/ask/route.ts`, `src/app/api/forecast/route.ts`.
- `pipeline/README.md` and `pipeline/` (Python data pipeline), `data/README.md` (mock data, same shapes as the real output).

## 2. Hard constraints

- **Desktop only.** Design for 1280 to 1920 px wide and for a projector at 1280x720. Minimum supported width 1200 px; below that, show a calm full-page note ("Exo Crop is built for a laptop or desktop screen") instead of a squeezed layout. No mobile layouts, no bottom tab bars.
- **Stack:** Next.js 16 App Router, TypeScript strict, Tailwind CSS 4, pnpm. No component library (no shadcn, no MUI). Server components by default; client components only where interaction needs them.
- **Offline demo:** every screen on the demo path must work with the network off, reading frozen JSON in `data/`. Live calls (geocoder, field lookup, forecast, Claude) are enhancements with a saved fallback; never block the demo on them.
- **Dependencies:** ask the lead before adding any. Expected requests, with a one-line reason each: a map renderer (MapLibre GL JS), a globe (globe.gl, or three.js directly), the Anthropic SDK is optional (the ask route already uses `fetch`). Prefer hand-built SVG for charts, strips, gauges and calendars; they are simple and keep the bundle small.
- **Secrets:** keys live in `.env.local` (`ANTHROPIC_API_KEY`, `EARTHDATA_*`, `NASS_API_KEY`). Server-side only; never in client code, a `NEXT_PUBLIC_` variable, logs, or commits.
- **Truth:** never invent a number, a quote, or a statistic. Every figure on screen shows its unit and its source (dataset and years). Where data is missing, say so plainly.
- **Advice, not orders:** the site suggests; the grower and their extension agent decide. Say this calmly in the footer and on every recommendation.
- **Quality gate before each commit:** `pnpm lint && pnpm typecheck && pnpm build` pass. Commit in small focused commits; push to `main` only when the build passes.

## 3. Visual design

Light, earthy, calm and credible: a working tool for growers that also reads as serious NASA science. Not a glossy dark dashboard, not a pastoral lifestyle brand.

**Palette (define as CSS custom properties / Tailwind theme tokens; use nothing else):**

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

Risk always reads low / medium / high as field-green / wheat / clay, **always with a word**, never colour alone. Check contrast: text 4.5:1 minimum on its background (use loam text on wheat and sage; white text only on field-green and clay where it passes).

**Crop colours (fixed everywhere: strips, season bars, legends, maps):** corn #E3C04A, soybean #7FA35B, wheat #C9A46A, double-crop soybean #5E8A49, sorghum #B5744A, hay/pasture #8DB07A, cover crops (rye, clover, vetch) #3F7D4E with a fine stripe, bare soil = oat with a diagonal hatch in line.

**Type:** Red Hat Display 600 for headings (tight tracking), Red Hat Text 400/500 for body (16 px minimum, line height 1.5), Red Hat Mono for figures with units (dates, mm, inches, acres, $/acre). Sentence case everywhere; no all-caps labels, no letter-spaced eyebrows. Load fonts from Google Fonts at build time via `next/font` so they are bundled for offline use.

**Icons:** thin line icons (1.5 to 1.8 px stroke, round caps), consistent 20 or 24 px grid, used beside text, never alone without a label, never emoji.

**Surfaces:** oat page, white paper cards with a 1 px line border and a soft long shadow, 12 to 16 px radius. Ruled lists (1 px loam rule over a list, line hairlines between rows) for evidence tables. One primary button style (field-green fill, white text, 48 px tall); secondary is white with a line border.

**Charts:** small, honest, labelled. Title as a sentence, units in the subtitle, source in a caption under the chart ("NASA GPM IMERG daily rainfall, 2000 to 2025, about 10 km cells"). Faint grid, labelled axes, an emphasised latest point.

**Motion:** subtle and purposeful. Rankings re-order with a 250 ms slide; the descent animation (section 5.2) is the only showpiece. Respect `prefers-reduced-motion` everywhere (no animation, instant states, static image for the globe).

**Words:** speak to the grower directly ("your field", "what you grow now", "what matters most to you"). Do not say "farmers" inside the app. Plain verbs on buttons ("Find fields near here", "See why", "Plan the planting"). Explain every science term in one sentence behind a "What does this mean?" toggle (glossary in `data/glossary.json`).

## 4. Information architecture (desktop)

```
/                      Welcome: find your field
/field/[id]            Field workspace (left rail + main panel)
   ?view=story         Field story            (default)
   ?view=compare       Compare rotations      (the core screen)
   ?view=plant         When to plant
   ?view=ask           Ask Exo Crop
   ?view=map           Map and what-ifs
/field/[id]/rotation/[strategyId]   One rotation, explained (full sheet)
/data                  Our data (the interactive globe lives here)
/honduras              Where it goes next
```

Field workspace layout: a fixed left rail (240 px) with the field's name, county, acres, a mini outline of the field, and the five views as large labelled nav items; a main panel (max content width about 1100 px) to the right; a slim header with the Exo Crop wordmark, "Change field", and "Our data". The descent animation plays once when a field is chosen from the welcome page, then lands on `?view=story`.

## 5. Pages, part by part

For each page: build it against the mock JSON first, then confirm it with real pipeline output when that exists. Each section ends with "Done when".

### 5.1 Welcome: find your field (`/`)

- Left column (about 45 %): wordmark; headline **"Choose a better rotation for your field."**; one line "25 years of NASA satellite data, read for one field."; the search card.
- Search card: two tabs, **Address** (default) and **Field ID**.
  - Address: a labelled text input ("Farm or field address"), a list of matches below it, a primary button **Find fields near here**, a secondary **Use my location** (browser geolocation, with a clear message if denied).
  - Field ID: a labelled input ("USDA field ID"), helper text "A 15-digit ID from USDA Crop Sequence Boundaries, for example 371825010377646", button **Open field**.
- Right column (about 55 %): a light map of the six Charlotte-area counties (bundled county outlines, soft shaded relief in sage and oat, no online tiles). After an address search, it zooms to the area and draws nearby field outlines; hovering one shows acres and last year's crop; clicking selects it and enables **Open this field**.
- Under the search card: "Or try an example field" with the three demo fields as cards (county, rotation in short form, acres).
- Footer: "Addresses matched with the US Census Geocoder. Field outlines from USDA NASS Crop Sequence Boundaries. Advice only: you make the call."
- No globe on this page.

Done when: an address returns matches; choosing one shows real nearby field outlines; a field ID opens that field; the example fields work offline; geocoder or field service failure shows a plain message and the example fields.

### 5.2 The descent (transition, after a field is chosen)

- A light, sunlit Earth (NASA Blue Marble texture, bundled; pale sky-to-cream background, soft atmosphere glow, no starfield), slowly turning, then one smooth camera move: orbit, to North Carolina, to the county, settling onto the field outline, which cross-fades into the Field Story page. Under 4 seconds.
- A small caption that changes with altitude: "NASA satellites have watched this field since 2000." then the field name and acres.
- A visible **Skip** button; Esc also skips. Plays once per session per field.
- Reduced motion or no WebGL: show one still image of the field from above with the caption for 1 second, then the page.

Done when: it runs smoothly on a 2019 Intel MacBook Pro (16 GB), skips cleanly, and never blocks navigation.

### 5.3 Field story (`?view=story`)

- Top: field name, county, acres, soil type ("Badin channery silty clay loam, 8 to 15 % slopes"), and a one-sentence summary.
- **Crop history strip:** one block per year (2008 to 2025 where available) in the fixed crop colours with the year under each, and above it the detected rotation in words ("Your rotation: corn, then wheat with double-crop soybeans"). Source: USDA Cropland Data Layer / CSB.
- **Five finding cards** in a 2-column grid, each with a plain headline, a small chart, a level (low / medium / high where it applies), a confidence tag when data is thin, a "What does this mean?" toggle and a source caption:
  1. **Bare months:** 12-month strip, crop cover vs bare (NASA MODIS NDVI).
  2. **Risky seasons:** dry spells (10+ days under 1 mm) and heat days by month, then and now (NASA GPM IMERG, NASA POWER).
  3. **Water trend:** rainfall and root-zone soil moisture since 2000 with the trend marked (IMERG, SMAP/NLDAS; GRACE-FO regional context when available).
  4. **Erosion risk:** slope, soil erodibility and heavy-rain days combined into one level (SRTM, SSURGO, IMERG).
  5. **Frost window:** median last spring and first fall frost on a calendar bar (POWER).
- A button at the end: **Compare rotations for this field**.

Done when: all five findings render from the field JSON with sources, explanations open, and missing data shows "Not enough data" with the reason.

### 5.4 Compare rotations (`?view=compare`, the core screen)

- Header: "What matters most to you?" with **priority chips** (multi-select, field-green when on): Save water, Build soil, Stop erosion, Add nitrogen, Feed livestock, Earn more. Next to them, **limits** as switches: I can irrigate, I have no-till equipment, I keep livestock, I can sell specialty crops. A "Reset" link.
- Body: **3 to 5 rotation cards** in a single column, wide (desktop), re-ranked live with `rankStrategies` from `src/lib/ranking.ts` whenever chips or limits change (animated re-order, 250 ms). The current rotation is always shown and labelled **What you grow now**; the top card is labelled **Best fit for you**; cards that conflict with a limit fade back with the reason ("Needs irrigation").
- Each card, laid out horizontally:
  - left: name in words, fit score out of 100, one "why" sentence;
  - middle: **two-year season bars** (24 months, crop colours, bare soil hatched) with month ticks: this is Exo Crop's signature visual, make it beautiful and exact;
  - right: labelled score bars in a fixed order (Water, Soil, Erosion, Nitrogen, Pests, Climate fit, Income), each with a word (Low / Fair / Good / Best), not only a bar;
  - actions: **See why** (opens 5.5), **Plan the planting** (opens 5.6 for this rotation's next crop), **Ask about this**.
- A "Compare two" toggle: pick two cards to see them side by side with only the differences highlighted.
- If a scenario from the map view is active, a sage banner at the top: "Showing a hotter, drier future: +2 °F, -10 % summer rain. Back to today."
- Income note under the cards: "Income uses USDA NASS prices received in North Carolina (5-year marketing-year average) times yield. It is gross revenue, not profit."

Done when: changing a chip visibly re-ranks with a reason; the current rotation never disappears; every number on a card traces to a source; scenario scores replace card scores when a scenario is active.

### 5.5 One rotation, explained (`/field/[id]/rotation/[strategyId]`)

- A white sheet, max width about 860 px, with the rotation name as the title and its two-year season bars under it.
- The five required sections, in order, each a clear heading:
  1. **Why we suggest it**: one or two sentences tied to the field story.
  2. **The evidence**: a ruled table, one row per fact, value with unit in mono, source in the last column (dataset and years).
  3. **What you gain**: benefits as short bullets (fewer bare months, nitrogen added, water use, income).
  4. **What we don't know**: the information gaps.
  5. **Check with your extension agent**: a clay-tinted box with the local risks.
- Actions: **Plan the planting**, **Ask about this**, **Back to compare**, and **Share with your extension agent** (copies a link to this page; no email sending).

Done when: every strategy in the data opens with all five sections filled, and the evidence table shows units and sources.

### 5.6 When to plant (`?view=plant`)

- Crop selector (defaults to the next crop in the top rotation).
- Headline verdict: **"Best day to sow wheat: Mon, Nov 23"**.
- **Best-day calendar:** 14 day tiles in a row (date, weekday, risk word, risk colour), the best day outlined; click a tile to see its reasons (2 to 3 bullets) beside the calendar.
- **Soil water bucket:** a vertical gauge of root-zone water (sky), a dashed "enough to plant" line, a striped segment for forecast rain, and a plain verdict ("Wait for Sunday's rain" / "Ready to plant"). Bucket size comes from SSURGO water-holding capacity.
- "How sure are we?" expands to: the model, the baseline, "in X of the past Y years" wording, and the forecast source (Open-Meteo, live when online, saved snapshot offline).

Done when: the calendar, bucket and verdict render from `planting` in the field JSON, the live forecast updates them when online, and offline uses the saved snapshot.

### 5.7 Ask Exo Crop (`?view=ask`)

- A two-column layout: suggested questions on the left (from the field, e.g. "Why is clover ranked first?", "Has my field gotten drier since 2010?", "What is NDVI?", "What if I can't irrigate?"), the conversation on the right.
- Answers on white cards, labelled **"AI-written from NASA data"**, with numbered source chips; a typing indicator; clear errors.
- Calls `POST /api/ask` (already built: Claude Sonnet 5.5, server-side key, refusal fallback, saved answers offline). Do not change its guardrails: answers use only our numbers, stay under about 80 words, suggest rather than instruct, and point to the extension agent for risky calls.
- Offline: suggested questions answer from saved answers; free typing shows "Live answers need internet. Try a suggested question."

Done when: suggested questions answer offline; a typed question answers live with sources when online.

### 5.8 Map and what-ifs (`?view=map`)

- A large map of the field and its surroundings (bundled outlines; no online tiles) with a layer switcher: **Water stress**, **Erosion risk**, **Frost-prone**, **Bare months**. Each layer has a legend with labelled ends and its source.
- A year slider (2000 to 2025) for layers that change over time.
- **Named scenarios** (not a continuous dial): Today, +1 °F summers, +2 °F summers, Drier summers (-10 %), Hotter and drier (+2 °F, -20 %). Choosing one updates the map and carries into Compare (scores come from `data/scenarios.json`).
- Clicking a spot on the map opens that location's field story when it is one of our fields.

Done when: all four layers draw offline from `data/maps/*.json`, the scenario switch changes Compare scores, and legends name sources.

### 5.9 Our data (`/data`)

- The interactive light globe (same look as the descent), draggable, with the six NASA datasets listed beside it: SMAP, GPM IMERG, MODIS/VIIRS, ECOSTRESS, GRACE-FO, SRTM, NASA POWER. For each: what it measures in one sentence, resolution, years, and how Exo Crop uses it. Then the USDA sources (Cropland Data Layer, Crop Sequence Boundaries, SSURGO, NASS QuickStats) and Open-Meteo.
- A short "How the planting model works" section: the look-alike-seasons baseline and the neural network, how they were tested on years they never saw, and the honest skill result.

Done when: every dataset the site uses is listed with what, where, when and why.

### 5.10 Where it goes next: Honduras (`/honduras`)

- One page in the same design: the Choluteca story in three findings, three strategies (maize alone; maize with velvet bean cover crop; sorghum) with the same five-part explanations, using NASA data plus FAO GAEZ crop suitability.
- A sky-tinted banner: "Coarser estimate: no field-level crop history here."

Done when: it renders from `data/fields/choluteca.json` and is linked from the field workspace footer and from `/data`.

## 6. Backend work to finish

The pipeline and routes exist; finish these:

1. **Field lookup (USDA Crop Sequence Boundaries, public domain, no key):**
   `https://pdi.scinet.usda.gov/hosting/rest/services/Hosted/Crop_Sequence_Boundaries_2025/FeatureServer/0/query`
   - Point: `?geometry=<lon>,<lat>&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=*&outSR=4326&f=geojson`
   - Nearby: same with `geometryType=esriGeometryEnvelope` and a small bounding box (max 2000 records).
   - By ID: `?where=csbid='<id>'&outFields=*&outSR=4326&f=geojson`
   - Returns the outline, `csbid` (15-digit string), `csbacres`, `cnty`, and `cdl2018` to `cdl2025` crop codes. Responses take 0.3 to 5 s: show loading states.
   - Add `GET /api/field?lat=&lon=` and `GET /api/field?id=` and `GET /api/fields?bbox=` route handlers; validate inputs; cache; fall back to `data/` for the demo fields.
2. **Address search (US Census Geocoder, free, no key):** `https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?address=<text>&benchmark=Public_AR_Current&format=json`. Add `GET /api/geocode?q=` with input validation, a 1-request-at-a-time debounce on the client, and the US-only scope stated in the UI.
3. **Pipeline run on real data** (Python, in `.venv`, after the lead approves `numpy`, `scikit-learn`, `joblib`): `python -m pipeline.build --skip-missing-credentials` for the three Charlotte fields and Choluteca, replacing the mock files in `data/`. Known state as of Nov 14:
   - Working live: USDA CDL and CSB, SSURGO, NASS yields and prices, NASA POWER, Open-Meteo, CoCoRaHS, FAO GAEZ; MODIS works but is slow (cache it).
   - Blocked: IMERG, NLDAS/GLDAS (Giovanni) and SMAP/ECOSTRESS/SRTM (AppEEARS) need a correct `EARTHDATA_PASSWORD`; ask the lead to fix it if still failing.
   - GRACE-FO: NASA's current granule lacks the remote-read index; use the netCDF fallback if the lead approves `xarray` + `netCDF4`, otherwise mark the water-storage context unavailable.
   - FAO GAEZ: maize, beans and velvet bean returned identical suitability values: investigate before showing Honduras numbers.
   - Market score now comes from NASS prices (revenue per acre); AMS was removed.
4. **Freeze for the demo:** after a good run, commit the field JSON, a forecast snapshot, map layers and saved Ask answers so the whole demo path works offline.

## 7. The optimized pitch (use it in copy, deck and video)

- **Hook:** "Same field. Same rotation. Different climate." **Close:** "From orbit to the furrow."
- **The gap we fill:** no existing tool shows two years of crop cover versus bare soil for one real field, ranked by the grower's own priorities, with NASA evidence behind every number.
- **Invented for Life (Bosch):** economical (keep income visible, avoid failed plantings), ecological (fewer bare months, less erosion, less water and fertilizer), socially responsible (plain language, advice only, safe).
- **Science honesty:** look-alike-seasons baseline vs neural network, tested on held-out years, skill shown even if modest; gross revenue is not profit; satellites see kilometres, not your fence line.

## 8. Deliverables after the site

- **7-slide deck** (local judging): 1 hook and title; 2 the problem on a real Charlotte-area field; 3 how it works (NASA + USDA data, priorities, rotation comparison); 4 the site: field story and compare (screenshots); 5 the science: evidence, model test, uncertainty; 6 Invented for Life impact; 7 data used, Honduras extension, references.
- **30-second video** (global judging): 0 to 5 s globe descent onto a field; 5 to 20 s change priorities and watch rotations re-rank; 20 to 27 s the planting calendar and soil bucket; 27 to 30 s "Exo Crop. From orbit to the furrow."
- Screenshots at 1440x900 for the deck; a screen recording at 1920x1080 for the video.

## 9. How to work: run it as a large agent swarm

**I am explicitly asking you to use multi-agent orchestration for this build: use a workflow and fan out a large swarm of agents (about 15 to 25 per phase, more if the work splits cleanly).** The deadline is tight and the pages are independent, so parallel agents are the point. You are the lead: you plan, split, merge, and hold the quality bar. Agents build; you integrate.

### 9.1 Phase 0: lead only (you, before any fan-out)

1. Read the section 1 files.
2. Write the **shared foundation yourself**, so every agent builds on the same base:
   - design tokens (section 3) in the global stylesheet and Tailwind theme;
   - the app shell: root layout, header, field workspace layout with the left rail, the desktop-only width gate, fonts via `next/font`;
   - shared components every page needs: Button, Card, SourceCaption, WhatDoesThisMean (glossary toggle), RiskLevel (word + colour), CropSwatch / crop colour map, SeasonBars (the 24-month bars), LoadingState, EmptyState, ErrorState;
   - route stubs for every page in section 4 that render "Coming soon" from mock data.
3. Ask the lead to approve the dependency list (map renderer, globe) in one message. Do not wait for it to start Phase 1; agents that need a dependency build their non-dependent parts first.
4. Commit the foundation, then write the **ownership map** below into the workflow script so each agent knows exactly which files it owns.

### 9.2 Ownership map (one owner per file; nobody edits another agent's files)

| Agent group | Owns |
|---|---|
| Welcome (5.1) | `src/app/page.tsx`, `src/components/welcome/**` |
| Descent + globe (5.2, 5.9 globe) | `src/components/globe/**`, `public/earth/**` |
| Field story (5.3) | `src/app/field/[id]/story/**` or the story view component, `src/components/story/**` |
| Compare (5.4) | `src/components/compare/**` |
| Rotation sheet (5.5) | `src/app/field/[id]/rotation/**`, `src/components/rotation/**` |
| Plant (5.6) | `src/components/plant/**` |
| Ask (5.7) | `src/components/ask/**` (the `/api/ask` route is already built: do not rewrite it) |
| Map + scenarios (5.8) | `src/components/map/**`, `public/geo/**` |
| Our data (5.9 page) | `src/app/data/**`, `src/components/data-page/**` |
| Honduras (5.10) | `src/app/honduras/**` |
| Field + geocode APIs (6.1, 6.2) | `src/app/api/field/**`, `src/app/api/fields/**`, `src/app/api/geocode/**`, `src/lib/geo/**` |
| Pipeline fixes (6.3: GAEZ bug, GRACE fallback, caching) | `pipeline/**` |
| Freeze + data QA (6.4) | `data/**`, `scripts/**` |
| Deck + video assets (section 8) | `deliverables/**` |

Lead-only files (agents propose changes in their report, the lead applies them): `package.json`, `pnpm-lock.yaml`, `src/app/layout.tsx`, global CSS / Tailwind theme, `src/lib/types.ts`, `src/lib/ranking.ts`, `.claude/**`, `next.config.*`, `tsconfig.json`.

### 9.3 Phase 1: build (the big fan-out)

- One agent per row of the ownership map. Split the large pages further: Compare into 3 agents (cards + ranking wiring, season bars polish, compare-two view), Field story into 2 (strip + summary, five finding cards), Map into 2 (layers + legends, scenarios + Compare hand-off), Plant into 2 (calendar, bucket + verdict). That is about 18 to 22 agents.
- Run each builder with `isolation: 'worktree'` so parallel edits never collide; each works on its own branch from the foundation commit.
- Each builder: builds against mock JSON first, follows sections 2, 3 and its page spec exactly, writes no secrets, adds no dependency without listing it, and returns a structured report: files changed, what works, screenshots taken, open issues, proposed changes to lead-only files.
- Machine limits (2019 Intel MacBook Pro, 16 GB): builders may run `pnpm lint` and `pnpm typecheck` in their worktree, but **never `pnpm build` or a dev server**. Only the lead and the verifiers in Phase 2 run those, one at a time, and at most two dev servers at once.

### 9.4 Phase 2: verify each page (adversarial, in a pipeline)

As each builder finishes, pipeline its work straight into verification without waiting for the others:
- 3 independent reviewers per page, each with a different lens: **spec + challenge requirements** (does it meet its "Done when" and the five-part explanation rules?), **design + accessibility** (tokens only, contrast, words with colours, focus states, desktop layout at 1280 and 1920), **truth + offline** (every number has a unit and source, nothing invented, works with the network off).
- A finding counts only if at least 2 of 3 reviewers confirm it. Confirmed findings go back to the same builder for one fix round.

### 9.5 Phase 3: integrate (lead)

1. Merge worktree branches into `main` one at a time, in the build order: Welcome, Story, Compare, Rotation, Plant, Ask, APIs, Map, Data, Descent, Honduras, pipeline, data.
2. After each merge: `pnpm lint && pnpm typecheck && pnpm build`. Fix conflicts in favour of the spec. Apply proposed lead-only changes.
3. Run the full demo path in a browser at 1440x900 with the network off; screenshot each page.

### 9.6 Phase 4: judge's review and polish (second fan-out)

- Run 5 judge agents in parallel, one per NASA criterion (Impact, Creativity, Validity, Relevance, Presentation), plus one for Bosch "Invented for Life" and one using `.claude/agents/evaluator.md`. Each scores 1 to 5 with evidence and lists the top 3 fixes.
- Fan out fix agents for confirmed fixes (worktree isolation, same ownership map), verify, merge.
- Then fan out the deliverables: deck slides, video shot list and captions, screenshots, README.

### 9.7 Reporting

Report to the lead at the end of each phase in a few lines: what works, what is mock vs real data, what is blocked and on whom, and agent count and cost so far. Never claim a page works without a build and a browser check behind it.
