import { describe, expect, it } from "vitest";

import {
  quotaCounterLabel,
  quotaHeading,
  quotaResetCopy,
} from "@/lib/quota";

describe("présentation des quotas", () => {
  it("distingue la limite totale, la semaine et l'illimité", () => {
    expect(
      quotaCounterLabel({ used: 2, quota: 2, period: "lifetime" }),
    ).toBe("2 / 2 AU TOTAL");
    expect(quotaCounterLabel({ used: 7, quota: 15, period: "week" })).toBe(
      "7 / 15 CETTE SEMAINE",
    );
    expect(quotaCounterLabel({ used: 42, quota: null, period: "none" })).toBe(
      "ILLIMITÉ",
    );
  });

  it("explique correctement le renouvellement", () => {
    expect(quotaHeading("lifetime")).toBe("TRADUCTIONS GRATUITES");
    expect(quotaResetCopy("lifetime")).toContain("ne se renouvellent pas");
    expect(quotaResetCopy("week")).toContain("chaque lundi");
    expect(quotaResetCopy("none")).toContain("Aucun quota");
  });
});
