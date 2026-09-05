import Link from "next/link";
import { LogoLockup } from "@/components/logo";
import { UserMenu } from "@/components/user-menu";
import { getAccount } from "@/lib/account";

export default async function AccountLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, profile } = await getAccount();
  return (
    <div className="min-h-screen">
      <header className="border-b border-line bg-paper">
        <div className="mx-auto flex max-w-[1080px] flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-8">
          <Link href="/app" aria-label="Retour à Verlan.ai">
            <LogoLockup size={20} />
          </Link>
          <UserMenu email={user.email ?? ""} profile={profile} />
        </div>
      </header>
      <main className="mx-auto max-w-[1080px] px-5 py-10 sm:px-8 sm:py-14">
        <nav
          aria-label="Espace personnel"
          className="mb-10 flex flex-wrap gap-x-6 gap-y-1 font-mono text-[11px] tracking-[0.1em]"
        >
          <Link
            href="/app"
            className="flex min-h-11 items-center hover:text-brand"
          >
            ← TRADUIRE
          </Link>
          <Link
            href="/account"
            className="flex min-h-11 items-center hover:text-brand"
          >
            MON PROFIL
          </Link>
          <Link
            href="/account/billing"
            className="flex min-h-11 items-center hover:text-brand"
          >
            ABONNEMENT
          </Link>
        </nav>
        {children}
      </main>
    </div>
  );
}
