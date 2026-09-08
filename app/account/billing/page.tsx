import type { Metadata } from "next";
import Link from "next/link";
import { getAccount, readSubscription } from "@/lib/account";
import {
  currentPlan,
  hasEngagedSubscription,
  PLANS,
  SUBSCRIPTION_LABELS,
} from "@/lib/billing/plans";
import { CancelSubscription } from "@/components/cancel-subscription";
import { SuccessDialog } from "@/components/success-dialog";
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
  searchParams: Promise<{
    checkout?: string;
    paiement?: string;
    carte?: string;
  }>;
}) {
  const { user, supabase } = await getAccount();
  const [subscription, quota, params] = await Promise.all([
    readSubscription(user.id),
    supabase.rpc("quota_status"),
    searchParams,
  ]);
  const plan = currentPlan(subscription);
  const engaged = hasEngagedSubscription(subscription);
  const usage = (Array.isArray(quota.data)
    ? quota.data[0]
    : quota.data) as UsageStatus | null;
  const date = engaged && subscription?.current_period_end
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
      {params.paiement === "succes" || params.checkout === "success" ? (
        plan === "free" ? (
          <SuccessDialog
            title="Paiement recu."
            message="Ton offre s’active des la confirmation de Stripe. Ca prend quelques secondes."
            cta="ACTUALISER"
          />
        ) : (
          <SuccessDialog
            title={`Bienvenue dans ${PLANS[plan].name}.`}
            message={`Ton offre est active. ${
              PLANS[plan].quotaLimit === null
                ? "Traductions illimitees"
                : `${PLANS[plan].quotaLimit} traductions par semaine`
            }, explications detaillees et historique prive.`}
            cta="COMMENCER"
          />
        )
      ) : null}
      {params.carte === "enregistree" ? (
        <SuccessDialog
          title="Carte enregistree."
          message="Tes prochains paiements utiliseront cette carte."
        />
      ) : null}
      {subscription?.status === "incomplete" ? (
        <p role="status" className="mt-6 border-l-2 border-brand pl-4 text-sm">
          Ton paiement n’a pas ete finalise, donc aucune offre n’a ete activee.{" "}
          <Link href="/pricing" className="underline">
            Reprendre le paiement
          </Link>
        </p>
      ) : null}
      {params.checkout === "cancelled" ? (
        <p role="status" className="mt-6 border-l-2 border-line pl-4 text-sm">
          Le paiement a ete interrompu. Ton offre n’a pas change.
        </p>
      ) : null}
      <section className="mt-8 grid gap-8 border border-line bg-surface p-6 sm:grid-cols-2 sm:p-8">
        <div>
          <h2 className="font-display text-4xl uppercase">
            {PLANS[plan].name}
          </h2>
          <p className="mt-3 text-sm text-muted">
            {engaged && subscription
              ? (SUBSCRIPTION_LABELS[subscription.status] ?? "Etat a verifier")
              : SUBSCRIPTION_LABELS.none}
          </p>
          {date ? (
            <p className="mt-3 text-sm">
              {subscription?.cancel_at_period_end
                ? "Fin de l’offre le"
                : "Fin de periode le"}{" "}
              {date} (UTC).
            </p>
          ) : null}
          {subscription?.status === "past_due" ||
          subscription?.status === "unpaid" ? (
            <p className="mt-4 border-l-2 border-brand pl-3 text-sm">
              Ton paiement doit etre regularise. Le quota gratuit s’applique
              entre-temps.{" "}
              <Link
                href="/account/billing/moyen-de-paiement"
                className="underline"
              >
                Mettre a jour ma carte
              </Link>
            </p>
          ) : null}
        </div>
        <div>
          <p className="font-mono text-[11px] text-muted">
            {usage ? quotaHeading(usage.period) : "TRADUCTIONS"}
          </p>
          <p className="mt-3 font-display text-4xl">
            {quota.error || !usage ? "INDISPONIBLE" : quotaCounterLabel(usage)}
          </p>
          <p className="mt-3 text-sm text-muted">
            {usage
              ? quotaResetCopy(usage.period)
              : "Etat du quota indisponible."}
          </p>
        </div>
      </section>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Link
          href="/pricing"
          className="flex min-h-11 items-center justify-center border border-ink px-5 py-4 font-mono text-[11px] hover:text-brand"
        >
          {plan === "free" ? "CHOISIR UNE OFFRE" : "CHANGER D’OFFRE"}
        </Link>
        {engaged ? (
          <Link
            href="/account/billing/factures"
            className="flex min-h-11 items-center justify-center border border-ink px-5 py-4 font-mono text-[11px] hover:text-brand"
          >
            MES FACTURES
          </Link>
        ) : null}
        {engaged ? (
          <Link
            href="/account/billing/moyen-de-paiement"
            className="flex min-h-11 items-center justify-center border border-ink px-5 py-4 font-mono text-[11px] hover:text-brand"
          >
            MOYEN DE PAIEMENT
          </Link>
        ) : null}
      </div>

      {subscription?.stripe_subscription_id && plan !== "free" ? (
        <div className="mt-8 border-t border-line pt-8">
          <CancelSubscription
            cancelAtPeriodEnd={Boolean(subscription.cancel_at_period_end)}
            periodEnd={date}
          />
        </div>
      ) : null}

      <p className="mt-8 text-sm leading-relaxed text-muted">
        Paiement, factures et resiliation se gerent directement ici.
        {PLANS[plan].history
          ? " Ton historique prive est inclus dans ton offre."
          : " L’historique est disponible avec Basic et Pro."}
      </p>
    </div>
  );
}
