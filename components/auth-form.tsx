"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";

import { LogoLockup } from "@/components/logo";
import {
  signIn,
  signInWithGoogle,
  signUp,
  resendConfirmation,
  type AuthState,
} from "@/app/auth/actions";

const INITIAL: AuthState = { error: null, notice: null };

function SubmitButton({
  label,
  pending: label2,
}: {
  label: string;
  pending: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending}
      className="min-h-11 bg-brand p-4 font-mono text-[13px] font-bold tracking-[0.16em] text-ink transition-colors duration-[120ms] hover:bg-ink hover:text-brand disabled:cursor-not-allowed disabled:opacity-60"
    >
      {pending ? label2 : label}
    </button>
  );
}

function GoogleButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="min-h-11 w-full border border-ink bg-surface p-4 font-mono text-[12px] tracking-[0.14em] text-ink transition-colors duration-[120ms] hover:bg-ink hover:text-paper disabled:opacity-60"
    >
      {pending ? "REDIRECTION…" : "CONTINUER AVEC GOOGLE"}
    </button>
  );
}

function ResendConfirmationForm({ email = "" }: { email?: string }) {
  const [state, action] = useActionState(resendConfirmation, INITIAL);
  return (
    <form action={action} className="grid gap-3 border-t border-line pt-5">
      <label htmlFor="confirmation-email" className="text-[14px] text-body">
        Tu n&rsquo;as pas reçu ton lien de confirmation ?
      </label>
      <input
        id="confirmation-email"
        name="email"
        type="email"
        required
        autoComplete="email"
        defaultValue={email}
        className="min-h-11 w-full border border-ink bg-surface px-4 py-3 text-[17px] text-ink"
      />
      <SubmitButton label="RENVOYER LE LIEN" pending="ENVOI…" />
      <div aria-live="polite">
        {state.error ? (
          <p role="alert" className="text-[14px] text-error">
            {state.error}
          </p>
        ) : null}
        {state.notice ? (
          <p className="text-[14px] text-body">{state.notice}</p>
        ) : null}
      </div>
    </form>
  );
}

export function AuthForm({
  mode,
  initialError,
}: {
  mode: "login" | "signup";
  initialError?: string;
}) {
  const isLogin = mode === "login";
  const [state, action] = useActionState(isLogin ? signIn : signUp, {
    ...INITIAL,
    error: initialError ?? null,
  });

  return (
    <div className="mx-auto grid w-full max-w-[420px] gap-8">
      <div className="grid gap-5">
        <Link
          href="/"
          aria-label="Verlan.ai — accueil"
          className="justify-self-start"
        >
          <LogoLockup size={22} />
        </Link>
        <h1
          className="font-display uppercase leading-[0.95]"
          style={{ fontSize: "clamp(34px, 7vw, 46px)" }}
        >
          {isLogin ? "Connexion" : "Crée ton compte"}
        </h1>
        <p className="text-[15px] leading-normal text-muted">
          {isLogin
            ? "Retrouve ton quota et, avec Basic ou Pro, ton historique."
            : "2 traductions IA gratuites au total, sans explications ni historique. Sans compte, seul le mode démo est disponible."}
        </p>
      </div>

      <form action={signInWithGoogle}>
        <GoogleButton />
      </form>

      <div className="flex items-center gap-4" aria-hidden="true">
        <span className="h-px flex-1 bg-line" />
        <span className="font-mono text-[10px] tracking-[0.12em] text-muted">
          OU
        </span>
        <span className="h-px flex-1 bg-line" />
      </div>

      <form action={action} className="grid gap-4">
        {!isLogin ? (
          <>
            <p className="font-mono text-[10px] leading-relaxed text-muted">
              01 · TON COMPTE → 02 · TA PHOTO
            </p>
            <div className="grid gap-2">
              <label
                htmlFor="fullName"
                className="font-mono text-[10px] tracking-[0.12em] text-muted"
              >
                NOM COMPLET
              </label>
              <input
                id="fullName"
                name="fullName"
                autoComplete="name"
                required
                minLength={2}
                maxLength={80}
                className="min-h-11 w-full border border-ink bg-surface px-4 py-3 text-[17px] text-ink"
              />
              <p className="text-[13px] text-muted">
                Tu ajouteras ta photo après la confirmation de ton compte.
              </p>
            </div>
          </>
        ) : null}
        <div className="grid gap-2">
          <label
            htmlFor="email"
            className="font-mono text-[10px] tracking-[0.12em] text-muted"
          >
            EMAIL
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            className="min-h-11 w-full border border-ink bg-surface px-4 py-3 text-[17px] text-ink"
          />
        </div>

        <div className="grid gap-2">
          <label
            htmlFor="password"
            className="font-mono text-[10px] tracking-[0.12em] text-muted"
          >
            MOT DE PASSE
          </label>
          <input
            id="password"
            name="password"
            type="password"
            required
            minLength={isLogin ? undefined : 8}
            autoComplete={isLogin ? "current-password" : "new-password"}
            aria-describedby={isLogin ? undefined : "password-hint"}
            className="min-h-11 w-full border border-ink bg-surface px-4 py-3 text-[17px] text-ink"
          />
          {!isLogin ? (
            <p id="password-hint" className="font-mono text-[10px] text-muted">
              8 CARACTÈRES MINIMUM
            </p>
          ) : null}
        </div>

        <div aria-live="polite">
          {state.error ? (
            <p
              role="alert"
              className="border border-error px-4 py-3 text-[15px] text-error"
            >
              {state.error}
            </p>
          ) : null}
          {state.notice ? (
            <p className="border border-line px-4 py-3 text-[15px] text-body">
              {state.notice}
            </p>
          ) : null}
        </div>

        <SubmitButton
          label={isLogin ? "SE CONNECTER" : "CRÉER MON COMPTE"}
          pending={isLogin ? "CONNEXION…" : "CRÉATION…"}
        />
      </form>

      {isLogin || state.confirmationEmail ? (
        <details open={Boolean(state.confirmationEmail)}>
          <summary className="min-h-11 cursor-pointer py-3 text-[14px] text-ink">
            Renvoyer mon lien de confirmation
          </summary>
          <ResendConfirmationForm
            key={state.confirmationEmail ?? "retry"}
            email={state.confirmationEmail}
          />
        </details>
      ) : null}

      <p className="text-[15px] text-muted">
        {isLogin ? "Pas encore de compte ? " : "Déjà un compte ? "}
        <Link
          href={isLogin ? "/signup" : "/login"}
          className="border-b border-ink text-ink transition-colors duration-[120ms] hover:border-brand hover:text-brand"
        >
          {isLogin ? "Créer un compte" : "Se connecter"}
        </Link>
      </p>
    </div>
  );
}
