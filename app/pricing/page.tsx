import type { Metadata } from "next";
import Link from "next/link";
import { LogoLockup } from "@/components/logo";
import { UserMenu } from "@/components/user-menu";
import {
  PLANS,
  currentPlan,
  hasEngagedSubscription,
  type Plan,
} from "@/lib/billing/plans";
import { billingConfig } from "@/lib/billing/config";
import { createClient } from "@/lib/supabase/server";
import { readProfile } from "@/lib/supabase/profile";
import { readSubscription } from "@/lib/account";

export const metadata: Metadata = { title: "Les offres — Verlan.ai" };
export default async function PricingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const [profile, subscription] = user
    ? await Promise.all([readProfile(user.id), readSubscription(user.id)])
    : [null, null];
  const activePlan = currentPlan(subscription);
  const enabled = Boolean(billingConfig());
  return (
    <div className="min-h-screen">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-[1080px] flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-8">
          <Link href="/" aria-label="Verlan.ai — accueil">
            <LogoLockup size={20} />
          </Link>
          {user ? (
            <UserMenu email={user.email ?? ""} profile={profile} />
          ) : (
            <Link
              href="/login"
              className="inline-flex min-h-11 items-center font-mono text-[11px] hover:text-brand"
            >
              CONNEXION
            </Link>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-[1080px] px-5 py-12 sm:px-8 sm:py-16">
        <p className="font-mono text-[11px] tracking-[0.12em] text-brand">
          LES OFFRES
        </p>
        <h1 className="mt-4 max-w-2xl font-display text-5xl uppercase leading-none sm:text-7xl">
          Comprends plus.
          <br />À ton rythme.
        </h1>
        <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-muted">
          Le même moteur contextuel dans chaque offre. Choisis le nombre de
          traductions qui correspond à ton quotidien.
        </p>
        {!enabled ? (
          <p className="mt-6 border-l-2 border-brand pl-4 text-sm">
            Les offres payantes arrivent bientôt. Tu peux déjà essayer 2
            traductions IA gratuites au total.
          </p>
        ) : null}
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {(Object.entries(PLANS) as [Plan, (typeof PLANS)[Plan]][]).map(
            ([key, plan]) => (
              <section
                key={key}
                className={`flex min-w-0 flex-col border p-6 ${key === "basic" ? "border-ink bg-ink text-paper" : "border-line bg-surface"}`}
              >
                <p className="font-mono text-[11px] tracking-[0.12em]">
                  {plan.name.toUpperCase()}
                  {user && activePlan === key ? " · TON OFFRE" : ""}
                </p>
                <p className="mt-5">
                  <span className="font-display text-6xl">
                    {plan.cents / 100} €
                  </span>
                  <span className="ml-2 text-sm">/ mois</span>
                </p>
                <p className="mt-4 min-h-12 text-sm leading-relaxed">
                  {plan.description}
                </p>
                <ul className="my-7 grid gap-4 border-t border-current/20 pt-6 text-[15px]">
                  <li>
                    {plan.quotaLimit === null
                      ? "Traductions IA illimitées*"
                      : plan.quotaPeriod === "week"
                        ? `${plan.quotaLimit} traductions IA par semaine`
                        : `${plan.quotaLimit} traductions IA au total`}
                  </li>
                  <li>Décode + Transforme, toutes les régions</li>
                  <li>
                    {plan.history
                      ? "Explications détaillées et historique privé"
                      : "Traduction sans explications ni historique"}
                  </li>
                  <li>Cartes à partager</li>
                </ul>
                <div className="mt-auto">
                  {key === "free" ? (
                    <Link
                      href={user ? "/app" : "/signup"}
                      className="flex min-h-11 justify-center border border-current px-4 py-4 text-center font-mono text-[11px] hover:text-brand"
                    >
                      {user ? "CONTINUER À TRADUIRE" : "COMMENCER GRATUITEMENT"}
                    </Link>
                  ) : !user && enabled ? (
                    <Link
                      href="/signup"
                      className="flex min-h-11 justify-center bg-brand px-4 py-4 font-mono text-[11px] text-ink"
                    >
                      CRÉER MON COMPTE
                    </Link>
                  ) : hasEngagedSubscription(subscription) ? (
                    <Link
                      href="/account/billing"
                      className="flex min-h-11 justify-center border border-current px-4 py-4 font-mono text-[11px]"
                    >
                      GÉRER MON ABONNEMENT
                    </Link>
                  ) : enabled ? (
                    <Link
                      href={`/account/billing/paiement?offre=${key}`}
                      className="flex min-h-11 justify-center bg-brand px-4 py-4 font-mono text-[11px] text-ink hover:bg-ink hover:text-brand"
                    >
                      CHOISIR {plan.name.toUpperCase()}
                    </Link>
                  ) : (
                    <span className="flex min-h-11 items-center justify-center border border-current px-4 py-4 font-mono text-[11px] opacity-50">
                      BIENTÔT DISPONIBLE
                    </span>
                  )}
                </div>
              </section>
            ),
          )}
        </div>
        <p className="mt-5 max-w-3xl text-[13px] leading-relaxed text-muted">
          * Les protections contre les abus s’appliquent à toutes les offres :
          20 demandes par minute et 100 par fenêtre de 24 heures par connexion.
          Le quota gratuit est valable une seule fois. Le quota Basic repart
          chaque lundi à 00:00 UTC ; les traductions inutilisées ne sont pas
          reportées.
        </p>
        <div className="mt-12 grid gap-6 border-t border-line pt-8 sm:grid-cols-2">
          <div>
            <h2 className="font-display text-2xl uppercase">
              Libre de changer.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              Abonnement mensuel, résiliable depuis ton espace. En cas de
              résiliation, ton offre reste active jusqu’à la fin de la période
              payée.
            </p>
          </div>
          <div>
            <h2 className="font-display text-2xl uppercase">
              Tes mots restent à toi.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              Avec Basic ou Pro, ton historique est privé et supprimable. Le
              mode démo utilise un dictionnaire local, sans IA.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
