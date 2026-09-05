"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { PaidPlan } from "@/lib/billing/plans";

const ERRORS: Record<string, string> = {
  BILLING_NOT_CONFIGURED: "Les abonnements seront bientôt disponibles.",
  BILLING_BUSY:
    "Une opération est déjà en cours. Réessaie dans quelques instants.",
  ALREADY_SUBSCRIBED:
    "Tu as déjà un abonnement. Modifie-le depuis Mon abonnement.",
  MULTIPLE_SUBSCRIPTIONS:
    "Vérifie tes abonnements dans le portail de facturation.",
  PROFILE_REQUIRED: "Termine ton profil avant de choisir une offre.",
  NO_SUBSCRIPTION: "Tu n’as pas encore d’abonnement à gérer.",
};
export function BillingButton({
  kind,
  plan,
  enabled,
  children,
}: {
  kind: "checkout" | "portal";
  plan?: PaidPlan;
  enabled: boolean;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsProfile, setNeedsProfile] = useState(false);
  const inFlight = useRef(false);
  async function launch() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    setNeedsProfile(false);
    try {
      const response = await fetch(`/api/billing/${kind}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan }),
      });
      const data = await response.json();
      if (response.status === 401) {
        router.push("/login");
        return;
      }
      if (!response.ok) {
        setNeedsProfile(data.error === "PROFILE_REQUIRED");
        setError(
          ERRORS[data.error] ??
            "La facturation est indisponible. Réessaie plus tard.",
        );
        return;
      }
      const url = new URL(data.url);
      if (
        url.protocol !== "https:" ||
        !["checkout.stripe.com", "billing.stripe.com"].includes(url.hostname)
      )
        throw new Error("INVALID_REDIRECT");
      window.location.assign(url.href);
    } catch {
      setError("La connexion a échoué. Réessaie.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="grid gap-3">
      <button
        type="button"
        onClick={() => void launch()}
        disabled={!enabled || busy}
        className="min-h-11 w-full bg-brand px-5 py-4 font-mono text-[11px] font-bold tracking-[0.1em] text-ink hover:bg-ink hover:text-brand disabled:cursor-not-allowed disabled:opacity-50"
      >
        {busy ? "OUVERTURE…" : !enabled ? "BIENTÔT DISPONIBLE" : children}
      </button>
      {error ? (
        <p role="alert" className="text-sm text-error">
          {error}{" "}
          <Link
            href={needsProfile ? "/account" : "/account/billing"}
            className="underline"
          >
            {needsProfile ? "Compléter mon profil" : "Mon abonnement"}
          </Link>
        </p>
      ) : null}
    </div>
  );
}
