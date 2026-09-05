import { z } from "zod";

export const fullNameSchema = z
  .string()
  .trim()
  .min(2, "Indique ton nom complet (2 caractères minimum).")
  .max(80, "Ton nom doit tenir en 80 caractères.")
  .regex(
    /^[^\p{Cc}\p{Cf}]+$/u,
    "Ce nom contient des caractères invisibles non autorisés.",
  );
export const AVATAR_BUCKET = "profilepic";
// Garde une marge sous la limite de payload de 4,5 Mo des Functions Vercel.
export const MAX_AVATAR_BYTES = 4 * 1024 * 1024;
export const AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp"];

export type Profile = {
  id: string;
  full_name: string;
  avatar_path: string | null;
  avatar_updated_at: string | null;
  plan: "free" | "basic" | "pro";
};

export function avatarUrl(
  profile: Pick<Profile, "id" | "avatar_path" | "avatar_updated_at">,
): string | null {
  if (profile.avatar_path !== `${profile.id}/avatar.jpg`) return null;
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${AVATAR_BUCKET}/${encodeURIComponent(profile.id)}/avatar.jpg?v=${encodeURIComponent(profile.avatar_updated_at ?? "0")}`;
}

export function profileComplete(profile: Profile | null): boolean {
  return Boolean(
    profile &&
      fullNameSchema.safeParse(profile.full_name).success &&
      profile.avatar_path === `${profile.id}/avatar.jpg`,
  );
}
