import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { readProfile } from "@/lib/supabase/profile";
import type { Subscription } from "@/lib/billing/plans";

export const getAccount = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const profile = await readProfile(user.id);
  return { user, profile, supabase };
});

export async function readSubscription(
  userId: string,
): Promise<Subscription | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("subscriptions")
    .select(
      "user_id, stripe_customer_id, stripe_subscription_id, status, paid_plan, current_period_end, cancel_at_period_end",
    )
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error("SUBSCRIPTION_UNAVAILABLE");
  return data as Subscription | null;
}
