import { signOut } from "@/app/auth/actions";

/** Email, quota du jour et deconnexion dans l'entete de /app. */
export function UserMenu({
  email,
  used,
  quota,
}: {
  email: string;
  used: number;
  quota: number | null;
}) {
  return (
    <div className="flex items-center gap-3 font-mono text-[11px] tracking-[0.12em] text-muted">
      <span title={`${used} traduction(s) IA aujourd'hui`}>
        {quota === null ? `${used} · ILLIMITÉ` : `${used} / ${quota} AUJOURD'HUI`}
      </span>
      <span className="hidden max-w-[180px] truncate sm:inline" title={email}>
        {email}
      </span>
      <form action={signOut}>
        <button
          type="submit"
          className="min-h-11 px-2 tracking-[0.12em] transition-colors duration-[120ms] hover:text-brand"
        >
          SORTIR
        </button>
      </form>
    </div>
  );
}
