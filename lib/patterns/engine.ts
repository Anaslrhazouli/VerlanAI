import {
  DECODE_PATTERNS,
  TRANSFORM_PATTERNS,
  type PatternEntry,
} from "@/lib/patterns/dictionary";
import { MAX_TERMS } from "@/lib/schemas/translate";
import type {
  DetectedRegister,
  TranslateRequest,
  TranslationResult,
  TranslationTerm,
} from "@/lib/schemas/translate";

/**
 * Moteur du MODE DEMO (visiteurs non connectes).
 *
 * Fonction pure, deterministe, sans reseau : elle tourne dans le navigateur,
 * ne coute rien et ne touche jamais l'API OpenAI.
 *
 * Elle rend le meme type que le moteur IA pour que ResultPanel, TermCard et
 * RegisterBadges fonctionnent sans modification — mais sa confiance est
 * volontairement basse et sa note de contexte dit explicitement que ce n'est
 * pas de l'IA (CLAUDE.md §24 : aucun resultat statique ne doit pouvoir passer
 * pour une vraie reponse IA).
 */

const DEMO_NOTE =
  "Mode démo : substitution mot à mot depuis un dictionnaire local, sans IA. " +
  "Le sens réel dépend du contexte — crée un compte pour l'analyse contextuelle.";

/** Substitution mecanique : jamais plus haut, meme sur un terme evident. */
const DEMO_CONFIDENCE = 0.4;

/** Conserve les separateurs pour restituer ponctuation et espaces a l'identique. */
const TOKEN_SPLIT = /([A-Za-zÀ-ÿ0-9'’]+)/;

function normalize(token: string): string {
  return token.toLowerCase().replace(/[’]/g, "'");
}

/** « Wsh » -> « Salut » : on reporte la capitale initiale du mot source. */
function matchCase(source: string, replacement: string): string {
  if (source.length === 0 || replacement.length === 0) return replacement;
  const isCapitalized =
    source[0] === source[0].toUpperCase() && source[0] !== source[0].toLowerCase();
  if (!isCapitalized) return replacement;
  return replacement[0].toUpperCase() + replacement.slice(1);
}

function explain(entry: PatternEntry, mode: TranslateRequest["mode"]): string {
  return mode === "decode"
    ? `Correspondance de dictionnaire : « ${entry.gloss} ».`
    : `Équivalent familier proposé : « ${entry.gloss} ».`;
}

export function translateWithPatterns(payload: TranslateRequest): TranslationResult {
  const table = payload.mode === "decode" ? DECODE_PATTERNS : TRANSFORM_PATTERNS;

  const parts = payload.text.split(TOKEN_SPLIT);
  const seen = new Set<string>();
  const terms: TranslationTerm[] = [];
  const origins = new Map<TranslationTerm["origin"], number>();

  const rebuilt = parts.map((part) => {
    const key = normalize(part);
    const entry = table[key];
    if (!entry) return part;

    if (!seen.has(key)) {
      seen.add(key);
      if (terms.length < MAX_TERMS) {
        terms.push({
          source: part,
          normalized: key,
          meaning: entry.gloss,
          origin: entry.origin,
          explanation: explain(entry, payload.mode),
          confidence: DEMO_CONFIDENCE,
        });
      }
      origins.set(entry.origin, (origins.get(entry.origin) ?? 0) + 1);
    }

    return matchCase(part, entry.gloss);
  });

  const detectedRegisters: DetectedRegister[] = Array.from(origins.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([type]) => ({
      label: type,
      type,
      confidence: DEMO_CONFIDENCE,
    }));

  return {
    result: rebuilt.join(""),
    alternative: "",
    detectedRegisters,
    terms,
    contextNote: DEMO_NOTE,
  };
}
