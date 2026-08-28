import { describe, expect, it } from "vitest";

import { translateWithPatterns } from "@/lib/patterns/engine";

describe("translateWithPatterns — mode demo gratuit, sans IA", () => {
  it("decode les termes connus et les explique", () => {
    const data = translateWithPatterns({
      mode: "decode",
      text: "wsh reuf ce bail est chelou",
      localeHint: "auto",
    });

    expect(data.result.toLowerCase()).toContain("salut");
    expect(data.result.toLowerCase()).toContain("louche");

    const sources = data.terms.map((t) => t.source.toLowerCase());
    expect(sources).toContain("wsh");
    expect(sources).toContain("reuf");
    expect(sources).toContain("chelou");
  });

  it("transforme du francais standard vers du slang", () => {
    const data = translateWithPatterns({
      mode: "transform",
      text: "Merci mon frère, cette soirée était bizarre.",
      intensity: "argot",
      localeHint: "auto",
    });

    expect(data.result.toLowerCase()).toContain("cimer");
    expect(data.result.toLowerCase()).toContain("zarbi");
  });

  it("preserve la ponctuation et la casse initiale", () => {
    const data = translateWithPatterns({
      mode: "decode",
      text: "wsh ??? j'ai la khadma demain !!!",
      localeHint: "auto",
    });

    expect(data.result).toContain("???");
    expect(data.result).toContain("!!!");
  });

  it("ne duplique jamais un terme repete", () => {
    const data = translateWithPatterns({
      mode: "decode",
      text: "wsh wsh wsh reuf",
      localeHint: "auto",
    });

    const sources = data.terms.map((t) => t.source.toLowerCase());
    expect(new Set(sources).size).toBe(sources.length);
  });

  it("plafonne a 12 termes comme le contrat IA", () => {
    const data = translateWithPatterns({
      mode: "decode",
      text: "wsh kho za3ma tej khadma mtn chelou reuf bail relou zarbi cimer teuf srab mdr oklm bg",
      localeHint: "auto",
    });

    expect(data.terms.length).toBeLessThanOrEqual(12);
  });

  it("rend le texte tel quel et n'invente rien sur du francais standard", () => {
    const text = "Bonjour, est-ce que tu viens demain ?";
    const data = translateWithPatterns({ mode: "decode", text, localeHint: "auto" });

    expect(data.result).toBe(text);
    expect(data.terms).toHaveLength(0);
  });

  it("annonce toujours qu'il ne s'agit PAS d'une analyse IA", () => {
    const data = translateWithPatterns({
      mode: "decode",
      text: "wsh reuf",
      localeHint: "auto",
    });

    // §24 : un resultat par patterns ne doit jamais passer pour une reponse IA.
    expect(data.contextNote.toLowerCase()).toContain("sans ia");
    // Confiance volontairement basse : substitution mot a mot, pas d'interpretation.
    for (const term of data.terms) {
      expect(term.confidence).toBeLessThanOrEqual(0.5);
    }
  });

  it("produit une sortie conforme au contrat TranslationResult", () => {
    const data = translateWithPatterns({
      mode: "decode",
      text: "wsh reuf",
      localeHint: "auto",
    });

    expect(typeof data.result).toBe("string");
    expect(typeof data.alternative).toBe("string");
    expect(typeof data.contextNote).toBe("string");
    expect(Array.isArray(data.detectedRegisters)).toBe(true);
    expect(Array.isArray(data.terms)).toBe(true);
  });
});
