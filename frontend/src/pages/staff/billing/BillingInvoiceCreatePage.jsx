import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  FlaskConical,
  Plus,
  Search,
  Stethoscope,
  Trash2,
  UserRound,
} from "lucide-react";

import {
  createBillingInvoice,
  listConsultationCharges,
  listLabCharges,
  searchBillingPatients,
} from "../../../services/billingService";
import {
  BillingEmpty,
  BillingHeader,
  BillingLoading,
  BillingNotice,
  Field,
} from "./BillingComponents";
import {
  formatDateTime,
  formatMoney,
  getApiError,
  getFieldErrors,
  personName,
  doctorName,
} from "./billingUtils";
import "../StaffPages.css";
import "./BillingPages.css";

const newIdempotencyKey = () => {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `invoice-${crypto.randomUUID()}`;
  }
  return `invoice-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
};

const emptyManualItem = () => ({
  key: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  description: "",
  quantity: "1",
  unitPrice: "",
});

function BillingInvoiceCreatePage() {
  const navigate = useNavigate();
  const idempotencyKey = useRef(newIdempotencyKey());
  const [patientSearch, setPatientSearch] = useState("");
  const [patientQuery, setPatientQuery] = useState("");
  const [patients, setPatients] = useState([]);
  const [patientLoading, setPatientLoading] = useState(false);
  const [patientError, setPatientError] = useState("");
  const [patient, setPatient] = useState(null);
  const [consultations, setConsultations] = useState([]);
  const [orders, setOrders] = useState([]);
  const [chargeLoading, setChargeLoading] = useState(false);
  const [chargeError, setChargeError] = useState("");
  const [selectedAppointment, setSelectedAppointment] = useState("");
  const [selectedLabs, setSelectedLabs] = useState({});
  const [manualItems, setManualItems] = useState([emptyManualItem()]);
  const [notes, setNotes] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [issue, setIssue] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

  useEffect(() => {
    if (!patientQuery) return undefined;
    let isCurrent = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPatientLoading(true);
    setPatientError("");
    searchBillingPatients({ q: patientQuery, limit: 10 })
      .then((result) => {
        if (isCurrent) setPatients(result.patients || []);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setPatientError(
            getApiError(requestError, "We could not search for patients."),
          );
        }
      })
      .finally(() => {
        if (isCurrent) setPatientLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [patientQuery]);

  useEffect(() => {
    if (!patient) return undefined;
    let isCurrent = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setChargeLoading(true);
    setChargeError("");
    Promise.all([
      listConsultationCharges({ patientId: patient.id, limit: 50 }),
      listLabCharges({ patientId: patient.id, limit: 50 }),
    ])
      .then(([consultationResult, labResult]) => {
        if (!isCurrent) return;
        setConsultations(consultationResult.consultations || []);
        setOrders(labResult.orders || []);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setChargeError(
            getApiError(
              requestError,
              "We could not load charges for this patient.",
            ),
          );
        }
      })
      .finally(() => {
        if (isCurrent) setChargeLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [patient]);

  const choosePatient = (value) => {
    setPatient(value);
    setPatients([]);
    setPatientSearch(value.name || "");
    setPatientQuery("");
    setSelectedAppointment("");
    setSelectedLabs({});
  };

  const clearPatient = () => {
    setPatient(null);
    setPatientSearch("");
    setSelectedAppointment("");
    setSelectedLabs({});
    setConsultations([]);
    setOrders([]);
  };

  const submitPatientSearch = (event) => {
    event.preventDefault();
    setPatients([]);
    setPatientQuery(patientSearch.trim());
  };

  const selectedLabList = useMemo(
    () =>
      Object.entries(selectedLabs)
        .filter(([, value]) => value)
        .map(([key]) => {
          const [orderId, testId] = key.split(":");
          return { orderId, testId };
        }),
    [selectedLabs],
  );

  const selectedConsultation = consultations.find(
    (item) => item.appointmentId === selectedAppointment,
  );

  const manualTotal = manualItems.reduce(
    (sum, item) =>
      sum +
      (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0),
    0,
  );
  const labTotal = orders.reduce(
    (sum, order) =>
      sum +
      order.tests.reduce(
        (orderSum, test) =>
          orderSum +
          (selectedLabs[`${order.orderId}:${test.testId}`] && test.price
            ? Number(test.price)
            : 0),
        0,
      ),
    0,
  );
  const estimatedTotal =
    (selectedConsultation?.fee || 0) + labTotal + manualTotal;

  const updateManualItem = (key, field, value) => {
    setManualItems((items) =>
      items.map((item) =>
        item.key === key ? { ...item, [field]: value } : item,
      ),
    );
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!patient) {
      setError("Select a patient before creating the invoice.");
      return;
    }
    const items = manualItems
      .map((item) => ({
        description: item.description.trim(),
        quantity: Number(item.quantity),
        unitPrice: Number(item.unitPrice),
      }))
      .filter(
        (item) =>
          item.description && item.quantity > 0 && Number.isFinite(item.unitPrice),
      );

    if (
      !selectedAppointment &&
      selectedLabList.length === 0 &&
      items.length === 0
    ) {
      setError(
        "Add at least one consultation, laboratory test or manual charge.",
      );
      return;
    }

    setSubmitting(true);
    setError("");
    setFieldErrors({});
    try {
      const result = await createBillingInvoice({
        patientId: patient.id,
        ...(selectedAppointment
          ? { appointmentId: selectedAppointment }
          : {}),
        labTests: selectedLabList,
        items,
        ...(dueDate
          ? { dueDate: new Date(`${dueDate}T23:59:00`).toISOString() }
          : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
        issue,
        idempotencyKey: idempotencyKey.current,
      });
      navigate(`/staff/billing/invoices/${result.invoice.id}`, {
        replace: true,
      });
    } catch (requestError) {
      setFieldErrors(getFieldErrors(requestError));
      setError(
        getApiError(requestError, "We could not create the invoice."),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="staff-page">
      <BillingHeader
        eyebrow="New invoice"
        title="Create an invoice"
        subtitle="Combine a completed consultation, priced laboratory tests and manual charges. Totals are calculated server-side."
      >
        <Link
          className="staff-button staff-button--secondary"
          to="/staff/billing/invoices"
        >
          Back to invoices
        </Link>
      </BillingHeader>

      {error && <BillingNotice tone="error">{error}</BillingNotice>}

      <section className="staff-panel">
        <div className="staff-panel__header">
          <div>
            <h3 className="staff-panel__title">1. Patient</h3>
            <p className="staff-panel__subtitle">
              Search by name, phone or email. Only registered patients can be
              invoiced.
            </p>
          </div>
          {patient && (
            <button
              type="button"
              className="staff-button staff-button--ghost staff-button--small"
              onClick={clearPatient}
            >
              Change patient
            </button>
          )}
        </div>

        {patient ? (
          <div className="billing-selected-patient">
            <span className="billing-selected-patient__icon">
              <UserRound size={20} aria-hidden="true" />
            </span>
            <div>
              <strong>{personName(patient)}</strong>
              <span>
                {[patient.phone, patient.email].filter(Boolean).join(" - ") ||
                  "No contact details"}
              </span>
            </div>
            <CheckCircle2 size={18} aria-hidden="true" />
          </div>
        ) : (
          <>
            <form className="billing-searchbar" onSubmit={submitPatientSearch} role="search">
              <div className="billing-search-input">
                <Search size={16} aria-hidden="true" />
                <input
                  type="search"
                  value={patientSearch}
                  onChange={(event) => setPatientSearch(event.target.value)}
                  placeholder="Search patient by name, phone or email"
                  aria-label="Search patients"
                />
              </div>
              <button
                type="submit"
                className="staff-button staff-button--primary"
                disabled={!patientSearch.trim() || patientLoading}
              >
                Search
              </button>
            </form>

            {patientLoading ? (
              <BillingLoading label="Searching patients..." />
            ) : patientError ? (
              <BillingNotice tone="error">{patientError}</BillingNotice>
            ) : patientQuery && patients.length === 0 ? (
              <BillingEmpty
                title="No patients found"
                description="Check the spelling or search by phone number. Patients must be registered at the front desk first."
              />
            ) : (
              patients.length > 0 && (
                <ul className="billing-patient-list">
                  {patients.map((item) => (
                    <li key={item.id}>
                      <button type="button" onClick={() => choosePatient(item)}>
                        <span>
                          <strong>{personName(item)}</strong>
                          <small>
                            {[item.phone, item.email].filter(Boolean).join(" - ") ||
                              "No contact details"}
                          </small>
                        </span>
                        <ArrowRight size={15} aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )
            )}
          </>
        )}
      </section>

      {patient && (
        <>
          <section className="staff-panel">
            <div className="staff-panel__header">
              <div>
                <h3 className="staff-panel__title">2. Consultation charge</h3>
                <p className="staff-panel__subtitle">
                  Fees come from the doctor pricing configuration. Already
                  invoiced consultations cannot be billed again.
                </p>
              </div>
            </div>

            {chargeLoading ? (
              <BillingLoading label="Loading patient charges..." />
            ) : chargeError ? (
              <BillingNotice tone="error">{chargeError}</BillingNotice>
            ) : consultations.length === 0 ? (
              <BillingEmpty
                title="No completed consultations"
                description="Consultation charges are available after a doctor completes the appointment."
              />
            ) : (
              <div className="billing-charge-list">
                {consultations.map((item) => {
                  const disabled = !item.pricingConfigured || item.billed;
                  return (
                    <label
                      key={item.appointmentId}
                      className={`billing-charge-card${
                        disabled ? " is-disabled" : ""
                      }`}
                    >
                      <input
                        type="radio"
                        name="consultation"
                        value={item.appointmentId}
                        checked={selectedAppointment === item.appointmentId}
                        disabled={disabled}
                        onChange={() => setSelectedAppointment(item.appointmentId)}
                      />
                      <span className="billing-charge-card__body">
                        <span className="billing-charge-card__title">
                          <Stethoscope size={15} aria-hidden="true" />
                          {item.appointmentTypeLabel || "Consultation"} -{" "}
                          {doctorName(item.doctor)}
                        </span>
                        <span className="billing-charge-card__meta">
                          {formatDateTime(item.completedAt || item.scheduledAt)}
                        </span>
                        {item.billed ? (
                          <span className="billing-charge-card__flag">
                            Already invoiced
                          </span>
                        ) : !item.pricingConfigured ? (
                          <span className="billing-charge-card__flag billing-charge-card__flag--warning">
                            Pricing configuration required
                          </span>
                        ) : null}
                      </span>
                      <span className="billing-charge-card__amount">
                        {item.pricingConfigured
                          ? formatMoney(item.fee, item.currency)
                          : "-"}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </section>

          <section className="staff-panel">
            <div className="staff-panel__header">
              <div>
                <h3 className="staff-panel__title">3. Laboratory charges</h3>
                <p className="staff-panel__subtitle">
                  Prices come from the laboratory price configuration. Missing
                  prices must be configured before billing.
                </p>
              </div>
            </div>

            {chargeLoading ? (
              <BillingLoading label="Loading laboratory charges..." />
            ) : orders.length === 0 ? (
              <BillingEmpty
                title="No laboratory orders"
                description="Doctor-ordered laboratory tests will appear here once available."
              />
            ) : (
              <div className="billing-charge-list">
                {orders.map((order) => (
                  <div key={order.orderId} className="billing-lab-order">
                    <div className="billing-lab-order__header">
                      <div>
                        <strong>{order.orderNumber}</strong>
                        <span>
                          {doctorName(order.doctor)} - ordered{" "}
                          {formatDateTime(order.orderedAt)}
                        </span>
                      </div>
                      {order.pricingRequired && (
                        <span className="billing-charge-card__flag billing-charge-card__flag--warning">
                          Pricing configuration required
                        </span>
                      )}
                    </div>
                    <ul>
                      {order.tests.map((test) => {
                        const key = `${order.orderId}:${test.testId}`;
                        const disabled = test.billed || !test.pricingConfigured;
                        return (
                          <li key={test.testId}>
                            <label
                              className={`billing-charge-card${
                                disabled ? " is-disabled" : ""
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={Boolean(selectedLabs[key])}
                                disabled={disabled}
                                onChange={(event) =>
                                  setSelectedLabs((current) => ({
                                    ...current,
                                    [key]: event.target.checked,
                                  }))
                                }
                              />
                              <span className="billing-charge-card__body">
                                <span className="billing-charge-card__title">
                                  <FlaskConical size={15} aria-hidden="true" />
                                  {test.testName}
                                </span>
                                {test.testCode && (
                                  <span className="billing-charge-card__meta">
                                    Code {test.testCode}
                                  </span>
                                )}
                                {test.billed ? (
                                  <span className="billing-charge-card__flag">
                                    Already invoiced
                                  </span>
                                ) : !test.pricingConfigured ? (
                                  <span className="billing-charge-card__flag billing-charge-card__flag--warning">
                                    Pricing configuration required
                                  </span>
                                ) : null}
                              </span>
                              <span className="billing-charge-card__amount">
                                {test.pricingConfigured
                                  ? formatMoney(test.price, test.currency)
                                  : "-"}
                              </span>
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="staff-panel">
            <div className="staff-panel__header">
              <div>
                <h3 className="staff-panel__title">4. Additional charges</h3>
                <p className="staff-panel__subtitle">
                  Add manual line items for procedures, dressings or other
                  counter charges.
                </p>
              </div>
              <button
                type="button"
                className="staff-button staff-button--secondary staff-button--small"
                onClick={() =>
                  setManualItems((items) => [...items, emptyManualItem()])
                }
              >
                <Plus size={14} aria-hidden="true" />
                Add line item
              </button>
            </div>

            <div className="billing-manual-list">
              {manualItems.map((item, index) => (
                <div className="billing-manual-row" key={item.key}>
                  <Field
                    label={`Description ${index + 1}`}
                    htmlFor={`manual-description-${item.key}`}
                    error={fieldErrors.description}
                  >
                    <input
                      id={`manual-description-${item.key}`}
                      type="text"
                      maxLength={300}
                      value={item.description}
                      onChange={(event) =>
                        updateManualItem(
                          item.key,
                          "description",
                          event.target.value,
                        )
                      }
                      placeholder="e.g. Wound dressing"
                    />
                  </Field>
                  <Field
                    label="Quantity"
                    htmlFor={`manual-quantity-${item.key}`}
                  >
                    <input
                      id={`manual-quantity-${item.key}`}
                      type="number"
                      min="0.001"
                      step="0.001"
                      value={item.quantity}
                      onChange={(event) =>
                        updateManualItem(item.key, "quantity", event.target.value)
                      }
                    />
                  </Field>
                  <Field
                    label="Unit price"
                    htmlFor={`manual-price-${item.key}`}
                  >
                    <input
                      id={`manual-price-${item.key}`}
                      type="number"
                      min="0"
                      step="0.01"
                      value={item.unitPrice}
                      onChange={(event) =>
                        updateManualItem(item.key, "unitPrice", event.target.value)
                      }
                      placeholder="0.00"
                    />
                  </Field>
                  <button
                    type="button"
                    className="staff-button staff-button--ghost staff-button--small"
                    onClick={() =>
                      setManualItems((items) =>
                        items.length === 1
                          ? [emptyManualItem()]
                          : items.filter((entry) => entry.key !== item.key),
                      )
                    }
                    aria-label={`Remove line item ${index + 1}`}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </section>

          <form className="staff-panel" onSubmit={submit}>
            <div className="staff-panel__header">
              <div>
                <h3 className="staff-panel__title">5. Review and issue</h3>
                <p className="staff-panel__subtitle">
                  The server recalculates every total, balance and status.
                </p>
              </div>
              <span className="billing-estimate">
                Estimated total
                <strong>{formatMoney(estimatedTotal)}</strong>
              </span>
            </div>

            <div className="billing-form-grid">
              <Field
                label="Due date"
                hint="Defaults to 14 days after issue."
                htmlFor="billing-due-date"
                error={fieldErrors.dueDate}
              >
                <input
                  id="billing-due-date"
                  type="date"
                  value={dueDate}
                  onChange={(event) => setDueDate(event.target.value)}
                />
              </Field>
              <Field
                label="Internal notes"
                hint="Never shown in the patient portal."
                htmlFor="billing-notes"
                error={fieldErrors.notes}
              >
                <textarea
                  id="billing-notes"
                  rows={3}
                  maxLength={500}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Optional internal note"
                />
              </Field>
            </div>

            <label className="billing-checkbox">
              <input
                type="checkbox"
                checked={issue}
                onChange={(event) => setIssue(event.target.checked)}
              />
              Issue the invoice immediately so the patient can view it
            </label>

            <div className="billing-modal__actions billing-form-actions">
              <Link
                className="staff-button staff-button--secondary"
                to="/staff/billing/invoices"
              >
                Cancel
              </Link>
              <button
                type="submit"
                className="staff-button staff-button--primary"
                disabled={submitting}
              >
                {submitting
                  ? "Creating invoice..."
                  : issue
                    ? "Create and issue invoice"
                    : "Save draft invoice"}
              </button>
            </div>
          </form>
        </>
      )}
    </div>
  );
}

export default BillingInvoiceCreatePage;
