// Is there a saved NASA true-colour picture of Choluteca for the hero?
// The picture is optional: public/showcase/choluteca-truecolor.jpg, saved ahead of time from
// NASA GIBS so the page never calls the network. Without it the hero draws the inline locator.
// Source of the picture: NASA GIBS WMS, layer MODIS_Terra_CorrectedReflectance_TrueColor, 10 Feb 2026.
// https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi

import { access } from "node:fs/promises";
import path from "node:path";

import { cacheLife } from "next/cache";

/** Where the browser finds the picture (served from public/). */
export const TRUECOLOR_SRC = "/showcase/choluteca-truecolor.jpg";
export const TRUECOLOR_CAPTION = "NASA GIBS · MODIS Terra true colour · 10 Feb 2026";

/** True when the picture file exists. Behind "use cache": the check runs when the page is built, not per visit. */
export async function hasTrueColourPicture(): Promise<boolean> {
  "use cache";
  cacheLife("max");
  try {
    await access(path.join(process.cwd(), "public", "showcase", "choluteca-truecolor.jpg"));
    return true;
  } catch {
    return false;
  }
}
