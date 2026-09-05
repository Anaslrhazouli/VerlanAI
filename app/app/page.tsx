import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { LogoLockup } from "@/components/logo";
import { Translator, type HistoryEntry } from "@/components/translator";
import { UserMenu } from "@/components/user-menu";
import { createClient } from "@/lib/supabase/server";
import { readProfile } from "@/lib/supabase/profile";
import { profileComplete, type Profile } from "@/lib/profile";
import type { UsageStatus } from "@/lib/quota";

export const metadata: Metadata = {
  title: "L'app — Verlan.ai",
};

/**
 * Écran principal (DESIGN.md §6) : colonne unique max 760 px,
 * pas de sidebar, pas de navigation.
 *
 * Anonyme → mode démo par patterns. Connecté → IA, plafonnée par le quota.
 */
export default async function AppPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let usage: UsageStatus | null = null;
  let historyEnabled = false;
  let explanationsEnabled = false;
  let history: HistoryEntry[] = [];
  let profile: Profile | null = null;

  if (user) {
    profile = await readProfile(user.id);
    if (!profileComplete(profile)) redirect("/account?setup=1");
    const [quotaResult, historyResult] = await Promise.all([
      supabase.rpc("quota_status"),
      supabase
        .from("translations")
        .select("id, input_text, result, vote, created_at")
        .order("created_at", { ascending: false })
        .limit(20),
    ]);

    const row = Array.isArray(quotaResult.data)
      ? quotaResult.data[0]
      : quotaResult.data;
    if (!quotaResult.error && row) {
      usage = { used: row.used, quota: row.quota, period: row.period };
      historyEnabled = row.history_enabled === true;
      explanationsEnabled = row.explanations_enabled === true;
    }

    const heure = new Intl.DateTimeFormat("fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
    });

    history = (historyResult.data ?? []).map((entry) => ({
      id: entry.id as string,
      input: entry.input_text as string,
      output: ((entry.result as { result?: string } | null)?.result ??
        "") as string,
      at: heure.format(new Date(entry.created_at as string)),
      vote: (entry.vote as 1 | -1 | null) ?? null,
    }));
  }

  return (
    <div className="grid min-h-screen grid-rows-[auto_1fr]">
      <header className="sticky top-0 z-30 border-b border-line bg-paper">
        <div className="mx-auto flex w-full max-w-[1080px] flex-wrap items-center justify-between gap-3 px-5 py-3.5 sm:px-8">
          <Link href="/" aria-label="Retour à l'accueil Verlan.ai">
            <LogoLockup size={20} />
          </Link>
          {user ? (
            <UserMenu
              email={user.email ?? ""}
              profile={profile}
              used={usage?.used}
              quota={usage?.quota}
              period={usage?.period}
            />
          ) : (
            <div className="flex items-center gap-3 font-mono text-[11px] tracking-[0.12em]">
              <Link
                href="/pricing"
                className="inline-flex min-h-11 items-center px-2 text-muted hover:text-brand"
              >
                OFFRES
              </Link>
              <Link
                href="/login"
                className="inline-flex min-h-11 items-center px-2 text-muted transition-colors duration-[120ms] hover:text-brand"
              >
                CONNEXION
              </Link>
              <Link
                href="/signup"
                className="inline-flex min-h-11 items-center bg-ink px-4 py-3 font-bold text-paper transition-colors duration-[120ms] hover:bg-brand hover:text-ink"
              >
                CRÉER UN COMPTE
              </Link>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1080px] px-5 pb-32 pt-10 sm:px-8 sm:pt-14">
        <div className="mx-auto max-w-[760px]">
          <h1 className="sr-only">
            Verlan.ai — décode et transforme le français
            d&rsquo;aujourd&rsquo;hui
          </h1>
          <Translator
            variant="app"
            isAuthenticated={Boolean(user)}
            initialUsage={usage}
            initialHistory={history}
            initialHistoryEnabled={historyEnabled}
            initialExplanationsEnabled={explanationsEnabled}
          />
        </div>
      </main>
    </div>
  );
}
