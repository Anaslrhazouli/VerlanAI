"use client";
import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";

/**
 * Confirmation « Le Retourne » : le second V pivote de 180deg (DESIGN.md §2 et
 * §7). Rotation et glissement horizontal uniquement — aucune echelle, aucun
 * rebond, aucune ombre. `prefers-reduced-motion` fige l'etat final.
 */
function RetourneMark({ size = 64 }: { size?: number }) {
  return (
    <div
      aria-hidden="true"
      className="vl-motion flex flex-col font-display leading-[0.74]"
      style={{ fontSize: size }}
    >
      <span>V</span>
      <span className="animate-retourne origin-center text-brand">V</span>
    </div>
  );
}

export function SuccessDialog({
  title,
  message,
  cta = "CONTINUER",
}: {
  title: string;
  message: string;
  cta?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  // Retire le parametre pour que la confirmation ne revienne pas au rechargement.
  function dismiss() {
    dialog.current?.close();
    router.replace(pathname);
    router.refresh();
  }

  return (
    <dialog
      ref={dialog}
      onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}
      aria-labelledby="success-title"
      className="m-auto w-[min(28rem,calc(100vw-2rem))] border border-line bg-surface p-0 text-ink backdrop:bg-ink/70"
    >
      <div className="vl-motion grid gap-6 p-8">
        <RetourneMark />
        <div className="vl-motion grid gap-3">
          <span aria-hidden="true" className="animate-filet block h-px w-full bg-brand" />
          <h2
            id="success-title"
            className="animate-glisse font-display text-4xl uppercase leading-none"
          >
            {title}
          </h2>
          <p className="animate-glisse text-[15px] leading-relaxed text-muted">
            {message}
          </p>
        </div>
        <button
          type="button"
          onClick={dismiss}
          autoFocus
          className="min-h-11 w-full bg-brand px-5 py-4 font-mono text-[11px] font-bold tracking-[0.1em] text-ink hover:bg-ink hover:text-brand"
        >
          {cta}
        </button>
      </div>
    </dialog>
  );
}
