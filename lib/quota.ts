export type QuotaPeriod = "lifetime" | "week" | "none";

export type UsageStatus = {
  used: number;
  quota: number | null;
  period: QuotaPeriod;
};

export function quotaCounterLabel(usage: UsageStatus): string {
  if (usage.quota === null) return "ILLIMITÉ";
  const suffix = usage.period === "lifetime" ? "AU TOTAL" : "CETTE SEMAINE";
  return `${usage.used} / ${usage.quota} ${suffix}`;
}

export function quotaHeading(period: QuotaPeriod): string {
  if (period === "lifetime") return "TRADUCTIONS GRATUITES";
  if (period === "week") return "TRADUCTIONS CETTE SEMAINE";
  return "TRADUCTIONS";
}

export function quotaResetCopy(period: QuotaPeriod): string {
  if (period === "lifetime")
    return "Les 2 traductions gratuites sont une limite totale et ne se renouvellent pas.";
  if (period === "week")
    return "Le quota repart chaque lundi à 00:00 UTC. Changer d’offre ne remet pas le compteur à zéro.";
  return "Aucun quota de plan. Les protections contre les abus restent actives.";
}
