import { Badge, badgeLabel } from "@/components/register-badges";
import type { TranslationTerm } from "@/lib/schemas/translate";

const CONFIDENT = 0.6;

/** Ligne de terme : mot | sens + explication | badge d'origine. */
export function TermCard({ term }: { term: TranslationTerm }) {
  return (
    <div className="grid gap-2 bg-surface p-4 sm:grid-cols-[minmax(96px,140px)_1fr_auto] sm:items-center sm:gap-4 sm:p-5">
      <span className="font-display text-xl uppercase break-words sm:text-2xl">
        {term.source}
      </span>
      <span className="grid gap-1">
        <span className="text-[15px] text-body sm:text-base">{term.meaning}</span>
        {term.explanation ? (
          <span className="text-[13px] leading-snug text-muted">
            {term.explanation}
          </span>
        ) : null}
      </span>
      <span className="justify-self-start sm:justify-self-end">
        <Badge
          detected={term.confidence >= CONFIDENT}
          title={`Confiance ${Math.round(term.confidence * 100)} %`}
        >
          {badgeLabel(term.origin)}
          {term.confidence < CONFIDENT ? " ?" : ""}
        </Badge>
      </span>
    </div>
  );
}
