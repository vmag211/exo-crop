# Exo Crop data pipeline

Python code that turns NASA, USDA and Open-Meteo data into the frozen JSON in `data/` that the
Next.js app reads offline. The JSON shapes are fixed by `docs/prd-frontend.md` section 6.

## Setup

```sh
cd exo-crop
python3 -m venv .venv                          # Python 3.12+
.venv/bin/pip install -r pipeline/requirements.txt   # proposed libraries: ask the lead before installing
```

`pipeline/config.py`, `pipeline/common.py` and `pipeline/build.py` use only the standard library, so
`python3 -m pipeline.build --list` works before anything is installed. Source modules that need a
library are skipped with a message until it is installed.

Suggested `.gitignore` additions (lead-owned file): `/.venv/` and `/.cache/`.

## Credentials (environment variables only)

Never put these in code, `NEXT_PUBLIC_` vars or git. Export them in your shell.

| Variable | Used by | Get it |
|---|---|---|
| `EARTHDATA_USERNAME` + `EARTHDATA_PASSWORD`, or `EARTHDATA_TOKEN` | NASA Earthdata sources (SMAP, IMERG, MODIS, ECOSTRESS, GRACE-FO, SRTM) | https://urs.earthdata.nasa.gov/ |
| `NASS_API_KEY` | USDA NASS QuickStats yields | https://quickstats.nass.usda.gov/api |
| `AMS_API_KEY` | USDA AMS MyMarketNews prices | https://mymarketnews.ams.usda.gov/ |
| `ANTHROPIC_API_KEY` | saved answers for Ask (F7) | https://console.anthropic.com/ |

NASA POWER, Open-Meteo and CDL (CropScape) need no key.

## Commands

```sh
python3 -m pipeline.build --list                                 # discovered sources + credential status
python3 -m pipeline.build                                        # everything, all fields
python3 -m pipeline.build --fields union-corn --skip-missing-credentials
python3 -m pipeline.build --steps analyze,score,model,export     # offline re-run from the cache
python3 -m pipeline.sources.<name> [field-id]                    # one source on its own
```

Without `--skip-missing-credentials`, `fetch` stops before downloading if any source lacks its
credentials. With it, those sources are skipped (their previous cached result is used if present).
Exit code: 0 ok, 1 some step failed (see the summary), 2 missing credentials.

## Modules

| Path | Role |
|---|---|
| `config.py` | `Field` dataclass, the four demo `FIELDS`, `get_field`, paths (`REPO_ROOT`, `DATA_DIR`, `CACHE_DIR`), `START_DATE`/`END_DATE`. Coordinates are placeholders: verify with CDL. |
| `common.py` | `source()` (TS `Source` dict), `http_get()` (urllib, retries, response cache), `env()` / `MissingCredential`, `write_cache` / `read_cache`, `write_data`. |
| `sources/<name>.py` | One data source each: `SOURCE`, `NEEDS_CREDENTIALS`, `fetch(field, start, end)`, optional `REGIONS`. Results are cached in `.cache/pipeline/<name>/<field>.json`. |
| `analysis/findings.py` | `build_findings(...)` -> the five F2 findings. |
| `rotation/scoring.py` | `build_strategies(...)` -> 3+ F4 strategies, current one included. |
| `model/planting.py` | `build_planting(...)` -> the F5 planting calendar and bucket. |
| `build.py` | Orchestrator: discovers sources, runs the steps, writes `data/fields/<id>.json` and `data/fields/index.json`. |

### Fields

| id | Where | Region |
|---|---|---|
| `union-corn` | near Monroe/Unionville, Union County, NC (34.98, -80.47) | charlotte |
| `rowan-soy` | near Mount Ulla, Rowan County, NC (35.65, -80.72) | charlotte |
| `iredell-wheat` | near Harmony, Iredell County, NC (35.95, -80.77) | charlotte |
| `choluteca` | near Choluteca, Honduras (13.30, -87.19) | honduras |

All four are placeholders until checked against the CDL (CropScape) or local land cover.
`index.json` lists only the Charlotte fields; `choluteca.json` feeds the `/honduras` page.

## Contracts for module authors

**Source result.** A TimeSeries dict:

```python
{"source": source(...), "field_id": "union-corn",
 "dates": ["2000-06-01", ...], "vars": {"precip": [1.2, None, ...]}, "units": {"precip": "mm/day"}}
```

or a plain dict for static data (soil, slope). A crop-history source should return
`{"cropHistory": [{"year": 2015, "crop": "corn"}, ...]}` (optionally with `"rotation": {"label", "sequence"}`);
`build.py` picks it up from any source. Without a `rotation`, `build.py` detects the shortest repeating
cycle in the last 8 years.

**Downstream functions** are called with keyword arguments matched by parameter name from:
`field`, `sources` (dict of source name -> result), `data` (same dict), `findings`, `strategies`,
`crop_history`, `rotation`, `record`. Declare only what you need, for example:

```python
def build_findings(field, sources) -> list[dict]: ...            # Finding[]
def build_strategies(field, sources, findings) -> list[dict]: ... # Strategy[]
def build_planting(field, sources, strategies) -> dict: ...       # Planting
```

Each step's output replaces that key in the record; steps you do not run keep the previous build's
values, so steps can be developed and re-run independently. Missing modules are skipped with a message.

Every data call carries its source URL in a comment (project rule). Use `http_get(..., cache_key=...)`
so re-runs are offline.

## Data flow

```
 NASA Earthdata ─┐  (SMAP, IMERG, MODIS/HLS, ECOSTRESS, GRACE-FO, SRTM)
 NASA POWER ─────┤
 USDA CDL/SSURGO ┤   sources/<name>.fetch(field)
 USDA NASS/AMS ──┤ ─────────────────────────────► .cache/pipeline/<name>/<field>.json
 Open-Meteo ─────┤                                   (and .cache/pipeline/http/<key> raw responses)
 FAO GAEZ ───────┘                                              │
                                                                ▼
                               build.py: cropHistory + rotation (from CDL source)
                                                                │
                         analysis.findings.build_findings ──► findings   (F2)
                                                                │
                         rotation.scoring.build_strategies ─► strategies (F4)
                                                                │
                         model.planting.build_planting ─────► planting   (F5)
                                                                │
                         data/answers/<id>.json (optional) ─► savedAnswers (F7)
                                                                ▼
                     data/fields/<id>.json  +  data/fields/index.json  ──► Next.js app (offline)
```
