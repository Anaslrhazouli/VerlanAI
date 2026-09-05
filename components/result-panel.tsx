import { CopyButton } from "@/components/copy-button";
import { ShareButton } from "@/components/share-button";
import { VoteButtons } from "@/components/vote-buttons";
import { RegisterBadges } from "@/components/register-badges";
import { TermCard } from "@/components/term-card";
import type { TranslateMode, TranslationResult } from "@/lib/schemas/translate";

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

type Segment = { text: string; hit: boolean };

/** Decoupe la phrase analysee en segments, en surlignant les termes detectes. */
function buildSegments(text: string, result: TranslationResult): Segment[] {
  const sources = Array.from(
    new Set(result.terms.map((t) => t.source.trim()).filter((s) => s.length > 0)),
  ).sort((a, b) => b.length - a.length);

  if (sources.length === 0) return [{ text, hit: false }];

  const lower = new Set(sources.map((s) => s.toLowerCase()));
  const pattern = new RegExp(`(${sources.map(escapeRegExp).join("|")})`, "gi");

  return text
    .split(pattern)
    .filter((part) => part.length > 0)
    .map((part) => ({ text: part, hit: lower.has(part.toLowerCase()) }));
}

function MonoLabel({
  children,
  tone = "muted",
}: {
  children: React.ReactNode;
  tone?: "muted" | "brand";
}) {
  return (
    <div
      className={`font-mono text-[11px] tracking-[0.12em] ${
        tone === "brand" ? "text-brand" : "text-muted"
      }`}
    >
      {children}
    </div>
  );
}

/**
 * Affichage du resultat (design app / landing) :
 * phrase analysee → resultat + actions → alternative → registres → termes.
 */
export function ResultPanel({
  data,
  sourceText,
  mode,
  isDemo,
  compact = false,
  busy = false,
  onRerun,
  translationId = null,
  showExplanations = true,
}: {
  data: TranslationResult;
  sourceText: string;
  mode: TranslateMode;
  isDemo: boolean;
  compact?: boolean;
  busy?: boolean;
  onRerun?: () => void;
  /** Absent en mode démo et si l'écriture en base a échoué : pas de vote. */
  translationId?: string | null;
  showExplanations?: boolean;
}) {
  const segments = buildSegments(sourceText, data);

  return (
    <div className={`grid ${compact ? "gap-5 border-t border-line pt-5" : "gap-8"}`}>
      <div className="grid gap-2.5">
        <MonoLabel>PHRASE ANALYSÉE</MonoLabel>
        <p
          className={`${compact ? "text-[17px]" : "text-[19px]"} leading-relaxed text-muted [overflow-wrap:anywhere]`}
        >
          {segments.map((segment, index) =>
            segment.hit ? (
              <mark key={index} className="bg-brand text-ink">
                {segment.text}
              </mark>
            ) : (
              <span key={index}>{segment.text}</span>
            ),
          )}
        </p>
      </div>

      <div
        className={`grid gap-3 ${compact ? "" : "border-t border-line pt-7"}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <MonoLabel tone="brand">RÉSULTAT</MonoLabel>
          <div className="flex flex-wrap items-center gap-1">
            <CopyButton value={data.result} />
            <ShareButton input={{ sourceText, resultText: data.result, mode, isDemo }} />
            {onRerun ? (
              <button
                type="button"
                onClick={onRerun}
                disabled={busy}
                className="min-h-11 px-2 font-mono text-[10px] tracking-[0.1em] text-muted transition-colors duration-[120ms] hover:text-ink disabled:opacity-50"
              >
                RELANCER
              </button>
            ) : null}
          </div>
        </div>
        <p
          className={`${
            compact ? "text-[21px] sm:text-[25px]" : "text-[26px] sm:text-[32px]"
          } leading-[1.35] font-semibold [overflow-wrap:anywhere]`}
        >
          {data.result}
        </p>
        {showExplanations && data.contextNote ? (
          <p className="text-[15px] leading-normal text-muted">{data.contextNote}</p>
        ) : null}

        {translationId ? (
          <div className="mt-1 flex justify-end">
            <VoteButtons translationId={translationId} />
          </div>
        ) : null}
      </div>

      {data.alternative ? (
        <div className="grid gap-2.5">
          <div className="flex items-center justify-between gap-4">
            <MonoLabel>ALTERNATIVE</MonoLabel>
            <CopyButton value={data.alternative} />
          </div>
          <p className="text-lg leading-normal font-semibold sm:text-xl">
            {data.alternative}
          </p>
        </div>
      ) : null}

      {showExplanations && data.detectedRegisters.length > 0 ? (
        <div className="grid gap-2.5">
          <MonoLabel>REGISTRES DÉTECTÉS</MonoLabel>
          <RegisterBadges registers={data.detectedRegisters} />
        </div>
      ) : null}

      {showExplanations ? (
        <div className="grid gap-2.5">
          <MonoLabel>TERMES DÉTECTÉS · {data.terms.length}</MonoLabel>
          {data.terms.length > 0 ? (
            <div className="grid gap-px border border-line bg-line">
              {data.terms.map((term, index) => (
                <TermCard key={`${term.source}-${index}`} term={term} />
              ))}
            </div>
          ) : (
            <p className="text-[15px] text-muted">
              Aucun terme non standard détecté.
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}
