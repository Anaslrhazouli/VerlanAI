import type Stripe from "stripe";
import {
  billingServices,
  synchronizeCustomer,
  withBillingLock,
} from "@/lib/billing/service";

export const runtime = "nodejs";
const EVENTS = new Set([
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "invoice.paid",
  "invoice.payment_failed",
]);

export async function POST(request: Request) {
  let services;
  try {
    services = billingServices();
  } catch {
    return Response.json({ error: "BILLING_NOT_CONFIGURED" }, { status: 503 });
  }
  let event: Stripe.Event;
  try {
    event = services.stripe.webhooks.constructEvent(
      await request.text(),
      request.headers.get("stripe-signature") ?? "",
      services.config.webhookSecret,
    );
  } catch {
    return Response.json({ error: "INVALID_SIGNATURE" }, { status: 400 });
  }
  if (!EVENTS.has(event.type)) return Response.json({ received: true });
  // Aucun id utilisateur fourni par le client : rapprochement via le Customer enregistré côté serveur.
  const object = event.data.object as {
    customer?: string | { id: string } | null;
  };
  const customer =
    typeof object.customer === "string" ? object.customer : object.customer?.id;
  if (!customer) return Response.json({ received: true });
  try {
    const { data, error } = await services.db
      .from("subscriptions")
      .select("user_id")
      .eq("stripe_customer_id", customer)
      .maybeSingle();
    if (error) throw new Error("DATABASE_UNAVAILABLE");
    if (!data) return Response.json({ received: true });
    await withBillingLock(services, data.user_id, (owner) =>
      synchronizeCustomer(services, data.user_id, customer, owner),
    );
    return Response.json({ received: true });
  } catch {
    // 503 demande à Stripe de réessayer ; on ne marque jamais un événement perdu comme traité.
    return Response.json({ error: "BILLING_SYNC_FAILED" }, { status: 503 });
  }
}
