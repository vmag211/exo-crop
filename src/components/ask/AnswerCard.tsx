// One answer on a white card: the "AI-written from NASA data" label, a tag that says whether the
// answer is live or saved, the text, the saved question it was matched to (when there was one),
// and numbered source chips that link to each dataset. Client only (imported by AskView).

import { OrbitMark, SavedIcon, SignalIcon } from "@/components/ask/AskIcons";
import { ANSWER_LABEL, normaliseQuestion } from "@/components/ask/conversation";
import { CARD_CLASS } from "@/components/shared/Card";
import { sourceLine, uniqueSources } from "@/components/shared/format";
import { Icon } from "@/components/shared/Icon";
import type { AskAnswer } from "@/components/shared/routes";
import { useT } from "@/lib/i18n/client";
import type { Source } from "@/lib/types";

const TAG_BASE = "inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-caption font-medium";

/** "Saved answer" is quiet on purpose; "Live answer" is outlined. Both always carry the words. */
export function AnswerTag({ mode }: { mode: AskAnswer["mode"] }) {
  const t = useT();
  if (mode === "live") {
    return (
      <span className={`${TAG_BASE} border border-sage bg-paper text-teal`}>
        <SignalIcon size={16} />
        {t("ask.tag.live")}
      </span>
    );
  }
  if (mode === "saved") {
    return (
      <span className={`${TAG_BASE} bg-teal-soft text-loam-2`}>
        <SavedIcon size={16} />
        {t("ask.tag.saved")}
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

/** The numbered source list: mono 12 px, one line per dataset, each a link to where the data lives. */
function SourceList({ sources }: { sources: readonly Source[] }) {
  const t = useT();
  const list = uniqueSources(sources);
  if (list.length === 0) {
    return <p className="text-caption text-muted">{t("ask.sources.none")}</p>;
  }
  return (
    <>
      <p className="eyebrow">{list.length === 1 ? t("ask.source.one") : t("ask.source.other")}</p>
      <ol className="mt-2.5 space-y-1.5">
        {list.map((source, i) => {
          const { name, detail } = sourceParts(source);
          const body = (
            <>
              <span className="w-4 shrink-0 text-muted">{i + 1}</span>
              <span className="min-w-0">
                <span className="text-loam">{name}</span>
                {detail ? <span className="text-muted">{`, ${detail}`}</span> : null}
              </span>
            </>
          );
          const row = "flex items-start gap-2 font-mono text-[12px] leading-5";
          return (
            <li key={source.url || source.dataset}>
              {source.url ? (
                <a
                  href={source.url}
                  target="_blank"
                  rel="noreferrer"
                  className={`${row} group w-fit max-w-full no-underline hover:text-teal`}
                >
                  {body}
                  <Icon name="external" size={16} className="mt-0.5 size-3.5 text-muted group-hover:text-teal" />
                  <span className="sr-only">{t("ask.newTab")}</span>
                </a>
              ) : (
                <span className={row}>{body}</span>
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
  const t = useT();
  const same = normaliseQuestion(asked) === normaliseQuestion(matched);
  return (
    <p className="mx-5 mb-5 flex items-start gap-2 rounded-control bg-teal-soft px-3.5 py-2.5 text-small leading-snug text-loam sm:mx-7">
      <SavedIcon size={16} className="mt-0.5 text-teal" />
      <span>
        {same ? t("ask.matched.same") : t("ask.matched.near")}
        <span className="font-medium">“{matched}”</span>
        {same ? t("ask.matched.sameEnd") : t("ask.matched.nearEnd")}
      </span>
    </p>
  );
}

export function AnswerCard({ question, answer }: { question: string; answer: AskAnswer }) {
  const t = useT();
  const paragraphs = answer.answer
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  return (
    <article className={`${CARD_CLASS} overflow-hidden`}>
      <header className="flex items-center justify-between gap-4 px-5 pt-6 sm:px-7">
        <p className="inline-flex items-center gap-2 text-small font-medium text-teal">
          <OrbitMark size={20} />
          {answer.label && answer.label !== ANSWER_LABEL ? answer.label : t("ask.answer.label")}
        </p>
        <AnswerTag mode={answer.mode} />
      </header>
      <div className="space-y-4 px-5 pb-6 pt-4 text-lede text-loam sm:px-7">
        {paragraphs.map((text, i) => (
          // 32em of 21 px text is about 70 characters a line (ch is the digit width, which runs wide).
          <p key={i} className="max-w-[32em] whitespace-pre-line">
            {text}
          </p>
        ))}
      </div>
      {answer.matchedQuestion ? <MatchedNote asked={question} matched={answer.matchedQuestion} /> : null}
      <footer className="border-t border-line bg-cream/50 px-5 py-5 sm:px-7">
        <SourceList sources={answer.sources} />
      </footer>
    </article>
  );
}
