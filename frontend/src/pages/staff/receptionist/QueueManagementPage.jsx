import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  BellRing,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  UserX,
  X,
} from "lucide-react";
import { useOutletContext } from "react-router-dom";

import {
  getReceptionistQueue,
  listReceptionistDoctors,
  updateQueueStatus,
} from "../../../services/receptionistService";
import {
  InlineNotice,
  QueueStatusBadge,
  ReceptionistEmpty,
  ReceptionistHeader,
  ReceptionistLoading,
} from "./ReceptionistComponents";
import {
  formatAppointmentTime,
  formatTimeOnly,
  patientDisplayName,
  waitingMinutesLabel,
} from "./receptionistUtils";
import "../StaffPages.css";
import "./ReceptionistPages.css";

const STATUS_TABS = [
  { id: "active", label: "Active" },
  { id: "waiting", label: "Waiting" },
  { id: "called", label: "Called" },
  { id: "in_consultation", label: "In consultation" },
  { id: "completed", label: "Completed" },
  { id: "removed", label: "Removed" },
];

function QueueManagementPage() {
  const { permissions = [] } = useOutletContext();
  const canManage = permissions.includes("queue:manage");

  const [status, setStatus] = useState("active");
  const [doctorId, setDoctorId] = useState("");
  const [doctors, setDoctors] = useState([]);
  const [query, setQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [updatingId, setUpdatingId] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [removeReason, setRemoveReason] = useState("");

  const loadQueue = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoading(true);
      else setRefreshing(true);
      setError("");
      try {
        const result = await getReceptionistQueue({
          status,
          q: submittedQuery,
          doctorId: doctorId || undefined,
          page,
          limit: 20,
        });
        setData(result);
      } catch (requestError) {
        setError(
          requestError.response?.data?.message ||
            "We couldn’t load the waiting queue."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [status, submittedQuery, doctorId, page]
  );

  useEffect(() => {
    // Start a new queue load when filters change.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadQueue();
  }, [loadQueue]);

  useEffect(() => {
    listReceptionistDoctors({ limit: 24 })
      .then((result) => setDoctors(result.doctors || []))
      .catch(() => setDoctors([]));
  }, []);

  useEffect(() => {
    if (status !== "active" && status !== "waiting" && status !== "called") {
      return undefined;
    }
    const timer = setInterval(() => loadQueue({ silent: true }), 30000);
    return () => clearInterval(timer);
  }, [loadQueue, status]);

  const submitSearch = (event) => {
    event.preventDefault();
    setPage(1);
    setSubmittedQuery(query.trim());
  };

  const selectStatus = (nextStatus) => {
    setStatus(nextStatus);
    setPage(1);
    setNotice("");
    setActionError("");
  };

  const changeDoctor = (value) => {
    setDoctorId(value);
    setPage(1);
  };

  const updateStatus = async (entry, nextStatus, reason = "") => {
    if (!canManage || updatingId) return;
    setUpdatingId(entry.id);
    setActionError("");
    setNotice("");
    try {
      await updateQueueStatus(entry.id, {
        status: nextStatus,
        removedReason: reason,
      });
      setNotice(
        nextStatus === "called"
          ? `${patientDisplayName(entry.patient)} has been marked as called.`
          : nextStatus === "waiting"
            ? `${patientDisplayName(entry.patient)} was returned to waiting.`
            : `${patientDisplayName(entry.patient)} was removed from the queue.`
      );
      setRemoving(null);
      setRemoveReason("");
      await loadQueue({ silent: true });
    } catch (requestError) {
      setActionError(
        requestError.response?.data?.message ||
          "We couldn’t update this queue entry."
      );
    } finally {
      setUpdatingId(null);
    }
  };

  const tz = "Asia/Kolkata";
  const queue = data?.queue || [];
  const pagination = data?.pagination;

  return (
    <div className="staff-page">
      <ReceptionistHeader
        eyebrow="Waiting queue"
        title="Patient waiting queue"
        subtitle="Ordered by check-in time within each doctor’s queue. Clinical completion is controlled by the doctor."
      >
        <button
          type="button"
          className="staff-button staff-button--secondary"
          onClick={() => loadQueue({ silent: true })}
          disabled={loading || refreshing}
        >
          <RefreshCw size={14} aria-hidden="true" />
          {refreshing ? "Refreshing…" : "Refresh"}
        </button>
      </ReceptionistHeader>

      <section className="staff-panel receptionist-toolbar">
        <div className="receptionist-tabs" role="tablist" aria-label="Queue filters">
          {STATUS_TABS.map((item) => (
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

        <div className="receptionist-filter-row">
          <label className="receptionist-field">
            <span>Doctor</span>
            <select
              value={doctorId}
              onChange={(event) => changeDoctor(event.target.value)}
            >
              <option value="">All doctors</option>
              {doctors.map((doctor) => (
                <option value={doctor.id} key={doctor.id}>
                  Dr. {doctor.fullName}
                </option>
              ))}
            </select>
          </label>

          <form className="receptionist-searchbar receptionist-searchbar--compact" onSubmit={submitSearch}>
            <label className="receptionist-field receptionist-field--grow">
              <span>Find patient</span>
              <div className="receptionist-search-input">
                <Search size={16} aria-hidden="true" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Patient name, phone or email"
                />
              </div>
            </label>
            <button type="submit" className="staff-button staff-button--secondary">
              Search
            </button>
          </form>
        </div>
      </section>

      {notice && (
        <InlineNotice tone="success">
          <CheckCircle2 size={15} aria-hidden="true" />
          {notice}
        </InlineNotice>
      )}
      {(error || actionError) && (
        <InlineNotice tone="error">{error || actionError}</InlineNotice>
      )}
      {!canManage && (
        <InlineNotice tone="info">
          Your designation can view the queue but cannot change queue states.
        </InlineNotice>
      )}

      {loading ? (
        <ReceptionistLoading label="Loading the waiting queue…" />
      ) : queue.length === 0 ? (
        <section className="staff-panel">
          <ReceptionistEmpty
            title="The queue is clear"
            description="Patients appear here after a receptionist checks in their appointment."
          />
          <div className="receptionist-empty-action">
            <Link
              className="staff-button staff-button--secondary"
              to="/staff/receptionist/check-in"
            >
              Go to check-in
            </Link>
          </div>
        </section>
      ) : (
        <section className="staff-panel staff-panel--flush">
          <div className="receptionist-table-wrap">
            <table className="receptionist-table">
              <thead>
                <tr>
                  <th>Position</th>
                  <th>Patient</th>
                  <th>Doctor</th>
                  <th>Appointment</th>
                  <th>Checked in</th>
                  <th>Waiting</th>
                  <th>Queue status</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {queue.map((entry) => (
                  <tr key={entry.id}>
                    <td>
                      <span className="receptionist-position">
                        {entry.position ?? "—"}
                      </span>
                    </td>
                    <td>
                      <div className="receptionist-person">
                        <span className="receptionist-avatar">
                          {patientDisplayName(entry.patient).charAt(0) || "P"}
                        </span>
                        <div>
                          <strong>{patientDisplayName(entry.patient)}</strong>
                          <small>{entry.patient?.phone || "No phone on record"}</small>
                        </div>
                      </div>
                    </td>
                    <td>
                      {entry.doctor?.name ? `Dr. ${entry.doctor.name}` : "—"}
                    </td>
                    <td>
                      {entry.appointment
                        ? `${formatAppointmentTime(entry.appointment.scheduledAt, tz)} · ${formatTimeOnly(entry.appointment.scheduledAt, tz)}`
                        : "—"}
                    </td>
                    <td>{formatTimeOnly(entry.checkedInAt, tz)}</td>
                    <td>{waitingMinutesLabel(entry.waitingMinutes)}</td>
                    <td>
                      <QueueStatusBadge status={entry.status} />
                    </td>
                    <td>
                      {canManage && (
                        <div className="receptionist-row-actions">
                          {entry.status === "waiting" && (
                            <button
                              type="button"
                              className="staff-button staff-button--primary receptionist-button--small"
                              onClick={() => updateStatus(entry, "called")}
                              disabled={Boolean(updatingId)}
                            >
                              <BellRing size={14} aria-hidden="true" />
                              Call
                            </button>
                          )}
                          {entry.status === "called" && (
                            <button
                              type="button"
                              className="staff-button staff-button--secondary receptionist-button--small"
                              onClick={() => updateStatus(entry, "waiting")}
                              disabled={Boolean(updatingId)}
                            >
                              Return to waiting
                            </button>
                          )}
                          {["waiting", "called"].includes(entry.status) && (
                            <button
                              type="button"
                              className="staff-button staff-button--ghost receptionist-button--small receptionist-button--danger"
                              onClick={() => {
                                setRemoving(entry);
                                setRemoveReason("");
                                setActionError("");
                              }}
                              disabled={Boolean(updatingId)}
                            >
                              <UserX size={14} aria-hidden="true" />
                              Remove
                            </button>
                          )}
                        </div>
                      )}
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

      {removing && (
        <div className="receptionist-modal-backdrop" role="presentation">
          <div
            className="receptionist-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="remove-queue-title"
          >
            <div className="receptionist-modal__header">
              <div>
                <p className="receptionist-modal__eyebrow">Queue action</p>
                <h3 id="remove-queue-title">Remove patient from queue?</h3>
              </div>
              <button
                type="button"
                aria-label="Close removal dialog"
                onClick={() => setRemoving(null)}
                disabled={Boolean(updatingId)}
              >
                <X size={18} />
              </button>
            </div>

            <p className="receptionist-help-text">
              Remove {patientDisplayName(removing.patient)} only if they have
              left or no longer need to wait. The appointment record is not
              cancelled or completed.
            </p>

            <label className="receptionist-field">
              <span>Reason (optional)</span>
              <input
                value={removeReason}
                onChange={(event) => setRemoveReason(event.target.value)}
                maxLength={300}
                placeholder="Patient left the clinic"
              />
            </label>

            {actionError && <InlineNotice tone="error">{actionError}</InlineNotice>}

            <div className="receptionist-actions">
              <button
                type="button"
                className="staff-button staff-button--secondary"
                onClick={() => setRemoving(null)}
                disabled={Boolean(updatingId)}
              >
                Keep in queue
              </button>
              <button
                type="button"
                className="staff-button staff-button--primary"
                onClick={() => updateStatus(removing, "removed", removeReason)}
                disabled={Boolean(updatingId)}
              >
                {updatingId ? "Removing…" : "Remove from queue"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default QueueManagementPage;
