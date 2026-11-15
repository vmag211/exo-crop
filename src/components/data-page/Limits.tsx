// "What we can't see": the honest list. Each line states a limit that the data or the pipeline code
// itself documents; resolutions are taken from the dataset list so the numbers cannot drift apart.

import type { ReactNode } from "react";

export type Readings = {
  /** Resolution strings as listed for each dataset, e.g. "9 km, 3-hourly (daily mean)". */
  smap?: string;
  imerg?: string;
  grace?: string;
  gaez?: string;
};

type Limit = { lead: string; body: ReactNode };

function Fig({ children }: { children: ReactNode }) {
  return <span className="figure text-[0.94em] sm:whitespace-nowrap text-loam">{children}</span>;
}

function limits(reading: Readings): Limit[] {
  const sizes = [
    reading.smap ? (
      <span key="smap">
        SMAP soil moisture <Fig>{reading.smap}</Fig>
      </span>
    ) : null,
    reading.imerg ? (
      <span key="imerg">
        IMERG rain <Fig>{reading.imerg}</Fig>
      </span>
    ) : null,
    reading.grace ? (
      <span key="grace">
        GRACE-FO water storage <Fig>{reading.grace}</Fig>
      </span>
    ) : null,
  ].filter((node): node is NonNullable<typeof node> => node !== null);

  return [
    {
      lead: "Gross revenue, not profit.",
      body: "The income score is the five-year average price times yield for each crop. It leaves out what you spend on seed, fertilizer, fuel, labor and machinery, so a high score is not a promise of money in your pocket.",
    },
    {
      lead: "Satellites see kilometers, not your fence line: check locally.",
      body: (
        <>
          A single field is far smaller than one satellite reading, so the numbers describe the land around you, not your
          exact ground.
          {sizes.length > 0 ? (
            <>
              {" "}
              One reading covers:{" "}
              {sizes.map((node, i) => (
                <span key={i}>
                  {i > 0 ? "; " : ""}
                  {node}
                </span>
              ))}
              .
            </>
          ) : null}{" "}
          Walk the field, and ask your extension agent before you act.
        </>
      ),
    },
    {
      lead: "Your crop history is a satellite estimate.",
      body: "Each year's crop comes from the USDA Cropland Data Layer, which labels crops by how they look from space. A year can be mislabelled, and what you actually grew may differ. If it does, the rotation we name for you will too.",
    },
    {
      lead: "Some instruments only glance.",
      body: "ECOSTRESS passes are days to weeks apart and many are cloudy, so it points to hot spots but never gives a daily record. GRACE-FO describes a region, not a field, and it has no readings from July 2017 to May 2018, when the first pair of satellites ended and the next pair began.",
    },
    {
      lead: "The planting model leaves things out.",
      body: "It does not model soil temperature, seed depth or crop variety. Good sowing days cluster in the same wet week, so it has seen fewer separate seasons than the number of days suggests. The forecast reaches 16 days, so risk further out leans on past seasons alone.",
    },
    {
      lead: "A score ranks your options. It does not forecast your yield.",
      body: "Each rotation is scored against the others for your field using NASA and USDA evidence and a table of crop facts. The scores help you compare. They say nothing certain about next season.",
    },
    {
      lead: "Outside the United States, parts of your field page are blank.",
      body: "The USDA Cropland Data Layer and the SSURGO soil survey cover the United States only, and the live field outlines cover little beyond Minnesota. For a place elsewhere, crop history and the soil survey say \u201cNot enough data\u201d rather than a guess. Rain, temperature, greenness, slope and the forecast still come from services that work worldwide.",
    },
    {
      lead: "Honduras is a coarser estimate.",
      body: (
        <>
          The USDA Cropland Data Layer does not cover Honduras, so there is no field-level crop history there: the
          Honduras page assumes maize every year.
          {reading.gaez ? (
            <>
              {" "}
              Crop suitability comes from FAO GAEZ maps, which see <Fig>{reading.gaez}</Fig>.
            </>
          ) : null}
        </>
      ),
    },
  ];
}

export function Limits({ reading }: { reading: Readings }) {
  const items = limits(reading);
  return (
    <ul className="space-y-9">
      {items.map((item) => (
        <li key={item.lead} className="border-l-2 border-clay pl-6">
          <h3 className="text-h4">{item.lead}</h3>
          <p className="mt-2 max-w-[66ch] text-body text-loam-2">{item.body}</p>
        </li>
      ))}
    </ul>
  );
}
