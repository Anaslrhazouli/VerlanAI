import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { billingServices, BillingError } from "@/lib/billing/service";
import { applyPaymentMethod, createSetupIntent } from "@/lib/billing/subscribe";

export const runtime = "nodejs";

async function authenticate(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin)
    return { failure: Response.json({ error: "FORBIDDEN" }, { status: 403 }) };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user)
    return {
      failure: Response.json({ error: "AUTH_REQUIRED" }, { status: 401 }),
    };
  return { user };
}

function failed(error: unknown) {
  return Response.json(
    { error: error instanceof BillingError ? error.code : "BILLING_UNAVAILABLE" },
    { status: error instanceof BillingError ? error.status : 502 },
  );
}

/** Ouvre la saisie d'une nouvelle carte. */
export async function POST(request: Request) {
  const auth = await authenticate(request);
  if (auth.failure) return auth.failure;
  try {
    const services = billingServices();
    const { data, error } = await services.db
      .from("subscriptions")
      .select("stripe_customer_id")
      .eq("user_id", auth.user.id)
      .maybeSingle();
    if (error) throw new BillingError("BILLING_UNAVAILABLE");
    if (!data) throw new BillingError("NO_SUBSCRIPTION", 409);
    const clientSecret = await createSetupIntent(
      services,
      data.stripe_customer_id as string,
    );
    return Response.json({ clientSecret });
  } catch (error) {
    return failed(error);
  }
}

/** Applique la carte une fois validee par Stripe. */
export async function PUT(request: Request) {
  const auth = await authenticate(request);
  if (auth.failure) return auth.failure;
  // Carte saisie seule, ou carte issue du paiement d'un abonnement.
  const input = z
    .union([
      z.object({ setupIntentId: z.string().min(1).max(200) }).strict(),
      z.object({ paymentIntentId: z.string().min(1).max(200) }).strict(),
    ])
    .safeParse(await request.json().catch(() => null));
  if (!input.success)
    return Response.json({ error: "INVALID_INPUT" }, { status: 400 });
  try {
    await applyPaymentMethod(billingServices(), auth.user.id, input.data);
    return Response.json({ ok: true });
  } catch (error) {
    return failed(error);
  }
}
