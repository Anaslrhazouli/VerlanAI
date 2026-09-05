import { createClient } from "@supabase/supabase-js";

/** Réservé au serveur de facturation. Ne jamais importer dans un composant client. */
export function createAdminClient() {
  if (typeof window !== "undefined") throw new Error("SERVER_ONLY");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("BILLING_NOT_CONFIGURED");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
