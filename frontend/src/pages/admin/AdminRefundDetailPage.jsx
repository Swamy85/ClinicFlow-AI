import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

import {
  approveAdminRefund,
  completeAdminRefund,
  failAdminRefund,
  getAdminRefund,
  processAdminRefund,
  rejectAdminRefund,
} from "../../services/adminFinanceService";
import useAuth from "../../hooks/useAuth";
import {
  ADMIN_PERMISSIONS,
  hasAdminPermission,
} from "./adminUserUtils";
import {
  BillingConfirmDialog,
  BillingEmpty,
  BillingError,
  BillingHeader,
  BillingLoading,
  BillingNotice,
  RefundStatusBadge,
  PaymentStatusBadge,
} from "./AdminFinanceComponents";
import {
  getApiError,
  getFieldErrors,
  formatDateTime,
  formatMoney,
  personName,
} from "../staff/billing/billingUtils";
import "../staff/StaffPages.css";
import "../staff/billing/BillingPages.css";
import "./AdminFinancePages.css";

const ACTION_CONFIG = {
  approve: {
    title: "Approve refund",
    description: "Approval records the administrator decision but does not move money. Processing and completion remain separate steps.",
    confirmLabel: "Approve refund",
    tone: "primary",
  },
  reject: {
    title: "Reject refund",
    description: "Rejection is consequential and requires a reason. The requester is notified through the existing refund notification workflow.",
    confirmLabel: "Reject refund",
    tone: "danger",
  },
  process: {
    title: "Start manual processing",
    description: "Move the approved refund to processing. Completion is only possible after this step.",
    confirmLabel: "Start processing",
    tone: "primary",
  },
  complete: {
    title: "Complete refund",
    description: "Only complete after the manual refund has actually been settled. A transaction reference is required and the payment and invoice balances are updated by the existing billing service.",
    confirmLabel: "Complete refund",
    tone: "primary",
  },
  fail: {
    title: "Mark refund as failed",
    description: "Record a failed manual processing attempt. A failure reason is required.",
    confirmLabel: "Mark failed",
    tone: "danger",
  },
};

const Field = ({ label, htmlFor, error, children, hint }) => (
  <div className="billing-field">
    <label htmlFor={htmlFor}>
      {label}
      {hint && <small>{hint}</small>}
    </label>
    {children}
    {error && <p className="billing-field-error" role="alert">{error}</p>}
  </div>
);

function AdminRefundDetailPage() {
  const { refundId } = useParams();
  const { user } = useAuth();
  const [refund, setRefund] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [reference, setReference] = useState("");
  const [reason, setReason] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

  const canApprove = hasAdminPermission(user, ADMIN_PERMISSIONS.FINANCE_REFUNDS_APPROVE);
  const canProcess = hasAdminPermission(user, ADMIN_PERMISSIONS.FINANCE_REFUNDS_PROCESS);

  useEffect(() => {
    let isCurrent = true;

    const load = async () => {
      setLoading(true);
      setError("");

      try {
        const result = await getAdminRefund(refundId);
        if (isCurrent) setRefund(result?.refund || null);
      } catch (requestError) {
        if (isCurrent) {
          setError(getApiError(requestError, "We could not load this refund."));
        }
      } finally {
        if (isCurrent) setLoading(false);
      }
    };

    load();

    return () => {
      isCurrent = false;
    };
  }, [refundId, retryKey]);

  const openDialog = (action) => {
    setDialog(action);
    setNote("");
    setReference("");
    setReason("");
    setFieldErrors({});
    setActionError("");
    setNotice("");
  };

  const closeDialog = () => {
    if (busy) return;
    setDialog(null);
    setFieldErrors({});
  };

  const submitAction = async () => {
    if (!dialog || busy) return;
    const errors = {};

    if ((dialog === "reject" || dialog === "fail") && !reason.trim()) {
      errors.reason = "A reason is required.";
    }
    if (dialog === "complete" && !reference.trim()) {
      errors.reference = "A refund transaction reference is required.";
    }
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setBusy(true);
    setActionError("");

    try {
      let result;
      if (dialog === "approve") {
        result = await approveAdminRefund(refundId, { note: note.trim() });
      } else if (dialog === "reject") {
        result = await rejectAdminRefund(refundId, { reason: reason.trim() });
      } else if (dialog === "process") {
        result = await processAdminRefund(refundId, {
          reference: reference.trim(),
          note: note.trim(),
        });
      } else if (dialog === "complete") {
        result = await completeAdminRefund(refundId, {
          reference: reference.trim(),
          note: note.trim(),
        });
      } else {
        result = await failAdminRefund(refundId, { reason: reason.trim() });
      }

      const successMessages = {
        approve: "Refund approved successfully.",
        reject: "Refund rejected successfully.",
        process: "Refund moved to processing successfully.",
        complete: "Refund completed successfully.",
        fail: "Refund marked as failed successfully.",
      };
      setRefund(result?.refund || refund);
      setNotice(successMessages[dialog]);
      setDialog(null);
    } catch (requestError) {
      const errorsFromServer = getFieldErrors(requestError);
      if (Object.keys(errorsFromServer).length > 0) {
        setFieldErrors(errorsFromServer);
      }
      setActionError(getApiError(requestError, "The refund action could not be completed."));
    } finally {
      setBusy(false);
    }
  };

  const backLink = (
    <Link className="staff-button staff-button--secondary" to="/admin/finance/refunds">
      <ArrowLeft size={14} aria-hidden="true" />
      All refunds
    </Link>
  );

  if (loading && !refund) {
    return (
      <div className="staff-page admin-page admin-finance-page">
        <BillingHeader eyebrow="Refund" title="Refund details">{backLink}</BillingHeader>
        <BillingLoading label="Loading refund details..." />
      </div>
    );
  }

  if (error) {
    return (
      <div className="staff-page admin-page admin-finance-page">
        <BillingHeader eyebrow="Refund" title="Refund details">{backLink}</BillingHeader>
        <BillingError title="We could not load this refund" description={error} onRetry={() => setRetryKey((value) => value + 1)} />
      </div>
    );
  }

  const status = refund?.status;
  const actionButtons = [];

  if (status === "pending_approval" && canApprove) {
    actionButtons.push(
      <button key="approve" type="button" className="staff-button staff-button--primary" onClick={() => openDialog("approve")}>
        Approve
      </button>,
      <button key="reject" type="button" className="staff-button staff-button--danger" onClick={() => openDialog("reject")}>
        Reject
      </button>,
    );
  }

  if (status === "approved" && canProcess) {
    actionButtons.push(
      <button key="process" type="button" className="staff-button staff-button--primary" onClick={() => openDialog("process")}>
        Start processing
      </button>,
    );
  }

  if (status === "processing" && canProcess) {
    actionButtons.push(
      <button key="complete" type="button" className="staff-button staff-button--primary" onClick={() => openDialog("complete")}>
        Complete refund
      </button>,
      <button key="fail" type="button" className="staff-button staff-button--danger" onClick={() => openDialog("fail")}>
        Mark failed
      </button>,
    );
  }

  const config = dialog ? ACTION_CONFIG[dialog] : null;

  return (
    <div className="staff-page admin-page admin-finance-page">
      <BillingHeader
        eyebrow="Refund"
        title={refund?.refundNumber || "Refund details"}
        subtitle="Refund decisions use the existing approval, processing and completion workflow. Every transition is recorded in the financial audit trail."
      >
        {backLink}
      </BillingHeader>

      {notice && <BillingNotice tone="success">{notice}</BillingNotice>}
      {actionError && !dialog && <BillingNotice tone="error">{actionError}</BillingNotice>}

      <div className="staff-grid staff-grid--two">
        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Refund summary</h3>
              <p className="staff-panel__subtitle">Requested, approved and completed amounts are based on recorded lifecycle timestamps.</p>
            </div>
            <RefundStatusBadge status={status} />
          </div>

          <dl className="admin-finance-detail-meta">
            <div><dt>Patient</dt><dd>{personName(refund?.patient)}</dd></div>
            <div>
              <dt>Invoice</dt>
              <dd>
                {refund?.invoice?.id ? (
                  <Link className="billing-table__link" to={`/admin/finance/invoices/${refund.invoice.id}`}>
                    {refund.invoice.invoiceNumber}
                  </Link>
                ) : "Unlinked"}
              </dd>
            </div>
            <div>
              <dt>Payment</dt>
              <dd>
                {refund?.payment?.id ? (
                  <Link className="billing-table__link" to={`/admin/finance/payments/${refund.payment.id}`}>
                    {refund.payment.transactionReference}
                  </Link>
                ) : "Unlinked"}
              </dd>
            </div>
            <div><dt>Currency</dt><dd>{refund?.currency || "INR"}</dd></div>
            <div><dt>Requested by</dt><dd>{refund?.requestedBy?.name || "Not recorded"}</dd></div>
            <div><dt>Requested at</dt><dd>{formatDateTime(refund?.requestedAt)}</dd></div>
          </dl>

          <div className="admin-finance-totals">
            <div>
              <span>Requested amount</span>
              <strong>{formatMoney(refund?.amount, refund?.currency)}</strong>
            </div>
            <div>
              <span>Approved amount</span>
              <strong>{refund?.approvedAt ? formatMoney(refund.amount, refund.currency) : "Not approved"}</strong>
            </div>
            <div>
              <span>Completed amount</span>
              <strong>{refund?.completedAt ? formatMoney(refund.amount, refund.currency) : "Not completed"}</strong>
            </div>
          </div>

          <h4 className="admin-subheading">Reason</h4>
          <p className="admin-finance-muted">{refund?.reason || "No reason recorded."}</p>

          <h4 className="admin-subheading">Lifecycle timestamps</h4>
          <dl className="admin-finance-detail-meta">
            <div><dt>Approved</dt><dd>{formatDateTime(refund?.approvedAt)}</dd></div>
            <div><dt>Rejected</dt><dd>{formatDateTime(refund?.rejectedAt)}</dd></div>
            <div><dt>Processing started</dt><dd>{formatDateTime(refund?.processedAt)}</dd></div>
            <div><dt>Completed</dt><dd>{formatDateTime(refund?.completedAt)}</dd></div>
            <div><dt>Failed</dt><dd>{formatDateTime(refund?.failedAt)}</dd></div>
          </dl>

          {refund?.rejectionReason && <BillingNotice tone="error">Rejection: {refund.rejectionReason}</BillingNotice>}
          {refund?.failureReason && <BillingNotice tone="error">Failure: {refund.failureReason}</BillingNotice>}
          {refund?.processingReference && <BillingNotice tone="info">Processing reference: {refund.processingReference}</BillingNotice>}
          {refund?.completionReference && <BillingNotice tone="success">Completion reference: {refund.completionReference}</BillingNotice>}

          {actionButtons.length > 0 ? (
            <div className="admin-finance-inline-actions">{actionButtons}</div>
          ) : (
            <p className="admin-finance-muted">
              {status === "completed"
                ? "This refund is complete. No further action is available."
                : status === "failed" || status === "rejected" || status === "cancelled"
                  ? "This refund is closed. No further action is available."
                  : "No refund action is available with your current permissions or this refund state."}
            </p>
          )}
        </section>

        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Financial audit trail</h3>
              <p className="staff-panel__subtitle">Existing refund history, including actor and note for each transition.</p>
            </div>
          </div>
          {(refund?.history || []).length === 0 ? (
            <BillingEmpty title="No history recorded" description="Refund history is maintained by the existing billing workflow." />
          ) : (
            <ul className="billing-mini-list">
              {refund.history.map((entry, index) => (
                <li key={`${entry.action}-${index}`}>
                  <div className="billing-mini-list__main">
                    <strong>{entry.action}</strong>
                    <span>{entry.note || entry.actor?.name || "System event"}</span>
                  </div>
                  <div className="billing-mini-list__meta">
                    <small>{entry.actor?.name || "System"}</small>
                    <small>{formatDateTime(entry.at)}</small>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {refund?.payment && (
            <>
              <h4 className="admin-subheading">Payment status</h4>
              <PaymentStatusBadge status={refund.payment.status} />
            </>
          )}
        </section>
      </div>

      <BillingConfirmDialog
        open={Boolean(dialog)}
        title={config?.title || "Refund action"}
        description={config?.description}
        confirmLabel={config?.confirmLabel}
        tone={config?.tone}
        busy={busy}
        onCancel={closeDialog}
        onConfirm={submitAction}
      >
        {dialog === "reject" || dialog === "fail" ? (
          <Field label="Reason" htmlFor="refund-action-reason" error={fieldErrors.reason} hint="Required">
            <textarea
              id="refund-action-reason"
              rows={3}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={300}
            />
          </Field>
        ) : (
          <>
            {(dialog === "process" || dialog === "complete") && (
              <Field
                label="Reference"
                htmlFor="refund-action-reference"
                error={fieldErrors.reference}
                hint={dialog === "complete" ? "Required" : "Optional"}
              >
                <input
                  id="refund-action-reference"
                  type="text"
                  value={reference}
                  onChange={(event) => setReference(event.target.value)}
                  maxLength={120}
                />
              </Field>
            )}
            <Field label="Note" htmlFor="refund-action-note" error={fieldErrors.note} hint="Optional">
              <textarea
                id="refund-action-note"
                rows={3}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={500}
              />
            </Field>
          </>
        )}
        {actionError && <BillingNotice tone="error">{actionError}</BillingNotice>}
      </BillingConfirmDialog>
    </div>
  );
}

export default AdminRefundDetailPage;
