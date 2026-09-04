type ShareDevice = Partial<Pick<Navigator, "canShare" | "share">>;

export function canShareImage(file: File, device: ShareDevice): boolean {
  try {
    return typeof device.share === "function" && device.canShare?.({ files: [file] }) === true;
  } catch {
    return false;
  }
}

/** Appelé directement par le clic : aucun await avant navigator.share. */
export async function shareImage(file: File, device: ShareDevice) {
  if (!canShareImage(file, device)) return "unsupported";
  try {
    await device.share!({ files: [file] });
    return "opened";
  } catch (error) {
    return error instanceof Error && error.name === "AbortError" ? "cancelled" : "failed";
  }
}
