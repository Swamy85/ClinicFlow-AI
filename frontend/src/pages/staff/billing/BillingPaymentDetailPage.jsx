import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useOutletContext, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Printer,
  Receipt,
  RefreshCw,
  RotateCcw,
} from "lucide-react";

import {
  getBillingPayment,
  getBillingPaymentReceipt,
  requestBillingRefund,
} from "../../../services/billingService";
import {
  BillingConfirmDialog,
  BillingEmpty,
  BillingError,
  BillingHeader,
  BillingLoading,
  BillingNotice,
  Field,
  PaymentMethodBadge,
  PaymentStatusBadge,
  RefundStatusBadge,
} from "./BillingComponents";
import {
  formatDateTime,
  formatMoney,
  getApiError,
  getFieldErrors,
  labelFor,
  PAYMENT_METHOD_LABELS,
  personName,
} from "./billingUtils";
import "../StaffPages.css";
import "./BillingPages.css";

const REFUNDABLE_PAYMENT_STATUSES = new Set([
  "successful",
  "partially_refunded",
  "refunded",
]);

const newIdempotencyKey = () => {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `refund-${crypto.randomUUID()}`;
  }
  return `refund-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
};

function BillingPaymentDetailPage() {
  const { paymentId } = useParams();
  const { permissions = [] } = useOutletContext() || {};
  const canRequestRefund = permissions.includes("billing:refund:request");
  const [payment, setPayment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [dialog, setDialog] = useState(null);
  const [refundForm, setRefundForm] = useState({ amount: "", reason: "" });
  const [fieldErrors, setFieldErrors] = useState({});
  const [dialogError, setDialogError] = useState("");
  const [dialogBusy, setDialogBusy] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const [receiptLoading, setReceiptLoading] = useState(false);
  const refundKey = useRef(newIdempotencyKey());

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await getBillingPayment(paymentId);
      setPayment(result.payment);
    } catch (requestError) {
      setError(getApiError(requestError, "We could not load this payment."));
    } finally {
      setLoading(false);
    }
  }, [paymentId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const refresh = async () => {
    const result = await getBillingPayment(paymentId);
    setPayment(result.payment);
  };

  const openRefund = () => {
    refundKey.current = newIdempotencyKey();
    setFieldErrors({});
    setDialogError("");
    setRefundForm({
      amount: String(payment?.refundableAmount || ""),
      reason: "",
    });
    setDialog("refund");
  };

  const openReceipt = async () => {
    setDialog("receipt");
    setReceiptLoading(true);
    setDialogError("");
    setReceipt(null);
    try {
      const result = await getBillingPaymentReceipt(paymentId);
      setReceipt(result);
    } catch (requestError) {
      setDialogError(
        getApiError(requestError, "We could not load the receipt."),
      );
    } finally {
      setReceiptLoading(false);
    }
  };

  const closeDialog = () => {
    if (dialogBusy) return;
    setDialog(null);
    setDialogError("");
    setRefundForm({ amount: "", reason: "" });
  };

  const submitRefund = async () => {
    setDialogBusy(true);
    setDialogError("");
    setFieldErrors({});
    try {
      await requestBillingRefund({
        paymentId,
        amount: Number(refundForm.amount),
        reason: refundForm.reason.trim(),
        idempotencyKey: refundKey.current,
      });
      await refresh();
      setNotice(
        "Refund request submitted. A clinic coordinator must approve it before processing.",
      );
      setDialog(null);
      setRefundForm({ amount: "", reason: "" });
    } catch (requestError) {
      setFieldErrors(getFieldErrors(requestError));
      setDialogError(
        getApiError(requestError, "We could not submit the refund request."),
      );
    } finally {
      setDialogBusy(false);
    }
  };

  const backLink = (
    <Link className="staff-button staff-button--secondary" to="/staff/billing/payments">
      <ArrowLeft size={14} aria-hidden="true" />
      All payments
    </Link>
  );

  if (loading) {
    return (
      <div className="staff-page">
        <BillingHeader eyebrow="Payment" title="Payment details">
          {backLink}
        </BillingHeader>
        <BillingLoading label="Loading payment details..." />
      </div>
    );
  }

  if (error || !payment) {
    return (
      <div className="staff-page">
        <BillingHeader eyebrow="Payment" title="Payment details">
          {backLink}
        </BillingHeader>
        <BillingError
          title="We could not load this payment"
          description={error}
          onRetry={load}
        />
      </div>
    );
  }

  const canRefund =
    canRequestRefund &&
    payment.refundableAmount > 0 &&
    REFUNDABLE_PAYMENT_STATUSES.has(payment.status);

  return (
    <div className="staff-page">
      <BillingHeader
        eyebrow="Payment"
        title={payment.receiptNumber || payment.transactionReference}
        subtitle={`${personName(payment.patient)} - ${formatDateTime(
          payment.transactionAt,
        )}`}
      >
        {backLink}
        <button
          type="button"
          className="staff-button staff-button--secondary"
          onClick={load}
        >
          <RefreshCw size={14} aria-hidden="true" />
          Refresh
        </button>
        <button
          type="button"
          className="staff-button staff-button--secondary"
          onClick={openReceipt}
        >
          <Receipt size={14} aria-hidden="true" />
          View receipt
        </button>
        {canRefund && (
          <button
            type="button"
            className="staff-button staff-button--primary"
            onClick={openRefund}
          >
            <RotateCcw size={14} aria-hidden="true" />
            Request refund
          </button>
        )}
      </BillingHeader>

      {notice && <BillingNotice tone="success">{notice}</BillingNotice>}

      <div className="staff-grid staff-grid--two">
        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Payment summary</h3>
              <p className="staff-panel__subtitle">
                Receipts expose only recorded manual payment details.
              </p>
            </div>
            <PaymentStatusBadge status={payment.status} />
          </div>

          <dl className="billing-summary-grid">
            <div>
              <dt>Patient</dt>
              <dd>
                {personName(payment.patient)}
                <span>{payment.patient?.phone || "No phone"}</span>
              </dd>
            </div>
            <div>
              <dt>Invoice</dt>
              <dd>
                {payment.invoice ? (
                  <Link
                    className="billing-table__link"
                    to={`/staff/billing/invoices/${payment.invoice.id}`}
                  >
                    {payment.invoice.invoiceNumber}
                  </Link>
                ) : (
                  "Not linked"
                )}
                <span>
                  {payment.invoice
                    ? formatMoney(payment.invoice.balance, payment.currency)
                    : ""}
                </span>
              </dd>
            </div>
            <div>
              <dt>Method</dt>
              <dd>
                <PaymentMethodBadge method={payment.paymentMethod} />
              </dd>
            </div>
            <div>
              <dt>Transaction reference</dt>
              <dd>{payment.transactionReference || "Not recorded"}</dd>
            </div>
            <div>
              <dt>Recorded by</dt>
              <dd>{payment.recordedBy?.name || "Staff"}</dd>
            </div>
            <div>
              <dt>Recorded at</dt>
              <dd>{formatDateTime(payment.transactionAt)}</dd>
            </div>
          </dl>

          <div className="billing-totals">
            <div>
              <span>Payment amount</span>
              <strong>{formatMoney(payment.amount, payment.currency)}</strong>
            </div>
            <div>
              <span>Refunded</span>
              <strong>
                {formatMoney(payment.refundedAmount, payment.currency)}
              </strong>
            </div>
            <div className="billing-totals__balance">
              <span>Refundable</span>
              <strong>
                {formatMoney(payment.refundableAmount, payment.currency)}
              </strong>
            </div>
          </div>

          {payment.notes && (
            <div className="billing-note">
              <strong>Internal note</strong>
              <p>{payment.notes}</p>
            </div>
          )}
        </section>

        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Refunds</h3>
              <p className="staff-panel__subtitle">
                Requests reserve refundable value until they are rejected,
                cancelled or failed.
              </p>
            </div>
            <Link className="staff-panel__link" to="/staff/billing/refunds">
              All refunds
              <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>

          {payment.refunds?.length ? (
            <ul className="billing-mini-list">
              {payment.refunds.map((refund) => (
                <li key={refund.id}>
                  <Link to={`/staff/billing/refunds/${refund.id}`}>
                    <div className="billing-mini-list__main">
                      <strong>
                        {formatMoney(refund.amount, refund.currency)}
                      </strong>
                      <span>{refund.refundNumber}</span>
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
              title="No refunds"
              description="Request a refund if this payment was collected in error or needs to be reversed."
            />
          )}
        </section>
      </div>

      <BillingConfirmDialog
        open={dialog === "refund"}
        title="Request a refund"
        description={`Refundable amount: ${formatMoney(
          payment.refundableAmount,
          payment.currency,
        )}. Approval and processing are separate steps; this request does not transfer money.`}
        confirmLabel="Submit refund request"
        busy={dialogBusy}
        onCancel={closeDialog}
        onConfirm={submitRefund}
      >
        {dialogError && <BillingNotice tone="error">{dialogError}</BillingNotice>}
        <div className="billing-form-grid">
          <Field
            label="Refund amount"
            htmlFor="refund-amount"
            required
            error={fieldErrors.amount}
          >
            <input
              id="refund-amount"
              type="number"
              min="0.01"
              step="0.01"
              max={payment.refundableAmount}
              value={refundForm.amount}
              onChange={(event) =>
                setRefundForm((form) => ({
                  ...form,
                  amount: event.target.value,
                }))
              }
            />
          </Field>
          <Field
            label="Refund reason"
            htmlFor="refund-reason"
            required
            error={fieldErrors.reason}
          >
            <textarea
              id="refund-reason"
              rows={3}
              maxLength={500}
              value={refundForm.reason}
              onChange={(event) =>
                setRefundForm((form) => ({
                  ...form,
                  reason: event.target.value,
                }))
              }
              placeholder="Explain why this payment is being refunded"
            />
          </Field>
        </div>
      </BillingConfirmDialog>

      <BillingConfirmDialog
        open={dialog === "receipt"}
        title="Payment receipt"
        description="Completed refunds only. Pending or rejected refunds are not shown on receipts."
        confirmLabel="Close"
        busy={dialogBusy}
        onCancel={closeDialog}
        onConfirm={closeDialog}
      >
        {receiptLoading ? (
          <BillingLoading label="Loading receipt..." />
        ) : dialogError ? (
          <BillingNotice tone="error">{dialogError}</BillingNotice>
        ) : receipt ? (
          <div className="billing-receipt">
            <div className="billing-receipt__head">
              <div>
                <strong>{receipt.receiptNumber}</strong>
                <span>Generated {formatDateTime(receipt.generatedAt)}</span>
              </div>
              <Printer size={18} aria-hidden="true" />
            </div>
            <dl className="billing-summary-grid">
              <div>
                <dt>Patient</dt>
                <dd>{personName(receipt.patient)}</dd>
              </div>
              <div>
                <dt>Invoice</dt>
                <dd>{receipt.invoice?.invoiceNumber || "Not linked"}</dd>
              </div>
              <div>
                <dt>Method</dt>
                <dd>
                  {labelFor(
                    PAYMENT_METHOD_LABELS,
                    receipt.payment?.paymentMethod,
                    "Not recorded",
                  )}
                </dd>
              </div>
              <div>
                <dt>Paid at</dt>
                <dd>{formatDateTime(receipt.payment?.paidAt)}</dd>
              </div>
            </dl>
            <div className="billing-totals">
              <div>
                <span>Amount</span>
                <strong>
                  {formatMoney(
                    receipt.payment?.amount,
                    receipt.payment?.currency,
                  )}
                </strong>
              </div>
              <div>
                <span>Refunded</span>
                <strong>
                  {formatMoney(
                    receipt.payment?.refundedAmount,
                    receipt.payment?.currency,
                  )}
                </strong>
              </div>
              <div className="billing-totals__balance">
                <span>Net amount</span>
                <strong>
                  {formatMoney(
                    receipt.payment?.netAmount,
                    receipt.payment?.currency,
                  )}
                </strong>
              </div>
            </div>
            {receipt.refunds?.length > 0 && (
              <ul className="billing-mini-list">
                {receipt.refunds.map((refund) => (
                  <li key={refund.id}>
                    <div className="billing-mini-list__row">
                      <span>
                        {refund.refundNumber} -{" "}
                        {formatMoney(refund.amount, refund.currency)}
                      </span>
                      <span>{formatDateTime(refund.completedAt)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}
      </BillingConfirmDialog>
    </div>
  );
}

export default BillingPaymentDetailPage;
