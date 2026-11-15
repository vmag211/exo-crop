// The source line under every chart, table and figure: dataset, years and resolution, linked.
// "Source: NASA GPM IMERG ..., 2000–2025, 0.1° (~10 km)". The caption is 13 px muted; the dataset
// names are 12 px mono so they read as references, not sentences.

import { sourceLine, uniqueSources } from "@/components/shared/format";
import type { Source } from "@/lib/types";

export function SourceCaption({
  sources,
  note,
  className = "",
}: {
  sources: readonly Source[];
  /** Extra plain words after the sources, e.g. "Typical planting and harvest windows." */
  note?: string;
  className?: string;
}) {
  const list = uniqueSources(sources);
  if (list.length === 0 && !note) return null;
  return (
    <p className={`text-caption text-muted ${className}`}>
      {list.length > 0 ? (
        <>
          {list.length === 1 ? "Source: " : "Sources: "}
          {list.map((s, i) => (
            <span key={s.url || s.dataset}>
              {i > 0 ? "; " : ""}
              <a
                href={s.url}
                target="_blank"
                rel="noreferrer"
                className="rounded-sm font-mono text-[12px] tracking-normal text-muted underline decoration-line underline-offset-[3px] hover:text-teal hover:decoration-teal"
              >
                {sourceLine(s)}
              </a>
            </span>
          ))}
          {"."}
        </>
      ) : null}
      {note ? <span>{list.length > 0 ? " " : ""}{note}</span> : null}
    </p>
  );
}
