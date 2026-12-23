import { useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import {
  ArrowRight,
  Banknote,
  CheckCircle2,
  CircleDollarSign,
  Clock,
  FileText,
  RefreshCw,
  RotateCcw,
  TriangleAlert,
  Wallet,
} from "lucide-react";

import { getBillingDashboard } from "../../../services/billingService";
import {
  BillingEmpty,
  BillingError,
  BillingHeader,
  BillingLoading,
  PaymentStatusBadge,
  RefundStatusBadge,
} from "./BillingComponents";
import {
  formatDateTime,
  formatMoney,
  personName,
} from "./billingUtils";
import "../StaffPages.css";
import "./BillingPages.css";

const REFUND_APPROVE_PERMISSION = "billing:refund:approve";

function BillingDashboardPage() {
  const { permissions = [] } = useOutletContext() || {};
  const canApproveRefunds = permissions.includes(REFUND_APPROVE_PERMISSION);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    getBillingDashboard()
      .then((result) => {
        if (isCurrent) setData(result);
      })
      .catch(() => {
        if (isCurrent) setError(true);
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [retryKey]);

  const retry = () => {
    setLoading(true);
    setError(false);
    setRetryKey((value) => value + 1);
  };

  const metrics = data?.metrics;

  return (
    <div className="staff-page">
      <BillingHeader
        eyebrow="Billing overview"
        title="Billing workspace"
        subtitle="Issue invoices, record counter payments, track outstanding balances and manage refunds."
      >
        <Link
          className="staff-button staff-button--primary"
          to="/staff/billing/invoices/new"
        >
          <FileText size={14} aria-hidden="true" />
          New invoice
        </Link>
        <button
          type="button"
          className="staff-button staff-button--secondary"
          onClick={retry}
          disabled={loading}
        >
          <RefreshCw size={14} aria-hidden="true" />
          Refresh
        </button>
      </BillingHeader>

      {loading ? (
        <BillingLoading label="Loading the billing overview..." />
      ) : error ? (
        <BillingError
          title="We could not load the billing overview"
          onRetry={retry}
        />
      ) : (
        <>
          <div className="staff-grid staff-grid--stats billing-stats">
            <article className="staff-stat">
              <span className="staff-stat__icon staff-stat__icon--blue">
                <CircleDollarSign size={18} aria-hidden="true" />
              </span>
              <p className="staff-stat__label">Total invoiced</p>
              <p className="staff-stat__value">
                {formatMoney(metrics?.totalInvoiced)}
              </p>
              <p className="staff-stat__hint">
                {metrics?.totalInvoices ?? 0} invoices excluding drafts
              </p>
            </article>

            <article className="staff-stat">
              <span className="staff-stat__icon staff-stat__icon--green">
                <Wallet size={18} aria-hidden="true" />
              </span>
              <p className="staff-stat__label">Collected</p>
              <p className="staff-stat__value">
                {formatMoney(metrics?.totalCollected)}
              </p>
              <p className="staff-stat__hint">Payments net of completed refunds</p>
            </article>

            <article className="staff-stat">
              <span className="staff-stat__icon staff-stat__icon--amber">
                <Clock size={18} aria-hidden="true" />
              </span>
              <p className="staff-stat__label">Outstanding</p>
              <p className="staff-stat__value">
                {formatMoney(metrics?.totalOutstanding)}
              </p>
              <p className="staff-stat__hint">
                {metrics?.partiallyPaidInvoices ?? 0} partially paid invoices
              </p>
            </article>

            <article className="staff-stat">
              <span className="staff-stat__icon staff-stat__icon--rose">
                <TriangleAlert size={18} aria-hidden="true" />
              </span>
              <p className="staff-stat__label">Overdue invoices</p>
              <p className="staff-stat__value">{metrics?.overdueInvoices ?? 0}</p>
              <p className="staff-stat__hint">
                {metrics?.paidInvoices ?? 0} invoices fully paid
              </p>
            </article>

            <article className="staff-stat">
              <span className="staff-stat__icon">
                <RotateCcw size={18} aria-hidden="true" />
              </span>
              <p className="staff-stat__label">Refunded invoices</p>
              <p className="staff-stat__value">
                {metrics?.refundedInvoices ?? 0}
              </p>
              <p className="staff-stat__hint">
                {metrics?.pendingRefundRequests === null
                  ? "Approval queue requires coordinator access"
                  : `${metrics?.pendingRefundRequests ?? 0} refunds awaiting approval`}
              </p>
            </article>

            <article className="staff-stat">
              <span className="staff-stat__icon staff-stat__icon--green">
                <CheckCircle2 size={18} aria-hidden="true" />
              </span>
              <p className="staff-stat__label">Paid invoices</p>
              <p className="staff-stat__value">{metrics?.paidInvoices ?? 0}</p>
              <p className="staff-stat__hint">
                {metrics?.totalInvoices ?? 0} total issued invoices
              </p>
            </article>
          </div>

          <div className="staff-grid staff-grid--two">
            <section className="staff-panel">
              <div className="staff-panel__header">
                <div>
                  <h3 className="staff-panel__title">Recent payments</h3>
                  <p className="staff-panel__subtitle">
                    Latest recorded counter and manual payments.
                  </p>
                </div>
                <Link className="staff-panel__link" to="/staff/billing/payments">
                  All payments
                  <ArrowRight size={13} aria-hidden="true" />
                </Link>
              </div>

              {data?.recentPayments?.length ? (
                <ul className="billing-mini-list">
                  {data.recentPayments.map((payment) => (
                    <li key={payment.id}>
                      <Link to={`/staff/billing/payments/${payment.id}`}>
                        <div className="billing-mini-list__main">
                          <strong>
                            {formatMoney(payment.amount, payment.currency)}
                          </strong>
                          <span>
                            {personName(payment.patient)} -{" "}
                            {payment.invoice?.invoiceNumber || "No invoice"}
                          </span>
                        </div>
                        <div className="billing-mini-list__meta">
                          <PaymentStatusBadge status={payment.status} />
                          <span>{formatDateTime(payment.transactionAt)}</span>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <BillingEmpty
                  title="No payments recorded"
                  description="Payments recorded against issued invoices will appear here."
                />
              )}
            </section>

            <section className="staff-panel">
              <div className="staff-panel__header">
                <div>
                  <h3 className="staff-panel__title">Refund activity</h3>
                  <p className="staff-panel__subtitle">
                    Recent refund requests and outcomes.
                  </p>
                </div>
                <Link className="staff-panel__link" to="/staff/billing/refunds">
                  All refunds
                  <ArrowRight size={13} aria-hidden="true" />
                </Link>
              </div>

              {data?.recentRefunds?.length ? (
                <ul className="billing-mini-list">
                  {data.recentRefunds.map((refund) => (
                    <li key={refund.id}>
                      <Link to={`/staff/billing/refunds/${refund.id}`}>
                        <div className="billing-mini-list__main">
                          <strong>
                            {formatMoney(refund.amount, refund.currency)}
                          </strong>
                          <span>
                            {refund.refundNumber} -{" "}
                            {personName(refund.patient)}
                          </span>
                        </div>
                        <div className="billing-mini-list__meta">
                          <RefundStatusBadge status={refund.status} />
                          <span>{formatDateTime(refund.requestedAt)}</span>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <BillingEmpty
                  title="No refund activity"
                  description="Refund requests will be tracked here from request to completion."
                />
              )}
            </section>
          </div>

          {canApproveRefunds && (
            <section className="staff-panel">
              <div className="staff-panel__header">
                <div>
                  <h3 className="staff-panel__title">
                    Refunds awaiting approval
                  </h3>
                  <p className="staff-panel__subtitle">
                    Review requests submitted by the billing team. Approval does
                    not transfer money.
                  </p>
                </div>
                <Link className="staff-panel__link" to="/staff/billing/refunds">
                  Review queue
                  <ArrowRight size={13} aria-hidden="true" />
                </Link>
              </div>

              {data?.pendingRefundRequests?.length ? (
                <ul className="billing-mini-list">
                  {data.pendingRefundRequests.map((refund) => (
                    <li key={refund.id}>
                      <Link to={`/staff/billing/refunds/${refund.id}`}>
                        <div className="billing-mini-list__main">
                          <strong>
                            {refund.refundNumber} -{" "}
                            {formatMoney(refund.amount, refund.currency)}
                          </strong>
                          <span>
                            {personName(refund.patient)} -{" "}
                            {refund.payment?.receiptNumber ||
                              refund.payment?.transactionReference ||
                              "Payment"}
                          </span>
                        </div>
                        <div className="billing-mini-list__meta">
                          <RefundStatusBadge status={refund.status} />
                          <span>
                            Requested {formatDateTime(refund.requestedAt)}
                          </span>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <BillingEmpty
                  title="No refunds awaiting approval"
                  description="New requests will appear here for independent review."
                />
              )}
            </section>
          )}

          <div className="staff-grid staff-grid--two">
            <section className="staff-panel">
              <div className="staff-panel__header">
                <div>
                  <h3 className="staff-panel__title">Outstanding payments</h3>
                  <p className="staff-panel__subtitle">
                    Follow up on unpaid and partially paid invoices.
                  </p>
                </div>
                <Link
                  className="staff-panel__link"
                  to="/staff/billing/outstanding"
                >
                  Open queue
                  <ArrowRight size={13} aria-hidden="true" />
                </Link>
              </div>
              <div className="billing-quick-links">
                <Link to="/staff/billing/outstanding">
                  <Banknote size={17} aria-hidden="true" />
                  <span>
                    <strong>Outstanding balances</strong>
                    <small>Collect or follow up on unpaid invoices</small>
                  </span>
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
                <Link to="/staff/billing/invoices/new">
                  <FileText size={17} aria-hidden="true" />
                  <span>
                    <strong>Create an invoice</strong>
                    <small>Consultation, laboratory or manual charges</small>
                  </span>
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
                <Link to="/staff/billing/payments">
                  <Wallet size={17} aria-hidden="true" />
                  <span>
                    <strong>Payment history</strong>
                    <small>Receipts and refundable transactions</small>
                  </span>
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </div>
            </section>

            <section className="staff-panel">
              <div className="staff-panel__header">
                <div>
                  <h3 className="staff-panel__title">Recent activity</h3>
                  <p className="staff-panel__subtitle">
                    Your latest billing actions.
                  </p>
                </div>
                <Link className="staff-panel__link" to="/staff/activity">
                  History
                  <ArrowRight size={13} aria-hidden="true" />
                </Link>
              </div>

              {data?.recentActivity?.length ? (
                <ul className="staff-list">
                  {data.recentActivity.map((activity) => (
                    <li className="staff-list__item" key={activity.id}>
                      <span className="staff-list__icon">
                        <FileText size={16} aria-hidden="true" />
                      </span>
                      <div className="staff-list__main">
                        <p className="staff-list__title">
                          {activity.description}
                        </p>
                        <p className="staff-list__meta">
                          {formatDateTime(activity.createdAt)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <BillingEmpty
                  title="No billing activity yet"
                  description="Invoice, payment and refund actions will be recorded here."
                />
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}

export default BillingDashboardPage;
