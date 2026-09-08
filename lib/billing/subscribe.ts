import {
  BillingError,
  renewLock,
  synchronizeCustomer,
  withBillingLock,
  type Services,
} from "@/lib/billing/service";
import { PLANS, type PaidPlan } from "@/lib/billing/plans";

/** Le secret de paiement vit sur la facture depuis l'API 2026-08-26, plus sur payment_intent. */
async function readConfirmationSecret(
  services: Services,
  subscriptionId: string,
) {
  const subscription = await services.stripe.subscriptions.retrieve(
    subscriptionId,
    { expand: ["latest_invoice.confirmation_secret"] },
  );
  const invoice = subscription.latest_invoice;
  if (!invoice || typeof invoice === "string") return null;
  return invoice.confirmation_secret?.client_secret ?? null;
}

/** Refuse un prix qui ne correspond plus a l'offre annoncee dans l'application. */
async function assertPrice(services: Services, plan: PaidPlan) {
  const price = await services.stripe.prices.retrieve(
    services.config.prices[plan],
  );
  if (
    !price.active ||
    price.currency !== "eur" ||
    price.unit_amount !== PLANS[plan].cents ||
    price.recurring?.interval !== "month" ||
    price.recurring.interval_count !== 1
  )
    throw new BillingError("BILLING_PRICE_MISMATCH");
}

async function ensureCustomer(
  services: Services,
  user: { id: string; email?: string },
  owner: string,
) {
  const { db, stripe } = services;
  const { data: row, error } = await db
    .from("subscriptions")
    .select("stripe_customer_id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) throw new BillingError("BILLING_UNAVAILABLE");
  const existing = row?.stripe_customer_id as string | undefined;
  if (existing) return existing;
  await renewLock(services, user.id, owner);
  const created = await stripe.customers.create(
    {
      metadata: { user_id: user.id },
      ...(user.email ? { email: user.email } : {}),
    },
    { idempotencyKey: `verlan-customer-${user.id}` },
  );
  const { error: saved } = await db
    .from("subscriptions")
    .insert({ user_id: user.id, stripe_customer_id: created.id });
  if (saved) throw new BillingError("BILLING_UNAVAILABLE");
  return created.id;
}

/**
 * Paiement dans l'application : l'abonnement naît `incomplete` et n'accorde
 * aucun droit tant que la confirmation n'a pas reussi et que le webhook n'a
 * pas resynchronise l'etat depuis Stripe.
 */
export async function createSubscriptionIntent(
  services: Services,
  user: { id: string; email?: string },
  plan: PaidPlan,
) {
  return withBillingLock(services, user.id, async (owner) => {
    const { stripe, config } = services;
    const customer = await ensureCustomer(services, user, owner);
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
    const pending = live[0];
    if (pending && pending.status !== "incomplete")
      throw new BillingError("ALREADY_SUBSCRIBED", 409);
    await assertPrice(services, plan);
    if (pending) {
      // Une tentative abandonnee est reutilisee si elle porte deja la bonne offre.
      const sameOffer =
        pending.items.data.length === 1 &&
        pending.items.data[0]?.price.id === config.prices[plan] &&
        pending.items.data[0]?.quantity === 1;
      if (sameOffer) {
        const secret = await readConfirmationSecret(services, pending.id);
        if (secret) return { clientSecret: secret, plan };
      }
      await renewLock(services, user.id, owner);
      await stripe.subscriptions.cancel(pending.id);
    }
    await renewLock(services, user.id, owner);
    const subscription = await stripe.subscriptions.create(
      {
        customer,
        items: [{ price: config.prices[plan], quantity: 1 }],
        payment_behavior: "default_incomplete",
        payment_settings: { save_default_payment_method: "on_subscription" },
        collection_method: "charge_automatically",
        metadata: { plan, user_id: user.id },
        expand: ["latest_invoice.confirmation_secret"],
      },
      { idempotencyKey: `verlan-sub-${user.id}-${owner}` },
    );
    const invoice = subscription.latest_invoice;
    const secret =
      invoice && typeof invoice !== "string"
        ? invoice.confirmation_secret?.client_secret
        : null;
    if (!secret) throw new BillingError("BILLING_UNAVAILABLE");
    return { clientSecret: secret, plan };
  });
}

/** Resiliation en fin de periode, ou reprise d'un abonnement deja resilie. */
export async function setCancellation(
  services: Services,
  userId: string,
  cancel: boolean,
) {
  return withBillingLock(services, userId, async (owner) => {
    const { db, stripe } = services;
    const { data, error } = await db
      .from("subscriptions")
      .select("stripe_customer_id, stripe_subscription_id")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new BillingError("BILLING_UNAVAILABLE");
    if (!data?.stripe_subscription_id)
      throw new BillingError("NO_SUBSCRIPTION", 409);
    await renewLock(services, userId, owner);
    await stripe.subscriptions.update(data.stripe_subscription_id as string, {
      cancel_at_period_end: cancel,
    });
    await synchronizeCustomer(
      services,
      userId,
      data.stripe_customer_id as string,
      owner,
    );
  });
}

export type InvoiceRow = {
  id: string;
  number: string | null;
  created: number;
  amount: number;
  currency: string;
  status: string | null;
  pdf: string | null;
};

/** Lecture seule : aucune ecriture, donc aucun verrou de facturation. */
export async function listInvoices(
  services: Services,
  customer: string,
): Promise<InvoiceRow[]> {
  const list = await services.stripe.invoices.list({ customer, limit: 12 });
  return list.data.map((invoice) => ({
    id: invoice.id ?? "",
    number: invoice.number ?? null,
    created: invoice.created,
    amount: invoice.amount_paid,
    currency: invoice.currency,
    status: invoice.status ?? null,
    pdf: invoice.invoice_pdf ?? null,
  }));
}

/** Enregistre une nouvelle carte sans quitter l'application. */
export async function createSetupIntent(
  services: Services,
  customer: string,
): Promise<string> {
  const intent = await services.stripe.setupIntents.create({
    customer,
    usage: "off_session",
    automatic_payment_methods: { enabled: true },
  });
  if (!intent.client_secret) throw new BillingError("BILLING_UNAVAILABLE");
  return intent.client_secret;
}

/** Definit la carte validee comme moyen de paiement par defaut du compte. */
export async function applyPaymentMethod(
  services: Services,
  userId: string,
  source: { setupIntentId: string } | { paymentIntentId: string },
) {
  return withBillingLock(services, userId, async (owner) => {
    const { db, stripe } = services;
    const { data, error } = await db
      .from("subscriptions")
      .select("stripe_customer_id, stripe_subscription_id")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new BillingError("BILLING_UNAVAILABLE");
    const customer = data?.stripe_customer_id as string | undefined;
    if (!customer) throw new BillingError("NO_SUBSCRIPTION", 409);
    // Carte saisie seule (SetupIntent) ou carte du paiement d'abonnement.
    const intent =
      "setupIntentId" in source
        ? await stripe.setupIntents.retrieve(source.setupIntentId)
        : await stripe.paymentIntents.retrieve(source.paymentIntentId);
    const intentCustomer =
      typeof intent.customer === "string"
        ? intent.customer
        : intent.customer?.id;
    // Le client transmet un identifiant : il doit appartenir a ce compte.
    if (intentCustomer !== customer || intent.status !== "succeeded")
      throw new BillingError("PAYMENT_METHOD_INVALID", 400);
    const method =
      typeof intent.payment_method === "string"
        ? intent.payment_method
        : intent.payment_method?.id;
    if (!method) throw new BillingError("PAYMENT_METHOD_INVALID", 400);
    await renewLock(services, userId, owner);
    await stripe.customers.update(customer, {
      invoice_settings: { default_payment_method: method },
    });
    if (data?.stripe_subscription_id)
      await stripe.subscriptions.update(data.stripe_subscription_id as string, {
        default_payment_method: method,
      });
  });
}

export type CardSummary = {
  brand: string;
  last4: string;
  expMonth: number;
  expYear: number;
} | null;

export async function readDefaultCard(
  services: Services,
  customer: string,
): Promise<CardSummary> {
  const record = await services.stripe.customers.retrieve(customer, {
    expand: ["invoice_settings.default_payment_method"],
  });
  if (record.deleted) return null;
  const method = record.invoice_settings?.default_payment_method;
  if (!method || typeof method === "string") return null;
  const card = method.card;
  if (!card) return null;
  return {
    brand: card.brand,
    last4: card.last4,
    expMonth: card.exp_month,
    expYear: card.exp_year,
  };
}
