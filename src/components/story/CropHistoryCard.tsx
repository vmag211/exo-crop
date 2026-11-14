// The crop history card: the rotation in words ("Your rotation: corn, then wheat with double-crop
// soybeans"), one block per year in the fixed crop colours, and the source underneath.
// The source is the USDA Cropland Data Layer entry the field file already cites, with the years
// taken from the crop history. A note from the pipeline (_meta.cropHistoryNote) is shown as written.

import { CARD_CLASS } from "@/components/shared/Card";
import { CropHistoryStrip } from "@/components/shared/CropHistoryStrip";
import { historyParts } from "@/components/shared/crops";
import { Icon } from "@/components/shared/Icon";
import { SourceCaption } from "@/components/shared/SourceCaption";
import { EmptyState } from "@/components/shared/States";
import { cropHistorySource, historyOf, rotationInWords, yearSpan } from "@/components/story/story-data";
import type { LoadedField } from "@/lib/content";

const HEADING_ID = "story-rotation";

export function CropHistoryCard({ field }: { field: LoadedField }) {
  const history = historyOf(field);
  const span = yearSpan(history);
  const label = typeof field.rotation?.label === "string" ? field.rotation.label.trim() : "";
  const rotation = rotationInWords(field) || label;
  const source = cropHistorySource(field);
  const pipelineNote = field._meta?.cropHistoryNote?.trim();
  const twoCropYears = history.some((h) => historyParts(h.crop).length > 1);

  const captionNotes = [
    twoCropYears ? "A split block is two crops in the same year." : "",
    !source && !pipelineNote ? "The field file lists no source for this crop history." : "",
  ].filter(Boolean);

  return (
    <section aria-labelledby={HEADING_ID} className={`${CARD_CLASS} p-6`}>
      <h2 id={HEADING_ID} className="text-[26px]">
        {rotation ? (
          <>
            <span className="text-loam-2">Your rotation:</span> {rotation}
          </>
        ) : (
          "Your crop history"
        )}
      </h2>
      {span ? (
        <p className="mt-1.5 text-[15px] text-loam-2">
          {span.first === span.last
            ? `The crop grown on this field in ${span.first}.`
            : `The crop grown on this field each year, ${span.first} to ${span.last}.`}
        </p>
      ) : null}

      {pipelineNote ? (
        <p className="mt-4 flex items-start gap-2.5 rounded-control border border-sky/50 bg-sky/10 px-4 py-3 text-[15px] text-loam">
          <Icon name="info" className="mt-0.5 text-loam-2" />
          <span>{pipelineNote}</span>
        </p>
      ) : null}

      {history.length > 0 ? (
        <>
          <CropHistoryStrip history={history} className="mt-5" />
          <SourceCaption
            sources={source ? [source] : []}
            note={captionNotes.length > 0 ? captionNotes.join(" ") : undefined}
            className="mt-4 border-t border-line pt-3"
          />
        </>
      ) : (
        <EmptyState className="mt-5">
          {"This field's file has no crop history, so there is no year-by-year strip to draw."}
        </EmptyState>
      )}
    </section>
  );
}
