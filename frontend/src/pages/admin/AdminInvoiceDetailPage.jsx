import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ExternalLink } from "lucide-react";

import {
  getAdminInvoice,
  getAdminInvoiceDocument,
} from "../../services/adminFinanceService";
import {
  BillingEmpty,
  BillingError,
  BillingHeader,
  BillingLoading,
  BillingNotice,
  InvoiceStatusBadge,
  PaymentStatusBadge,
  RefundStatusBadge,
} from "./AdminFinanceComponents";
import {
  getApiError,
  formatDate,
  formatDateTime,
  formatMoney,
  personName,
} from "../staff/billing/billingUtils";
import "../staff/StaffPages.css";
import "../staff/billing/BillingPages.css";
import "./AdminFinancePages.css";

const sourceLabel = (sourceType) =>
  ({
    consultation: "Consultation",
    lab_test: "Laboratory test",
    manual: "Manual charge",
    adjustment: "Adjustment",
  })[sourceType] || "Charge";

function AdminInvoiceDetailPage() {
  const { invoiceId } = useParams();
  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let isCurrent = true;

    const load = async () => {
      setLoading(true);
      setError("");

      try {
        const result = await getAdminInvoice(invoiceId);
        if (isCurrent) setInvoice(result?.invoice || null);
      } catch (requestError) {
        if (isCurrent) {
          setError(getApiError(requestError, "We could not load this invoice."));
        }
      } finally {
        if (isCurrent) setLoading(false);
      }
    };

    load();

    return () => {
      isCurrent = false;
    };
  }, [invoiceId, retryKey]);

  const openDocument = async () => {
    setActionError("");
    try {
      const result = await getAdminInvoiceDocument(invoiceId, { download: true });
      window.open(result.documentUrl, "_blank", "noopener,noreferrer");
    } catch (requestError) {
      setActionError(getApiError(requestError, "We could not open the invoice document."));
    }
  };

  const backLink = (
    <Link className="staff-button staff-button--secondary" to="/admin/finance/invoices">
      <ArrowLeft size={14} aria-hidden="true" />
      All invoices
    </Link>
  );

  if (loading && !invoice) {
    return (
      <div className="staff-page admin-page admin-finance-page">
        <BillingHeader eyebrow="Invoice" title="Invoice details">
          {backLink}
        </BillingHeader>
        <BillingLoading label="Loading invoice details..." />
      </div>
    );
  }

  if (error) {
    return (
      <div className="staff-page admin-page admin-finance-page">
        <BillingHeader eyebrow="Invoice" title="Invoice details">
          {backLink}
        </BillingHeader>
        <BillingError title="We could not load this invoice" description={error} onRetry={() => setRetryKey((value) => value + 1)} />
      </div>
    );
  }

  return (
    <div className="staff-page admin-page admin-finance-page">
      <BillingHeader
        eyebrow="Invoice"
        title={invoice?.invoiceNumber || "Invoice details"}
        subtitle="Read-only financial record. Issued amounts and historical line items cannot be changed here."
      >
        {backLink}
      </BillingHeader>

      {actionError && <BillingNotice tone="error">{actionError}</BillingNotice>}

      <div className="staff-grid staff-grid--two">
        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Invoice summary</h3>
              <p className="staff-panel__subtitle">Patient, status and billing dates.</p>
            </div>
            <InvoiceStatusBadge status={invoice?.status} />
          </div>

          <dl className="admin-finance-detail-meta">
            <div>
              <dt>Patient</dt>
              <dd>{personName(invoice?.patient)}</dd>
            </div>
            <div>
              <dt>Issued</dt>
              <dd>{formatDate(invoice?.issuedAt)}</dd>
            </div>
            <div>
              <dt>Due</dt>
              <dd>{formatDate(invoice?.dueDate)}</dd>
            </div>
            <div>
              <dt>Currency</dt>
              <dd>{invoice?.currency || "INR"}</dd>
            </div>
            <div>
              <dt>Recorded by</dt>
              <dd>{invoice?.recordedBy?.name || "Not recorded"}</dd>
            </div>
            <div>
              <dt>Issued by</dt>
              <dd>{invoice?.issuedBy?.name || "Not recorded"}</dd>
            </div>
          </dl>

          <div className="admin-finance-totals">
            <div>
              <span>Subtotal</span>
              <strong>{formatMoney(invoice?.subtotal, invoice?.currency)}</strong>
            </div>
            {invoice?.discount && (
              <div>
                <span>Discount{invoice.discount.description ? ` · ${invoice.discount.description}` : ""}</span>
                <strong>-{formatMoney(invoice.discount.amount, invoice?.currency)}</strong>
              </div>
            )}
            {(invoice?.taxes || []).map((tax) => (
              <div key={`${tax.name}-${tax.rate}`}>
                <span>Tax · {tax.name}</span>
                <strong>{formatMoney(tax.amount, invoice?.currency)}</strong>
              </div>
            ))}
            <div>
              <span>Total</span>
              <strong>{formatMoney(invoice?.total, invoice?.currency)}</strong>
            </div>
            <div>
              <span>Paid</span>
              <strong>{formatMoney(invoice?.amountPaid, invoice?.currency)}</strong>
            </div>
            <div>
              <span>Refunded</span>
              <strong>{formatMoney(invoice?.refundedAmount, invoice?.currency)}</strong>
            </div>
            <div>
              <span>Outstanding balance</span>
              <strong>{formatMoney(invoice?.balance, invoice?.currency)}</strong>
            </div>
          </div>

          {invoice?.documentAvailable && (
            <button type="button" className="staff-button staff-button--secondary" onClick={openDocument}>
              <ExternalLink size={14} aria-hidden="true" />
              Open invoice document
            </button>
          )}
          {invoice?.notes && <BillingNotice tone="info">{invoice.notes}</BillingNotice>}
        </section>

        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Line items</h3>
              <p className="staff-panel__subtitle">Source-linked charges created by the billing workflow.</p>
            </div>
          </div>
          <div className="billing-table-wrap">
            <table className="billing-table">
              <thead>
                <tr>
                  <th scope="col">Description</th>
                  <th scope="col">Source</th>
                  <th scope="col">Qty</th>
                  <th scope="col">Unit</th>
                  <th scope="col">Total</th>
                </tr>
              </thead>
              <tbody>
                {(invoice?.items || []).map((item, index) => (
                  <tr key={`${item.description}-${index}`}>
                    <td><span className="billing-table__strong">{item.description}</span></td>
                    <td>{sourceLabel(item.sourceType)}</td>
                    <td>{item.quantity}</td>
                    <td>{formatMoney(item.unitPrice, invoice?.currency)}</td>
                    <td>{formatMoney(item.lineTotal, invoice?.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <div className="staff-grid staff-grid--halves">
        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Payments</h3>
              <p className="staff-panel__subtitle">Recorded transactions associated with this invoice.</p>
            </div>
          </div>
          {(invoice?.payments || []).length === 0 ? (
            <BillingEmpty title="No payments recorded" description="No payment transaction is linked to this invoice." />
          ) : (
            <ul className="billing-mini-list">
              {invoice.payments.map((payment) => (
                <li key={payment.id}>
                  <Link to={`/admin/finance/payments/${payment.id}`}>
                    <div className="billing-mini-list__main">
                      <strong>{formatMoney(payment.amount, payment.currency)}</strong>
                      <span>{payment.transactionReference}</span>
                    </div>
                    <div className="billing-mini-list__meta">
                      <PaymentStatusBadge status={payment.status} />
                      <small>{formatDateTime(payment.transactionAt)}</small>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Refunds</h3>
              <p className="staff-panel__subtitle">Requests and completed refunds linked to this invoice.</p>
            </div>
          </div>
          {(invoice?.refunds || []).length === 0 ? (
            <BillingEmpty title="No refunds recorded" description="No refund request exists for this invoice." />
          ) : (
            <ul className="billing-mini-list">
              {invoice.refunds.map((refund) => (
                <li key={refund.id}>
                  <Link to={`/admin/finance/refunds/${refund.id}`}>
                    <div className="billing-mini-list__main">
                      <strong>{refund.refundNumber}</strong>
                      <span>{formatMoney(refund.amount, refund.currency)}</span>
                    </div>
                    <div className="billing-mini-list__meta">
                      <RefundStatusBadge status={refund.status} />
                      <small>{formatDateTime(refund.requestedAt)}</small>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {(invoice?.history || []).length > 0 && (
        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Invoice history</h3>
              <p className="staff-panel__subtitle">Existing audit trail; financial administration does not alter it.</p>
            </div>
          </div>
          <ul className="billing-mini-list">
            {invoice.history.map((entry, index) => (
              <li key={`${entry.action}-${index}`}>
                <div className="billing-mini-list__main">
                  <strong>{entry.action}</strong>
                  <span>{entry.note || entry.actor?.name || "System event"}</span>
                </div>
                <div className="billing-mini-list__meta">
                  <small>{formatDateTime(entry.at)}</small>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export default AdminInvoiceDetailPage;
