import { expect, it } from "vitest";
import {
  hasEngagedSubscription,
  subscriptionEntitlement,
  type Subscription,
} from "@/lib/billing/plans";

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

// Regression : une tentative de paiement abandonnee laisse une ligne
// `incomplete` en base. Elle n'accorde rien, donc elle ne doit jamais faire
// croire a un abonnement ni empecher d'en souscrire un.
it("ne considere pas un paiement non finalise comme un abonnement", () => {
  const row = (status: string) =>
    ({
      user_id: "u1",
      stripe_customer_id: "cus_1",
      stripe_subscription_id: "sub_1",
      status,
      paid_plan: "free",
      current_period_end: null,
      cancel_at_period_end: false,
    }) as Subscription;
  expect(hasEngagedSubscription(null)).toBe(false);
  for (const status of ["none", "incomplete", "incomplete_expired", "canceled"])
    expect(hasEngagedSubscription(row(status))).toBe(false);
  for (const status of ["active", "past_due", "unpaid", "trialing", "paused"])
    expect(hasEngagedSubscription(row(status))).toBe(true);
});
