import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  profile: vi.fn(),
  read: vi.fn(),
  insert: vi.fn(),
  rpc: vi.fn(),
  release: vi.fn(),
  customer: vi.fn(),
  customerUpdate: vi.fn(),
  subList: vi.fn(),
  subCreate: vi.fn(),
  subRetrieve: vi.fn(),
  subUpdate: vi.fn(),
  subCancel: vi.fn(),
  price: vi.fn(),
  setupCreate: vi.fn(),
  setupRetrieve: vi.fn(),
  piRetrieve: vi.fn(),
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
      select: () => ({ eq: () => ({ maybeSingle: mocks.read }) }),
      insert: mocks.insert,
      delete: () => ({ eq: () => ({ eq: mocks.release }) }),
    }),
  }),
}));
// Seul le reseau Stripe est remplace : services et handlers s'executent en entier.
vi.mock("stripe", async (importOriginal) => {
  const { default: ActualStripe } =
    await importOriginal<typeof import("stripe")>();
  return {
    default: class extends ActualStripe {
      constructor(...args: ConstructorParameters<typeof ActualStripe>) {
        super(...args);
        this.customers.create = mocks.customer;
        this.customers.update = mocks.customerUpdate;
        this.subscriptions.list = mocks.subList;
        this.subscriptions.create = mocks.subCreate;
        this.subscriptions.retrieve = mocks.subRetrieve;
        this.subscriptions.update = mocks.subUpdate;
        this.subscriptions.cancel = mocks.subCancel;
        this.prices.retrieve = mocks.price;
        this.setupIntents.create = mocks.setupCreate;
        this.setupIntents.retrieve = mocks.setupRetrieve;
        this.paymentIntents.retrieve = mocks.piRetrieve;
      }
    },
  };
});

import { POST as subscribe } from "@/app/api/billing/subscribe/route";
import { POST as cancel } from "@/app/api/billing/cancel/route";
import {
  POST as createCard,
  PUT as applyCard,
} from "@/app/api/billing/payment-method/route";

const origin = "http://localhost:3000";
const user = { id: "user-1", email: "test@example.test" };
const future = Math.floor(Date.now() / 1000) + 86400;

function pending(status = "incomplete", price = "price_basic") {
  return {
    id: "sub_pending",
    created: 1,
    status,
    cancel_at_period_end: false,
    items: {
      data: [{ quantity: 1, price: { id: price }, current_period_end: future }],
    },
  };
}
function request(path: string, body: unknown, from = origin, method = "POST") {
  return new Request(`${origin}/api/billing/${path}`, {
    method,
    body: JSON.stringify(body),
    headers: { origin: from, "content-type": "application/json" },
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
      full_name: "Lea Martin",
      avatar_path: `${user.id}/avatar.jpg`,
    },
  });
  mocks.read.mockResolvedValue({
    data: {
      stripe_customer_id: "cus_1",
      stripe_subscription_id: "sub_1",
      user_id: user.id,
    },
  });
  mocks.rpc.mockImplementation(async (name: string) => ({
    data: name.endsWith("billing_lock") ? true : null,
    error: null,
  }));
  mocks.release.mockResolvedValue({ error: null });
  mocks.insert.mockResolvedValue({ error: null });
  mocks.customer.mockResolvedValue({ id: "cus_1" });
  mocks.customerUpdate.mockResolvedValue({ id: "cus_1" });
  mocks.subList.mockResolvedValue({ data: [], has_more: false });
  mocks.subCreate.mockResolvedValue({
    id: "sub_new",
    latest_invoice: { confirmation_secret: { client_secret: "pi_secret_1" } },
  });
  mocks.subRetrieve.mockResolvedValue({
    id: "sub_pending",
    latest_invoice: { confirmation_secret: { client_secret: "pi_secret_old" } },
  });
  mocks.subUpdate.mockResolvedValue({ id: "sub_1" });
  mocks.subCancel.mockResolvedValue({ id: "sub_pending", status: "canceled" });
  mocks.price.mockResolvedValue({
    active: true,
    currency: "eur",
    unit_amount: 200,
    recurring: { interval: "month", interval_count: 1 },
  });
  mocks.setupCreate.mockResolvedValue({ client_secret: "seti_secret_1" });
  mocks.setupRetrieve.mockResolvedValue({
    id: "seti_1",
    customer: "cus_1",
    status: "succeeded",
    payment_method: "pm_1",
  });
  mocks.piRetrieve.mockResolvedValue({
    id: "pi_1",
    customer: "cus_1",
    status: "succeeded",
    payment_method: "pm_9",
  });
});
afterEach(() => vi.unstubAllEnvs());

it("ferme /subscribe aux origines etrangeres, aux sessions absentes et aux offres inventees", async () => {
  expect(
    (await subscribe(request("subscribe", { plan: "basic" }, "https://intrus.test")))
      .status,
  ).toBe(403);
  expect(
    (await subscribe(request("subscribe", { plan: "gratuit" }))).status,
  ).toBe(400);
  expect(
    (await subscribe(request("subscribe", { plan: "basic", price: 1 }))).status,
  ).toBe(400);
  mocks.getUser.mockResolvedValue({ data: { user: null } });
  expect((await subscribe(request("subscribe", { plan: "basic" }))).status).toBe(
    401,
  );
  expect(mocks.subCreate).not.toHaveBeenCalled();
});

it("exige un profil complet et une configuration Stripe avant toute ecriture", async () => {
  vi.stubEnv("STRIPE_SECRET_KEY", "");
  expect((await subscribe(request("subscribe", { plan: "basic" }))).status).toBe(
    503,
  );
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_fixture");
  mocks.profile.mockResolvedValue({
    data: { id: user.id, full_name: "Lea Martin", avatar_path: null },
  });
  expect((await subscribe(request("subscribe", { plan: "basic" }))).status).toBe(
    409,
  );
  expect(mocks.subCreate).not.toHaveBeenCalled();
});

it("cree un abonnement incomplet et renvoie le secret de la facture", async () => {
  const response = await subscribe(request("subscribe", { plan: "basic" }));
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ clientSecret: "pi_secret_1" });
  const params = mocks.subCreate.mock.calls[0][0];
  // Aucun droit tant que le paiement n'a pas abouti.
  expect(params.payment_behavior).toBe("default_incomplete");
  expect(params.items).toEqual([{ price: "price_basic", quantity: 1 }]);
  expect(params.expand).toContain("latest_invoice.confirmation_secret");
});

it("reprend une tentative abandonnee au lieu d'empiler les abonnements", async () => {
  mocks.subList.mockResolvedValue({ data: [pending()], has_more: false });
  const response = await subscribe(request("subscribe", { plan: "basic" }));
  expect(await response.json()).toEqual({ clientSecret: "pi_secret_old" });
  expect(mocks.subCreate).not.toHaveBeenCalled();
  expect(mocks.subCancel).not.toHaveBeenCalled();
});

it("annule la tentative en cours quand l'offre demandee change", async () => {
  mocks.subList.mockResolvedValue({
    data: [pending("incomplete", "price_pro")],
    has_more: false,
  });
  const response = await subscribe(request("subscribe", { plan: "basic" }));
  expect(response.status).toBe(200);
  expect(mocks.subCancel).toHaveBeenCalledWith("sub_pending");
  expect(mocks.subCreate).toHaveBeenCalled();
});

it("refuse une seconde souscription et un prix qui ne correspond plus", async () => {
  mocks.subList.mockResolvedValue({
    data: [pending("active")],
    has_more: false,
  });
  expect((await subscribe(request("subscribe", { plan: "basic" }))).status).toBe(
    409,
  );
  mocks.subList.mockResolvedValue({ data: [], has_more: false });
  mocks.price.mockResolvedValue({
    active: true,
    currency: "eur",
    unit_amount: 900,
    recurring: { interval: "month", interval_count: 1 },
  });
  const response = await subscribe(request("subscribe", { plan: "basic" }));
  expect(response.status).toBe(503);
  expect((await response.json()).error).toBe("BILLING_PRICE_MISMATCH");
  expect(mocks.subCreate).not.toHaveBeenCalled();
});

it("resilie en fin de periode et sait reprendre l'abonnement", async () => {
  expect((await cancel(request("cancel", { cancel: "oui" }))).status).toBe(400);
  expect(
    (await cancel(request("cancel", { cancel: true }, "https://intrus.test")))
      .status,
  ).toBe(403);
  expect((await cancel(request("cancel", { cancel: true }))).status).toBe(200);
  expect(mocks.subUpdate).toHaveBeenCalledWith("sub_1", {
    cancel_at_period_end: true,
  });
  await cancel(request("cancel", { cancel: false }));
  expect(mocks.subUpdate).toHaveBeenLastCalledWith("sub_1", {
    cancel_at_period_end: false,
  });
});

it("refuse la resiliation sans abonnement enregistre", async () => {
  mocks.read.mockResolvedValue({
    data: { stripe_customer_id: "cus_1", stripe_subscription_id: null },
  });
  const response = await cancel(request("cancel", { cancel: true }));
  expect(response.status).toBe(409);
  expect(mocks.subUpdate).not.toHaveBeenCalled();
});

it("ouvre la saisie d'une carte et l'applique au client", async () => {
  const created = await createCard(request("payment-method", {}));
  expect(await created.json()).toEqual({ clientSecret: "seti_secret_1" });
  const applied = await applyCard(
    request("payment-method", { setupIntentId: "seti_1" }, origin, "PUT"),
  );
  expect(applied.status).toBe(200);
  expect(mocks.customerUpdate).toHaveBeenCalledWith("cus_1", {
    invoice_settings: { default_payment_method: "pm_1" },
  });
});

it("rejette une carte qui appartient a un autre compte ou non validee", async () => {
  mocks.setupRetrieve.mockResolvedValue({
    id: "seti_2",
    customer: "cus_intrus",
    status: "succeeded",
    payment_method: "pm_2",
  });
  const stolen = await applyCard(
    request("payment-method", { setupIntentId: "seti_2" }, origin, "PUT"),
  );
  expect(stolen.status).toBe(400);
  mocks.setupRetrieve.mockResolvedValue({
    id: "seti_3",
    customer: "cus_1",
    status: "requires_payment_method",
    payment_method: "pm_3",
  });
  const unconfirmed = await applyCard(
    request("payment-method", { setupIntentId: "seti_3" }, origin, "PUT"),
  );
  expect(unconfirmed.status).toBe(400);
  expect(mocks.customerUpdate).not.toHaveBeenCalled();
});

// La case « enregistrer ma carte » envoie le PaymentIntent du paiement.
it("enregistre la carte du paiement comme carte par defaut", async () => {
  const response = await applyCard(
    request("payment-method", { paymentIntentId: "pi_1" }, origin, "PUT"),
  );
  expect(response.status).toBe(200);
  expect(mocks.customerUpdate).toHaveBeenCalledWith("cus_1", {
    invoice_settings: { default_payment_method: "pm_9" },
  });
});

it("refuse un PaymentIntent d'un autre compte et les corps mixtes", async () => {
  mocks.piRetrieve.mockResolvedValue({
    id: "pi_vol",
    customer: "cus_intrus",
    status: "succeeded",
    payment_method: "pm_vol",
  });
  expect(
    (
      await applyCard(
        request("payment-method", { paymentIntentId: "pi_vol" }, origin, "PUT"),
      )
    ).status,
  ).toBe(400);
  // Un corps qui melange les deux sources est rejete par le schema.
  expect(
    (
      await applyCard(
        request(
          "payment-method",
          { paymentIntentId: "pi_1", setupIntentId: "seti_1" },
          origin,
          "PUT",
        ),
      )
    ).status,
  ).toBe(400);
  expect(mocks.customerUpdate).not.toHaveBeenCalled();
});
