export const PLANS = {
  free: {
    name: "Gratuit",
    cents: 0,
    quotaLimit: 2,
    quotaPeriod: "lifetime",
    history: false,
    explanations: false,
    description: "Pour découvrir les expressions qui t’échappent.",
  },
  basic: {
    name: "Basic",
    cents: 200,
    quotaLimit: 15,
    quotaPeriod: "week",
    history: true,
    explanations: true,
    description: "Pour comprendre tes messages au quotidien.",
  },
  pro: {
    name: "Pro",
    cents: 500,
    quotaLimit: null,
    quotaPeriod: "none",
    history: true,
    explanations: true,
    description: "Pour explorer et reformuler plus souvent.",
  },
} as const;
export type Plan = keyof typeof PLANS;
export type PaidPlan = Exclude<Plan, "free">;

export function subscriptionEntitlement(
  subscription: { status: string; priceId: string; periodEnd: number },
  prices: Record<PaidPlan, string>,
  now = Date.now() / 1000,
): Plan {
  if (subscription.status !== "active" || subscription.periodEnd <= now)
    return "free";
  if (subscription.priceId === prices.basic && prices.basic) return "basic";
  if (subscription.priceId === prices.pro && prices.pro) return "pro";
  return "free";
}

export type Subscription = {
  user_id: string;
  stripe_customer_id: string;
  stripe_subscription_id: string | null;
  status: string;
  paid_plan: Plan;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
};
export function currentPlan(subscription: Subscription | null): Plan {
  return subscription?.status === "active" &&
    subscription.current_period_end &&
    Date.parse(subscription.current_period_end) > Date.now()
    ? subscription.paid_plan
    : "free";
}

export const SUBSCRIPTION_LABELS: Record<string, string> = {
  none: "Aucun abonnement payant",
  active: "Actif",
  past_due: "Paiement à régulariser",
  canceled: "Résilié",
  unpaid: "Paiement impayé",
  incomplete: "Paiement en attente",
  incomplete_expired: "Paiement expiré",
  paused: "En pause",
  trialing: "Période d’essai",
};

/**
 * Un paiement non finalise (`incomplete`) n'accorde aucun droit : il ne doit
 * donc jamais bloquer un nouvel achat ni se presenter comme un abonnement.
 */
const ENGAGED = ["active", "trialing", "past_due", "unpaid", "paused"];
export function hasEngagedSubscription(subscription: Subscription | null) {
  return Boolean(subscription && ENGAGED.includes(subscription.status));
}
