import type { Metadata } from "next";
import Link from "next/link";
import { getAccount, readSubscription } from "@/lib/account";
import { billingServices } from "@/lib/billing/service";
import { listInvoices, type InvoiceRow } from "@/lib/billing/subscribe";

export const metadata: Metadata = { title: "Mes factures — Verlan.ai" };

const STATUS: Record<string, string> = {
  paid: "Payee",
  open: "En attente",
  draft: "Brouillon",
  uncollectible: "Impayee",
  void: "Annulee",
};

function money(amount: number, currency: string) {
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: currency.toUpperCase(),
  }).format(amount / 100);
}

export default async function FacturesPage() {
  const { user } = await getAccount();
  const subscription = await readSubscription(user.id);

  let invoices: InvoiceRow[] = [];
  let failed = false;
  if (subscription?.stripe_customer_id) {
    try {
      invoices = await listInvoices(
        billingServices(),
        subscription.stripe_customer_id,
      );
    } catch {
      failed = true;
    }
  }

  return (
    <div className="max-w-3xl">
      <p className="font-mono text-[11px] tracking-[0.12em] text-brand">
        HISTORIQUE DE FACTURATION
      </p>
      <h1 className="mt-4 font-display text-5xl uppercase sm:text-6xl">
        Mes factures.
      </h1>

      {failed ? (
        <p role="alert" className="mt-8 border-l-2 border-error pl-4 text-sm">
          Les factures sont momentanement indisponibles. Reessaie plus tard.
        </p>
      ) : invoices.length === 0 ? (
        <p className="mt-8 border-l-2 border-line pl-4 text-sm text-muted">
          Aucune facture pour l’instant. Elles apparaitront ici apres ton
          premier paiement.
        </p>
      ) : (
        <div className="mt-8 overflow-x-auto border border-line bg-surface">
          <table className="w-full min-w-[520px] border-collapse text-sm">
            <caption className="sr-only">
              Liste de tes factures Verlan.ai
            </caption>
            <thead>
              <tr className="border-b border-line text-left font-mono text-[11px] tracking-[0.1em] text-muted">
                <th scope="col" className="px-5 py-4">
                  DATE
                </th>
                <th scope="col" className="px-5 py-4">
                  NUMERO
                </th>
                <th scope="col" className="px-5 py-4">
                  MONTANT
                </th>
                <th scope="col" className="px-5 py-4">
                  ETAT
                </th>
                <th scope="col" className="px-5 py-4">
                  PDF
                </th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((invoice) => (
                <tr key={invoice.id} className="border-b border-line last:border-0">
                  <td className="px-5 py-4">
                    {new Intl.DateTimeFormat("fr-FR", {
                      dateStyle: "long",
                      timeZone: "UTC",
                    }).format(new Date(invoice.created * 1000))}
                  </td>
                  <td className="px-5 py-4 font-mono text-[11px] text-muted">
                    {invoice.number ?? "—"}
                  </td>
                  <td className="px-5 py-4">
                    {money(invoice.amount, invoice.currency)}
                  </td>
                  <td className="px-5 py-4">
                    {invoice.status ? (STATUS[invoice.status] ?? invoice.status) : "—"}
                  </td>
                  <td className="px-5 py-4">
                    {invoice.pdf ? (
                      <a
                        href={invoice.pdf}
                        className="font-mono text-[11px] underline hover:text-brand"
                      >
                        TELECHARGER
                      </a>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Link
        href="/account/billing"
        className="mt-8 inline-flex min-h-11 items-center font-mono text-[11px] text-muted hover:text-brand"
      >
        ← MON ABONNEMENT
      </Link>
    </div>
  );
}
