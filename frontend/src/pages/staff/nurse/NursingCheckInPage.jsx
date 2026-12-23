import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  RefreshCw,
  Search,
  X,
} from "lucide-react";

import {
  listNursingCheckInCandidates,
  nursingCheckIn,
} from "../../../services/nursingService";
import {
  InlineNotice,
  NurseEmpty,
  NurseError,
  NurseHeader,
  NurseLoading,
} from "./NurseComponents";
import {
  doctorDisplayName,
  formatAppointmentTime,
  patientDisplayName,
} from "./nurseUtils";
import "../StaffPages.css";
import "./NursePages.css";

function NursingCheckInPage() {
  const [query, setQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  const [confirming, setConfirming] = useState(null);
  const [checkingIn, setCheckingIn] = useState(false);
  const [checkInError, setCheckInError] = useState("");
  const [success, setSuccess] = useState(null);

  useEffect(() => {
    let isCurrent = true;
    // Reset request state when the search or page changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError("");

    listNursingCheckInCandidates({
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
              "We couldn’t load patients awaiting nursing check-in."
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

  const performCheckIn = async () => {
    if (!confirming || checkingIn) return;
    setCheckingIn(true);
    setCheckInError("");

    try {
      const result = await nursingCheckIn(confirming.id);
      setSuccess({
        patientName: patientDisplayName(confirming.patient),
        appointmentId: result.assignment?.appointment?.id || confirming.id,
        alreadyCheckedIn: Boolean(result.alreadyCheckedIn),
      });
      setConfirming(null);
      setRetryKey((value) => value + 1);
    } catch (requestError) {
      setCheckInError(
        requestError.response?.data?.message ||
          "We couldn’t complete nursing check-in for this patient."
      );
    } finally {
      setCheckingIn(false);
    }
  };

  const candidates = data?.appointments || [];
  const pagination = data?.pagination;
  const timezone = data?.timezone;

  return (
    <div className="staff-page">
      <NurseHeader
        eyebrow="Nursing check-in"
        title="Claim a reception-checked-in patient"
        subtitle="Nursing check-in is the nursing stage after the front desk confirms arrival. It never changes the receptionist check-in or waiting queue."
      >
        <Link
          className="staff-button staff-button--secondary"
          to="/staff/nurse/patients"
        >
          <ClipboardCheck size={14} aria-hidden="true" />
          Assigned patients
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
        <form className="nurse-searchbar" onSubmit={submitSearch}>
          <label className="nurse-field nurse-field--grow">
            <span>Find a checked-in patient</span>
            <div className="nurse-search-input">
              <Search size={16} aria-hidden="true" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Patient name, phone, email or appointment ID"
                aria-label="Search checked-in patients"
                maxLength={80}
              />
            </div>
          </label>
          <button type="submit" className="staff-button staff-button--secondary">
            Search
          </button>
        </form>
        <div className="nurse-flow-strip" aria-label="Nursing check-in requirements">
          <span className="nurse-step is-complete">Reception check-in</span>
          <ArrowRight size={13} aria-hidden="true" />
          <span className="nurse-step is-active">Nursing check-in</span>
          <ArrowRight size={13} aria-hidden="true" />
          <span className="nurse-step">Vitals</span>
          <ArrowRight size={13} aria-hidden="true" />
          <span className="nurse-step">Nursing notes</span>
        </div>
      </section>

      {success && (
        <InlineNotice tone="success">
          <CheckCircle2 size={15} aria-hidden="true" />
          <span>
            {success.alreadyCheckedIn
              ? `${success.patientName} is already assigned to you.`
              : `${success.patientName} was checked in to your nursing care.`}
          </span>
          <Link
            className="nurse-inline-action"
            to={`/staff/nurse/appointments/${success.appointmentId}/vitals`}
          >
            Record vitals
            <ArrowRight size={12} aria-hidden="true" />
          </Link>
        </InlineNotice>
      )}

      {error && <InlineNotice tone="error">{error}</InlineNotice>}

      {loading ? (
        <NurseLoading label="Loading patients awaiting nursing check-in…" />
      ) : error && !data ? (
        <NurseError
          title="We couldn’t load nursing check-in"
          onRetry={() => setRetryKey((value) => value + 1)}
        />
      ) : candidates.length === 0 ? (
        <section className="staff-panel">
          <NurseEmpty
            title="No patients are ready for nursing check-in"
            description="A patient appears here only after reception has checked them in today and they have not yet been claimed by a nurse."
          />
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
                  <th>Reception check-in</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {candidates.map((candidate) => (
                  <tr key={candidate.id}>
                    <td>
                      <div className="nurse-person">
                        <span className="nurse-avatar" aria-hidden="true">
                          {patientDisplayName(candidate.patient)
                            .charAt(0)
                            .toUpperCase() || "P"}
                        </span>
                        <div>
                          <strong>{patientDisplayName(candidate.patient)}</strong>
                          <small>
                            {candidate.patient?.phone || "No phone on record"}
                          </small>
                        </div>
                      </div>
                    </td>
                    <td>
                      {candidate.doctor?.name
                        ? `Dr. ${doctorDisplayName(candidate.doctor)}`
                        : "—"}
                    </td>
                    <td>{formatAppointmentTime(candidate.scheduledAt, timezone)}</td>
                    <td>
                      {formatAppointmentTime(
                        candidate.receptionCheckedInAt,
                        timezone
                      )}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="staff-button staff-button--primary staff-button--small"
                        onClick={() => {
                          setConfirming(candidate);
                          setCheckInError("");
                        }}
                      >
                        <CalendarCheck size={14} aria-hidden="true" />
                        Start nursing care
                      </button>
                    </td>
                  </tr>
                ))}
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

      {confirming && (
        <div className="nurse-modal-backdrop" role="presentation">
          <div
            className="nurse-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="nursing-check-in-title"
          >
            <div className="nurse-modal__header">
              <div>
                <p className="nurse-modal__eyebrow">Start nursing care</p>
                <h3 id="nursing-check-in-title">
                  Claim this patient for nursing?
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close nursing check-in confirmation"
                onClick={() => setConfirming(null)}
                disabled={checkingIn}
              >
                <X size={18} />
              </button>
            </div>

            <dl className="nurse-detail-grid">
              <div>
                <dt>Patient</dt>
                <dd>{patientDisplayName(confirming.patient)}</dd>
              </div>
              <div>
                <dt>Doctor</dt>
                <dd>
                  {confirming.doctor?.name
                    ? `Dr. ${doctorDisplayName(confirming.doctor)}`
                    : "—"}
                </dd>
              </div>
              <div>
                <dt>Appointment</dt>
                <dd>
                  {formatAppointmentTime(confirming.scheduledAt, timezone)}
                </dd>
              </div>
              <div>
                <dt>Reception checked in</dt>
                <dd>
                  {formatAppointmentTime(
                    confirming.receptionCheckedInAt,
                    timezone
                  )}
                </dd>
              </div>
            </dl>

            <p className="nurse-help-text">
              This creates your nursing assignment for the visit. It does not
              modify the receptionist check-in, appointment status or waiting
              queue. Once claimed, other nurses cannot check in the same
              patient.
            </p>

            {checkInError && (
              <InlineNotice tone="error">{checkInError}</InlineNotice>
            )}

            <div className="nurse-modal__actions">
              <button
                type="button"
                className="staff-button staff-button--secondary"
                onClick={() => setConfirming(null)}
                disabled={checkingIn}
              >
                Cancel
              </button>
              <button
                type="button"
                className="staff-button staff-button--primary"
                onClick={performCheckIn}
                disabled={checkingIn}
              >
                <CalendarCheck size={14} aria-hidden="true" />
                {checkingIn ? "Checking in…" : "Confirm nursing check-in"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default NursingCheckInPage;
