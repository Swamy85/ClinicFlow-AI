import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  CalendarCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ListOrdered,
  RefreshCw,
  Search,
  X,
} from "lucide-react";

import {
  checkInAppointment,
  listReceptionistAppointments,
} from "../../../services/receptionistService";
import {
  AppointmentStatusBadge,
  InlineNotice,
  ReceptionistEmpty,
  ReceptionistHeader,
  ReceptionistLoading,
} from "./ReceptionistComponents";
import {
  dateInTimeZone,
  formatAppointmentTime,
  patientDisplayName,
} from "./receptionistUtils";
import "../StaffPages.css";
import "./ReceptionistPages.css";

const VIEWS = [
  { id: "today", label: "Today" },
  { id: "upcoming", label: "Upcoming" },
  { id: "checked_in", label: "Checked in" },
  { id: "waiting", label: "Waiting" },
  { id: "completed", label: "Completed" },
];

function AppointmentCheckInPage() {
  const [view, setView] = useState("today");
  const [query, setQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [confirming, setConfirming] = useState(null);
  const [checkingIn, setCheckingIn] = useState(false);
  const [checkInError, setCheckInError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  useEffect(() => {
    let isCurrent = true;
    // Reset request state when filters change before loading the next result set.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError("");

    listReceptionistAppointments({
      view,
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
              "We couldn’t load appointments."
          );
        }
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [view, submittedQuery, page, refreshKey]);

  const submitSearch = (event) => {
    event.preventDefault();
    setPage(1);
    setSubmittedQuery(query.trim());
  };

  const selectView = (nextView) => {
    setView(nextView);
    setPage(1);
    setSuccessMessage("");
  };

  const tz = data?.timezone || "Asia/Kolkata";
  const today = dateInTimeZone(new Date(), tz);
  const appointments = data?.appointments || [];
  const pagination = data?.pagination;

  const canCheckIn = (appointment) =>
    !appointment.checkedInAt &&
    ["pending", "confirmed"].includes(appointment.status) &&
    dateInTimeZone(appointment.scheduledAt, tz) === today;

  const performCheckIn = async () => {
    if (!confirming || checkingIn) return;
    setCheckingIn(true);
    setCheckInError("");
    try {
      await checkInAppointment(confirming.id);
      setSuccessMessage(
        `${patientDisplayName(confirming.patient)} was checked in and added to the waiting queue.`
      );
      setConfirming(null);
      setRefreshKey((value) => value + 1);
    } catch (requestError) {
      setCheckInError(
        requestError.response?.data?.message ||
          "We couldn’t check in this patient."
      );
    } finally {
      setCheckingIn(false);
    }
  };

  return (
    <div className="staff-page">
      <ReceptionistHeader
        eyebrow="Appointment check-in"
        title="Patient arrival and check-in"
        subtitle="Verify the appointment, confirm arrival and add the patient to the waiting queue."
      >
        <Link
          className="staff-button staff-button--secondary"
          to="/staff/receptionist/queue"
        >
          <ListOrdered size={14} aria-hidden="true" />
          Waiting queue
        </Link>
        <button
          type="button"
          className="staff-button staff-button--secondary"
          onClick={() => setRefreshKey((value) => value + 1)}
          disabled={loading}
        >
          <RefreshCw size={14} aria-hidden="true" />
          Refresh
        </button>
      </ReceptionistHeader>

      <section className="staff-panel receptionist-toolbar">
        <div className="receptionist-tabs" role="tablist" aria-label="Appointment filters">
          {VIEWS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={view === item.id}
              className={view === item.id ? "is-active" : ""}
              onClick={() => selectView(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <form className="receptionist-searchbar receptionist-searchbar--compact" onSubmit={submitSearch}>
          <label className="receptionist-field receptionist-field--grow">
            <span>Find appointment</span>
            <div className="receptionist-search-input">
              <Search size={16} aria-hidden="true" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Patient name, phone, email or appointment ID"
              />
            </div>
          </label>
          <button type="submit" className="staff-button staff-button--secondary">
            Search
          </button>
        </form>
      </section>

      {successMessage && (
        <InlineNotice tone="success">
          <CheckCircle2 size={15} aria-hidden="true" />
          {successMessage}
        </InlineNotice>
      )}
      {error && <InlineNotice tone="error">{error}</InlineNotice>}

      {loading ? (
        <ReceptionistLoading label="Loading appointments…" />
      ) : appointments.length === 0 ? (
        <section className="staff-panel">
          <ReceptionistEmpty
            title="No appointments in this view"
            description="Try another filter or search for a patient by name, phone or appointment identifier."
          />
        </section>
      ) : (
        <section className="staff-panel staff-panel--flush">
          <div className="receptionist-table-wrap">
            <table className="receptionist-table">
              <thead>
                <tr>
                  <th>Patient</th>
                  <th>Doctor</th>
                  <th>Appointment time</th>
                  <th>Status</th>
                  <th>Check-in</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {appointments.map((appointment) => (
                  <tr key={appointment.id}>
                    <td>
                      <div className="receptionist-person">
                        <span className="receptionist-avatar">
                          {patientDisplayName(appointment.patient).charAt(0) || "P"}
                        </span>
                        <div>
                          <strong>{patientDisplayName(appointment.patient)}</strong>
                          <small>{appointment.patient?.phone || "No phone on record"}</small>
                        </div>
                      </div>
                    </td>
                    <td>
                      {appointment.doctor?.name
                        ? `Dr. ${appointment.doctor.name}`
                        : "—"}
                      {appointment.doctor?.designation && (
                        <small className="receptionist-cell-sub">
                          {appointment.doctor.designation}
                        </small>
                      )}
                    </td>
                    <td>{formatAppointmentTime(appointment.scheduledAt, tz)}</td>
                    <td>
                      <AppointmentStatusBadge status={appointment.status} />
                      {appointment.queue && (
                        <small className="receptionist-cell-sub">
                          Queue: {appointment.queue.status.replaceAll("_", " ")}
                        </small>
                      )}
                    </td>
                    <td>
                      {appointment.checkedInAt
                        ? formatAppointmentTime(appointment.checkedInAt, tz)
                        : canCheckIn(appointment)
                          ? "Ready"
                          : "Not available"}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="staff-button staff-button--primary receptionist-button--small"
                        onClick={() => {
                          setConfirming(appointment);
                          setCheckInError("");
                        }}
                        disabled={!canCheckIn(appointment)}
                      >
                        <CalendarCheck size={14} aria-hidden="true" />
                        Check in
                      </button>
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
        <div className="receptionist-modal-backdrop" role="presentation">
          <div
            className="receptionist-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="check-in-title"
          >
            <div className="receptionist-modal__header">
              <div>
                <p className="receptionist-modal__eyebrow">Confirm arrival</p>
                <h3 id="check-in-title">Check in this patient?</h3>
              </div>
              <button
                type="button"
                aria-label="Close check-in confirmation"
                onClick={() => setConfirming(null)}
                disabled={checkingIn}
              >
                <X size={18} />
              </button>
            </div>

            <dl className="receptionist-detail-grid receptionist-detail-grid--review">
              <div>
                <dt>Patient</dt>
                <dd>{patientDisplayName(confirming.patient)}</dd>
              </div>
              <div>
                <dt>Doctor</dt>
                <dd>
                  {confirming.doctor?.name
                    ? `Dr. ${confirming.doctor.name}`
                    : "—"}
                </dd>
              </div>
              <div>
                <dt>Appointment</dt>
                <dd>{formatAppointmentTime(confirming.scheduledAt, tz)}</dd>
              </div>
              <div>
                <dt>Identifier</dt>
                <dd><code className="receptionist-id">{confirming.id}</code></dd>
              </div>
            </dl>

            <p className="receptionist-help-text">
              Confirming check-in records the arrival time and adds the patient
              to the doctor’s waiting queue. It does not change the clinical
              appointment status.
            </p>

            {checkInError && <InlineNotice tone="error">{checkInError}</InlineNotice>}

            <div className="receptionist-actions">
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
                {checkingIn ? "Checking in…" : "Confirm check-in"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AppointmentCheckInPage;
