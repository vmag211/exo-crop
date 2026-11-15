# public/earth

Earth texture for the globe and the descent, bundled so both work offline.

- `blue-marble-5400.jpg` (5400 x 2700): NASA Blue Marble Next Generation with topography and
  bathymetry, December 2004. Equirectangular, longitude -180 to 180, latitude 90 to -90.
- Credit: NASA Earth Observatory (Reto Stöckli, NASA Goddard Space Flight Center). Public domain.
- Source: https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-topography-bathymetry/
  (file `world.topo.bathy.200412.3x5400x2700.jpg`)

## Close-up satellite imagery (not bundled)

The descent ends on real satellite imagery of the field's point, for any point on Earth. It is
fetched live from NASA GIBS while the descent plays, never stored in this repo, and the descent
works fully offline without it (see "Without internet" below).

- Layer id: `Landsat_WELD_CorrectedReflectance_TrueColor_Global_Annual` ("Surface Reflectance
  (NBAR, True Color, Global, Annual, v3.1, Landsat / WELD)"). Cloud-free annual composites, 30 m
  Landsat pixels.
- Service: NASA GIBS WMTS, Web Mercator (`epsg3857/best`), tile matrix set
  `GoogleMapsCompatible_Level12` (zoom 0 to 12, 256 px tiles, about 38 m per tile pixel at the
  equator at zoom 12).
- Time: `2000-12-01`, the latest annual composite the layer offers (it also has 1984-1985,
  1989-1990 and 1999-2000). So the imagery shows the land as it was in 2000, not today; the
  descent says so on screen ("Your field may look different today").
- URL template:
  `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/Landsat_WELD_CorrectedReflectance_TrueColor_Global_Annual/default/2000-12-01/GoogleMapsCompatible_Level12/{z}/{row}/{col}.jpeg`
  (row = XYZ y, col = XYZ x). API docs: https://nasa-gibs.github.io/gibs-api-docs/
- Verified 2026-11-14: HTTP 200 and `access-control-allow-origin: *` over Union County NC,
  Choluteca (Honduras) and Kenya; tiles are cached for 30 days (`cache-control: max-age=2592000`).
  Where the layer has no data (open ocean) GIBS answers 200 with a pure black tile; the descent
  detects and hides those tiles. A tile outside the tile matrix (zoom 13) answers 400.
- Credit (shown on screen): "Landsat WELD annual true-colour imagery, 2000, via NASA GIBS /
  Worldview" (https://worldview.earthdata.nasa.gov/). NASA data is public domain.
- Code: tile maths in `src/components/globe/imagery.ts`, the tile layer in
  `src/components/globe/ImageryPlate.tsx`, the camera and fallbacks in
  `src/components/globe/Descent.tsx`. At most 40 requests per descent (two plates of 5 x 4 tiles:
  zoom 9 for the wide view, zoom 12 for the close-up), none when the browser reports it is offline
  or when the visitor prefers reduced motion.

### Without internet

The bundled Blue Marble texture above is always the base layer, so no frame is ever blank. Its
4096 px version is about 10 km per texel, which is too blurry near the ground, so:

1. Online and the tiles arrive in time: the imagery, anywhere on Earth.
2. Offline or no tiles, and the point is inside the six North Carolina counties: the bundled flat
   county map, faded in early.
3. Offline or no tiles anywhere else: the camera stops about 100 km up, where Blue Marble still
   reads, with the lens over the globe and the caption "Close-up imagery needs internet."
