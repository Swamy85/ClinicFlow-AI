import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Pill,
  RefreshCw,
} from "lucide-react";

import {
  dispensePharmacyPrescription,
  getPharmacyPrescription,
} from "../../../services/pharmacyService";
import {
  DispensingStatusBadge,
  Field,
  PharmacyConfirmDialog,
  PharmacyEmpty,
  PharmacyError,
  PharmacyHeader,
  PharmacyLoading,
  PharmacyNotice,
  StockStatusBadge,
} from "./PharmacyComponents";
import {
  doctorName,
  formatDate,
  formatDateTime,
  formatQuantity,
  getApiError,
  newIdempotencyKey,
  personName,
  isWholeNumber,
} from "./pharmacyUtils";
import "../StaffPages.css";
import "./PharmacyPages.css";

const medicationLabel = (item) => {
  const parts = [item.medicationName];
  if (item.strength) parts.push(item.strength);
  return parts.join(" · ");
};

function PharmacyPrescriptionDetailPage() {
  const { prescriptionId } = useParams();
  const [prescription, setPrescription] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [selected, setSelected] = useState({});
  const [notes, setNotes] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogBusy, setDialogBusy] = useState(false);
  const [dialogError, setDialogError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await getPharmacyPrescription(prescriptionId);
      setPrescription(result);
      setSelected({});
    } catch (requestError) {
      setError(
        getApiError(requestError, "We could not load this prescription."),
      );
    } finally {
      setLoading(false);
    }
  }, [prescriptionId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const medications = useMemo(
    () => (prescription?.medications || []).filter((item) => item.canDispense),
    [prescription],
  );

  const selectedItems = useMemo(
    () =>
      medications
        .filter((item) => selected[item.index]?.enabled)
        .map((item) => ({
          index: item.index,
          quantity: selected[item.index]?.quantity ?? "",
        })),
    [medications, selected],
  );

  const toggleItem = (item) => {
    setFieldErrors({});
    setSelected((current) => {
      const existing = current[item.index];
      if (existing?.enabled) {
        const next = { ...current };
        delete next[item.index];
        return next;
      }
      return {
        ...current,
        [item.index]: {
          enabled: true,
          quantity: String(
            Math.min(item.remainingQuantity, item.availableQuantity),
          ),
        },
      };
    });
  };

  const changeQuantity = (item, value) => {
    setFieldErrors((current) => ({ ...current, [item.index]: undefined }));
    setSelected((current) => ({
      ...current,
      [item.index]: {
        enabled: true,
        quantity: value,
      },
    }));
  };

  const validate = () => {
    const errors = {};
    if (selectedItems.length === 0) {
      setActionError("Select at least one medicine to dispense.");
      return null;
    }
    const items = [];
    selectedItems.forEach((entry) => {
      const item = medications.find((row) => row.index === entry.index);
      const quantity = Number(entry.quantity);
      if (!isWholeNumber(entry.quantity)) {
        errors[entry.index] = "Enter a whole number of units.";
      } else if (quantity > item.remainingQuantity) {
        errors[entry.index] = `Only ${item.remainingQuantity} units remain.`;
      } else if (quantity > item.availableQuantity) {
        errors[entry.index] = `Only ${item.availableQuantity} units are available.`;
      } else {
        items.push({ medicationIndex: entry.index, quantity });
      }
    });
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return null;
    return items;
  };

  const openDispenseDialog = () => {
    setActionError("");
    setDialogError("");
    const items = validate();
    if (!items) return;
    setDialogOpen(true);
  };

  const confirmDispense = async () => {
    const items = validate();
    if (!items) {
      setDialogError(
        "Review the selected quantities. Each must be a whole number within the available stock.",
      );
      return;
    }
    setDialogBusy(true);
    setDialogError("");
    try {
      const result = await dispensePharmacyPrescription(prescriptionId, {
        items,
        notes: notes.trim(),
        idempotencyKey: newIdempotencyKey("dispense"),
      });
      setDialogOpen(false);
      setNotice(
        `Dispensing ${result.dispensing.dispensingNumber} recorded successfully.`,
      );
      setNotes("");
      await load();
    } catch (requestError) {
      setDialogError(
        getApiError(requestError, "We could not record this dispensing."),
      );
    } finally {
      setDialogBusy(false);
    }
  };

  const retry = () => {
    load();
  };

  if (loading) {
    return (
      <div className="staff-page">
        <PharmacyHeader
          eyebrow="Prescription"
          title="Prescription details"
          subtitle="Preparing pharmacy-safe prescription data."
        />
        <PharmacyLoading label="Loading prescription..." />
      </div>
    );
  }

  if (error || !prescription) {
    return (
      <div className="staff-page">
        <PharmacyHeader
          eyebrow="Prescription"
          title="Prescription details"
          subtitle="Review prescribed medicines and dispense eligible items."
        />
        <PharmacyError
          title="We could not load this prescription"
          description={error || "The prescription could not be found."}
          onRetry={retry}
        />
      </div>
    );
  }

  const canDispense = Boolean(prescription.canDispense);

  return (
    <div className="staff-page">
      <PharmacyHeader
        eyebrow="Prescription"
        title={prescription.prescriptionNumber}
        subtitle="Review the finalized prescription and record dispensing against available batches."
      >
        <Link
          className="staff-button staff-button--secondary"
          to="/staff/pharmacy/prescriptions"
        >
          <ArrowLeft size={14} aria-hidden="true" />
          Prescription queue
        </Link>
        <button
          type="button"
          className="staff-button staff-button--secondary"
          onClick={retry}
        >
          <RefreshCw size={14} aria-hidden="true" />
          Refresh
        </button>
      </PharmacyHeader>

      {notice && <PharmacyNotice tone="success">{notice}</PharmacyNotice>}
      {actionError && <PharmacyNotice tone="error">{actionError}</PharmacyNotice>}

      <div className="staff-grid staff-grid--halves">
        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Prescription summary</h3>
              <p className="staff-panel__subtitle">
                Clinical content is read-only in the pharmacy workspace.
              </p>
            </div>
            <DispensingStatusBadge status={prescription.dispensingStatus} />
          </div>
          <dl className="pharmacy-summary-grid">
            <div>
              <dt>Patient</dt>
              <dd>
                <strong>{personName(prescription.patient)}</strong>
                <span>{prescription.patient?.phone || "Phone not recorded"}</span>
              </dd>
            </div>
            <div>
              <dt>Prescriber</dt>
              <dd>
                <strong>{doctorName(prescription.doctor)}</strong>
                <span>{prescription.doctor?.designation || "Physician"}</span>
              </dd>
            </div>
            <div>
              <dt>Issued</dt>
              <dd>{formatDate(prescription.issueDate)}</dd>
            </div>
            <div>
              <dt>Valid until</dt>
              <dd>{formatDate(prescription.validUntil)}</dd>
            </div>
            <div>
              <dt>Prescription status</dt>
              <dd className="pharmacy-capitalize">{prescription.status}</dd>
            </div>
            <div>
              <dt>Finalized</dt>
              <dd>{formatDateTime(prescription.finalizedAt)}</dd>
            </div>
          </dl>
          {prescription.dispensingStatusReason && (
            <PharmacyNotice tone="warning">
              {prescription.dispensingStatusReason}
            </PharmacyNotice>
          )}
          {prescription.instructions && (
            <div className="pharmacy-instructions">
              <h4>Prescriber instructions</h4>
              <p>{prescription.instructions}</p>
            </div>
          )}
        </section>

        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Dispensing checklist</h3>
              <p className="staff-panel__subtitle">
                Quantities are validated by the server against stock and the
                prescribed amount.
              </p>
            </div>
          </div>
          {canDispense ? (
            <>
              <ul className="pharmacy-checklist">
                <li>Confirm the patient identity before dispensing.</li>
                <li>
                  Batch allocation uses earliest-expiry-first (FEFO) and never
                  includes expired stock.
                </li>
                <li>
                  Dispensing is recorded against this prescription; the clinical
                  prescription is never modified.
                </li>
                <li>Partial dispensing is allowed for the remaining quantity.</li>
              </ul>
              <Field
                label="Dispensing notes"
                hint="Optional — visible in the dispensing record."
                htmlFor="dispensing-notes"
              >
                <textarea
                  id="dispensing-notes"
                  rows={3}
                  maxLength={500}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Notes about this dispensing event"
                />
              </Field>
              <button
                type="button"
                className="staff-button staff-button--primary"
                onClick={openDispenseDialog}
                disabled={selectedItems.length === 0}
              >
                <Pill size={15} aria-hidden="true" />
                Record dispensing
              </button>
            </>
          ) : (
            <PharmacyNotice tone="info">
              This prescription is not currently dispensable. Review the status
              and medicine availability below.
            </PharmacyNotice>
          )}
        </section>
      </div>

      <section className="staff-panel">
        <div className="staff-panel__header">
          <div>
            <h3 className="staff-panel__title">Prescribed medicines</h3>
            <p className="staff-panel__subtitle">
              Select the medicines to dispense in this event.
            </p>
          </div>
        </div>
        {prescription.medications.length === 0 ? (
          <PharmacyEmpty
            title="No medicines on this prescription"
            description="This prescription has no medication rows."
          />
        ) : (
          <div className="pharmacy-table-wrap">
            <table className="pharmacy-table">
              <caption className="pharmacy-sr-only">
                Prescribed medicines and dispensing availability
              </caption>
              <thead>
                <tr>
                  <th scope="col">
                    <span className="pharmacy-sr-only">Select</span>
                  </th>
                  <th scope="col">Medicine</th>
                  <th scope="col">Prescribed</th>
                  <th scope="col">Dispensed</th>
                  <th scope="col">Remaining</th>
                  <th scope="col">Available stock</th>
                  <th scope="col">Status</th>
                  <th scope="col">Dispense now</th>
                </tr>
              </thead>
              <tbody>
                {prescription.medications.map((item) => {
                  const selectedRow = selected[item.index];
                  return (
                    <tr key={item.index}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`Select ${item.medicationName}`}
                          checked={Boolean(selectedRow?.enabled)}
                          disabled={!item.canDispense}
                          onChange={() => toggleItem(item)}
                        />
                      </td>
                      <td>
                        <span className="pharmacy-table__strong">
                          {medicationLabel(item)}
                        </span>
                        <span className="pharmacy-table__muted">
                          {[item.dosage, item.frequency, item.route]
                            .filter(Boolean)
                            .join(" · ") || "Directions not recorded"}
                        </span>
                        {item.instructions && (
                          <span className="pharmacy-table__muted">
                            {item.instructions}
                          </span>
                        )}
                        <span className="pharmacy-table__muted">
                          {item.medicine
                            ? `Matched inventory: ${item.medicine.name}${
                                item.medicine.strength
                                  ? ` · ${item.medicine.strength}`
                                  : ""
                              }`
                            : "No matching medicine in inventory"}
                        </span>
                      </td>
                      <td>
                        {item.quantityText || "Not recorded"}
                        <span className="pharmacy-table__muted">
                          {item.prescribedQuantity === null
                            ? "Not a whole number"
                            : `${item.prescribedQuantity} units`}
                        </span>
                      </td>
                      <td>{formatQuantity(item.dispensedQuantity, "units")}</td>
                      <td>
                        {item.remainingQuantity === null
                          ? "—"
                          : formatQuantity(item.remainingQuantity, "units")}
                      </td>
                      <td>
                        {item.availableQuantity > 0
                          ? formatQuantity(item.availableQuantity, "units")
                          : "None"}
                        {item.expiredQuantity > 0 && (
                          <span className="pharmacy-table__muted pharmacy-text-warning">
                            {item.expiredQuantity} expired (not counted)
                          </span>
                        )}
                      </td>
                      <td>
                        <StockStatusBadge status={item.stockStatus} />
                      </td>
                      <td>
                        {item.canDispense ? (
                          <Field
                            label={`Quantity for ${item.medicationName}`}
                            error={fieldErrors[item.index]}
                            htmlFor={`quantity-${item.index}`}
                          >
                            <input
                              id={`quantity-${item.index}`}
                              type="number"
                              min="1"
                              max={Math.min(
                                item.remainingQuantity,
                                item.availableQuantity,
                              )}
                              step="1"
                              inputMode="numeric"
                              value={selectedRow?.quantity ?? ""}
                              disabled={!selectedRow?.enabled}
                              onChange={(event) =>
                                changeQuantity(item, event.target.value)
                              }
                            />
                          </Field>
                        ) : (
                          <span className="pharmacy-table__muted">
                            Not dispensable
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {prescription.medications.some(
          (item) => item.eligibleBatches?.length > 0,
        ) && (
          <details className="pharmacy-batches-details">
            <summary>Eligible batches (earliest expiry first)</summary>
            <ul>
              {prescription.medications.map((item) =>
                item.eligibleBatches.map((batch) => (
                  <li key={`${item.index}-${batch.id}`}>
                    <strong>{item.medicationName}</strong> — batch{" "}
                    {batch.batchNumber}, {batch.remainingQuantity} units, expires{" "}
                    {batch.expiryDate}
                  </li>
                )),
              )}
            </ul>
          </details>
        )}
      </section>

      <section className="staff-panel">
        <div className="staff-panel__header">
          <div>
            <h3 className="staff-panel__title">Dispensing history</h3>
            <p className="staff-panel__subtitle">
              Each dispensing event is immutable and recorded separately.
            </p>
          </div>
        </div>
        {prescription.dispensingHistory?.length ? (
          <div className="pharmacy-table-wrap">
            <table className="pharmacy-table">
              <caption className="pharmacy-sr-only">
                Dispensing history for this prescription
              </caption>
              <thead>
                <tr>
                  <th scope="col">Reference</th>
                  <th scope="col">Dispensed</th>
                  <th scope="col">Pharmacist</th>
                  <th scope="col">Items</th>
                  <th scope="col">Total units</th>
                </tr>
              </thead>
              <tbody>
                {prescription.dispensingHistory.map((record) => (
                  <tr key={record.id}>
                    <td>
                      <Link
                        className="pharmacy-link"
                        to={`/staff/pharmacy/dispensings/${record.id}`}
                      >
                        {record.dispensingNumber}
                      </Link>
                    </td>
                    <td>{formatDateTime(record.dispensedAt)}</td>
                    <td>{record.pharmacist?.name || "Pharmacist"}</td>
                    <td>{record.itemCount}</td>
                    <td>{record.totalQuantity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <PharmacyEmpty
            title="Not dispensed yet"
            description="Dispensing events for this prescription will appear here."
          />
        )}
      </section>

      <PharmacyConfirmDialog
        open={dialogOpen}
        title="Record this dispensing?"
        description="Stock will be deducted from the earliest-expiring eligible batches. This action is recorded in the inventory ledger."
        confirmLabel="Record dispensing"
        busy={dialogBusy}
        onCancel={() => {
          if (!dialogBusy) setDialogOpen(false);
        }}
        onConfirm={confirmDispense}
      >
        {dialogError && <PharmacyNotice tone="error">{dialogError}</PharmacyNotice>}
        {selectedItems.length > 0 && (
          <ul className="pharmacy-confirm-list">
            {selectedItems.map((entry) => {
              const item = medications.find(
                (row) => row.index === entry.index,
              );
              return (
                <li key={entry.index}>
                  <CheckCircle2 size={14} aria-hidden="true" />
                  {item?.medicationName} — {entry.quantity} units
                </li>
              );
            })}
          </ul>
        )}
        {!dialogBusy && dialogError === "" && (
          <p className="pharmacy-modal-hint">
            <AlertTriangle size={14} aria-hidden="true" />
            Verify the patient and quantities before confirming.
          </p>
        )}
      </PharmacyConfirmDialog>
    </div>
  );
}

export default PharmacyPrescriptionDetailPage;
