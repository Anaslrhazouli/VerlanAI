import { signOut } from "@/app/auth/actions";
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { avatarUrl, type Profile } from "@/lib/profile";
import { quotaCounterLabel, type QuotaPeriod } from "@/lib/quota";

/** Email, quota courant et deconnexion dans l'entete de /app. */
export function UserMenu({
  email,
  used,
  quota,
  period,
  profile,
}: {
  email: string;
  used?: number;
  quota?: number | null;
  period?: QuotaPeriod;
  profile?: Profile | null;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3 font-mono text-[11px] tracking-[0.06em] text-muted">
      {used !== undefined ? (
        <Link
          href="/account/billing"
          className="hidden min-h-11 items-center sm:inline-flex"
          title="Utilisation de ton quota IA"
        >
          {quotaCounterLabel({
            used,
            quota: quota ?? null,
            period: period ?? "none",
          })}
        </Link>
      ) : null}
      <details className="relative">
        <summary
          className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-ink [&::-webkit-details-marker]:hidden"
          aria-label={`Menu de ${profile?.full_name || "mon compte"}`}
        >
          <Avatar
            name={profile?.full_name ?? ""}
            src={profile ? avatarUrl(profile) : null}
          />
          <span className="max-w-[110px] truncate sm:max-w-[160px]">
            {profile?.full_name || "MON COMPTE"}
          </span>
          <span aria-hidden="true">⌄</span>
        </summary>
        <nav
          aria-label="Mon compte"
          className="absolute right-0 z-50 mt-2 grid w-64 max-w-[calc(100vw-2.5rem)] border border-ink bg-paper p-3"
        >
          <p
            className="truncate border-b border-line px-2 pb-3 text-[10px]"
            title={email}
          >
            {email}
          </p>
          <Link
            href="/account"
            className="flex min-h-11 items-center px-2 hover:text-brand"
          >
            MON PROFIL
          </Link>
          <Link
            href="/account/billing"
            className="flex min-h-11 items-center px-2 hover:text-brand"
          >
            MON ABONNEMENT
          </Link>
          <Link
            href="/pricing"
            className="flex min-h-11 items-center px-2 hover:text-brand"
          >
            LES OFFRES
          </Link>
          <form action={signOut} className="border-t border-line">
            <button
              type="submit"
              className="min-h-11 px-2 tracking-[0.12em] transition-colors duration-[120ms] hover:text-brand"
            >
              SE DÉCONNECTER
            </button>
          </form>
        </nav>
      </details>
    </div>
  );
}
