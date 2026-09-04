import { layoutShareCard, type ShareCardInput } from "@/lib/share-card-layout";

const PAPER = "#F7F4EF";
const INK = "#14100D";
const BRAND = "#FF5F1F";

/** Chargé à l'ouverture de l'aperçu. Le texte reste dans le navigateur. */
export async function renderShareCard(input: ShareCardInput) {
  const styles = getComputedStyle(document.documentElement);
  const bodyFont = styles.getPropertyValue("--font-public-sans").trim() || "sans-serif";
  const displayFont = styles.getPropertyValue("--font-anton").trim() || "sans-serif";
  const monoFont = styles.getPropertyValue("--font-jetbrains").trim() || "monospace";
  await Promise.all([
    document.fonts.load(`600 88px ${bodyFont}`),
    document.fonts.load(`400 80px ${displayFont}`),
    document.fonts.load(`400 24px ${monoFont}`),
  ]);

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("CANVAS_UNAVAILABLE");

  try {
    const layout = layoutShareCard(input, (text, size) => {
      ctx.font = `600 ${size}px ${bodyFont}`;
      return ctx.measureText(text).width;
    });
    canvas.width = layout.width;
    canvas.height = layout.height;
    const { padding, height, width, splitY } = layout;
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = INK;
    ctx.fillRect(0, splitY, width, height - splitY);
    ctx.textBaseline = "top";

    // Le Retourné : le V et son reflet, puis le mot-symbole du produit.
    ctx.font = `400 52px ${displayFont}`;
    ctx.fillText("V", padding, 94);
    ctx.save();
    ctx.translate(padding + ctx.measureText("V").width, 181);
    ctx.rotate(Math.PI);
    ctx.fillStyle = BRAND;
    ctx.fillText("V", 0, 0);
    ctx.restore();
    ctx.font = `400 78px ${displayFont}`;
    ctx.fillText("VERLAN", padding + 58, 89);
    const logoWidth = ctx.measureText("VERLAN").width;
    ctx.fillStyle = BRAND;
    ctx.font = `400 33px ${displayFont}`;
    ctx.fillText(".AI", padding + 65 + logoWidth, 93);

    function label(text: string, x: number, y: number, color: string) {
      ctx!.fillStyle = color;
      ctx!.font = `400 24px ${monoFont}`;
      ctx!.fillText(text, x, y);
    }

    ctx.strokeStyle = "#E2DBD1";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padding, 244);
    ctx.lineTo(width - padding, 244);
    ctx.stroke();
    ctx.textAlign = "right";
    label(layout.modeLabel, width - padding, 129, "#6B635B");
    ctx.textAlign = "left";
    label(layout.source.label, padding, 298, "#6B635B");
    label(layout.result.label, padding, splitY + 116, BRAND);

    for (const [block, color] of [[layout.source, INK], [layout.result, PAPER]] as const) {
      ctx.fillStyle = color;
      ctx.font = `600 ${block.fontSize}px ${bodyFont}`;
      for (const [index, line] of block.lines.entries()) {
        ctx.fillText(line, padding, block.y + index * block.lineHeight);
      }
    }

    ctx.fillStyle = BRAND;
    ctx.fillRect(padding, splitY - 42, 84, 84);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.lineCap = "square";
    ctx.beginPath();
    ctx.moveTo(padding + 42, splitY - 20);
    ctx.lineTo(padding + 42, splitY + 19);
    ctx.moveTo(padding + 26, splitY + 3);
    ctx.lineTo(padding + 42, splitY + 19);
    ctx.lineTo(padding + 58, splitY + 3);
    ctx.stroke();

    ctx.strokeStyle = "#453D35";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padding, height - 158);
    ctx.lineTo(width - padding, height - 158);
    ctx.stroke();
    label("verlan.ai", padding, height - 104, PAPER);
    ctx.textAlign = "right";
    label(layout.provenance, width - padding, height - 104, BRAND);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((value) => value ? resolve(value) : reject(new Error("PNG_EXPORT_FAILED")), "image/png");
    });
    return {
      file: new File([blob], `verlan-ai-${input.mode}.png`, { type: "image/png" }),
      width, height,
    };
  } finally {
    // Libère le bitmap, notamment sur les téléphones avec peu de mémoire.
    canvas.width = 0;
    canvas.height = 0;
  }
}
