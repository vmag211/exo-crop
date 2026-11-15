// UI copy for the "globe" namespace. Keys are used as t("globe.<key>").
// `es` must have every key of `en` (the type checks it). Placeholders: {name}.

export const en = {
  west: "W",

  // GlobeCard
  open: "Open",
  openField: "Open this field",
  thisSpot: "This spot",
  analyseSpot: "Analyze this spot",
  landNote:
    "Exo Crop reads 25 years of NASA data for this point. Outside the US there is no USDA crop history, and we say so.",
  water: "That looks like water. Pick a spot on land.",
  ice: "Ice and snow here: no farmland data.",
  close: "Close",
  opening: "Opening…",

  // Globe
  flatAlt: "A flat map of the whole Earth from NASA Blue Marble imagery",
  still: "A still view of Earth: the turning globe could not start in this browser.",
  marked: "Marked: {names}.",
  markedMany: "{count} places are marked: use the list of places that follows the globe.",
  "hint.both": "Click a dot to open a field, or any land to analyze that spot.",
  "hint.dots": "Click a dot to open a field.",
  "hint.land": "Click any land to analyze that spot.",
  roledescription: "interactive globe",
  surfaceLabel:
    "Globe of the Earth from NASA Blue Marble imagery. Drag it, or use the arrow keys, to turn it. Plus and minus zoom. Enter opens the spot at the centre.",
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  placesLabel: "Places marked on the globe",
  captionDark: "Drag to turn, pinch or use + and − to zoom.",
  captionLight: "Drag the globe, or focus it and use the arrow keys, to turn it.",
  loading: "Loading the globe",

  // Descent
  "descent.noImagery": "No close-up imagery for this spot.",
  "descent.offline": "Close-up imagery needs internet.",
  "descent.watched": "NASA satellites have watched this field since 2000.",
  "descent.label": "Flying down to your field",
  "descent.yourField": "Your field",
  "descent.skip": "Skip",
};

export const es: Record<keyof typeof en, string> = {
  west: "O",

  open: "Abrir",
  openField: "Abrir esta parcela",
  thisSpot: "Este punto",
  analyseSpot: "Analizar este punto",
  landNote:
    "Exo Crop lee 25 años de datos de la NASA para este punto. Fuera de EE. UU. no hay historial de cultivos del USDA, y lo decimos.",
  water: "Eso parece agua. Elija un punto en tierra.",
  ice: "Aquí hay hielo y nieve: no hay datos de tierras de cultivo.",
  close: "Cerrar",
  opening: "Abriendo…",

  flatAlt: "Un mapa plano de toda la Tierra con imágenes NASA Blue Marble",
  still: "Una vista fija de la Tierra: el globo giratorio no pudo iniciarse en este navegador.",
  marked: "Marcados: {names}.",
  markedMany: "Hay {count} lugares marcados: use la lista de lugares que sigue al globo.",
  "hint.both": "Haga clic en un punto para abrir una parcela, o en cualquier tierra para analizar ese lugar.",
  "hint.dots": "Haga clic en un punto para abrir una parcela.",
  "hint.land": "Haga clic en cualquier tierra para analizar ese lugar.",
  roledescription: "globo interactivo",
  surfaceLabel:
    "Globo de la Tierra con imágenes NASA Blue Marble. Arrástrelo, o use las flechas, para girarlo. Más y menos acercan o alejan. Enter abre el punto del centro.",
  zoomIn: "Acercar",
  zoomOut: "Alejar",
  placesLabel: "Lugares marcados en el globo",
  captionDark: "Arrastre para girar; pellizque o use + y − para acercar o alejar.",
  captionLight: "Arrastre el globo, o selecciónelo y use las flechas, para girarlo.",
  loading: "Cargando el globo",

  "descent.noImagery": "No hay imágenes de cerca para este punto.",
  "descent.offline": "Las imágenes de cerca necesitan internet.",
  "descent.watched": "Los satélites de la NASA observan esta parcela desde 2000.",
  "descent.label": "Bajando hasta su parcela",
  "descent.yourField": "Su parcela",
  "descent.skip": "Saltar",
};
