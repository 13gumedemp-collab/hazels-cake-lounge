import { formatRand, lineTotal, pdfSafe, prettyInvoiceDate, type InvoiceInput, type InvoiceTotals } from "@/lib/invoices";
import type { InvoiceSeller } from "@/lib/invoicePdf";

// The invoice as the customer will receive it. It uses the same amounts, dates
// and wording as the PDF, and folds neatly on a phone instead of shrinking.
export default function InvoicePreview({ seller, value, totals, vatRate, number, status }: {
  seller: InvoiceSeller; value: InvoiceInput; totals: InvoiceTotals; vatRate: number;
  number?: string; status?: "issued" | "void"; // a saved invoice
}) {
  const rows: [string, string, boolean][] = [["Subtotal", formatRand(totals.subtotal_cents), false]];
  if (totals.discount_cents) rows.push(["Discount", formatRand(-totals.discount_cents), false]);
  if (vatRate) rows.push([`VAT (${vatRate}%)`, formatRand(totals.vat_cents), false]);
  rows.push(["Total", formatRand(totals.total_cents), true]);
  if (totals.amount_paid_cents) rows.push(["Paid", formatRand(-totals.amount_paid_cents), false]);
  rows.push(["Balance due", formatRand(totals.balance_cents), true]);

  return (
    <article className="inv-paper" aria-label="Invoice preview">
      <header className="inv-paper__head">
        <div className="inv-paper__brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/invoice-logo.png" alt="Hazel's Cake Lounge logo" width={84} height={84} />
          <div>
            <p className="inv-paper__name">{pdfSafe(seller.business_name)}</p>
            {[seller.business_phone, seller.business_email, seller.vat_number && `VAT no. ${seller.vat_number}`].filter(Boolean).map((line) => <p key={line} className="inv-paper__soft">{pdfSafe(line)}</p>)}
          </div>
        </div>
        <div className="inv-paper__kind">
          <p>{seller.vat_number ? "TAX INVOICE" : "INVOICE"}</p>
          {number ? <p>{number}</p> : <p className="inv-paper__soft">Number is added when you save</p>}
          {status === "void" && <p className="inv-paper__void">Void</p>}
        </div>
      </header>
      <div className="inv-paper__who">
        <div>
          <p className="inv-paper__label">Billed to</p>
          <p>{pdfSafe(value.bill_to_name)}</p>
          {[value.bill_to_email, value.bill_to_phone, value.bill_to_address].filter(Boolean).map((line) => <p key={line} className="inv-paper__soft">{pdfSafe(line)}</p>)}
        </div>
        <dl>
          <div><dt className="inv-paper__label">Invoice date</dt><dd>{prettyInvoiceDate(value.issue_date)}</dd></div>
          {value.due_date && <div><dt className="inv-paper__label">Payment due</dt><dd>{prettyInvoiceDate(value.due_date)}</dd></div>}
        </dl>
      </div>
      <table className="inv-paper__items">
        <thead><tr><th scope="col">Item</th><th scope="col">Qty</th><th scope="col">Price</th><th scope="col">Amount</th></tr></thead>
        <tbody>
          {value.items.map((item, index) => (
            <tr key={index}>
              <td className="inv-paper__desc">{pdfSafe(item.description)}</td>
              <td data-label="Qty">{item.quantity}</td>
              <td data-label="Price">{formatRand(item.unit_price_cents)}</td>
              <td data-label="Amount">{formatRand(lineTotal(item))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="inv-paper__totals" aria-label="Preview totals">
        {rows.map(([name, amount, strong]) => <div key={name} className={strong ? "is-strong" : ""}><dt>{name}</dt><dd>{amount}</dd></div>)}
      </dl>
      {value.notes && <section><p className="inv-paper__label">Note</p><p className="inv-paper__text">{pdfSafe(value.notes)}</p></section>}
      {seller.payment_details && <section><p className="inv-paper__label">How to pay</p><p className="inv-paper__text">{pdfSafe(seller.payment_details)}{"\n"}Reference: the invoice number</p></section>}
    </article>
  );
}
