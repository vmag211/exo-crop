# data/

Frozen JSON for the offline demo. The frontend reads these files (see `src/lib/data.ts` and
`src/lib/content.ts`); shapes are fixed by `docs/prd-frontend.md` section 6 and mirrored in
`src/lib/types.ts`. Any other place on Earth is analysed on demand on the server and never lands in this
folder (see "Live fields" below).

## Mock status

A file here is one of three kinds. **Read `_meta` to tell which; never trust a file by its name.**

| Kind | `_meta` | Made by | What it is |
|---|---|---|---|
| Mock | `mock: true` | `scripts/mock/make_mock_data.py` | Plausible placeholder numbers, not measurements. Dataset names and URLs in `Source` objects are real, but the values attributed to them are not. |
| Frozen analysis | `frozen: true`, `mock: false` | `scripts/freeze-fields.mjs` | A real analysis of public data (NASA POWER, Copernicus DEM via Open-Meteo, USDA SSURGO, USDA CDL and CSB where they exist), saved so the demo runs offline. Made by the app's own analysis code, so it is **not hand-checked**: the only checks are the script's shape checks (5 findings, 3 or more strategies with exactly one current, 14 planting days, a valid id). |
| Live | `live: true` | the server, on demand | The same analysis as a frozen field, for any point on Earth. Never written to this folder. |

What is what in the repository today:

- **Still mock**: the three Charlotte files `fields/union-corn.json`, `fields/rowan-soy.json`,
  `fields/iredell-wheat.json`, and `fields/choluteca.json`. They stay mock until the lead reruns the freeze
  script over them with `--overwrite` (command below). Also mock: `glossary.json` (hand-written plain-language
  text, not data), `maps/*.json` (a made-up 132-cell grid over the Charlotte area), and the `scenarios.json`
  entries for the four mock fields.
- **Frozen**: every other `fields/<id>.json` that `scripts/freeze-fields.mjs` has written (they carry
  `_meta.frozen: true`), their `scenarios.json` entries, and their `forecast/<id>.json` snapshots. Until the
  lead has run the script, none exists. After the run, record the date and any ids that came back incomplete or
  failed here.
- A frozen field's numbers are as of `_meta.frozenAt`. Its `planting.days` start on the analysis day and its
  forecast snapshot is the 16 days from that day, so both age. `_meta.locationEvidence` records the soil map
  unit and county that were checked for the point when `scripts/locations.json` was made; it is not a field survey.

How the mock files are marked:

- Object files carry a top-level `"_meta": {"mock": true, "note": "..."}`.
- `glossary.json` and `scenarios.json` are plain records in the contract (`Glossary`, `Scenarios`), so they
  carry no `_meta` (it would break `Record<string, ...>`). This README is their marker. Scenario keys are
  `t+<°C summer warming>_r<±% rainfall change>`, all 9 combinations.
- `fields/index.json` is an array by contract, so it has no `_meta`. Its entries point at field files whose own
  `_meta` says whether they are mock or frozen.

**Do not run `scripts/mock/make_mock_data.py` again once frozen files exist.** It rewrites `fields/index.json`,
`scenarios.json`, `glossary.json`, `maps/*.json` and the four mock field files wholesale, so it would drop the
frozen fields from the index and from `scenarios.json` and put the mock numbers back.

## Freezing the demo fields

`scripts/locations.json` lists 43 checked points (id, name, point, region, country, admin, county, whether the field
goes on the welcome page, the evidence for the point and, for US points, `currentCrop`). The lead turns them
into frozen fields with `scripts/freeze-fields.mjs`, a plain Node script with no dependencies. It asks the
site's own analysis route, so a dev server has to be running (one dev server at a time on this machine).

How the points were checked (the evidence string of each location says what was found):

- **United States (24 points).** Every point was queried at the USDA CropScape point service
  (`https://nassgeodata.gmu.edu/axis2/services/CDLService/GetCDLValue?year=&x=&y=`, EPSG:5070 metres) for 2024,
  2023 and 2022. A point that was not an annual crop in 2024 (forest, grass, developed, or a vineyard) was moved to the
  nearest point that is one, with cropland in the two earlier years and in most of the 3 x 3 pixels around it. The
  moves are written in the evidence. A crop is named in a field's `name` only when CropScape confirms it for 2024;
  otherwise the name is `<County> field`. `currentCrop` is the 2024 class. Coordinates are rounded to 3 decimals
  because that is the point the live analysis (and `liveFieldId`) works on.
  `mecklenburg-field` was removed: a 2.5 km grid over Mecklenburg County, NC found no cropland there.
- **China (8 points).** There is no field-level crop record for China in this app, so every China field uses its
  region's assumed rotation (stated as an assumption on the cards). Cropland was checked with the Esri / Impact
  Observatory Sentinel-2 10 m Land Use/Land Cover time series
  (`https://ic.imagery1.arcgis.com/arcgis/rest/services/Sentinel2_10m_LandCover/ImageServer/identify`): class Crops at
  the point in every year 2017-2025 and about 100 m north, south, east and west of it in 2025; a point that failed was
  moved to the nearest passing point on a 0.003-degree grid (the moves are in the evidence). Place names come from
  OpenStreetMap Nominatim and the app's own geocoder, elevation from Open-Meteo. The first freeze (2026-11-15) ran
  while the ORNL DAAC MODIS service was down, so their bare-month findings use the crop calendar, not satellite
  greenness; rerun with `--overwrite` once it is back.
- **Central America (the Dry Corridor points).** There is no field-level crop map for these countries, so cropland is
  not verified. `esteli-ni`, `leon-ni`, `el-paraiso-hn` and `jutiapa-gt` were checked against the town centre that
  OpenStreetMap Nominatim gives (at least 5 km away) and Copernicus DEM elevation from Open-Meteo (under 1,000 m);
  `leon-ni` was moved because it was 4.5 km from the town centre.

```sh
pnpm dev -p 3100                                   # in a second terminal; needs internet for the public data services

node scripts/freeze-fields.mjs --dry-run           # prints the plan (fetch / overwrite / skip per id); calls and writes nothing
node scripts/freeze-fields.mjs                     # fetches every location that has no file yet (31 of 35 today)

# replace the three Charlotte mocks and Choluteca with real analyses:
node scripts/freeze-fields.mjs --overwrite union-corn,rowan-soy,iredell-wheat,choluteca

# redo some ids (a rerun after "incomplete" or "failed"):
node scripts/freeze-fields.mjs --only story-corn,york-corn --overwrite story-corn,york-corn
```

Then check the diff, run `pnpm lint && pnpm typecheck && pnpm build`, and commit `data/` (small commits, only
the paths you changed).

| Option | Meaning |
|---|---|
| `--base <url>` | The dev server (default `http://localhost:3100`). |
| `--only <id,id>` | Only these ids from `scripts/locations.json`. |
| `--overwrite <id,id>` or `all` | Replace an existing `fields/<id>.json`. Without it a location whose file exists is skipped, so the mock files are kept. |
| `--out <dir>` | Data directory to write (default `data/`). |
| `--dry-run` | Print the plan; write nothing. |
| `--fixture <file>` | No network: copy one field JSON to every selected location, with empty scenarios. For tests only: it refuses to write the real `data/`, and the copies keep `_meta.mock: true` and get `_meta.fixture`. |

What it does, per location:

1. Calls `GET /api/field-analysis?lat=&lon=&name=` (at most 2 in flight, 1.2 s between request starts because
   Nominatim allows 1 request per second, 90 s timeout, one retry after a 5xx, a timeout or a dropped
   connection). `404 not_land` and `400` are recorded as **failed**. If the server cannot be reached the run stops
   and the rest are listed as failed.
2. A response with the header `x-exo-incomplete: 1` means NASA POWER was missing. It is **not written**, it is
   listed as **incomplete**, and the end of the run prints the command to rerun it. Wait a minute and rerun.
3. Rewrites the field: `id`, `name`, `county`, `lat`, `lon` come from `scripts/locations.json`, everything else is
   kept exactly as returned, and `_meta` gets `live: false`, `frozen: true`, `frozenAt` (the analysis's
   `fetchedAt`), `mock: false`, `region`, `country`, `countryCode`, `admin`, `liveId` (the original live id),
   `locationEvidence` and `locationEvidenceUrl`. One exception to "name comes from locations.json": when the
   analysis read a real crop record (`_meta.cropHistoryAssumed` is not true), its rotation names a crop, and the
   location's name carries a different single crop word (corn, soybean, wheat, cotton, rice, sorghum, maize), that
   word is replaced by the analysed one, the run summary says so, and `_meta.nameAdjusted` records `{ from, to }`
   (the index uses the same name). The county is never changed.
4. Validates it (5 findings, 3 or more strategies with exactly one `isCurrent`, 14 planting days, an id matching
   `^[a-z0-9][a-z0-9-]{0,63}$`, a rotation label). A field that fails is not written.
5. Writes `fields/<id>.json` (2-space JSON, trailing newline, via a `.tmp` file and a rename), merges the field's
   scenario grid into `scenarios.json` (other fields' entries are kept, key order is stable) and saves
   `forecast/<id>.json` when the forecast came back live. A scenario grid that does not match the field's
   strategies is skipped and noted instead of being merged; a missing forecast is a note, not a failure.
6. Rebuilds `fields/index.json`: the existing entries for ids that are not in `scripts/locations.json` (kept
   as they are), then every location with `index: true` whose field file exists, in `locations.json` order.
   `choluteca` has `index: false`, so it stays out and `/honduras` loads its file directly.

At the end it prints a table (id, status `written` / `skipped` / `failed` / `incomplete`, seconds,
`sourcesUnavailable`, notes) and exits with code 1 if anything **failed**. Incomplete ids do not change the exit
code; read the "RERUN NEEDED" block.

Test it without the network, against a scratch copy of `data/`:

```sh
SCRATCH=$(mktemp -d) && cp -R data "$SCRATCH/data"
node scripts/freeze-fields.mjs --fixture data/fields/union-corn.json --out "$SCRATCH/data" --only story-corn,choluteca --overwrite all
```

## Files

| File | Contract type | Contents |
|---|---|---|
| `fields/index.json` | `FieldIndex` | The fields offered on the welcome page: the three Charlotte demo fields (`union-corn`, `rowan-soy`, `iredell-wheat`) plus every frozen location with `index: true`. `choluteca` is deliberately left out; `/honduras` loads `fields/choluteca.json` directly. Optional keys, see below. |
| `fields/<id>.json` | `Field` | One field. The mock ones: `union-corn` (Union County, corn → soybean, 4 strategies, plant: wheat), `rowan-soy` (Rowan County, soybean → corn → wheat / double-crop soybean, 3 strategies, plant: wheat), `iredell-wheat` (Iredell County, hay 2015–2016, then wheat / double-crop soybean → corn, 4 strategies, plant: cereal rye), `choluteca` (Honduras extension, metric; maize alone · maize + velvet bean · sorghum; `_meta.coarse: true` and `_meta.cropHistoryNote` because CDL does not cover Honduras, so maize every year is assumed). Every other file is a frozen analysis. |
| `forecast/<id>.json` | forecast snapshot | The 16-day Open-Meteo forecast saved by the freeze script, used by `/api/forecast` when the live call fails. Frozen fields only; the four mock fields have none. See below. |
| `glossary.json` | `Glossary` | 10 terms: evapotranspiration, ndvi, soil-moisture-anomaly, frost-risk, water-balance, cover-crop, nitrogen-fixing, root-zone, dry-spell, rotation. |
| `maps/water-stress.json` `maps/erosion.json` `maps/frost.json` `maps/bare-months.json` | `MapLayer` | Mock. 132-cell grid (0.1°, lat 34.85–35.95, lon −81.05 to −80.05) over Mecklenburg, Union, Cabarrus, Rowan, Iredell and Stanly. `values[i]` matches `years[i]` (2015–2025). Extra keys: `title`, `unit`. They cover the Charlotte area only. |
| `scenarios.json` | `Scenarios` | Keys `t+<T>_r<±R>` for T in 0, 1, 2 (°C summer warming) and R in +0, −10, −20 (% rainfall): `t+0_r+0` … `t+2_r-20`. Each maps fieldId → strategyId → scores. For the mock fields `t+0_r+0` equals the base scores in the field files. For frozen fields the grid is what the analysis route returned, stored as is (the script notes a difference from the field's own scores). |

## Field ids

- **Frozen fields** use slugs such as `union-corn` or `story-corn`: `^[a-z0-9][a-z0-9-]{0,63}$`. They are read
  from `fields/<id>.json`.
- **Live fields** use an id made from the point, to 3 decimals (about 100 m): `p-<lat × 1000>-<lon × 1000>`,
  with `n` in front of a negative number. `p-34980-n80470` is 34.980, −80.470. The helpers are in
  `src/lib/fieldId.ts`: `liveFieldId(lat, lon)`, `parseLiveFieldId(id)`, `isLiveFieldId(id)`.
- A frozen field remembers the live id of its point in `_meta.liveId`.

## Regions

`_meta.region` (and the index key `region`) tells which planting calendar and rotation catalogue a field uses.
The keys the frozen locations use:

| Key | Where | Locations |
|---|---|---|
| `piedmont` | North Carolina Piedmont | 6 |
| `cornbelt` | Iowa, Illinois, Nebraska, Minnesota | 7 |
| `plains` | Kansas, Oklahoma | 4 |
| `delta` | Mississippi Delta (Arkansas, Mississippi) | 4 |
| `california` | Central Valley | 2 |
| `southeast` | Georgia | 2 |
| `choluteca` | The Choluteca sample field in Honduras | 1 (`choluteca`, not in the index) |
| `dry-corridor` | Central American Dry Corridor: Honduras, Guatemala, El Salvador, Nicaragua | 10 |
| `north-china-plain` | North China Plain (Hebei, Shandong, Henan): winter wheat then summer maize | 3 |
| `northeast-china` | Northeast China (Jilin, Heilongjiang): one summer crop, maize or soybean | 2 |
| `loess-plateau` | Loess Plateau (Shaanxi): dryland winter wheat with a summer fallow | 1 |
| `yangtze` | Lower Yangtze (Jiangsu): rice then winter wheat | 2 |

Live fields can also get `temperate` or `tropical` for places outside these. `src/lib/regions.ts` is the
authority for the full list and for how a point is assigned a region; `src/components/shared/seasons.ts` holds
the typical planting windows per region (rounded, hand-set values, shown as "typical", never as measurements).

## Index keys

`fields/index.json` items always have `id`, `name`, `county`, `lat`, `lon`, `rotationLabel`. The freeze script adds
these **optional** keys after them, so readers must treat each as optional:

| Key | Meaning |
|---|---|
| `acres` | Field size in acres, when the field file has it. |
| `region` | A region key from the table above. |
| `country` | Country name, e.g. `United States`, `Honduras`. |
| `admin` | State or department, e.g. `Iowa`, `Choluteca`. |
| `currentCrop` | The crop on the field now: `currentCrop` from `scripts/locations.json` when it has one (every US point: its 2024 CropScape class), else the last `cropHistory` crop. |

## `_meta` keys

All optional. The type is `FieldMeta` in `src/lib/content.ts`.

| Key | Type | Meaning |
|---|---|---|
| `mock` | boolean | `true` on placeholder files; `false` on frozen ones. |
| `note` | string | The mock note. |
| `coarse` | boolean | Coarse, regional-scale data (the Choluteca mock). |
| `live` | boolean | `true` for an on-demand analysis, `false` once frozen. |
| `frozen` | boolean | `true` for a file written by `freeze-fields.mjs`. |
| `fetchedAt` | ISO time | When the live analysis was made. |
| `frozenAt` | ISO time | When a live analysis was frozen. The freeze script sets it to the analysis's `fetchedAt`. |
| `liveId` | string | The live field id (`p-…`) of the point the frozen field was analysed at. |
| `region` | string | Region key (table above). |
| `country` | string | Country name. |
| `countryCode` | string | ISO 3166-1 alpha-2, upper case (`US`, `HN`). |
| `admin` | string | State, department or province. |
| `sourcesUnavailable` | string[] | Dataset names of the services that had nothing for this place. Empty or missing means every service answered. The pages say "Not enough data" for what is missing; nothing is filled in. |
| `cropHistoryAssumed` | boolean | `true` when `cropHistory` is the region's typical rotation, not a record of this field (no USDA CDL where the point is, e.g. outside the US). |
| `cropHistoryNote` | string | The plain-words reason shown with an assumed crop history. |
| `bareMonthsBasis` | `"satellite"` or `"crop-calendar"` | Where the bare-months chart comes from: satellite greenness, or the usual crop calendar. |
| `seasonShiftMonths` | number | Months the region's crop calendar is moved later in the year (southern hemisphere, other rainy seasons). `0` is the region's own calendar. |
| `units` | `"us"` or `"metric"` | US fields read in inches, °F and pounds; the rest in mm and °C. |
| `csbid` | string | USDA Crop Sequence Boundaries id of the field polygon, when the point sits in one. |
| `outline` | GeoJSON `Polygon` | That field polygon, `[lon, lat]` pairs. |
| `locationEvidence` | string | Frozen fields: what was checked for the point (CropScape class names for 2024, 2023 and 2022 in the US; Nominatim place and Copernicus DEM elevation in Central America; SSURGO map unit, farmland class and county), from `scripts/locations.json`. |
| `locationEvidenceUrl` | string | Frozen fields: the service that evidence came from. |
| `nameAdjusted` | `{ from, to }` | Frozen fields: the crop word in the name was corrected to the analysed crop (see the freeze script). |
| `fixture` | string | Only in `--fixture` test output: the file that was copied. |

**CSB boundaries exist only for Minnesota here.** The NASS Crop Sequence Boundaries layer the analysis reads is
the ArcGIS Online copy, which returned polygons for Minnesota points only. So `csbid` and `outline` can appear only on Minnesota fields (`renville-corn`, `blue-earth-corn`); everywhere else
there is no field boundary, and crop history comes from the USDA Cropland Data Layer where it covers the point.

## Forecast snapshots (`forecast/<id>.json`)

The plain form that `readSnapshot` in `src/app/api/forecast/route.ts` accepts. `mode` is always `"snapshot"`; the
route reports it as `snapshot` whenever it falls back to this file.

```json
{
  "fieldId": "story-corn",
  "liveId": "p-42031-n93452",
  "mode": "snapshot",
  "fetchedAt": "2026-11-15T01:00:00.000Z",
  "source": { "dataset": "Open-Meteo 16-day forecast", "provider": "Open-Meteo", "url": "https://open-meteo.com/en/docs" },
  "lat": 42.03, "lon": -93.45, "timezone": "America/Chicago",
  "dates": ["2026-11-15", "…"],
  "vars": { "precipitation_sum": [0, 1.2, "…"], "temperature_2m_max": ["…"] },
  "units": { "precipitation_sum": "mm", "temperature_2m_max": "°C" }
}
```

`vars` holds Open-Meteo's daily variables (`precipitation_sum`, `precipitation_probability_max`,
`temperature_2m_max`, `temperature_2m_min`, `et0_fao_evapotranspiration`, `vapour_pressure_deficit_max`), each as
long as `dates`, with `null` where Open-Meteo had no value.

## Field file details

- `cropHistory`: one entry per year (2015–2025 in the mock files). Crop keys seen: `corn`, `soybean`,
  `wheat/soybean` (wheat then double-crop soybean in the same year), `hay`, `maize`. Frozen fields use the
  crop names the analysis reads from USDA CDL; with `_meta.cropHistoryAssumed` they are the region's typical
  rotation instead.
- `rotation.sequence` and `strategies[].sequence` use lowercase crop names (`corn`, `soybean`, `wheat`,
  `crimson clover`, `cereal rye`, `grain sorghum`, `hay`, `corn silage`, `triticale`, `maize`, `velvet bean`,
  `sorghum`, and more for other regions).
- `strategies`: exactly one has `isCurrent: true`. Scores are 0–100, higher is better (for `water`, higher means
  less water need / better fit to the field's water).
- `planting.days`: 14 days from the analysis day (2026-11-15 in the mock files). `risk` is the 0–1 chance of a
  damaging dry spell; `level` is low (< 0.33), medium (< 0.6) or high. `bestDate` is the lowest-risk day.
  `bucket` values: percentages 0–100, `forecastMm` and `capacityMm` in mm (convert to inches in the UI).
- `savedAnswers`: 3–4 per field, each under 80 words. The "Why is X ranked first?" answers assume
  `DEFAULT_PRIORITIES` in `src/lib/ranking.ts`.

### `findings[].chart.data` shapes (contract says `unknown`; these are the conventions)

| `kind` (finding) | `data` |
|---|---|
| `months` (bare-months) | `{ months: string[12], cover: ("bare" \| "partial" \| "crop")[12], ndvi: (number \| null)[12] \| null, bareCount: number }`. `ndvi` is the monthly satellite greenness index (0–1). It is **`null` when `_meta.bareMonthsBasis` is `"crop-calendar"`**: there was no satellite series, `cover` was modelled from the usual crop calendar, and a chart must not draw a greenness line. Readers should also cope with `null` entries inside the array. |
| `monthlyBars` (risky-seasons) | `{ months: string[12], unit: "% of years", series: { key, label, values: number[12] }[] }` with keys `drySpellEarly`, `drySpellRecent`, `heatWave` |
| `line` (water-trend) | `{ metric, unit, points: { year, value }[], trend: { direction: "up" \| "down" \| "flat", perDecade } }`, years 2000–2025 |
| `level` (erosion) | `{ level: "low" \| "medium" \| "high", reasons: { label, value }[] }` |
| `dateRange` (frost) | `{ lastSpringFrost: { median, early, late } \| null, firstFallFrost: same \| null, frostFreeDays, thresholdF: 32, note? }`, dates as `"MM-DD"`. Places with no frost (Choluteca, for one) have `null` dates. |
