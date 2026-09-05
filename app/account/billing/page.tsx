import type { Metadata } from "next";
import Link from "next/link";
import { getAccount, readSubscription } from "@/lib/account";
import { currentPlan, PLANS, SUBSCRIPTION_LABELS } from "@/lib/billing/plans";
import { billingConfig } from "@/lib/billing/config";
import { BillingButton } from "@/components/billing-button";
import {
  quotaCounterLabel,
  quotaHeading,
  quotaResetCopy,
  type UsageStatus,
} from "@/lib/quota";

export const metadata: Metadata = { title: "Mon abonnement — Verlan.ai" };
export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ checkout?: string }>;
}) {
  const { user, supabase } = await getAccount();
  const [subscription, quota, params] = await Promise.all([
    readSubscription(user.id),
    supabase.rpc("quota_status"),
    searchParams,
  ]);
  const plan = currentPlan(subscription);
  const usage = (Array.isArray(quota.data)
    ? quota.data[0]
    : quota.data) as UsageStatus | null;
  const date = subscription?.current_period_end
    ? new Intl.DateTimeFormat("fr-FR", {
        dateStyle: "long",
        timeZone: "UTC",
      }).format(new Date(subscription.current_period_end))
    : null;
  return (
    <div className="max-w-3xl">
      <p className="font-mono text-[11px] tracking-[0.12em] text-brand">
        TON OFFRE, TON USAGE
      </p>
      <h1 className="mt-4 font-display text-5xl uppercase sm:text-6xl">
        Mon abonnement.
      </h1>
      {params.checkout === "success" ? (
        <p role="status" className="mt-6 border-l-2 border-brand pl-4 text-sm">
          Retour du paiement. Ton offre sera mise à jour après confirmation de
          Stripe.{" "}
          <Link href="/account/billing" className="underline">
            Actualiser l’état
          </Link>
        </p>
      ) : null}
      {params.checkout === "cancelled" ? (
        <p role="status" className="mt-6 border-l-2 border-line pl-4 text-sm">
          Le paiement a été interrompu. Ton offre n’a pas changé.
        </p>
      ) : null}
      <section className="mt-8 grid gap-8 border border-line bg-surface p-6 sm:grid-cols-2 sm:p-8">
        <div>
          <h2 className="font-display text-4xl uppercase">
            {PLANS[plan].name}
          </h2>
          <p className="mt-3 text-sm text-muted">
            {SUBSCRIPTION_LABELS[subscription?.status ?? "none"] ??
              "État à vérifier"}
          </p>
          {date ? (
            <p className="mt-3 text-sm">
              {subscription?.cancel_at_period_end
                ? "Fin de l’offre le"
                : "Fin de période le"}{" "}
              {date} (UTC).
            </p>
          ) : null}
          {subscription?.status === "past_due" ||
          subscription?.status === "unpaid" ? (
            <p className="mt-4 border-l-2 border-brand pl-3 text-sm">
              Ton paiement doit être régularisé. Le quota gratuit s’applique
              entre-temps. Mets à jour ton moyen de paiement dans le portail.
            </p>
          ) : null}
        </div>
        <div>
          <p className="font-mono text-[11px] text-muted">
            {usage ? quotaHeading(usage.period) : "TRADUCTIONS"}
          </p>
          <p className="mt-3 font-display text-4xl">
            {quota.error || !usage
              ? "INDISPONIBLE"
              : quotaCounterLabel(usage)}
          </p>
          <p className="mt-3 text-sm text-muted">
            {usage ? quotaResetCopy(usage.period) : "État du quota indisponible."}
          </p>
        </div>
      </section>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Link
          href="/pricing"
          className="flex min-h-11 items-center justify-center border border-ink px-5 py-4 font-mono text-[11px] hover:text-brand"
        >
          COMPARER LES OFFRES
        </Link>
        {subscription ? (
          <BillingButton kind="portal" enabled={Boolean(billingConfig())}>
            PAIEMENT, FACTURES ET RÉSILIATION
          </BillingButton>
        ) : null}
      </div>
      <p className="mt-6 text-sm leading-relaxed text-muted">
        La gestion des moyens de paiement, des factures, des changements d’offre
        et de la résiliation se fait dans le portail sécurisé de facturation.
        {PLANS[plan].history
          ? " Ton historique privé est inclus dans ton offre."
          : " L’historique est disponible avec Basic et Pro."}
      </p>
    </div>
  );
}
