import { createClient } from "@/lib/supabase/server";
import { billingServices, BillingError } from "@/lib/billing/service";

export const runtime = "nodejs";
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin)
    return Response.json({ error: "FORBIDDEN" }, { status: 403 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "AUTH_REQUIRED" }, { status: 401 });
  try {
    const { stripe, db, config } = billingServices();
    const { data, error } = await db
      .from("subscriptions")
      .select("stripe_customer_id")
      .eq("user_id", user.id)
      .maybeSingle();
    if (error) throw new BillingError("BILLING_UNAVAILABLE");
    if (!data) throw new BillingError("NO_SUBSCRIPTION", 409);
    const session = await stripe.billingPortal.sessions.create({
      customer: data.stripe_customer_id,
      return_url: `${config.origin}/account/billing`,
    });
    return Response.json({ url: session.url });
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof BillingError ? error.code : "BILLING_UNAVAILABLE",
      },
      { status: error instanceof BillingError ? error.status : 502 },
    );
  }
}
