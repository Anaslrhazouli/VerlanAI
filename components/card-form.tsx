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

function Fields({ returnUrl }: { returnUrl: string }) {
  const stripe = useStripe();
  const elements = useElements();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!stripe || !elements || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    const result = await stripe.confirmSetup({
      elements,
      confirmParams: { return_url: returnUrl },
      redirect: "if_required",
    });
    if (result.error || !result.setupIntent) {
      setError(
        result.error?.message ?? "La carte n’a pas pu etre enregistree.",
      );
      inFlight.current = false;
      setBusy(false);
      return;
    }
    // Stripe a valide la carte ; le serveur verifie qu'elle appartient bien
    // a ce compte avant de la definir par defaut.
    const response = await fetch("/api/billing/payment-method", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ setupIntentId: result.setupIntent.id }),
    });
    if (!response.ok) {
      setError("La carte est validee mais n’a pas pu etre appliquee.");
      inFlight.current = false;
      setBusy(false);
      return;
    }
    router.push("/account/billing?carte=enregistree");
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="grid gap-6">
      <PaymentElement options={{ layout: "tabs" }} />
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
        {busy ? "ENREGISTREMENT…" : "ENREGISTRER CETTE CARTE"}
      </button>
    </form>
  );
}

export function CardForm({
  publishableKey,
  returnUrl,
}: {
  publishableKey: string;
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
        const response = await fetch("/api/billing/payment-method", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
        });
        const data = await response.json();
        if (!active) return;
        if (!response.ok) {
          setError("Le moyen de paiement est indisponible pour le moment.");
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
  }, []);

  if (error)
    return (
      <p role="alert" className="border-l-2 border-error pl-4 text-sm">
        {error}
      </p>
    );
  if (!clientSecret)
    return (
      <p role="status" className="font-mono text-[11px] text-muted">
        CHARGEMENT DU FORMULAIRE…
      </p>
    );
  return (
    <Elements
      stripe={stripePromise}
      options={{ clientSecret, appearance, locale: "fr" }}
    >
      <Fields returnUrl={returnUrl} />
    </Elements>
  );
}
