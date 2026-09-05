import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { createMock, getUserMock, rpcMock, insertMock } = vi.hoisted(() => ({
  createMock: vi.fn(),
  getUserMock: vi.fn(),
  rpcMock: vi.fn(),
  insertMock: vi.fn(),
}));

vi.mock("openai", () => ({
  default: class OpenAIMock {
    responses = { create: createMock };
  },
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: getUserMock },
    rpc: rpcMock,
    from: () => ({
      insert: (row: unknown) => ({
        select: () => ({ single: () => insertMock(row) }),
      }),
    }),
  }),
}));

const { POST } = await import("@/app/api/translate/route");

function postRequest(body: unknown): Request {
  return new Request("http://localhost/api/translate", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

const DECODE = { mode: "decode", text: "wsh reuf", localeHint: "auto" };

const modelOutput = {
  result: "Salut frérot",
  alternative: "",
  detectedRegisters: [{ label: "verlan", type: "verlan", confidence: 0.9 }],
  terms: [],
  contextNote: "",
};

function signedIn() {
  getUserMock.mockResolvedValue({ data: { user: { id: "user-1" } }, error: null });
}

function anonymous() {
  getUserMock.mockResolvedValue({ data: { user: null }, error: null });
}

function quotaAllows(
  used = 1,
  quota: number | null = 15,
  period = "week",
  historyEnabled = true,
  explanationsEnabled = true,
) {
  rpcMock.mockResolvedValue({
    data: [
      {
        allowed: true,
        used,
        quota,
        period,
        history_enabled: historyEnabled,
        explanations_enabled: explanationsEnabled,
      },
    ],
    error: null,
  });
}

function quotaDenies(used = 15, quota = 15, period = "week") {
  rpcMock.mockResolvedValue({
    data: [
      {
        allowed: false,
        used,
        quota,
        period,
        history_enabled: true,
        explanations_enabled: true,
      },
    ],
    error: null,
  });
}

function modelReplies(payload: unknown = modelOutput) {
  createMock.mockResolvedValueOnce({
    output_text: JSON.stringify(payload),
    usage: { total_tokens: 200 },
  });
}

beforeEach(() => {
  createMock.mockReset();
  getUserMock.mockReset();
  rpcMock.mockReset();
  insertMock.mockReset();
  insertMock.mockResolvedValue({ data: { id: "trad-1" }, error: null });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("POST /api/translate — protection contre les abus", () => {
  it("renvoie 503 sans débiter le quota si le service de protection tombe en panne", async () => {
    signedIn();
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example.test");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-secret");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network down")));
    const request = postRequest(DECODE);
    request.headers.set("x-vercel-forwarded-for", "192.0.2.11");
    const response = await POST(request);
    expect(response.status).toBe(503);
    expect(response.headers.get("Retry-After")).toBe("60");
    await expect(response.json()).resolves.toEqual({ error: "TEMPORARILY_UNAVAILABLE", retryAfterSeconds: 60 });
    expect(rpcMock).not.toHaveBeenCalled();
    expect(createMock).not.toHaveBeenCalled();
  });

  it("bloque avant de consommer le quota, avec un délai distinct du quota journalier", async () => {
    signedIn();
    quotaAllows();
    modelReplies();
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example.test");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "test-secret");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ result: 42 })));
    const request = postRequest(DECODE);
    request.headers.set("x-vercel-forwarded-for", "192.0.2.10");

    const response = await POST(request);

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("42");
    await expect(response.json()).resolves.toEqual({ error: "RATE_LIMITED", retryAfterSeconds: 42 });
    expect(rpcMock).not.toHaveBeenCalled();
    expect(createMock).not.toHaveBeenCalled();
    expect(insertMock).not.toHaveBeenCalled();
  });
});

describe("POST /api/translate — le compte est exige cote serveur", () => {
  it("401 AUTH_REQUIRED sans session, sans jamais appeler OpenAI", async () => {
    anonymous();

    const response = await POST(postRequest(DECODE));

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: "AUTH_REQUIRED" });
    expect(createMock).not.toHaveBeenCalled();
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it("valide l'entree avant meme de regarder la session", async () => {
    anonymous();

    const response = await POST(postRequest({ mode: "decode", text: "", localeHint: "auto" }));

    expect(response.status).toBe(400);
    expect(createMock).not.toHaveBeenCalled();
    expect(getUserMock).not.toHaveBeenCalled();
  });
});

describe("POST /api/translate — quota", () => {
  it("429 QUOTA_EXCEEDED quand le quota est atteint, sans appeler OpenAI", async () => {
    signedIn();
    quotaDenies();

    const response = await POST(postRequest(DECODE));

    expect(response.status).toBe(429);
    const body = await response.json();
    expect(body.error).toBe("QUOTA_EXCEEDED");
    expect(body.quota).toBe(15);
    expect(body.period).toBe("week");
    expect(createMock).not.toHaveBeenCalled();
  });

  it("consomme le quota AVANT l'appel OpenAI", async () => {
    signedIn();
    quotaAllows();
    modelReplies();

    await POST(postRequest(DECODE));

    expect(rpcMock).toHaveBeenCalledWith("consume_quota");
    const rpcOrder = rpcMock.mock.invocationCallOrder[0];
    const openaiOrder = createMock.mock.invocationCallOrder[0];
    expect(rpcOrder).toBeLessThan(openaiOrder);
  });

  it("200 renvoie l'usage hebdomadaire pour l'interface", async () => {
    signedIn();
    quotaAllows(1, 15);
    modelReplies();

    const response = await POST(postRequest(DECODE));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.result).toBe(modelOutput.result);
    expect(body.usage).toEqual({ used: 1, quota: 15, period: "week" });
    expect(body.historyEnabled).toBe(true);
  });
});

describe("POST /api/translate — historique", () => {
  it("ne conserve rien pour l'offre gratuite", async () => {
    signedIn();
    quotaAllows(1, 2, "lifetime", false, false);
    modelReplies();

    const response = await POST(postRequest(DECODE));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(insertMock).not.toHaveBeenCalled();
    expect(body.translationId).toBeNull();
    expect(body.historyEnabled).toBe(false);
    expect(body.explanationsEnabled).toBe(false);
    expect(body.detectedRegisters).toEqual([]);
    expect(body.terms).toEqual([]);
    expect(body.contextNote).toBe("");
    expect(createMock.mock.calls[0][0].instructions).toContain(
      "FREE PLAN OUTPUT",
    );
  });

  it("enregistre la traduction pour le compte", async () => {
    signedIn();
    quotaAllows();
    modelReplies();

    await POST(postRequest(DECODE));

    expect(insertMock).toHaveBeenCalledTimes(1);
    const row = insertMock.mock.calls[0][0];
    expect(row).toMatchObject({
      user_id: "user-1",
      mode: "decode",
      locale_hint: "auto",
      input_text: "wsh reuf",
    });
  });

  it("renvoie l'id de la traduction, sans lequel on ne peut pas voter dessus", async () => {
    signedIn();
    quotaAllows();
    modelReplies();

    const response = await POST(postRequest(DECODE));
    const body = await response.json();

    expect(body.translationId).toBe("trad-1");
  });

  it("si l'historique echoue, la reponse reste 200 mais sans translationId", async () => {
    signedIn();
    quotaAllows();
    modelReplies();
    insertMock.mockResolvedValue({ data: null, error: { message: "db down" } });

    const response = await POST(postRequest(DECODE));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.result).toBe(modelOutput.result);
    // Pas d'id => l'UI doit masquer les boutons de vote plutot qu'echouer.
    expect(body.translationId).toBeNull();
  });

  it("une panne d'ecriture de l'historique ne prive pas l'utilisateur de sa reponse", async () => {
    signedIn();
    quotaAllows();
    modelReplies();
    insertMock.mockResolvedValue({ data: null, error: { message: "db down" } });

    const response = await POST(postRequest(DECODE));

    // Le quota a ete consomme : l'utilisateur doit recevoir sa traduction.
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ result: modelOutput.result });
  });
});
