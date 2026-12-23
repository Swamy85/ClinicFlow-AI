import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, RefreshCw, Search } from "lucide-react";

import { listPharmacyPrescriptions } from "../../../services/pharmacyService";
import {
  DispensingStatusBadge,
  Pagination,
  PharmacyEmpty,
  PharmacyError,
  PharmacyHeader,
  PharmacyLoading,
} from "./PharmacyComponents";
import {
  doctorName,
  formatDate,
  getApiError,
  personName,
} from "./pharmacyUtils";
import "../StaffPages.css";
import "./PharmacyPages.css";

const STATUS_FILTERS = [
  { value: "all", label: "All prescriptions" },
  { value: "pending_dispensing", label: "Pending dispensing" },
  { value: "partially_dispensed", label: "Partially dispensed" },
  { value: "fully_dispensed", label: "Fully dispensed" },
  { value: "cancelled", label: "Cancelled" },
  { value: "expired", label: "Expired" },
];

function PharmacyPrescriptionsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const status = searchParams.get("status") || "all";
  const [prescriptions, setPrescriptions] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError("");

    listPharmacyPrescriptions({ status, q: query, page, limit: 20 })
      .then((result) => {
        if (!isCurrent) return;
        setPrescriptions(result.prescriptions || []);
        setPagination(result.pagination);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(
            getApiError(requestError, "We could not load the prescriptions."),
          );
        }
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [status, query, page, retryKey]);

  const submitSearch = (event) => {
    event.preventDefault();
    setPage(1);
    setQuery(search.trim());
  };

  const changeStatus = (value) => {
    setPage(1);
    if (value === "all") {
      setSearchParams({});
    } else {
      setSearchParams({ status: value });
    }
  };

  const retry = () => {
    setLoading(true);
    setRetryKey((value) => value + 1);
  };

  const hasFilters = status !== "all" || Boolean(query);

  return (
    <div className="staff-page">
      <PharmacyHeader
        eyebrow="Prescriptions"
        title="Prescription dispensing queue"
        subtitle="Finalized prescriptions from doctors, with pharmacy-safe patient and dispensing details."
      >
        <Link className="staff-button staff-button--secondary" to="/staff/pharmacy/dashboard">
          <ArrowLeft size={14} aria-hidden="true" />
          Dashboard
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
        <form className="pharmacy-searchbar" onSubmit={submitSearch} role="search">
          <div className="pharmacy-search-input">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search prescription number, patient, phone or medicine"
              aria-label="Search prescriptions"
            />
          </div>
          <button type="submit" className="staff-button staff-button--primary">
            Search
          </button>
        </form>

        <div className="pharmacy-filter-row">
          <label className="pharmacy-compact-field">
            <span>Dispensing status</span>
            <select
              value={status}
              onChange={(event) => changeStatus(event.target.value)}
            >
              {STATUS_FILTERS.map((option) => (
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
                setPage(1);
                setSearchParams({});
              }}
            >
              Clear filters
            </button>
          )}
        </div>
      </section>

      {loading ? (
        <PharmacyLoading label="Loading prescriptions..." />
      ) : error ? (
        <PharmacyError
          title="We could not load prescriptions"
          description={error}
          onRetry={retry}
        />
      ) : prescriptions.length === 0 ? (
        <section className="staff-panel">
          <PharmacyEmpty
            title="No prescriptions match these filters"
            description="Finalized prescriptions eligible for dispensing will appear here."
          />
        </section>
      ) : (
        <section className="staff-panel">
          <div className="pharmacy-table-wrap">
            <table className="pharmacy-table">
              <caption className="pharmacy-sr-only">
                Finalized prescriptions available to pharmacy
              </caption>
              <thead>
                <tr>
                  <th scope="col">Prescription</th>
                  <th scope="col">Patient</th>
                  <th scope="col">Prescriber</th>
                  <th scope="col">Issued</th>
                  <th scope="col">Medicines</th>
                  <th scope="col">Dispensing status</th>
                  <th scope="col">
                    <span className="pharmacy-sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {prescriptions.map((prescription) => (
                  <tr key={prescription.id}>
                    <td>
                      <Link
                        className="pharmacy-link"
                        to={`/staff/pharmacy/prescriptions/${prescription.id}`}
                      >
                        {prescription.prescriptionNumber}
                      </Link>
                      {prescription.dispensingStatusReason && (
                        <span className="pharmacy-table__muted">
                          {prescription.dispensingStatusReason}
                        </span>
                      )}
                    </td>
                    <td>
                      <span className="pharmacy-table__strong">
                        {personName(prescription.patient)}
                      </span>
                      <span className="pharmacy-table__muted">
                        {prescription.patient?.phone || "Phone not recorded"}
                      </span>
                    </td>
                    <td>{doctorName(prescription.doctor)}</td>
                    <td className="pharmacy-table__muted">
                      {formatDate(prescription.issueDate)}
                    </td>
                    <td>
                      {prescription.medicationCount} total
                      {prescription.dispensedMedicationCount > 0 && (
                        <span className="pharmacy-table__muted">
                          {prescription.dispensedMedicationCount} with dispensing
                        </span>
                      )}
                    </td>
                    <td>
                      <DispensingStatusBadge status={prescription.dispensingStatus} />
                    </td>
                    <td>
                      <Link
                        className="staff-button staff-button--secondary staff-button--small"
                        to={`/staff/pharmacy/prescriptions/${prescription.id}`}
                      >
                        Review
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
            label="prescriptions"
          />
        </section>
      )}
    </div>
  );
}

export default PharmacyPrescriptionsPage;
