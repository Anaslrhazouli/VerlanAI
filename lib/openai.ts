import OpenAI from "openai";

import { TRANSLATOR_INSTRUCTIONS, buildUserInput } from "@/lib/prompts/translator";
import { TRANSLATION_JSON_SCHEMA } from "@/lib/schemas/translation-json-schema";
import type { TranslateRequest } from "@/lib/schemas/translate";

export const DEFAULT_MODEL = "gpt-5.6-terra";

export function getModel(): string {
  return process.env.OPENAI_MODEL || DEFAULT_MODEL;
}

let client: OpenAI | null = null;

/** Instancie le client a la demande : jamais au chargement du module (build sans cle). */
function getClient(): OpenAI {
  if (!client) {
    client = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
      timeout: 55_000,
      maxRetries: 1,
    });
  }
  return client;
}

export type TranslationCall = {
  outputText: string;
  usage: unknown;
};

/**
 * Appel unique a la Responses API (CLAUDE.md §12).
 * store:false — le texte utilisateur n'est jamais conserve par le fournisseur.
 */
export async function requestTranslation(
  payload: TranslateRequest,
  includeExplanations = true,
): Promise<TranslationCall> {
  const response = await getClient().responses.create({
    model: getModel(),
    reasoning: { effort: "low" },
    store: false,
    instructions: includeExplanations
      ? TRANSLATOR_INSTRUCTIONS
      : `${TRANSLATOR_INSTRUCTIONS}\n\nFREE PLAN OUTPUT\nReturn the main translation and, when useful, one alternative. Always return empty arrays for detectedRegisters and terms, and an empty string for contextNote. Do not include linguistic explanations.`,
    input: buildUserInput(payload),
    text: {
      format: {
        type: "json_schema",
        name: "slang_translation",
        strict: true,
        schema: TRANSLATION_JSON_SCHEMA,
      },
    },
  });

  return { outputText: response.output_text, usage: response.usage ?? null };
}
