import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { getSupabasePublishableKey } from "@/lib/supabase/config";

/**
 * Client Supabase cote serveur (Route Handlers, Server Components).
 * Lit et rafraichit la session depuis les cookies.
 */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    getSupabasePublishableKey(),
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Appele depuis un Server Component : le middleware rafraichit
            // deja la session, on peut ignorer sans risque.
          }
        },
      },
    },
  );
}
