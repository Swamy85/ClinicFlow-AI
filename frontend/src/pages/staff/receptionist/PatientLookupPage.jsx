import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Search,
  UserPlus,
  UsersRound,
} from "lucide-react";

import { searchPatients } from "../../../services/receptionistService";
import {
  InlineNotice,
  ReceptionistEmpty,
  ReceptionistError,
  ReceptionistHeader,
  ReceptionistLoading,
} from "./ReceptionistComponents";
import "../StaffPages.css";
import "./ReceptionistPages.css";

const PATIENT_STATUS_LABELS = {
  active: "Active",
  inactive: "Inactive",
  suspended: "Suspended",
  pending_verification: "Pending verification",
};

function PatientLookupPage() {
  const [query, setQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [hasSearched, setHasSearched] = useState(false);

  useEffect(() => {
    if (!submittedQuery) return undefined;
    let isCurrent = true;
    // Reset request state when the query or page changes before loading results.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError("");

    searchPatients({ q: submittedQuery, page, limit: 10 })
      .then((data) => {
        if (isCurrent) setResult(data);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(
            requestError.response?.data?.message ||
              "We couldn’t search for patients. Please try again."
          );
          setResult(null);
        }
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [submittedQuery, page]);

  const submitSearch = (event) => {
    if (event) event.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setError("Enter at least 2 characters to search.");
      return;
    }
    setHasSearched(true);
    setPage(1);
    setSubmittedQuery(trimmed);
  };

  const goToPage = (nextPage) => {
    setPage(nextPage);
  };

  const patients = result?.patients || [];
  const pagination = result?.pagination;

  return (
    <div className="staff-page">
      <ReceptionistHeader
        eyebrow="Patient lookup"
        title="Find a patient"
        subtitle="Search by name, phone, email or patient identifier. Only administrative information is shown."
      >
        <Link
          className="staff-button staff-button--primary"
          to="/staff/receptionist/patients/new"
        >
          <UserPlus size={14} aria-hidden="true" />
          Register patient
        </Link>
      </ReceptionistHeader>

      <form className="staff-panel receptionist-searchbar" onSubmit={submitSearch}>
        <label className="receptionist-field receptionist-field--grow">
          <span>Search patients</span>
          <div className="receptionist-search-input">
            <Search size={17} aria-hidden="true" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Name, phone, email or patient ID"
              aria-label="Search patients"
            />
          </div>
        </label>
        <button type="submit" className="staff-button staff-button--primary">
          Search
        </button>
      </form>

      {error && <InlineNotice tone="error">{error}</InlineNotice>}

      {loading ? (
        <ReceptionistLoading label="Searching patient records…" />
      ) : !hasSearched ? (
        <section className="staff-panel">
          <ReceptionistEmpty
            title="Search for a patient"
            description="Use the search field above. Results show only details needed for registration, booking, check-in and communication."
          />
        </section>
      ) : result && patients.length === 0 ? (
        <section className="staff-panel">
          <ReceptionistEmpty
            title="No patients found"
            description="Check the spelling or try another phone number, email address or patient ID."
          />
          <div className="receptionist-empty-action">
            <Link
              className="staff-button staff-button--secondary"
              to="/staff/receptionist/patients/new"
            >
              Register a new patient
            </Link>
          </div>
        </section>
      ) : result ? (
        <section className="staff-panel staff-panel--flush">
          <div className="staff-panel__header receptionist-table-header">
            <div>
              <h3 className="staff-panel__title">
                <UsersRound size={16} aria-hidden="true" />
                {pagination?.total ?? patients.length} patient
                {pagination?.total === 1 ? "" : "s"} found
              </h3>
              <p className="staff-panel__subtitle">
                {submittedQuery ? `Results for “${submittedQuery}”` : ""}
              </p>
            </div>
          </div>

          <div className="receptionist-table-wrap">
            <table className="receptionist-table">
              <thead>
                <tr>
                  <th>Patient</th>
                  <th>Identifier</th>
                  <th>Phone</th>
                  <th>Email</th>
                  <th>Status</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {patients.map((patient) => (
                  <tr key={patient.id}>
                    <td>
                      <div className="receptionist-person">
                        <span className="receptionist-avatar">
                          {patient.fullName?.charAt(0)?.toUpperCase() || "P"}
                        </span>
                        <div>
                          <strong>{patient.fullName}</strong>
                          <small>
                            {patient.dateOfBirth
                              ? `DOB ${patient.dateOfBirth}`
                              : "DOB not provided"}
                          </small>
                        </div>
                      </div>
                    </td>
                    <td>
                      <code className="receptionist-id">{patient.id}</code>
                    </td>
                    <td>{patient.phone || "—"}</td>
                    <td>{patient.email}</td>
                    <td>
                      <span
                        className={`receptionist-badge receptionist-badge--patient-${String(
                          patient.status
                        ).replaceAll("_", "-")}`}
                      >
                        {PATIENT_STATUS_LABELS[patient.status] || patient.status}
                      </span>
                    </td>
                    <td>
                      <Link
                        className="staff-panel__link"
                        to={`/staff/receptionist/patients/${patient.id}`}
                      >
                        Open
                        <ArrowRight size={13} aria-hidden="true" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {pagination && pagination.pages > 1 && (
            <div className="receptionist-pagination">
              <button
                type="button"
                className="staff-button staff-button--secondary"
                onClick={() => goToPage(page - 1)}
                disabled={page <= 1 || loading}
              >
                <ChevronLeft size={14} aria-hidden="true" />
                Previous
              </button>
              <span>
                Page {pagination.page} of {pagination.pages}
              </span>
              <button
                type="button"
                className="staff-button staff-button--secondary"
                onClick={() => goToPage(page + 1)}
                disabled={page >= pagination.pages || loading}
              >
                Next
                <ChevronRight size={14} aria-hidden="true" />
              </button>
            </div>
          )}
        </section>
      ) : (
        <ReceptionistError
          title="Patient search unavailable"
          onRetry={submitSearch}
        />
      )}
    </div>
  );
}

export default PatientLookupPage;
