import { beforeEach, describe, expect, it, vi } from "vitest";

import { MAX_INPUT_CHARS } from "@/lib/constants";
import { POST } from "@/app/api/translate/route";

const { createMock } = vi.hoisted(() => ({ createMock: vi.fn() }));

vi.mock("openai", () => ({
  default: class OpenAIMock {
    responses = { create: createMock };
  },
}));

// Ces tests portent sur le contrat OpenAI, pas sur l'auth : on fournit une
// session valide et un quota disponible. Le verrou d'authentification et le
// quota ont leur propre suite, tests/translate-route-auth.test.ts.
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user: { id: "test-user" } }, error: null }),
    },
    rpc: async () => ({
      data: [
        {
          allowed: true,
          used: 1,
          quota: 15,
          period: "week",
          history_enabled: true,
          explanations_enabled: true,
        },
      ],
      error: null,
    }),
    from: () => ({ insert: async () => ({ error: null }) }),
  }),
}));

function postRequest(body: unknown): Request {
  return new Request("http://localhost/api/translate", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const validModelOutput = {
  result: "Frérot, sérieusement, tu ne vas pas laisser tomber le travail maintenant ?",
  alternative: "",
  detectedRegisters: [
    { label: "verlan", type: "verlan", confidence: 0.92 },
    { label: "darija algérienne", type: "darija_dz", confidence: 0.7 },
  ],
  terms: [
    {
      source: "tej",
      normalized: "tej",
      meaning: "laisser tomber",
      origin: "verlan",
      explanation: "verlan de « jeter »",
      confidence: 0.9,
    },
  ],
  contextNote: "",
};

function mockModelReply(payload: unknown) {
  createMock.mockResolvedValueOnce({
    output_text: typeof payload === "string" ? payload : JSON.stringify(payload),
    usage: { input_tokens: 120, output_tokens: 80, total_tokens: 200 },
  });
}

beforeEach(() => {
  createMock.mockReset();
});

describe("POST /api/translate — validation de l'entree (400)", () => {
  const cases: Array<[string, unknown]> = [
    ["texte vide", { mode: "decode", text: "", localeHint: "auto" }],
    [
      "texte trop long",
      { mode: "decode", text: "a".repeat(MAX_INPUT_CHARS + 1), localeHint: "auto" },
    ],
    ["mode invalide", { mode: "explique", text: "wsh", localeHint: "auto" }],
    [
      "intensite invalide",
      { mode: "transform", text: "Merci.", intensity: "ultra", localeHint: "auto" },
    ],
    ["locale invalide", { mode: "decode", text: "wsh", localeHint: "us" }],
    ["body non JSON", "ceci n'est pas du json"],
  ];

  it.each(cases)("refuse %s avec 400 INVALID_INPUT", async (_label, body) => {
    const response = await POST(postRequest(body));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "INVALID_INPUT" });
    expect(createMock).not.toHaveBeenCalled();
  });
});

describe("POST /api/translate — succes (200)", () => {
  it("decode : renvoie le resultat valide par Zod", async () => {
    mockModelReply(validModelOutput);

    const response = await POST(
      postRequest({ mode: "decode", text: "wsh kho tu vas tej la khadma", localeHint: "auto" }),
    );

    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.result).toBe(validModelOutput.result);
    expect(data.terms).toHaveLength(1);
    expect(data.terms[0].origin).toBe("verlan");
  });

  it("transform : transmet l'intensite dans l'input du modele", async () => {
    mockModelReply({ ...validModelOutput, result: "Cimer reuf." });

    const response = await POST(
      postRequest({
        mode: "transform",
        text: "Merci mon frère.",
        intensity: "street",
        localeHint: "fr",
      }),
    );

    expect(response.status).toBe(200);
    const call = createMock.mock.calls[0][0];
    expect(JSON.parse(call.input)).toMatchObject({ task: "transform", intensity: "street" });
  });

  it("garanties non negociables : store:false, schema strict, effort low (§12, §15)", async () => {
    mockModelReply(validModelOutput);
    const distinctive = "zerma le daron a capté le sbeul xyzzy";
    await POST(postRequest({ mode: "decode", text: distinctive, localeHint: "auto" }));

    const call = createMock.mock.calls[0][0];
    expect(call.store).toBe(false);
    expect(call.reasoning).toEqual({ effort: "low" });
    expect(call.text.format.type).toBe("json_schema");
    expect(call.text.format.strict).toBe(true);
    expect(call.text.format.name).toBe("slang_translation");
    // Le texte utilisateur vit dans input, jamais dans les instructions.
    expect(call.instructions).not.toContain(distinctive);
    expect(JSON.parse(call.input).text).toBe(distinctive);
  });

  it("plafonne les termes a 12 meme si le modele en renvoie plus", async () => {
    const terms = Array.from({ length: 15 }, (_, i) => ({
      ...validModelOutput.terms[0],
      source: `mot${i}`,
    }));
    mockModelReply({ ...validModelOutput, terms });

    const response = await POST(
      postRequest({ mode: "decode", text: "wsh", localeHint: "auto" }),
    );

    const data = await response.json();
    expect(data.terms).toHaveLength(12);
  });
});

describe("POST /api/translate — sorties IA invalides et pannes (502)", () => {
  it("502 si le modele renvoie un JSON invalide", async () => {
    mockModelReply("{ pas du json");

    const response = await POST(
      postRequest({ mode: "decode", text: "wsh", localeHint: "auto" }),
    );

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toEqual({ error: "UPSTREAM_ERROR" });
  });

  it("502 si le JSON ne respecte pas le contrat Zod", async () => {
    mockModelReply({ resultat: "mauvais champ" });

    const response = await POST(
      postRequest({ mode: "decode", text: "wsh", localeHint: "auto" }),
    );

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toEqual({ error: "UPSTREAM_ERROR" });
  });

  it("502 si le fournisseur echoue", async () => {
    createMock.mockRejectedValueOnce(new Error("provider down"));

    const response = await POST(
      postRequest({ mode: "decode", text: "wsh", localeHint: "auto" }),
    );

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toEqual({ error: "UPSTREAM_ERROR" });
  });
});
