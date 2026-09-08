import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getAccount, readSubscription } from "@/lib/account";
import { currentPlan, PLANS, type PaidPlan } from "@/lib/billing/plans";
import { billingConfig, stripePublishableKey } from "@/lib/billing/config";
import { profileComplete } from "@/lib/profile";
import { PaymentForm } from "@/components/payment-form";

export const metadata: Metadata = { title: "Paiement — Verlan.ai" };

const PAID: PaidPlan[] = ["basic", "pro"];

function euros(cents: number) {
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
  }).format(cents / 100);
}

export default async function PaiementPage({
  searchParams,
}: {
  searchParams: Promise<{ offre?: string }>;
}) {
  const { user, profile } = await getAccount();
  const params = await searchParams;
  const plan = PAID.find((candidate) => candidate === params.offre);
  if (!plan) notFound();

  const [subscription, publishableKey] = [
    await readSubscription(user.id),
    stripePublishableKey(),
  ];
  const active = currentPlan(subscription);
  const offer = PLANS[plan];

  return (
    <div className="max-w-3xl">
      <p className="font-mono text-[11px] tracking-[0.12em] text-brand">
        FINALISER
      </p>
      <h1 className="mt-4 font-display text-5xl uppercase sm:text-6xl">
        Paiement.
      </h1>

      <section className="mt-8 flex flex-wrap items-baseline justify-between gap-4 border border-line bg-surface p-6 sm:p-8">
        <div>
          <h2 className="font-display text-4xl uppercase">{offer.name}</h2>
          <p className="mt-2 text-sm text-muted">{offer.description}</p>
        </div>
        <p className="font-display text-4xl">
          {euros(offer.cents)}
          <span className="ml-2 font-mono text-[11px] text-muted">
            / MOIS
          </span>
        </p>
      </section>

      <div className="mt-8">
        {active !== "free" ? (
          <p className="border-l-2 border-brand pl-4 text-sm">
            Tu as deja l’offre {PLANS[active].name}.{" "}
            <Link href="/account/billing" className="underline">
              Gerer mon abonnement
            </Link>
          </p>
        ) : !profileComplete(profile) ? (
          <p className="border-l-2 border-brand pl-4 text-sm">
            Termine ton profil avant de choisir une offre.{" "}
            <Link href="/account" className="underline">
              Completer mon profil
            </Link>
          </p>
        ) : !billingConfig() || !publishableKey ? (
          <p className="border-l-2 border-brand pl-4 text-sm">
            Les offres payantes seront bientot disponibles.
          </p>
        ) : (
          <PaymentForm
            publishableKey={publishableKey}
            plan={plan}
            label={`PAYER ${euros(offer.cents).toUpperCase()} / MOIS`}
            returnUrl={`${billingConfig()?.origin}/account/billing?paiement=succes`}
          />
        )}
      </div>

      <Link
        href="/pricing"
        className="mt-8 inline-flex min-h-11 items-center font-mono text-[11px] text-muted hover:text-brand"
      >
        ← CHANGER D’OFFRE
      </Link>
    </div>
  );
}
