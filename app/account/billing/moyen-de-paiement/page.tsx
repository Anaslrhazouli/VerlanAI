import type { Metadata } from "next";
import Link from "next/link";
import { getAccount, readSubscription } from "@/lib/account";
import { billingServices } from "@/lib/billing/service";
import { readDefaultCard, type CardSummary } from "@/lib/billing/subscribe";
import { billingConfig, stripePublishableKey } from "@/lib/billing/config";
import { CardForm } from "@/components/card-form";

export const metadata: Metadata = { title: "Moyen de paiement — Verlan.ai" };

export default async function MoyenDePaiementPage() {
  const { user } = await getAccount();
  const subscription = await readSubscription(user.id);
  const publishableKey = stripePublishableKey();

  let card: CardSummary = null;
  if (subscription?.stripe_customer_id) {
    try {
      card = await readDefaultCard(
        billingServices(),
        subscription.stripe_customer_id,
      );
    } catch {
      card = null;
    }
  }

  return (
    <div className="max-w-3xl">
      <p className="font-mono text-[11px] tracking-[0.12em] text-brand">
        CARTE ENREGISTREE
      </p>
      <h1 className="mt-4 font-display text-5xl uppercase sm:text-6xl">
        Moyen de paiement.
      </h1>

      <section className="mt-8 border border-line bg-surface p-6 sm:p-8">
        <p className="font-mono text-[11px] text-muted">CARTE ACTUELLE</p>
        {card ? (
          <p className="mt-3 font-display text-3xl uppercase">
            {card.brand} •••• {card.last4}
            <span className="ml-3 font-mono text-[11px] text-muted">
              EXP. {String(card.expMonth).padStart(2, "0")}/{card.expYear}
            </span>
          </p>
        ) : (
          <p className="mt-3 text-sm text-muted">
            Aucune carte enregistree pour le moment.
          </p>
        )}
      </section>

      <section className="mt-8">
        <h2 className="font-mono text-[11px] tracking-[0.1em] text-muted">
          {card ? "REMPLACER LA CARTE" : "AJOUTER UNE CARTE"}
        </h2>
        <div className="mt-6">
          {!subscription ? (
            <p className="border-l-2 border-line pl-4 text-sm">
              Choisis d’abord une offre.{" "}
              <Link href="/pricing" className="underline">
                Voir les offres
              </Link>
            </p>
          ) : !billingConfig() || !publishableKey ? (
            <p className="border-l-2 border-brand pl-4 text-sm">
              La facturation est indisponible pour le moment.
            </p>
          ) : (
            <CardForm
              publishableKey={publishableKey}
              returnUrl={`${billingConfig()?.origin}/account/billing?carte=enregistree`}
            />
          )}
        </div>
      </section>

      <Link
        href="/account/billing"
        className="mt-8 inline-flex min-h-11 items-center font-mono text-[11px] text-muted hover:text-brand"
      >
        ← MON ABONNEMENT
      </Link>
    </div>
  );
}
