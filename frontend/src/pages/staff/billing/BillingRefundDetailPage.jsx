import { useCallback, useEffect, useState } from "react";
import { Link, useOutletContext, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  PlayCircle,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from "lucide-react";

import {
  approveBillingRefund,
  cancelBillingRefund,
  completeBillingRefund,
  failBillingRefund,
  getBillingRefund,
  processBillingRefund,
  rejectBillingRefund,
} from "../../../services/billingService";
import {
  BillingConfirmDialog,
  BillingEmpty,
  BillingError,
  BillingHeader,
  BillingLoading,
  BillingNotice,
  Field,
  RefundStatusBadge,
} from "./BillingComponents";
import {
  formatDateTime,
  formatMoney,
  getApiError,
  personName,
} from "./billingUtils";
import useAuth from "../../../hooks/useAuth";
import "../StaffPages.css";
import "./BillingPages.css";

const APPROVAL_STATUSES = new Set(["requested", "pending_approval"]);

const ACTION_META = {
  approve: {
    title: "Approve this refund?",
    description:
      "Approval confirms the refund is valid. It does not transfer money or change invoice balances.",
    confirmLabel: "Approve refund",
    fieldLabel: "Approval note (optional)",
    placeholder: "Optional note for the audit trail",
    required: false,
    tone: "primary",
  },
  reject: {
    title: "Reject this refund?",
    description:
      "The requester will be notified. The reserved refundable amount is released back to the payment.",
    confirmLabel: "Reject refund",
    fieldLabel: "Rejection reason",
    placeholder: "Explain why this refund is being rejected",
    required: true,
    tone: "danger",
  },
  process: {
    title: "Start manual processing?",
    description:
      "Mark the refund as being processed. Record the completion only after the money has actually been transferred.",
    confirmLabel: "Start processing",
    fieldLabel: "Processing reference (optional)",
    placeholder: "e.g. Bank batch or internal case number",
    required: false,
    tone: "primary",
  },
  complete: {
    title: "Mark the refund as completed?",
    description:
      "Only do this after the refund has actually been transferred. This permanently updates the payment and invoice balances.",
    confirmLabel: "Complete refund",
    fieldLabel: "Refund transaction reference",
    placeholder: "Bank transfer or transaction reference",
    required: true,
    tone: "primary",
  },
  fail: {
    title: "Record a failed refund?",
    description:
      "Use this when the manual transfer could not be completed. The reserved amount is released and balances are unchanged.",
    confirmLabel: "Record failure",
    fieldLabel: "Failure reason",
    placeholder: "Explain why the transfer failed",
    required: true,
    tone: "danger",
  },
  cancel: {
    title: "Cancel this refund request?",
    description:
      "Only the staff member who requested the refund can cancel it. The reserved amount is released.",
    confirmLabel: "Cancel refund",
    fieldLabel: "Cancellation reason (optional)",
    placeholder: "Optional note for the audit trail",
    required: false,
    tone: "danger",
  },
};

function BillingRefundDetailPage() {
  const { refundId } = useParams();
  const { user } = useAuth();
  const { permissions = [] } = useOutletContext() || {};
  const canApprove = permissions.includes("billing:refund:approve");
  const canProcess = permissions.includes("billing:refund:process");
  const [refund, setRefund] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [dialog, setDialog] = useState(null);
  const [dialogValue, setDialogValue] = useState("");
  const [dialogError, setDialogError] = useState("");
  const [dialogBusy, setDialogBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await getBillingRefund(refundId);
      setRefund(result.refund);
    } catch (requestError) {
      setError(getApiError(requestError, "We could not load this refund."));
    } finally {
      setLoading(false);
    }
  }, [refundId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const refresh = async () => {
    const result = await getBillingRefund(refundId);
    setRefund(result.refund);
  };

  const openDialog = (type) => {
    setDialog(type);
    setDialogValue("");
    setDialogError("");
  };

  const closeDialog = () => {
    if (dialogBusy) return;
    setDialog(null);
    setDialogValue("");
    setDialogError("");
  };

  const submitDialog = async () => {
    if (!dialog) return;
    const meta = ACTION_META[dialog];
    if (meta.required && !dialogValue.trim()) {
      setDialogError(`${meta.fieldLabel} is required.`);
      return;
    }

    setDialogBusy(true);
    setDialogError("");
    setActionError("");
    setNotice("");
    try {
      if (dialog === "approve") {
        await approveBillingRefund(refundId, {
          ...(dialogValue.trim() ? { note: dialogValue.trim() } : {}),
        });
        setNotice(
          "Refund approved. It is now ready for manual processing; no money has been transferred yet.",
        );
      } else if (dialog === "reject") {
        await rejectBillingRefund(refundId, {
          reason: dialogValue.trim(),
        });
        setNotice("Refund rejected and the reserved amount released.");
      } else if (dialog === "process") {
        await processBillingRefund(refundId, {
          ...(dialogValue.trim() ? { reference: dialogValue.trim() } : {}),
        });
        setNotice(
          "Refund is being processed manually. Complete it only after the transfer succeeds.",
        );
      } else if (dialog === "complete") {
        await completeBillingRefund(refundId, {
          reference: dialogValue.trim(),
        });
        setNotice(
          "Refund completed. Payment and invoice balances have been updated.",
        );
      } else if (dialog === "fail") {
        await failBillingRefund(refundId, {
          reason: dialogValue.trim(),
        });
        setNotice("Refund processing failure recorded. Balances are unchanged.");
      } else if (dialog === "cancel") {
        await cancelBillingRefund(refundId, {
          ...(dialogValue.trim() ? { reason: dialogValue.trim() } : {}),
        });
        setNotice("Refund cancelled and the reserved amount released.");
      }
      await refresh();
      setDialog(null);
      setDialogValue("");
    } catch (requestError) {
      setDialogError(
        getApiError(requestError, "We could not complete this refund action."),
      );
    } finally {
      setDialogBusy(false);
    }
  };

  const backLink = (
    <Link
      className="staff-button staff-button--secondary"
      to="/staff/billing/refunds"
    >
      <ArrowLeft size={14} aria-hidden="true" />
      All refunds
    </Link>
  );

  if (loading) {
    return (
      <div className="staff-page">
        <BillingHeader eyebrow="Refund" title="Refund details">
          {backLink}
        </BillingHeader>
        <BillingLoading label="Loading refund details..." />
      </div>
    );
  }

  if (error || !refund) {
    return (
      <div className="staff-page">
        <BillingHeader eyebrow="Refund" title="Refund details">
          {backLink}
        </BillingHeader>
        <BillingError
          title="We could not load this refund"
          description={error}
          onRetry={load}
        />
      </div>
    );
  }

  const isRequester = refund.requestedBy?.id === user?.id;
  const awaitingApproval = APPROVAL_STATUSES.has(refund.status);
  const showApprove = canApprove && awaitingApproval && !isRequester;
  const showProcess = canProcess && refund.status === "approved";
  const showComplete = canProcess && refund.status === "processing";
  const showFail = canProcess && refund.status === "processing";
  const showCancel =
    isRequester && ["requested", "pending_approval", "approved"].includes(
      refund.status,
    );
  const hasActions =
    showApprove ||
    (canApprove && awaitingApproval) ||
    showProcess ||
    showComplete ||
    showCancel;

  const dialogMeta = dialog ? ACTION_META[dialog] : null;

  return (
    <div className="staff-page">
      <BillingHeader
        eyebrow="Refund"
        title={refund.refundNumber}
        subtitle={`${personName(refund.patient)} - ${formatMoney(
          refund.amount,
          refund.currency,
        )}`}
      >
        {backLink}
        <button
          type="button"
          className="staff-button staff-button--secondary"
          onClick={load}
          disabled={loading}
        >
          <RefreshCw size={14} aria-hidden="true" />
          Refresh
        </button>
      </BillingHeader>

      {notice && <BillingNotice tone="success">{notice}</BillingNotice>}
      {actionError && <BillingNotice tone="error">{actionError}</BillingNotice>}

      {isRequester && awaitingApproval && (
        <BillingNotice tone="info">
          You requested this refund, so a different authorised staff member must
          review it. You can only cancel it.
        </BillingNotice>
      )}

      <div className="staff-grid staff-grid--two">
        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Refund summary</h3>
              <p className="staff-panel__subtitle">
                Approval, processing and completion are recorded separately.
              </p>
            </div>
            <RefundStatusBadge status={refund.status} />
          </div>

          <dl className="billing-summary-grid">
            <div>
              <dt>Patient</dt>
              <dd>
                {personName(refund.patient)}
                <span>{refund.patient?.phone || "No phone"}</span>
              </dd>
            </div>
            <div>
              <dt>Payment</dt>
              <dd>
                {refund.payment ? (
                  <Link
                    className="billing-table__link"
                    to={`/staff/billing/payments/${refund.payment.id}`}
                  >
                    {refund.payment.receiptNumber || "Open payment"}
                  </Link>
                ) : (
                  "Not linked"
                )}
                <span>
                  {refund.payment?.transactionReference || "No reference"}
                </span>
              </dd>
            </div>
            <div>
              <dt>Invoice</dt>
              <dd>
                {refund.invoice ? (
                  <Link
                    className="billing-table__link"
                    to={`/staff/billing/invoices/${refund.invoice.id}`}
                  >
                    {refund.invoice.invoiceNumber}
                  </Link>
                ) : (
                  "Not linked"
                )}
              </dd>
            </div>
            <div>
              <dt>Requested</dt>
              <dd>
                {formatDateTime(refund.requestedAt)}
                <span>{refund.requestedBy?.name || "Staff"}</span>
              </dd>
            </div>
          </dl>

          <div className="billing-totals">
            <div className="billing-totals__balance">
              <span>Refund amount</span>
              <strong>{formatMoney(refund.amount, refund.currency)}</strong>
            </div>
          </div>

          <div className="billing-note">
            <strong>Request reason</strong>
            <p>{refund.reason || "No reason recorded."}</p>
          </div>

          {hasActions && (
            <div className="billing-action-row">
              {showApprove && (
                <button
                  type="button"
                  className="staff-button staff-button--primary"
                  onClick={() => openDialog("approve")}
                >
                  <ShieldCheck size={14} aria-hidden="true" />
                  Approve
                </button>
              )}
              {canApprove && awaitingApproval && !isRequester && (
                <button
                  type="button"
                  className="staff-button staff-button--danger"
                  onClick={() => openDialog("reject")}
                >
                  <XCircle size={14} aria-hidden="true" />
                  Reject
                </button>
              )}
              {showProcess && (
                <button
                  type="button"
                  className="staff-button staff-button--primary"
                  onClick={() => openDialog("process")}
                >
                  <PlayCircle size={14} aria-hidden="true" />
                  Start processing
                </button>
              )}
              {showComplete && (
                <button
                  type="button"
                  className="staff-button staff-button--primary"
                  onClick={() => openDialog("complete")}
                >
                  <CheckCircle2 size={14} aria-hidden="true" />
                  Complete refund
                </button>
              )}
              {showFail && (
                <button
                  type="button"
                  className="staff-button staff-button--danger"
                  onClick={() => openDialog("fail")}
                >
                  <XCircle size={14} aria-hidden="true" />
                  Record failure
                </button>
              )}
              {showCancel && (
                <button
                  type="button"
                  className="staff-button staff-button--secondary"
                  onClick={() => openDialog("cancel")}
                >
                  <Ban size={14} aria-hidden="true" />
                  Cancel refund
                </button>
              )}
            </div>
          )}
        </section>

        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Workflow trail</h3>
              <p className="staff-panel__subtitle">
                Approval does not mean the money has been transferred.
              </p>
            </div>
          </div>

          <ol className="billing-timeline">
            <li>
              <span className="billing-timeline__dot" aria-hidden="true" />
              <div>
                <strong>Requested</strong>
                <span>
                  {refund.requestedBy?.name || "Staff"} -{" "}
                  {formatDateTime(refund.requestedAt)}
                </span>
                <p>{refund.reason}</p>
              </div>
            </li>
            {refund.approvedAt && (
              <li>
                <span
                  className="billing-timeline__dot billing-timeline__dot--done"
                  aria-hidden="true"
                />
                <div>
                  <strong>Approved</strong>
                  <span>
                    {refund.approvedBy?.name || "Staff"} -{" "}
                    {formatDateTime(refund.approvedAt)}
                  </span>
                </div>
              </li>
            )}
            {refund.rejectedAt && (
              <li>
                <span
                  className="billing-timeline__dot billing-timeline__dot--danger"
                  aria-hidden="true"
                />
                <div>
                  <strong>Rejected</strong>
                  <span>
                    {refund.rejectedBy?.name || "Staff"} -{" "}
                    {formatDateTime(refund.rejectedAt)}
                  </span>
                  <p>{refund.rejectionReason}</p>
                </div>
              </li>
            )}
            {refund.processedAt && (
              <li>
                <span
                  className="billing-timeline__dot billing-timeline__dot--done"
                  aria-hidden="true"
                />
                <div>
                  <strong>Processing started</strong>
                  <span>
                    {refund.processedBy?.name || "Staff"} -{" "}
                    {formatDateTime(refund.processedAt)}
                  </span>
                  {refund.processingReference && (
                    <p>{refund.processingReference}</p>
                  )}
                </div>
              </li>
            )}
            {refund.completedAt && (
              <li>
                <span
                  className="billing-timeline__dot billing-timeline__dot--done"
                  aria-hidden="true"
                />
                <div>
                  <strong>Completed</strong>
                  <span>
                    {refund.completedBy?.name || "Staff"} -{" "}
                    {formatDateTime(refund.completedAt)}
                  </span>
                  {refund.completionReference && (
                    <p>Reference: {refund.completionReference}</p>
                  )}
                </div>
              </li>
            )}
            {refund.failedAt && (
              <li>
                <span
                  className="billing-timeline__dot billing-timeline__dot--danger"
                  aria-hidden="true"
                />
                <div>
                  <strong>Failed</strong>
                  <span>
                    {refund.failedBy?.name || "Staff"} -{" "}
                    {formatDateTime(refund.failedAt)}
                  </span>
                  <p>{refund.failureReason}</p>
                </div>
              </li>
            )}
          </ol>
        </section>
      </div>

      <section className="staff-panel">
        <div className="staff-panel__header">
          <div>
            <h3 className="staff-panel__title">Audit history</h3>
            <p className="staff-panel__subtitle">
              Immutable record of every refund transition.
            </p>
          </div>
        </div>
        {refund.history?.length ? (
          <ol className="billing-history">
            {refund.history.map((entry, index) => (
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
        open={Boolean(dialog)}
        title={dialogMeta?.title || "Refund action"}
        description={dialogMeta?.description}
        confirmLabel={dialogMeta?.confirmLabel || "Confirm"}
        tone={dialogMeta?.tone || "primary"}
        busy={dialogBusy}
        onCancel={closeDialog}
        onConfirm={submitDialog}
      >
        {dialogMeta && (
          <>
            {dialogError && (
              <BillingNotice tone="error">{dialogError}</BillingNotice>
            )}
            <Field
              label={dialogMeta.fieldLabel}
              htmlFor="refund-action-note"
              required={dialogMeta.required}
              hint={
                dialog === "complete"
                  ? "Required. Use the reference from the actual transfer."
                  : undefined
              }
            >
              <textarea
                id="refund-action-note"
                rows={3}
                maxLength={500}
                value={dialogValue}
                onChange={(event) => setDialogValue(event.target.value)}
                placeholder={dialogMeta.placeholder}
              />
            </Field>
          </>
        )}
      </BillingConfirmDialog>
    </div>
  );
}

export default BillingRefundDetailPage;
