// UI copy for the "landing" namespace. Keys are used as t("landing.<key>").
// `es` must have every key of `en` (the type checks it). Placeholders: {name}.

export const en = {
  // Nav (LandingNav, StickyBar) and repeated buttons
  "nav.homeLabel": "Exo Crop, home",
  "nav.mainLabel": "Main",
  "nav.sectionsLabel": "Sections",
  "nav.how": "How it works",
  "nav.honduras": "Honduras sample case",
  "nav.data": "Our data",
  "nav.find": "Find your field",

  // Hero
  "hero.eyebrow": "25 years of NASA satellite data, read for one field",
  "hero.line1": "Choose a better",
  "hero.line2": "rotation for",
  "hero.line3": "your field.",
  "hero.lede": "Exo Crop compares your rotation with better ones, explains each with evidence, and finds the best days to plant.",
  "hero.tagline": "Same field. Same rotation.",
  "hero.taglineAccent": "Different climate.",
  "hero.flyExample": "Fly to an example field",
  "hero.exampleField.one": "example field",
  "hero.exampleField.other": "example fields",
  "hero.recordsSince": "NASA records since",
  "hero.anySpot": "Any spot on land",
  "hero.seeHow": "See how it works",
  "hero.globeHint":
    "Drag to turn the Earth. Click a dot to open a field, or any land to analyze that spot. Image: NASA Blue Marble.",

  // How it works
  "how.heading": "From orbit to the furrow",
  "how.lede":
    "Exo Crop reads 25 years of NASA satellite records and USDA field records for one field, then compares the rotations you could grow on it.",
  "how.step1.title": "Find your field",
  "how.step1.body": "Search an address, a USDA field ID or your location, or click any spot on the globe.",
  "how.step2.title": "Read its 25 years",
  "how.step2.body":
    "Rain, soil moisture, plant cover, heat and frost from NASA missions, plus the USDA crop history where it exists.",
  "how.step3.title": "Compare rotations",
  "how.step3.body":
    "Your current rotation against alternatives, ranked by what matters to you, each with evidence and caveats.",
  "how.step4.title": "Pick planting days",
  "how.step4.body": "The next 14 days, each scored for dry-spell risk.",
  "how.dataLink": "How we read the data",

  // Evidence
  "evidence.eyebrow": "One field, year by year",
  "evidence.eyebrowYears": "One field, {first}–{last}",
  "evidence.heading": "What 25 years of records say about one field",
  "evidence.lede":
    "Here is a field in {county}, as NASA and USDA data see it: the crops it has grown, when dry spells hit, how its water is changing, and how today's rotation compares with the alternatives.",
  "evidence.openField": "Open this field",
  "evidence.samplePill": "Sample data",
  "evidence.samplePillTitle": "Placeholder values until the pipeline runs; the dataset names and links are real.",
  "evidence.notEnough": "Not enough data for this field yet.",
  "evidence.history.title": "What grew here, year by year",
  "evidence.history.subtitleShown": "The crop shown for each year, {span}. See the note below.",
  "evidence.history.subtitleGrown": "The crop grown on this field each year, {span}.",
  "evidence.history.split": "A split block is two crops in the same year.",
  "evidence.history.noSource": "We could not find a source for this crop history.",
  "evidence.history.empty": "We have no crop history for this field, so there is no year-by-year strip.",
  "evidence.today": "Today",
  "evidence.fit": "Fit {fit} / 100",
  "evidence.fitScore": "fit score",
  "evidence.rankedFirst": "Ranked first for balanced priorities",
  "evidence.rankedN": "Ranked {rank} of {total} for balanced priorities",
  "evidence.rotation.titleOnly": "Your rotation on the calendar",
  "evidence.rotation.titleBetter": "Your rotation, and one that fits better",
  "evidence.rotation.titleClosest": "Your rotation, and the closest alternative",
  "evidence.rotation.titleTop": "The top-ranked rotation for this field",
  "evidence.rotation.subtitle":
    "Two years on the calendar. The strip under each bar shows the months a dry spell is most common.",
  "evidence.rotation.noAlternative": "There is no alternative rotation on file for this field yet.",
  "evidence.rotation.empty": "This field file lists no rotation, so there is nothing to put on the calendar.",
  "evidence.fitNote":
    "Fit score: 0 to 100, higher is a better match. Balanced priorities weigh water, soil, erosion, nitrogen, forage and income equally, and assume no irrigation or livestock.",
  "evidence.sources": "Sources ({count})",
  "evidence.compareAll": "Compare all rotations",
  "evidence.risky.title": "Risky seasons",
  "evidence.risky.empty": "This field file has no record of which months bring dry spells and heat.",
  "evidence.water.title": "Water trend",
  "evidence.water.empty": "This field file has no record of how rain and soil water have changed over the years.",

  // Honduras sample case
  "honduras.eyebrow": "Honduras sample case · Choluteca",
  "honduras.heading": "The same method, where there is no USDA crop history.",
  "honduras.lede":
    "Maize growers in Honduras’s dry corridor have no field-by-field crop record to start from. The USDA Cropland Data Layer stops at the US border, so Exo Crop works from NASA’s global records and says plainly what it assumes.",
  "honduras.dirN": "N",
  "honduras.dirS": "S",
  "honduras.dirE": "E",
  "honduras.dirW": "W",
  "honduras.mapLabel": "NASA Blue Marble satellite image of Central America and its neighbours, {from} to {to}",
  "honduras.mapLabelPlace": ", with {place} marked at {coords}",
  "honduras.frame": "The frame covers {lonFrom} to {lonTo} and {latFrom} to {latTo}.",
  "honduras.noSource": "No source on file for this finding.",
  "honduras.confidence": "Confidence: {level}.",
  "honduras.sources": "Sources:",
  "honduras.findings.title": "What the satellites show",
  "honduras.findings.subtitle": "Read from NASA and public data for this part of Choluteca.",
  "honduras.findings.empty":
    "Not enough data: no findings on file for the rainy-season risk, the rainfall trend or erosion here.",
  "honduras.rotations.title": "Rotations compared",
  "honduras.rotations.subtitle": "Month by month over two years. “Today” marks what is assumed now.",
  "honduras.rotations.empty": "Not enough data: no rotations on file for this plot yet.",
  "honduras.maize": "Maize",
  "honduras.changes.title": "What changes outside the US",
  "honduras.changes.history": "Crop history",
  "honduras.changes.historyValue": "Assumed from local practice (no USDA layer)",
  "honduras.changes.rain": "Rainfall and soil moisture",
  "honduras.changes.rainValue": "Same NASA global datasets",
  "honduras.changes.detail": "Detail",
  "honduras.changes.coarserWith": "Coarser: the widest source grid is {resolution} ({name}), so check locally",
  "honduras.changes.coarser": "Coarser grid, so check locally",
  "honduras.changes.notCoarser": "Not marked as coarser in this file",
  "honduras.loadError": "The Choluteca data could not be loaded.",
  "honduras.openField": "Open the Choluteca field",
  "honduras.anySpot": "Try any spot on Earth",
  "confidence.low": "low",
  "confidence.medium": "medium",
  "confidence.high": "high",

  // Globe markers built for the landing page
  "marker.choluteca.base": "Sample case: maize in the Dry Corridor",
  "marker.choluteca.nearby.one": "{base}, plus {count} more field nearby",
  "marker.choluteca.nearby.other": "{base}, plus {count} more fields nearby",
  "marker.choluteca.link": "See the Honduras sample case",

  // Example fields section (page.tsx)
  "examples.eyebrow": "Example fields",
  "examples.heading": "Open a field we have already read",
  "examples.lede": "Each one opens the full tool. No search needed.",
  "examples.emptyTitle": "Not enough data",
  "examples.empty": "The example fields could not be loaded, so there is nothing to show here yet.",
  "examples.sourceNote": "Crop history shows the crop grown each year.",

  // Datasets
  "datasets.eyebrow": "The data",
  "datasets.heading": "The NASA data behind the numbers",
  "datasets.lede":
    "Each figure on the site names its dataset, the years it covers and how much ground one reading covers, so you can see how far to trust it for your field.",
  "datasets.citedLabel": "NASA datasets used in the example fields",
  "datasets.years": "Years",
  "datasets.resolution": "Resolution",
  "datasets.scale.before": "The bars show the years each record covers, on one scale from",
  "datasets.scale.middle": "to",
  "datasets.scale.after": ".",
  "datasets.sampleNote":
    "Dataset names are real. Years and resolutions are sample values until the final data run is confirmed.",
  "datasets.plannedAlso": "Also catalogued, not yet used in the example fields",
  "datasets.planned": "Catalogued, not yet used in the example fields",
  "datasets.others": "USDA and other sources:",
  "datasets.globeNote": "The globe is NASA's {name} picture: no number comes from it.",
  "datasets.allLink": "See every dataset and its limits",

  // Closing call to action
  "cta.heading": "Your field has a story. Read it before you plant.",
  "cta.body": "Exo Crop suggests options from NASA and USDA data. You and your extension agent make the call.",
  "cta.example": "Open an example field",

  // Footer
  "footer.earth": "Earth: {credit}. Close-up imagery: Landsat WELD via NASA GIBS.",
};

export const es: Record<keyof typeof en, string> = {
  "nav.homeLabel": "Exo Crop, inicio",
  "nav.mainLabel": "Principal",
  "nav.sectionsLabel": "Secciones",
  "nav.how": "Cómo funciona",
  "nav.honduras": "Caso de ejemplo en Honduras",
  "nav.data": "Nuestros datos",
  "nav.find": "Busque su parcela",

  "hero.eyebrow": "25 años de datos satelitales de la NASA, leídos para una parcela",
  "hero.line1": "Elija una mejor",
  "hero.line2": "rotación para",
  "hero.line3": "su parcela.",
  "hero.lede":
    "Exo Crop compara su rotación con otras mejores, explica cada una con evidencia y encuentra los mejores días para sembrar.",
  "hero.tagline": "La misma parcela. La misma rotación.",
  "hero.taglineAccent": "Otro clima.",
  "hero.flyExample": "Volar a una parcela de ejemplo",
  "hero.exampleField.one": "parcela de ejemplo",
  "hero.exampleField.other": "parcelas de ejemplo",
  "hero.recordsSince": "Registros de la NASA desde",
  "hero.anySpot": "Cualquier punto en tierra",
  "hero.seeHow": "Vea cómo funciona",
  "hero.globeHint":
    "Arrastre para girar la Tierra. Haga clic en un punto para abrir una parcela, o en cualquier tierra para analizar ese lugar. Imagen: NASA Blue Marble.",

  "how.heading": "De la órbita al surco",
  "how.lede":
    "Exo Crop lee 25 años de registros satelitales de la NASA y registros de campo del USDA para una parcela, y luego compara las rotaciones que podría sembrar en ella.",
  "how.step1.title": "Busque su parcela",
  "how.step1.body":
    "Busque una dirección, un ID de campo del USDA o su ubicación, o haga clic en cualquier punto del globo.",
  "how.step2.title": "Lea sus 25 años",
  "how.step2.body":
    "Lluvia, humedad del suelo, cobertura vegetal, calor y heladas de las misiones de la NASA, más el historial de cultivos del USDA donde existe.",
  "how.step3.title": "Compare rotaciones",
  "how.step3.body":
    "Su rotación actual frente a otras opciones, ordenadas según lo que a usted le importa, cada una con evidencia y advertencias.",
  "how.step4.title": "Elija días de siembra",
  "how.step4.body": "Los próximos 14 días, cada uno con su riesgo de período seco.",
  "how.dataLink": "Cómo leemos los datos",

  "evidence.eyebrow": "Una parcela, año por año",
  "evidence.eyebrowYears": "Una parcela, {first}–{last}",
  "evidence.heading": "Lo que 25 años de registros dicen de una parcela",
  "evidence.lede":
    "Esta es una parcela en {county}, como la ven los datos de la NASA y del USDA: los cultivos que ha tenido, cuándo llegan los períodos secos, cómo cambia su agua y cómo se compara la rotación de hoy con otras opciones.",
  "evidence.openField": "Abrir esta parcela",
  "evidence.samplePill": "Datos de muestra",
  "evidence.samplePillTitle":
    "Valores provisionales hasta que se procesen los datos; los nombres y enlaces de los conjuntos de datos son reales.",
  "evidence.notEnough": "Todavía no hay suficientes datos para esta parcela.",
  "evidence.history.title": "Qué se sembró aquí, año por año",
  "evidence.history.subtitleShown": "El cultivo indicado para cada año, {span}. Vea la nota abajo.",
  "evidence.history.subtitleGrown": "El cultivo sembrado en esta parcela cada año, {span}.",
  "evidence.history.split": "Un bloque dividido son dos cultivos en el mismo año.",
  "evidence.history.noSource": "No encontramos una fuente para este historial de cultivos.",
  "evidence.history.empty": "No tenemos historial de cultivos para esta parcela, así que no hay franja año por año.",
  "evidence.today": "Hoy",
  "evidence.fit": "Ajuste {fit} / 100",
  "evidence.fitScore": "puntaje de ajuste",
  "evidence.rankedFirst": "En primer lugar con prioridades equilibradas",
  "evidence.rankedN": "En el lugar {rank} de {total} con prioridades equilibradas",
  "evidence.rotation.titleOnly": "Su rotación en el calendario",
  "evidence.rotation.titleBetter": "Su rotación, y una que se ajusta mejor",
  "evidence.rotation.titleClosest": "Su rotación, y la opción más cercana",
  "evidence.rotation.titleTop": "La rotación mejor ubicada para esta parcela",
  "evidence.rotation.subtitle":
    "Dos años en el calendario. La franja bajo cada barra muestra los meses en que un período seco es más común.",
  "evidence.rotation.noAlternative": "Todavía no hay otra rotación registrada para esta parcela.",
  "evidence.rotation.empty":
    "El archivo de esta parcela no tiene ninguna rotación, así que no hay nada que poner en el calendario.",
  "evidence.fitNote":
    "Puntaje de ajuste: de 0 a 100; más alto es mejor. Las prioridades equilibradas dan el mismo peso al agua, el suelo, la erosión, el nitrógeno, el forraje y los ingresos, y suponen que no hay riego ni ganado.",
  "evidence.sources": "Fuentes ({count})",
  "evidence.compareAll": "Comparar todas las rotaciones",
  "evidence.risky.title": "Temporadas de riesgo",
  "evidence.risky.empty": "El archivo de esta parcela no indica qué meses traen períodos secos y calor.",
  "evidence.water.title": "Tendencia del agua",
  "evidence.water.empty":
    "El archivo de esta parcela no indica cómo han cambiado la lluvia y el agua del suelo con los años.",

  "honduras.eyebrow": "Caso de ejemplo en Honduras · Choluteca",
  "honduras.heading": "El mismo método, donde no hay historial de cultivos del USDA.",
  "honduras.lede":
    "Los productores de maíz del Corredor Seco de Honduras no tienen un registro de cultivos parcela por parcela para empezar. El USDA Cropland Data Layer llega solo hasta la frontera de EE. UU., así que Exo Crop trabaja con los registros globales de la NASA y dice claramente lo que supone.",
  "honduras.dirN": "N",
  "honduras.dirS": "S",
  "honduras.dirE": "E",
  "honduras.dirW": "O",
  "honduras.mapLabel": "Imagen satelital NASA Blue Marble de Centroamérica y sus vecinos, de {from} a {to}",
  "honduras.mapLabelPlace": ", con {place} marcado en {coords}",
  "honduras.frame": "El recuadro va de {lonFrom} a {lonTo} y de {latFrom} a {latTo}.",
  "honduras.noSource": "No hay fuente registrada para este hallazgo.",
  "honduras.confidence": "Confianza: {level}.",
  "honduras.sources": "Fuentes:",
  "honduras.findings.title": "Lo que muestran los satélites",
  "honduras.findings.subtitle": "Leído de datos de la NASA y datos públicos para esta parte de Choluteca.",
  "honduras.findings.empty":
    "No hay suficientes datos: no hay hallazgos registrados aquí sobre el riesgo en la temporada de lluvias, la tendencia de la lluvia ni la erosión.",
  "honduras.rotations.title": "Rotaciones comparadas",
  "honduras.rotations.subtitle": "Mes a mes durante dos años. “Hoy” marca lo que se supone que se siembra ahora.",
  "honduras.rotations.empty": "No hay suficientes datos: todavía no hay rotaciones registradas para esta parcela.",
  "honduras.maize": "Maíz",
  "honduras.changes.title": "Qué cambia fuera de EE. UU.",
  "honduras.changes.history": "Historial de cultivos",
  "honduras.changes.historyValue": "Supuesto según la práctica local (sin capa del USDA)",
  "honduras.changes.rain": "Lluvia y humedad del suelo",
  "honduras.changes.rainValue": "Los mismos conjuntos de datos globales de la NASA",
  "honduras.changes.detail": "Detalle",
  "honduras.changes.coarserWith":
    "Menos detalle: la cuadrícula más amplia es de {resolution} ({name}), así que verifique localmente",
  "honduras.changes.coarser": "Cuadrícula con menos detalle, así que verifique localmente",
  "honduras.changes.notCoarser": "No está marcado con menos detalle en este archivo",
  "honduras.loadError": "No se pudieron cargar los datos de Choluteca.",
  "honduras.openField": "Abrir la parcela de Choluteca",
  "honduras.anySpot": "Pruebe cualquier punto de la Tierra",
  "confidence.low": "baja",
  "confidence.medium": "media",
  "confidence.high": "alta",

  "marker.choluteca.base": "Caso de ejemplo: maíz en el Corredor Seco",
  "marker.choluteca.nearby.one": "{base}, y {count} parcela más cerca",
  "marker.choluteca.nearby.other": "{base}, y {count} parcelas más cerca",
  "marker.choluteca.link": "Ver el caso de ejemplo en Honduras",

  "examples.eyebrow": "Parcelas de ejemplo",
  "examples.heading": "Abra una parcela que ya leímos",
  "examples.lede": "Cada una abre la herramienta completa. No hace falta buscar.",
  "examples.emptyTitle": "No hay suficientes datos",
  "examples.empty": "No se pudieron cargar las parcelas de ejemplo, así que todavía no hay nada que mostrar aquí.",
  "examples.sourceNote": "El historial de cultivos muestra el cultivo sembrado cada año.",

  "datasets.eyebrow": "Los datos",
  "datasets.heading": "Los datos de la NASA detrás de las cifras",
  "datasets.lede":
    "Cada cifra del sitio indica su conjunto de datos, los años que cubre y cuánto terreno cubre una lectura, para que usted vea cuánto confiar en ella para su parcela.",
  "datasets.citedLabel": "Conjuntos de datos de la NASA usados en las parcelas de ejemplo",
  "datasets.years": "Años",
  "datasets.resolution": "Resolución",
  "datasets.scale.before": "Las barras muestran los años que cubre cada registro, en una misma escala de",
  "datasets.scale.middle": "a",
  "datasets.scale.after": ".",
  "datasets.sampleNote":
    "Los nombres de los conjuntos de datos son reales. Los años y las resoluciones son valores de muestra hasta que se confirme el procesamiento final de los datos.",
  "datasets.plannedAlso": "También catalogados, todavía sin usar en las parcelas de ejemplo",
  "datasets.planned": "Catalogados, todavía sin usar en las parcelas de ejemplo",
  "datasets.others": "USDA y otras fuentes:",
  "datasets.globeNote": "El globo es la imagen {name} de la NASA: no se toma ninguna cifra de ella.",
  "datasets.allLink": "Ver todos los conjuntos de datos y sus límites",

  "cta.heading": "Su parcela tiene una historia. Léala antes de sembrar.",
  "cta.body":
    "Exo Crop sugiere opciones a partir de datos de la NASA y del USDA. Usted y su técnico de extensión agrícola toman la decisión.",
  "cta.example": "Abrir una parcela de ejemplo",

  "footer.earth": "Tierra: {credit}. Imágenes de cerca: Landsat WELD vía NASA GIBS.",
};
