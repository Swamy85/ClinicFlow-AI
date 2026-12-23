import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, RefreshCw } from "lucide-react";

import { listPharmacyAlerts } from "../../../services/pharmacyService";
import {
  AlertTypeBadge,
  Pagination,
  PharmacyEmpty,
  PharmacyError,
  PharmacyHeader,
  PharmacyLoading,
} from "./PharmacyComponents";
import {
  ALERT_TYPE_LABELS,
  ALERT_TYPE_OPTIONS,
  formatDateTime,
  getApiError,
  labelFor,
} from "./pharmacyUtils";
import "../StaffPages.css";
import "./PharmacyPages.css";

const STATUS_OPTIONS = [
  { value: "open", label: "Open" },
  { value: "resolved", label: "Resolved" },
  { value: "all", label: "All statuses" },
];

function PharmacyAlertsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const type = searchParams.get("type") || "low_stock";
  const [status, setStatus] = useState("open");
  const [alerts, setAlerts] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError("");

    listPharmacyAlerts({ type, status, page, limit: 20 })
      .then((result) => {
        if (!isCurrent) return;
        setAlerts(result.alerts || []);
        setPagination(result.pagination);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(getApiError(requestError, "We could not load inventory alerts."));
        }
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [type, status, page, retryKey]);

  const changeType = (value) => {
    setPage(1);
    setSearchParams({ type: value });
  };

  const retry = () => {
    setLoading(true);
    setRetryKey((value) => value + 1);
  };

  return (
    <div className="staff-page">
      <PharmacyHeader
        eyebrow="Inventory"
        title="Stock and expiry alerts"
        subtitle="Low-stock, near-expiry and expired-batch conditions are deduplicated until resolved."
      >
        <Link className="staff-button staff-button--secondary" to="/staff/pharmacy/inventory">
          <ArrowLeft size={14} aria-hidden="true" />
          Inventory
        </Link>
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

      <section className="staff-panel pharmacy-toolbar">
        <div className="pharmacy-filter-row" role="tablist" aria-label="Alert type">
          {ALERT_TYPE_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              role="tab"
              aria-selected={type === option.value}
              className={`staff-button staff-button--small ${
                type === option.value
                  ? "staff-button--primary"
                  : "staff-button--secondary"
              }`}
              onClick={() => changeType(option.value)}
            >
              {labelFor(ALERT_TYPE_LABELS, option.value)}
            </button>
          ))}
        </div>
        <div className="pharmacy-filter-row">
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
        </div>
      </section>

      {loading ? (
        <PharmacyLoading label="Loading inventory alerts..." />
      ) : error ? (
        <PharmacyError
          title="We could not load inventory alerts"
          description={error}
          onRetry={retry}
        />
      ) : alerts.length === 0 ? (
        <section className="staff-panel">
          <PharmacyEmpty
            title="No alerts for this filter"
            description="Unresolved conditions appear here until stock or batches are corrected."
          />
        </section>
      ) : (
        <section className="staff-panel">
          <div className="pharmacy-table-wrap">
            <table className="pharmacy-table">
              <caption className="pharmacy-sr-only">
                Pharmacy inventory alert conditions
              </caption>
              <thead>
                <tr>
                  <th scope="col">Type</th>
                  <th scope="col">Medicine</th>
                  <th scope="col">Batch</th>
                  <th scope="col">Threshold</th>
                  <th scope="col">Available</th>
                  <th scope="col">Opened</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {alerts.map((alert) => (
                  <tr key={alert.id}>
                    <td>
                      <AlertTypeBadge type={alert.type} />
                    </td>
                    <td>
                      {alert.medicine?.id ? (
                        <Link
                          className="pharmacy-link"
                          to={`/staff/pharmacy/inventory/${alert.medicine.id}`}
                        >
                          {alert.medicine.name || "Medicine"}
                        </Link>
                      ) : (
                        "—"
                      )}
                      <span className="pharmacy-table__muted">
                        {alert.medicine?.strength || "Strength not recorded"}
                      </span>
                    </td>
                    <td>
                      {alert.batch?.id ? (
                        <Link
                          className="pharmacy-link"
                          to={`/staff/pharmacy/batches/${alert.batch.id}`}
                        >
                          {alert.batch.batchNumber || "Batch"}
                        </Link>
                      ) : (
                        "—"
                      )}
                      {alert.batch?.expiryDate && (
                        <span className="pharmacy-table__muted">
                          Expires {alert.batch.expiryDate}
                        </span>
                      )}
                    </td>
                    <td>{alert.threshold ?? "—"}</td>
                    <td>{alert.availableQuantity ?? "—"}</td>
                    <td>
                      {formatDateTime(alert.openedAt)}
                      {alert.message && (
                        <span className="pharmacy-table__muted">
                          {alert.message}
                        </span>
                      )}
                    </td>
                    <td>
                      <span
                        className={`staff-badge staff-badge--${
                          alert.status === "open" ? "pending" : "completed"
                        }`}
                      >
                        {alert.status === "open" ? "Open" : "Resolved"}
                      </span>
                      {alert.resolvedAt && (
                        <span className="pharmacy-table__muted">
                          {formatDateTime(alert.resolvedAt)}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            pagination={pagination}
            onPageChange={setPage}
            label="alerts"
          />
        </section>
      )}
    </div>
  );
}

export default PharmacyAlertsPage;
