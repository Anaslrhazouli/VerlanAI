import Stripe from "stripe";
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { billingConfig } from "@/lib/billing/config";
import {
  PLANS,
  subscriptionEntitlement,
  type PaidPlan,
} from "@/lib/billing/plans";

export class BillingError extends Error {
  constructor(
    public code: string,
    public status = 503,
  ) {
    super(code);
  }
}
export function billingServices() {
  const config = billingConfig();
  if (!config) throw new BillingError("BILLING_NOT_CONFIGURED");
  return {
    config,
    stripe: new Stripe(config.key, {
      apiVersion: "2026-08-26.dahlia",
      timeout: 10_000,
      maxNetworkRetries: 1,
    }),
    db: createAdminClient(),
  };
}
export type Services = ReturnType<typeof billingServices>;

/** Chaque écriture Stripe doit tenir dans un bail renouvelé (appel borné à 2 × 10 s). */
export async function renewLock(services: Services, userId: string, owner: string) {
  const { data, error } = await services.db.rpc("renew_billing_lock", {
    p_user_id: userId,
    p_owner: owner,
  });
  if (error || data !== true) throw new BillingError("BILLING_BUSY");
}

export async function withBillingLock<T>(
  services: Services,
  userId: string,
  run: (owner: string) => Promise<T>,
): Promise<T> {
  const owner = randomUUID();
  const { data, error } = await services.db.rpc("acquire_billing_lock", {
    p_user_id: userId,
    p_owner: owner,
  });
  if (error || data !== true) throw new BillingError("BILLING_BUSY");
  try {
    return await run(owner);
  } finally {
    await services.db
      .from("billing_locks")
      .delete()
      .eq("user_id", userId)
      .eq("owner", owner);
  }
}

/** Relit Stripe sous verrou : les événements retardés ne rétablissent pas un ancien plan. */
export async function synchronizeCustomer(
  services: Services,
  userId: string,
  customer: string,
  owner: string,
) {
  const { stripe, db, config } = services;
  const list = await stripe.subscriptions.list({
    customer,
    status: "all",
    limit: 100,
  });
  if (list.has_more) throw new BillingError("BILLING_REVIEW_REQUIRED");
  const live = list.data.filter(
    (s) => !["canceled", "incomplete_expired"].includes(s.status),
  );
  if (live.length > 1) throw new BillingError("MULTIPLE_SUBSCRIPTIONS", 409);
  const subscription =
    live[0] ?? list.data.toSorted((a, b) => b.created - a.created)[0];
  const item = subscription?.items.data[0];
  const periodEnd = item?.current_period_end ?? 0;
  const priceId = item?.price.id ?? "";
  const plan =
    subscription && subscription.items.data.length === 1 && item?.quantity === 1
      ? subscriptionEntitlement(
          { status: subscription.status, priceId, periodEnd },
          config.prices,
        )
      : "free";
  const { error } = await db.rpc("sync_subscription", {
    p_user_id: userId,
    p_owner: owner,
    p_customer: customer,
    p_subscription: subscription?.id ?? null,
    p_status: subscription?.status ?? "none",
    p_plan: plan,
    p_period_end: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
    p_cancel: subscription?.cancel_at_period_end ?? false,
  });
  if (error) throw new BillingError("BILLING_SYNC_FAILED");
  return live.length > 0;
}

export async function createCheckout(
  services: Services,
  user: { id: string; email?: string },
  plan: PaidPlan,
) {
  return withBillingLock(services, user.id, async (owner) => {
    const { db, stripe, config } = services;
    const { data: row, error } = await db
      .from("subscriptions")
      .select("stripe_customer_id")
      .eq("user_id", user.id)
      .maybeSingle();
    if (error) throw new BillingError("BILLING_UNAVAILABLE");
    let customer = row?.stripe_customer_id as string | undefined;
    if (!customer) {
      await renewLock(services, user.id, owner);
      const created = await stripe.customers.create(
        {
          metadata: { user_id: user.id },
          ...(user.email ? { email: user.email } : {}),
        },
        { idempotencyKey: `verlan-customer-${user.id}` },
      );
      customer = created.id;
      const { error: saved } = await db
        .from("subscriptions")
        .insert({ user_id: user.id, stripe_customer_id: customer });
      if (saved) throw new BillingError("BILLING_UNAVAILABLE");
    }
    if (await synchronizeCustomer(services, user.id, customer, owner))
      throw new BillingError("ALREADY_SUBSCRIBED", 409);
    const price = await stripe.prices.retrieve(config.prices[plan]);
    if (
      !price.active ||
      price.currency !== "eur" ||
      price.unit_amount !== PLANS[plan].cents ||
      price.recurring?.interval !== "month" ||
      price.recurring.interval_count !== 1
    )
      throw new BillingError("BILLING_PRICE_MISMATCH");
    const sessions = await stripe.checkout.sessions.list({
      customer,
      status: "open",
      limit: 100,
    });
    if (sessions.has_more) throw new BillingError("BILLING_REVIEW_REQUIRED");
    for (const session of sessions.data) {
      if (session.mode !== "subscription") continue;
      if (session.metadata?.plan === plan && session.url) return session.url;
      await renewLock(services, user.id, owner);
      await stripe.checkout.sessions.expire(session.id);
    }
    await renewLock(services, user.id, owner);
    const session = await stripe.checkout.sessions.create(
      {
        customer,
        mode: "subscription",
        client_reference_id: user.id,
        locale: "fr",
        line_items: [{ price: config.prices[plan], quantity: 1 }],
        metadata: { plan, user_id: user.id },
        subscription_data: { metadata: { user_id: user.id } },
        success_url: `${config.origin}/account/billing?checkout=success`,
        cancel_url: `${config.origin}/account/billing?checkout=cancelled`,
      },
      { idempotencyKey: `verlan-checkout-${user.id}-${owner}` },
    );
    if (!session.url) throw new BillingError("BILLING_UNAVAILABLE");
    return session.url;
  });
}
