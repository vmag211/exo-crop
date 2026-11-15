// Shared words used across the app: the language toggle and a few generic labels.
// `es` must have every key of `en` (the type checks it).

export const en = {
  "toggle.label": "Language",
  "toggle.english": "English",
  "toggle.spanish": "Español",
  "toggle.switchTo": "Cambiar a español",
  "toggle.switchToEn": "Switch to English",
  "meta.description":
    "Choose a better rotation for your field. 25 years of NASA satellite data and USDA records, read for one field.",
  "narrow.note": "Exo Crop is built for a laptop or desktop screen. Open it on a wider window to find your field.",
};

export const es: Record<keyof typeof en, string> = {
  "toggle.label": "Idioma",
  "toggle.english": "English",
  "toggle.spanish": "Español",
  "toggle.switchTo": "Cambiar a español",
  "toggle.switchToEn": "Switch to English",
  "meta.description":
    "Elija una mejor rotación de cultivos para su campo. 25 años de datos satelitales de la NASA y registros del USDA, leídos para un solo campo.",
  "narrow.note":
    "Exo Crop está hecho para una pantalla de computadora. Ábralo en una ventana más ancha para encontrar su campo.",
};
