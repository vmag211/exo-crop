// The source line under every chart, table and figure: dataset, years and resolution, linked.
// "Source: NASA GPM IMERG ..., 2000–2025, 0.1° (~10 km)"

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
    <p className={`text-[13px] leading-snug text-muted ${className}`}>
      {list.length > 0 ? (
        <>
          {list.length === 1 ? "Source: " : "Sources: "}
          {list.map((s, i) => (
            <span key={s.url || s.dataset}>
              {i > 0 ? "; " : ""}
              <a href={s.url} target="_blank" rel="noreferrer" className="text-muted underline decoration-line hover:text-field-green">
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
