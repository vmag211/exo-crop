// UI copy for the "dataPage" namespace. Keys are used as t("dataPage.<key>").
// `es` must have every key of `en` (the type checks it). Placeholders: {name}.
// `cat.<dataset>.*` is the plain-language catalogue of /data (src/components/data-page/catalog.ts);
// dataset names, provider names and URLs are not here: they stay in English.
// Some sentences keep a placeholder such as {rainMm} for a piece of JSX: see rich() in data-page/rich.tsx.

export const en = {
  // ---- the /data page
  "meta.title": "Our data",
  "meta.description":
    "Every NASA and USDA dataset Exo Crop reads, every public service it asks live and where each one works, plus how the planting advice works and what the data cannot see.",
  "page.lede.year":
    "Exo Crop reads NASA satellite and weather records back to {year}, and USDA farm records, for one field, then turns them into plain sentences.",
  "page.lede.noYear":
    "Exo Crop reads decades of NASA satellite and weather records, and USDA farm records, for one field, then turns them into plain sentences.",
  "page.lede.rest":
    "This page names every dataset and service it uses: what each measures, how finely it sees and which years it covers.",
  "page.sampleNote":
    "Dataset names and links are real. Years and resolutions are sample values until the final data run is confirmed.",
  "page.onThisPage": "On this page",
  "fact.nasa": "NASA datasets",
  "fact.record": "Longest NASA record",
  "fact.usda": "USDA records",
  "fact.live": "Live services",
  "jump.live": "What we read live",
  "jump.scale": "How much ground a reading covers",
  "jump.planting": "Planting advice",
  "jump.limits": "What we can't see",
  "jump.next": "Sample case: Honduras",
  "jump.glossary": "Science words",
  "marker.one": "{name} ({count} field)",
  "marker.other": "{name} ({count} fields)",
  "refs.title": "Guides the example fields also cite",
  "refs.lede": "Reference guides rather than data, used for the crop facts behind the rotation scores.",
  "live.eyebrow": "Live",
  "live.title": "What we read live, and where it works",
  "live.lede":
    "Search any place on Earth and the app asks these public services about it, with no account or key. Each one is listed with the part of the world it answers for.",
  "scale.eyebrow": "Scale",
  "scale.title": "How much ground one reading covers",
  "scale.lede": "One reading covers far more than one field. Here it is drawn to scale.",
  "planting.eyebrow": "Method",
  "planting.title": "How the planting advice works",
  "planting.lede":
    "Two methods estimate the chance that a dry spell follows planting: a count of look-alike seasons, and a small neural network. Both are tested on years they never saw.",
  "limits.eyebrow": "Limits",
  "limits.title": "What we can't see",
  "limits.lede": "Where the data is blunt, and what we leave out. We would rather say so than hide it.",
  "glossary.eyebrow": "Glossary",
  "glossary.title": "Science words in plain language",
  "glossary.lede": "The terms you will meet on the field pages, as short as we can make them.",
  "glossary.empty": "The glossary file has no terms in it, so there is nothing to list here yet.",

  // ---- dataset groups
  "group.nasa.title": "NASA satellites and models",
  "group.nasa.lede": "Resolution is the size of one reading on the ground. Years are the span each record covers.",
  "group.usda.title": "USDA records",
  "group.usda.lede": "What grew on your field, what the soil is like, and what crops yield and sell for nearby.",
  "group.other.eyebrow": "More sources",
  "group.other.title": "Forecast, search, ground checks and maps",
  "group.other.jump": "Forecast and maps",
  "group.other.lede":
    "The look ahead, the place search, the terrain, the checks on the ground and the lines the maps are drawn with.",

  // ---- where a dataset shows up
  "place.bare-months": "Bare months",
  "place.risky-seasons": "Risky seasons",
  "place.water-trend": "Water trend",
  "place.erosion": "Erosion risk",
  "place.frost": "Frost window",
  "place.evidence": "Rotation evidence",
  "place.answers": "Saved answers",
  "where.thisPage": "This page",
  "where.flight": "The flight to your field",
  "where.mapOutside": "The map outside the six counties",
  "where.locator": "The field locator",
  "where.findField": "Find your field",
  "where.whenToPlant": "When to plant",
  "where.searched": "Fields you search for",
  "where.everyMap": "Every map",

  // ---- live coverage
  "coverage.global": "Worldwide",
  "coverage.us": "United States only",
  "coverage.minnesota": "Minnesota only",

  // ---- the dataset list
  "list.newTab": " (opens in a new tab)",
  "list.readLive": "Read live: {coverage}",
  "list.alsoCited": "Also cited as",
  "list.measures": "What it measures",
  "list.planned": "Planned use",
  "list.uses": "How Exo Crop uses it",
  "list.uncited": "None of the example fields cite this dataset yet, so the name and years are from our own notes.",
  "list.resolution": "Resolution",
  "list.years": "Years",
  "list.whereSeen": "Where you see it",
  "list.notStated": "Not stated",
  "list.dataset": "Dataset",
  "list.yearsCovered": "Years covered",
  "list.resolutionYears": "Resolution and years",
  "list.cutOff.begin": "The bars begin at",
  "list.cutOff.one": "{names} starts earlier, so the bar is cut off at the left edge; the full years are printed beside it.",
  "list.cutOff.other": "{names} start earlier, so the bar is cut off at the left edge; the full years are printed beside it.",
  "list.refs.label": "Guides and references",

  // ---- the live services table
  "live.empty":
    "No live service is listed in the catalog yet, so there is nothing to show here. The example fields work without them.",
  "live.caption": "Public services the app reads live: what each gives your field, where it works, and its address",
  "live.col.service": "Service",
  "live.col.gives": "What it gives your field",
  "live.col.where": "Where it works",
  "live.col.address": "Address, linked to its docs",
  "live.outside":
    "Outside the United States the app has no crop history and no soil survey, because the USDA Cropland Data Layer and the SSURGO soil survey cover only the United States and the live field outlines reach little beyond Minnesota. For a place there, those parts say “Not enough data” instead of guessing; rain, temperature, greenness, slope and the forecast still come from the worldwide services above.",
  "live.frozenCount":
    "The {count} example fields in the US and Central America are frozen files, so the demo runs offline. A place you search for is read live, which needs an internet connection, and if a service is down or has nothing for that place, that part says “Not enough data” too.",
  "live.frozen":
    "The example fields in the US and Central America are frozen files, so the demo runs offline. A place you search for is read live, which needs an internet connection, and if a service is down or has nothing for that place, that part says “Not enough data” too.",

  // ---- the hero
  "hero.eyebrow": "Methods",
  "hero.title": "Our data",

  // ---- resolution scale
  "scale.mark.finer": "Smaller than one field",
  "scale.mark.similar": "About the size of one field",
  "scale.mark.coarser": "Wider than one field: check locally",
  "scale.empty":
    "Fewer than three of the datasets listed here state a resolution in meters or kilometers, so there is nothing to compare on a scale. Each dataset's resolution is listed with it above.",
  "scale.title.finer": "{finer} of these {total} records see detail smaller than one field.",
  "scale.title.finerCoarser":
    "{finer} of these {total} records see detail smaller than one field; {coarser} see only a wider area.",
  "scale.title.plain": "How much ground one reading covers, record by record.",
  "scale.band.about": "about {size} across",
  "scale.band.range": "{from} to {to} across",
  "scale.acres.range": "{from} to {to} acres",
  "scale.acres.one": "{count} acres",
  "scale.note.base":
    "Resolutions as listed for each dataset on this page; where one is a range, the coarser end is drawn.",
  "scale.note.degrees": "Readings given in degrees are converted at about 111 km per degree.",
  "scale.note.width":
    "Field width assumes a square field of {acres}, the size of the Charlotte-area example fields (about {from} to {to} across).",
  "scale.note.unplaced": "Not on the scale, because they are not given as a distance: {list}.",
  "scale.subtitle": "Size of one reading on the ground. Each step along the scale is 10 times larger.",
  "diagram.swipe": "Swipe sideways to see the whole diagram.",
  "scale.band.label": "Example fields near Charlotte",
  "scale.covers": "One reading covers",
  "scale.about": "about {size}",

  // ---- "What we can't see"
  "limits.revenue.lead": "Gross revenue, not profit.",
  "limits.revenue.body":
    "The income score is the five-year average price times yield for each crop. It leaves out what you spend on seed, fertilizer, fuel, labor and machinery, so a high score is not a promise of money in your pocket.",
  "limits.satellites.lead": "Satellites see kilometers, not your fence line: check locally.",
  "limits.satellites.a":
    "A single field is far smaller than one satellite reading, so the numbers describe the land around you, not your exact ground.",
  "limits.satellites.covers": "One reading covers:",
  "limits.satellites.b": "Walk the field, and ask your extension agent before you act.",
  "limits.size.smap": "SMAP soil moisture",
  "limits.size.imerg": "IMERG rain",
  "limits.size.grace": "GRACE-FO water storage",
  "limits.history.lead": "Your crop history is a satellite estimate.",
  "limits.history.body":
    "Each year's crop comes from the USDA Cropland Data Layer, which labels crops by how they look from space. A year can be mislabelled, and what you actually grew may differ. If it does, the rotation we name for you will too.",
  "limits.glance.lead": "Some instruments only glance.",
  "limits.glance.body":
    "ECOSTRESS passes are days to weeks apart and many are cloudy, so it points to hot spots but never gives a daily record. GRACE-FO describes a region, not a field, and it has no readings from July 2017 to May 2018, when the first pair of satellites ended and the next pair began.",
  "limits.model.lead": "The planting model leaves things out.",
  "limits.model.body":
    "It does not model soil temperature, seed depth or crop variety. Good sowing days cluster in the same wet week, so it has seen fewer separate seasons than the number of days suggests. The forecast reaches 16 days, so risk further out leans on past seasons alone.",
  "limits.score.lead": "A score ranks your options. It does not forecast your yield.",
  "limits.score.body":
    "Each rotation is scored against the others for your field using NASA and USDA evidence and a table of crop facts. The scores help you compare. They say nothing certain about next season.",
  "limits.outside.lead": "Outside the United States, parts of your field page are blank.",
  "limits.outside.body":
    "The USDA Cropland Data Layer and the SSURGO soil survey cover the United States only, and the live field outlines cover little beyond Minnesota. For a place elsewhere, crop history and the soil survey say “Not enough data” rather than a guess. Rain, temperature, greenness, slope and the forecast still come from services that work worldwide.",
  "limits.honduras.lead": "Honduras is a coarser estimate.",
  "limits.honduras.a":
    "The USDA Cropland Data Layer does not cover Honduras, so there is no field-level crop history there: the Honduras page assumes maize every year.",
  "limits.honduras.gaez": "Crop suitability comes from FAO GAEZ maps, which see",

  // ---- the Honduras card on /data
  "showcase.eyebrow": "Sample case",
  "showcase.title": "Maize growers in Choluteca, Honduras",
  "showcase.lede":
    "The same method, pointed at a place with far less data. Exo Crop has an early look at a maize farm near Choluteca. It uses the same NASA data and gives each strategy the same five-part explanation: why it was suggested, the evidence, the benefits, the gaps and what to check locally.",
  "showcase.chip.coarse": "Coarser estimate: no field-level crop history here",
  "showcase.chip.sample": "Sample values for now",
  "showcase.button": "See the Honduras page",
  "showcase.strategies.one": "The strategy it covers",
  "showcase.strategies.other": "{count} strategies it compares",
  "showcase.none": "The Honduras file lists no strategies yet, so there is nothing to compare here.",
  "showcase.where": "Where",
  "showcase.size": "Size",
  "showcase.acres": "{count} acres",

  // ---- the globe on /data
  "globe.drag": "Drag to turn the globe.",
  "globe.dots": "Dots mark where the example fields are: {list}.",
  "globe.credit": "Earth image:",
  "globe.honduras": "Sample case: Honduras",

  // ---- "How the planting advice works"
  "method.days": "{count} days",
  "method.dry.title": "A damaging dry spell",
  "method.dry.days": "{count} or more days",
  "method.dry.a": "in a row with less than",
  "method.dry.b": "of rain each day, starting within",
  "method.dry.c": "of sowing.",
  "method.win.title": "What the model reads, and what it is asked",
  "method.win.sub": "Days before and after a sowing day, drawn to scale.",
  "method.win.aria":
    "A timeline of {total} days. The {history} days before the sowing day are split into four windows the model reads: {windows}. The {horizon} days after the sowing day are the outlook: the model is asked whether a run of {spell} dry days starts there.",
  "method.win.range": "{to} to {from} days back",
  "method.win.reads": "Reads the last {count} days",
  "method.win.asked": "Asked about the next {count}",
  "method.win.spell": "A dry spell:",
  "method.win.spellDays": "{count} dry days",
  "method.win.before": "days before sowing",
  "method.win.sowing": "Sowing day",
  "method.win.after": "days after",
  "method.win.in4.t": "In each of the four windows",
  "method.win.in4.d": "Total rain, and average soil moisture in the root zone.",
  "method.win.last14.t": "From the last 14 days",
  "method.win.last14.d":
    "Soil moisture today and how it changed, the number of dry days, the hottest high, and how drying the air was.",
  "method.win.all.t": "From all {count} days",
  "method.win.all.d": "The longest run of dry days.",
  "method.win.cal.t": "From the calendar",
  "method.win.cal.d": "The time of year, and how far the date is from the usual start of the season.",
  "method.win.note": "Windows and thresholds as set in the model code.",
  "method.split.empty":
    "We do not have the years of the rainfall record yet, so we cannot draw which seasons the methods learn from and which are held back. The split itself is fixed: seasons from {year} on are kept for testing.",
  "method.split.soilRecord": "the soil-moisture record",
  "method.split.before": "Before {name}",
  "method.split.earlyWho": "Too early to find good sowing days, so little is learned here.",
  "method.split.learn": "Learning years",
  "method.split.bothWho": "Both methods learn here.",
  "method.split.held": "Held back",
  "method.split.scored": "Both are scored here.",
  "method.split.title": "Both methods are scored on seasons they never saw",
  "method.split.sub": "Each block is one year of record, {first} to {last}.",
  "method.split.satSoil": "satellite soil moisture",
  "method.split.note":
    "Seasons from {year} on are held back, as set in the training code. With {name} as the soil-moisture input, the network can learn only from the years that record covers.",
  "method.names.rain": "the satellite rainfall record",
  "method.names.soil": "satellite soil moisture",
  "method.names.heat": "NASA's weather record",
  "method.names.forecast": "the weather forecast",
  "method.names.survey": "the soil survey",
  "method.s1.title": "Mark the good sowing days in the record",
  "method.s1.p1":
    "Going back through the record, we mark every day that looked right for sowing: at least {rainMm} of rain in the past {rainDays}, and a root zone that is not in the driest {percentile} of that spot's own record. For each of those days we then look at what followed: did a damaging dry spell start within {horizon}, or not?",
  "method.s1.p2":
    "Only the months when crops are sown count. Around Charlotte that is March to June and September to November.",
  "method.s2.title": "Count the look-alike seasons",
  "method.s2.p1":
    "The simple method comes first. For a calendar date, take every past year and look at the two weeks around that date, {days} either side. Count the years in which a good sowing day was followed by a dry spell. This is where the wording “in X of the past Y years” on the planting page comes from.",
  "method.s2.p2":
    "Each year counts once, so one wet year full of good days cannot outvote a dry one. With only a few look-alike years, the count is pulled toward the spot's long-run average, so two years of record can never read as 0% or 100%. Fewer than {minYears} look-alike years is marked as low confidence.",
  "method.s3.title": "Let a small neural network read the last 60 days",
  "method.s3.layers": "{a} and {b}",
  "method.s3.p1":
    "The second method is a small neural network, with two hidden layers of {layers} units. Where the look-alike count knows only the date, the network reads how the last {history} actually went: {inputs} numbers in all. Rain comes from {rainName}, root-zone soil moisture from {soilName}, heat and dry air from {heatName}.",
  "method.s3.p2":
    "Its output is adjusted so the percentages mean what they say, using blocks of years inside the learning period. A second kind of model, gradient boosting, is trained on the same seasons as a cross-check; we keep the network unless the cross-check scores clearly better on the held-back seasons.",
  "method.s4.title": "Test both on seasons they never saw",
  "method.s4.p1":
    "Both methods learn only from seasons before {testFrom}. The seasons from {testRange} are held back: neither method learns from them. We use them to score both methods, and also to decide whether the cross-check model replaces the network (it must beat the network by a clear margin on those same seasons). Where both regions have data, a network trained only on the Charlotte area is also scored on Honduras: a place it never saw, not just years.",
  "method.s4.range": "{from} to {to}",
  "method.s4.brier.t": "Brier score",
  "method.s4.brier.d": "The average squared gap between the chance we gave and what happened. Zero is perfect.",
  "method.s4.skill.t": "Brier skill score",
  "method.s4.skill.d":
    "How much better the network does than the look-alike count. Above zero, the network adds something. At zero or below, it adds nothing and the look-alike count would do as well.",
  "method.s4.rel.t": "Reliability",
  "method.s4.rel.d": "When we say 30%, a dry spell should follow about 3 times in 10. We check this in {bands} bands of risk.",
  "method.s4.noScore":
    "We do not quote a test score on this page. The score from the latest run is written beside each field's planting advice, under “How sure are we?”.",
  "method.s4.sample": " The example fields hold sample values, so a score shown there is not a real test result.",
  "method.s4.link": "When to plant: {name}",
  "method.s5.title": "Add the forecast and the soil water bucket",
  "method.s5.p1":
    "Past seasons give each of the next {days} a starting risk. The {forecastDays} forecast from {forecastName} then moves it: a run of {spellDays} in the forecast pushes the risk up sharply. The forecast gets more weight when more of it lies ahead of the sowing day, up to {maxPct}, and less as it runs out, down to {minPct}. That mix is a rule of thumb we set by hand. The model did not learn it.",
  "method.s5.forecastDays": "{count}-day",
  "method.s5.spellDays": "{count} dry days",
  "method.s5.p2":
    "Last comes the soil water bucket. Its size is the water your soil can hold in the top {depth}, from {surveyName}, and we assume {soakPct} of forecast rain soaks in. If the bucket sits below the “enough to plant” line, the day's risk is raised, because seed may not sprout before the next rain.",
  "method.leaves.title": "What the model leaves out",
  "method.leaves.1": "Soil temperature, seed depth and crop variety are not modeled.",
  "method.leaves.2":
    "Good sowing days cluster inside the same wet week, so the model has seen fewer truly separate seasons than the count of days suggests.",
  "method.leaves.3": "With {soilName} as an input, the network can learn only from the years that record covers.",
  "method.leaves.4": "The held-back seasons also helped choose the model, so a score on them is a little optimistic.",
  "method.leaves.5": "When the trained network is not available, the calendar uses the look-alike count alone and says so.",

  // ---- the dataset catalogue (catalog.ts)
  "cat.smap.kind": "soil moisture",
  "cat.smap.measures":
    "How much water the soil holds, at the surface and through the root zone, roughly the top 3 feet.",
  "cat.smap.use":
    "Shows when your field runs dry and whether that is changing, and fills the soil water bucket on the planting page.",
  "cat.imerg.kind": "daily rain",
  "cat.imerg.measures": "Rain for every day, estimated from a fleet of satellites and corrected with rain gauges.",
  "cat.imerg.use":
    "Counts dry spells and heavy-rain days, tracks the water trend, and gives the planting model its record of past seasons.",
  "cat.modis.kind": "plant greenness",
  "cat.modis.measures":
    "How green the ground is, every 16 days, anywhere on Earth. Bare soil reads low; a growing crop reads high.",
  "cat.modis.use":
    "Finds the months your field sits bare: a month counts as bare when its usual greenness (NDVI) is under 0.3. VIIRS is the stand-by if the aging Terra satellite stops sending MODIS data.",
  "cat.modis.note": "A 250 m patch of ground every 16 days, from the year 2000.",
  "cat.ecostress.kind": "surface heat",
  "cat.ecostress.measures":
    "How hot the land surface gets and how much water crops and soil give off, from an instrument on the International Space Station.",
  "cat.ecostress.use":
    "Points to heat-stress hot spots within a field. Passes are days to weeks apart and often cloudy, so it backs up other evidence and is never a daily record.",
  "cat.grace.kind": "water storage",
  "cat.grace.measures":
    "Month-by-month change in all the water held in and on the ground, weighed from orbit through tiny shifts in Earth's gravity.",
  "cat.grace.use":
    "Background for the water trend only. One reading spans hundreds of kilometers, so it describes the region, never one field.",
  "cat.srtm.kind": "elevation",
  "cat.srtm.measures": "The height of the land, mapped from the Space Shuttle in February 2000.",
  "cat.srtm.use":
    "Gives your field's slope, one of three parts of the erosion risk, alongside soil type and heavy rain.",
  "cat.power.kind": "daily weather record",
  "cat.power.measures":
    "Daily rain, highs and lows, humidity, wind, sunshine and root-zone soil wetness, from NASA's global weather record.",
  "cat.power.use":
    "Sets your frost window (nights at 32 °F or colder), counts heat days (highs near 90 °F or more) and, for a field you search for, supplies the rain and soil wetness behind its dry-spell and water findings.",
  "cat.power.note": "Daily values since 1981 on a grid about 0.5° wide (roughly 50 km).",
  "cat.hls.kind": "field-scale greenness",
  "cat.hls.measures": "Greenness from Landsat and Sentinel-2 images, combined into one record.",
  "cat.hls.use": "A sharper second look at bare months, fine enough to pick out a single field.",
  "cat.ldas.kind": "modeled soil moisture",
  "cat.ldas.measures": "Soil moisture and rain worked out by NASA land models from weather observations.",
  "cat.ldas.use":
    "Carries the soil-moisture record back before SMAP launched, for the long soil-moisture trend: NLDAS for US fields, GLDAS elsewhere. It also stands in for rain and soil moisture when the satellite record is missing.",
  "cat.blue-marble.kind": "Earth image",
  "cat.blue-marble.measures":
    "A picture of the whole Earth with land relief and ocean depth, the December 2004 edition.",
  "cat.blue-marble.use":
    "The globe on this page and the flight down to your field. It is a picture only: no advice comes from it.",
  "cat.gibs.kind": "satellite pictures",
  "cat.gibs.measures":
    "Satellite pictures of any place on Earth, drawn on request as a map by NASA's Global Imagery Browse Services.",
  "cat.gibs.use":
    "Draws the satellite picture of your field's surroundings on the map outside the six Charlotte-area counties, and in the small locator beside the field pages.",
  "cat.gibs.note": "Pictures are coarse, 250 m to 500 m a pixel, so one field shows as a few pixels at most.",
  "cat.cdl.kind": "crop history",
  "cat.cdl.measures": "The crop grown on each patch of US farmland each year, mapped from satellite images.",
  "cat.cdl.use":
    "Reads your field's crop history and names the rotation you grow now: the starting point for every comparison.",
  "cat.cdl.note": "The crop on a 30 m patch for each year since 2008. Nothing outside the United States.",
  "cat.csb.kind": "field outlines",
  "cat.csb.measures": "Outlines of crop fields across the US, each with its own 15-digit ID.",
  "cat.csb.use":
    "Finds the fields near your address, draws their outlines and gives each one's acres. You can also open a field by its ID.",
  "cat.csb.note":
    "A public copy of the 2024 USDA boundaries that holds almost only Minnesota. Elsewhere the field outline is left out.",
  "cat.ssurgo.kind": "soils",
  "cat.ssurgo.measures":
    "The soil under your field from the national soil survey: its texture, how much water it holds, how easily it erodes and how well it drains.",
  "cat.ssurgo.use": "Sizes the soil water bucket on the planting page and supplies the soil part of the erosion risk.",
  "cat.ssurgo.note": "Soil units drawn on county survey maps. Nothing outside the United States.",
  "cat.nass.kind": "yields and prices",
  "cat.nass.measures": "County crop yields and the prices North Carolina growers were paid, from USDA surveys.",
  "cat.nass.use":
    "Checks our results against real county yields and sets the income score: the 5-year average price times yield. That is gross revenue, not profit.",
  "cat.open-meteo.kind": "weather forecast",
  "cat.open-meteo.measures":
    "The weather forecast for the next 16 days: rain, temperature and how fast the air will dry the soil.",
  "cat.open-meteo.use":
    "Looks ahead for the 14-day planting calendar and the soil water bucket. Online, the forecast is live; offline, the page uses a saved copy.",
  "cat.open-meteo.note": "The next 16 days, for any point on Earth.",
  "cat.open-meteo-elevation.kind": "terrain height and slope",
  "cat.open-meteo-elevation.measures":
    "The height of the land above sea level, from the European Copernicus elevation model.",
  "cat.open-meteo-elevation.use":
    "Gives the slope of a field you search for, which feeds its erosion risk, anywhere on Earth.",
  "cat.open-meteo-elevation.note": "Heights on a 90 m grid.",
  "cat.open-meteo-geocoding.kind": "place search",
  "cat.open-meteo-geocoding.measures":
    "Matches the name of a town, region or country anywhere in the world to a point on the map.",
  "cat.open-meteo-geocoding.use":
    "The place-name search on the first page, for anywhere the US address search does not reach.",
  "cat.open-meteo-geocoding.note": "Place names worldwide, not street addresses.",
  "cat.cocorahs.kind": "rain gauges",
  "cat.cocorahs.measures": "Daily rain measured by volunteers with gauges in their own yards.",
  "cat.cocorahs.use": "A ground check on the satellite rainfall near Charlotte-area fields.",
  "cat.gaez.kind": "crop suitability",
  "cat.gaez.measures":
    "How well a crop suits the local climate and land, from the Food and Agriculture Organization's global study.",
  "cat.gaez.use":
    "Used for Honduras only, where there is no USDA crop or soil record, to compare how well maize and sorghum suit the land.",
  "cat.census-geocoder.kind": "address search",
  "cat.census-geocoder.measures": "Matches a US street address to a point on the map.",
  "cat.census-geocoder.use":
    "The address search on the first page: we match what you type, then look for fields near that point.",
  "cat.census-geocoder.note": "Street addresses in the United States only.",
  "cat.census-tiger.kind": "county outlines",
  "cat.census-tiger.measures": "County boundary lines from the US Census Bureau.",
  "cat.census-tiger.use":
    "The county outlines on every map, simplified and bundled with the site so the maps work without internet.",
};

export const es: Record<keyof typeof en, string> = {
  // ---- the /data page
  "meta.title": "Nuestros datos",
  "meta.description":
    "Cada conjunto de datos de la NASA y el USDA que lee Exo Crop, cada servicio público que consulta en vivo y dónde funciona cada uno, además de cómo funciona la recomendación de siembra y lo que los datos no pueden ver.",
  "page.lede.year":
    "Exo Crop lee registros satelitales y del clima de la NASA desde {year}, y registros agrícolas del USDA, para un campo, y luego los convierte en frases sencillas.",
  "page.lede.noYear":
    "Exo Crop lee décadas de registros satelitales y del clima de la NASA, y registros agrícolas del USDA, para un campo, y luego los convierte en frases sencillas.",
  "page.lede.rest":
    "Esta página nombra cada conjunto de datos y servicio que usa: qué mide cada uno, con qué detalle ve y qué años cubre.",
  "page.sampleNote":
    "Los nombres de los conjuntos de datos y los enlaces son reales. Los años y las resoluciones son valores de ejemplo hasta que se confirme la corrida final de datos.",
  "page.onThisPage": "En esta página",
  "fact.nasa": "Conjuntos de datos de la NASA",
  "fact.record": "Registro más largo de la NASA",
  "fact.usda": "Registros del USDA",
  "fact.live": "Servicios en vivo",
  "jump.live": "Lo que leemos en vivo",
  "jump.scale": "Cuánto terreno cubre una lectura",
  "jump.planting": "Recomendación de siembra",
  "jump.limits": "Lo que no podemos ver",
  "jump.next": "Caso de ejemplo: Honduras",
  "jump.glossary": "Palabras de ciencia",
  "marker.one": "{name} ({count} campo)",
  "marker.other": "{name} ({count} campos)",
  "refs.title": "Guías que también citan los campos de ejemplo",
  "refs.lede": "Guías de referencia, no datos, usadas para los datos de cultivos detrás de los puntajes de rotación.",
  "live.eyebrow": "En vivo",
  "live.title": "Lo que leemos en vivo, y dónde funciona",
  "live.lede":
    "Busque cualquier lugar de la Tierra y la aplicación consulta estos servicios públicos, sin cuenta ni clave. Cada uno aparece con la parte del mundo para la que responde.",
  "scale.eyebrow": "Escala",
  "scale.title": "Cuánto terreno cubre una lectura",
  "scale.lede": "Una lectura cubre mucho más que un campo. Aquí se dibuja a escala.",
  "planting.eyebrow": "Método",
  "planting.title": "Cómo funciona la recomendación de siembra",
  "planting.lede":
    "Dos métodos estiman la probabilidad de que un período seco siga a la siembra: un conteo de temporadas parecidas y una pequeña red neuronal. Ambos se prueban con años que nunca vieron.",
  "limits.eyebrow": "Límites",
  "limits.title": "Lo que no podemos ver",
  "limits.lede": "Dónde los datos son imprecisos y qué dejamos fuera. Preferimos decirlo antes que ocultarlo.",
  "glossary.eyebrow": "Glosario",
  "glossary.title": "Palabras de ciencia en lenguaje sencillo",
  "glossary.lede": "Los términos que encontrará en las páginas del campo, lo más cortos que pudimos hacerlos.",
  "glossary.empty": "El archivo del glosario no tiene términos, así que todavía no hay nada que mostrar aquí.",

  // ---- dataset groups
  "group.nasa.title": "Satélites y modelos de la NASA",
  "group.nasa.lede":
    "La resolución es el tamaño de una lectura en el terreno. Los años son el período que cubre cada registro.",
  "group.usda.title": "Registros del USDA",
  "group.usda.lede":
    "Qué se cultivó en su campo, cómo es el suelo, y cuánto rinden y a cuánto se venden los cultivos cerca de usted.",
  "group.other.eyebrow": "Más fuentes",
  "group.other.title": "Pronóstico, búsqueda, verificación en el terreno y mapas",
  "group.other.jump": "Pronóstico y mapas",
  "group.other.lede":
    "La mirada hacia adelante, la búsqueda de lugares, el terreno, las verificaciones en el campo y las líneas con las que se dibujan los mapas.",

  // ---- where a dataset shows up
  "place.bare-months": "Meses sin cobertura",
  "place.risky-seasons": "Temporadas de riesgo",
  "place.water-trend": "Tendencia del agua",
  "place.erosion": "Riesgo de erosión",
  "place.frost": "Período de heladas",
  "place.evidence": "Evidencia de la rotación",
  "place.answers": "Respuestas guardadas",
  "where.thisPage": "Esta página",
  "where.flight": "El vuelo hasta su campo",
  "where.mapOutside": "El mapa fuera de los seis condados",
  "where.locator": "El localizador del campo",
  "where.findField": "Encuentre su campo",
  "where.whenToPlant": "Cuándo sembrar",
  "where.searched": "Campos que usted busca",
  "where.everyMap": "Todos los mapas",

  // ---- live coverage
  "coverage.global": "En todo el mundo",
  "coverage.us": "Solo Estados Unidos",
  "coverage.minnesota": "Solo Minnesota",

  // ---- the dataset list
  "list.newTab": " (se abre en una pestaña nueva)",
  "list.readLive": "Se lee en vivo: {coverage}",
  "list.alsoCited": "También citado como",
  "list.measures": "Qué mide",
  "list.planned": "Uso previsto",
  "list.uses": "Cómo lo usa Exo Crop",
  "list.uncited":
    "Ninguno de los campos de ejemplo cita todavía este conjunto de datos, así que el nombre y los años vienen de nuestras propias notas.",
  "list.resolution": "Resolución",
  "list.years": "Años",
  "list.whereSeen": "Dónde lo ve",
  "list.notStated": "No indicado",
  "list.dataset": "Conjunto de datos",
  "list.yearsCovered": "Años cubiertos",
  "list.resolutionYears": "Resolución y años",
  "list.cutOff.begin": "Las barras empiezan en",
  "list.cutOff.one":
    "{names} empieza antes, así que la barra se corta en el borde izquierdo; los años completos se muestran al lado.",
  "list.cutOff.other":
    "{names} empiezan antes, así que la barra se corta en el borde izquierdo; los años completos se muestran al lado.",
  "list.refs.label": "Guías y referencias",

  // ---- the live services table
  "live.empty":
    "Todavía no hay ningún servicio en vivo en el catálogo, así que no hay nada que mostrar aquí. Los campos de ejemplo funcionan sin ellos.",
  "live.caption":
    "Servicios públicos que la aplicación lee en vivo: qué aporta cada uno a su campo, dónde funciona y su dirección",
  "live.col.service": "Servicio",
  "live.col.gives": "Qué aporta a su campo",
  "live.col.where": "Dónde funciona",
  "live.col.address": "Dirección, con enlace a su documentación",
  "live.outside":
    "Fuera de Estados Unidos la aplicación no tiene historial de cultivos ni estudio de suelos, porque el USDA Cropland Data Layer y el estudio de suelos SSURGO cubren solo Estados Unidos y los contornos de campos en vivo llegan poco más allá de Minnesota. Para un lugar de allá, esas partes dicen “No hay datos suficientes” en lugar de adivinar; la lluvia, la temperatura, el verdor, la pendiente y el pronóstico siguen viniendo de los servicios mundiales de arriba.",
  "live.frozenCount":
    "Los {count} campos de ejemplo de EE. UU. y Centroamérica son archivos congelados, así que la demostración funciona sin internet. Un lugar que usted busca se lee en vivo, lo que necesita conexión a internet, y si un servicio no funciona o no tiene nada para ese lugar, esa parte también dice “No hay datos suficientes”.",
  "live.frozen":
    "Los campos de ejemplo de EE. UU. y Centroamérica son archivos congelados, así que la demostración funciona sin internet. Un lugar que usted busca se lee en vivo, lo que necesita conexión a internet, y si un servicio no funciona o no tiene nada para ese lugar, esa parte también dice “No hay datos suficientes”.",

  // ---- the hero
  "hero.eyebrow": "Métodos",
  "hero.title": "Nuestros datos",

  // ---- resolution scale
  "scale.mark.finer": "Más pequeño que un campo",
  "scale.mark.similar": "Casi del tamaño de un campo",
  "scale.mark.coarser": "Más ancho que un campo: verifique en el terreno",
  "scale.empty":
    "Menos de tres de los conjuntos de datos de esta lista indican una resolución en metros o kilómetros, así que no hay nada que comparar en una escala. La resolución de cada conjunto de datos aparece junto a él, más arriba.",
  "scale.title.finer": "{finer} de estos {total} registros ven detalles más pequeños que un campo.",
  "scale.title.finerCoarser":
    "{finer} de estos {total} registros ven detalles más pequeños que un campo; {coarser} solo ven un área más amplia.",
  "scale.title.plain": "Cuánto terreno cubre una lectura, registro por registro.",
  "scale.band.about": "unos {size} de ancho",
  "scale.band.range": "de {from} a {to} de ancho",
  "scale.acres.range": "{from} a {to} acres",
  "scale.acres.one": "{count} acres",
  "scale.note.base":
    "Resoluciones tal como se indican para cada conjunto de datos en esta página; cuando es un rango, se dibuja el extremo más grueso.",
  "scale.note.degrees": "Las lecturas dadas en grados se convierten a unos 111 km por grado.",
  "scale.note.width":
    "El ancho del campo supone un campo cuadrado de {acres}, el tamaño de los campos de ejemplo de la zona de Charlotte (de unos {from} a {to} de ancho).",
  "scale.note.unplaced": "No aparecen en la escala porque no se dan como una distancia: {list}.",
  "scale.subtitle": "Tamaño de una lectura en el terreno. Cada paso de la escala es 10 veces mayor.",
  "diagram.swipe": "Deslice hacia los lados para ver todo el diagrama.",
  "scale.band.label": "Campos de ejemplo cerca de Charlotte",
  "scale.covers": "Una lectura cubre",
  "scale.about": "unos {size}",

  // ---- "What we can't see"
  "limits.revenue.lead": "Ingreso bruto, no ganancia.",
  "limits.revenue.body":
    "El puntaje de ingreso es el precio promedio de cinco años multiplicado por el rendimiento de cada cultivo. No incluye lo que usted gasta en semilla, fertilizante, combustible, mano de obra y maquinaria, así que un puntaje alto no es una promesa de dinero en su bolsillo.",
  "limits.satellites.lead": "Los satélites ven kilómetros, no el cerco de su parcela: verifique en el terreno.",
  "limits.satellites.a":
    "Un solo campo es mucho más pequeño que una lectura de satélite, así que las cifras describen el terreno a su alrededor, no su tierra exacta.",
  "limits.satellites.covers": "Una lectura cubre:",
  "limits.satellites.b": "Recorra el campo y consulte a su técnico de extensión agrícola antes de actuar.",
  "limits.size.smap": "humedad del suelo (SMAP)",
  "limits.size.imerg": "lluvia (IMERG)",
  "limits.size.grace": "agua almacenada (GRACE-FO)",
  "limits.history.lead": "Su historial de cultivos es una estimación satelital.",
  "limits.history.body":
    "El cultivo de cada año viene del USDA Cropland Data Layer, que identifica los cultivos por su aspecto desde el espacio. Un año puede estar mal identificado, y lo que usted realmente sembró puede ser distinto. Si es así, la rotación que le indicamos también lo será.",
  "limits.glance.lead": "Algunos instrumentos solo echan un vistazo.",
  "limits.glance.body":
    "Los pasos de ECOSTRESS están separados por días o semanas y muchos están nublados, así que señala puntos calientes pero nunca da un registro diario. GRACE-FO describe una región, no un campo, y no tiene lecturas de julio de 2017 a mayo de 2018, cuando terminó el primer par de satélites y empezó el siguiente.",
  "limits.model.lead": "El modelo de siembra deja cosas fuera.",
  "limits.model.body":
    "No modela la temperatura del suelo, la profundidad de la semilla ni la variedad del cultivo. Los buenos días de siembra se agrupan en la misma semana lluviosa, así que ha visto menos temporadas distintas de lo que sugiere el número de días. El pronóstico llega a 16 días, así que el riesgo más lejano se apoya solo en temporadas pasadas.",
  "limits.score.lead": "Un puntaje ordena sus opciones. No pronostica su rendimiento.",
  "limits.score.body":
    "Cada rotación se puntúa frente a las demás para su campo con evidencia de la NASA y el USDA y una tabla de datos de cultivos. Los puntajes le ayudan a comparar. No dicen nada seguro sobre la próxima temporada.",
  "limits.outside.lead": "Fuera de Estados Unidos, partes de la página de su campo quedan en blanco.",
  "limits.outside.body":
    "El USDA Cropland Data Layer y el estudio de suelos SSURGO cubren solo Estados Unidos, y los contornos de campos en vivo cubren poco más allá de Minnesota. Para un lugar en otra parte, el historial de cultivos y el estudio de suelos dicen “No hay datos suficientes” en lugar de adivinar. La lluvia, la temperatura, el verdor, la pendiente y el pronóstico siguen viniendo de servicios que funcionan en todo el mundo.",
  "limits.honduras.lead": "Honduras es una estimación más gruesa.",
  "limits.honduras.a":
    "El USDA Cropland Data Layer no cubre Honduras, así que allí no hay historial de cultivos a nivel de campo: la página de Honduras supone maíz todos los años.",
  "limits.honduras.gaez": "La aptitud de los cultivos viene de los mapas FAO GAEZ, que ven",

  // ---- the Honduras card on /data
  "showcase.eyebrow": "Caso de ejemplo",
  "showcase.title": "Productores de maíz en Choluteca, Honduras",
  "showcase.lede":
    "El mismo método, aplicado a un lugar con muchos menos datos. Exo Crop tiene una primera mirada a una finca de maíz cerca de Choluteca. Usa los mismos datos de la NASA y da a cada estrategia la misma explicación en cinco partes: por qué se sugirió, la evidencia, los beneficios, las lagunas y qué verificar en el terreno.",
  "showcase.chip.coarse": "Estimación más gruesa: aquí no hay historial de cultivos a nivel de campo",
  "showcase.chip.sample": "Valores de ejemplo por ahora",
  "showcase.button": "Ver la página de Honduras",
  "showcase.strategies.one": "La estrategia que cubre",
  "showcase.strategies.other": "{count} estrategias que compara",
  "showcase.none": "El archivo de Honduras todavía no lista estrategias, así que no hay nada que comparar aquí.",
  "showcase.where": "Dónde",
  "showcase.size": "Tamaño",
  "showcase.acres": "{count} acres",

  // ---- the globe on /data
  "globe.drag": "Arrastre para girar el globo.",
  "globe.dots": "Los puntos marcan dónde están los campos de ejemplo: {list}.",
  "globe.credit": "Imagen de la Tierra:",
  "globe.honduras": "Caso de ejemplo: Honduras",

  // ---- "How the planting advice works"
  "method.days": "{count} días",
  "method.dry.title": "Un período seco dañino",
  "method.dry.days": "{count} o más días",
  "method.dry.a": "seguidos con menos de",
  "method.dry.b": "de lluvia por día, que empiezan dentro de",
  "method.dry.c": "después de la siembra.",
  "method.win.title": "Lo que lee el modelo y lo que se le pregunta",
  "method.win.sub": "Días antes y después de un día de siembra, dibujados a escala.",
  "method.win.aria":
    "Una línea de tiempo de {total} días. Los {history} días antes del día de siembra se dividen en cuatro ventanas que lee el modelo: {windows}. Los {horizon} días después del día de siembra son el panorama: se le pregunta al modelo si allí empieza una racha de {spell} días secos.",
  "method.win.range": "de {to} a {from} días atrás",
  "method.win.reads": "Lee los últimos {count} días",
  "method.win.asked": "Se le pregunta por los próximos {count}",
  "method.win.spell": "Un período seco:",
  "method.win.spellDays": "{count} días secos",
  "method.win.before": "días antes de la siembra",
  "method.win.sowing": "Día de siembra",
  "method.win.after": "días después",
  "method.win.in4.t": "En cada una de las cuatro ventanas",
  "method.win.in4.d": "La lluvia total y la humedad promedio del suelo en la zona de raíces.",
  "method.win.last14.t": "De los últimos 14 días",
  "method.win.last14.d":
    "La humedad del suelo de hoy y cómo cambió, el número de días secos, la temperatura máxima más alta y qué tan seco estuvo el aire.",
  "method.win.all.t": "De los {count} días",
  "method.win.all.d": "La racha más larga de días secos.",
  "method.win.cal.t": "Del calendario",
  "method.win.cal.d": "La época del año y qué tan lejos está la fecha del inicio habitual de la temporada.",
  "method.win.note": "Ventanas y umbrales tal como están definidos en el código del modelo.",
  "method.split.empty":
    "Todavía no tenemos los años del registro de lluvia, así que no podemos dibujar de qué temporadas aprenden los métodos y cuáles se reservan. La división en sí es fija: las temporadas desde {year} se reservan para la prueba.",
  "method.split.soilRecord": "el registro de humedad del suelo",
  "method.split.before": "Antes de {name}",
  "method.split.earlyWho": "Demasiado temprano para encontrar buenos días de siembra, así que aquí se aprende poco.",
  "method.split.learn": "Años de aprendizaje",
  "method.split.bothWho": "Aquí aprenden ambos métodos.",
  "method.split.held": "Reservados",
  "method.split.scored": "Aquí se puntúan ambos.",
  "method.split.title": "Ambos métodos se puntúan con temporadas que nunca vieron",
  "method.split.sub": "Cada bloque es un año de registro, de {first} a {last}.",
  "method.split.satSoil": "la humedad del suelo satelital",
  "method.split.note":
    "Las temporadas desde {year} se reservan, como se define en el código de entrenamiento. Con {name} como entrada de humedad del suelo, la red solo puede aprender de los años que cubre ese registro.",
  "method.names.rain": "el registro satelital de lluvia",
  "method.names.soil": "la humedad del suelo satelital",
  "method.names.heat": "el registro del clima de la NASA",
  "method.names.forecast": "el pronóstico del tiempo",
  "method.names.survey": "el estudio de suelos",
  "method.s1.title": "Marcar los buenos días de siembra en el registro",
  "method.s1.p1":
    "Al recorrer el registro hacia atrás, marcamos cada día que parecía bueno para sembrar: al menos {rainMm} de lluvia en los últimos {rainDays}, y una zona de raíces que no esté en el {percentile} más seco del propio registro de ese lugar. Luego miramos qué pasó después de cada uno de esos días: ¿empezó un período seco dañino dentro de {horizon}, o no?",
  "method.s1.p2":
    "Solo cuentan los meses en que se siembra. Alrededor de Charlotte son de marzo a junio y de septiembre a noviembre.",
  "method.s2.title": "Contar las temporadas parecidas",
  "method.s2.p1":
    "Primero va el método sencillo. Para una fecha del calendario, tomamos cada año pasado y miramos las dos semanas alrededor de esa fecha, {days} a cada lado. Contamos los años en que a un buen día de siembra le siguió un período seco. De aquí viene la frase “en X de los últimos Y años” de la página de siembra.",
  "method.s2.p2":
    "Cada año cuenta una sola vez, así que un año lluvioso lleno de buenos días no puede ganarle a uno seco. Con pocos años parecidos, el conteo se acerca al promedio de largo plazo de ese lugar, así que dos años de registro nunca pueden dar 0% ni 100%. Menos de {minYears} años parecidos se marca como confianza baja.",
  "method.s3.title": "Dejar que una pequeña red neuronal lea los últimos 60 días",
  "method.s3.layers": "{a} y {b}",
  "method.s3.p1":
    "El segundo método es una pequeña red neuronal, con dos capas ocultas de {layers} unidades. Mientras que el conteo de años parecidos solo conoce la fecha, la red lee cómo fueron realmente los últimos {history}: {inputs} números en total. La lluvia viene de {rainName}, la humedad de la zona de raíces de {soilName}, y el calor y el aire seco de {heatName}.",
  "method.s3.p2":
    "Su resultado se ajusta para que los porcentajes signifiquen lo que dicen, usando bloques de años dentro del período de aprendizaje. Un segundo tipo de modelo, gradient boosting, se entrena con las mismas temporadas como verificación cruzada; nos quedamos con la red a menos que la verificación cruzada puntúe claramente mejor en las temporadas reservadas.",
  "method.s4.title": "Probar ambos con temporadas que nunca vieron",
  "method.s4.p1":
    "Ambos métodos aprenden solo de las temporadas anteriores a {testFrom}. Las temporadas de {testRange} se reservan: ninguno de los dos métodos aprende de ellas. Las usamos para puntuar ambos métodos y también para decidir si el modelo de verificación cruzada reemplaza a la red (debe superar a la red por un margen claro en esas mismas temporadas). Donde ambas regiones tienen datos, una red entrenada solo con la zona de Charlotte también se puntúa en Honduras: un lugar que nunca vio, no solo años.",
  "method.s4.range": "{from} a {to}",
  "method.s4.brier.t": "Puntaje de Brier",
  "method.s4.brier.d": "La diferencia cuadrática promedio entre la probabilidad que dimos y lo que ocurrió. Cero es perfecto.",
  "method.s4.skill.t": "Puntaje de habilidad de Brier",
  "method.s4.skill.d":
    "Cuánto mejor lo hace la red que el conteo de años parecidos. Por encima de cero, la red aporta algo. En cero o menos, no aporta nada y el conteo de años parecidos daría lo mismo.",
  "method.s4.rel.t": "Confiabilidad",
  "method.s4.rel.d":
    "Cuando decimos 30%, un período seco debería seguir unas 3 veces de cada 10. Lo verificamos en {bands} franjas de riesgo.",
  "method.s4.noScore":
    "No citamos un puntaje de prueba en esta página. El puntaje de la última corrida está escrito junto a la recomendación de siembra de cada campo, bajo “¿Qué tan seguros estamos?”.",
  "method.s4.sample":
    " Los campos de ejemplo tienen valores de ejemplo, así que un puntaje que se muestre allí no es un resultado de prueba real.",
  "method.s4.link": "Cuándo sembrar: {name}",
  "method.s5.title": "Agregar el pronóstico y la cubeta de agua del suelo",
  "method.s5.p1":
    "Las temporadas pasadas dan a cada uno de los próximos {days} un riesgo inicial. El pronóstico de {forecastDays} de {forecastName} lo mueve: una racha de {spellDays} en el pronóstico sube el riesgo con fuerza. El pronóstico pesa más cuanto más de él queda por delante del día de siembra, hasta {maxPct}, y menos a medida que se acaba, hasta {minPct}. Esa mezcla es una regla práctica que fijamos a mano. El modelo no la aprendió.",
  "method.s5.forecastDays": "{count} días",
  "method.s5.spellDays": "{count} días secos",
  "method.s5.p2":
    "Por último viene la cubeta de agua del suelo. Su tamaño es el agua que su suelo puede retener en los primeros {depth}, según {surveyName}, y suponemos que {soakPct} de la lluvia pronosticada se infiltra. Si la cubeta queda por debajo de la línea de “suficiente para sembrar”, el riesgo del día aumenta, porque la semilla puede no germinar antes de la próxima lluvia.",
  "method.leaves.title": "Lo que el modelo deja fuera",
  "method.leaves.1": "La temperatura del suelo, la profundidad de la semilla y la variedad del cultivo no se modelan.",
  "method.leaves.2":
    "Los buenos días de siembra se agrupan dentro de la misma semana lluviosa, así que el modelo ha visto menos temporadas realmente distintas de lo que sugiere el conteo de días.",
  "method.leaves.3": "Con {soilName} como entrada, la red solo puede aprender de los años que cubre ese registro.",
  "method.leaves.4":
    "Las temporadas reservadas también ayudaron a elegir el modelo, así que un puntaje en ellas es un poco optimista.",
  "method.leaves.5":
    "Cuando la red entrenada no está disponible, el calendario usa solo el conteo de años parecidos y lo dice.",

  // ---- the dataset catalogue (catalog.ts)
  "cat.smap.kind": "humedad del suelo",
  "cat.smap.measures":
    "Cuánta agua retiene el suelo, en la superficie y a lo largo de la zona de raíces, más o menos los primeros 3 pies.",
  "cat.smap.use":
    "Muestra cuándo se seca su campo y si eso está cambiando, y llena la cubeta de agua del suelo en la página de siembra.",
  "cat.imerg.kind": "lluvia diaria",
  "cat.imerg.measures": "La lluvia de cada día, estimada con una flota de satélites y corregida con pluviómetros.",
  "cat.imerg.use":
    "Cuenta los períodos secos y los días de lluvia fuerte, sigue la tendencia del agua y le da al modelo de siembra su registro de temporadas pasadas.",
  "cat.modis.kind": "verdor de las plantas",
  "cat.modis.measures":
    "Qué tan verde está el terreno, cada 16 días, en cualquier parte de la Tierra. El suelo desnudo da un valor bajo; un cultivo en crecimiento, uno alto.",
  "cat.modis.use":
    "Encuentra los meses en que su campo queda sin cobertura: un mes cuenta como sin cobertura cuando su verdor habitual (NDVI) es menor que 0.3. VIIRS es el respaldo si el satélite Terra, ya envejecido, deja de enviar datos de MODIS.",
  "cat.modis.note": "Un trozo de terreno de 250 m cada 16 días, desde el año 2000.",
  "cat.ecostress.kind": "calor de la superficie",
  "cat.ecostress.measures":
    "Qué tan caliente se pone la superficie del terreno y cuánta agua sueltan los cultivos y el suelo, medido con un instrumento en la Estación Espacial Internacional.",
  "cat.ecostress.use":
    "Señala puntos calientes de estrés por calor dentro de un campo. Los pasos están separados por días o semanas y a menudo hay nubes, así que respalda otra evidencia y nunca es un registro diario.",
  "cat.grace.kind": "agua almacenada",
  "cat.grace.measures":
    "El cambio mes a mes de toda el agua que hay en el suelo y sobre él, pesada desde la órbita por medio de pequeños cambios en la gravedad de la Tierra.",
  "cat.grace.use":
    "Solo sirve de contexto para la tendencia del agua. Una lectura abarca cientos de kilómetros, así que describe la región, nunca un solo campo.",
  "cat.srtm.kind": "elevación",
  "cat.srtm.measures": "La altura del terreno, mapeada desde el transbordador espacial en febrero de 2000.",
  "cat.srtm.use":
    "Da la pendiente de su campo, una de las tres partes del riesgo de erosión, junto con el tipo de suelo y la lluvia fuerte.",
  "cat.power.kind": "registro diario del clima",
  "cat.power.measures":
    "Lluvia diaria, máximas y mínimas, humedad, viento, sol y humedad del suelo en la zona de raíces, del registro climático global de la NASA.",
  "cat.power.use":
    "Define su período de heladas (noches a 32 °F o menos), cuenta los días de calor (máximas cercanas a 90 °F o más) y, para un campo que usted busca, aporta la lluvia y la humedad del suelo detrás de sus hallazgos de períodos secos y de agua.",
  "cat.power.note": "Valores diarios desde 1981 en una cuadrícula de unos 0.5° de ancho (unos 50 km).",
  "cat.hls.kind": "verdor a escala de campo",
  "cat.hls.measures": "El verdor medido con imágenes de Landsat y Sentinel-2, combinadas en un solo registro.",
  "cat.hls.use": "Una segunda mirada más nítida a los meses sin cobertura, lo bastante fina para distinguir un solo campo.",
  "cat.ldas.kind": "humedad del suelo modelada",
  "cat.ldas.measures":
    "Humedad del suelo y lluvia calculadas por modelos de superficie terrestre de la NASA a partir de observaciones del clima.",
  "cat.ldas.use":
    "Extiende el registro de humedad del suelo hacia atrás, a antes del lanzamiento de SMAP, para la tendencia larga de humedad del suelo: NLDAS para campos de EE. UU., GLDAS en el resto. También sustituye la lluvia y la humedad del suelo cuando falta el registro satelital.",
  "cat.blue-marble.kind": "imagen de la Tierra",
  "cat.blue-marble.measures":
    "Una imagen de toda la Tierra con el relieve del terreno y la profundidad del océano, la edición de diciembre de 2004.",
  "cat.blue-marble.use":
    "El globo de esta página y el vuelo hasta su campo. Es solo una imagen: de ella no sale ninguna recomendación.",
  "cat.gibs.kind": "imágenes de satélite",
  "cat.gibs.measures":
    "Imágenes de satélite de cualquier lugar de la Tierra, dibujadas a pedido como un mapa por los Global Imagery Browse Services de la NASA.",
  "cat.gibs.use":
    "Dibuja la imagen de satélite de los alrededores de su campo en el mapa fuera de los seis condados de la zona de Charlotte, y en el pequeño localizador junto a las páginas del campo.",
  "cat.gibs.note":
    "Las imágenes son gruesas, de 250 m a 500 m por píxel, así que un campo se ve como unos pocos píxeles a lo sumo.",
  "cat.cdl.kind": "historial de cultivos",
  "cat.cdl.measures":
    "El cultivo sembrado cada año en cada parcela de tierra agrícola de EE. UU., mapeado con imágenes de satélite.",
  "cat.cdl.use":
    "Lee el historial de cultivos de su campo y nombra la rotación que usted siembra ahora: el punto de partida de cada comparación.",
  "cat.cdl.note": "El cultivo en una parcela de 30 m de cada año desde 2008. Nada fuera de Estados Unidos.",
  "cat.csb.kind": "contornos de campos",
  "cat.csb.measures": "Contornos de campos de cultivo en todo EE. UU., cada uno con su propio ID de 15 dígitos.",
  "cat.csb.use":
    "Encuentra los campos cerca de su dirección, dibuja sus contornos y da los acres de cada uno. También puede abrir un campo por su ID.",
  "cat.csb.note":
    "Una copia pública de los límites del USDA de 2024 que contiene casi solo Minnesota. En otros lugares se omite el contorno del campo.",
  "cat.ssurgo.kind": "suelos",
  "cat.ssurgo.measures":
    "El suelo bajo su campo según el estudio nacional de suelos: su textura, cuánta agua retiene, qué tan fácilmente se erosiona y qué tan bien drena.",
  "cat.ssurgo.use":
    "Define el tamaño de la cubeta de agua del suelo en la página de siembra y aporta la parte del suelo en el riesgo de erosión.",
  "cat.ssurgo.note": "Unidades de suelo dibujadas en mapas de estudios por condado. Nada fuera de Estados Unidos.",
  "cat.nass.kind": "rendimientos y precios",
  "cat.nass.measures":
    "Rendimientos de cultivos por condado y los precios que se pagaron a los productores de Carolina del Norte, según encuestas del USDA.",
  "cat.nass.use":
    "Compara nuestros resultados con rendimientos reales por condado y define el puntaje de ingreso: el precio promedio de 5 años multiplicado por el rendimiento. Eso es ingreso bruto, no ganancia.",
  "cat.open-meteo.kind": "pronóstico del tiempo",
  "cat.open-meteo.measures":
    "El pronóstico del tiempo para los próximos 16 días: lluvia, temperatura y qué tan rápido el aire secará el suelo.",
  "cat.open-meteo.use":
    "Mira hacia adelante para el calendario de siembra de 14 días y la cubeta de agua del suelo. Con internet, el pronóstico es en vivo; sin internet, la página usa una copia guardada.",
  "cat.open-meteo.note": "Los próximos 16 días, para cualquier punto de la Tierra.",
  "cat.open-meteo-elevation.kind": "altura y pendiente del terreno",
  "cat.open-meteo-elevation.measures":
    "La altura del terreno sobre el nivel del mar, del modelo europeo de elevación Copernicus.",
  "cat.open-meteo-elevation.use":
    "Da la pendiente de un campo que usted busca, lo que alimenta su riesgo de erosión, en cualquier parte de la Tierra.",
  "cat.open-meteo-elevation.note": "Alturas en una cuadrícula de 90 m.",
  "cat.open-meteo-geocoding.kind": "búsqueda de lugares",
  "cat.open-meteo-geocoding.measures":
    "Relaciona el nombre de un pueblo, una región o un país de cualquier parte del mundo con un punto en el mapa.",
  "cat.open-meteo-geocoding.use":
    "La búsqueda por nombre de lugar en la primera página, para cualquier sitio al que no llega la búsqueda de direcciones de EE. UU.",
  "cat.open-meteo-geocoding.note": "Nombres de lugares de todo el mundo, no direcciones de calles.",
  "cat.cocorahs.kind": "pluviómetros",
  "cat.cocorahs.measures": "Lluvia diaria medida por voluntarios con pluviómetros en sus propios patios.",
  "cat.cocorahs.use": "Una verificación en tierra de la lluvia satelital cerca de los campos de la zona de Charlotte.",
  "cat.gaez.kind": "aptitud de cultivos",
  "cat.gaez.measures":
    "Qué tan bien se adapta un cultivo al clima y a la tierra de la zona, según el estudio global de la Organización de las Naciones Unidas para la Alimentación y la Agricultura.",
  "cat.gaez.use":
    "Se usa solo para Honduras, donde no hay registro de cultivos ni de suelos del USDA, para comparar qué tan bien se adaptan el maíz y el sorgo a la tierra.",
  "cat.census-geocoder.kind": "búsqueda de direcciones",
  "cat.census-geocoder.measures": "Relaciona una dirección de calle de EE. UU. con un punto en el mapa.",
  "cat.census-geocoder.use":
    "La búsqueda de direcciones en la primera página: buscamos lo que usted escribe y luego ubicamos campos cerca de ese punto.",
  "cat.census-geocoder.note": "Solo direcciones de calles de Estados Unidos.",
  "cat.census-tiger.kind": "contornos de condados",
  "cat.census-tiger.measures": "Líneas de límites de condados de la Oficina del Censo de EE. UU.",
  "cat.census-tiger.use":
    "Los contornos de condados de cada mapa, simplificados e incluidos con el sitio para que los mapas funcionen sin internet.",
};
