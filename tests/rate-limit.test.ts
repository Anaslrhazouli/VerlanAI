import { afterEach, expect, it, vi } from "vitest";

import { checkRateLimit, getRateLimitIdentifier } from "@/lib/rate-limit";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("bloque la 21e traduction d'une même adresse pendant une minute", async () => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
  vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-09-04T10:00:00Z"));

  for (let i = 0; i < 20; i++) {
    expect(await checkRateLimit("192.0.2.1")).toEqual({ allowed: true });
  }
  expect(await checkRateLimit("192.0.2.1")).toEqual({
    allowed: false,
    reason: "limited",
    retryAfterSeconds: 60,
  });
});

it("plafonne aussi à 100 traductions par adresse sur 24 heures", async () => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
  vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
  vi.useFakeTimers();
  const start = new Date("2026-09-04T12:00:00Z").getTime();
  for (let minute = 0; minute < 5; minute++) {
    vi.setSystemTime(start + minute * 60_000);
    for (let i = 0; i < 20; i++) {
      expect(await checkRateLimit("192.0.2.2")).toEqual({ allowed: true });
    }
  }
  vi.setSystemTime(start + 300_000);
  expect(await checkRateLimit("192.0.2.2")).toEqual({
    allowed: false, reason: "limited", retryAfterSeconds: 86_100,
  });
  vi.setSystemTime(start + 86_400_000);
  expect(await checkRateLimit("192.0.2.2")).toEqual({ allowed: true });
});

it("refuse en production si le stockage partagé n'est pas configuré", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
  vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
  expect(await checkRateLimit("192.0.2.3")).toEqual({
    allowed: false, reason: "unavailable", retryAfterSeconds: 60,
  });
});

it("utilise la décision atomique du stockage partagé et garde l'adresse privée", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example.test");
  vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-secret");
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(Response.json({ result: 0 }))
    .mockResolvedValueOnce(Response.json({ result: 42 }));
  vi.stubGlobal("fetch", fetchMock);

  expect(await checkRateLimit("192.0.2.4")).toEqual({ allowed: true });
  expect(await checkRateLimit("192.0.2.4")).toEqual({
    allowed: false, reason: "limited", retryAfterSeconds: 42,
  });
  const [url, options] = fetchMock.mock.calls[0];
  expect(url).toBe("https://redis.example.test/");
  expect(options.method).toBe("POST");
  expect(options.body).not.toContain("192.0.2.4");
  expect(options.body).not.toContain("test-secret");
  expect(JSON.parse(options.body)[0]).toBe("EVAL");
});

it("limite les inscriptions à 5 par heure sans bloquer les traductions", async () => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
  vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-09-04T14:00:00Z"));
  for (let i = 0; i < 5; i++) {
    expect(await checkRateLimit("192.0.2.5", "signup")).toEqual({ allowed: true });
  }
  expect(await checkRateLimit("192.0.2.5", "signup")).toEqual({
    allowed: false, reason: "limited", retryAfterSeconds: 3_600,
  });
  expect(await checkRateLimit("192.0.2.5")).toEqual({ allowed: true });
});

it("utilise uniquement l'adresse fournie par Vercel en production", () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("VERCEL", "1");
  expect(getRateLimitIdentifier(new Headers({
    "x-vercel-forwarded-for": "192.0.2.6", "x-forwarded-for": "203.0.113.1",
  }))).toBe("192.0.2.6");
  expect(getRateLimitIdentifier(new Headers({ "x-forwarded-for": "203.0.113.1" }))).toBeNull();
  expect(getRateLimitIdentifier(new Headers({ "x-vercel-forwarded-for": "bad-ip" }))).toBeNull();
  vi.stubEnv("VERCEL", "");
  expect(getRateLimitIdentifier(new Headers({ "x-vercel-forwarded-for": "192.0.2.6" }))).toBeNull();
});

it("regroupe les adresses IPv6 d'un même /64 pour empêcher la rotation du suffixe", () => {
  vi.stubEnv("VERCEL", "1");
  for (const address of ["2001:db8:abcd:1234::1", "2001:0db8:abcd:1234:ffff:ffff:ffff:ffff"]) {
    expect(getRateLimitIdentifier(new Headers({ "x-vercel-forwarded-for": address })))
      .toBe("2001:db8:abcd:1234::/64");
  }
  expect(getRateLimitIdentifier(new Headers({ "x-vercel-forwarded-for": "::ffff:192.0.2.1" })))
    .toBe("192.0.2.1");
});

it.each([null, {}, { result: -1 }, { result: "0" }, { error: "ERR" }, { result: 0.1 }])(
  "refuse une réponse de protection invalide : %j", async (body) => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example.test");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-secret");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(body)));
    expect(await checkRateLimit("192.0.2.7")).toEqual({
      allowed: false, reason: "unavailable", retryAfterSeconds: 60,
    });
  },
);

it("ne revient pas à la mémoire locale quand Redis échoue", async () => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example.test");
  vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-secret");
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new DOMException("timeout", "TimeoutError")));
  expect(await checkRateLimit("192.0.2.8")).toEqual({
    allowed: false, reason: "unavailable", retryAfterSeconds: 60,
  });
});
