"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { loadStripe, type Appearance } from "@stripe/stripe-js";
import {
  Elements,
  PaymentElement,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";
import type { PaidPlan } from "@/lib/billing/plans";

const ERRORS: Record<string, string> = {
  BILLING_NOT_CONFIGURED: "Les abonnements seront bientot disponibles.",
  BILLING_BUSY: "Une operation est deja en cours. Reessaie dans un instant.",
  ALREADY_SUBSCRIBED: "Tu as deja un abonnement actif.",
  MULTIPLE_SUBSCRIPTIONS: "Plusieurs abonnements existent. Contacte le support.",
  PROFILE_REQUIRED: "Termine ton profil avant de choisir une offre.",
  BILLING_PRICE_MISMATCH: "Cette offre est momentanement indisponible.",
  INVALID_PLAN: "Cette offre n’existe pas.",
};

/** Le formulaire Stripe reprend les jetons de DESIGN.md : angles vifs, filet 1 px. */
const appearance: Appearance = {
  theme: "flat",
  variables: {
    colorPrimary: "#ff5f1f",
    colorBackground: "#ffffff",
    colorText: "#14100d",
    colorDanger: "#d8402a",
    borderRadius: "0px",
    spacingUnit: "4px",
    fontSizeBase: "16px",
  },
  rules: {
    ".Input": {
      border: "1px solid #e2dbd1",
      boxShadow: "none",
      padding: "12px",
    },
    ".Input:focus": { border: "1px solid #ff5f1f", outline: "none" },
    ".Label": {
      color: "#6b635b",
      fontSize: "11px",
      letterSpacing: "0.1em",
      textTransform: "uppercase",
    },
    ".Tab": { border: "1px solid #e2dbd1", boxShadow: "none" },
    ".Tab--selected": { border: "1px solid #ff5f1f", color: "#14100d" },
  },
};

function Fields({ label, returnUrl }: { label: string; returnUrl: string }) {
  const stripe = useStripe();
  const elements = useElements();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveCard, setSaveCard] = useState(true);
  const inFlight = useRef(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!stripe || !elements || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    // `if_required` garde l'utilisateur dans l'application ; seule une
    // authentification bancaire peut encore ouvrir une etape Stripe.
    const result = await stripe.confirmPayment({
      elements,
      confirmParams: { return_url: returnUrl },
      redirect: "if_required",
    });
    if (result.error) {
      setError(
        result.error.message ?? "Le paiement n’a pas abouti. Reessaie.",
      );
      inFlight.current = false;
      setBusy(false);
      return;
    }
    // Le paiement a abouti : definir la carte par defaut ne doit jamais
    // bloquer la confirmation, donc l'echec est silencieux.
    if (saveCard && result.paymentIntent?.id)
      await fetch("/api/billing/payment-method", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentIntentId: result.paymentIntent.id }),
      }).catch(() => undefined);
    router.push("/account/billing?paiement=succes");
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="grid gap-6">
      <PaymentElement options={{ layout: "tabs" }} />
      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          checked={saveCard}
          onChange={(event) => setSaveCard(event.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-brand"
        />
        <span>
          Enregistrer cette carte pour mes prochains paiements.
          <span className="mt-1 block text-xs text-muted">
            Elle devient ta carte par defaut. Le renouvellement de ton
            abonnement l’utilise dans tous les cas.
          </span>
        </span>
      </label>
      {error ? (
        <p role="alert" className="text-sm text-error">
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={!stripe || busy}
        className="min-h-11 w-full bg-brand px-5 py-4 font-mono text-[11px] font-bold tracking-[0.1em] text-ink hover:bg-ink hover:text-brand disabled:cursor-not-allowed disabled:opacity-50"
      >
        {busy ? "PAIEMENT EN COURS…" : label}
      </button>
      <p className="text-xs leading-relaxed text-muted">
        Paiement chiffre. Les donnees de ta carte ne transitent jamais par nos
        serveurs. Tu peux resilier a tout moment depuis cette page.
      </p>
    </form>
  );
}

export function PaymentForm({
  publishableKey,
  plan,
  label,
  returnUrl,
}: {
  publishableKey: string;
  plan: PaidPlan;
  label: string;
  returnUrl: string;
}) {
  const stripePromise = useMemo(
    () => loadStripe(publishableKey),
    [publishableKey],
  );
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const response = await fetch("/api/billing/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ plan }),
        });
        const data = await response.json();
        if (!active) return;
        if (!response.ok) {
          setError(
            ERRORS[data.error] ??
              "La facturation est indisponible. Reessaie plus tard.",
          );
          return;
        }
        setClientSecret(data.clientSecret);
      } catch {
        if (active) setError("La connexion a echoue. Reessaie.");
      }
    })();
    return () => {
      active = false;
    };
  }, [plan]);

  if (error)
    return (
      <p role="alert" className="border-l-2 border-error pl-4 text-sm">
        {error}
      </p>
    );
  if (!clientSecret)
    return (
      <p role="status" className="font-mono text-[11px] text-muted">
        PREPARATION DU PAIEMENT…
      </p>
    );
  return (
    <Elements
      stripe={stripePromise}
      options={{ clientSecret, appearance, locale: "fr" }}
    >
      <Fields label={label} returnUrl={returnUrl} />
    </Elements>
  );
}
