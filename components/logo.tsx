/**
 * « Le Retourne » — un V et le meme V pivote a 180°, empiles (DESIGN.md §2).
 * Jamais deforme, jamais incline, aucun contour, aucune ombre.
 */
export function LogoMark({ size = 22 }: { size?: number }) {
  return (
    <div
      aria-hidden="true"
      className="flex flex-col font-display leading-[0.74]"
      style={{ fontSize: size }}
    >
      <span>V</span>
      <span className="rotate-180 text-brand">V</span>
    </div>
  );
}

/** Wordmark horizontal : VERLAN en Anton, .AI en exposant orange (~34 %). */
export function LogoLockup({ size = 22 }: { size?: number }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark size={size} />
      <span className="flex items-start gap-[3px]">
        <span className="font-display" style={{ fontSize: size }}>
          VERLAN
        </span>
        <span
          className="mt-px font-display text-brand"
          style={{ fontSize: Math.round(size * 0.42) }}
        >
          .AI
        </span>
      </span>
    </span>
  );
}
