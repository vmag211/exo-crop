// Plain-language numbers for the reasons and notes: inches and degrees Fahrenheit for US places,
// millimetres and degrees Celsius elsewhere. Pure, no I/O.

const MM_PER_INCH = 25.4;

/** A rain depth with its unit: "0.8 in" or "12 mm". */
export function depth(mm: number, us: boolean): string {
  if (us) {
    const inches = mm / MM_PER_INCH;
    return inches >= 0.095 ? `${inches.toFixed(1)} in` : `${inches.toFixed(2)} in`;
  }
  return mm >= 10 || Number.isInteger(mm) ? `${Math.round(mm)} mm` : `${mm.toFixed(1)} mm`;
}

/** A temperature with its unit: "95 °F" or "35 °C". */
export function temperature(celsius: number, us: boolean): string {
  return us ? `${Math.round((celsius * 9) / 5 + 32)} °F` : `${Math.round(celsius)} °C`;
}

export function percent(share: number): string {
  return `${Math.round(share * 100)}%`;
}

export function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many;
}
