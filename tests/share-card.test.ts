import { expect, it } from "vitest";

import { layoutShareCard } from "@/lib/share-card-layout";

// Frontière Canvas : métriques déterministes sans dépendance à une police système.
const measure = (text: string, size: number) => Array.from(text).length * size * 0.55;

it("compose une carte Story avec la phrase, le résultat et la provenance démo", () => {
  const layout = layoutShareCard({
    sourceText: "wsh reuf ce bail est chelou",
    resultText: "Salut frérot, cette histoire est bizarre.",
    mode: "decode",
    isDemo: true,
  }, measure);

  expect(layout.width).toBe(1080);
  expect(layout.height).toBe(1920);
  expect(layout.source.lines.join(" ")).toBe("wsh reuf ce bail est chelou");
  expect(layout.result.lines.join(" ")).toBe("Salut frérot, cette histoire est bizarre.");
  expect(layout.source.label).toBe("PHRASE ORIGINALE");
  expect(layout.result.label).toBe("EN FRANÇAIS CLAIR");
  expect(layout.provenance).toBe("DÉMO · SANS IA");
});

it("refuse une image démesurée plutôt que de masquer une partie de la phrase", () => {
  expect(() => layoutShareCard({ sourceText: "ligne\n".repeat(300), resultText: "Fin", mode: "decode", isDemo: true }, measure)).toThrow("SHARE_CARD_TOO_LARGE");
});

it("conserve les mots sans espaces et les emojis entiers dans une carte longue", () => {
  const emoji = "👩🏽‍💻";
  const text = `${emoji.repeat(30)}\n${"x".repeat(1400)}`;
  const layout = layoutShareCard({ sourceText: text, resultText: text, mode: "transform", isDemo: false }, measure);

  expect(layout.height).toBeGreaterThan(1920);
  expect(layout.height).toBeLessThanOrEqual(8192);
  expect(layout.source.lines.join("")).toBe(text.replace("\n", ""));
  expect(layout.result.lines.join("")).toBe(text.replace("\n", ""));
  for (const block of [layout.source, layout.result]) {
    expect(block.lines.every((line) => measure(line, block.fontSize) <= 904)).toBe(true);
    expect(block.lines.filter((line) => line.includes("👩")).every((line) => line.replaceAll(emoji, "") === "")).toBe(true);
  }
  expect(layout.result.label).toBe("PHRASE TRANSFORMÉE");
  expect(layout.provenance).toBe("ANALYSE IA");
  expect(layout.result.y + layout.result.height).toBeLessThan(layout.height - 200);
});
