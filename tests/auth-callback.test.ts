import { beforeEach, expect, it, vi } from "vitest";

const { verifyOtpMock, exchangeMock } = vi.hoisted(() => ({
  verifyOtpMock: vi.fn(), exchangeMock: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { verifyOtp: verifyOtpMock, exchangeCodeForSession: exchangeMock } }),
}));

import { GET } from "@/app/auth/callback/route";

beforeEach(() => {
  verifyOtpMock.mockReset();
  exchangeMock.mockReset();
});

it("confirme un email depuis un autre navigateur via le token du lien", async () => {
  verifyOtpMock.mockResolvedValue({ error: null });
  const response = await GET(new Request("https://verlan.example/auth/callback?token_hash=test-token&type=email&next=https://evil.example"));
  expect(verifyOtpMock).toHaveBeenCalledWith({ token_hash: "test-token", type: "email" });
  expect(response.headers.get("location")).toBe("https://verlan.example/app");
  expect(exchangeMock).not.toHaveBeenCalled();
});

it("affiche le parcours de récupération si le lien a expiré", async () => {
  verifyOtpMock.mockResolvedValue({ error: { code: "otp_expired" } });
  const response = await GET(new Request("https://verlan.example/auth/callback?token_hash=expired&type=email"));
  expect(response.headers.get("location")).toBe("https://verlan.example/login?error=callback");
});

it("conserve l'échange PKCE utilisé par Google", async () => {
  exchangeMock.mockResolvedValue({ error: null });
  const response = await GET(new Request("https://verlan.example/auth/callback?code=oauth-code"));
  expect(exchangeMock).toHaveBeenCalledWith("oauth-code");
  expect(response.headers.get("location")).toBe("https://verlan.example/app");
});

it("n'accepte pas les jetons de récupération de mot de passe comme confirmation", async () => {
  const response = await GET(new Request("https://verlan.example/auth/callback?token_hash=token&type=recovery"));
  expect(response.headers.get("location")).toBe("https://verlan.example/login?error=callback");
  expect(verifyOtpMock).not.toHaveBeenCalled();
});
