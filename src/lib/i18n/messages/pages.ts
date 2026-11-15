// UI copy for the "pages" namespace. Keys are used as t("pages.<key>").
// `es` must have every key of `en` (the type checks it). Placeholders: {name}.
// Covers the not-found and error screens, the field workspace's left rail and the field page title.

export const en = {
  // ---- not found
  "notFound.eyebrow": "Page not found",
  "notFound.title": "We could not find that page.",
  "notFound.body": "The page may have moved, or that field has not been analysed yet.",
  "notFound.findField": "Find your field",
  "notFound.honduras": "See the Honduras sample case",

  // ---- the app-wide error screen
  "error.eyebrow": "Something went wrong",
  "error.title": "We could not show this page.",
  "error.body":
    "Something in the data for this page could not be read. Your field and your choices are not affected.",
  "error.reference": "Reference: {digest}",
  "error.retry": "Try again",
  "error.findField": "Find your field",
  "error.honduras": "See the Honduras sample case",

  // ---- the field workspace error
  "fieldError.eyebrow": "Data services",
  "fieldError.title": "We could not read the data for this spot",
  "fieldError.body": "One of the public data services did not answer. Your field is fine: try again in a moment.",
  "fieldError.retry": "Try again",
  "fieldError.retrying": "Trying again",
  "fieldError.pickAnother": "Pick another spot",
  "fieldError.honduras": "See the Honduras sample case",
  "fieldError.reference": "Reference for the team:",

  // ---- the field page
  "field.title": "Field",

  // ---- the field workspace rail
  "rail.yourField": "Your field",
  "rail.locatorLabel": "{name}, located in {place}",
  "rail.satelliteLabel": "Satellite view around {name}",
  "rail.readUs": "Read from NASA and USDA on {date}",
  "rail.readOther": "Read from NASA and Open-Meteo on {date}",
  "rail.noData": "No data for this spot ({count})",
  "rail.modis": "Satellite greenness (NASA MODIS); bare months use the crop calendar instead",
  "rail.sample": "Sample values: the numbers for this field are placeholders until the real satellite figures are added.",
  "rail.spot": "A spot on the map",
  "rail.thisField": "This field",
  "rail.unreadable": "We could not read its data just now.",
  "rail.honduras.eyebrow": "Honduras sample case",
  "rail.honduras.place": "Choluteca, in the Dry Corridor",
  "rail.honduras.read": "Read the Honduras story",
  "rail.honduras.open": "Open the Honduras sample case",
};

export const es: Record<keyof typeof en, string> = {
  // ---- not found
  "notFound.eyebrow": "Página no encontrada",
  "notFound.title": "No pudimos encontrar esa página.",
  "notFound.body": "Puede que la página se haya movido, o que ese campo todavía no se haya analizado.",
  "notFound.findField": "Encuentre su campo",
  "notFound.honduras": "Ver el caso de ejemplo en Honduras",

  // ---- the app-wide error screen
  "error.eyebrow": "Algo salió mal",
  "error.title": "No pudimos mostrar esta página.",
  "error.body":
    "No se pudo leer algo de los datos de esta página. Su campo y sus decisiones no se ven afectados.",
  "error.reference": "Referencia: {digest}",
  "error.retry": "Intentar de nuevo",
  "error.findField": "Encuentre su campo",
  "error.honduras": "Ver el caso de ejemplo en Honduras",

  // ---- the field workspace error
  "fieldError.eyebrow": "Servicios de datos",
  "fieldError.title": "No pudimos leer los datos de este lugar",
  "fieldError.body":
    "Uno de los servicios públicos de datos no respondió. Su campo está bien: intente de nuevo en un momento.",
  "fieldError.retry": "Intentar de nuevo",
  "fieldError.retrying": "Intentando de nuevo",
  "fieldError.pickAnother": "Elegir otro lugar",
  "fieldError.honduras": "Ver el caso de ejemplo en Honduras",
  "fieldError.reference": "Referencia para el equipo:",

  // ---- the field page
  "field.title": "Campo",

  // ---- the field workspace rail
  "rail.yourField": "Su campo",
  "rail.locatorLabel": "{name}, ubicado en {place}",
  "rail.satelliteLabel": "Vista satelital alrededor de {name}",
  "rail.readUs": "Leído de la NASA y el USDA el {date}",
  "rail.readOther": "Leído de la NASA y Open-Meteo el {date}",
  "rail.noData": "Sin datos para este lugar ({count})",
  "rail.modis":
    "Verdor satelital (NASA MODIS); los meses sin cobertura usan en su lugar el calendario de cultivos",
  "rail.sample":
    "Valores de ejemplo: las cifras de este campo son marcadores de posición hasta que se agreguen las cifras satelitales reales.",
  "rail.spot": "Un punto en el mapa",
  "rail.thisField": "Este campo",
  "rail.unreadable": "No pudimos leer sus datos en este momento.",
  "rail.honduras.eyebrow": "Caso de ejemplo en Honduras",
  "rail.honduras.place": "Choluteca, en el Corredor Seco",
  "rail.honduras.read": "Leer la historia de Honduras",
  "rail.honduras.open": "Abrir el caso de ejemplo en Honduras",
};
