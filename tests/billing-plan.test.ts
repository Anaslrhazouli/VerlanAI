import { expect, it } from "vitest";
import { subscriptionEntitlement } from "@/lib/billing/plans";

it("n'accorde un plan payant qu'à un abonnement actif, reconnu et non expiré", () => {
  const prices = { basic: "price_basic", pro: "price_pro" };
  const valid = { status: "active", priceId: "price_basic", periodEnd: 2000 };
  expect(subscriptionEntitlement(valid, prices, 1000)).toBe("basic");
  expect(
    subscriptionEntitlement({ ...valid, status: "past_due" }, prices, 1000),
  ).toBe("free");
  expect(
    subscriptionEntitlement(
      { ...valid, priceId: "price_attacker" },
      prices,
      1000,
    ),
  ).toBe("free");
  expect(subscriptionEntitlement(valid, prices, 2000)).toBe("free");
});
