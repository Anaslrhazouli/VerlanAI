import { z } from "zod";

import { MAX_INPUT_CHARS } from "@/lib/constants";

/* ------------------------------------------------------------------ */
/* Requete (CLAUDE.md §10)                                            */
/* ------------------------------------------------------------------ */

export const localeHintSchema = z.enum(["auto", "fr", "dz", "ma", "tn"]);
export const intensitySchema = z.enum(["familier", "argot", "street"]);

const textSchema = z.string().min(1).max(MAX_INPUT_CHARS);

export const translateRequestSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("decode"),
    text: textSchema,
    localeHint: localeHintSchema,
  }),
  z.object({
    mode: z.literal("transform"),
    text: textSchema,
    intensity: intensitySchema,
    localeHint: localeHintSchema,
  }),
]);

export type TranslateRequest = z.infer<typeof translateRequestSchema>;
export type TranslateMode = TranslateRequest["mode"];
export type LocaleHint = z.infer<typeof localeHintSchema>;
export type Intensity = z.infer<typeof intensitySchema>;

/* ------------------------------------------------------------------ */
/* Reponse IA (CLAUDE.md §11)                                         */
/* ------------------------------------------------------------------ */

export const ORIGIN_VALUES = [
  "verlan",
  "argot_fr",
  "darija_dz",
  "darija_ma",
  "darija_tn",
  "arabizi",
  "english",
  "internet",
  "sms",
  "mixed",
  "other",
] as const;

export const REGISTER_TYPE_VALUES = ["french", ...ORIGIN_VALUES] as const;

export const MAX_TERMS = 12;

/** Le modele doit renvoyer 0..1 ; on borne par securite sans rejeter. */
const confidenceSchema = z
  .number()
  .transform((value) =>
    Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0,
  );

const termSchema = z.object({
  source: z.string(),
  normalized: z.string(),
  meaning: z.string(),
  origin: z.enum(ORIGIN_VALUES),
  explanation: z.string(),
  confidence: confidenceSchema,
});

export const translationResultSchema = z.object({
  result: z.string(),
  alternative: z.string(),
  detectedRegisters: z.array(
    z.object({
      label: z.string(),
      type: z.enum(REGISTER_TYPE_VALUES),
      confidence: confidenceSchema,
    }),
  ),
  terms: z
    .array(termSchema)
    // Contrat §11 : jamais de doublon, jamais plus de 12 termes.
    .transform((terms) => {
      const seen = new Set<string>();
      const unique: typeof terms = [];
      for (const term of terms) {
        const key = term.source.trim().toLowerCase();
        if (key.length === 0 || seen.has(key)) continue;
        seen.add(key);
        unique.push(term);
      }
      return unique.slice(0, MAX_TERMS);
    }),
  contextNote: z.string(),
});

export type TranslationResult = z.infer<typeof translationResultSchema>;
export type TranslationTerm = TranslationResult["terms"][number];
export type DetectedRegister = TranslationResult["detectedRegisters"][number];
