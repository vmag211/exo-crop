# API keys: step-by-step setup

Every key goes in `~/exo-crop/.env.local` (gitignored). Never paste a key into chat, code, a commit, or a `NEXT_PUBLIC_` variable.
Format, one per line, no quotes or spaces:

```
ANTHROPIC_API_KEY=...
EARTHDATA_USERNAME=...
EARTHDATA_PASSWORD=...
EARTHDATA_TOKEN=...
NASS_API_KEY=...
AMS_API_KEY=...
```

Quick check that a key is set without printing it: `grep -c '^NASS_API_KEY=.\+' ~/exo-crop/.env.local` prints `1` when it's filled in.

---

## 1. NASA Earthdata login (most important, do first)

Used for: SMAP soil moisture, GPM IMERG rainfall, NLDAS/GLDAS, ECOSTRESS, SRTM (through AppEEARS and GES DISC).

1. Go to https://urs.earthdata.nasa.gov and click **Register**.
2. Fill in the form (username, password, email, affiliation: "Student" or "Other" is fine). Confirm the email.
3. Log in. Open **Applications → Authorized Apps → Approve More Applications**.
4. Search for and approve each of these:
   - **NASA GESDISC DATA ARCHIVE** (IMERG, NLDAS, GLDAS)
   - **AppEEARS** (SMAP, ECOSTRESS, SRTM point extraction)
   - **NSIDC_DATAPOOL_OPS** or **NSIDC ECS** (SMAP direct download, as a backup)
   - **LP DAAC Data Pool** (backup for SRTM and MODIS)
   - **PO.DAAC** (GRACE-FO water storage)
5. Generate a token: in your Earthdata profile, open **Generate Token**, create one, and copy it (it lasts about 60 days).
6. Sign in once with the same login at both of these, so their first-visit authorization is done:
   - https://appeears.earthdatacloud.nasa.gov (SMAP, ECOSTRESS, SRTM)
   - https://giovanni.gsfc.nasa.gov (IMERG, NLDAS, GLDAS time series)
7. Add to `.env.local`:
   ```
   EARTHDATA_USERNAME=your_username
   EARTHDATA_PASSWORD=your_password
   EARTHDATA_TOKEN=your_token
   ```

Note: without step 4, downloads fail with a login or "401 Unauthorized" error even when the password is right.

## 2. USDA NASS QuickStats key

Used for: county crop yields (corn, soybeans, wheat) in the six Charlotte-area counties.

1. Go to https://quickstats.nass.usda.gov/api.
2. Click **Request API Key**, enter your email, and submit.
3. The key arrives by email within a few minutes.
4. Add to `.env.local`: `NASS_API_KEY=your_key`
5. Test in a browser (replace the key):
   `https://quickstats.nass.usda.gov/api/get_counts/?key=YOUR_KEY&commodity_desc=CORN&state_alpha=NC&year=2024`
   You should get a small JSON with a count.

## 3. USDA AMS My Market News key

Used for: local and regional prices for corn, soybeans, wheat and hay (the "market fit" score). Optional: the app works without it, with the market score marked "no price data".

1. Go to https://mymarketnews.ams.usda.gov and click **Sign up / Log in** (it uses a USDA account).
2. Once logged in, open your **profile** and find **API Key**. Generate one if none is shown.
3. Add to `.env.local`: `AMS_API_KEY=your_key`
4. Test: the API uses the key as the username with an empty password (HTTP basic auth). The pipeline handles this; open the API docs at https://mymarketnews.ams.usda.gov/mymarketnews-api to confirm.

## 4. Anthropic API key (Claude)

Used for: the **Ask Exo Crop** tab (`/api/ask`). Optional for the demo: without it, the app shows saved answers.

1. Go to https://console.anthropic.com and sign in or sign up.
2. Add billing or credits under **Billing** (the API needs a funded account; a few dollars covers the hackathon).
3. Open **API Keys → Create Key**, name it `exo-crop`, and copy it. It is shown once.
4. Add to `.env.local`: `ANTHROPIC_API_KEY=sk-ant-...`
5. For the live site, also add it in **Vercel → Project → Settings → Environment Variables** as `ANTHROPIC_API_KEY` (Production, Preview, Development), then redeploy.
6. Set a monthly spend limit in the console under **Limits**, so a bug can't run up a bill.

## 5. No key needed

These work as soon as the pipeline runs:

| Service | Used for | Notes |
|---|---|---|
| NASA POWER | temperature, frost, drying | https://power.larc.nasa.gov |
| ORNL DAAC MODIS/VIIRS subsets | plant greenness (NDVI) | https://modis.ornl.gov/data/modis_webservice.html |
| USDA CropScape (Cropland Data Layer) | each field's crop history | https://nassgeodata.gmu.edu/CropScape |
| USDA Soil Data Access (SSURGO) | soils, water-holding capacity, erodibility | https://sdmdataaccess.sc.egov.usda.gov |
| Open-Meteo | 16-day forecast | Free for non-commercial use; credit "Weather data by Open-Meteo.com" |
| CoCoRaHS | local rain gauges | Public data export |
| FAO GAEZ | crop suitability (Honduras) | May need a one-time manual download |

## 6. After the keys are in

1. Restart Claude Code in the project folder: `cd ~/exo-crop && claude`.
2. Approve the proposed libraries (listed in `pipeline/requirements.txt`).
3. Then: create the Python environment, install, and run the pipeline:
   ```
   cd ~/exo-crop
   python3 -m venv .venv
   source .venv/bin/activate
   pip install -r pipeline/requirements.txt
   set -a; source .env.local; set +a
   python -m pipeline.build
   ```
   The pipeline skips any source whose key is missing and says so, so you can start before every key arrives.
