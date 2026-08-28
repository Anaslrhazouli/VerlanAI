"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";

/**
 * Vote de qualité sur une traduction.
 *
 * Aucune vérification de propriété ici : la Row Level Security s'en charge en
 * base (`translations_update_own`). Un `id` appartenant à quelqu'un d'autre ne
 * met simplement aucune ligne à jour. Et le GRANT colonne (migration 0004)
 * garantit que même le propriétaire ne peut modifier que `vote` et `voted_at`
 * — jamais le texte ni le résultat qu'il est en train de noter.
 */
export async function voteOnTranslation(
  translationId: string,
  vote: 1 | -1 | null,
): Promise<{ ok: boolean }> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false };

  const { error } = await supabase
    .from("translations")
    .update({ vote, voted_at: vote === null ? null : new Date().toISOString() })
    .eq("id", translationId);

  return { ok: !error };
}

/** Supprime une entrée d'historique. La RLS limite la portée au propriétaire. */
export async function deleteTranslation(translationId: string) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false };

  const { error } = await supabase
    .from("translations")
    .delete()
    .eq("id", translationId);

  revalidatePath("/app");
  return { ok: !error };
}

/** Vide tout l'historique du compte. */
export async function deleteAllTranslations() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false };

  // Le filtre user_id est redondant avec la RLS, mais il rend l'intention
  // explicite : on ne veut jamais d'un DELETE sans clause.
  const { error } = await supabase
    .from("translations")
    .delete()
    .eq("user_id", user.id);

  revalidatePath("/app");
  return { ok: !error };
}
