"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

import type { ShareCardInput } from "@/lib/share-card-layout";
import { canShareImage, shareImage } from "@/lib/share-image";

type Preview = { url: string; file: File; width: number; height: number; nativeShare: boolean };

export function ShareDialog({ input, onClose }: { input: ShareCardInput; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const descriptionId = useId();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState(false);
  const shareInFlight = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    dialog?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      dialog?.close();
      document.body.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    let disposed = false;
    let objectUrl: string | undefined;
    import("@/lib/share-card")
      .then(({ renderShareCard }) => renderShareCard(input))
      .then((card) => {
        if (disposed) return;
        objectUrl = URL.createObjectURL(card.file);
        setPreview({ ...card, url: objectUrl, nativeShare: canShareImage(card.file, navigator) });
      })
      .catch((cause: unknown) => {
        if (disposed) return;
        setError(cause instanceof Error && cause.message === "SHARE_CARD_TOO_LARGE"
          ? "Cette phrase est trop longue pour une image. Tu peux toujours copier le résultat."
          : "L’image n’a pas pu être créée. Réessaie.");
      });
    return () => {
      disposed = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [input, attempt]);

  async function share() {
    if (!preview || shareInFlight.current) return;
    shareInFlight.current = true;
    setSharing(true);
    setShareError(false);
    const outcome = await shareImage(preview.file, navigator);
    setShareError(outcome === "failed" || outcome === "unsupported");
    shareInFlight.current = false;
    setSharing(false);
  }

  return createPortal(
    <dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      aria-describedby={descriptionId}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-3xl overflow-y-auto border border-ink bg-paper p-0 text-ink backdrop:bg-ink/70"
    >
      <div className="p-5 sm:p-8">
        <div className="flex items-start justify-between gap-4 border-b border-line pb-4">
          <div>
            <p className="font-mono text-[10px] tracking-[0.12em] text-muted">À GARDER OU À PARTAGER</p>
            <h2 id={headingId} className="mt-2 font-display text-3xl uppercase sm:text-4xl">Fais tourner.</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer l’aperçu" className="-mr-2 -mt-2 flex min-h-11 min-w-11 items-center justify-center text-2xl hover:text-brand">×</button>
        </div>

        <div className="mt-5 grid gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-center sm:gap-8">
          <div aria-busy={!preview && !error} className="min-w-0">
            {preview ? (
              <>
                <div className="max-h-[46dvh] overflow-y-auto border border-line bg-surface-2 p-3 sm:max-h-[60dvh]">
                  {/* Image locale éphémère : aucune optimisation ou requête serveur. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={preview.url}
                    width={preview.width}
                    height={preview.height}
                    alt={`Carte Verlan.ai. ${input.sourceText} → ${input.resultText}${input.isDemo ? " — Démo sans IA." : ""}`}
                    className={`mx-auto h-auto max-w-full ${preview.height > 1920 ? "w-[260px]" : "max-h-[42dvh] w-auto sm:max-h-[56dvh]"}`}
                  />
                </div>
                <p className="mt-2 text-center font-mono text-[10px] text-muted">
                  {preview.height === 1920 ? "FORMAT STORY · 9:16" : "CARTE LONGUE · TEXTE INTÉGRAL"} · PNG
                </p>
              </>
            ) : (
              <div className="flex min-h-60 items-center justify-center border border-line bg-surface-2 p-5 text-center text-sm text-muted" role="status">
                {error ?? "Création de ton image…"}
              </div>
            )}
          </div>

          <div className="grid gap-4">
            <p id={descriptionId} className="text-[15px] leading-relaxed text-muted">Ta phrase, sa traduction et la signature Verlan.ai, dans une image prête à partager.</p>
            {preview ? (
              <>
                <div className="grid gap-2.5">
                  {preview.nativeShare ? (
                    <button type="button" disabled={sharing} onClick={() => void share()} className="min-h-11 bg-brand px-4 py-3.5 font-mono text-[11px] font-bold tracking-[0.08em] hover:bg-ink hover:text-brand disabled:opacity-60">
                      {sharing ? "PARTAGE EN COURS…" : "CHOISIR UNE APPLICATION"}
                    </button>
                  ) : null}
                  <a href={preview.url} download={preview.file.name} className={`flex min-h-11 items-center justify-center border px-4 py-3.5 text-center font-mono text-[11px] font-bold tracking-[0.08em] ${preview.nativeShare ? "border-ink hover:bg-ink hover:text-paper" : "border-brand bg-brand hover:border-ink hover:bg-ink hover:text-brand"}`}>
                    TÉLÉCHARGER L’IMAGE
                  </a>
                </div>
                <p className="text-[13px] leading-relaxed text-muted">
                  {preview.nativeShare
                    ? "Le menu de ton appareil propose les apps disponibles : WhatsApp, Instagram et d’autres, selon ton téléphone."
                    : "Ajoute l’image téléchargée à une story Instagram ou Snapchat, ou envoie-la dans un message WhatsApp."}
                </p>
                {shareError ? <p role="status" className="border-l-2 border-brand pl-3 text-sm">Le partage n’a pas abouti. Télécharge l’image pour la partager depuis tes fichiers ou tes photos.</p> : null}
              </>
            ) : error ? (
              <button type="button" onClick={() => { setError(null); setAttempt((value) => value + 1); }} className="min-h-11 bg-brand px-4 py-3 font-mono text-[11px] font-bold hover:bg-ink hover:text-brand">RÉESSAYER</button>
            ) : null}
            <p className="border-t border-line pt-3 font-mono text-[10px] leading-relaxed text-muted">{input.isDemo ? "DÉMO · SANS IA. " : ""}L’image est créée sur ton appareil.</p>
          </div>
        </div>
      </div>
    </dialog>,
    document.body,
  );
}
