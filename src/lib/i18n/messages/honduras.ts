// UI copy for the "honduras" namespace. Keys are used as t("honduras.<key>").
// `es` must have every key of `en` (the type checks it). Placeholders: {name}.
// Covers src/components/honduras/** and src/app/[lang]/honduras/page.tsx. The finding headlines, strategy
// names, benefits and the rest of the field file's own text come from the data layer, not from here.

export const en = {
  // ---- the page (/honduras)
  "page.meta.title": "Honduras sample case",
  "page.meta.description":
    "The same method as Exo Crop's Charlotte-area fields, with coarser data: what NASA satellites show over a maize plot in Choluteca, Honduras, and three ways to farm it.",
  "page.empty.title": "The Honduras sample case",
  "page.empty.body":
    "We could not load the Honduras figures, so there is nothing to show here yet. The Charlotte-area fields still work.",
  "page.find": "Find your field",
  "page.footer":
    "Honduras figures are a coarser estimate with no field-level crop history. Check them with your local extension technician.",

  // ---- the hero
  "hero.place": "Place",
  "hero.coords": "Coordinates",
  "hero.plotSize": "Plot size",
  "hero.growNow": "What you grow now",
  "hero.assumed": "{label} (assumed)",
  "hero.chip": "Sample case · {place}",
  "hero.sample": "Sample values",
  "hero.title": "The dry corridor, read from orbit",
  "hero.lede":
    "The same method as the Charlotte-area fields, with coarser data, for maize growers in {pin}: what NASA satellites see over one plot, and three ways to farm it.",
  "hero.open": "Open the {pin} field",
  "hero.data": "How the data works",
  "hero.alt": "NASA satellite picture of the land around {pin}, Honduras, in true color",
  "hero.locator": "Locator map of Central America with {pin}, Honduras marked",
  "hero.locatorAt": "Locator map of Central America with {pin}, Honduras marked at {coordinates}",
  "hero.caption.picture":
    "{caption}. The pin marks the field point; one pixel is about 250 m, so the picture shows the land around the field, not its boundary.",
  "hero.caption.locator": "Locator drawn from simplified coastlines, not a measured map.",
  "hero.pin": "Pin:",
  "hero.truecolor": "NASA GIBS · MODIS Terra true color · Feb 10, 2026",
  "locator.caribbean": "CARIBBEAN SEA",
  "locator.pacific": "PACIFIC OCEAN",
  "locator.honduras": "HONDURAS",
  "locator.west": "W",
  "locator.north": "N",

  // ---- the coarse-data band and the closing band
  "banner.aria": "About these figures",
  "banner.eyebrow": "Read this first",
  "banner.title": "We assume maize every year",
  "banner.sample.lead": "Sample values:",
  "banner.sample.body": "placeholders until the final NASA data run.",
  "closing.eyebrow": "Beyond Choluteca",
  "closing.title": "Same method, any field",
  "closing.body":
    "Nothing here is specific to this plot. Exo Crop reads NASA satellite data for any point it has data for, and says plainly where it has none.",
  "closing.find": "Find your field",
  "closing.data": "Our data",

  // ---- a year in the dry corridor
  "year.eyebrow": "The year, month by month",
  "year.title": "A year in the dry corridor",
  "year.lede":
    "Five findings for this plot from NASA POWER and other public data, told in the order the year brings them. Each one names its source; the bare-months finding rests on the usual crop calendar, not a satellite reading.",
  "year.found":
    "{found} of {total} findings are on file for this plot. The others show “Not enough data” above.",
  "ribbon.aria": "The year, January to December",
  "ribbon.month": "{month}: {steps}",
  "ribbon.step": "step {n}",
  "ribbon.none": "{month}: no step",
  "ribbon.stepLabel": "Step {n}: {headline}",
  "ribbon.caption": "Numbered dots mark the months each step is about.",
  "months.to": "{from} to {to}",
  "months.all": "All year",
  "topic.bare-months": "Bare soil",
  "topic.erosion": "Erosion",
  "topic.risky-seasons": "Dry spells",
  "topic.water-trend": "Rainfall trend",
  "topic.frost": "Heat and frost",
  "chapter.step": "Step",
  "chapter.ofTotal": "of {total}",
  "chapter.confidence": "Confidence:",
  "chapter.confidence.high": "High",
  "chapter.confidence.medium": "Medium",
  "chapter.confidence.low": "Low",
  "chapter.noFrost": "No frost",
  "chapter.nothing": "{topic}: nothing on file for this plot",
  "chapter.unknownChart": "This finding comes with a kind of chart the site cannot draw yet.",

  // ---- three ways to farm this plot
  "strategies.eyebrow": "What you could grow",
  "strategies.title": "Three ways to farm this plot",
  "strategies.lede":
    "What you grow now, and two options, scored the same way. Scores are rough, relative estimates, not forecasts: they show which way each option leans, not what you will harvest.",
  "strategies.colorKey": "Color key for the season bars",
  "strategies.maize": "Maize",
  "strategies.few.one":
    "One way is on file for this plot; Exo Crop compares at least three, including what you grow now.",
  "strategies.few.two":
    "Two ways are on file for this plot; Exo Crop compares at least three, including what you grow now.",
  "strategies.note":
    "We have no source for Income and Pests, and no Honduran price data is used, so check those two with your local extension technician. Satellites see kilometers, not your fence line: check locally.",
  "strategies.empty": "We have no ways of farming this plot to compare yet.",
  "card.current": "What you grow now",
  "card.option": "Option to consider",
  "card.coverCrop": "What is a cover crop?",
  "card.nitrogen": "What is nitrogen fixing?",
  "card.twoYears": "Over two years",
  "card.windows": "Typical planting and harvest windows",
  "card.scores": "How it scores",
  "card.scoresNote": "Out of 100, higher is better on every row (a low Erosion score means more erosion risk).",
  "card.baseline": "The thin line marks {name}, what you grow now.",
  "card.gain": "What you gain",
  "card.unknown": "What we do not know",
  "card.check": "Check locally",
  "card.see": "See why, with evidence",
  "score.water": "Water",
  "score.soil": "Soil",
  "score.erosion": "Erosion",
  "score.nitrogen": "Nitrogen",
  "score.pests": "Pests",
  "score.climateFit": "Climate fit",
  "score.market": "Income",
  "score.none": "No score on file",
  "score.outOf": "out of 100",
  "score.same": "same",
  "score.higher": "points higher than {name}",
  "score.lower": "points lower than {name}",
  "score.growNow": "what you grow now",

  // ---- best day to plant
  "note.eyebrow": "When to plant",
  "note.title": "Best day to plant",
  "note.titleCrop": "Best day to plant {crop}",
  "note.lede":
    "Of the {count} days we saved, {window}, this is the one with the lowest chance of a damaging dry spell.",
  "note.window": "{start} to {end}, {year}",
  "note.least": "Least risky day",
  "note.chance": "{pct} chance of a damaging dry spell if you plant {crop} that day",
  "note.ofDays": "{high} of {total} days",
  "note.highDays": "{figure} in this window are high risk.",
  "note.noBucket.title": "No soil water numbers",
  "note.noBucket": "The planting data for this plot has no usable soil water figures.",
  "note.src.model": "Risk levels: Exo Crop planting model, saved with the data for this plot.",
  "note.src.noSource":
    "Risk levels and soil water: Exo Crop planting model, saved with the data for this plot. No dataset is recorded for these numbers, so treat them as a rough guide. Advice only: check with your local extension technician.",
  "day.list": "Each day in the window and its risk",
  "day.title": "{day}: {risk}, {pct}%",
  "day.best": " (best day)",
  "day.aria": "{day}: {risk}, {pct} percent",
  "day.bestAria": ", the best day",
  "day.bestTag": "Best",
  "day.colorKey": "Color key",
  "bucket.eyebrow": "Soil water bucket",
  "bucket.now": "{current} of {capacity} in the root zone",
  "bucket.plantLine": "Plant line",
  "bucket.aria":
    "Root-zone water: {current} of {capacity} now, {pct} percent. Plant line at {line}. Forecast rain {forecast}.",
  "bucket.waterNow": "Water in the root zone now",
  "bucket.nowValue": "{current} ({pct}% of {capacity})",
  "bucket.lineValue": "{line} ({pct}%)",
  "bucket.forecast": "Forecast rain",
  "bucket.enough": "The root zone already holds enough water to plant {crop}.",
  "bucket.short":
    "The root zone is about {gap} short of the plant line. If all {forecast} of forecast rain soaked in, it would reach about {after} ({pct}%), {rel}. The planting model counts only part of the rain as soaking in, so treat that as the best case.",
  "bucket.above": "above the line",
  "bucket.below": "still below the line",
};

export const es: Record<keyof typeof en, string> = {
  // ---- the page (/honduras)
  "page.meta.title": "Caso de ejemplo en Honduras",
  "page.meta.description":
    "El mismo método que los campos de Exo Crop de la zona de Charlotte, con datos más gruesos: lo que muestran los satélites de la NASA sobre una parcela de maíz en Choluteca, Honduras, y tres maneras de cultivarla.",
  "page.empty.title": "El caso de ejemplo en Honduras",
  "page.empty.body":
    "No pudimos cargar las cifras de Honduras, así que todavía no hay nada que mostrar aquí. Los campos de la zona de Charlotte siguen funcionando.",
  "page.find": "Encuentre su campo",
  "page.footer":
    "Las cifras de Honduras son una estimación más gruesa, sin historial de cultivos a nivel de campo. Verifíquelas con su técnico de extensión agrícola.",

  // ---- the hero
  "hero.place": "Lugar",
  "hero.coords": "Coordenadas",
  "hero.plotSize": "Tamaño de la parcela",
  "hero.growNow": "Lo que cultiva ahora",
  "hero.assumed": "{label} (supuesto)",
  "hero.chip": "Caso de ejemplo · {place}",
  "hero.sample": "Valores de ejemplo",
  "hero.title": "El Corredor Seco, visto desde la órbita",
  "hero.lede":
    "El mismo método que en los campos de la zona de Charlotte, con datos más gruesos, para productores de maíz en {pin}: lo que ven los satélites de la NASA sobre una parcela y tres maneras de cultivarla.",
  "hero.open": "Abrir la parcela de {pin}",
  "hero.data": "Cómo funcionan los datos",
  "hero.alt": "Imagen satelital de la NASA del terreno alrededor de {pin}, Honduras, en color real",
  "hero.locator": "Mapa de ubicación de Centroamérica con {pin}, Honduras, marcada",
  "hero.locatorAt": "Mapa de ubicación de Centroamérica con {pin}, Honduras, marcada en {coordinates}",
  "hero.caption.picture":
    "{caption}. El marcador señala el punto del campo; un píxel mide unos 250 m, así que la imagen muestra el terreno alrededor del campo, no su límite.",
  "hero.caption.locator": "Mapa de ubicación dibujado con costas simplificadas, no es un mapa medido.",
  "hero.pin": "Marcador:",
  "hero.truecolor": "NASA GIBS · MODIS Terra en color real · 10 feb. 2026",
  "locator.caribbean": "MAR CARIBE",
  "locator.pacific": "OCÉANO PACÍFICO",
  "locator.honduras": "HONDURAS",
  "locator.west": "O",
  "locator.north": "N",

  // ---- the coarse-data band and the closing band
  "banner.aria": "Sobre estas cifras",
  "banner.eyebrow": "Lea esto primero",
  "banner.title": "Suponemos maíz todos los años",
  "banner.sample.lead": "Valores de ejemplo:",
  "banner.sample.body": "marcadores de posición hasta la corrida final de datos de la NASA.",
  "closing.eyebrow": "Más allá de Choluteca",
  "closing.title": "El mismo método, cualquier campo",
  "closing.body":
    "Nada de esto es exclusivo de esta parcela. Exo Crop lee datos satelitales de la NASA para cualquier punto del que tenga datos, y dice claramente dónde no los tiene.",
  "closing.find": "Encuentre su campo",
  "closing.data": "Nuestros datos",

  // ---- a year in the dry corridor
  "year.eyebrow": "El año, mes a mes",
  "year.title": "Un año en el Corredor Seco",
  "year.lede":
    "Cinco hallazgos para esta parcela, de NASA POWER y otros datos públicos, contados en el orden en que los trae el año. Cada uno nombra su fuente; el hallazgo de los meses sin cobertura se apoya en el calendario habitual de cultivos, no en una lectura satelital.",
  "year.found":
    "{found} de {total} hallazgos están registrados para esta parcela. Los demás muestran “No hay datos suficientes” arriba.",
  "ribbon.aria": "El año, de enero a diciembre",
  "ribbon.month": "{month}: {steps}",
  "ribbon.step": "paso {n}",
  "ribbon.none": "{month}: ningún paso",
  "ribbon.stepLabel": "Paso {n}: {headline}",
  "ribbon.caption": "Los puntos numerados marcan los meses de los que trata cada paso.",
  "months.to": "{from} a {to}",
  "months.all": "Todo el año",
  "topic.bare-months": "Suelo desnudo",
  "topic.erosion": "Erosión",
  "topic.risky-seasons": "Períodos secos",
  "topic.water-trend": "Tendencia de la lluvia",
  "topic.frost": "Calor y heladas",
  "chapter.step": "Paso",
  "chapter.ofTotal": "de {total}",
  "chapter.confidence": "Confianza:",
  "chapter.confidence.high": "Alta",
  "chapter.confidence.medium": "Media",
  "chapter.confidence.low": "Baja",
  "chapter.noFrost": "Sin heladas",
  "chapter.nothing": "{topic}: no hay nada registrado para esta parcela",
  "chapter.unknownChart": "Este hallazgo trae un tipo de gráfico que el sitio todavía no puede dibujar.",

  // ---- three ways to farm this plot
  "strategies.eyebrow": "Lo que podría cultivar",
  "strategies.title": "Tres maneras de cultivar esta parcela",
  "strategies.lede":
    "Lo que cultiva ahora y dos opciones, puntuadas de la misma manera. Los puntajes son estimaciones aproximadas y relativas, no pronósticos: muestran hacia dónde se inclina cada opción, no lo que cosechará.",
  "strategies.colorKey": "Clave de colores de las barras de temporada",
  "strategies.maize": "Maíz",
  "strategies.few.one":
    "Hay una opción registrada para esta parcela; Exo Crop compara al menos tres, incluido lo que cultiva ahora.",
  "strategies.few.two":
    "Hay dos opciones registradas para esta parcela; Exo Crop compara al menos tres, incluido lo que cultiva ahora.",
  "strategies.note":
    "No tenemos una fuente para Ingresos y Plagas, y no se usan datos de precios de Honduras, así que verifique esos dos con su técnico de extensión agrícola. Los satélites ven kilómetros, no el cerco de su parcela: verifique en el terreno.",
  "strategies.empty": "Todavía no tenemos maneras de cultivar esta parcela para comparar.",
  "card.current": "Lo que cultiva ahora",
  "card.option": "Opción a considerar",
  "card.coverCrop": "¿Qué es un cultivo de cobertura?",
  "card.nitrogen": "¿Qué es la fijación de nitrógeno?",
  "card.twoYears": "A lo largo de dos años",
  "card.windows": "Épocas habituales de siembra y cosecha",
  "card.scores": "Cómo puntúa",
  "card.scoresNote":
    "Sobre 100, más alto es mejor en cada fila (un puntaje bajo de Erosión significa más riesgo de erosión).",
  "card.baseline": "La línea delgada marca {name}, lo que cultiva ahora.",
  "card.gain": "Lo que gana",
  "card.unknown": "Lo que no sabemos",
  "card.check": "Verifique en el terreno",
  "card.see": "Ver por qué, con la evidencia",
  "score.water": "Agua",
  "score.soil": "Suelo",
  "score.erosion": "Erosión",
  "score.nitrogen": "Nitrógeno",
  "score.pests": "Plagas",
  "score.climateFit": "Ajuste al clima",
  "score.market": "Ingresos",
  "score.none": "Sin puntaje registrado",
  "score.outOf": "sobre 100",
  "score.same": "igual",
  "score.higher": "puntos más que {name}",
  "score.lower": "puntos menos que {name}",
  "score.growNow": "lo que cultiva ahora",

  // ---- best day to plant
  "note.eyebrow": "Cuándo sembrar",
  "note.title": "El mejor día para sembrar",
  "note.titleCrop": "El mejor día para sembrar {crop}",
  "note.lede":
    "De los {count} días que guardamos, {window}, este es el que tiene la menor probabilidad de un período seco dañino.",
  "note.window": "{start} al {end}, {year}",
  "note.least": "Día de menor riesgo",
  "note.chance": "{pct} de probabilidad de un período seco dañino si siembra {crop} ese día",
  "note.ofDays": "{high} de {total} días",
  "note.highDays": "{figure} de esta ventana tienen riesgo alto.",
  "note.noBucket.title": "Sin cifras de agua del suelo",
  "note.noBucket": "Los datos de siembra de esta parcela no tienen cifras utilizables de agua del suelo.",
  "note.src.model": "Niveles de riesgo: modelo de siembra de Exo Crop, guardado con los datos de esta parcela.",
  "note.src.noSource":
    "Niveles de riesgo y agua del suelo: modelo de siembra de Exo Crop, guardado con los datos de esta parcela. No hay ningún conjunto de datos registrado para estas cifras, así que tómelas como una guía aproximada. Es solo una recomendación: consulte a su técnico de extensión agrícola.",
  "day.list": "Cada día de la ventana y su riesgo",
  "day.title": "{day}: {risk}, {pct}%",
  "day.best": " (mejor día)",
  "day.aria": "{day}: {risk}, {pct} por ciento",
  "day.bestAria": ", el mejor día",
  "day.bestTag": "Mejor",
  "day.colorKey": "Clave de colores",
  "bucket.eyebrow": "Cubeta de agua del suelo",
  "bucket.now": "{current} de {capacity} en la zona de raíces",
  "bucket.plantLine": "Línea de siembra",
  "bucket.aria":
    "Agua en la zona de raíces: {current} de {capacity} ahora, {pct} por ciento. Línea de siembra en {line}. Lluvia pronosticada {forecast}.",
  "bucket.waterNow": "Agua en la zona de raíces ahora",
  "bucket.nowValue": "{current} ({pct}% de {capacity})",
  "bucket.lineValue": "{line} ({pct}%)",
  "bucket.forecast": "Lluvia pronosticada",
  "bucket.enough": "La zona de raíces ya tiene suficiente agua para sembrar {crop}.",
  "bucket.short":
    "A la zona de raíces le faltan unos {gap} para llegar a la línea de siembra. Si toda la lluvia pronosticada ({forecast}) se infiltrara, llegaría a unos {after} ({pct}%), {rel}. El modelo de siembra cuenta solo una parte de la lluvia como infiltrada, así que tómelo como el mejor caso.",
  "bucket.above": "por encima de la línea",
  "bucket.below": "todavía por debajo de la línea",
};
