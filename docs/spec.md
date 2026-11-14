# Exo Crop: product spec (v2, rotation-first)

Status: decided 2026-11-14, before building. Visual design is out of scope here (see the Design section of `.claude/CLAUDE.md`).
Event: NASA Space Apps 2026, Charlotte local event (Queen City Robotics Alliance).
Challenge: "Field Shift: Adapting Farms with NASA Data", which asks for a decision-support tool that helps farmers explore crop-rotation strategies that improve soil health and resilience, comparing at least three strategies including the existing one.
Deadline: **Sunday 2026-11-15, 11:59 p.m. local time.** Team: 1-2 people.

## 1. Summary

Exo Crop helps a farmer choose a better crop rotation for a field. It reads the field's real crop history (USDA Cropland Data Layer) and 25 years of NASA data, compares the current rotation with at least two alternatives, and explains each: why it was suggested, the evidence, the benefits, the information gaps, and the risks to check with local experts. It then gives the best days to plant the next crop. Claude explains strategies and terms in plain language.

Main product and demo: Charlotte-area fields (Mecklenburg, Union, Cabarrus, Rowan, Iredell, Stanly). Extension: maize farmers in Choluteca, Honduras.
Crops in scope: corn, soybeans, wheat (fall-sown), hay and pasture, plus cover crops (cereal rye, crimson clover, others) and drought-tolerant options (sorghum).

## 2. Judging targets

| Target | How Exo Crop earns it |
|---|---|
| Impact | Rotation choices affect soil, water and income on every farm; the tool scales anywhere NASA data exists. |
| Creativity | Field-level rotation history plus NASA evidence, re-ranked live by farmer priorities and climate scenarios, with a learned planting-risk model. |
| Validity | Every score traces to named data; planting model tested on held-out years against a simple baseline; uncertainty and local checks shown on screen. |
| Relevance | Answers the challenge objectives directly (3+ strategies incl. existing; why, evidence, benefits, gaps, risks; bare-field periods; vulnerable seasons; maps; scenario sliders; explained terms). NASA data is the core. |
| Presentation | Click a real Charlotte field, watch the ranking change with priorities, then a planting date. |
| Best Use of Data | Fuses SMAP, IMERG, MODIS/Landsat, ECOSTRESS, POWER, GRACE-FO and SRTM with USDA crop and soil data on one grid. |
| Best Use of Science | Hypotheses per strategy, held-out validation, stated uncertainty, and "check locally" flags. |
| Local Impact | A working tool for real fields in the Charlotte region. |
| Bosch "Invented for Life" | Economical: income and input savings, free data, feasible. Ecological: fewer bare months, less erosion, less water, nitrogen fixed. Social: supports farmers' decisions, advisory only, safe. |

## 3. Features

P0 = must have by Sunday, P1 = should have, P2 = if time allows.

**F1 Field and current rotation (P0).** Pick a field (three demo presets, map click if time). Read 8+ years of crops from the CDL and name the rotation. Done when three demo fields show history and a detected rotation offline.

**F2 Field story (P0).** Five findings, each with a small chart, its data source and a one-line explanation of the science term:
bare months (NDVI); risky seasons, i.e. dry spells and heat waves (IMERG, SMAP, ECOSTRESS/POWER); water trend since 2000 (IMERG, SMAP, GRACE-FO); erosion risk (SRTM slope, SSURGO erodibility, heavy-rain days); frost window (POWER).

**F3 Priorities and limits (P0).** Sliders: save water, build soil (organic matter), reduce erosion, add nitrogen, forage, extra income. Switches: irrigation available, no-till equipment, livestock, nearby markets. Moving a slider re-ranks strategies instantly.

**F4 Compare rotation strategies (P0).** Current rotation plus at least two alternatives, scored on water use, soil building, erosion cover, nitrogen, pest-cycle break, heat and frost fit, and market. Method: a crop facts table (water need, root depth, nitrogen fixing, cover months, heat and frost tolerance, planting window; sourced from USDA NRCS, SARE and NC State Extension guides) matched against the F2 field story, weighted by F3 priorities. Market fit from USDA NASS QuickStats prices received in NC (5-year marketing-year average x yield = revenue per acre). Each strategy card covers: why, evidence (numbers with sources), benefits, gaps, check locally.

**F5 When to plant the next crop (P0).** Best-day calendar (next 14 days coloured by risk, best day outlined) plus the soil water bucket (current root-zone water vs "enough to plant", with forecast rain; bucket size from SSURGO water-holding capacity). Engine: a small neural network (scikit-learn MLPClassifier; PyTorch has no current Intel-Mac builds) on windowed features from the last 60 days of daily rain, soil moisture, temperature and VPD plus the Open-Meteo 16-day forecast, predicting the chance of a damaging dry spell (10+ days, < 1 mm/day) within 30 days of planting. Trained on CPU on the Mac. Compared against an analog baseline (count of similar past seasons) on held-out years (2021-2025) and a held-out region; Brier skill score and a reliability chart. Predictions precomputed into JSON.

**F6 Honduras extension (P1).** Choluteca maize farmers: maize alone vs maize with velvet bean (mucuna) cover crop vs sorghum, using NASA data plus FAO GAEZ suitability. Marked as coarser (no field-level crop history).

**F7 Ask Exo Crop (P1).** Claude Sonnet 5.5 (`claude-sonnet-5-5`) explains strategies and terms and answers questions, using only the field story, scores and sources sent with each request. Under about 80 words; no invented statistics; suggests, never instructs; labelled "AI-written from NASA data". Server route `/api/ask` on Vercel, key in `ANTHROPIC_API_KEY` (never `NEXT_PUBLIC_`). Saved answers for example questions power the offline demo.

**F8 Maps and scenarios (P1).** Charlotte-area map with layers for water stress, erosion risk, frost-prone areas and bare-soil months; a time slider; a scenario slider (temperature +1/+2°C, rain -10/-20%) that re-scores strategies. Precomputed grids over bundled county outlines, no online tiles.

**F9 3D globe opener (P2).** Spinning Earth with long-term rainfall and soil moisture change, flying to Charlotte, then Honduras. For the video. Earth image bundled for offline use.

Dropped: text-message delivery (kept as a deck note only).

## 4. Data

| Data | Source | Used for |
|---|---|---|
| SMAP L4 soil moisture (2015+); NLDAS (US) and GLDAS (global) for earlier years | NASA | F2, F5 |
| GPM IMERG daily rainfall | NASA | F2, F5, F8 |
| MODIS/VIIRS NDVI, Landsat (HLS) | NASA | Bare months, crop stress |
| ECOSTRESS land surface temperature and ET | NASA | Heat-stress hotspots |
| NASA POWER | NASA | Frost window, heat days, reference ET |
| GRACE-FO water storage | NASA | Regional water trend |
| SRTM elevation | NASA | Slope, erosion |
| Cropland Data Layer | USDA | F1 crop history |
| SSURGO soils | USDA NRCS | Water-holding capacity, erodibility, drainage |
| NASS QuickStats yields and prices received | USDA | Validation, market fit (revenue per acre) |
| CoCoRaHS gauges | Volunteer network | Checking IMERG locally |
| Open-Meteo forecast (16 days, no key) | Open-Meteo | F5 inputs; saved snapshot for the demo |
| FAO GAEZ crop suitability | FAO | F6 |

All data is harmonized to a common grid per demo field and saved to `data/` before the demo. Every data call carries its source URL in a comment.

## 5. Build order

1. Data for three demo fields (CDL, SSURGO, SRTM, then NASA time series, then an Open-Meteo snapshot).
2. F2 field story.
3. Crop facts table and F4 scoring, then F3 priorities.
4. F5 model: baseline and neural network, held-out tests, saved predictions.
5. F7 with saved answers, then the live route.
6. F8 maps, F6 Honduras, F9 globe if time allows.
7. Deck (7 slides) and video (30 seconds).

## 6. Deliverables

**7-slide deck (local judging):** 1 title and one-liner; 2 the problem on a real Charlotte-area field; 3 how it works (NASA + USDA data, priorities, rotation comparison); 4 demo screenshots: field story and the three strategies; 5 the science: evidence, model validation, uncertainty; 6 Invented for Life: economic, ecological, social impact; 7 data used, Honduras extension, references.

**30-second video (global judging):** 0-5 s globe or field hook; 5-20 s pick a field, change priorities, ranking changes; 20-27 s planting calendar and bucket; 27-30 s name and line.

## 7. Setup and approvals

- Keys: NASA Earthdata login, NASS QuickStats key, Anthropic API key. Open-Meteo needs none.
- Dependencies to approve (project rule): Python in a venv (`earthaccess`, `xarray`, `pandas`, `numpy`, `rasterio`, `torch` CPU, `scikit-learn`); Node `@anthropic-ai/sdk`, a map library, a globe library.
- Hosting: Vercel, with `exo-crop.earth` (Porkbun) pointed at it via DNS.
- Open: design direction; the three demo fields.
