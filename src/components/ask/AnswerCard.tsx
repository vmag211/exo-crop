// One answer on a white card: the "AI-written from NASA data" label, a tag that says whether the
// answer is live or saved, the text, the saved question it was matched to (when there was one),
// and numbered source chips that link to each dataset. Client only (imported by AskView).

import { OrbitMark, SavedIcon, SignalIcon } from "@/components/ask/AskIcons";
import { ANSWER_LABEL, normaliseQuestion } from "@/components/ask/conversation";
import { CARD_CLASS } from "@/components/shared/Card";
import { sourceLine, uniqueSources } from "@/components/shared/format";
import { Icon } from "@/components/shared/Icon";
import type { AskAnswer } from "@/components/shared/routes";
import type { Source } from "@/lib/types";

const TAG_BASE = "inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium";

/** "Saved answer" is quiet on purpose; "Live answer" is outlined. Both always carry the words. */
export function AnswerTag({ mode }: { mode: AskAnswer["mode"] }) {
  if (mode === "live") {
    return (
      <span className={`${TAG_BASE} border border-sage bg-paper text-field-green`}>
        <SignalIcon size={16} />
        Live answer
      </span>
    );
  }
  if (mode === "saved") {
    return (
      <span className={`${TAG_BASE} bg-sage-soft text-loam-2`}>
        <SavedIcon size={16} />
        Saved answer
      </span>
    );
  }
  return null;
}

/** Dataset name with its provider, then the years and resolution the data gives (never invented). */
function sourceParts(source: Source): { name: string; detail: string } {
  const name = sourceLine({ ...source, years: undefined, resolution: undefined });
  const detail = [source.years, source.resolution].filter(Boolean).join(", ");
  return { name, detail };
}

function SourceChips({ sources }: { sources: readonly Source[] }) {
  const list = uniqueSources(sources);
  if (list.length === 0) {
    return <p className="text-[13px] leading-snug text-muted">No sources came back with this answer.</p>;
  }
  return (
    <>
      <p className="text-[13px] font-medium text-loam-2">{list.length === 1 ? "Source" : "Sources"}</p>
      <ol className="mt-2 flex flex-wrap gap-2">
        {list.map((source, i) => {
          const { name, detail } = sourceParts(source);
          const body = (
            <>
              <span className="figure mt-px flex size-5 shrink-0 items-center justify-center rounded-full bg-field-green text-[12px] font-medium text-paper">
                {i + 1}
              </span>
              <span className="min-w-0">
                <span className="font-medium text-loam">{name}</span>
                {detail ? <span className="figure text-loam-2">{`, ${detail}`}</span> : null}
              </span>
            </>
          );
          const chip = "flex items-start gap-2 rounded-control border border-line bg-paper py-1.5 pl-1.5 text-[13px] leading-5";
          return (
            <li key={source.url || source.dataset} className="max-w-full">
              {source.url ? (
                <a
                  href={source.url}
                  target="_blank"
                  rel="noreferrer"
                  className={`${chip} pr-2.5 text-loam-2 no-underline transition-[background-color,border-color] duration-150 hover:border-sage hover:bg-sage-soft`}
                >
                  {body}
                  <Icon name="external" size={16} className="mt-0.5 text-muted" />
                  <span className="sr-only">(opens in a new tab)</span>
                </a>
              ) : (
                <span className={`${chip} pr-3 text-loam-2`}>{body}</span>
              )}
            </li>
          );
        })}
      </ol>
    </>
  );
}

/** Says which saved question the answer belongs to, so a near match is never passed off as exact. */
function MatchedNote({ asked, matched }: { asked: string; matched: string }) {
  const same = normaliseQuestion(asked) === normaliseQuestion(matched);
  return (
    <p className="mx-6 mb-5 flex items-start gap-2 rounded-lg bg-sage-soft px-3.5 py-2.5 text-[14px] leading-snug text-loam">
      <SavedIcon size={16} className="mt-0.5 text-field-green" />
      <span>
        {same ? "Matched the saved question " : "Closest saved question: "}
        <span className="font-medium">“{matched}”</span>
        {same ? "." : ". This is its saved answer, not a new one."}
      </span>
    </p>
  );
}

export function AnswerCard({ question, answer }: { question: string; answer: AskAnswer }) {
  const paragraphs = answer.answer
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  return (
    <article className={`${CARD_CLASS} overflow-hidden`}>
      <header className="flex items-center justify-between gap-4 px-6 pt-5">
        <p className="inline-flex items-center gap-2 text-[14px] font-medium text-field-green">
          <OrbitMark size={20} />
          {answer.label || ANSWER_LABEL}
        </p>
        <AnswerTag mode={answer.mode} />
      </header>
      <div className="space-y-3 px-6 pb-5 pt-3 text-[17px] leading-[1.6] text-loam">
        {paragraphs.map((text, i) => (
          // 30em of 17 px text is about 70 characters a line (ch is the digit width, which runs wide).
          <p key={i} className="max-w-[30em] whitespace-pre-line">
            {text}
          </p>
        ))}
      </div>
      {answer.matchedQuestion ? <MatchedNote asked={question} matched={answer.matchedQuestion} /> : null}
      <footer className="border-t border-line bg-oat/50 px-6 py-4">
        <SourceChips sources={answer.sources} />
      </footer>
    </article>
  );
}
