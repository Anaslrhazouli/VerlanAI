/** Libellé partagé entre les formulaires et le traducteur. */
export function formatRetryDelay(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 60;
  if (safe < 60) return `${Math.ceil(safe)} seconde${safe > 1 ? "s" : ""}`;
  if (safe <= 3_600) {
    const minutes = Math.ceil(safe / 60);
    return `${minutes} minute${minutes > 1 ? "s" : ""}`;
  }
  const hours = Math.ceil(safe / 3_600);
  return `${hours} heure${hours > 1 ? "s" : ""}`;
}
