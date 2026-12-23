import { useCallback, useEffect, useState } from "react";
import { Link, useOutletContext, useParams } from "react-router-dom";
import { ArrowLeft, RefreshCw, SlidersHorizontal } from "lucide-react";

import {
  adjustPharmacyStock,
  getPharmacyBatch,
} from "../../../services/pharmacyService";
import {
  BatchStatusBadge,
  Field,
  PharmacyConfirmDialog,
  PharmacyEmpty,
  PharmacyError,
  PharmacyHeader,
  PharmacyLoading,
  PharmacyNotice,
} from "./PharmacyComponents";
import {
  STOCK_TRANSACTION_LABELS,
  formatDateTime,
  getApiError,
  getFieldErrors,
  labelFor,
} from "./pharmacyUtils";
import "../StaffPages.css";
import "./PharmacyPages.css";

function PharmacyBatchDetailPage() {
  const { batchId } = useParams();
  const { permissions = [] } = useOutletContext() || {};
  const canAdjust = permissions.includes("pharmacy:stock:adjust");

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogBusy, setDialogBusy] = useState(false);
  const [dialogError, setDialogError] = useState("");
  const [formErrors, setFormErrors] = useState({});
  const [form, setForm] = useState({
    type: "adjustment_decrease",
    quantity: "",
    reason: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setData(await getPharmacyBatch(batchId));
    } catch (requestError) {
      setError(getApiError(requestError, "We could not load this batch."));
    } finally {
      setLoading(false);
    }
  }, [batchId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const batch = data?.batch;

  const openAdjust = () => {
    setForm({ type: "adjustment_decrease", quantity: "", reason: "" });
    setFormErrors({});
    setDialogError("");
    setDialogOpen(true);
  };

  const changeField = (field, value) => {
    setFormErrors((current) => ({ ...current, [field]: undefined }));
    setForm((current) => ({ ...current, [field]: value }));
  };

  const submitAdjust = async () => {
    const errors = {};
    if (!form.quantity || Number(form.quantity) < 1) {
      errors.quantity = "Enter a whole quantity of at least 1.";
    }
    if (!form.reason.trim()) {
      errors.reason = "A reason is required for every adjustment.";
    }
    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }
    setDialogBusy(true);
    setDialogError("");
    try {
      const result = await adjustPharmacyStock({
        batchId,
        type: form.type,
        quantity: Number(form.quantity),
        reason: form.reason.trim(),
      });
      setDialogOpen(false);
      setNotice(
        `Stock adjusted. This batch now holds ${result.batch.remainingQuantity} units.`,
      );
      load();
    } catch (requestError) {
      setFormErrors(getFieldErrors(requestError));
      setDialogError(
        getApiError(requestError, "We could not adjust this batch."),
      );
    } finally {
      setDialogBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="staff-page">
        <PharmacyHeader
          eyebrow="Batch"
          title="Batch details"
          subtitle="Loading batch stock and movement history."
        />
        <PharmacyLoading label="Loading batch..." />
      </div>
    );
  }

  if (error || !batch) {
    return (
      <div className="staff-page">
        <PharmacyHeader
          eyebrow="Batch"
          title="Batch details"
          subtitle="Review expiry, remaining stock and ledger movements."
        />
        <PharmacyError
          title="We could not load this batch"
          description={error || "The batch could not be found."}
          onRetry={load}
        />
      </div>
    );
  }

  const adjustmentOptions = [
    { value: "adjustment_increase", label: "Adjustment increase" },
    { value: "adjustment_decrease", label: "Adjustment decrease" },
    { value: "damaged_removal", label: "Damaged stock removal" },
    ...(batch.status === "expired"
      ? [{ value: "expired_removal", label: "Expired stock removal" }]
      : []),
  ];

  return (
    <div className="staff-page">
      <PharmacyHeader
        eyebrow="Batch"
        title={batch.batchNumber}
        subtitle={`${batch.medicine?.name || "Medicine"}${
          batch.medicine?.strength ? ` · ${batch.medicine.strength}` : ""
        }`}
      >
        <Link className="staff-button staff-button--secondary" to="/staff/pharmacy/batches">
          <ArrowLeft size={14} aria-hidden="true" />
          All batches
        </Link>
        {batch.medicine?.id && (
          <Link
            className="staff-button staff-button--secondary"
            to={`/staff/pharmacy/inventory/${batch.medicine.id}`}
          >
            Open medicine
          </Link>
        )}
        {canAdjust && batch.remainingQuantity > 0 && (
          <button
            type="button"
            className="staff-button staff-button--primary"
            onClick={openAdjust}
          >
            <SlidersHorizontal size={14} aria-hidden="true" />
            Adjust stock
          </button>
        )}
        <button
          type="button"
          className="staff-button staff-button--secondary"
          onClick={load}
        >
          <RefreshCw size={14} aria-hidden="true" />
          Refresh
        </button>
      </PharmacyHeader>

      {notice && <PharmacyNotice tone="success">{notice}</PharmacyNotice>}

      <div className="staff-grid staff-grid--halves">
        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Batch profile</h3>
              <p className="staff-panel__subtitle">
                Received stock and expiry information.
              </p>
            </div>
            <BatchStatusBadge status={batch.status} />
          </div>
          <dl className="pharmacy-summary-grid">
            <div>
              <dt>Medicine</dt>
              <dd>
                <strong>{batch.medicine?.name || "Medicine"}</strong>
                <span>{batch.medicine?.strength || "Strength not recorded"}</span>
              </dd>
            </div>
            <div>
              <dt>Received quantity</dt>
              <dd>{batch.receivedQuantity}</dd>
            </div>
            <div>
              <dt>Remaining quantity</dt>
              <dd className="pharmacy-table__strong">{batch.remainingQuantity}</dd>
            </div>
            <div>
              <dt>Expiry date</dt>
              <dd>
                {batch.expiryDate}
                {batch.daysToExpiry !== null && (
                  <span>
                    {batch.daysToExpiry < 0
                      ? `${Math.abs(batch.daysToExpiry)} days expired`
                      : `${batch.daysToExpiry} days remaining`}
                  </span>
                )}
              </dd>
            </div>
            <div>
              <dt>Manufactured</dt>
              <dd>{batch.manufacturingDate || "Not recorded"}</dd>
            </div>
            <div>
              <dt>Received</dt>
              <dd>{formatDateTime(batch.receivedAt)}</dd>
            </div>
            <div>
              <dt>Received by</dt>
              <dd>{batch.receivedBy?.name || "Pharmacist"}</dd>
            </div>
            <div>
              <dt>Supplier reference</dt>
              <dd>{batch.supplierReference || "Not recorded"}</dd>
            </div>
          </dl>
          {batch.notes && (
            <div className="pharmacy-instructions">
              <h4>Batch notes</h4>
              <p>{batch.notes}</p>
            </div>
          )}
          {batch.status === "expired" && batch.remainingQuantity > 0 && (
            <PharmacyNotice tone="warning">
              This batch has expired and is excluded from available stock. Record
              an expired-stock removal after disposal.
            </PharmacyNotice>
          )}
        </section>

        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Batch movement history</h3>
              <p className="staff-panel__subtitle">
                Append-only ledger. Corrections are new transactions.
              </p>
            </div>
          </div>
          {data?.transactions?.length ? (
            <div className="pharmacy-table-wrap">
              <table className="pharmacy-table">
                <caption className="pharmacy-sr-only">
                  Stock movements for this batch
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Movement</th>
                    <th scope="col">Quantity</th>
                    <th scope="col">Balance after</th>
                    <th scope="col">Recorded</th>
                  </tr>
                </thead>
                <tbody>
                  {data.transactions.map((transaction) => (
                    <tr key={transaction.id}>
                      <td>
                        {labelFor(STOCK_TRANSACTION_LABELS, transaction.type)}
                        <span className="pharmacy-table__muted">
                          {transaction.reason}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`pharmacy-direction pharmacy-direction--${transaction.direction}`}
                        >
                          {transaction.direction === "out" ? "−" : "+"}
                          {transaction.quantity}
                        </span>
                      </td>
                      <td>{transaction.batchBalanceAfter}</td>
                      <td>{formatDateTime(transaction.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <PharmacyEmpty
              title="No movements recorded"
              description="Ledger entries for this batch will appear here."
            />
          )}
        </section>
      </div>

      <PharmacyConfirmDialog
        open={dialogOpen}
        title="Adjust batch stock"
        description="Adjustments are appended to the ledger with your identity and reason."
        confirmLabel="Record adjustment"
        tone="danger"
        busy={dialogBusy}
        onCancel={() => {
          if (!dialogBusy) setDialogOpen(false);
        }}
        onConfirm={submitAdjust}
      >
        {dialogError && <PharmacyNotice tone="error">{dialogError}</PharmacyNotice>}
        <div className="pharmacy-form-grid">
          <Field label="Adjustment type" required htmlFor="batch-adjust-type">
            <select
              id="batch-adjust-type"
              value={form.type}
              onChange={(event) => changeField("type", event.target.value)}
            >
              {adjustmentOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label="Quantity"
            required
            error={formErrors.quantity}
            htmlFor="batch-adjust-quantity"
          >
            <input
              id="batch-adjust-quantity"
              type="number"
              min="1"
              step="1"
              value={form.quantity}
              onChange={(event) => changeField("quantity", event.target.value)}
            />
          </Field>
          <Field
            label="Reason"
            required
            error={formErrors.reason}
            htmlFor="batch-adjust-reason"
          >
            <textarea
              id="batch-adjust-reason"
              rows={2}
              maxLength={300}
              value={form.reason}
              onChange={(event) => changeField("reason", event.target.value)}
            />
          </Field>
        </div>
      </PharmacyConfirmDialog>
    </div>
  );
}

export default PharmacyBatchDetailPage;
