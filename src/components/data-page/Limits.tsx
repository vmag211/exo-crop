// "What we can't see": the honest list. Each line states a limit that the data or the pipeline code
// itself documents; resolutions are taken from the dataset list so the numbers cannot drift apart.

import type { ReactNode } from "react";

import { getT } from "@/lib/i18n/server";
import type { TFunction } from "@/lib/i18n/translate";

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

function limits(reading: Readings, t: TFunction): Limit[] {
  const sizes = [
    reading.smap ? (
      <span key="smap">
        {t("dataPage.limits.size.smap")} <Fig>{reading.smap}</Fig>
      </span>
    ) : null,
    reading.imerg ? (
      <span key="imerg">
        {t("dataPage.limits.size.imerg")} <Fig>{reading.imerg}</Fig>
      </span>
    ) : null,
    reading.grace ? (
      <span key="grace">
        {t("dataPage.limits.size.grace")} <Fig>{reading.grace}</Fig>
      </span>
    ) : null,
  ].filter((node): node is NonNullable<typeof node> => node !== null);

  return [
    {
      lead: t("dataPage.limits.revenue.lead"),
      body: t("dataPage.limits.revenue.body"),
    },
    {
      lead: t("dataPage.limits.satellites.lead"),
      body: (
        <>
          {t("dataPage.limits.satellites.a")}
          {sizes.length > 0 ? (
            <>
              {" "}
              {t("dataPage.limits.satellites.covers")}{" "}
              {sizes.map((node, i) => (
                <span key={i}>
                  {i > 0 ? "; " : ""}
                  {node}
                </span>
              ))}
              .
            </>
          ) : null}{" "}
          {t("dataPage.limits.satellites.b")}
        </>
      ),
    },
    {
      lead: t("dataPage.limits.history.lead"),
      body: t("dataPage.limits.history.body"),
    },
    {
      lead: t("dataPage.limits.glance.lead"),
      body: t("dataPage.limits.glance.body"),
    },
    {
      lead: t("dataPage.limits.model.lead"),
      body: t("dataPage.limits.model.body"),
    },
    {
      lead: t("dataPage.limits.score.lead"),
      body: t("dataPage.limits.score.body"),
    },
    {
      lead: t("dataPage.limits.outside.lead"),
      body: t("dataPage.limits.outside.body"),
    },
    {
      lead: t("dataPage.limits.honduras.lead"),
      body: (
        <>
          {t("dataPage.limits.honduras.a")}
          {reading.gaez ? (
            <>
              {" "}
              {t("dataPage.limits.honduras.gaez")} <Fig>{reading.gaez}</Fig>.
            </>
          ) : null}
        </>
      ),
    },
  ];
}

export async function Limits({ reading }: { reading: Readings }) {
  const t = await getT();
  const items = limits(reading, t);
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
