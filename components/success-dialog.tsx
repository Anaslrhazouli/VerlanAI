"use client";
import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";

/**
 * « Le Retourne » joue en trois temps (DESIGN.md §2 et §7) :
 *   1. le V d'encre entre depuis la gauche, revele par le mouvement ;
 *   2. le second V pivote de 180deg et devient orange — la marque se forme ;
 *   3. le filet, puis le texte, entrent a leur tour.
 * Rotation et translation horizontale seulement : ni echelle, ni rebond, ni
 * fondu. `prefers-reduced-motion` fige tout sur l'etat final.
 */
function RetourneMark({ size = 96 }: { size?: number }) {
  return (
    <div
      aria-hidden="true"
      className="flex flex-col font-display leading-[0.74]"
      style={{ fontSize: size }}
    >
      {/* Les deux V pivotent l'un vers l'autre et se figent exactement sur le
          logo au repos : le haut finit droit, le bas finit a 180deg. Pas de
          rognage ici — l'interlettrage serre depasse la boite de ligne. */}
      <span className="animate-retourne block [animation-direction:reverse]">
        V
      </span>
      <span className="animate-retourne block text-brand [animation-delay:140ms]">
        V
      </span>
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

  // Retire le parametre pour que la confirmation ne revienne pas au
  // rechargement, et relit l'etat serveur si le webhook vient d'arriver.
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
      <div className="vl-motion grid gap-7 p-8">
        <RetourneMark />
        <div className="grid gap-3">
          <span
            aria-hidden="true"
            className="animate-filet block h-px w-full bg-brand [animation-delay:640ms]"
          />
          <span className="block overflow-hidden">
            <h2
              id="success-title"
              className="animate-glisse font-display text-4xl uppercase leading-[1.08] [animation-delay:720ms]"
            >
              {title}
            </h2>
          </span>
          <span className="block overflow-hidden">
            <p className="animate-glisse text-[15px] leading-relaxed text-muted [animation-delay:800ms]">
              {message}
            </p>
          </span>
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
