// "Sample case": the Honduras example field, on a deep teal card so it stands out from the cream page.
// The place, size and strategy names are read from data/fields/choluteca.json, so the card follows the
// file. The words around them describe the page it links to.

import Link from "next/link";

import { buttonClass } from "@/components/shared/Button";
import { Chip } from "@/components/shared/Chip";
import { formatCoordinates } from "@/components/shared/format";
import { Icon } from "@/components/shared/Icon";
import type { LoadedField } from "@/lib/content";
import { getLocale, getT } from "@/lib/i18n/server";

export async function HondurasShowcase({ field }: { field: LoadedField | null }) {
  const locale = await getLocale();
  const t = await getT();
  const strategies = field?.strategies ?? [];
  const where = field ? formatCoordinates(field.lat, field.lon, locale) : null;
  const acres = field && typeof field.acres === "number" && field.acres > 0 ? field.acres : null;
  const cropNote = field?._meta?.cropHistoryNote;
  const sample = field?._meta?.mock === true;

  return (
    <section
      id="next"
      aria-labelledby="next-heading"
      className="on-dark scroll-mt-24 overflow-hidden rounded-card bg-teal-deep shadow-lift"
    >
      <div className="grid grid-cols-1 gap-x-16 gap-y-10 p-6 sm:p-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:p-12">
        <div>
          <p className="eyebrow">{t("dataPage.showcase.eyebrow")}</p>
          <h2 id="next-heading" className="mt-4 text-h1">
            {t("dataPage.showcase.title")}
          </h2>
          <p className="mt-5 max-w-[52ch] text-lede text-on-dark-muted">{t("dataPage.showcase.lede")}</p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Chip tone="inverse">{t("dataPage.showcase.chip.coarse")}</Chip>
            {sample ? <Chip tone="inverse">{t("dataPage.showcase.chip.sample")}</Chip> : null}
          </div>
          <Link href="/honduras" className={buttonClass("inverse", "lg", "mt-9")}>
            {t("dataPage.showcase.button")}
            <Icon name="arrowRight" size={20} />
          </Link>
        </div>

        <div className="self-center">
          {strategies.length > 0 ? (
            <>
              <p className="eyebrow">
                {strategies.length === 1
                  ? t("dataPage.showcase.strategies.one")
                  : t("dataPage.showcase.strategies.other", { count: strategies.length })}
              </p>
              <ol className="mt-4 divide-y divide-paper/15 border-y border-paper/15">
                {strategies.map((s, i) => (
                  <li key={s.id} className="grid grid-cols-[36px_minmax(0,1fr)] items-baseline py-4">
                    <span aria-hidden="true" className="figure text-small text-on-dark-muted">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className="text-h4">{s.name}</span>
                  </li>
                ))}
              </ol>
            </>
          ) : (
            <p className="text-body text-on-dark-muted">{t("dataPage.showcase.none")}</p>
          )}

          {where || acres !== null ? (
            <dl className="mt-6 grid grid-cols-2 gap-x-8 text-small">
              {where ? (
                <div>
                  <dt className="text-caption font-medium text-on-dark-muted">{t("dataPage.showcase.where")}</dt>
                  <dd className="mt-1.5 text-body">{where}</dd>
                </div>
              ) : null}
              {acres !== null ? (
                <div>
                  <dt className="text-caption font-medium text-on-dark-muted">{t("dataPage.showcase.size")}</dt>
                  <dd className="figure mt-1.5 text-body">{t("dataPage.showcase.acres", { count: acres })}</dd>
                </div>
              ) : null}
            </dl>
          ) : null}
          {cropNote ? <p className="mt-5 text-small text-on-dark-muted">{cropNote}</p> : null}
        </div>
      </div>
    </section>
  );
}
