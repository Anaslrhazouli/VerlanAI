"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

import { createClient } from "@/lib/supabase/server";

export type AuthState = { error: string | null; notice?: string | null };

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

  const supabase = await createClient();
  const origin = (await headers()).get("origin") ?? "";

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: `${origin}/auth/callback` },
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
    return { error: null, notice: MESSAGES.confirm };
  }

  revalidatePath("/", "layout");
  redirect("/app");
}

export async function signInWithGoogle() {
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
