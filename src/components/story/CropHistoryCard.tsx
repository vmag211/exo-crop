// The crop history card: the rotation in words ("Your rotation: corn, then wheat with double-crop
// soybeans"), one block per year in the fixed crop colours, and the source underneath.
// The source is the USDA Cropland Data Layer entry the field file already cites, with the years
// taken from the crop history. A note from the pipeline (_meta.cropHistoryNote) is shown as written.
// The Cropland Data Layer covers the United States only: for a field elsewhere the history is empty
// and the card says "Not enough data" with the reason, never a made-up history.

import { CARD_CLASS } from "@/components/shared/Card";
import { CropHistoryStrip } from "@/components/shared/CropHistoryStrip";
import { historyParts } from "@/components/shared/crops";
import { Icon } from "@/components/shared/Icon";
import { NotEnoughData } from "@/components/shared/NotEnoughData";
import { SourceCaption } from "@/components/shared/SourceCaption";
import { WhatDoesThisMean } from "@/components/shared/WhatDoesThisMean";
import { cropHistorySource, historyOf, rotationInWords, type YearSpan, yearSpan } from "@/components/story/story-data";
import type { LoadedField } from "@/lib/content";
import { getLocale } from "@/lib/i18n/server";
import { makeT, type TFunction } from "@/lib/i18n/translate";
import type { Glossary } from "@/lib/types";

const HEADING_ID = "story-rotation";

/**
 * The line under the heading. With a note from the pipeline the crops may be assumed rather than
 * observed, so the line does not claim they were grown and points at the note instead.
 */
function subtitle(span: YearSpan, hasNote: boolean, t: TFunction): string {
  // Years go in as text so they are never written with a thousands separator.
  const vars = { first: String(span.first), last: String(span.last) };
  const one = span.first === span.last;
  if (hasNote) return t(one ? "story.history.noteOne" : "story.history.noteMany", vars);
  return t(one ? "story.history.grownOne" : "story.history.grownMany", vars);
}

export async function CropHistoryCard({ field, glossary }: { field: LoadedField; glossary: Glossary }) {
  const locale = await getLocale();
  const t = makeT(locale);
  const history = historyOf(field);
  const span = yearSpan(history);
  const label = typeof field.rotation?.label === "string" ? field.rotation.label.trim() : "";
  const rotation = rotationInWords(field, locale) || label;
  const source = cropHistorySource(field);
  const pipelineNote = field._meta?.cropHistoryNote?.trim();
  const twoCropYears = history.some((h) => historyParts(h.crop).length > 1);

  const captionNotes = [
    twoCropYears ? t("story.history.splitBlock") : "",
    !source && !pipelineNote ? t("story.history.noSource") : "",
  ].filter(Boolean);

  const note = pipelineNote ? (
    <p className="flex items-start gap-2.5 rounded-control border border-sky/50 bg-sky/10 px-4 py-3 text-loam">
      <Icon name="info" className="mt-0.5 text-loam-2" />
      <span>{pipelineNote}</span>
    </p>
  ) : null;

  return (
    <section aria-labelledby={HEADING_ID} className={`${CARD_CLASS} p-6`}>
      <p className="eyebrow">{t("story.history.eyebrow")}</p>
      <h2 id={HEADING_ID} className="mt-2 text-h3">
        {history.length > 0 && rotation ? (
          <>
            <span className="text-loam-2">{t("story.history.yourRotation")}</span> {rotation}
          </>
        ) : (
          t("story.history.yourHistory")
        )}
      </h2>
      {span ? <p className="mt-1.5 text-loam-2">{subtitle(span, Boolean(pipelineNote), t)}</p> : null}
      {history.length > 0 ? <WhatDoesThisMean glossary={glossary} glossaryKey="rotation" className="mt-3" /> : null}

      {history.length > 0 ? (
        <>
          {note ? <div className="mt-4">{note}</div> : null}
          <CropHistoryStrip history={history} className="mt-5" />
          <SourceCaption
            sources={source ? [source] : []}
            note={captionNotes.length > 0 ? captionNotes.join(" ") : undefined}
            className="mt-4 border-t border-line pt-3"
          />
        </>
      ) : (
        <NotEnoughData field={field} part="cropHistory" className="mt-5">
          {note}
          {!note ? <p>{t("story.history.noStrip")}</p> : null}
        </NotEnoughData>
      )}
    </section>
  );
}
