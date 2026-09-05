import { beforeEach, expect, it, vi } from "vitest";
import sharp from "sharp";

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  upload: vi.fn(),
  update: vi.fn(),
  read: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: mocks.getUser },
    storage: { from: () => ({ upload: mocks.upload }) },
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: mocks.read }) }),
      update: (data: unknown) => {
        mocks.update(data);
        return {
          eq: () => ({
            select: () => ({
              single: async () => ({ data: { id: "user-1" }, error: null }),
            }),
          }),
        };
      },
    }),
  }),
}));
import { POST } from "@/app/api/profile/route";
beforeEach(() => {
  vi.clearAllMocks();
  mocks.getUser.mockResolvedValue({ data: { user: { id: "user-1" } } });
  mocks.read.mockResolvedValue({ data: { avatar_path: null }, error: null });
  mocks.upload.mockResolvedValue({ error: null });
});
function request(file?: File) {
  const form = new FormData();
  form.set("fullName", "Léa Martin");
  if (file) form.set("avatar", file);
  return new Request("http://localhost/api/profile", {
    method: "POST",
    body: form,
    headers: { origin: "http://localhost" },
  });
}
it("refuse un avatar sans session et exige une vraie image pour compléter le profil", async () => {
  mocks.getUser.mockResolvedValueOnce({ data: { user: null } });
  expect((await POST(request())).status).toBe(401);
  expect(
    (await POST(request(new File(["fake"], "fake.png", { type: "image/png" }))))
      .status,
  ).toBe(400);
  expect(mocks.upload).not.toHaveBeenCalled();
});
it("réencode la photo en JPEG carré et utilise uniquement le dossier du compte connecté", async () => {
  const image = await sharp({
    create: { width: 40, height: 80, channels: 3, background: "orange" },
  })
    .png()
    .toBuffer();
  expect(
    (
      await POST(
        request(
          new File([new Uint8Array(image)], "photo.png", { type: "image/png" }),
        ),
      )
    ).status,
  ).toBe(200);
  expect(mocks.upload.mock.calls[0][0]).toBe("user-1/avatar.jpg");
  const metadata = await sharp(mocks.upload.mock.calls[0][1]).metadata();
  expect(metadata).toMatchObject({ format: "jpeg", width: 512, height: 512 });
  expect(metadata.exif).toBeUndefined();
  expect(mocks.update).toHaveBeenCalledWith(
    expect.objectContaining({
      full_name: "Léa Martin",
      avatar_path: "user-1/avatar.jpg",
    }),
  );
});

it("ne modifie pas le profil si le stockage refuse la photo", async () => {
  const image = await sharp({
    create: { width: 20, height: 20, channels: 3, background: "orange" },
  })
    .png()
    .toBuffer();
  mocks.upload.mockResolvedValue({ error: { message: "storage unavailable" } });
  expect(
    (
      await POST(
        request(
          new File([new Uint8Array(image)], "photo.png", { type: "image/png" }),
        ),
      )
    ).status,
  ).toBe(502);
  expect(mocks.update).not.toHaveBeenCalled();
});

it("refuse un SVG qui se présente comme un fichier PNG", async () => {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="red"/></svg>';
  expect(
    (await POST(request(new File([svg], "fake.png", { type: "image/png" }))))
      .status,
  ).toBe(400);
  expect(mocks.upload).not.toHaveBeenCalled();
});

it("permet de changer son nom sans remplacer la photo existante", async () => {
  mocks.read.mockResolvedValue({ data: { avatar_path: "user-1/avatar.jpg" } });
  expect((await POST(request())).status).toBe(200);
  expect(mocks.update).toHaveBeenCalledWith({ full_name: "Léa Martin" });
  expect(mocks.upload).not.toHaveBeenCalled();
});

it("bloque une requête d'un autre site et les images dépassant la limite Vercel", async () => {
  const foreign = request();
  foreign.headers.set("origin", "https://intrus.test");
  expect((await POST(foreign)).status).toBe(403);
  const large = request();
  large.headers.set("content-length", String(5 * 1024 * 1024));
  expect((await POST(large)).status).toBe(413);
  expect(mocks.update).not.toHaveBeenCalled();
});
