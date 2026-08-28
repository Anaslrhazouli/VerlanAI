import type { TranslationTerm } from "@/lib/schemas/translate";

type Origin = TranslationTerm["origin"];

export type PatternEntry = {
  /** Sens de remplacement injecte dans la phrase de sortie. */
  gloss: string;
  origin: Origin;
};

/**
 * Dictionnaire local du MODE DEMO (visiteurs non connectes).
 *
 * Repris des tables DICT / REV de la maquette « VERLAN.AI Web.dc.html ».
 * C'est deliberement une substitution mot a mot : aucune interpretation
 * contextuelle, aucune desambiguisation. Le vrai moteur reste l'IA
 * (lib/openai.ts), reservee aux comptes.
 *
 * Ne pas faire grossir ce fichier pour « mieux traduire » : ce serait
 * reconstruire un dictionnaire concurrent du produit.
 */
export const DECODE_PATTERNS: Record<string, PatternEntry> = {
  wsh: { gloss: "salut", origin: "argot_fr" },
  wesh: { gloss: "salut", origin: "argot_fr" },
  kho: { gloss: "frérot", origin: "mixed" },
  za3ma: { gloss: "genre", origin: "arabizi" },
  tej: { gloss: "laisser tomber", origin: "verlan" },
  khadma: { gloss: "le travail", origin: "darija_dz" },
  mtn: { gloss: "maintenant", origin: "sms" },
  chelou: { gloss: "louche", origin: "verlan" },
  reuf: { gloss: "frère", origin: "verlan" },
  bail: { gloss: "histoire", origin: "argot_fr" },
  relou: { gloss: "pénible", origin: "verlan" },
  zarbi: { gloss: "bizarre", origin: "verlan" },
  cimer: { gloss: "merci", origin: "verlan" },
  d7ak: { gloss: "il a ri", origin: "arabizi" },
  grave: { gloss: "vraiment", origin: "argot_fr" },
  teuf: { gloss: "fête", origin: "verlan" },
  srab: { gloss: "pote", origin: "darija_dz" },
  mdr: { gloss: "haha", origin: "internet" },
  jpp: { gloss: "je n'en peux plus", origin: "internet" },
  askip: { gloss: "apparemment", origin: "internet" },
  seum: { gloss: "l'amertume", origin: "argot_fr" },
  oklm: { gloss: "tranquille", origin: "sms" },
  bg: { gloss: "beau gosse", origin: "sms" },
  cheh: { gloss: "bien fait", origin: "darija_dz" },
  hchouma: { gloss: "la honte", origin: "darija_ma" },
  barsha: { gloss: "beaucoup", origin: "darija_tn" },
  meuf: { gloss: "femme", origin: "verlan" },
};

export const TRANSFORM_PATTERNS: Record<string, PatternEntry> = {
  merci: { gloss: "cimer", origin: "verlan" },
  frère: { gloss: "reuf", origin: "verlan" },
  frere: { gloss: "reuf", origin: "verlan" },
  fête: { gloss: "teuf", origin: "verlan" },
  fete: { gloss: "teuf", origin: "verlan" },
  soirée: { gloss: "teuf", origin: "verlan" },
  bizarre: { gloss: "zarbi", origin: "verlan" },
  lourd: { gloss: "relou", origin: "verlan" },
  pénible: { gloss: "relou", origin: "verlan" },
  travail: { gloss: "boulot", origin: "argot_fr" },
  vraiment: { gloss: "grave", origin: "argot_fr" },
  pote: { gloss: "srab", origin: "darija_dz" },
  ami: { gloss: "srab", origin: "darija_dz" },
  maintenant: { gloss: "mtn", origin: "sms" },
  salut: { gloss: "wsh", origin: "argot_fr" },
  beaucoup: { gloss: "barsha", origin: "darija_tn" },
  tranquille: { gloss: "oklm", origin: "sms" },
  apparemment: { gloss: "askip", origin: "internet" },
  genre: { gloss: "za3ma", origin: "arabizi" },
  louche: { gloss: "chelou", origin: "verlan" },
  histoire: { gloss: "bail", origin: "argot_fr" },
  femme: { gloss: "meuf", origin: "verlan" },
};
