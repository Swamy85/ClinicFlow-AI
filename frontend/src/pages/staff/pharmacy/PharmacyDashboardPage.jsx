import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CalendarClock,
  CircleCheckBig,
  ClipboardList,
  PackageSearch,
  PackageX,
  Pill,
  RefreshCw,
  TriangleAlert,
} from "lucide-react";

import { getPharmacyDashboard } from "../../../services/pharmacyService";
import {
  PharmacyEmpty,
  PharmacyError,
  PharmacyHeader,
  PharmacyLoading,
} from "./PharmacyComponents";
import {
  formatDateTime,
  getApiError,
  labelFor,
  personName,
  STOCK_TRANSACTION_LABELS,
} from "./pharmacyUtils";
import "../StaffPages.css";
import "./PharmacyPages.css";

function PharmacyDashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError("");

    getPharmacyDashboard()
      .then((result) => {
        if (isCurrent) setData(result);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(
            getApiError(requestError, "We could not load the pharmacy dashboard."),
          );
        }
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [retryKey]);

  const retry = () => {
    setLoading(true);
    setRetryKey((value) => value + 1);
  };

  const metrics = data?.metrics || {};

  return (
    <div className="staff-page">
      <PharmacyHeader
        eyebrow="Pharmacy"
        title="Dispensing overview"
        subtitle="Track prescriptions awaiting dispensing, medicine stock and expiry risk."
      >
        <Link className="staff-button staff-button--primary" to="/staff/pharmacy/prescriptions">
          <ClipboardList size={14} aria-hidden="true" />
          Open prescription queue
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

      {loading ? (
        <PharmacyLoading label="Loading pharmacy overview..." />
      ) : error ? (
        <PharmacyError
          title="We could not load the pharmacy dashboard"
          description={error}
          onRetry={retry}
        />
      ) : (
        <>
          <section className="staff-grid staff-grid--stats" aria-label="Pharmacy metrics">
            <Link className="staff-stat pharmacy-stat-link" to="/staff/pharmacy/prescriptions">
              <span className="staff-stat__icon staff-stat__icon--amber">
                <ClipboardList size={19} aria-hidden="true" />
              </span>
              <span className="staff-stat__label">Pending dispensing</span>
              <strong className="staff-stat__value">
                {metrics.pendingPrescriptions ?? 0}
              </strong>
              <span className="staff-stat__hint">Finalized prescriptions</span>
            </Link>
            <Link
              className="staff-stat pharmacy-stat-link"
              to="/staff/pharmacy/prescriptions?status=partially_dispensed"
            >
              <span className="staff-stat__icon staff-stat__icon--blue">
                <Pill size={19} aria-hidden="true" />
              </span>
              <span className="staff-stat__label">Partially dispensed</span>
              <strong className="staff-stat__value">
                {metrics.partiallyDispensedPrescriptions ?? 0}
              </strong>
              <span className="staff-stat__hint">Awaiting remaining quantity</span>
            </Link>
            <Link
              className="staff-stat pharmacy-stat-link"
              to="/staff/pharmacy/prescriptions?status=fully_dispensed"
            >
              <span className="staff-stat__icon staff-stat__icon--green">
                <CircleCheckBig size={19} aria-hidden="true" />
              </span>
              <span className="staff-stat__label">Fully dispensed</span>
              <strong className="staff-stat__value">
                {metrics.fullyDispensedPrescriptions ?? 0}
              </strong>
              <span className="staff-stat__hint">Completed prescriptions</span>
            </Link>
            <Link className="staff-stat pharmacy-stat-link" to="/staff/pharmacy/inventory">
              <span className="staff-stat__icon staff-stat__icon--blue">
                <PackageSearch size={19} aria-hidden="true" />
              </span>
              <span className="staff-stat__label">Medicine items</span>
              <strong className="staff-stat__value">{metrics.totalMedicines ?? 0}</strong>
              <span className="staff-stat__hint">Active catalog entries</span>
            </Link>
            <Link
              className="staff-stat pharmacy-stat-link"
              to="/staff/pharmacy/alerts?type=low_stock"
            >
              <span className="staff-stat__icon staff-stat__icon--rose">
                <TriangleAlert size={19} aria-hidden="true" />
              </span>
              <span className="staff-stat__label">Low-stock medicines</span>
              <strong className="staff-stat__value">
                {metrics.lowStockMedicines ?? 0}
              </strong>
              <span className="staff-stat__hint">At or below reorder level</span>
            </Link>
            <Link
              className="staff-stat pharmacy-stat-link"
              to="/staff/pharmacy/alerts?type=near_expiry"
            >
              <span className="staff-stat__icon staff-stat__icon--amber">
                <CalendarClock size={19} aria-hidden="true" />
              </span>
              <span className="staff-stat__label">Near-expiry batches</span>
              <strong className="staff-stat__value">
                {metrics.nearExpiryBatches ?? 0}
              </strong>
              <span className="staff-stat__hint">Inside the warning window</span>
            </Link>
            <Link
              className="staff-stat pharmacy-stat-link"
              to="/staff/pharmacy/alerts?type=expired_stock"
            >
              <span className="staff-stat__icon staff-stat__icon--rose">
                <PackageX size={19} aria-hidden="true" />
              </span>
              <span className="staff-stat__label">Expired batches</span>
              <strong className="staff-stat__value">
                {metrics.expiredBatches ?? 0}
              </strong>
              <span className="staff-stat__hint">Never counted as available</span>
            </Link>
          </section>

          <div className="staff-grid staff-grid--halves">
            <section className="staff-panel">
              <div className="staff-panel__header">
                <div>
                  <h3 className="staff-panel__title">Recent dispensing</h3>
                  <p className="staff-panel__subtitle">
                    The latest prescriptions dispensed by the pharmacy.
                  </p>
                </div>
                <Link className="staff-panel__link" to="/staff/pharmacy/dispensings">
                  View all <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </div>
              {data?.recentDispensings?.length ? (
                <div className="pharmacy-table-wrap">
                  <table className="pharmacy-table">
                    <caption className="pharmacy-sr-only">
                      Recent pharmacy dispensing records
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col">Reference</th>
                        <th scope="col">Patient</th>
                        <th scope="col">Dispensed</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.recentDispensings.map((record) => (
                        <tr key={record.id}>
                          <td>
                            <Link
                              className="pharmacy-link"
                              to={`/staff/pharmacy/dispensings/${record.id}`}
                            >
                              {record.dispensingNumber}
                            </Link>
                            <span className="pharmacy-table__muted">
                              {record.prescription?.prescriptionNumber || "Prescription"}
                            </span>
                          </td>
                          <td>{personName(record.patient)}</td>
                          <td className="pharmacy-table__muted">
                            {formatDateTime(record.dispensedAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <PharmacyEmpty
                  title="No dispensing recorded yet"
                  description="Dispensed prescriptions will appear here."
                />
              )}
            </section>

            <section className="staff-panel">
              <div className="staff-panel__header">
                <div>
                  <h3 className="staff-panel__title">Recent stock movements</h3>
                  <p className="staff-panel__subtitle">
                    Append-only inventory ledger entries.
                  </p>
                </div>
                <Link className="staff-panel__link" to="/staff/pharmacy/stock">
                  View ledger <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </div>
              {data?.recentStockTransactions?.length ? (
                <div className="pharmacy-table-wrap">
                  <table className="pharmacy-table">
                    <caption className="pharmacy-sr-only">
                      Recent pharmacy stock movements
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col">Medicine</th>
                        <th scope="col">Movement</th>
                        <th scope="col">Quantity</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.recentStockTransactions.map((transaction) => (
                        <tr key={transaction.id}>
                          <td>
                            <span className="pharmacy-table__strong">
                              {transaction.medicine?.name || "Medicine"}
                            </span>
                            <span className="pharmacy-table__muted">
                              {transaction.batch?.batchNumber || "Batch"}
                            </span>
                          </td>
                          <td>
                            {labelFor(
                              STOCK_TRANSACTION_LABELS,
                              transaction.type,
                            )}
                          </td>
                          <td>
                            <span
                              className={`pharmacy-direction pharmacy-direction--${transaction.direction}`}
                            >
                              {transaction.direction === "out" ? "−" : "+"}
                              {transaction.quantity}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <PharmacyEmpty
                  title="No stock movements yet"
                  description="Stock receipts and adjustments will appear here."
                />
              )}
            </section>
          </div>

          <section className="staff-panel">
            <div className="staff-panel__header">
              <div>
                <h3 className="staff-panel__title">Dispensing tips</h3>
                <p className="staff-panel__subtitle">
                  Pharmacy inventory is batch-controlled and expiry-aware.
                </p>
              </div>
            </div>
            <ul className="pharmacy-tips">
              <li>Dispensing always uses the earliest expiring eligible batch first (FEFO).</li>
              <li>Expired batches are never allocated and are excluded from available stock.</li>
              <li>Prescriptions can be partially dispensed; each event is recorded separately.</li>
              <li>Stock adjustments always require a reason and are written to the ledger.</li>
            </ul>
          </section>
        </>
      )}
    </div>
  );
}

export default PharmacyDashboardPage;
