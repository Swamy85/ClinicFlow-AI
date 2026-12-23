import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useOutletContext, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Ban,
  CreditCard,
  Download,
  MessageSquarePlus,
  RefreshCw,
  Send,
} from "lucide-react";

import {
  addBillingFollowUp,
  cancelBillingInvoice,
  getBillingInvoice,
  getBillingInvoiceDocument,
  issueBillingInvoice,
  recordBillingPayment,
} from "../../../services/billingService";
import {
  BillingConfirmDialog,
  BillingEmpty,
  BillingError,
  BillingHeader,
  BillingLoading,
  BillingNotice,
  Field,
  InvoiceStatusBadge,
  PaymentStatusBadge,
  RefundStatusBadge,
} from "./BillingComponents";
import {
  PAYMENT_METHOD_OPTIONS,
  formatDate,
  formatDateTime,
  formatMoney,
  getApiError,
  getFieldErrors,
  localInputToIso,
  personName,
  doctorName,
  toDateTimeLocal,
} from "./billingUtils";
import "../StaffPages.css";
import "./BillingPages.css";

const PAYABLE_STATUSES = new Set([
  "issued",
  "unpaid",
  "partially_paid",
  "overdue",
  "refunded",
]);

const newIdempotencyKey = () => {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `payment-${crypto.randomUUID()}`;
  }
  return `payment-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
};

function BillingInvoiceDetailPage() {
  const { invoiceId } = useParams();
  const { permissions = [] } = useOutletContext() || {};
  const canCreate = permissions.includes("billing:create");
  const canRecordPayment = permissions.includes("billing:payment:record");
  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [busyAction, setBusyAction] = useState("");
  const [dialog, setDialog] = useState(null);
  const [dialogNote, setDialogNote] = useState("");
  const [dialogBusy, setDialogBusy] = useState(false);
  const [dialogError, setDialogError] = useState("");
  const [paymentForm, setPaymentForm] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const paymentKey = useRef(newIdempotencyKey());

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await getBillingInvoice(invoiceId);
      setInvoice(result.invoice);
    } catch (requestError) {
      setError(
        getApiError(requestError, "We could not load this invoice."),
      );
    } finally {
      setLoading(false);
    }
  }, [invoiceId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const refresh = async () => {
    const result = await getBillingInvoice(invoiceId);
    setInvoice(result.invoice);
  };

  const openPayment = () => {
    paymentKey.current = newIdempotencyKey();
    setFieldErrors({});
    setDialogError("");
    setPaymentForm({
      amount: invoice?.balance ? String(invoice.balance) : "",
      paymentMethod: "cash",
      transactionReference: "",
      paidAt: toDateTimeLocal(),
      notes: "",
    });
    setDialog("payment");
  };

  const closeDialog = () => {
    if (dialogBusy) return;
    setDialog(null);
    setDialogNote("");
    setDialogError("");
    setPaymentForm(null);
  };

  const runAction = async (label, action, successMessage) => {
    setBusyAction(label);
    setActionError("");
    setNotice("");
    try {
      await action();
      await refresh();
      setNotice(successMessage);
    } catch (requestError) {
      setActionError(
        getApiError(requestError, "We could not complete this action."),
      );
    } finally {
      setBusyAction("");
    }
  };

  const submitIssue = async () => {
    await runAction(
      "issue",
      () => issueBillingInvoice(invoiceId),
      "Invoice issued. The patient can now view it in the portal.",
    );
    setDialog(null);
  };

  const submitCancel = async () => {
    setDialogBusy(true);
    setDialogError("");
    try {
      await cancelBillingInvoice(invoiceId, { reason: dialogNote.trim() });
      await refresh();
      setNotice("Invoice cancelled.");
      setDialog(null);
      setDialogNote("");
    } catch (requestError) {
      setDialogError(
        getApiError(requestError, "We could not cancel this invoice."),
      );
    } finally {
      setDialogBusy(false);
    }
  };

  const submitFollowUp = async () => {
    setDialogBusy(true);
    setDialogError("");
    try {
      await addBillingFollowUp(invoiceId, { note: dialogNote.trim() });
      await refresh();
      setNotice("Follow-up activity recorded.");
      setDialog(null);
      setDialogNote("");
    } catch (requestError) {
      setDialogError(
        getApiError(requestError, "We could not record the follow-up."),
      );
    } finally {
      setDialogBusy(false);
    }
  };

  const submitPayment = async () => {
    setDialogBusy(true);
    setDialogError("");
    setFieldErrors({});
    try {
      await recordBillingPayment(invoiceId, {
        amount: Number(paymentForm.amount),
        paymentMethod: paymentForm.paymentMethod,
        ...(paymentForm.transactionReference.trim()
          ? { transactionReference: paymentForm.transactionReference.trim() }
          : {}),
        ...(paymentForm.paidAt
          ? { paidAt: localInputToIso(paymentForm.paidAt) }
          : {}),
        ...(paymentForm.notes.trim() ? { notes: paymentForm.notes.trim() } : {}),
        idempotencyKey: paymentKey.current,
      });
      await refresh();
      setNotice("Payment recorded successfully.");
      setDialog(null);
      setPaymentForm(null);
    } catch (requestError) {
      setFieldErrors(getFieldErrors(requestError));
      setDialogError(
        getApiError(requestError, "We could not record the payment."),
      );
    } finally {
      setDialogBusy(false);
    }
  };

  const downloadDocument = async () => {
    setActionError("");
    try {
      const result = await getBillingInvoiceDocument(invoiceId, {
        download: true,
      });
      window.open(result.documentUrl, "_blank", "noopener,noreferrer");
    } catch (requestError) {
      setActionError(
        getApiError(requestError, "We could not open the invoice document."),
      );
    }
  };

  const backLink = (
    <Link className="staff-button staff-button--secondary" to="/staff/billing/invoices">
      <ArrowLeft size={14} aria-hidden="true" />
      All invoices
    </Link>
  );

  if (loading) {
    return (
      <div className="staff-page">
        <BillingHeader eyebrow="Invoice" title="Invoice details">
          {backLink}
        </BillingHeader>
        <BillingLoading label="Loading invoice details..." />
      </div>
    );
  }

  if (error || !invoice) {
    return (
      <div className="staff-page">
        <BillingHeader eyebrow="Invoice" title="Invoice details">
          {backLink}
        </BillingHeader>
        <BillingError
          title="We could not load this invoice"
          description={error}
          onRetry={load}
        />
      </div>
    );
  }

  const canPay =
    canRecordPayment &&
    invoice.balance > 0 &&
    PAYABLE_STATUSES.has(invoice.status);
  const canIssue = canCreate && invoice.status === "draft";
  const canCancel =
    canCreate &&
    invoice.status !== "cancelled" &&
    invoice.netPaid <= 0 &&
    !["paid", "refunded"].includes(invoice.status);
  const canFollowUp = invoice.status !== "cancelled";

  return (
    <div className="staff-page">
      <BillingHeader
        eyebrow="Invoice"
        title={invoice.invoiceNumber}
        subtitle={`${personName(invoice.patient)} - issued ${formatDate(
          invoice.issuedAt,
        )}`}
      >
        {backLink}
        <button
          type="button"
          className="staff-button staff-button--secondary"
          onClick={async () => {
            setNotice("");
            await load();
          }}
          disabled={loading}
        >
          <RefreshCw size={14} aria-hidden="true" />
          Refresh
        </button>
        {invoice.documentAvailable && (
          <button
            type="button"
            className="staff-button staff-button--secondary"
            onClick={downloadDocument}
          >
            <Download size={14} aria-hidden="true" />
            Invoice PDF
          </button>
        )}
        {canPay && (
          <button
            type="button"
            className="staff-button staff-button--primary"
            onClick={openPayment}
          >
            <CreditCard size={14} aria-hidden="true" />
            Record payment
          </button>
        )}
      </BillingHeader>

      {notice && <BillingNotice tone="success">{notice}</BillingNotice>}
      {actionError && <BillingNotice tone="error">{actionError}</BillingNotice>}

      <div className="staff-grid staff-grid--two">
        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Invoice summary</h3>
              <p className="staff-panel__subtitle">
                Server-calculated balances. Refunds only reduce the balance after
                completion.
              </p>
            </div>
            <InvoiceStatusBadge status={invoice.status} />
          </div>

          <dl className="billing-summary-grid">
            <div>
              <dt>Patient</dt>
              <dd>
                {personName(invoice.patient)}
                <span>{invoice.patient?.phone || "No phone"}</span>
              </dd>
            </div>
            <div>
              <dt>Appointment</dt>
              <dd>
                {invoice.appointment
                  ? `${invoice.appointment.type || "Consultation"} - ${doctorName(
                      invoice.appointment.doctor,
                    )}`
                  : "Not linked"}
                <span>
                  {invoice.appointment
                    ? formatDateTime(invoice.appointment.scheduledAt)
                    : "Manual invoice"}
                </span>
              </dd>
            </div>
            <div>
              <dt>Issued</dt>
              <dd>{formatDate(invoice.issuedAt)}</dd>
            </div>
            <div>
              <dt>Due</dt>
              <dd>
                {formatDate(invoice.dueDate)}
                {invoice.overdue && <span className="billing-text-danger">Overdue</span>}
              </dd>
            </div>
          </dl>

          <div className="billing-totals">
            <div>
              <span>Subtotal</span>
              <strong>{formatMoney(invoice.subtotal, invoice.currency)}</strong>
            </div>
            <div>
              <span>Total</span>
              <strong>{formatMoney(invoice.total, invoice.currency)}</strong>
            </div>
            <div>
              <span>Paid</span>
              <strong>{formatMoney(invoice.amountPaid, invoice.currency)}</strong>
            </div>
            <div>
              <span>Refunded</span>
              <strong>
                {formatMoney(invoice.refundedAmount, invoice.currency)}
              </strong>
            </div>
            <div className="billing-totals__balance">
              <span>Balance due</span>
              <strong>{formatMoney(invoice.balance, invoice.currency)}</strong>
            </div>
          </div>

          {invoice.notes && (
            <div className="billing-note">
              <strong>Internal note</strong>
              <p>{invoice.notes}</p>
            </div>
          )}

          {invoice.cancellation && (
            <div className="billing-note billing-note--danger">
              <strong>Cancelled {formatDate(invoice.cancellation.at)}</strong>
              <p>{invoice.cancellation.reason}</p>
            </div>
          )}

          <div className="billing-action-row">
            {canIssue && (
              <button
                type="button"
                className="staff-button staff-button--primary"
                onClick={() => setDialog("issue")}
                disabled={busyAction === "issue"}
              >
                <Send size={14} aria-hidden="true" />
                Issue invoice
              </button>
            )}
            {canFollowUp && (
              <button
                type="button"
                className="staff-button staff-button--secondary"
                onClick={() => {
                  setDialog("follow-up");
                  setDialogNote("");
                  setDialogError("");
                }}
              >
                <MessageSquarePlus size={14} aria-hidden="true" />
                Add follow-up
              </button>
            )}
            {canCancel && (
              <button
                type="button"
                className="staff-button staff-button--danger"
                onClick={() => {
                  setDialog("cancel");
                  setDialogNote("");
                  setDialogError("");
                }}
              >
                <Ban size={14} aria-hidden="true" />
                Cancel invoice
              </button>
            )}
          </div>
        </section>

        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Line items</h3>
              <p className="staff-panel__subtitle">
                Consultation and laboratory items are linked to their source.
              </p>
            </div>
          </div>
          <div className="billing-table-wrap">
            <table className="billing-table">
              <thead>
                <tr>
                  <th scope="col">Description</th>
                  <th scope="col">Qty</th>
                  <th scope="col">Unit</th>
                  <th scope="col">Total</th>
                </tr>
              </thead>
              <tbody>
                {invoice.items?.map((item, index) => (
                  <tr key={`${item.description}-${index}`}>
                    <td>
                      <span className="billing-table__strong">
                        {item.description}
                      </span>
                      <span className="billing-table__muted">
                        {item.sourceType === "consultation"
                          ? "Consultation charge"
                          : item.sourceType === "lab_test"
                            ? "Laboratory charge"
                            : "Manual charge"}
                      </span>
                    </td>
                    <td>{item.quantity}</td>
                    <td>{formatMoney(item.unitPrice, invoice.currency)}</td>
                    <td>{formatMoney(item.lineTotal, invoice.currency)}</td>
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
              <p className="staff-panel__subtitle">
                Manual payments recorded against this invoice.
              </p>
            </div>
            <Link className="staff-panel__link" to="/staff/billing/payments">
              All payments
              <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>

          {invoice.payments?.length ? (
            <ul className="billing-mini-list">
              {invoice.payments.map((payment) => (
                <li key={payment.id}>
                  <Link to={`/staff/billing/payments/${payment.id}`}>
                    <div className="billing-mini-list__main">
                      <strong>
                        {formatMoney(payment.amount, payment.currency)}
                      </strong>
                      <span>
                        {payment.receiptNumber || payment.transactionReference}
                      </span>
                    </div>
                    <div className="billing-mini-list__meta">
                      <PaymentStatusBadge status={payment.status} />
                      <span>{formatDate(payment.transactionAt)}</span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <BillingEmpty
              title="No payments recorded"
              description="Record a manual payment to update this invoice balance."
            />
          )}
        </section>

        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Refunds</h3>
              <p className="staff-panel__subtitle">
                Refund requests linked to this invoice.
              </p>
            </div>
            <Link className="staff-panel__link" to="/staff/billing/refunds">
              All refunds
              <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>

          {invoice.refunds?.length ? (
            <ul className="billing-mini-list">
              {invoice.refunds.map((refund) => (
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
                      <span>{formatDate(refund.requestedAt)}</span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <BillingEmpty
              title="No refunds requested"
              description="Refund requests are created from a recorded payment."
            />
          )}
        </section>
      </div>

      <section className="staff-panel">
        <div className="staff-panel__header">
          <div>
            <h3 className="staff-panel__title">Invoice history</h3>
            <p className="staff-panel__subtitle">
              Immutable audit trail for this invoice.
            </p>
          </div>
        </div>
        {invoice.history?.length ? (
          <ol className="billing-history">
            {invoice.history.map((entry, index) => (
              <li key={`${entry.action}-${entry.at}-${index}`}>
                <strong>{entry.action.replaceAll("_", " ")}</strong>
                <span>
                  {entry.actor?.name || "System"} - {formatDateTime(entry.at)}
                </span>
                {entry.note && <p>{entry.note}</p>}
              </li>
            ))}
          </ol>
        ) : (
          <BillingEmpty title="No history yet" />
        )}
      </section>

      <BillingConfirmDialog
        open={dialog === "issue"}
        title="Issue this invoice?"
        description="Issuing makes the invoice visible to the patient and starts the due-date clock. You cannot edit the line items afterwards."
        confirmLabel="Issue invoice"
        busy={busyAction === "issue"}
        onCancel={closeDialog}
        onConfirm={submitIssue}
      />

      <BillingConfirmDialog
        open={dialog === "follow-up" || dialog === "cancel"}
        title={dialog === "cancel" ? "Cancel this invoice?" : "Record a follow-up"}
        description={
          dialog === "cancel"
            ? "Cancellation is allowed only when no net payment remains. Recorded payments must be fully refunded first."
            : "Add an internal note to the invoice history. Follow-ups are never shown to the patient."
        }
        confirmLabel={dialog === "cancel" ? "Cancel invoice" : "Save follow-up"}
        tone={dialog === "cancel" ? "danger" : "primary"}
        busy={dialogBusy}
        onCancel={closeDialog}
        onConfirm={dialog === "cancel" ? submitCancel : submitFollowUp}
      >
        <Field
          label={dialog === "cancel" ? "Cancellation reason" : "Follow-up note"}
          htmlFor="billing-dialog-note"
          required
          error={dialogError}
        >
          <textarea
            id="billing-dialog-note"
            rows={3}
            maxLength={500}
            value={dialogNote}
            onChange={(event) => setDialogNote(event.target.value)}
            placeholder={
              dialog === "cancel"
                ? "Explain why this invoice is being cancelled"
                : "e.g. Patient contacted about the outstanding balance"
            }
          />
        </Field>
      </BillingConfirmDialog>

      <BillingConfirmDialog
        open={dialog === "payment"}
        title="Record a manual payment"
        description={`Outstanding balance: ${formatMoney(
          invoice.balance,
          invoice.currency,
        )}. Never enter card numbers, CVV, UPI PIN or banking credentials.`}
        confirmLabel="Record payment"
        busy={dialogBusy}
        onCancel={closeDialog}
        onConfirm={submitPayment}
      >
        {paymentForm && (
          <>
            {dialogError && (
              <BillingNotice tone="error">{dialogError}</BillingNotice>
            )}
            <div className="billing-form-grid">
              <Field
                label="Amount"
                htmlFor="payment-amount"
                required
                error={fieldErrors.amount}
              >
                <input
                  id="payment-amount"
                  type="number"
                  min="0.01"
                  step="0.01"
                  max={invoice.balance}
                  value={paymentForm.amount}
                  onChange={(event) =>
                    setPaymentForm((form) => ({
                      ...form,
                      amount: event.target.value,
                    }))
                  }
                />
              </Field>
              <Field
                label="Payment method"
                htmlFor="payment-method"
                required
                error={fieldErrors.paymentMethod}
              >
                <select
                  id="payment-method"
                  value={paymentForm.paymentMethod}
                  onChange={(event) =>
                    setPaymentForm((form) => ({
                      ...form,
                      paymentMethod: event.target.value,
                    }))
                  }
                >
                  {PAYMENT_METHOD_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field
                label="Transaction reference"
                hint="Optional. Cash receipts may leave this blank."
                htmlFor="payment-reference"
                error={fieldErrors.transactionReference}
              >
                <input
                  id="payment-reference"
                  type="text"
                  maxLength={120}
                  value={paymentForm.transactionReference}
                  onChange={(event) =>
                    setPaymentForm((form) => ({
                      ...form,
                      transactionReference: event.target.value,
                    }))
                  }
                />
              </Field>
              <Field
                label="Payment date"
                htmlFor="payment-date"
                error={fieldErrors.paidAt}
              >
                <input
                  id="payment-date"
                  type="datetime-local"
                  value={paymentForm.paidAt}
                  onChange={(event) =>
                    setPaymentForm((form) => ({
                      ...form,
                      paidAt: event.target.value,
                    }))
                  }
                />
              </Field>
              <Field
                label="Notes"
                htmlFor="payment-notes"
                error={fieldErrors.notes}
              >
                <textarea
                  id="payment-notes"
                  rows={2}
                  maxLength={500}
                  value={paymentForm.notes}
                  onChange={(event) =>
                    setPaymentForm((form) => ({
                      ...form,
                      notes: event.target.value,
                    }))
                  }
                  placeholder="Optional internal note"
                />
              </Field>
            </div>
          </>
        )}
      </BillingConfirmDialog>
    </div>
  );
}

export default BillingInvoiceDetailPage;
