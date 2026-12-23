import { useCallback, useEffect, useState } from "react";
import { Link, useOutletContext, useParams } from "react-router-dom";
import {
  ArrowLeft,
  CalendarPlus,
  ClipboardList,
  Pencil,
  RefreshCw,
  SlidersHorizontal,
} from "lucide-react";

import {
  adjustPharmacyStock,
  getPharmacyMedicine,
  receivePharmacyStock,
  updatePharmacyMedicine,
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
  ADJUSTMENT_TYPE_OPTIONS,
  DOSAGE_FORM_OPTIONS,
  MEDICINE_CATEGORY_LABELS,
  MEDICINE_CATEGORY_OPTIONS,
  MEDICINE_UNIT_OPTIONS,
  STOCK_TRANSACTION_LABELS,
  dateInputToIso,
  formatDateTime,
  formatQuantity,
  getApiError,
  getFieldErrors,
  labelFor,
  toDateInput,
} from "./pharmacyUtils";
import "../StaffPages.css";
import "./PharmacyPages.css";

function PharmacyMedicineDetailPage() {
  const { medicineId } = useParams();
  const { permissions = [] } = useOutletContext() || {};
  const canManageCatalog =
    permissions.includes("pharmacy:batch:manage") &&
    permissions.includes("pharmacy:threshold:manage");
  const canReceive = permissions.includes("pharmacy:stock:receive");
  const canAdjust = permissions.includes("pharmacy:stock:adjust");

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [dialog, setDialog] = useState(null);
  const [dialogBusy, setDialogBusy] = useState(false);
  const [dialogError, setDialogError] = useState("");
  const [formErrors, setFormErrors] = useState({});
  const [editForm, setEditForm] = useState(null);
  const [receiveForm, setReceiveForm] = useState(null);
  const [adjustForm, setAdjustForm] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await getPharmacyMedicine(medicineId);
      setData(result);
    } catch (requestError) {
      setError(
        getApiError(requestError, "We could not load this medicine."),
      );
    } finally {
      setLoading(false);
    }
  }, [medicineId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const medicine = data?.medicine;

  const openEdit = () => {
    setEditForm({
      name: medicine.name || "",
      genericName: medicine.genericName || "",
      brandName: medicine.brandName || "",
      sku: medicine.sku || "",
      category: medicine.category || "analgesic",
      dosageForm: medicine.dosageForm || "tablet",
      strength: medicine.strength || "",
      unit: medicine.unit || "tablet",
      manufacturer: medicine.manufacturer || "",
      reorderLevel: String(medicine.reorderLevel ?? 0),
      status: medicine.status || "active",
    });
    setFormErrors({});
    setDialogError("");
    setDialog("edit");
  };

  const openReceive = () => {
    setReceiveForm({
      batchNumber: "",
      quantity: "",
      manufacturingDate: "",
      expiryDate: "",
      supplierReference: "",
      notes: "",
    });
    setFormErrors({});
    setDialogError("");
    setDialog("receive");
  };

  const openAdjust = (batch) => {
    setAdjustForm({
      batchId: batch.id,
      batchNumber: batch.batchNumber,
      type: "adjustment_decrease",
      quantity: "",
      reason: "",
    });
    setFormErrors({});
    setDialogError("");
    setDialog("adjust");
  };

  const closeDialog = () => {
    if (dialogBusy) return;
    setDialog(null);
    setDialogError("");
    setFormErrors({});
  };

  const changeField = (setter, field, value) => {
    setFormErrors((current) => ({ ...current, [field]: undefined }));
    setter((current) => ({ ...current, [field]: value }));
  };

  const submitEdit = async () => {
    const errors = {};
    if (!editForm.name.trim()) errors.name = "Medicine name is required.";
    if (!editForm.reorderLevel || Number(editForm.reorderLevel) < 0) {
      errors.reorderLevel = "Enter a reorder level of 0 or more.";
    }
    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }
    setDialogBusy(true);
    setDialogError("");
    try {
      const payload = {
        name: editForm.name.trim(),
        category: editForm.category,
        dosageForm: editForm.dosageForm,
        unit: editForm.unit,
        reorderLevel: Number(editForm.reorderLevel),
        status: editForm.status,
      };
      if (editForm.genericName.trim()) payload.genericName = editForm.genericName.trim();
      if (editForm.brandName.trim()) payload.brandName = editForm.brandName.trim();
      if (editForm.sku.trim()) payload.sku = editForm.sku.trim();
      if (editForm.strength.trim()) payload.strength = editForm.strength.trim();
      if (editForm.manufacturer.trim()) {
        payload.manufacturer = editForm.manufacturer.trim();
      }
      await updatePharmacyMedicine(medicineId, payload);
      setDialog(null);
      setNotice("Medicine details were updated.");
      load();
    } catch (requestError) {
      setFormErrors(getFieldErrors(requestError));
      setDialogError(
        getApiError(requestError, "We could not update this medicine."),
      );
    } finally {
      setDialogBusy(false);
    }
  };

  const submitReceive = async () => {
    const errors = {};
    if (!receiveForm.batchNumber.trim()) {
      errors.batchNumber = "Batch number is required.";
    }
    if (!receiveForm.quantity || Number(receiveForm.quantity) < 1) {
      errors.quantity = "Enter a whole quantity of at least 1.";
    }
    if (!receiveForm.expiryDate) {
      errors.expiryDate = "Expiry date is required.";
    } else if (
      new Date(`${receiveForm.expiryDate}T00:00:00`).getTime() <= Date.now()
    ) {
      errors.expiryDate = "Expired stock cannot be received.";
    }
    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }
    setDialogBusy(true);
    setDialogError("");
    try {
      const payload = {
        batchNumber: receiveForm.batchNumber.trim(),
        quantity: Number(receiveForm.quantity),
        expiryDate: dateInputToIso(receiveForm.expiryDate),
      };
      if (receiveForm.manufacturingDate) {
        payload.manufacturingDate = dateInputToIso(receiveForm.manufacturingDate);
      }
      if (receiveForm.supplierReference.trim()) {
        payload.supplierReference = receiveForm.supplierReference.trim();
      }
      if (receiveForm.notes.trim()) payload.notes = receiveForm.notes.trim();
      const result = await receivePharmacyStock(medicineId, payload);
      setDialog(null);
      setNotice(
        `${result.batch.remainingQuantity} units received in batch ${result.batch.batchNumber}.`,
      );
      load();
    } catch (requestError) {
      setFormErrors(getFieldErrors(requestError));
      setDialogError(
        getApiError(requestError, "We could not receive this stock."),
      );
    } finally {
      setDialogBusy(false);
    }
  };

  const submitAdjust = async () => {
    const errors = {};
    if (!adjustForm.quantity || Number(adjustForm.quantity) < 1) {
      errors.quantity = "Enter a whole quantity of at least 1.";
    }
    if (!adjustForm.reason.trim()) {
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
        batchId: adjustForm.batchId,
        type: adjustForm.type,
        quantity: Number(adjustForm.quantity),
        reason: adjustForm.reason.trim(),
      });
      setDialog(null);
      setNotice(
        `Stock adjusted. Batch ${result.batch.batchNumber} now holds ${result.batch.remainingQuantity} units.`,
      );
      load();
    } catch (requestError) {
      setFormErrors(getFieldErrors(requestError));
      setDialogError(
        getApiError(requestError, "We could not adjust this stock."),
      );
    } finally {
      setDialogBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="staff-page">
        <PharmacyHeader
          eyebrow="Inventory"
          title="Medicine details"
          subtitle="Loading medicine stock and batches."
        />
        <PharmacyLoading label="Loading medicine..." />
      </div>
    );
  }

  if (error || !medicine) {
    return (
      <div className="staff-page">
        <PharmacyHeader
          eyebrow="Inventory"
          title="Medicine details"
          subtitle="Manage medicine details, stock receipts and batch adjustments."
        />
        <PharmacyError
          title="We could not load this medicine"
          description={error || "The medicine could not be found."}
          onRetry={load}
        />
      </div>
    );
  }

  const adjustTitle =
    adjustForm?.type === "adjustment_increase"
      ? "Increase stock for this batch"
      : adjustForm?.type === "expired_removal"
        ? "Remove expired stock"
        : adjustForm?.type === "damaged_removal"
          ? "Remove damaged stock"
          : "Decrease stock for this batch";

  return (
    <div className="staff-page">
      <PharmacyHeader
        eyebrow="Inventory"
        title={`${medicine.name}${medicine.strength ? ` · ${medicine.strength}` : ""}`}
        subtitle="Batch-controlled stock with an append-only movement ledger."
      >
        <Link
          className="staff-button staff-button--secondary"
          to="/staff/pharmacy/inventory"
        >
          <ArrowLeft size={14} aria-hidden="true" />
          Inventory
        </Link>
        {canManageCatalog && (
          <button
            type="button"
            className="staff-button staff-button--secondary"
            onClick={openEdit}
          >
            <Pencil size={14} aria-hidden="true" />
            Edit medicine
          </button>
        )}
        {canReceive && (
          <button
            type="button"
            className="staff-button staff-button--primary"
            onClick={openReceive}
          >
            <CalendarPlus size={14} aria-hidden="true" />
            Receive stock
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
              <h3 className="staff-panel__title">Medicine profile</h3>
              <p className="staff-panel__subtitle">
                Catalog details used to match prescriptions.
              </p>
            </div>
            <span
              className={`staff-badge staff-badge--${
                medicine.status === "active" ? "completed" : "neutral"
              }`}
            >
              {medicine.status === "active" ? "Active" : "Inactive"}
            </span>
          </div>
          <dl className="pharmacy-summary-grid">
            <div>
              <dt>Category</dt>
              <dd>{labelFor(MEDICINE_CATEGORY_LABELS, medicine.category)}</dd>
            </div>
            <div>
              <dt>Dosage form</dt>
              <dd className="pharmacy-capitalize">{medicine.dosageForm || "—"}</dd>
            </div>
            <div>
              <dt>Strength</dt>
              <dd>{medicine.strength || "Not recorded"}</dd>
            </div>
            <div>
              <dt>Dispensing unit</dt>
              <dd>{medicine.unit || "—"}</dd>
            </div>
            <div>
              <dt>Generic name</dt>
              <dd>{medicine.genericName || "Not recorded"}</dd>
            </div>
            <div>
              <dt>Brand name</dt>
              <dd>{medicine.brandName || "Not recorded"}</dd>
            </div>
            <div>
              <dt>Medicine code</dt>
              <dd>{medicine.sku || "Not recorded"}</dd>
            </div>
            <div>
              <dt>Manufacturer</dt>
              <dd>{medicine.manufacturer || "Not recorded"}</dd>
            </div>
          </dl>
        </section>

        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Stock position</h3>
              <p className="staff-panel__subtitle">
                Expired stock is excluded from available quantities.
              </p>
            </div>
          </div>
          <dl className="pharmacy-summary-grid">
            <div>
              <dt>Available stock</dt>
              <dd>
                <strong>
                  {formatQuantity(medicine.availableStock ?? 0, medicine.unit)}
                </strong>
              </dd>
            </div>
            <div>
              <dt>Expired stock</dt>
              <dd>
                <span
                  className={
                    medicine.expiredStock > 0 ? "pharmacy-text-warning" : ""
                  }
                >
                  {formatQuantity(medicine.expiredStock ?? 0, medicine.unit)}
                </span>
              </dd>
            </div>
            <div>
              <dt>Reorder level</dt>
              <dd>{formatQuantity(medicine.reorderLevel, medicine.unit)}</dd>
            </div>
            <div>
              <dt>Batches</dt>
              <dd>{medicine.batchCount ?? 0}</dd>
            </div>
          </dl>
          {medicine.isLowStock && (
            <PharmacyNotice tone="warning">
              This medicine is at or below its reorder level. Receive new stock
              to resolve the low-stock alert.
            </PharmacyNotice>
          )}
        </section>
      </div>

      <section className="staff-panel">
        <div className="staff-panel__header">
          <div>
            <h3 className="staff-panel__title">Batches</h3>
            <p className="staff-panel__subtitle">
              Sorted by earliest expiry. Adjustments require a reason.
            </p>
          </div>
          <Link
            className="staff-panel__link"
            to={`/staff/pharmacy/batches?medicineId=${medicineId}`}
          >
            <ClipboardList size={14} aria-hidden="true" />
            Batch ledger
          </Link>
        </div>
        {data?.batches?.length ? (
          <div className="pharmacy-table-wrap">
            <table className="pharmacy-table">
              <caption className="pharmacy-sr-only">
                Medicine batches with expiry and remaining quantity
              </caption>
              <thead>
                <tr>
                  <th scope="col">Batch</th>
                  <th scope="col">Received</th>
                  <th scope="col">Remaining</th>
                  <th scope="col">Expiry</th>
                  <th scope="col">Status</th>
                  <th scope="col">Received by</th>
                  <th scope="col">
                    <span className="pharmacy-sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.batches.map((batch) => (
                  <tr key={batch.id}>
                    <td>
                      <Link
                        className="pharmacy-link"
                        to={`/staff/pharmacy/batches/${batch.id}`}
                      >
                        {batch.batchNumber}
                      </Link>
                      {batch.supplierReference && (
                        <span className="pharmacy-table__muted">
                          {batch.supplierReference}
                        </span>
                      )}
                    </td>
                    <td>{batch.receivedQuantity}</td>
                    <td className="pharmacy-table__strong">
                      {batch.remainingQuantity}
                    </td>
                    <td>
                      {batch.expiryDate}
                      {batch.daysToExpiry !== null &&
                        batch.daysToExpiry >= 0 &&
                        batch.daysToExpiry <= 30 && (
                          <span className="pharmacy-table__muted pharmacy-text-warning">
                            {batch.daysToExpiry} days left
                          </span>
                        )}
                    </td>
                    <td>
                      <BatchStatusBadge status={batch.status} />
                    </td>
                    <td>{batch.receivedBy?.name || "Pharmacist"}</td>
                    <td>
                      <div className="pharmacy-row-actions">
                        <Link
                          className="staff-button staff-button--secondary staff-button--small"
                          to={`/staff/pharmacy/batches/${batch.id}`}
                        >
                          View
                        </Link>
                        {canAdjust && batch.remainingQuantity > 0 && (
                          <button
                            type="button"
                            className="staff-button staff-button--ghost staff-button--small"
                            onClick={() => openAdjust(batch)}
                          >
                            <SlidersHorizontal size={13} aria-hidden="true" />
                            Adjust
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <PharmacyEmpty
            title="No batches received"
            description="Receive stock to create the first batch for this medicine."
          />
        )}
      </section>

      <section className="staff-panel">
        <div className="staff-panel__header">
          <div>
            <h3 className="staff-panel__title">Recent stock movements</h3>
            <p className="staff-panel__subtitle">
              Append-only ledger entries for this medicine.
            </p>
          </div>
          <Link
            className="staff-panel__link"
            to={`/staff/pharmacy/stock?medicineId=${medicineId}`}
          >
            Open full ledger
          </Link>
        </div>
        {data?.recentTransactions?.length ? (
          <div className="pharmacy-table-wrap">
            <table className="pharmacy-table">
              <caption className="pharmacy-sr-only">
                Recent stock movements for this medicine
              </caption>
              <thead>
                <tr>
                  <th scope="col">Movement</th>
                  <th scope="col">Batch</th>
                  <th scope="col">Quantity</th>
                  <th scope="col">Balance after</th>
                  <th scope="col">Recorded</th>
                  <th scope="col">By</th>
                </tr>
              </thead>
              <tbody>
                {data.recentTransactions.map((transaction) => (
                  <tr key={transaction.id}>
                    <td>
                      {labelFor(STOCK_TRANSACTION_LABELS, transaction.type)}
                      <span className="pharmacy-table__muted">
                        {transaction.reason}
                      </span>
                    </td>
                    <td>{transaction.batch?.batchNumber || "—"}</td>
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
                    <td>{transaction.actor?.name || "Pharmacist"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <PharmacyEmpty
            title="No stock movements"
            description="Receipts and adjustments will appear in the ledger."
          />
        )}
      </section>

      <PharmacyConfirmDialog
        open={dialog === "edit"}
        title="Edit medicine details"
        description="Catalog updates do not change historical dispensing records."
        confirmLabel="Save changes"
        busy={dialogBusy}
        onCancel={closeDialog}
        onConfirm={submitEdit}
      >
        {dialogError && <PharmacyNotice tone="error">{dialogError}</PharmacyNotice>}
        {editForm && (
          <div className="pharmacy-form-grid">
            <Field
              label="Medicine name"
              required
              error={formErrors.name}
              htmlFor="edit-name"
            >
              <input
                id="edit-name"
                type="text"
                value={editForm.name}
                maxLength={160}
                onChange={(event) =>
                  changeField(setEditForm, "name", event.target.value)
                }
              />
            </Field>
            <Field label="Generic name" htmlFor="edit-generic">
              <input
                id="edit-generic"
                type="text"
                value={editForm.genericName}
                maxLength={160}
                onChange={(event) =>
                  changeField(setEditForm, "genericName", event.target.value)
                }
              />
            </Field>
            <Field label="Brand name" htmlFor="edit-brand">
              <input
                id="edit-brand"
                type="text"
                value={editForm.brandName}
                maxLength={160}
                onChange={(event) =>
                  changeField(setEditForm, "brandName", event.target.value)
                }
              />
            </Field>
            <Field label="Medicine code (SKU)" htmlFor="edit-sku">
              <input
                id="edit-sku"
                type="text"
                value={editForm.sku}
                maxLength={40}
                onChange={(event) =>
                  changeField(setEditForm, "sku", event.target.value)
                }
              />
            </Field>
            <Field label="Category" required htmlFor="edit-category">
              <select
                id="edit-category"
                value={editForm.category}
                onChange={(event) =>
                  changeField(setEditForm, "category", event.target.value)
                }
              >
                {MEDICINE_CATEGORY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Dosage form" required htmlFor="edit-form">
              <select
                id="edit-form"
                value={editForm.dosageForm}
                onChange={(event) =>
                  changeField(setEditForm, "dosageForm", event.target.value)
                }
              >
                {DOSAGE_FORM_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Strength" htmlFor="edit-strength">
              <input
                id="edit-strength"
                type="text"
                value={editForm.strength}
                maxLength={80}
                onChange={(event) =>
                  changeField(setEditForm, "strength", event.target.value)
                }
              />
            </Field>
            <Field label="Dispensing unit" required htmlFor="edit-unit">
              <select
                id="edit-unit"
                value={editForm.unit}
                onChange={(event) =>
                  changeField(setEditForm, "unit", event.target.value)
                }
              >
                {MEDICINE_UNIT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Manufacturer" htmlFor="edit-manufacturer">
              <input
                id="edit-manufacturer"
                type="text"
                value={editForm.manufacturer}
                maxLength={160}
                onChange={(event) =>
                  changeField(setEditForm, "manufacturer", event.target.value)
                }
              />
            </Field>
            <Field
              label="Reorder level"
              required
              error={formErrors.reorderLevel}
              htmlFor="edit-reorder"
            >
              <input
                id="edit-reorder"
                type="number"
                min="0"
                step="1"
                value={editForm.reorderLevel}
                onChange={(event) =>
                  changeField(setEditForm, "reorderLevel", event.target.value)
                }
              />
            </Field>
            <Field label="Status" required htmlFor="edit-status">
              <select
                id="edit-status"
                value={editForm.status}
                onChange={(event) =>
                  changeField(setEditForm, "status", event.target.value)
                }
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </Field>
          </div>
        )}
      </PharmacyConfirmDialog>

      <PharmacyConfirmDialog
        open={dialog === "receive"}
        title="Receive stock into a new batch"
        description="Each receipt creates a batch and an append-only ledger entry."
        confirmLabel="Receive stock"
        busy={dialogBusy}
        onCancel={closeDialog}
        onConfirm={submitReceive}
      >
        {dialogError && <PharmacyNotice tone="error">{dialogError}</PharmacyNotice>}
        {receiveForm && (
          <div className="pharmacy-form-grid">
            <Field
              label="Batch number"
              required
              error={formErrors.batchNumber}
              htmlFor="receive-batch"
            >
              <input
                id="receive-batch"
                type="text"
                value={receiveForm.batchNumber}
                maxLength={80}
                onChange={(event) =>
                  changeField(setReceiveForm, "batchNumber", event.target.value)
                }
              />
            </Field>
            <Field
              label="Received quantity"
              required
              error={formErrors.quantity}
              htmlFor="receive-quantity"
            >
              <input
                id="receive-quantity"
                type="number"
                min="1"
                step="1"
                value={receiveForm.quantity}
                onChange={(event) =>
                  changeField(setReceiveForm, "quantity", event.target.value)
                }
              />
            </Field>
            <Field
              label="Manufacturing date"
              hint="Optional."
              htmlFor="receive-manufactured"
            >
              <input
                id="receive-manufactured"
                type="date"
                value={receiveForm.manufacturingDate}
                max={toDateInput()}
                onChange={(event) =>
                  changeField(
                    setReceiveForm,
                    "manufacturingDate",
                    event.target.value,
                  )
                }
              />
            </Field>
            <Field
              label="Expiry date"
              required
              error={formErrors.expiryDate}
              htmlFor="receive-expiry"
            >
              <input
                id="receive-expiry"
                type="date"
                value={receiveForm.expiryDate}
                min={toDateInput()}
                onChange={(event) =>
                  changeField(setReceiveForm, "expiryDate", event.target.value)
                }
              />
            </Field>
            <Field label="Supplier reference" htmlFor="receive-supplier">
              <input
                id="receive-supplier"
                type="text"
                value={receiveForm.supplierReference}
                maxLength={160}
                onChange={(event) =>
                  changeField(
                    setReceiveForm,
                    "supplierReference",
                    event.target.value,
                  )
                }
              />
            </Field>
            <Field label="Notes" htmlFor="receive-notes">
              <textarea
                id="receive-notes"
                rows={2}
                maxLength={500}
                value={receiveForm.notes}
                onChange={(event) =>
                  changeField(setReceiveForm, "notes", event.target.value)
                }
              />
            </Field>
          </div>
        )}
      </PharmacyConfirmDialog>

      <PharmacyConfirmDialog
        open={dialog === "adjust"}
        title={adjustTitle}
        description="Adjustments are recorded as new ledger transactions and never edit history."
        confirmLabel="Record adjustment"
        tone={
          adjustForm?.type === "adjustment_increase" ? "primary" : "danger"
        }
        busy={dialogBusy}
        onCancel={closeDialog}
        onConfirm={submitAdjust}
      >
        {dialogError && <PharmacyNotice tone="error">{dialogError}</PharmacyNotice>}
        {adjustForm && (
          <div className="pharmacy-form-grid">
            <Field label="Batch" htmlFor="adjust-batch">
              <input
                id="adjust-batch"
                type="text"
                value={adjustForm.batchNumber}
                readOnly
              />
            </Field>
            <Field label="Adjustment type" required htmlFor="adjust-type">
              <select
                id="adjust-type"
                value={adjustForm.type}
                onChange={(event) =>
                  changeField(setAdjustForm, "type", event.target.value)
                }
              >
                {ADJUSTMENT_TYPE_OPTIONS.map((option) => (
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
              htmlFor="adjust-quantity"
            >
              <input
                id="adjust-quantity"
                type="number"
                min="1"
                step="1"
                value={adjustForm.quantity}
                onChange={(event) =>
                  changeField(setAdjustForm, "quantity", event.target.value)
                }
              />
            </Field>
            <Field
              label="Reason"
              required
              error={formErrors.reason}
              htmlFor="adjust-reason"
            >
              <textarea
                id="adjust-reason"
                rows={2}
                maxLength={300}
                value={adjustForm.reason}
                onChange={(event) =>
                  changeField(setAdjustForm, "reason", event.target.value)
                }
              />
            </Field>
          </div>
        )}
      </PharmacyConfirmDialog>
    </div>
  );
}

export default PharmacyMedicineDetailPage;
