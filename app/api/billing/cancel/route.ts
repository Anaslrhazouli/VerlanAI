import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { billingServices, BillingError } from "@/lib/billing/service";
import { setCancellation } from "@/lib/billing/subscribe";

export const runtime = "nodejs";
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin)
    return Response.json({ error: "FORBIDDEN" }, { status: 403 });
  const input = z
    .object({ cancel: z.boolean() })
    .strict()
    .safeParse(await request.json().catch(() => null));
  if (!input.success)
    return Response.json({ error: "INVALID_INPUT" }, { status: 400 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "AUTH_REQUIRED" }, { status: 401 });
  try {
    await setCancellation(billingServices(), user.id, input.data.cancel);
    return Response.json({ ok: true });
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
