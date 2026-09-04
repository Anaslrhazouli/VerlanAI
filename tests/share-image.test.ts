import { expect, it, vi } from "vitest";

import { canShareImage, shareImage } from "@/lib/share-image";

it("transmet le PNG au menu natif pendant le clic, sans texte ni URL publique", async () => {
  const file = new File(["png"], "verlan-ai-decode.png", { type: "image/png" });
  const share = vi.fn().mockResolvedValue(undefined);
  const device = { canShare: vi.fn().mockReturnValue(true), share };

  const pending = shareImage(file, device);
  // L'appel doit avoir lieu avant la première suspension async (activation iOS).
  expect(share).toHaveBeenCalledWith({ files: [file] });
  expect(device.canShare).toHaveBeenCalledWith({ files: [file] });
  expect(await pending).toBe("opened");
});

it("propose le téléchargement si le partage de fichiers est absent ou refusé", async () => {
  const file = new File(["png"], "verlan-ai.png", { type: "image/png" });
  const share = vi.fn();
  expect(canShareImage(file, {})).toBe(false);
  expect(await shareImage(file, { canShare: () => false, share })).toBe("unsupported");
  expect(canShareImage(file, { canShare: () => { throw new Error("blocked"); }, share })).toBe(false);
  expect(share).not.toHaveBeenCalled();
});

it("distingue une annulation normale d'un échec de partage", async () => {
  const file = new File(["png"], "verlan-ai.png", { type: "image/png" });
  const device = { canShare: () => true, share: vi.fn() };
  device.share.mockRejectedValueOnce(new DOMException("Cancelled", "AbortError"));
  expect(await shareImage(file, device)).toBe("cancelled");
  device.share.mockRejectedValueOnce(new DOMException("Denied", "NotAllowedError"));
  expect(await shareImage(file, device)).toBe("failed");
});
