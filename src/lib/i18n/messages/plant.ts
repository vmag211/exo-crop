// UI copy for the "plant" namespace. Keys are used as t("plant.<key>").
// `es` must have every key of `en` (the type checks it). Placeholders: {name}.

export const en = {
  // Crop names inside sentences (lower case), by the code the field data uses.
  "crop.corn": "corn",
  "crop.maize": "maize",
  "crop.soybean": "soybean",
  "crop.soybeans": "soybeans",
  "crop.soy": "soy",
  "crop.wheat": "wheat",
  "crop.sorghum": "sorghum",
  "crop.cotton": "cotton",
  "crop.rice": "rice",
  "crop.peanuts": "peanuts",
  "crop.beans": "beans",
  "crop.sunflower": "sunflower",
  "crop.alfalfa": "alfalfa",
  "crop.tomatoes": "tomatoes",
  "crop.cover crop": "cover crop",

  // Risk words.
  "risk.low": "Low",
  "risk.medium": "Medium",
  "risk.high": "High",
  "riskLower.low": "low",
  "riskLower.medium": "medium",
  "riskLower.high": "high",

  // planting.ts: "4 days at low risk, 8 at medium and 2 at high".
  "counts.first.one": "{count} day at {level} risk",
  "counts.first.other": "{count} days at {level} risk",
  "counts.rest": "{count} at {level}",
  "counts.and": " and ",

  // Forecast status.
  "status.loading": "Checking for a live forecast",
  "status.live": "Live forecast",
  "status.snapshot": "Saved forecast",
  "status.none": "No forecast",
  "status.pastOnly": "Risk from past seasons only",
  "status.forecast": "Forecast",
  "status.fetchedAt": ", fetched {at}",
  "status.savedAt": ", saved {at}",
  "sentence.loading": "Checking for a live forecast.",
  "sentence.none":
    "No live or saved day-by-day forecast was available, so the risk on every day comes from past seasons only.",
  "sentence.service": "the forecast service",
  "sentence.live": "Live forecast from {name}.",
  "sentence.liveAt": "Live forecast from {name}, fetched {at}.",
  "sentence.saved": "Saved forecast from {name}, with no save time recorded. A live forecast was not available.",
  "sentence.savedAt": "Saved forecast from {name}, saved {at}. A live forecast was not available.",

  // PlantView.
  yourCrop: "your crop",
  askSow: "When should I sow {crop}?",
  askSowMine: "When should I sow my crop?",
  "action.ask": "Ask about this",
  "action.compare": "Compare rotations",
  eyebrow: "Best days to plant",
  title: "When to plant",
  titleSow: "When to sow {crop}",
  "empty.badShape":
    "The planting days in the data for {name} are not in the shape we expect (a date, a risk from 0 to 1, a level and reasons), so we are not drawing them.",
  "empty.noDays": "We do not make up sowing days: they appear here once the planting model has run for this spot.",
  "other.lede":
    "No sowing dates for {crop} yet. The field data holds one planting forecast per field, and for {field} that crop is {planted}.",
  "other.emptyTitle": "We only have a planting forecast for {crop} on this field so far",
  "other.emptyBody":
    "Best days, risk levels and soil water are worked out for {crop} only. We do not reuse those numbers for {other}: the right sowing days differ from crop to crop.",
  "other.see": "See the {crop} forecast",
  "other.ask": "Ask about sowing {crop}",
  "hero.srBest": "Best day to sow {crop}: ",
  "hero.sow": "sow {crop}",
  "hero.chanceBefore": "Sowing {crop} that day carries a",
  "hero.chanceAfter": "chance of a damaging dry spell",
  "hero.lowest": ", the lowest of these {n} days",
  "hero.noneLow":
    "None of these {n} days is rated low risk, so even the best day carries real risk. It may be worth waiting, or talking it over with your extension agent.",
  "hero.bestNotListed":
    "The field data names {date} as the best day, but that date is not one of the {n} days below, so we are not naming a best day.",
  "hero.noBest": "The field data does not name a best day, so we are not naming one. The risk for each day is below.",
  "cal.heading": "Sowing risk, {first} to {last}",
  "cal.headingCrop": "Sowing risk for {crop}, {first} to {last}",
  "cal.pick": "Pick a day to see why.",
  "cal.rainRow": " The blue row under each risk is forecast rain.",
  "cal.label": "Sowing risk, day by day. Pick a day to see why.",
  "cal.labelCrop": "Sowing risk for {crop}, day by day. Pick a day to see why.",
  "passed.all": "All {n} of these days have passed.",
  "passed.some": "{passed} of these {n} days have already passed.",
  "passed.body": "This window was saved with your field data and has not been worked out again since",
  "passed.bestBehind": ", and the best day ({date}) is behind you",
  "passed.end": ". Read it as a record, not as advice for today.",
  forecastGone: "Forecast not available: risk is from past seasons only.",
  "note.risk":
    "Risk is the chance of a damaging dry spell after planting, worked out from past seasons’ rain records. It does not change with the live forecast, which only fills in each day’s weather. You decide when to sow.",
  "note.notCovered": "The forecast we got does not cover these {n} days, so the tiles show risk from past seasons only.",
  "note.partialRain":
    "The forecast has rain for {rain} of these {n} days, so the soil water gauge keeps the rain total saved with your field data.",
  "note.dropped.one": "{count} day in the field data could not be read and is left out.",
  "note.dropped.other": "{count} days in the field data could not be read and are left out.",
  sampleNote: "Placeholder numbers for this sample field, not measurements: the sources are what the real analysis reads.",
  "riskNote.live": "Risk levels from the Exo Crop planting model, worked out for this spot.",
  "riskNote.liveOn": "Risk levels from the Exo Crop planting model, worked out for this spot on {date}.",
  "riskNote.saved": "Risk levels from the Exo Crop planting model, saved with the data for {name}.",
  "aside.label": "Soil water and confidence",
  "bucket.label": "Soil water bucket",
  "bucket.eyebrow": "Soil water",
  "bucket.title": "Soil water bucket",
  "bucket.noData":
    "The soil water gauge needs how much water your root zone can hold and how much is in it now. The field data has neither, so the gauge is not drawn.",
  scenarioNote:
    "The what-if you picked ({name}) changes the rotation scores in Compare. It does not change this {n}-day planting forecast.",

  // DayCalendar.
  "tile.best": "best day",
  "tile.risk": "{level} risk, {pct} % chance of a damaging dry spell",
  "tile.rain": "{rain} of rain",
  "tile.high": "high {value}",
  "tile.low": "low {value}",
  "tile.forecast": "forecast {list}",
  "tile.past": "already past",
  bestDay: "Best day",

  // DayDetail.
  "detail.rain": "Rain",
  "detail.rainChance": "Chance of rain",
  "detail.high": "High",
  "detail.low": "Low",
  "detail.aria": "{day} in detail",
  "detail.selected": "Selected day",
  "detail.past": "Already past",
  "detail.chance": "chance of a damaging dry spell if you sow {crop} on this day",
  "detail.why": "Why it is rated {level} risk",
  "detail.noReasons": "The field data gives no reasons for this day.",
  "detail.weather": "Weather forecast for this day",
  "detail.checking": "Checking for a live forecast…",
  "detail.notCovered": "The forecast we have does not cover this day.",
  "detail.gotNotCovered": "The forecast we got does not cover this day. The risk here comes from past seasons only.",
  "detail.noForecast": "No day-by-day forecast is available for this day. The risk here comes from past seasons only.",

  // CropSelector.
  cropToSow: "Crop to sow",
  cropOnly: "The field data holds a planting forecast for this crop only.",

  // HowSure.
  "brier.term": "Brier skill score",
  "brier.plain":
    "A score for how close the model's chances came to what happened, compared with a simple baseline: above 0 means better than the baseline, 1 would be perfect.",
  "sure.title": "How sure are we?",
  "sure.sub": "Model note, past seasons and the forecast source",
  "sure.modelNote": "Model note from your field data",
  "sure.sample": "This field file is marked as sample data, so the note is quoted as written and is not a measured result yet.",
  "sure.noNote": "The field data has no model note, so we cannot say how the model was checked.",
  "sure.past": "Past seasons, for {day}",
  "sure.noPast":
    "The field data gives no past-seasons count for this day, so we do not quote one. Pick another day in the calendar to check its reasons.",
  "sure.where": "Where the forecast comes from",
  "sure.honest":
    "This is a forecast, not a promise. Satellites see kilometres, not your fence line: check the seedbed yourself, talk it over with your extension agent, and decide what is right for your field.",

  // MethodNote.
  "method.label": "How the planting advice works",
  "method.eyebrow": "How the method works",
  "method.title": "The risk comes from past seasons, not a guess",
  "method.body1": "Each day's risk is the chance that a damaging dry spell follows sowing: {spell} or more days in a row with under",
  "method.body2":
    "of rain a day, starting within {horizon} days. It is worked out from rain records of past seasons. The forecast only fills in each day's weather, and you decide when to sow.",
  "method.link": "How the planting advice works",

  // SoilBucket.
  "verdict.ready": "Ready to plant",
  "verdict.wait": "Wait for the rain",
  "verdict.dry": "Too dry for now",
  "soil.lede": "How much water your field's root zone holds now, and what the forecast rain would add.",
  "soil.gauge": "Root-zone water gauge, drawn to scale",
  "soil.noSource": "We don’t have a source for these soil water numbers. {note}",
  "v.enoughCrop": "enough to plant {crop}",
  "v.enough": "enough to plant",
  "v.trace": "trace of rain",
  "v.rainOf": "{rain} of rain",
  "v.when": " for {range}",
  "v.range": "{first} to {last}",
  "v.readyMore": "The root zone holds {now} of water. That is more than the {line} that is {enough}.",
  "v.readyMeets": "The root zone holds {now} of water. That meets the {line} that is {enough}.",
  "v.readyRain": " The forecast{when} would add {rain}.",
  "v.wait":
    "The root zone holds {now} of water, {gap} short of the {line} that is {enough}. The {rainOf} in the forecast{when} would be enough to reach it.",
  "v.waitBest": " The best day on the calendar is {day}.",
  "v.dryRain":
    "The root zone holds {now} of water. Even with the {rainOf} in the forecast{when}, it would be {gap} short of the {line} that is {enough}.",
  "v.dry": "The root zone holds {now} of water, {gap} short of the {line} that is {enough}, and {tail}.",
  "v.noFigure": "there is no forecast rain figure to add",
  "v.noRain": "no rain is in the forecast",
  "fn.none": "No forecast rain figure is available, so only the water in the soil now is drawn.",
  "fn.live": "Live forecast from Open-Meteo.",
  "fn.saved": "Saved forecast.",
  "fn.period": "Rain summed over the {days} days on the calendar.",
  "fn.savedTotal": "Saved total; the period it covers is not recorded.",
  "fn.zero": "That total is zero, so there is no striped part.",
  "fn.overflow": "That is more rain than the root zone has room for, so the striped part stops at the rim.",
  "fn.soaks": "The striped part assumes all of it soaks into the root zone.",

  // bucket/model.ts.
  "model.noNumbers": "This field has no soil water numbers yet, so the bucket cannot be drawn.",
  "model.noCapacity": "The data does not say how much water this field's root zone can hold, so the bucket has no scale.",
  "model.noCurrent": "The soil water level for this field is missing or is not between 0 and 100%.",
  "model.noLine": "The enough-to-plant level for this crop is missing or is not between 0 and 100%.",
  "model.under": "under {value}",
  "model.lessThan": "less than {value}",

  // BucketGauge.
  "gauge.full": "Full",
  "gauge.rain": "Forecast rain",
  "gauge.now": "In the soil now",
  "gauge.plant": "Enough to plant",

  // sources.ts (resolution lines of the fallback source blocks).
  "src.powerRes": "0.5 x 0.625 deg",
  "src.ssurgoRes": "1:12,000-1:24,000 soil survey map units",
  "src.openMeteoRes": "daily, ~11 km (best-match models)",
};

export const es: Record<keyof typeof en, string> = {
  "crop.corn": "maíz",
  "crop.maize": "maíz",
  "crop.soybean": "soya",
  "crop.soybeans": "soya",
  "crop.soy": "soya",
  "crop.wheat": "trigo",
  "crop.sorghum": "sorgo",
  "crop.cotton": "algodón",
  "crop.rice": "arroz",
  "crop.peanuts": "maní",
  "crop.beans": "frijol",
  "crop.sunflower": "girasol",
  "crop.alfalfa": "alfalfa",
  "crop.tomatoes": "tomate",
  "crop.cover crop": "cultivo de cobertura",

  "risk.low": "Bajo",
  "risk.medium": "Medio",
  "risk.high": "Alto",
  "riskLower.low": "bajo",
  "riskLower.medium": "medio",
  "riskLower.high": "alto",

  "counts.first.one": "{count} día con riesgo {level}",
  "counts.first.other": "{count} días con riesgo {level}",
  "counts.rest": "{count} con riesgo {level}",
  "counts.and": " y ",

  "status.loading": "Buscando un pronóstico en vivo",
  "status.live": "Pronóstico en vivo",
  "status.snapshot": "Pronóstico guardado",
  "status.none": "Sin pronóstico",
  "status.pastOnly": "Riesgo solo según temporadas pasadas",
  "status.forecast": "Pronóstico",
  "status.fetchedAt": ", consultado el {at}",
  "status.savedAt": ", guardado el {at}",
  "sentence.loading": "Buscando un pronóstico en vivo.",
  "sentence.none":
    "No hubo un pronóstico diario, ni en vivo ni guardado, así que el riesgo de cada día viene solo de temporadas pasadas.",
  "sentence.service": "el servicio de pronóstico",
  "sentence.live": "Pronóstico en vivo de {name}.",
  "sentence.liveAt": "Pronóstico en vivo de {name}, consultado el {at}.",
  "sentence.saved":
    "Pronóstico guardado de {name}, sin hora de guardado registrada. No hubo un pronóstico en vivo disponible.",
  "sentence.savedAt": "Pronóstico guardado de {name}, guardado el {at}. No hubo un pronóstico en vivo disponible.",

  yourCrop: "su cultivo",
  askSow: "¿Cuándo debo sembrar {crop}?",
  askSowMine: "¿Cuándo debo sembrar mi cultivo?",
  "action.ask": "Preguntar sobre esto",
  "action.compare": "Comparar rotaciones",
  eyebrow: "Mejores días para sembrar",
  title: "Cuándo sembrar",
  titleSow: "Cuándo sembrar {crop}",
  "empty.badShape":
    "Los días de siembra en los datos de {name} no tienen la forma esperada (una fecha, un riesgo de 0 a 1, un nivel y razones), así que no los mostramos.",
  "empty.noDays":
    "No inventamos días de siembra: aparecen aquí cuando el modelo de siembra se haya calculado para este lugar.",
  "other.lede":
    "Todavía no hay fechas de siembra para {crop}. Los datos del campo tienen un pronóstico de siembra por campo, y para {field} ese cultivo es {planted}.",
  "other.emptyTitle": "Por ahora solo tenemos un pronóstico de siembra para {crop} en este campo",
  "other.emptyBody":
    "Los mejores días, los niveles de riesgo y el agua del suelo se calculan solo para {crop}. No usamos esas cifras para {other}: los días correctos de siembra cambian de un cultivo a otro.",
  "other.see": "Ver el pronóstico de {crop}",
  "other.ask": "Preguntar sobre la siembra de {crop}",
  "hero.srBest": "Mejor día para sembrar {crop}: ",
  "hero.sow": "sembrar {crop}",
  "hero.chanceBefore": "Sembrar {crop} ese día tiene un",
  "hero.chanceAfter": "de probabilidad de un período seco dañino",
  "hero.lowest": ", el más bajo de estos {n} días",
  "hero.noneLow":
    "Ninguno de estos {n} días tiene riesgo bajo, así que incluso el mejor día tiene un riesgo real. Puede valer la pena esperar o consultarlo con su técnico de extensión agrícola.",
  "hero.bestNotListed":
    "Los datos del campo indican {date} como el mejor día, pero esa fecha no está entre los {n} días de abajo, así que no señalamos un mejor día.",
  "hero.noBest": "Los datos del campo no indican un mejor día, así que no señalamos ninguno. El riesgo de cada día está abajo.",
  "cal.heading": "Riesgo de siembra, del {first} al {last}",
  "cal.headingCrop": "Riesgo de siembra para {crop}, del {first} al {last}",
  "cal.pick": "Elija un día para ver por qué.",
  "cal.rainRow": " La fila azul bajo cada riesgo es la lluvia pronosticada.",
  "cal.label": "Riesgo de siembra, día por día. Elija un día para ver por qué.",
  "cal.labelCrop": "Riesgo de siembra para {crop}, día por día. Elija un día para ver por qué.",
  "passed.all": "Los {n} días ya pasaron.",
  "passed.some": "Ya pasaron {passed} de estos {n} días.",
  "passed.body": "Este período se guardó con los datos de su campo y no se ha vuelto a calcular desde entonces",
  "passed.bestBehind": ", y el mejor día ({date}) ya pasó",
  "passed.end": ". Léalo como un registro, no como un consejo para hoy.",
  forecastGone: "Pronóstico no disponible: el riesgo viene solo de temporadas pasadas.",
  "note.risk":
    "El riesgo es la probabilidad de un período seco dañino después de sembrar, calculada con los registros de lluvia de temporadas pasadas. No cambia con el pronóstico en vivo, que solo agrega el clima de cada día. Usted decide cuándo sembrar.",
  "note.notCovered":
    "El pronóstico que recibimos no cubre estos {n} días, así que las casillas muestran el riesgo solo según temporadas pasadas.",
  "note.partialRain":
    "El pronóstico tiene lluvia para {rain} de estos {n} días, así que el medidor de agua del suelo usa el total de lluvia guardado con los datos de su campo.",
  "note.dropped.one": "{count} día de los datos del campo no se pudo leer y se dejó fuera.",
  "note.dropped.other": "{count} días de los datos del campo no se pudieron leer y se dejaron fuera.",
  sampleNote:
    "Cifras de ejemplo para este campo de muestra, no mediciones: las fuentes son las que lee el análisis real.",
  "riskNote.live": "Niveles de riesgo del modelo de siembra de Exo Crop, calculados para este lugar.",
  "riskNote.liveOn": "Niveles de riesgo del modelo de siembra de Exo Crop, calculados para este lugar el {date}.",
  "riskNote.saved": "Niveles de riesgo del modelo de siembra de Exo Crop, guardados con los datos de {name}.",
  "aside.label": "Agua del suelo y confianza",
  "bucket.label": "Cubeta de agua del suelo",
  "bucket.eyebrow": "Agua del suelo",
  "bucket.title": "Cubeta de agua del suelo",
  "bucket.noData":
    "El medidor de agua del suelo necesita saber cuánta agua puede guardar la zona de raíces y cuánta tiene ahora. Los datos del campo no tienen ninguna de las dos, así que no se dibuja.",
  scenarioNote:
    "El escenario que eligió ({name}) cambia los puntajes de las rotaciones en Comparar. No cambia este pronóstico de siembra de {n} días.",

  "tile.best": "mejor día",
  "tile.risk": "riesgo {level}, {pct} % de probabilidad de un período seco dañino",
  "tile.rain": "{rain} de lluvia",
  "tile.high": "máxima {value}",
  "tile.low": "mínima {value}",
  "tile.forecast": "pronóstico: {list}",
  "tile.past": "ya pasó",
  bestDay: "Mejor día",

  "detail.rain": "Lluvia",
  "detail.rainChance": "Probabilidad de lluvia",
  "detail.high": "Máxima",
  "detail.low": "Mínima",
  "detail.aria": "{day} en detalle",
  "detail.selected": "Día elegido",
  "detail.past": "Ya pasó",
  "detail.chance": "de probabilidad de un período seco dañino si siembra {crop} este día",
  "detail.why": "Por qué tiene riesgo {level}",
  "detail.noReasons": "Los datos del campo no dan razones para este día.",
  "detail.weather": "Pronóstico del clima para este día",
  "detail.checking": "Buscando un pronóstico en vivo…",
  "detail.notCovered": "El pronóstico que tenemos no cubre este día.",
  "detail.gotNotCovered":
    "El pronóstico que recibimos no cubre este día. El riesgo aquí viene solo de temporadas pasadas.",
  "detail.noForecast": "No hay pronóstico diario para este día. El riesgo aquí viene solo de temporadas pasadas.",

  cropToSow: "Cultivo a sembrar",
  cropOnly: "Los datos del campo tienen un pronóstico de siembra solo para este cultivo.",

  "brier.term": "Puntaje de habilidad de Brier",
  "brier.plain":
    "Un puntaje de qué tan cerca estuvieron las probabilidades del modelo de lo que pasó, comparado con una referencia simple: más de 0 es mejor que la referencia, 1 sería perfecto.",
  "sure.title": "¿Qué tan seguros estamos?",
  "sure.sub": "Nota del modelo, temporadas pasadas y fuente del pronóstico",
  "sure.modelNote": "Nota del modelo en los datos de su campo",
  "sure.sample":
    "Este archivo de campo está marcado como datos de muestra, así que la nota se cita tal como está y todavía no es un resultado medido.",
  "sure.noNote": "Los datos del campo no tienen nota del modelo, así que no podemos decir cómo se comprobó el modelo.",
  "sure.past": "Temporadas pasadas, para el {day}",
  "sure.noPast":
    "Los datos del campo no dan un conteo de temporadas pasadas para este día, así que no citamos ninguno. Elija otro día del calendario para ver sus razones.",
  "sure.where": "De dónde viene el pronóstico",
  "sure.honest":
    "Esto es un pronóstico, no una promesa. Los satélites ven kilómetros, no el límite de su parcela: revise usted mismo la cama de siembra, consúltelo con su técnico de extensión agrícola y decida lo que es mejor para su campo.",

  "method.label": "Cómo funciona el consejo de siembra",
  "method.eyebrow": "Cómo funciona el método",
  "method.title": "El riesgo viene de temporadas pasadas, no de una suposición",
  "method.body1":
    "El riesgo de cada día es la probabilidad de que un período seco dañino siga a la siembra: {spell} días seguidos o más con menos de",
  "method.body2":
    "de lluvia al día, que empiecen dentro de {horizon} días. Se calcula con los registros de lluvia de temporadas pasadas. El pronóstico solo agrega el clima de cada día, y usted decide cuándo sembrar.",
  "method.link": "Cómo funciona el consejo de siembra",

  "verdict.ready": "Listo para sembrar",
  "verdict.wait": "Espere la lluvia",
  "verdict.dry": "Muy seco por ahora",
  "soil.lede": "Cuánta agua tiene ahora la zona de raíces de su campo, y cuánto agregaría la lluvia pronosticada.",
  "soil.gauge": "Medidor del agua en la zona de raíces, dibujado a escala",
  "soil.noSource": "No tenemos una fuente para estas cifras de agua del suelo. {note}",
  "v.enoughCrop": "hacen falta para sembrar {crop}",
  "v.enough": "hacen falta para sembrar",
  "v.trace": "poca lluvia",
  "v.rainOf": "lluvia de {rain}",
  "v.when": " entre {range}",
  "v.range": "el {first} y el {last}",
  "v.readyMore": "La zona de raíces tiene {now} de agua. Eso supera los {line} que {enough}.",
  "v.readyMeets": "La zona de raíces tiene {now} de agua. Eso alcanza los {line} que {enough}.",
  "v.readyRain": " El pronóstico{when} agregaría {rain}.",
  "v.wait":
    "La zona de raíces tiene {now} de agua; le faltan {gap} para los {line} que {enough}. La {rainOf} del pronóstico{when} bastaría para alcanzarlos.",
  "v.waitBest": " El mejor día del calendario es el {day}.",
  "v.dryRain":
    "La zona de raíces tiene {now} de agua. Aun con la {rainOf} del pronóstico{when}, le faltarían {gap} para los {line} que {enough}.",
  "v.dry": "La zona de raíces tiene {now} de agua; le faltan {gap} para los {line} que {enough}, y {tail}.",
  "v.noFigure": "no hay una cifra de lluvia pronosticada que sumar",
  "v.noRain": "el pronóstico no trae lluvia",
  "fn.none": "No hay una cifra de lluvia pronosticada, así que solo se dibuja el agua que hay ahora en el suelo.",
  "fn.live": "Pronóstico en vivo de Open-Meteo.",
  "fn.saved": "Pronóstico guardado.",
  "fn.period": "Lluvia sumada en los {days} días del calendario.",
  "fn.savedTotal": "Total guardado; no se registró el período que cubre.",
  "fn.zero": "Ese total es cero, así que no hay parte rayada.",
  "fn.overflow": "Es más lluvia de la que cabe en la zona de raíces, así que la parte rayada se detiene en el borde.",
  "fn.soaks": "La parte rayada supone que toda la lluvia entra en la zona de raíces.",

  "model.noNumbers": "Este campo todavía no tiene cifras de agua del suelo, así que no se puede dibujar la cubeta.",
  "model.noCapacity":
    "Los datos no dicen cuánta agua puede guardar la zona de raíces de este campo, así que la cubeta no tiene escala.",
  "model.noCurrent": "El nivel de agua del suelo de este campo falta o no está entre 0 y 100%.",
  "model.noLine": "El nivel suficiente para sembrar este cultivo falta o no está entre 0 y 100%.",
  "model.under": "menos de {value}",
  "model.lessThan": "menos de {value}",

  "gauge.full": "Llena",
  "gauge.rain": "Lluvia pronosticada",
  "gauge.now": "En el suelo ahora",
  "gauge.plant": "Suficiente para sembrar",

  "src.powerRes": "0.5 x 0.625 grados",
  "src.ssurgoRes": "unidades de mapa del levantamiento de suelos, 1:12,000-1:24,000",
  "src.openMeteoRes": "diario, ~11 km (modelos de mejor ajuste)",
};
