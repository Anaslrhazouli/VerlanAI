"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { AVATAR_TYPES, MAX_AVATAR_BYTES } from "@/lib/profile";

export function ProfileForm({
  initialName,
  initialAvatar,
  completing,
}: {
  initialName: string;
  initialAvatar: string | null;
  completing: boolean;
}) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const inFlight = useRef(false);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  async function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const response = await fetch("/api/profile", {
        method: "POST",
        body: form,
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Impossible d’enregistrer ton profil.");
        return;
      }
      setSaved(true);
      if (completing) router.replace("/app");
      router.refresh();
    } catch {
      setError("La connexion a été interrompue. Réessaie.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  return (
    <form
      onSubmit={submit}
      className="grid max-w-xl gap-6 border border-line bg-surface p-5 sm:p-8"
    >
      <div className="flex flex-wrap items-center gap-5">
        <Avatar name={name} src={preview ?? initialAvatar} size={96} />
        <div className="min-w-0 flex-1 basis-40">
          <label
            htmlFor="avatar"
            className="mb-2 block font-mono text-[11px] tracking-[0.1em]"
          >
            TA PHOTO
          </label>
          <input
            id="avatar"
            name="avatar"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            required={!initialAvatar}
            disabled={busy}
            aria-describedby="avatar-hint"
            className="min-h-11 w-full max-w-full text-sm file:mr-3 file:min-h-11 file:border file:border-ink file:bg-paper file:px-3 file:text-xs"
            onChange={(event) => {
              setSaved(false);
              setError(null);
              const file = event.target.files?.[0];
              if (!file) {
                setPreview(null);
                return;
              }
              if (
                !AVATAR_TYPES.includes(file.type) ||
                file.size > MAX_AVATAR_BYTES
              ) {
                setError(
                  "Choisis une photo JPG, PNG ou WebP de moins de 4 Mo.",
                );
                event.target.value = "";
                setPreview(null);
                return;
              }
              setPreview(URL.createObjectURL(file));
            }}
          />
        </div>
      </div>
      <p id="avatar-hint" className="text-[13px] leading-relaxed text-muted">
        JPG, PNG ou WebP · 4 Mo maximum. La photo est recadrée au centre. Elle
        est accessible par son lien public ; les données de localisation de
        l’image sont supprimées.
      </p>
      <div className="grid gap-2">
        <label
          htmlFor="profile-name"
          className="font-mono text-[11px] tracking-[0.1em]"
        >
          NOM COMPLET
        </label>
        <input
          id="profile-name"
          name="fullName"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setSaved(false);
          }}
          required
          minLength={2}
          maxLength={80}
          autoComplete="name"
          disabled={busy}
          className="min-h-11 w-full border border-ink bg-paper px-4 py-3 text-[17px]"
        />
      </div>
      <div aria-live="polite">
        {error ? (
          <p
            role="alert"
            className="border-l-2 border-error pl-3 text-sm text-error"
          >
            {error}
          </p>
        ) : null}
        {saved ? (
          <p className="text-sm text-success">Ton profil est enregistré.</p>
        ) : null}
      </div>
      <button
        disabled={busy}
        className="min-h-11 bg-brand px-5 py-4 font-mono text-[12px] font-bold tracking-[0.1em] hover:bg-ink hover:text-brand disabled:opacity-60"
      >
        {busy
          ? "ENREGISTREMENT…"
          : completing
            ? "TERMINER MON PROFIL"
            : "ENREGISTRER"}
      </button>
    </form>
  );
}
