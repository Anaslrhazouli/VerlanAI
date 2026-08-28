import type { DetectedRegister } from "@/lib/schemas/translate";

/**
 * Badges linguistiques (DESIGN.md §5) : meme forme, meme typo pour tous.
 * Metadonnees, pas representation culturelle — aucun drapeau, aucune
 * couleur nationale. Seule variation : l'etat detecte en aplat orange.
 */
const BADGE_LABELS: Record<string, string> = {
  french: "FRANÇAIS",
  verlan: "VERLAN",
  argot_fr: "ARGOT",
  darija_dz: "DARJA DZ",
  darija_ma: "DARJA MA",
  darija_tn: "DARJA TN",
  arabizi: "ARABIZI",
  english: "ENGLISH",
  internet: "INTERNET",
  sms: "SMS",
  mixed: "MIXTE",
  other: "AUTRE",
};

export function badgeLabel(key: string): string {
  return BADGE_LABELS[key] ?? key.toUpperCase();
}

const CONFIDENT = 0.6;

export function Badge({
  children,
  detected = false,
  title,
}: {
  children: React.ReactNode;
  detected?: boolean;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={`inline-block px-2 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] ${
        detected ? "bg-brand text-ink" : "border border-line text-muted"
      }`}
    >
      {children}
    </span>
  );
}

export function RegisterBadges({ registers }: { registers: DetectedRegister[] }) {
  if (registers.length === 0) return null;

  return (
    <ul className="flex flex-wrap gap-2" aria-label="Registres détectés">
      {registers.map((register, index) => (
        <li key={`${register.type}-${index}`}>
          <Badge
            detected={register.confidence >= CONFIDENT}
            title={`${register.label} — confiance ${Math.round(register.confidence * 100)} %`}
          >
            {badgeLabel(register.type)}
            {register.confidence < CONFIDENT ? " ?" : ""}
          </Badge>
        </li>
      ))}
    </ul>
  );
}
