import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/profile";

export async function readProfile(userId: string): Promise<Profile | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, avatar_path, avatar_updated_at, plan")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw new Error("PROFILE_UNAVAILABLE");
  return data as Profile | null;
}
