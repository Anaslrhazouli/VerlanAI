"use client";

import { useState, useTransition } from "react";

import { VoteButtons } from "@/components/vote-buttons";
import {
  deleteAllTranslations,
  deleteTranslation,
} from "@/app/translations/actions";
import type { HistoryEntry } from "@/components/translator";

function HistoryRow({
  entry,
  onDeleted,
}: {
  entry: HistoryEntry;
  onDeleted: (id: string) => void;
}) {
  const [pending, startTransition] = useTransition();

  return (
    <li className="grid gap-2 bg-paper py-4 sm:grid-cols-[1fr_1fr_auto] sm:items-start sm:gap-4">
      <span className="text-base [overflow-wrap:anywhere]">{entry.input}</span>
      <span className="text-base text-muted [overflow-wrap:anywhere]">{entry.output}</span>

      <div className="flex items-center gap-2 justify-self-start sm:justify-self-end">
        <span className="font-mono text-[10px] text-muted">{entry.at}</span>

        {entry.id ? (
          <>
            <VoteButtons translationId={entry.id} initialVote={entry.vote ?? null} />
            <button
              type="button"
              disabled={pending}
              aria-label="Supprimer cette traduction"
              onClick={() =>
                startTransition(async () => {
                  const { ok } = await deleteTranslation(entry.id!);
                  if (ok) onDeleted(entry.id!);
                })
              }
              className="grid h-11 w-11 place-items-center border border-line text-muted transition-colors duration-[120ms] hover:border-error hover:text-error disabled:opacity-50"
            >
              <svg
                viewBox="0 0 24 24"
                width="16"
                height="16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="square"
                strokeLinejoin="miter"
                aria-hidden="true"
              >
                <path d="M4 6h16M9 6V3.5h6V6M6.5 6l1 14h9l1-14M10 10v6M14 10v6" />
              </svg>
            </button>
          </>
        ) : null}
      </div>
    </li>
  );
}

/**
 * Historique du compte, relu en base à chaque chargement de page.
 *
 * Sans compte, `entries` est vide et ce bloc ne s'affiche pas : le mode démo
 * n'écrit rien.
 */
export function HistoryList({ entries }: { entries: HistoryEntry[] }) {
  const [rows, setRows] = useState(entries);
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  if (rows.length === 0) return null;

  const persisted = rows.some((r) => r.id);

  return (
    <div className="grid gap-3 border-t border-line pt-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="font-mono text-[11px] tracking-[0.12em] text-muted">
          HISTORIQUE {persisted ? "" : "— CETTE SESSION"}
        </div>

        {persisted ? (
          confirming ? (
            <div className="flex items-center gap-3 font-mono text-[10px] tracking-[0.1em]">
              <span className="text-muted">TOUT SUPPRIMER ?</span>
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    const { ok } = await deleteAllTranslations();
                    if (ok) setRows([]);
                    setConfirming(false);
                  })
                }
                className="min-h-11 px-2 text-error transition-colors duration-[120ms] hover:text-ink"
              >
                OUI
              </button>
              <button
                type="button"
                onClick={() => setConfirming(false)}
                className="min-h-11 px-2 text-muted transition-colors duration-[120ms] hover:text-ink"
              >
                ANNULER
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirming(true)}
              className="min-h-11 px-2 font-mono text-[10px] tracking-[0.1em] text-muted transition-colors duration-[120ms] hover:text-error"
            >
              TOUT SUPPRIMER
            </button>
          )
        ) : null}
      </div>

      <ul className="grid gap-px bg-line">
        {rows.map((entry, index) => (
          <HistoryRow
            key={entry.id ?? `${entry.at}-${index}`}
            entry={entry}
            onDeleted={(id) => setRows((r) => r.filter((x) => x.id !== id))}
          />
        ))}
      </ul>
    </div>
  );
}
