import { describe, expect, it } from "vitest";

import { translationResultSchema } from "@/lib/schemas/translate";

const baseResult = {
  result: "Merci frérot.",
  alternative: "",
  detectedRegisters: [{ label: "verlan", type: "verlan", confidence: 0.9 }],
  terms: [] as unknown[],
  contextNote: "",
};

function term(overrides: Record<string, unknown> = {}) {
  return {
    source: "cimer",
    normalized: "cimer",
    meaning: "merci",
    origin: "verlan",
    explanation: "verlan de « merci »",
    confidence: 0.95,
    ...overrides,
  };
}

describe("translationResultSchema — contrat de sortie (§11)", () => {
  it("borne confidence dans [0, 1]", () => {
    const parsed = translationResultSchema.parse({
      ...baseResult,
      detectedRegisters: [{ label: "verlan", type: "verlan", confidence: 1.4 }],
      terms: [term({ confidence: -0.2 })],
    });

    expect(parsed.detectedRegisters[0].confidence).toBe(1);
    expect(parsed.terms[0].confidence).toBe(0);
  });

  it("deduplique les termes et plafonne a 12", () => {
    const terms = Array.from({ length: 15 }, (_, i) =>
      term({ source: i < 3 ? "cimer" : `mot${i}` }),
    );
    const parsed = translationResultSchema.parse({ ...baseResult, terms });

    const sources = parsed.terms.map((t) => t.source);
    expect(new Set(sources).size).toBe(sources.length);
    expect(parsed.terms.length).toBeLessThanOrEqual(12);
  });

  it("rejette un resultat sans champ result", () => {
    const invalid: Record<string, unknown> = { ...baseResult };
    delete invalid.result;
    expect(translationResultSchema.safeParse(invalid).success).toBe(false);
  });

  it("rejette une origine hors enum", () => {
    const invalid = { ...baseResult, terms: [term({ origin: "banlieue" })] };
    expect(translationResultSchema.safeParse(invalid).success).toBe(false);
  });
});
