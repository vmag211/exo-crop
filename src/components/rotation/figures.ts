// Finds the figures (a number with its unit) inside a plain sentence, so they can be set in mono.
// The data gives each evidence fact as one sentence with the numbers inside it, for example
// "Union County corn averaged 128 bu/acre and soybeans 37 bu/acre over 2016–2025."
//
// Pure and server-safe. It only splits the sentence: joining the parts back gives the exact
// original text, so no value is ever changed, rounded or invented.

export type FigurePart = { text: string; figure: boolean };

// 128 · 5.6 · 1,200
const NUM = "(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?";
// 1:24,000 (map scale) · 50–100 and 2015–2025 (en dash or hyphen) · 128
const VALUE = `(?:${NUM}:${NUM}|${NUM}(?:[\\u2013-]${NUM})?)`;
// A normal, non-breaking or narrow space between a number and its unit.
const SP = "[ \\u00a0\\u202f]?";
const END = "(?![A-Za-z0-9])";

// bu/acre · lb N/acre · t/ha · mm/yr
const PER = "(?:acre|ac|hectare|ha|year|yr|month|week|day|hour|hr|decade|bu|lb|ton|kg|a\u00f1o|mes|d[i\u00ed]a|hect[a\u00e1]rea)";
const BASE = "(?:bushels?|bu|lbs?|pounds?|tons?|kg|t|g|mm|cm|km|m|inch(?:es)?|in|feet|ft|gallons?|gal|L|acres?|ac|ha)";
const COMPOUND = `${BASE}(?: [NPK])?\\/${PER}`;
// Units that may stand alone after a number. "in" is left out on purpose: it is usually a word.
const WORD =
  "(?:inch(?:es)?|feet|foot|ft|mm|cm|km|m|acres?|hectares?|ha|lbs?|pounds?|tons?|kg|bushels?|bu|months?|years?|weeks?|days?|hours?|percent|degrees?" +
  "|pulgadas?|pies|libras?|toneladas?|hect[a\u00e1]reas?|meses|mes|a\u00f1os?|semanas?|d[i\u00ed]as?|horas?|por ciento|grados?)";
// "6 months a year" · "12 days a year"
const RATE =
  "(?: (?:a|per|each) (?:year|month|week|day|decade|acre|hectare)" +
  "| (?:al|por|cada) (?:a\u00f1o|mes|semana|d[i\u00ed]a|d[e\u00e9]cada|acre|hect[a\u00e1]rea))?";

const UNIT =
  "(?:" +
  `${SP}%` + // 41% · -10 %
  `|${SP}\\u00b0${SP}[CF]${END}` + // 32 °F
  `|${SP}(?:${COMPOUND}|${WORD})${END}${RATE}` + // 128 bu/acre · 6 months a year
  `|-(?:year|month|week|day|inch|acre|foot|hour)${END}` + // 30-year
  `|\\/${PER}${END}` + // $5.60/bu
  ")";

// "10 of 11 years" · "6 of the last 10 years"
const X_OF_Y = `${NUM} (?:(?:out )?of (?:the (?:last|past|next) )?|de (?:los (?:[u\u00fa]ltimos|pasados|pr[o\u00f3]ximos) )?)${NUM}(?:${SP}${WORD}${END})?`;

const TOKEN = new RegExp(`${X_OF_Y}|${VALUE}(?:${UNIT})?`, "g");

const WORD_CHAR = /[A-Za-z0-9_]/;
const SIGN = /[+−-]/;

/**
 * Split a sentence into plain text and figure tokens, in order.
 * A number glued to letters (MOD13Q1, v4, CO2, 2nd, Sentinel-2) is left as plain text.
 */
export function splitFigures(text: string): FigurePart[] {
  const parts: FigurePart[] = [];
  let cursor = 0;

  for (const match of text.matchAll(TOKEN)) {
    let start = match.index;
    const end = start + match[0].length;
    if (start < cursor) continue;

    const before = start > 0 ? text[start - 1] : "";
    const before2 = start > 1 ? text[start - 2] : "";
    const after = end < text.length ? text[end] : "";
    const after2 = end + 1 < text.length ? text[end + 1] : "";

    // Part of a word, a code name, a decimal or a date: leave it alone.
    if (before && (WORD_CHAR.test(before) || /[.,/:°]/.test(before))) continue;
    if (after && WORD_CHAR.test(after)) continue;
    if ((after === "/" || after === ":" || after === "-") && /\d/.test(after2)) continue;

    // "$5.60": the currency sign belongs to the figure.
    if (before === "$") start -= 1;

    if (before && (SIGN.test(before) || before === "–")) {
      // "t+2", "Sentinel-2", "June–2025": joined to a word, not a signed number.
      if (before2 && WORD_CHAR.test(before2)) continue;
      // "+2 °F", "-10 %": the sign belongs to the figure.
      if (SIGN.test(before) && (!before2 || /[\s(]/.test(before2))) start -= 1;
    }

    if (start > cursor) parts.push({ text: text.slice(cursor, start), figure: false });
    parts.push({ text: text.slice(start, end), figure: true });
    cursor = end;
  }

  if (cursor < text.length) parts.push({ text: text.slice(cursor), figure: false });
  return parts;
}
