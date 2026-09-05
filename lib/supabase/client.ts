"use client";

import { createBrowserClient } from "@supabase/ssr";
import { getSupabasePublishableKey } from "@/lib/supabase/config";

/**
 * Client Supabase cote navigateur.
 * URL et cle anon sont publiques par conception : la securite repose sur la
 * RLS, pas sur le secret de la cle. Sans rapport avec OPENAI_API_KEY, qui
 * reste strictement serveur.
 */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    getSupabasePublishableKey(),
  );
}
