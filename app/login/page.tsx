import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthForm } from "@/components/auth-form";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Connexion — Verlan.ai" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const initialError = error === "callback"
    ? "Ce lien est invalide ou a expiré. Demande un nouveau lien ou reconnecte-toi."
    : error === "oauth"
      ? "La connexion Google est indisponible pour le moment. Utilise ton email pour te connecter."
      : undefined;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) redirect("/app");

  return (
    <main className="grid min-h-screen place-items-center px-5 py-16 sm:px-8">
      <AuthForm mode="login" initialError={initialError} />
    </main>
  );
}
