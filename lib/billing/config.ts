import { getSupabaseSecretKey } from "@/lib/supabase/secret";

export function billingConfig() {
  const key = process.env.STRIPE_SECRET_KEY;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const basic = process.env.STRIPE_PRICE_BASIC;
  const pro = process.env.STRIPE_PRICE_PRO;
  const site = process.env.APP_URL;
  const adminKey = getSupabaseSecretKey();
  if (
    !key ||
    !webhookSecret ||
    !basic ||
    !pro ||
    basic === pro ||
    !site ||
    !adminKey
  )
    return null;
  try {
    const url = new URL(site);
    if (
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      url.pathname !== "/"
    )
      return null;
    if (
      url.protocol !== "https:" &&
      !(
        url.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(url.hostname) &&
        process.env.NODE_ENV !== "production"
      )
    )
      return null;
    return { key, webhookSecret, prices: { basic, pro }, origin: url.origin };
  } catch {
    return null;
  }
}

/** Cle publique Stripe : necessaire au formulaire de paiement integre. */
export function stripePublishableKey() {
  const key = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
  return key && key.startsWith("pk_") ? key : null;
}
