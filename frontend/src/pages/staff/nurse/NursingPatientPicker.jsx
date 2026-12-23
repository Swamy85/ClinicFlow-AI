import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Phone,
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

function NursingPatientPicker({
  eyebrow,
  title,
  description,
  actionPath,
  actionLabel,
  emptyTitle,
  emptyDescription,
}) {
  const [query, setQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    // Reset request state when the search or page changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError("");

    listNurseAssignments({
      status: "active",
      q: submittedQuery,
      page,
      limit: 12,
    })
      .then((result) => {
        if (isCurrent) setData(result);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(
            requestError.response?.data?.message ||
              "We couldn’t load your assigned patients."
          );
        }
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [submittedQuery, page, retryKey]);

  const submitSearch = (event) => {
    event.preventDefault();
    setPage(1);
    setSubmittedQuery(query.trim());
  };

  const assignments = data?.assignments || [];
  const pagination = data?.pagination;
  const timezone = data?.timezone;

  return (
    <div className="staff-page">
      <NurseHeader
        eyebrow={eyebrow}
        title={title}
        subtitle={description}
      >
        <Link
          className="staff-button staff-button--secondary"
          to="/staff/nurse/check-in"
        >
          <ClipboardCheck size={14} aria-hidden="true" />
          Nursing check-in
        </Link>
      </NurseHeader>

      <section className="staff-panel nurse-toolbar">
        <form className="nurse-searchbar" onSubmit={submitSearch}>
          <label className="nurse-field nurse-field--grow">
            <span>Find an assigned patient</span>
            <div className="nurse-search-input">
              <Search size={16} aria-hidden="true" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Patient name, phone, appointment ID"
                aria-label="Search assigned patients"
                maxLength={80}
              />
            </div>
          </label>
          <button type="submit" className="staff-button staff-button--secondary">
            Search
          </button>
          <button
            type="button"
            className="staff-button staff-button--ghost"
            onClick={() => setRetryKey((value) => value + 1)}
            disabled={loading}
          >
            Refresh
          </button>
        </form>
        <p className="nurse-help-text">
          Only patients you have checked into the nursing workflow appear here.
          Reception must confirm arrival before nursing check-in.
        </p>
      </section>

      {error && (
        <InlineNotice tone="error">
          {error}
          <button
            type="button"
            className="nurse-inline-action"
            onClick={() => setRetryKey((value) => value + 1)}
          >
            Try again
          </button>
        </InlineNotice>
      )}

      {loading ? (
        <NurseLoading label="Loading your active nursing patients…" />
      ) : error && !data ? (
        <NurseError
          title="We couldn’t load your patients"
          onRetry={() => setRetryKey((value) => value + 1)}
        />
      ) : assignments.length === 0 ? (
        <section className="staff-panel">
          <NurseEmpty
            title={emptyTitle}
            description={emptyDescription}
          />
          <div className="nurse-empty-action">
            <Link
              className="staff-button staff-button--primary"
              to="/staff/nurse/check-in"
            >
              <ClipboardCheck size={14} aria-hidden="true" />
              Go to nursing check-in
            </Link>
          </div>
        </section>
      ) : (
        <>
          <div className="nurse-patient-grid">
            {assignments.map((assignment) => {
              const patient = assignment.patient;
              const appointmentId = assignment.appointment?.id;
              const canOpen =
                assignment.permissions?.canRecordVitals && appointmentId;

              return (
                <article className="nurse-patient-card" key={assignment.id}>
                  <div className="nurse-patient-card__head">
                    <span className="nurse-avatar" aria-hidden="true">
                      {patientDisplayName(patient).charAt(0).toUpperCase() || "P"}
                    </span>
                    <div className="nurse-patient-card__identity">
                      <h3>{patientDisplayName(patient)}</h3>
                      <p>
                        <Phone size={12} aria-hidden="true" />
                        {patient?.phone || "No phone on record"}
                      </p>
                    </div>
                    <NursingStatusBadge status={assignment.status} />
                  </div>

                  <dl className="nurse-patient-card__meta">
                    <div>
                      <dt>Doctor</dt>
                      <dd>
                        {assignment.doctor?.name
                          ? `Dr. ${doctorDisplayName(assignment.doctor)}`
                          : "Doctor unavailable"}
                      </dd>
                    </div>
                    <div>
                      <dt>Appointment</dt>
                      <dd>
                        {formatAppointmentTime(
                          assignment.appointment?.scheduledAt,
                          timezone
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt>Nursing check-in</dt>
                      <dd>
                        {formatAppointmentTime(assignment.checkedInAt, timezone)}
                      </dd>
                    </div>
                  </dl>

                  <div className="nurse-patient-card__footer">
                    {patient?.bloodGroup && (
                      <span className="nurse-meta-pill">
                        Blood group {patient.bloodGroup}
                      </span>
                    )}
                    {patient?.dateOfBirth && (
                      <span className="nurse-meta-pill">
                        DOB {patient.dateOfBirth}
                      </span>
                    )}
                    {canOpen ? (
                      <Link
                        className="staff-button staff-button--primary staff-button--small"
                        to={`/staff/nurse/appointments/${appointmentId}/${actionPath}`}
                      >
                        {actionLabel}
                        <ArrowRight size={13} aria-hidden="true" />
                      </Link>
                    ) : (
                      <span className="nurse-muted">
                        Read-only history available from the patient record.
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {pagination && pagination.pages > 1 && (
            <div className="nurse-pagination">
              <button
                type="button"
                className="staff-button staff-button--secondary"
                onClick={() => setPage((value) => value - 1)}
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
                onClick={() => setPage((value) => value + 1)}
                disabled={page >= pagination.pages || loading}
              >
                Next
                <ChevronRight size={14} aria-hidden="true" />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default NursingPatientPicker;
