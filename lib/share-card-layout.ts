import type { TranslateMode } from "@/lib/schemas/translate";

export type ShareCardInput = {
  sourceText: string;
  resultText: string;
  mode: TranslateMode;
  isDemo: boolean;
};

type MeasureText = (text: string, fontSize: number) => number;

const WIDTH = 1080;
const PADDING = 88;
const TEXT_WIDTH = WIDTH - PADDING * 2;
const graphemes = new Intl.Segmenter("fr", { granularity: "grapheme" });

function wrapText(text: string, size: number, measure: MeasureText): string[] {
  return text.split(/\r?\n/).flatMap((paragraph) => {
    const lines: string[] = [];
    let line = "";
    for (const word of paragraph.trim().split(/\s+/)) {
      const candidate = line ? `${line} ${word}` : word;
      if (measure(candidate, size) <= TEXT_WIDTH) {
        line = candidate;
        continue;
      }
      if (line) {
        lines.push(line);
      }
      line = "";
      // Un lien ou un mot très long se coupe uniquement entre deux graphèmes.
      for (const { segment } of graphemes.segment(word)) {
        if (line && measure(line + segment, size) > TEXT_WIDTH) {
          lines.push(line);
          line = "";
        }
        line += segment;
      }
    }
    lines.push(line);
    return lines;
  });
}

function textBlock(text: string, maxSize: number, targetHeight: number, measure: MeasureText) {
  let fontSize = maxSize;
  let lines = wrapText(text, fontSize, measure);
  while (fontSize > 40 && lines.length * fontSize * 1.22 > targetHeight) {
    fontSize -= 2;
    lines = wrapText(text, fontSize, measure);
  }
  const lineHeight = fontSize * 1.22;
  return { lines, fontSize, lineHeight, height: lines.length * lineHeight };
}

/** Dimensions partagées par l'aperçu et le PNG, sans couper le texte. */
export function layoutShareCard(input: ShareCardInput, measure: MeasureText) {
  if (input.sourceText.length + input.resultText.length > 24_000) {
    throw new Error("SHARE_CARD_TOO_LARGE");
  }
  const source = { ...textBlock(input.sourceText, 88, 440, measure), y: 366, label: "PHRASE ORIGINALE" };
  const splitY = Math.max(850, source.y + source.height + 124);
  const result = {
    ...textBlock(input.resultText, 100, 640, measure),
    y: splitY + 184,
    label: input.mode === "decode" ? "EN FRANÇAIS CLAIR" : "PHRASE TRANSFORMÉE",
  };
  const height = Math.ceil(Math.max(1920, result.y + result.height + 228));
  if (height > 8192) throw new Error("SHARE_CARD_TOO_LARGE");
  return {
    width: WIDTH, height, padding: PADDING, splitY, source, result,
    modeLabel: input.mode === "decode" ? "DÉCODE" : "TRANSFORME",
    provenance: input.isDemo ? "DÉMO · SANS IA" : "ANALYSE IA",
  };
}
