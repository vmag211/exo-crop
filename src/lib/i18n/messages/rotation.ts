// UI copy for the "rotation" namespace. Keys are used as t("rotation.<key>").
// `es` must have every key of `en` (the type checks it). Placeholders: {name}.

export const en = {
  // Page
  "meta.title": "Rotation",
  loading: "Opening this rotation",

  // Sheet
  eyebrow: "Rotation",
  "chip.current": "Your current rotation",
  "chip.consider": "A rotation to consider",
  back: "Back to compare",
  "calendar.eyebrow": "Calendar",
  "calendar.heading": "A typical two-year calendar",
  "calendar.intro":
    "Month by month: what is growing and when the soil is bare, drawn from typical planting windows for this area, not measured on your field.",
  "calendar.empty": "This rotation has no crop order on file, so we can’t draw its seasons.",
  "income.piedmont":
    "Income uses USDA NASS prices received in North Carolina (5-year marketing-year average) times yield. It is gross revenue, not profit.",
  "income.elsewhere":
    "Market score uses North Carolina prices from USDA NASS: treat it as a rough guide here. Income is gross revenue, not profit.",

  // Actions
  "actions.plan": "Plan the planting",
  "actions.ask": "Ask about this",
  "actions.question": "What should I know about {name} on my field?",
  "share.label": "Share with your extension agent",
  "share.copied": "Link copied",
  "share.manualStatus": "We could not copy the link. It is shown below so you can copy it by hand.",
  "share.manualLabel": "Copy this link by hand",
  "share.manualHelp":
    "Your browser would not copy it for you. The link is selected: press Ctrl+C (Cmd+C on a Mac), then paste it into your message.",

  // Scores
  "scores.eyebrow": "Scores",
  "scores.heading": "How it scores",
  "scores.intro":
    "Seven scores for your field, each out of 100. Higher is better. They are Exo Crop’s own estimates, not measurements: standard crop facts matched to this field’s satellite record (the datasets are listed under The evidence below).",
  "scores.future": "{showing}: {detail}.",
  "scores.noFuture": "We have no scores for this what-if on this rotation, so these are today’s.",
  "scores.back": "Back to today",
  "scores.same": "same as today",
  "scores.higher": " points higher than today",
  "scores.lower": " points lower than today",
  "scores.noData": "Not enough data",
  "scores.outOf": "out of 100,",
  "scores.legend":
    "The word beside each score: {low} is under {n40}, {fair} is {n40} to {n59}, {good} is {n60} to {n79}, {best} is {n80} or more.",

  // The five parts
  "five.expert": "your extension agent",
  "five.why.title": "Why we suggest it",
  "five.why.caption": "Exo Crop's reading of the evidence below, not a measurement on your field.",
  "five.why.empty": "No plain-language reason is on file for this rotation, so none is shown rather than a guess.",
  "five.evidence.title": "The evidence",
  "five.evidence.caption": "Each fact above names its dataset, years and resolution.",
  "five.evidence.empty":
    "No sourced facts are on file for this rotation, so there is no evidence to list. Treat its scores as unchecked until there is.",
  "five.gain.title": "What you gain",
  "five.gain.caption": "Estimates from the evidence above, not promises.",
  "five.gain.empty": "No benefits are listed for this rotation in the data.",
  "five.unknown.title": "What we don't know",
  "five.unknown.caption": "Things the data cannot tell us yet. Naming them is part of the advice.",
  "five.unknown.empty":
    "No open questions are listed for this rotation. That does not mean there are none: ask {expert} what we may have missed.",
  "five.check.title": "Check with {expert}",
  "five.check.intro":
    "Satellites see kilometres, not your fence line, so these are worth confirming with {expert} before you change anything.",
  "five.check.empty":
    "No local checks are listed for this rotation. Still confirm it with {expert} before you change anything.",
  "five.check.advice": "This is advice, not an order.",
  "five.check.advice2": "You know your field best, and the choice is yours.",
  "five.table.caption": "Evidence for {name}: each fact, with the dataset, years and resolution it comes from",
  "five.table.fact": "Fact",
  "five.table.source": "Source",
  "five.years": "Years",
  "five.notStated": "not stated",
  "five.resolution": "Resolution",
  "five.newTab": " (opens in a new tab)",
  "five.terms": "What does this mean?",
};

export const es: Record<keyof typeof en, string> = {
  // Page
  "meta.title": "Rotación",
  loading: "Abriendo esta rotación",

  // Sheet
  eyebrow: "Rotación",
  "chip.current": "Su rotación actual",
  "chip.consider": "Una rotación para considerar",
  back: "Volver a comparar",
  "calendar.eyebrow": "Calendario",
  "calendar.heading": "Un calendario típico de dos años",
  "calendar.intro":
    "Mes a mes: qué está creciendo y cuándo el suelo está desnudo, según las ventanas de siembra típicas de esta zona; no se midió en su campo.",
  "calendar.empty":
    "Esta rotación no tiene un orden de cultivos registrado, así que no podemos dibujar sus temporadas.",
  "income.piedmont":
    "Los ingresos usan los precios recibidos en Carolina del Norte según el USDA NASS (promedio de 5 años de campaña comercial) multiplicados por el rendimiento. Es ingreso bruto, no ganancia.",
  "income.elsewhere":
    "El puntaje de mercado usa precios de Carolina del Norte del USDA NASS: tómelo solo como una guía aproximada aquí. El ingreso es bruto, no ganancia.",

  // Actions
  "actions.plan": "Planificar la siembra",
  "actions.ask": "Preguntar sobre esto",
  "actions.question": "¿Qué debo saber sobre {name} en mi campo?",
  "share.label": "Compartir con su técnico de extensión agrícola",
  "share.copied": "Enlace copiado",
  "share.manualStatus": "No pudimos copiar el enlace. Se muestra abajo para que lo copie a mano.",
  "share.manualLabel": "Copie este enlace a mano",
  "share.manualHelp":
    "Su navegador no lo copió por usted. El enlace está seleccionado: presione Ctrl+C (Cmd+C en una Mac) y péguelo en su mensaje.",

  // Scores
  "scores.eyebrow": "Puntajes",
  "scores.heading": "Cómo puntúa",
  "scores.intro":
    "Siete puntajes para su campo, cada uno sobre 100. Más alto es mejor. Son estimaciones propias de Exo Crop, no mediciones: datos estándar de los cultivos combinados con el registro satelital de este campo (los conjuntos de datos aparecen abajo, en La evidencia).",
  "scores.future": "{showing}: {detail}.",
  "scores.noFuture": "No tenemos puntajes de este escenario para esta rotación, así que estos son los de hoy.",
  "scores.back": "Volver a hoy",
  "scores.same": "igual que hoy",
  "scores.higher": " puntos más que hoy",
  "scores.lower": " puntos menos que hoy",
  "scores.noData": "No hay datos suficientes",
  "scores.outOf": "de 100,",
  "scores.legend":
    "La palabra junto a cada puntaje: {low} es menos de {n40}, {fair} es de {n40} a {n59}, {good} es de {n60} a {n79}, {best} es {n80} o más.",

  // The five parts
  "five.expert": "su técnico de extensión agrícola",
  "five.why.title": "Por qué la sugerimos",
  "five.why.caption": "Es la lectura que Exo Crop hace de la evidencia de abajo, no una medición en su campo.",
  "five.why.empty":
    "No hay una explicación en lenguaje sencillo para esta rotación, así que no se muestra ninguna en lugar de una suposición.",
  "five.evidence.title": "La evidencia",
  "five.evidence.caption": "Cada dato de arriba indica su conjunto de datos, los años y la resolución.",
  "five.evidence.empty":
    "No hay datos con fuente para esta rotación, así que no hay evidencia que enumerar. Tome sus puntajes como no verificados hasta que la haya.",
  "five.gain.title": "Lo que usted gana",
  "five.gain.caption": "Estimaciones a partir de la evidencia de arriba, no promesas.",
  "five.gain.empty": "En los datos no hay beneficios en la lista de esta rotación.",
  "five.unknown.title": "Lo que no sabemos",
  "five.unknown.caption": "Cosas que los datos aún no nos pueden decir. Nombrarlas es parte de la guía.",
  "five.unknown.empty":
    "No hay preguntas abiertas en la lista de esta rotación. Eso no significa que no las haya: pregunte a {expert} qué podemos haber pasado por alto.",
  "five.check.title": "Consulte con {expert}",
  "five.check.intro":
    "Los satélites ven kilómetros, no el cercado de su campo, así que conviene confirmar esto con {expert} antes de cambiar nada.",
  "five.check.empty":
    "No hay revisiones locales en la lista de esta rotación. De todos modos, confírmela con {expert} antes de cambiar nada.",
  "five.check.advice": "Esto es una guía, no una orden.",
  "five.check.advice2": "Usted conoce mejor su campo y la decisión es suya.",
  "five.table.caption":
    "Evidencia para {name}: cada dato, con el conjunto de datos, los años y la resolución de donde viene",
  "five.table.fact": "Dato",
  "five.table.source": "Fuente",
  "five.years": "Años",
  "five.notStated": "no indicado",
  "five.resolution": "Resolución",
  "five.newTab": " (se abre en una pestaña nueva)",
  "five.terms": "¿Qué significa esto?",
};
