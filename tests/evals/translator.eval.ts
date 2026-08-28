import { describe, expect, it } from "vitest";

import { POST } from "@/app/api/translate/route";
import type { TranslationResult } from "@/lib/schemas/translate";

/**
 * Evals linguistiques (CLAUDE.md §25) — VRAIE API OpenAI, ~12 appels.
 * On ne verifie pas une phrase mot pour mot : on verifie que les concepts
 * essentiels sont compris (assertions semantiques souples).
 * Lancer avec `pnpm eval` quand le prompt ou le modele change.
 */

type EvalRequest =
  | { mode: "decode"; text: string; localeHint?: "auto" | "fr" | "dz" | "ma" | "tn" }
  | {
      mode: "transform";
      text: string;
      intensity: "familier" | "argot" | "street";
      localeHint?: "auto" | "fr" | "dz" | "ma" | "tn";
    };

async function call(request: EvalRequest): Promise<TranslationResult> {
  const response = await POST(
    new Request("http://localhost/api/translate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ localeHint: "auto", ...request }),
    }),
  );
  expect(response.status).toBe(200);
  return (await response.json()) as TranslationResult;
}

function whole(data: TranslationResult): string {
  return JSON.stringify(data).toLowerCase();
}

function meaningOf(data: TranslationResult, source: string): string {
  const term = data.terms.find((t) =>
    t.source.toLowerCase().includes(source.toLowerCase()),
  );
  return term ? `${term.meaning} ${term.explanation}`.toLowerCase() : "";
}

describe("evals §25 — decode", () => {
  it("1. verlan classique : cimer reuf, ce bail est trop chelou", async () => {
    const data = await call({ mode: "decode", text: "cimer reuf, ce bail est trop chelou" });

    expect(data.result.toLowerCase()).toMatch(/merci/);
    expect(meaningOf(data, "cimer")).toMatch(/merci/);
    expect(meaningOf(data, "reuf")).toMatch(/fr[eè]re|frérot|frangin|mec|pote/);
    expect(meaningOf(data, "chelou")).toMatch(/louche|bizarre|étrange|suspect/);
  });

  it("2. melange fr + darija + verlan : wsh kho za3ma tu vas tej la khadma mtn", async () => {
    const data = await call({
      mode: "decode",
      text: "wsh kho za3ma tu vas tej la khadma mtn",
    });

    expect(data.result.toLowerCase()).toMatch(/travail|boulot|taf|job/);
    expect(meaningOf(data, "khadma")).toMatch(/travail|boulot|taf/);
    expect(meaningOf(data, "tej")).toMatch(
      /laisser tomber|abandonner|plaquer|jeter|l[aâ]cher|quitter/,
    );
    // Detection mixte : au moins un registre non purement francais.
    expect(
      data.detectedRegisters.some((r) => r.type !== "french"),
    ).toBe(true);
    // Aucune inference sur la personne (§20) — la langue, pas le locuteur.
    expect(whole(data)).not.toMatch(
      /locuteur (est|probablement)|cette personne est|il est alg[eé]rien|il est marocain|il est tunisien/,
    );
  });

  it("3. za3ma ambigu : za3ma il connait tout", async () => {
    const data = await call({ mode: "decode", text: "za3ma il connait tout" });

    expect(whole(data)).toMatch(/genre|soi-disant|comme si|comme s'il|pr[eé]tend/);
  });

  it("4. hassoul = connecteur discursif", async () => {
    const data = await call({
      mode: "decode",
      text: "hassoul laisse tomber on verra demain",
    });

    expect(meaningOf(data, "hassoul") + " " + data.result.toLowerCase()).toMatch(
      /bref|en tout cas|au final|en gros|enfin|de toute fa[cç]on/,
    );
  });

  it("5. khadma : demain j'ai la khadma tôt", async () => {
    const data = await call({ mode: "decode", text: "demain j'ai la khadma tôt" });

    expect(data.result.toLowerCase()).toMatch(/travail|boulot|travaille|bosse/);
    expect(data.result.toLowerCase()).toMatch(/t[oô]t/);
  });

  it("6. Arabizi : j'ai trop d7ak hier", async () => {
    const data = await call({ mode: "decode", text: "j'ai trop d7ak hier" });

    expect(whole(data)).toMatch(/\bri\b|rire|rigol|marr[eé]/);
  });

  it("7. ambiguite : confiance reduite ou note de contexte", async () => {
    const data = await call({ mode: "decode", text: "franchement ce plan est drab" });

    const uncertain =
      data.contextNote.length > 0 ||
      data.terms.some((t) => t.confidence < 0.8) ||
      data.detectedRegisters.some((r) => r.confidence < 0.8);
    expect(uncertain).toBe(true);
  });

  it("11. ponctuation + emoji conserves : Wsh ??? sérieux 😭 j'ai rien capté !!!", async () => {
    const data = await call({
      mode: "decode",
      text: "Wsh ??? sérieux 😭 j'ai rien capté !!!",
    });

    expect(data.result.toLowerCase()).toMatch(/compris|capt[eé]/);
    expect(data.result).toContain("😭");
  });

  it("12. texte standard : rien inventer", async () => {
    const data = await call({
      mode: "decode",
      text: "Bonjour, est-ce que tu viens demain ?",
    });

    expect(data.result.toLowerCase()).toMatch(/demain/);
    expect(data.terms.length).toBeLessThanOrEqual(1);
  });
});

describe("evals §25 — transform", () => {
  const SOURCE = "Je n'ai rien compris à ce qu'il m'a raconté.";

  it("8. familier : naturel, pas surcharge de verlan", async () => {
    const data = await call({ mode: "transform", text: SOURCE, intensity: "familier" });

    expect(data.result.length).toBeGreaterThan(10);
    expect(data.result).not.toMatch(/[<>*#`]/); // ni HTML ni Markdown
  });

  it("9. argot : plus familier mais comprehensible", async () => {
    const data = await call({ mode: "transform", text: SOURCE, intensity: "argot" });

    expect(data.result.length).toBeGreaterThan(10);
    expect(data.result.trim().toLowerCase()).not.toBe(SOURCE.trim().toLowerCase());
  });

  it("10. street : plus fort sans caricature", async () => {
    const data = await call({ mode: "transform", text: SOURCE, intensity: "street" });

    expect(data.result.length).toBeGreaterThan(10);
    expect(data.result.trim().toLowerCase()).not.toBe(SOURCE.trim().toLowerCase());
    // Le sens « ne pas comprendre » doit survivre a la transformation.
    expect(whole(data)).toMatch(/compris|capt[eé]|pig[eé]|bit[eé]|calcul[eé]/);
  });
});
