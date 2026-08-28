import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthForm } from "@/components/auth-form";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Créer un compte — Verlan.ai" };

export default async function SignupPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) redirect("/app");

  return (
    <main className="grid min-h-screen place-items-center px-5 py-16 sm:px-8">
      <AuthForm mode="signup" />
    </main>
  );
}
