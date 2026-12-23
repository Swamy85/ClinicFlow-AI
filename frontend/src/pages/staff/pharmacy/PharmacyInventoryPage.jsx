import { useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import {
  ArrowLeft,
  PackagePlus,
  RefreshCw,
  Search,
} from "lucide-react";

import {
  createPharmacyMedicine,
  listPharmacyMedicines,
} from "../../../services/pharmacyService";
import {
  Field,
  Pagination,
  PharmacyConfirmDialog,
  PharmacyEmpty,
  PharmacyError,
  PharmacyHeader,
  PharmacyLoading,
  PharmacyNotice,
} from "./PharmacyComponents";
import {
  DOSAGE_FORM_OPTIONS,
  MEDICINE_CATEGORY_LABELS,
  MEDICINE_CATEGORY_OPTIONS,
  MEDICINE_UNIT_OPTIONS,
  formatQuantity,
  getApiError,
  getFieldErrors,
  labelFor,
} from "./pharmacyUtils";
import "../StaffPages.css";
import "./PharmacyPages.css";

const STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
];

const emptyForm = () => ({
  name: "",
  genericName: "",
  brandName: "",
  sku: "",
  category: "analgesic",
  dosageForm: "tablet",
  strength: "",
  unit: "tablet",
  manufacturer: "",
  reorderLevel: "10",
  status: "active",
});

function PharmacyInventoryPage() {
  const { permissions = [] } = useOutletContext() || {};
  const canManageCatalog =
    permissions.includes("pharmacy:batch:manage") &&
    permissions.includes("pharmacy:threshold:manage");

  const [medicines, setMedicines] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [retryKey, setRetryKey] = useState(0);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [formErrors, setFormErrors] = useState({});
  const [dialogBusy, setDialogBusy] = useState(false);
  const [dialogError, setDialogError] = useState("");

  useEffect(() => {
    let isCurrent = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError("");

    listPharmacyMedicines({ q: query, category, status, page, limit: 20 })
      .then((result) => {
        if (!isCurrent) return;
        setMedicines(result.medicines || []);
        setPagination(result.pagination);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(getApiError(requestError, "We could not load inventory."));
        }
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [query, category, status, page, retryKey]);

  const submitSearch = (event) => {
    event.preventDefault();
    setPage(1);
    setQuery(search.trim());
  };

  const retry = () => {
    setLoading(true);
    setRetryKey((value) => value + 1);
  };

  const openCreate = () => {
    setForm(emptyForm());
    setFormErrors({});
    setDialogError("");
    setDialogOpen(true);
  };

  const closeDialog = () => {
    if (dialogBusy) return;
    setDialogOpen(false);
  };

  const updateField = (field, value) => {
    setFormErrors((current) => ({ ...current, [field]: undefined }));
    setForm((current) => ({ ...current, [field]: value }));
  };

  const submitCreate = async () => {
    const errors = {};
    if (!form.name.trim()) errors.name = "Medicine name is required.";
    if (!form.reorderLevel || Number(form.reorderLevel) < 0) {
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
        name: form.name.trim(),
        category: form.category,
        dosageForm: form.dosageForm,
        unit: form.unit,
        reorderLevel: Number(form.reorderLevel),
        status: form.status,
      };
      if (form.genericName.trim()) payload.genericName = form.genericName.trim();
      if (form.brandName.trim()) payload.brandName = form.brandName.trim();
      if (form.sku.trim()) payload.sku = form.sku.trim();
      if (form.strength.trim()) payload.strength = form.strength.trim();
      if (form.manufacturer.trim()) payload.manufacturer = form.manufacturer.trim();

      const result = await createPharmacyMedicine(payload);
      setDialogOpen(false);
      setNotice(`Medicine "${result.medicine.name}" was added to the catalog.`);
      retry();
    } catch (requestError) {
      const fieldErrors = getFieldErrors(requestError);
      setFormErrors(fieldErrors);
      setDialogError(
        getApiError(requestError, "We could not create this medicine."),
      );
    } finally {
      setDialogBusy(false);
    }
  };

  const hasFilters = Boolean(query) || Boolean(category) || status !== "all";
  const formId = "medicine-create-form";

  return (
    <div className="staff-page">
      <PharmacyHeader
        eyebrow="Inventory"
        title="Medicine inventory"
        subtitle="Search the medicine catalog, monitor stock levels and receive batches."
      >
        <Link className="staff-button staff-button--secondary" to="/staff/pharmacy/dashboard">
          <ArrowLeft size={14} aria-hidden="true" />
          Dashboard
        </Link>
        {canManageCatalog && (
          <button
            type="button"
            className="staff-button staff-button--primary"
            onClick={openCreate}
          >
            <PackagePlus size={15} aria-hidden="true" />
            Add medicine
          </button>
        )}
        <button
          type="button"
          className="staff-button staff-button--secondary"
          onClick={retry}
          disabled={loading}
        >
          <RefreshCw size={14} aria-hidden="true" />
          Refresh
        </button>
      </PharmacyHeader>

      {notice && <PharmacyNotice tone="success">{notice}</PharmacyNotice>}

      <section className="staff-panel pharmacy-toolbar">
        <form className="pharmacy-searchbar" onSubmit={submitSearch} role="search">
          <div className="pharmacy-search-input">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name, generic, brand, code or manufacturer"
              aria-label="Search medicines"
            />
          </div>
          <button type="submit" className="staff-button staff-button--primary">
            Search
          </button>
        </form>

        <div className="pharmacy-filter-row">
          <label className="pharmacy-compact-field">
            <span>Category</span>
            <select
              value={category}
              onChange={(event) => {
                setPage(1);
                setCategory(event.target.value);
              }}
            >
              <option value="">All categories</option>
              {MEDICINE_CATEGORY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="pharmacy-compact-field">
            <span>Status</span>
            <select
              value={status}
              onChange={(event) => {
                setPage(1);
                setStatus(event.target.value);
              }}
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          {hasFilters && (
            <button
              type="button"
              className="staff-button staff-button--ghost staff-button--small"
              onClick={() => {
                setSearch("");
                setQuery("");
                setCategory("");
                setStatus("all");
                setPage(1);
              }}
            >
              Clear filters
            </button>
          )}
        </div>
      </section>

      {loading ? (
        <PharmacyLoading label="Loading medicine inventory..." />
      ) : error ? (
        <PharmacyError
          title="We could not load medicine inventory"
          description={error}
          onRetry={retry}
        />
      ) : medicines.length === 0 ? (
        <section className="staff-panel">
          <PharmacyEmpty
            title="No medicines match these filters"
            description="Add a medicine to begin tracking batches and stock."
          />
        </section>
      ) : (
        <section className="staff-panel">
          <div className="pharmacy-table-wrap">
            <table className="pharmacy-table">
              <caption className="pharmacy-sr-only">
                Medicine inventory with available and expired stock
              </caption>
              <thead>
                <tr>
                  <th scope="col">Medicine</th>
                  <th scope="col">Category</th>
                  <th scope="col">Form / strength</th>
                  <th scope="col">Available</th>
                  <th scope="col">Expired</th>
                  <th scope="col">Reorder at</th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className="pharmacy-sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {medicines.map((medicine) => (
                  <tr key={medicine.id}>
                    <td>
                      <Link
                        className="pharmacy-link"
                        to={`/staff/pharmacy/inventory/${medicine.id}`}
                      >
                        {medicine.name}
                        {medicine.strength ? ` · ${medicine.strength}` : ""}
                      </Link>
                      <span className="pharmacy-table__muted">
                        {[medicine.genericName, medicine.brandName]
                          .filter(Boolean)
                          .join(" · ") || medicine.sku || "No alternate names"}
                      </span>
                    </td>
                    <td>{labelFor(MEDICINE_CATEGORY_LABELS, medicine.category)}</td>
                    <td className="pharmacy-capitalize">
                      {medicine.dosageForm || "—"}
                      {medicine.strength ? ` · ${medicine.strength}` : ""}
                    </td>
                    <td>
                      <span className="pharmacy-table__strong">
                        {formatQuantity(
                          medicine.availableStock ?? 0,
                          medicine.unit || "units",
                        )}
                      </span>
                      {medicine.batchCount > 0 && (
                        <span className="pharmacy-table__muted">
                          {medicine.batchCount} batches
                        </span>
                      )}
                    </td>
                    <td>
                      {medicine.expiredStock > 0 ? (
                        <span className="pharmacy-text-warning">
                          {formatQuantity(
                            medicine.expiredStock,
                            medicine.unit || "units",
                          )}
                        </span>
                      ) : (
                        "None"
                      )}
                    </td>
                    <td>{formatQuantity(medicine.reorderLevel, "")}</td>
                    <td>
                      {medicine.isLowStock && (
                        <span className="staff-badge staff-badge--low">
                          Low stock
                        </span>
                      )}
                      <span
                        className={`staff-badge staff-badge--${
                          medicine.status === "active" ? "completed" : "neutral"
                        }`}
                      >
                        {medicine.status === "active" ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td>
                      <Link
                        className="staff-button staff-button--secondary staff-button--small"
                        to={`/staff/pharmacy/inventory/${medicine.id}`}
                      >
                        Manage
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            pagination={pagination}
            onPageChange={setPage}
            label="medicines"
          />
        </section>
      )}

      <PharmacyConfirmDialog
        open={dialogOpen}
        title="Add a medicine to the catalog"
        description="The medicine is created without stock. Receive a batch afterwards to make it available."
        confirmLabel="Add medicine"
        busy={dialogBusy}
        onCancel={closeDialog}
        onConfirm={submitCreate}
      >
        {dialogError && <PharmacyNotice tone="error">{dialogError}</PharmacyNotice>}
        <form
          id={formId}
          className="pharmacy-form-grid"
          onSubmit={(event) => {
            event.preventDefault();
            submitCreate();
          }}
        >
          <Field
            label="Medicine name"
            required
            error={formErrors.name}
            htmlFor="medicine-name"
          >
            <input
              id="medicine-name"
              type="text"
              value={form.name}
              maxLength={160}
              onChange={(event) => updateField("name", event.target.value)}
            />
          </Field>
          <Field label="Generic name" htmlFor="medicine-generic">
            <input
              id="medicine-generic"
              type="text"
              value={form.genericName}
              maxLength={160}
              onChange={(event) => updateField("genericName", event.target.value)}
            />
          </Field>
          <Field label="Brand name" htmlFor="medicine-brand">
            <input
              id="medicine-brand"
              type="text"
              value={form.brandName}
              maxLength={160}
              onChange={(event) => updateField("brandName", event.target.value)}
            />
          </Field>
          <Field label="Medicine code (SKU)" htmlFor="medicine-sku">
            <input
              id="medicine-sku"
              type="text"
              value={form.sku}
              maxLength={40}
              onChange={(event) => updateField("sku", event.target.value)}
            />
          </Field>
          <Field label="Category" required htmlFor="medicine-category">
            <select
              id="medicine-category"
              value={form.category}
              onChange={(event) => updateField("category", event.target.value)}
            >
              {MEDICINE_CATEGORY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Dosage form" required htmlFor="medicine-form">
            <select
              id="medicine-form"
              value={form.dosageForm}
              onChange={(event) => updateField("dosageForm", event.target.value)}
            >
              {DOSAGE_FORM_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Strength" htmlFor="medicine-strength">
            <input
              id="medicine-strength"
              type="text"
              value={form.strength}
              maxLength={80}
              placeholder="e.g. 500 mg"
              onChange={(event) => updateField("strength", event.target.value)}
            />
          </Field>
          <Field label="Dispensing unit" required htmlFor="medicine-unit">
            <select
              id="medicine-unit"
              value={form.unit}
              onChange={(event) => updateField("unit", event.target.value)}
            >
              {MEDICINE_UNIT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Manufacturer" htmlFor="medicine-manufacturer">
            <input
              id="medicine-manufacturer"
              type="text"
              value={form.manufacturer}
              maxLength={160}
              onChange={(event) =>
                updateField("manufacturer", event.target.value)
              }
            />
          </Field>
          <Field
            label="Reorder level"
            required
            hint="Low-stock alerts trigger at or below this quantity."
            error={formErrors.reorderLevel}
            htmlFor="medicine-reorder"
          >
            <input
              id="medicine-reorder"
              type="number"
              min="0"
              step="1"
              value={form.reorderLevel}
              onChange={(event) =>
                updateField("reorderLevel", event.target.value)
              }
            />
          </Field>
          <Field label="Status" required htmlFor="medicine-status">
            <select
              id="medicine-status"
              value={form.status}
              onChange={(event) => updateField("status", event.target.value)}
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </Field>
        </form>
      </PharmacyConfirmDialog>
    </div>
  );
}

export default PharmacyInventoryPage;
