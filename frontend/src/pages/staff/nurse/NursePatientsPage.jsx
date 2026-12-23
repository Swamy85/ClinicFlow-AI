import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  ClipboardCheck,
  ChevronLeft,
  ChevronRight,
  NotebookPen,
  RefreshCw,
  Search,
} from "lucide-react";

import { listNurseAssignments } from "../../../services/nursingService";
import {
  InlineNotice,
  NurseEmpty,
  NurseError,
  NurseHeader,
  NurseLoading,
  NursingStatusBadge,
} from "./NurseComponents";
import {
  doctorDisplayName,
  formatAppointmentTime,
  patientDisplayName,
} from "./nurseUtils";
import "../StaffPages.css";
import "./NursePages.css";

const STATUS_VIEWS = [
  { id: "active", label: "Active" },
  { id: "checked_in", label: "In nursing care" },
  { id: "completed", label: "Completed" },
  { id: "cancelled", label: "Cancelled" },
];

function NursePatientsPage() {
  const [status, setStatus] = useState("active");
  const [query, setQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    // Reset request state when filters change.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError("");

    listNurseAssignments({
      status,
      q: submittedQuery,
      page,
      limit: 20,
    })
      .then((result) => {
        if (isCurrent) setData(result);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(
            requestError.response?.data?.message ||
              "We couldn’t load your nursing assignments."
          );
        }
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [status, submittedQuery, page, retryKey]);

  const submitSearch = (event) => {
    event.preventDefault();
    setPage(1);
    setSubmittedQuery(query.trim());
  };

  const selectStatus = (nextStatus) => {
    setStatus(nextStatus);
    setPage(1);
  };

  const assignments = data?.assignments || [];
  const pagination = data?.pagination;
  const timezone = data?.timezone;
  const activeStatus = status === "active" || status === "checked_in";

  return (
    <div className="staff-page">
      <NurseHeader
        eyebrow="Assigned patients"
        title="Your nursing assignments"
        subtitle="Every patient you claim through nursing check-in. Vitals and notes stay scoped to the authenticated nurse who owns the assignment."
      >
        <Link
          className="staff-button staff-button--primary"
          to="/staff/nurse/check-in"
        >
          <ClipboardCheck size={14} aria-hidden="true" />
          Nursing check-in
        </Link>
        <button
          type="button"
          className="staff-button staff-button--secondary"
          onClick={() => setRetryKey((value) => value + 1)}
          disabled={loading}
        >
          <RefreshCw size={14} aria-hidden="true" />
          Refresh
        </button>
      </NurseHeader>

      <section className="staff-panel nurse-toolbar">
        <div className="nurse-tabs" role="tablist" aria-label="Nursing assignment filters">
          {STATUS_VIEWS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={status === item.id}
              className={status === item.id ? "is-active" : ""}
              onClick={() => selectStatus(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <form className="nurse-searchbar" onSubmit={submitSearch}>
          <label className="nurse-field nurse-field--grow">
            <span>Find an assignment</span>
            <div className="nurse-search-input">
              <Search size={16} aria-hidden="true" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Patient name, phone, email or appointment ID"
                aria-label="Search nursing assignments"
                maxLength={80}
              />
            </div>
          </label>
          <button type="submit" className="staff-button staff-button--secondary">
            Search
          </button>
        </form>
      </section>

      {error && <InlineNotice tone="error">{error}</InlineNotice>}

      {loading ? (
        <NurseLoading label="Loading nursing assignments…" />
      ) : error && !data ? (
        <NurseError
          title="We couldn’t load your assignments"
          onRetry={() => setRetryKey((value) => value + 1)}
        />
      ) : assignments.length === 0 ? (
        <section className="staff-panel">
          <NurseEmpty
            title="No assignments in this view"
            description={
              status === "active"
                ? "Claim a reception-checked-in patient from nursing check-in to start."
                : "Try another status filter or search for a patient."
            }
          />
          {status === "active" && (
            <div className="nurse-empty-action">
              <Link
                className="staff-button staff-button--primary"
                to="/staff/nurse/check-in"
              >
                <ClipboardCheck size={14} aria-hidden="true" />
                Go to nursing check-in
              </Link>
            </div>
          )}
        </section>
      ) : (
        <section className="staff-panel staff-panel--flush">
          <div className="nurse-table-wrap">
            <table className="nurse-table">
              <thead>
                <tr>
                  <th>Patient</th>
                  <th>Doctor</th>
                  <th>Appointment</th>
                  <th>Status</th>
                  <th>Nursing check-in</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {assignments.map((assignment) => {
                  const appointmentId = assignment.appointment?.id;

                  return (
                    <tr key={assignment.id}>
                      <td>
                        <div className="nurse-person">
                          <span className="nurse-avatar" aria-hidden="true">
                            {patientDisplayName(assignment.patient)
                              .charAt(0)
                              .toUpperCase() || "P"}
                          </span>
                          <div>
                            <strong>
                              {patientDisplayName(assignment.patient)}
                            </strong>
                            <small>
                              {assignment.patient?.phone ||
                                "No phone on record"}
                            </small>
                          </div>
                        </div>
                      </td>
                      <td>
                        {assignment.doctor?.name
                          ? `Dr. ${doctorDisplayName(assignment.doctor)}`
                          : "—"}
                      </td>
                      <td>
                        {formatAppointmentTime(
                          assignment.appointment?.scheduledAt,
                          timezone
                        )}
                      </td>
                      <td>
                        <NursingStatusBadge status={assignment.status} />
                      </td>
                      <td>
                        {formatAppointmentTime(assignment.checkedInAt, timezone)}
                      </td>
                      <td>
                        {appointmentId ? (
                          <div className="nurse-row-actions">
                            <Link
                              className="staff-button staff-button--secondary staff-button--small"
                              to={`/staff/nurse/appointments/${appointmentId}/vitals`}
                            >
                              <Activity size={13} aria-hidden="true" />
                              Vitals
                            </Link>
                            <Link
                              className="staff-button staff-button--secondary staff-button--small"
                              to={`/staff/nurse/appointments/${appointmentId}/notes`}
                            >
                              <NotebookPen size={13} aria-hidden="true" />
                              Notes
                            </Link>
                          </div>
                        ) : (
                          <span className="nurse-muted">Unavailable</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {pagination && pagination.pages > 1 && (
            <div className="nurse-pagination">
              <button
                type="button"
                className="staff-button staff-button--secondary"
                onClick={() => setPage((value) => value - 1)}
                disabled={page <= 1}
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
                onClick={() => setPage((value) => value + 1)}
                disabled={page >= pagination.pages}
              >
                Next
                <ChevronRight size={14} aria-hidden="true" />
              </button>
            </div>
          )}
        </section>
      )}

      {!loading && !error && assignments.length > 0 && !activeStatus && (
        <p className="nurse-help-text">
          Completed and cancelled assignments are read-only. Historical vitals
          and notes remain available for review.
        </p>
      )}
    </div>
  );
}

export default NursePatientsPage;
