"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";

import { createClient } from "@/lib/supabase/server";
import { checkRateLimit, getRateLimitIdentifier } from "@/lib/rate-limit";
import { formatRetryDelay } from "@/lib/retry-delay";
import { fullNameSchema } from "@/lib/profile";
import { getSupabasePublishableKey } from "@/lib/supabase/config";

export type AuthState = {
  error: string | null;
  notice?: string | null;
  confirmationEmail?: string;
};

const MESSAGES = {
  invalid: "Email ou mot de passe incorrect.",
  short: "Le mot de passe doit faire au moins 8 caractères.",
  missing: "Renseigne ton email et ton mot de passe.",
  exists: "Un compte existe déjà avec cet email.",
  generic: "Impossible de continuer. Réessaie.",
  confirm: "Vérifie ta boîte mail pour confirmer ton compte.",
} as const;

function readCredentials(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  return { email, password };
}

async function signupRateLimitError(
  requestHeaders: Pick<Headers, "get">,
): Promise<string | null> {
  const rateLimit = await checkRateLimit(
    getRateLimitIdentifier(requestHeaders),
    "signup",
  );
  if (rateLimit.allowed) return null;
  return rateLimit.reason === "limited"
    ? `Trop de tentatives. Réessaie dans ${formatRetryDelay(rateLimit.retryAfterSeconds)}.`
    : "Les inscriptions sont temporairement indisponibles. Réessaie dans une minute.";
}

export async function signIn(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const { email, password } = readCredentials(formData);
  if (!email || !password) return { error: MESSAGES.missing };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  // Message volontairement identique pour un email inconnu et un mauvais mot
  // de passe : ne pas révéler quels emails ont un compte.
  if (error) return { error: MESSAGES.invalid };

  revalidatePath("/", "layout");
  redirect("/app");
}

export async function signUp(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const { email, password } = readCredentials(formData);
  if (!email || !password) return { error: MESSAGES.missing };
  if (password.length < 8) return { error: MESSAGES.short };
  const fullName = fullNameSchema.safeParse(formData.get("fullName"));
  if (!fullName.success) return { error: fullName.error.issues[0].message };
  if (!z.email().max(254).safeParse(email).success)
    return { error: "Vérifie ton adresse email." };

  const requestHeaders = await headers();
  const rateLimitError = await signupRateLimitError(requestHeaders);
  if (rateLimitError) return { error: rateLimitError };

  const supabase = await createClient();
  const origin = requestHeaders.get("origin") ?? "";
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${origin}/auth/callback`,
      data: { full_name: fullName.data },
    },
  });

  if (error) {
    return {
      error: error.message.toLowerCase().includes("already")
        ? MESSAGES.exists
        : MESSAGES.generic,
    };
  }

  // Confirmation par email activée : pas de session immédiate.
  if (data.user && data.session === null) {
    return { error: null, notice: MESSAGES.confirm, confirmationEmail: email };
  }

  revalidatePath("/", "layout");
  redirect("/app");
}

export async function resendConfirmation(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim();
  if (!z.email().max(254).safeParse(email).success)
    return { error: "Vérifie ton adresse email." };
  const requestHeaders = await headers();
  const rateLimitError = await signupRateLimitError(requestHeaders);
  if (rateLimitError) return { error: rateLimitError };

  const supabase = await createClient();
  const origin = requestHeaders.get("origin") ?? "";
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: `${origin}/auth/callback` },
  });
  if (error)
    return {
      error:
        "Impossible de renvoyer le lien pour le moment. Réessaie plus tard.",
    };
  return {
    error: null,
    notice:
      "Si ce compte attend une confirmation, un nouveau lien vient d'être envoyé. Pense à vérifier tes spams.",
  };
}

export async function signInWithGoogle() {
  // signInWithOAuth construit une URL même si le provider n'est pas activé.
  // Vérifier sa disponibilité évite d'envoyer l'utilisateur sur une erreur JSON.
  let enabled = false;
  try {
    const response = await fetch(
      `${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`,
      {
        headers: { apikey: getSupabasePublishableKey() },
        cache: "no-store",
        signal: AbortSignal.timeout(3_000),
      },
    );
    if (response.ok) {
      const settings = await response.json();
      enabled = settings?.external?.google === true;
    }
  } catch {
    // Message générique ; aucune information de configuration dans les logs.
  }
  if (!enabled) redirect("/login?error=oauth");

  const supabase = await createClient();
  const origin = (await headers()).get("origin") ?? "";

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${origin}/auth/callback` },
  });

  if (error || !data.url) redirect("/login?error=oauth");
  redirect(data.url);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/");
}
