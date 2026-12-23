import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

import { getAdminPayment } from "../../services/adminFinanceService";
import {
  BillingEmpty,
  BillingError,
  BillingHeader,
  BillingLoading,
  BillingNotice,
  PaymentMethodBadge,
  PaymentStatusBadge,
  RefundStatusBadge,
} from "./AdminFinanceComponents";
import {
  getApiError,
  formatDateTime,
  formatMoney,
  personName,
} from "../staff/billing/billingUtils";
import "../staff/StaffPages.css";
import "../staff/billing/BillingPages.css";
import "./AdminFinancePages.css";

function AdminPaymentDetailPage() {
  const { paymentId } = useParams();
  const [payment, setPayment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let isCurrent = true;

    const load = async () => {
      setLoading(true);
      setError("");

      try {
        const result = await getAdminPayment(paymentId);
        if (isCurrent) setPayment(result?.payment || null);
      } catch (requestError) {
        if (isCurrent) {
          setError(getApiError(requestError, "We could not load this payment."));
        }
      } finally {
        if (isCurrent) setLoading(false);
      }
    };

    load();

    return () => {
      isCurrent = false;
    };
  }, [paymentId, retryKey]);

  const backLink = (
    <Link className="staff-button staff-button--secondary" to="/admin/finance/payments">
      <ArrowLeft size={14} aria-hidden="true" />
      All payments
    </Link>
  );

  if (loading && !payment) {
    return (
      <div className="staff-page admin-page admin-finance-page">
        <BillingHeader eyebrow="Payment" title="Payment details">{backLink}</BillingHeader>
        <BillingLoading label="Loading payment details..." />
      </div>
    );
  }

  if (error) {
    return (
      <div className="staff-page admin-page admin-finance-page">
        <BillingHeader eyebrow="Payment" title="Payment details">{backLink}</BillingHeader>
        <BillingError title="We could not load this payment" description={error} onRetry={() => setRetryKey((value) => value + 1)} />
      </div>
    );
  }

  return (
    <div className="staff-page admin-page admin-finance-page">
      <BillingHeader
        eyebrow="Payment"
        title={payment?.transactionReference || "Payment details"}
        subtitle="Read-only payment record. Settlement states follow the existing payment workflow."
      >
        {backLink}
      </BillingHeader>

      <div className="staff-grid staff-grid--two">
        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Transaction summary</h3>
              <p className="staff-panel__subtitle">Recorded amount and settlement status.</p>
            </div>
            <PaymentStatusBadge status={payment?.status} />
          </div>

          <dl className="admin-finance-detail-meta">
            <div>
              <dt>Patient</dt>
              <dd>{personName(payment?.patient)}</dd>
            </div>
            <div>
              <dt>Receipt</dt>
              <dd>{payment?.receiptNumber || "Not issued"}</dd>
            </div>
            <div>
              <dt>Invoice</dt>
              <dd>
                {payment?.invoice?.id ? (
                  <Link className="billing-table__link" to={`/admin/finance/invoices/${payment.invoice.id}`}>
                    {payment.invoice.invoiceNumber}
                  </Link>
                ) : "Unlinked"}
              </dd>
            </div>
            <div>
              <dt>Method</dt>
              <dd><PaymentMethodBadge method={payment?.paymentMethod} /></dd>
            </div>
            <div>
              <dt>Transaction at</dt>
              <dd>{formatDateTime(payment?.transactionAt)}</dd>
            </div>
            <div>
              <dt>Paid at</dt>
              <dd>{formatDateTime(payment?.paidAt)}</dd>
            </div>
            <div>
              <dt>Recorded by</dt>
              <dd>{payment?.recordedBy?.name || "Not recorded"}</dd>
            </div>
          </dl>

          <div className="admin-finance-totals">
            <div>
              <span>Payment amount</span>
              <strong>{formatMoney(payment?.amount, payment?.currency)}</strong>
            </div>
            <div>
              <span>Completed refunds</span>
              <strong>{formatMoney(payment?.refundedAmount, payment?.currency)}</strong>
            </div>
            <div>
              <span>Refundable balance</span>
              <strong>{formatMoney(payment?.refundableAmount, payment?.currency)}</strong>
            </div>
          </div>

          {payment?.notes && <BillingNotice tone="info">{payment.notes}</BillingNotice>}
        </section>

        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Linked refunds</h3>
              <p className="staff-panel__subtitle">Refund requests and their current lifecycle state.</p>
            </div>
          </div>
          {(payment?.refunds || []).length === 0 ? (
            <BillingEmpty title="No refunds recorded" description="No refund request is linked to this payment." />
          ) : (
            <ul className="billing-mini-list">
              {payment.refunds.map((refund) => (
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
    </div>
  );
}

export default AdminPaymentDetailPage;
