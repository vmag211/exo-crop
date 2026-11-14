# Exo Crop: concept spec

Status: concept finalized 2026-11-14, before building. Screens and visual design are out of scope here (see the Design section of `.claude/CLAUDE.md`).
Event: NASA Space Apps 2026, Charlotte local event (Queen City Robotics Alliance). Challenge: "Field Shift: Adapting Farms with NASA Data".
Submission deadline: **Sunday 2026-11-15, 11:59 p.m. local time.**

## 1. The idea in one paragraph

Exo Crop tells a farmer whether the season's rain will hold, before they spend money on seed. It reads NASA root-zone soil moisture (SMAP) and 25 years of satellite rainfall (GPM IMERG), and a small neural network trained on that history predicts the chance of a "false start" (a dry spell of 10+ days soon after the rains begin) and of a mid-season dry-down. The answer is a traffic light with a plain reason, short enough to send as an SMS. A second tab uses Claude to explain past weather trends and which areas have become unstable, grounded in numbers computed from NASA data. One engine serves two regions: the Central American Dry Corridor (headline story: Honduras 2018) and a Charlotte-area pilot in North Carolina.

## 2. What we are optimizing for

| Target | What the judges want | How Exo Crop earns it |
|---|---|---|
| Impact (NASA) | A significant problem, broad reach | False starts cost rainfed farmers seed, labour and harvests on four continents; Honduras 2018 lost up to 70% of the first harvest. |
| Creativity (NASA) | New, or a meaningful improvement | Observed root-zone soil water plus a learned false-start probability, instead of rainfall-threshold rules; delivered as a traffic light and SMS. Answer the "TAMSAT-ALERT and ICPAC already exist" point head-on in the deck. |
| Validity (NASA) | Scientifically sound, feasible, usable | Published soil-water-balance onset methods; the neural net is tested on held-out years against a transparent baseline, with a reliability chart. |
| Relevance (NASA) | NASA data is the core | IMERG, SMAP, GLDAS, POWER, MODIS/VIIRS are the whole engine. |
| Presentation (NASA) | Clear, engaging story | One real disaster replayed red to green, then the same engine on Charlotte farms. |
| Best Use of Data (global) | Makes space data accessible | 9 km satellite soil moisture turned into a 160-character SMS a basic phone can show. |
| Best Use of Science (global) | Best use of the scientific method | Hypothesis, held-out test, skill score vs baseline, honest limits. |
| Local Impact (global) | Difference in the local community | A working Charlotte-area pilot for wheat, corn, soybeans, hay and pasture. |
| Bosch "Invented for Life" (Charlotte) | Economical: benefits society, feasible, robust. Ecological: conserves the environment. Socially responsible: improves lives, safe to use. | Economical: avoided replanting costs, free NASA data, runs on a basic phone. Ecological: seed, inputs, water and bare-soil days saved (Section 6). Social: protects smallholder food security; advisory only, never automates a risky action. |

## 3. Users and regions

**Global headline: Central American Dry Corridor.** Rainfed maize and bean smallholders; the decision is reached through the extension officer or co-op agent who relays SMS or radio advice. Demo pixel: Choluteca, Honduras, primera season 2018.
Supporting regions for training and credibility: Tamale (Ghana), Anantapur (India), East Java (Indonesia).

**Local pilot: Charlotte region, NC.** Counties: Mecklenburg, Union, Cabarrus, Rowan, Iredell, Stanly.
Crops and the decision each one faces:
- **Wheat (fall-sown, timely in November):** sow into dry soil now, or wait for moisture?
- **Corn and soybeans:** spring planting window, then summer dry-down during pollination and pod fill.
- **Hay and pasture:** early warning of forage drought, to line up hay or adjust stocking.

## 4. What the app answers

1. **Sow now or wait**: traffic light plus "wait about N days".
2. **Which seed to risk**: amber means sow only cheap or drought-tolerant seed.
3. **Switch crop**: when the season looks unreliable, suggest the lower-water option (for example maize to sorghum; full-season corn to a shorter-season option). Advice is framed as an option, with the reason.
4. **Mid-season dry-down alerts**: after sowing, warn when root-zone moisture is collapsing while the canopy still looks green.
5. **Weather trends and unstable areas** (separate tab): how rainfall, onset dates and dry spells have changed at this place since 2001, and which nearby areas have become least stable. Written by Claude from computed statistics.

## 5. Engines

### 5.1 Baseline: analog false-start count
For each place and candidate sowing date, find past years (2001-2025) where the sowing trigger fired near the same date, and count how often a dry spell of 10+ days (rain < 1 mm/day) followed within 30 days. Trigger: 7-day IMERG rain >= R_sow and root-zone moisture >= theta_sow. Thresholds start from literature defaults (FAO AquaCrop and Sivakumar onset criteria; ICAR-CRIDA rules) and are labelled as defaults.

### 5.2 Headline: neural network
- **Target:** P(false start) for a sowing trigger; a second head predicts P(dry-down in the next 14 days) for the mid-season alert.
- **Inputs:** the last 60 days of daily IMERG rain, root-zone and surface soil moisture, max temperature and VPD as a sequence, plus static features (day of year as sine and cosine, days from the average onset date, latitude, elevation, long-term rainfall, ENSO / IOD / MJO indices labelled as non-NASA).
- **Model:** small 1-D convolutional network (a few thousand to tens of thousands of parameters), trained on CPU on the Mac.
- **Training data:** hundreds of pixels across the five regions, 2001-2025. Soil moisture: SMAP L4 from 2015, GLDAS Noah for 2000-2014.
- **Comparators:** the analog baseline and a gradient-boosted tree model, all on the same split. The neural net is the headline only if it beats both; otherwise the deck says so and shows the best model.
- **Validation:** split by year (hold out 2021-2025) and by region (leave one region out). Report Brier skill score vs baseline, ROC-AUC and a reliability chart. Calibrate probabilities on a held-out year block.
- **Explanations:** per-prediction top reasons (feature attribution), turned into one plain sentence.
- **Shipping:** predictions are precomputed into the frozen JSON for each demo place and date. No model runs in the browser.

### 5.3 Weather trends tab (Claude)
- **Statistics first, words second.** A script computes, per place and per grid cell: rainfall trend, onset-date variability, false-start frequency, dry-spell length trend and hot-day counts. An **instability index** combines onset variability, false-start frequency and dry-spell trend into one 0-100 score for the "unstable areas" view.
- **Live mode:** a Next.js route handler on Vercel calls Claude Sonnet 5.5 (`claude-sonnet-5-5`) with only those statistics and their sources, and asks for a short, plain-language summary that cites the numbers. The API key lives in the Vercel environment as `ANTHROPIC_API_KEY` (never `NEXT_PUBLIC_`).
- **Offline fallback (used on the demo path):** the same summaries are pre-generated with the same prompt and saved in the frozen JSON, labelled "AI-written from NASA data" with the generation date.

## 6. Impact metrics (Bosch Ecological and Economical)

Every metric is an estimate with its formula and inputs shown on screen.
- **Seed and inputs not wasted:** avoided false starts per season x (seed + fertilizer + fuel cost per hectare of replanting). Cost inputs from FAO, extension budgets or NC State crop budgets, cited.
- **Water saved:** for irrigated fields, irrigation timed to root-zone deficit instead of the calendar; mm saved from SMAP root-zone moisture and POWER reference evapotranspiration.
- **Soil protected:** bare-soil days avoided after failed starts, estimated from MODIS/VIIRS NDVI green-up in false-start vs normal years.
- **Crop yield link:** compare the model's signals with county yields (USDA NASS, Charlotte-area counties) to show that red years line up with yield losses.
- **Extreme weather context:** heavy-rain and heat extremes from IMERG and POWER, shown in the trends tab.

## 7. NASA and other data

| Dataset | Use |
|---|---|
| GPM IMERG V07 Final daily (`GPM_3IMERGDF`) and Late daily (`GPM_3IMERGDL`) | Rain history, onsets, dry spells; recent rain |
| SMAP L4 root-zone soil moisture (`SPL4SMGP` v8) | Soil state 2015-present; thresholds |
| GLDAS Noah land surface model | Soil moisture 2000-2014 for training |
| NASA POWER daily API | Temperature, VPD, reference ET |
| MODIS MOD13Q1 / VIIRS VNP13A1 NDVI; HLS 30 m for Charlotte fields (optional) | Green-up validation, bare-soil days |
| Google Maps Platform Weather API (Google Cloud credits): daily forecast up to 10 days, with precipitation probability and amount | Next-10-day rain as an input to plant-or-wait and dry-down alerts. Called server-side (key never in the browser); the demo uses a saved forecast snapshot. |
| Non-NASA, labelled: USDA NASS county yields, US Drought Monitor (comparison), NOAA/BoM climate indices, WFP/FEWS NET reports | Validation and story |

Every data call carries its source URL in a comment (project rule). Pulls need an Earthdata Login.

## 8. Demo deliverables

**7-slide deck (local judging):**
1. Exo Crop: "Will the rain hold? Ask before you sow."
2. The problem: Honduras 2018 false start, and what the same risk looks like for Charlotte-area wheat, corn and hay.
3. How it works: IMERG + SMAP into a neural net, out to a traffic light and SMS.
4. The demo: Choluteca 2018 replay from red to green, then the Charlotte pilot.
5. The science: held-out skill vs baseline, reliability chart, honest limits.
6. Invented for Life: economic, ecological and social impact with the Section 6 numbers.
7. NASA data used, references, and what comes next.

**30-second video (global judging):** 0-5 s hook ("In 2018 the rains came, farmers planted, and 70% of the harvest died"); 5-15 s the red-to-green replay; 15-25 s the Charlotte pilot and the unstable-areas map; 25-30 s name and line.

## 9. Scope for a 1-2 person team by Sunday night

**Must:** data freeze for Choluteca and 2-3 Charlotte-area points; analog baseline; the neural net with held-out validation; frozen predictions; the trends statistics with pre-generated summaries; the deck.
**Should:** live Claude route with fallback; tree-model comparator; impact metrics; the 30-second video.
**Won't (describe only):** live satellite refresh, a real SMS gateway, district-wide maps, per-crop calibration, farmer surveys.

## 10. Constraints and approvals needed

- Demo path runs offline from frozen JSON in `data/`; the live LLM is an extra, never required.
- Hosting: Vercel, with `exo-crop.earth` (Porkbun) pointed at Vercel through DNS.
- Dependencies to approve before adding (project rule): Python (in a venv) `earthaccess`, `numpy`, `pandas`, `xarray`, `torch` (CPU), `scikit-learn`, `lightgbm`, `shap`; Node `@anthropic-ai/sdk`.
- Secrets: `ANTHROPIC_API_KEY` server-side only; Earthdata credentials never committed.

## 11. Open items

- Create Earthdata Logins now.
- Confirm the event's rules on work done before the hackathon started.
- Check the reported SMAP L4 v8 reprocessing window (mid-May to late July 2026) on the NSIDC product page before freezing.
- Verify every headline figure against its source before it goes on a slide.
- Get an Anthropic API key (console.anthropic.com) for the live tab.
