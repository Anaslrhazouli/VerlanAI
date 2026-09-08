"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

const ERRORS: Record<string, string> = {
  NO_SUBSCRIPTION: "Tu n’as pas encore d’abonnement a gerer.",
  BILLING_BUSY: "Une operation est deja en cours. Reessaie dans un instant.",
  BILLING_NOT_CONFIGURED: "La facturation est indisponible.",
};

export function CancelSubscription({
  cancelAtPeriodEnd,
  periodEnd,
}: {
  cancelAtPeriodEnd: boolean;
  periodEnd: string | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  async function send(cancel: boolean) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/billing/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cancel }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(
          ERRORS[data.error] ?? "L’operation a echoue. Reessaie plus tard.",
        );
        return;
      }
      setConfirming(false);
      router.refresh();
    } catch {
      setError("La connexion a echoue. Reessaie.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  if (cancelAtPeriodEnd)
    return (
      <div className="grid gap-3">
        <p className="border-l-2 border-brand pl-4 text-sm">
          Ton abonnement prend fin{periodEnd ? ` le ${periodEnd}` : ""}. Tu
          gardes tes droits jusque-la.
        </p>
        <button
          type="button"
          onClick={() => void send(false)}
          disabled={busy}
          className="min-h-11 border border-ink px-5 py-4 font-mono text-[11px] hover:text-brand disabled:opacity-50"
        >
          {busy ? "…" : "REPRENDRE MON ABONNEMENT"}
        </button>
        {error ? (
          <p role="alert" className="text-sm text-error">
            {error}
          </p>
        ) : null}
      </div>
    );

  return (
    <div className="grid gap-3">
      {confirming ? (
        <>
          <p className="border-l-2 border-line pl-4 text-sm">
            La resiliation prend effet
            {periodEnd ? ` le ${periodEnd}` : " en fin de periode"}. Tu gardes
            tes traductions et ton historique jusque-la.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => void send(true)}
              disabled={busy}
              className="min-h-11 border border-error px-5 py-4 font-mono text-[11px] text-error hover:bg-error hover:text-paper disabled:opacity-50"
            >
              {busy ? "…" : "CONFIRMER LA RESILIATION"}
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              disabled={busy}
              className="min-h-11 border border-ink px-5 py-4 font-mono text-[11px] hover:text-brand disabled:opacity-50"
            >
              GARDER MON OFFRE
            </button>
          </div>
        </>
      ) : (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="min-h-11 border border-line px-5 py-4 font-mono text-[11px] text-muted hover:border-error hover:text-error"
        >
          RESILIER MON ABONNEMENT
        </button>
      )}
      {error ? (
        <p role="alert" className="text-sm text-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
