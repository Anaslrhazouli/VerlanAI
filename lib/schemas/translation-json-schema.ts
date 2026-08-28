import { ORIGIN_VALUES, REGISTER_TYPE_VALUES } from "@/lib/schemas/translate";

/**
 * JSON Schema strict pour les Structured Outputs OpenAI (CLAUDE.md §11-12).
 * Il represente le meme contrat que `translationResultSchema` (Zod).
 * Les bornes numeriques (0..1) et le plafond de 12 termes sont garantis
 * par le prompt puis re-verifies cote serveur par Zod : le mode `strict`
 * d'OpenAI ne supporte pas ces mots-cles de validation.
 */
export const TRANSLATION_JSON_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  required: ["result", "alternative", "detectedRegisters", "terms", "contextNote"],
  properties: {
    result: {
      type: "string",
      description:
        "Main output: clear standard French (decode) or informal French (transform). Plain text only.",
    },
    alternative: {
      type: "string",
      description: "One useful alternative phrasing, or empty string.",
    },
    detectedRegisters: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["label", "type", "confidence"],
        properties: {
          label: { type: "string" },
          type: { type: "string", enum: [...REGISTER_TYPE_VALUES] },
          confidence: { type: "number", description: "Between 0 and 1." },
        },
      },
    },
    terms: {
      type: "array",
      description: "At most 12 unique interesting terms. Empty if none.",
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "source",
          "normalized",
          "meaning",
          "origin",
          "explanation",
          "confidence",
        ],
        properties: {
          source: { type: "string" },
          normalized: { type: "string" },
          meaning: { type: "string" },
          origin: { type: "string", enum: [...ORIGIN_VALUES] },
          explanation: { type: "string" },
          confidence: { type: "number", description: "Between 0 and 1." },
        },
      },
    },
    contextNote: {
      type: "string",
      description: "Short useful context note, or empty string. No Markdown, no HTML.",
    },
  },
};
