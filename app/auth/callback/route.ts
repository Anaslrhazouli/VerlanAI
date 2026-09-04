import { NextResponse } from "next/server";

import { createClient } from "@/lib/supabase/server";

/**
 * Echange le code OAuth / le lien de confirmation email contre une session.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");

  // Le lien personnalisé fonctionne aussi sans cookie PKCE (autre appareil).
  // Le type est fixe : cette route ne traite ni récupération ni changement d'email.
  if (tokenHash && searchParams.get("type") === "email") {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "email" });
    return NextResponse.redirect(`${origin}${error ? "/login?error=callback" : "/app"}`, {
      headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
    });
  }

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}/app`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=callback`);
}
