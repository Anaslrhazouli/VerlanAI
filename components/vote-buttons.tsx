"use client";

import { useState, useTransition } from "react";

import { voteOnTranslation } from "@/app/translations/actions";

/**
 * Icônes tracées à la main plutôt qu'importées : DESIGN.md §5 impose un trait
 * de 1,75 px et des angles vifs, et interdit l'iconographie illustrative.
 * Une librairie d'icônes arriverait avec ses arrondis et son propre style.
 */
function ThumbIcon({ down = false }: { down?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      style={down ? { transform: "rotate(180deg)" } : undefined}
    >
      <path d="M7 10.5 11 3h1.2a2 2 0 0 1 2 2.3L13.6 9h5.1a1.8 1.8 0 0 1 1.8 2.2l-1.5 7A2 2 0 0 1 17 20H7" />
      <path d="M7 10v10H3.6V10z" />
    </svg>
  );
}

type Vote = 1 | -1 | null;

export function VoteButtons({
  translationId,
  initialVote = null,
}: {
  translationId: string;
  initialVote?: Vote;
}) {
  const [vote, setVote] = useState<Vote>(initialVote);
  const [pending, startTransition] = useTransition();

  function cast(next: Exclude<Vote, null>) {
    // Recliquer sur le même avis l'annule : on ne piège pas quelqu'un dans un
    // vote donné par erreur.
    const value: Vote = vote === next ? null : next;
    const previous = vote;

    setVote(value);
    startTransition(async () => {
      const { ok } = await voteOnTranslation(translationId, value);
      if (!ok) setVote(previous);
    });
  }

  const base =
    "grid h-11 w-11 place-items-center border transition-colors duration-[120ms] disabled:opacity-50";

  return (
    <div className="flex items-center gap-2">
      <span className="font-mono text-[10px] tracking-[0.12em] text-muted">
        {vote === 1 ? "MERCI" : vote === -1 ? "NOTÉ" : "UTILE ?"}
      </span>

      <button
        type="button"
        onClick={() => cast(1)}
        disabled={pending}
        aria-pressed={vote === 1}
        aria-label="Cette traduction est utile"
        className={`${base} ${
          vote === 1
            ? "border-ink bg-brand text-ink"
            : "border-line text-muted hover:border-ink hover:text-ink"
        }`}
      >
        <ThumbIcon />
      </button>

      <button
        type="button"
        onClick={() => cast(-1)}
        disabled={pending}
        aria-pressed={vote === -1}
        aria-label="Cette traduction est mauvaise"
        className={`${base} ${
          vote === -1
            ? "border-ink bg-ink text-paper"
            : "border-line text-muted hover:border-ink hover:text-ink"
        }`}
      >
        <ThumbIcon down />
      </button>
    </div>
  );
}
