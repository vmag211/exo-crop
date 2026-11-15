// Geometry for the Central America locator in the /honduras hero. Pure: no I/O, no clock, no
// randomness, so it renders the same on the server every time and needs no network.
//
// The two outlines below are hand-simplified coastlines and borders (about 0.3 degrees of
// error, one dot is 0.4 degrees). They are a schematic for "where is this", not a map to measure
// from, and the caption in the hero says so. Points are [longitude, latitude] in degrees, in the
// order you would walk the outline.

export type LonLat = readonly [number, number];

/** The picture's frame in degrees. Equirectangular: one degree is the same number of pixels both ways. */
export const FRAME = { west: -94.5, east: -76.5, south: 6, north: 21.5 } as const;
/** Pixels per degree, so the viewBox is 468 by 403. */
export const PX_PER_DEGREE = 26;
export const VIEW_W = (FRAME.east - FRAME.west) * PX_PER_DEGREE;
export const VIEW_H = (FRAME.north - FRAME.south) * PX_PER_DEGREE;

/** Southern Mexico, Guatemala, Belize, El Salvador, Honduras, Nicaragua, Costa Rica, Panama and a corner of Colombia, cut at the frame. */
const LAND: readonly LonLat[] = [
  // Pacific side, north-west to south-east
  [-94.5, 16.3], [-93.6, 15.9], [-92.7, 15.0], [-92.2, 14.55], [-91.4, 13.95], [-90.5, 13.85],
  [-89.5, 13.45], [-88.5, 13.2], [-87.9, 13.15], [-87.6, 13.38], [-87.3, 13.2], [-87.5, 12.9],
  [-87.0, 12.5], [-86.3, 11.9], [-85.9, 11.0], [-85.65, 10.35], [-85.25, 9.85], [-84.9, 9.6],
  [-84.6, 9.8], [-84.0, 9.55], [-83.6, 9.0], [-83.35, 8.5], [-82.9, 8.3], [-82.2, 8.2],
  [-81.5, 8.1], [-81.2, 7.6], [-80.6, 7.25], [-80.2, 7.7], [-80.4, 8.2], [-79.9, 8.35],
  [-79.5, 8.9], [-78.9, 9.1], [-78.3, 8.4], [-77.9, 7.4], [-77.6, 6.4],
  // Frame edge through Colombia
  [-77.5, 6.0], [-76.5, 6.0], [-76.5, 8.9],
  // Caribbean side, south-east to north-west
  [-77.3, 8.65], [-77.9, 9.2], [-78.6, 9.55], [-79.4, 9.6], [-79.9, 9.3], [-80.5, 9.2],
  [-81.2, 8.8], [-81.9, 8.85], [-82.4, 9.1], [-82.7, 9.55], [-83.0, 10.0], [-83.4, 10.4],
  [-83.7, 10.9], [-83.65, 11.4], [-83.7, 12.0], [-83.5, 12.6], [-83.3, 13.3], [-83.4, 14.0],
  [-83.25, 14.9], [-83.6, 15.4], [-84.3, 15.8], [-85.0, 16.0], [-86.0, 15.9], [-86.9, 15.8],
  [-87.6, 15.9], [-88.2, 15.75], [-88.6, 15.8], [-88.3, 16.2], [-88.2, 17.0], [-88.1, 17.6],
  [-88.3, 18.3], [-87.9, 18.3], [-87.7, 18.7], [-87.5, 19.5], [-87.4, 20.1], [-86.8, 21.1],
  [-87.0, 21.5],
  // Yucatan north coast, then back down the Gulf side to the frame edge
  [-88.6, 21.5], [-89.6, 21.3], [-90.3, 21.1], [-90.4, 20.2], [-90.5, 19.7], [-90.6, 19.3],
  [-91.1, 18.8], [-91.6, 18.6], [-92.4, 18.6], [-93.0, 18.5], [-93.8, 18.4], [-94.4, 18.15],
  [-94.5, 18.15],
];

/** Honduras: the Guatemala and El Salvador borders, the Caribbean coast, the Nicaragua border and the Gulf of Fonseca. */
const HONDURAS: readonly LonLat[] = [
  [-89.35, 14.42], [-88.9, 14.95], [-88.4, 15.3], [-88.2, 15.72], [-87.4, 15.85], [-86.5, 15.8],
  [-85.0, 15.98], [-84.1, 15.82], [-83.4, 15.2], [-83.15, 15.0], [-83.7, 14.8], [-84.5, 14.65],
  [-85.0, 14.45], [-85.7, 13.95], [-86.4, 13.78], [-86.7, 13.55], [-87.0, 13.2], [-87.3, 13.2],
  [-87.6, 13.38], [-87.8, 13.5], [-88.2, 13.85], [-88.9, 14.15],
];

/** Ray casting: is the point inside the outline? */
function inside(lon: number, lat: number, outline: readonly LonLat[]): boolean {
  let yes = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [xi, yi] = outline[i];
    const [xj, yj] = outline[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) yes = !yes;
  }
  return yes;
}

export const toX = (lon: number) => (lon - FRAME.west) * PX_PER_DEGREE;
export const toY = (lat: number) => (FRAME.north - lat) * PX_PER_DEGREE;

export type Dot = { x: number; y: number; honduras: boolean };

/** Land dots on a staggered grid (every other row shifted half a step), flagged when they fall inside Honduras. */
function landDots(stepDegrees: number): Dot[] {
  const dots: Dot[] = [];
  let row = 0;
  for (let lat = FRAME.north - stepDegrees / 2; lat > FRAME.south; lat -= stepDegrees, row++) {
    const shift = row % 2 === 0 ? 0 : stepDegrees / 2;
    for (let lon = FRAME.west + stepDegrees / 2 + shift; lon < FRAME.east; lon += stepDegrees) {
      if (!inside(lon, lat, LAND)) continue;
      dots.push({ x: toX(lon), y: toY(lat), honduras: inside(lon, lat, HONDURAS) });
    }
  }
  return dots;
}

/** Built once when the module loads. */
export const DOTS: readonly Dot[] = landDots(0.4);

/** Graticule lines every five degrees that fall inside the frame, with their labels. */
export const MERIDIANS = [-90, -85, -80] as const;
export const PARALLELS = [10, 15, 20] as const;
