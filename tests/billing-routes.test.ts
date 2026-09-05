import { afterEach, beforeEach, expect, it, vi } from "vitest";
import Stripe from "stripe";

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  profile: vi.fn(),
  read: vi.fn(),
  insert: vi.fn(),
  rpc: vi.fn(),
  release: vi.fn(),
  filter: vi.fn(),
  customer: vi.fn(),
  subscriptions: vi.fn(),
  price: vi.fn(),
  sessions: vi.fn(),
  checkout: vi.fn(),
  expire: vi.fn(),
  portal: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: mocks.getUser },
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: mocks.profile }) }),
    }),
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    rpc: mocks.rpc,
    from: () => ({
      select: () => ({
        eq: (column: string, value: string) => {
          mocks.filter(column, value);
          return { maybeSingle: mocks.read };
        },
      }),
      insert: mocks.insert,
      delete: () => ({ eq: () => ({ eq: mocks.release }) }),
    }),
  }),
}));
// Seules les opérations réseau sont remplacées ; la vérification des signatures
// utilise le vrai SDK Stripe, et les handlers/services sont exécutés entièrement.
vi.mock("stripe", async (importOriginal) => {
  const { default: ActualStripe } =
    await importOriginal<typeof import("stripe")>();
  return {
    default: class extends ActualStripe {
      constructor(...args: ConstructorParameters<typeof ActualStripe>) {
        super(...args);
        this.customers.create = mocks.customer;
        this.subscriptions.list = mocks.subscriptions;
        this.prices.retrieve = mocks.price;
        this.checkout.sessions.list = mocks.sessions;
        this.checkout.sessions.create = mocks.checkout;
        this.checkout.sessions.expire = mocks.expire;
        this.billingPortal.sessions.create = mocks.portal;
      }
    },
  };
});

import { POST as checkout } from "@/app/api/billing/checkout/route";
import { POST as portal } from "@/app/api/billing/portal/route";
import { POST as webhook } from "@/app/api/billing/webhook/route";

const origin = "http://localhost:3005";
const user = { id: "user-1", email: "test@example.test" };
const future = Math.floor(Date.now() / 1000) + 86400;
function subscription(status = "active", price = "price_basic") {
  return {
    id: "sub_1",
    created: 1,
    status,
    cancel_at_period_end: false,
    items: {
      data: [{ quantity: 1, price: { id: price }, current_period_end: future }],
    },
  };
}
function post(path: string, body: unknown = { plan: "basic" }, from = origin) {
  return new Request(`${origin}/api/billing/${path}`, {
    method: "POST",
    body: JSON.stringify(body),
    headers: { origin: from, "content-type": "application/json" },
  });
}
function signedEvent(
  type = "customer.subscription.updated",
  data = { customer: "cus_1", status: "active" },
) {
  const payload = JSON.stringify({ id: "evt_1", type, data: { object: data } });
  const signature = new Stripe(
    "sk_test_fixture",
  ).webhooks.generateTestHeaderString({ payload, secret: "whsec_fixture" });
  return new Request(`${origin}/api/billing/webhook`, {
    method: "POST",
    body: payload,
    headers: { "stripe-signature": signature },
  });
}
beforeEach(() => {
  vi.resetAllMocks();
  for (const [key, value] of Object.entries({
    NODE_ENV: "test",
    STRIPE_SECRET_KEY: "sk_test_fixture",
    STRIPE_WEBHOOK_SECRET: "whsec_fixture",
    STRIPE_PRICE_BASIC: "price_basic",
    STRIPE_PRICE_PRO: "price_pro",
    APP_URL: origin,
    SUPABASE_SERVICE_ROLE_KEY: "fixture_server_only",
  }))
    vi.stubEnv(key, value);
  mocks.getUser.mockResolvedValue({ data: { user } });
  mocks.profile.mockResolvedValue({
    data: {
      id: user.id,
      full_name: "Léa Martin",
      avatar_path: `${user.id}/avatar.jpg`,
    },
  });
  mocks.read.mockResolvedValue({
    data: { stripe_customer_id: "cus_1", user_id: user.id },
  });
  mocks.rpc.mockImplementation(async (name: string) => ({
    data: name.endsWith("billing_lock") ? true : null,
    error: null,
  }));
  mocks.release.mockResolvedValue({ error: null });
  mocks.insert.mockResolvedValue({ error: null });
  mocks.customer.mockResolvedValue({ id: "cus_1" });
  mocks.subscriptions.mockResolvedValue({ data: [], has_more: false });
  mocks.price.mockResolvedValue({
    active: true,
    currency: "eur",
    unit_amount: 200,
    recurring: { interval: "month", interval_count: 1 },
  });
  mocks.sessions.mockResolvedValue({ data: [], has_more: false });
  mocks.checkout.mockResolvedValue({
    url: "https://checkout.stripe.com/c/pay/fixture",
  });
  mocks.expire.mockResolvedValue({ status: "expired" });
  mocks.portal.mockResolvedValue({
    url: "https://billing.stripe.com/p/session/fixture",
  });
});
afterEach(() => vi.unstubAllEnvs());

it("refuse les requêtes sans session, les autres origines et les montants imposés par le client", async () => {
  expect(
    (await checkout(post("checkout", { plan: "pro", price: 1 }))).status,
  ).toBe(400);
  expect(
    (await checkout(post("checkout", { plan: "basic" }, "https://intrus.test")))
      .status,
  ).toBe(403);
  mocks.getUser.mockResolvedValue({ data: { user: null } });
  expect((await checkout(post("checkout"))).status).toBe(401);
  expect((await portal(post("portal"))).status).toBe(401);
  expect(mocks.checkout).not.toHaveBeenCalled();
  expect(mocks.portal).not.toHaveBeenCalled();
});
it("reste fermé sans configuration Stripe et exige le profil complet", async () => {
  vi.stubEnv("STRIPE_SECRET_KEY", "");
  expect((await checkout(post("checkout"))).status).toBe(503);
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_fixture");
  mocks.profile.mockResolvedValue({
    data: { id: user.id, full_name: "Léa Martin", avatar_path: null },
  });
  expect((await checkout(post("checkout"))).status).toBe(409);
  expect(mocks.customer).not.toHaveBeenCalled();
});
it("crée un Checkout avec le prix serveur, sans accorder de quota payant", async () => {
  mocks.read.mockResolvedValue({ data: null });
  const response = await checkout(post("checkout"));
  expect(response.status).toBe(200);
  expect(mocks.checkout).toHaveBeenCalledWith(
    expect.objectContaining({
      customer: "cus_1",
      line_items: [{ price: "price_basic", quantity: 1 }],
      success_url: `${origin}/account/billing?checkout=success`,
    }),
    expect.objectContaining({ idempotencyKey: expect.any(String) }),
  );
  expect(mocks.rpc).toHaveBeenCalledWith(
    "sync_subscription",
    expect.objectContaining({ p_plan: "free", p_status: "none" }),
  );
  expect(mocks.insert).toHaveBeenCalledWith({
    user_id: user.id,
    stripe_customer_id: "cus_1",
  });
  expect(mocks.release).toHaveBeenCalled();
});
it("réutilise un paiement ouvert et empêche deux opérations concurrentes", async () => {
  mocks.sessions.mockResolvedValue({
    data: [
      {
        id: "cs_open",
        mode: "subscription",
        metadata: { plan: "basic" },
        url: "https://checkout.stripe.com/c/pay/existing",
      },
    ],
  });
  expect(await (await checkout(post("checkout"))).json()).toEqual({
    url: "https://checkout.stripe.com/c/pay/existing",
  });
  expect(mocks.checkout).not.toHaveBeenCalled();
  mocks.rpc.mockResolvedValue({ data: false });
  expect((await checkout(post("checkout"))).status).toBe(503);
  expect(mocks.checkout).not.toHaveBeenCalled();
});
it("expire l'ancien Checkout quand l'utilisateur choisit une autre offre", async () => {
  mocks.sessions.mockResolvedValue({
    data: [
      {
        id: "cs_pro",
        mode: "subscription",
        metadata: { plan: "pro" },
        url: "https://checkout.stripe.com/c/pay/old",
      },
    ],
  });
  expect((await checkout(post("checkout"))).status).toBe(200);
  expect(mocks.expire).toHaveBeenCalledWith("cs_pro");
});
it("n'ouvre aucun paiement si le bail serveur expire pendant les appels Stripe", async () => {
  mocks.rpc.mockImplementation(async (name: string) => ({
    data: name === "acquire_billing_lock",
    error: null,
  }));
  expect((await checkout(post("checkout"))).status).toBe(503);
  expect(mocks.checkout).not.toHaveBeenCalled();
});
it("interdit une deuxième souscription et détecte un prix Stripe mal configuré", async () => {
  mocks.subscriptions.mockResolvedValueOnce({
    data: [subscription()],
    has_more: false,
  });
  expect((await checkout(post("checkout"))).status).toBe(409);
  mocks.price.mockResolvedValueOnce({
    active: true,
    currency: "eur",
    unit_amount: 999,
    recurring: { interval: "month", interval_count: 1 },
  });
  expect((await checkout(post("checkout"))).status).toBe(503);
  expect(mocks.checkout).not.toHaveBeenCalled();
});
it("ouvre uniquement le portail du compte connecté, avec une URL de retour fixe", async () => {
  expect(
    (
      await portal(
        post("portal", {
          customer: "cus_someone_else",
          return_url: "https://intrus.test",
        }),
      )
    ).status,
  ).toBe(200);
  expect(mocks.filter).toHaveBeenCalledWith("user_id", user.id);
  expect(mocks.portal).toHaveBeenCalledWith({
    customer: "cus_1",
    return_url: `${origin}/account/billing`,
  });
});
it("refuse un webhook dont la signature est falsifiée", async () => {
  const request = signedEvent();
  const modified = new Request(request.url, {
    method: "POST",
    headers: request.headers,
    body: (await request.text()).replace("cus_1", "cus_hacked"),
  });
  expect((await webhook(modified)).status).toBe(400);
  expect(mocks.rpc).not.toHaveBeenCalled();
});
it("relit l'état actuel de Stripe pour les événements retardés et les doublons", async () => {
  mocks.subscriptions.mockResolvedValue({
    data: [subscription("canceled")],
    has_more: false,
  });
  expect((await webhook(signedEvent())).status).toBe(200);
  expect((await webhook(signedEvent())).status).toBe(200);
  const syncs = mocks.rpc.mock.calls.filter(
    ([name]) => name === "sync_subscription",
  );
  expect(syncs).toHaveLength(2);
  for (const [, value] of syncs)
    expect(value).toMatchObject({
      p_user_id: user.id,
      p_plan: "free",
      p_status: "canceled",
    });
});
it("active le plan payé confirmé et retire les droits en cas de facture impayée", async () => {
  mocks.subscriptions.mockResolvedValueOnce({
    data: [subscription("active", "price_pro")],
    has_more: false,
  });
  expect((await webhook(signedEvent("invoice.paid"))).status).toBe(200);
  expect(mocks.rpc).toHaveBeenCalledWith(
    "sync_subscription",
    expect.objectContaining({ p_plan: "pro" }),
  );
  mocks.subscriptions.mockResolvedValueOnce({
    data: [subscription("past_due")],
    has_more: false,
  });
  expect((await webhook(signedEvent("invoice.payment_failed"))).status).toBe(
    200,
  );
  expect(mocks.rpc).toHaveBeenCalledWith(
    "sync_subscription",
    expect.objectContaining({ p_plan: "free", p_status: "past_due" }),
  );
});
it("demande une nouvelle livraison Stripe quand la synchronisation échoue", async () => {
  mocks.subscriptions.mockRejectedValueOnce(new Error("network"));
  expect((await webhook(signedEvent())).status).toBe(503);
  expect(mocks.release).toHaveBeenCalled();
  mocks.read.mockResolvedValue({ data: null });
  expect((await webhook(signedEvent())).status).toBe(200);
});
