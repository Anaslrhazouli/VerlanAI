import { revalidatePath } from "next/cache";
import sharp from "sharp";
import { createClient } from "@/lib/supabase/server";
import {
  AVATAR_BUCKET,
  AVATAR_TYPES,
  MAX_AVATAR_BYTES,
  fullNameSchema,
} from "@/lib/profile";

export const runtime = "nodejs";
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin)
    return Response.json({ error: "Origine non autorisée." }, { status: 403 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user)
    return Response.json(
      { error: "Reconnecte-toi pour modifier ton profil." },
      { status: 401 },
    );
  if (Number(request.headers.get("content-length")) > MAX_AVATAR_BYTES + 16_384)
    return Response.json(
      { error: "La photo doit peser moins de 4 Mo." },
      { status: 413 },
    );
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: "Formulaire invalide." }, { status: 400 });
  }
  const name = fullNameSchema.safeParse(form.get("fullName"));
  if (!name.success)
    return Response.json(
      { error: name.error.issues[0].message },
      { status: 400 },
    );
  const file = form.get("avatar");
  const { data: profile, error: readError } = await supabase
    .from("profiles")
    .select("avatar_path")
    .eq("id", user.id)
    .maybeSingle();
  if (readError || !profile)
    return Response.json(
      { error: "Ton profil est indisponible. Réessaie dans un instant." },
      { status: 503 },
    );
  let avatar: { avatar_path: string; avatar_updated_at: string } | undefined;
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_AVATAR_BYTES || !AVATAR_TYPES.includes(file.type))
      return Response.json(
        { error: "Choisis une photo JPG, PNG ou WebP de moins de 4 Mo." },
        { status: 400 },
      );
    let bytes: Buffer;
    try {
      // Décode réellement l'image, limite les pixels, réencode sans EXIF/GPS.
      const image = sharp(Buffer.from(await file.arrayBuffer()), {
        limitInputPixels: 16_000_000,
        animated: false,
      });
      const metadata = await image.metadata();
      if (
        !metadata.format ||
        !["jpeg", "png", "webp"].includes(metadata.format)
      )
        throw new Error("UNSUPPORTED_IMAGE_FORMAT");
      bytes = await image
        .rotate()
        .resize(512, 512, { fit: "cover" })
        .jpeg({ quality: 85 })
        .toBuffer();
    } catch {
      return Response.json(
        {
          error:
            "Cette image est illisible ou trop grande. Choisis une autre photo.",
        },
        { status: 400 },
      );
    }
    const path = `${user.id}/avatar.jpg`;
    const { error } = await supabase.storage
      .from(AVATAR_BUCKET)
      .upload(path, bytes, {
        contentType: "image/jpeg",
        upsert: true,
        cacheControl: "0",
      });
    if (error)
      return Response.json(
        { error: "La photo n’a pas pu être enregistrée. Réessaie." },
        { status: 502 },
      );
    avatar = { avatar_path: path, avatar_updated_at: new Date().toISOString() };
  } else if (!profile.avatar_path) {
    return Response.json(
      { error: "Ajoute une photo pour terminer ton profil." },
      { status: 400 },
    );
  }
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: name.data, ...avatar })
    .eq("id", user.id)
    .select("id")
    .single();
  if (error)
    return Response.json(
      { error: "Le profil n’a pas pu être enregistré. Réessaie." },
      { status: 502 },
    );
  revalidatePath("/", "layout");
  return Response.json({ ok: true });
}
