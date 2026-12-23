import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { RefreshCw, Search, Stethoscope } from "lucide-react";

import {
  createBillingInvoice,
  listConsultationCharges,
} from "../../../services/billingService";
import {
  BillingConfirmDialog,
  BillingEmpty,
  BillingError,
  BillingHeader,
  BillingLoading,
  BillingNotice,
  Pagination,
} from "./BillingComponents";
import {
  doctorName,
  formatDateTime,
  formatMoney,
  getApiError,
  personName,
} from "./billingUtils";
import "../StaffPages.css";
import "./BillingPages.css";

const newIdempotencyKey = () => {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `consultation-${crypto.randomUUID()}`;
  }
  return `consultation-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
};

function BillingConsultationChargesPage() {
  const navigate = useNavigate();
  const [charges, setCharges] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [retryKey, setRetryKey] = useState(0);
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState("");
  const idempotencyKey = useRef(newIdempotencyKey());

  useEffect(() => {
    let isCurrent = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError("");
    listConsultationCharges({ q: query, page, limit: 20 })
      .then((result) => {
        if (!isCurrent) return;
        setCharges(result.consultations || []);
        setPagination(result.pagination);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(
            getApiError(
              requestError,
              "We could not load consultation charges.",
            ),
          );
        }
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [query, page, retryKey]);

  const openBilling = (charge) => {
    idempotencyKey.current = newIdempotencyKey();
    setDialogError("");
    setSelected(charge);
  };

  const billConsultation = async () => {
    if (!selected) return;
    setBusy(true);
    setDialogError("");
    try {
      const result = await createBillingInvoice({
        patientId: selected.patient.id,
        appointmentId: selected.appointmentId,
        issue: true,
        idempotencyKey: idempotencyKey.current,
      });
      setSelected(null);
      navigate(`/staff/billing/invoices/${result.invoice.id}`);
    } catch (requestError) {
      setDialogError(
        getApiError(
          requestError,
          "We could not create the consultation invoice.",
        ),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="staff-page">
      <BillingHeader
        eyebrow="Consultation charges"
        title="Completed consultations"
        subtitle="Bill completed appointments using the doctor's configured consultation fee."
      >
        <button
          type="button"
          className="staff-button staff-button--secondary"
          onClick={() => {
            setLoading(true);
            setRetryKey((value) => value + 1);
          }}
          disabled={loading}
        >
          <RefreshCw size={14} aria-hidden="true" />
          Refresh
        </button>
      </BillingHeader>

      <section className="staff-panel billing-toolbar">
        <form
          className="billing-searchbar"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            setPage(1);
            setQuery(search.trim());
          }}
        >
          <div className="billing-search-input">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search patient name, phone or email"
              aria-label="Search consultation charges"
            />
          </div>
          <button type="submit" className="staff-button staff-button--primary">
            Search
          </button>
        </form>
      </section>

      {loading ? (
        <BillingLoading label="Loading consultation charges..." />
      ) : error ? (
        <BillingError
          title="We could not load consultation charges"
          description={error}
          onRetry={() => {
            setLoading(true);
            setRetryKey((value) => value + 1);
          }}
        />
      ) : charges.length === 0 ? (
        <section className="staff-panel">
          <BillingEmpty
            title="No completed consultations"
            description="Completed doctor appointments will appear here for billing."
          />
        </section>
      ) : (
        <section className="staff-panel">
          <div className="billing-table-wrap">
            <table className="billing-table">
              <thead>
                <tr>
                  <th scope="col">Patient</th>
                  <th scope="col">Doctor</th>
                  <th scope="col">Type</th>
                  <th scope="col">Completed</th>
                  <th scope="col">Configured fee</th>
                  <th scope="col">Billing state</th>
                  <th scope="col">
                    <span className="billing-sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {charges.map((charge) => {
                  const disabled = charge.billed || !charge.pricingConfigured;
                  return (
                    <tr key={charge.appointmentId}>
                      <td>
                        <span className="billing-table__strong">
                          {personName(charge.patient)}
                        </span>
                        <span className="billing-table__muted">
                          {charge.patient?.phone || "No phone"}
                        </span>
                      </td>
                      <td>{doctorName(charge.doctor)}</td>
                      <td>{charge.appointmentTypeLabel || charge.appointmentType}</td>
                      <td>{formatDateTime(charge.completedAt || charge.scheduledAt)}</td>
                      <td>
                        {charge.pricingConfigured
                          ? formatMoney(charge.fee, charge.currency)
                          : "Pricing configuration required"}
                      </td>
                      <td>
                        {charge.billed ? (
                          <span className="staff-badge staff-badge--completed">
                            Invoiced
                          </span>
                        ) : charge.pricingConfigured ? (
                          <span className="staff-badge staff-badge--pending">
                            Ready to bill
                          </span>
                        ) : (
                          <span className="staff-badge staff-badge--urgent">
                            Pricing required
                          </span>
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="staff-button staff-button--secondary staff-button--small"
                          onClick={() => openBilling(charge)}
                          disabled={disabled}
                        >
                          <Stethoscope size={13} aria-hidden="true" />
                          {charge.billed ? "Invoiced" : "Bill consultation"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination
            pagination={pagination}
            label="consultations"
            onPageChange={(nextPage) => setPage(nextPage)}
          />
        </section>
      )}

      <BillingConfirmDialog
        open={Boolean(selected)}
        title="Create consultation invoice?"
        description={
          selected
            ? `Bill ${personName(selected.patient)} for the completed ${
                selected.appointmentTypeLabel || "consultation"
              } with ${doctorName(selected.doctor)}. The configured fee is ${
                selected.pricingConfigured
                  ? formatMoney(selected.fee, selected.currency)
                  : "not configured"
              }.`
            : ""
        }
        confirmLabel="Create and issue invoice"
        busy={busy}
        onCancel={() => {
          if (!busy) setSelected(null);
        }}
        onConfirm={billConsultation}
      >
        {dialogError && <BillingNotice tone="error">{dialogError}</BillingNotice>}
      </BillingConfirmDialog>
    </div>
  );
}

export default BillingConsultationChargesPage;
