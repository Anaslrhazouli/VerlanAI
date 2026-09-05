import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { profileComplete, type Profile } from "@/lib/profile";
import { billingServices, BillingError } from "@/lib/billing/service";
import { createSubscriptionIntent } from "@/lib/billing/subscribe";

export const runtime = "nodejs";
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin)
    return Response.json({ error: "FORBIDDEN" }, { status: 403 });
  const input = z
    .object({ plan: z.enum(["basic", "pro"]) })
    .strict()
    .safeParse(await request.json().catch(() => null));
  if (!input.success)
    return Response.json({ error: "INVALID_PLAN" }, { status: 400 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "AUTH_REQUIRED" }, { status: 401 });
  try {
    const services = billingServices();
    const { data: profile, error } = await supabase
      .from("profiles")
      .select("id, full_name, avatar_path")
      .eq("id", user.id)
      .maybeSingle();
    if (error) throw new BillingError("BILLING_UNAVAILABLE");
    if (!profileComplete(profile as Profile | null))
      return Response.json({ error: "PROFILE_REQUIRED" }, { status: 409 });
    const { clientSecret } = await createSubscriptionIntent(
      services,
      user,
      input.data.plan,
    );
    return Response.json({ clientSecret });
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
