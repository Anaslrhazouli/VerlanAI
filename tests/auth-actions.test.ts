import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { signUpMock, resendMock, oauthMock, requestHeaders } = vi.hoisted(
  () => ({
    signUpMock: vi.fn(),
    resendMock: vi.fn(),
    oauthMock: vi.fn(),
    requestHeaders: new Headers({
      origin: "http://localhost:3000",
      "x-vercel-forwarded-for": "192.0.2.20",
    }),
  }),
);

vi.mock("next/headers", () => ({ headers: async () => requestHeaders }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      signUp: signUpMock,
      resend: resendMock,
      signInWithOAuth: oauthMock,
    },
  }),
}));

import {
  signUp,
  resendConfirmation,
  signInWithGoogle,
} from "@/app/auth/actions";

function credentials() {
  const data = new FormData();
  data.set("email", "person@example.test");
  data.set("password", "test-password");
  data.set("fullName", "Léa Martin");
  return data;
}

beforeEach(() => {
  signUpMock.mockReset();
  resendMock.mockReset();
  resendMock.mockResolvedValue({ error: null });
  oauthMock.mockReset();
  oauthMock.mockResolvedValue({
    data: { url: "https://auth.example.test/authorize" },
    error: null,
  });
  signUpMock.mockResolvedValue({
    data: { user: { id: "user-1" }, session: null },
    error: null,
  });
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example.test");
  vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-secret");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("bloque les inscriptions répétées avant tout appel à Supabase Auth", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(Response.json({ result: 3_600 })),
  );
  const result = await signUp({ error: null }, credentials());
  expect(result.error).toBe("Trop de tentatives. Réessaie dans 60 minutes.");
  expect(signUpMock).not.toHaveBeenCalled();
});

it("affiche une erreur utile quand Google n'est pas activé chez Supabase", async () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://auth.example.test");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-public-key");
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(Response.json({ external: { google: false } })),
  );
  await expect(signInWithGoogle()).rejects.toThrow(
    "REDIRECT:/login?error=oauth",
  );
  expect(oauthMock).not.toHaveBeenCalled();
});

it("redirige vers Google quand le provider est activé", async () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://auth.example.test");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-public-key");
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(Response.json({ external: { google: true } })),
  );
  await expect(signInWithGoogle()).rejects.toThrow(
    "REDIRECT:https://auth.example.test/authorize",
  );
  expect(oauthMock).toHaveBeenCalledWith({
    provider: "google",
    options: { redirectTo: "http://localhost:3000/auth/callback" },
  });
});

it("permet de renvoyer le lien de confirmation avec la même protection que l'inscription", async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ result: 0 }))
    .mockResolvedValueOnce(Response.json({ result: 120 }));
  vi.stubGlobal("fetch", fetchMock);
  const result = await resendConfirmation({ error: null }, credentials());
  expect(result.error).toBeNull();
  expect(result.notice).toContain("Si ce compte attend une confirmation");
  expect(resendMock).toHaveBeenCalledWith({
    type: "signup",
    email: "person@example.test",
    options: { emailRedirectTo: "http://localhost:3000/auth/callback" },
  });
  const blocked = await resendConfirmation({ error: null }, credentials());
  expect(blocked.error).toContain("2 minutes");
  expect(resendMock).toHaveBeenCalledTimes(1);
});

it("affiche la confirmation et prépare le renvoi au lieu de connecter le compte", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(Response.json({ result: 0 })),
  );
  const result = await signUp({ error: null }, credentials());
  expect(result).toEqual({
    error: null,
    notice: "Vérifie ta boîte mail pour confirmer ton compte.",
    confirmationEmail: "person@example.test",
  });
  expect(signUpMock).toHaveBeenCalledWith(
    expect.objectContaining({
      options: expect.objectContaining({ data: { full_name: "Léa Martin" } }),
    }),
  );
});

it("exige un vrai nom avant de créer le compte", async () => {
  const input = credentials();
  input.set("fullName", "   ");
  expect((await signUp({ error: null }, input)).error).toContain("nom complet");
  expect(signUpMock).not.toHaveBeenCalled();
});

it("n'appelle pas Supabase quand la protection des inscriptions est indisponible", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("down")));
  const result = await signUp({ error: null }, credentials());
  expect(result.error).toContain("temporairement indisponibles");
  expect(signUpMock).not.toHaveBeenCalled();
});
