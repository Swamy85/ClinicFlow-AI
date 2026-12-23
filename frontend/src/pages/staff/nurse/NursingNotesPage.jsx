import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  History,
  Lock,
  NotebookPen,
  PencilLine,
  RefreshCw,
  X,
} from "lucide-react";

import {
  amendNursingNote,
  createNursingNote,
  getNursingWorkspace,
} from "../../../services/nursingService";
import {
  InlineNotice,
  NurseEmpty,
  NurseError,
  NurseHeader,
  NurseLoading,
  NursingStatusBadge,
} from "./NurseComponents";
import NursingPatientPicker from "./NursingPatientPicker";
import {
  doctorDisplayName,
  formatAppointmentTime,
  formatDateTime,
  patientDisplayName,
} from "./nurseUtils";
import "../StaffPages.css";
import "./NursePages.css";

const MAX_NOTE_LENGTH = 5000;
const MAX_REASON_LENGTH = 500;

function NursingNotesPage() {
  const { appointmentId } = useParams();
  const [workspace, setWorkspace] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  const [content, setContent] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState("");
  const [amendingNote, setAmendingNote] = useState(null);
  const [amendmentContent, setAmendmentContent] = useState("");
  const [amendmentReason, setAmendmentReason] = useState("");
  const [amendError, setAmendError] = useState("");
  const [amending, setAmending] = useState(false);

  useEffect(() => {
    if (!appointmentId) return undefined;

    let isCurrent = true;
    // Reset request state when the patient workspace changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setError("");

    getNursingWorkspace(appointmentId)
      .then((result) => {
        if (isCurrent) {
          setWorkspace(result);
          setSuccess("");
          setContent("");
          setSubmitError("");
        }
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(
            requestError.response?.data?.message ||
              "We couldn’t load this nursing workspace."
          );
        }
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [appointmentId, retryKey]);

  if (!appointmentId) {
    return (
      <NursingPatientPicker
        eyebrow="Nursing notes"
        title="Choose a patient for nursing notes"
        description="Select one of your active nursing assignments. Nursing notes are internal to the care team and are not exposed in the patient portal."
        actionPath="notes"
        actionLabel="Open nursing notes"
        emptyTitle="No active nursing patients"
        emptyDescription="Claim a reception-checked-in patient from nursing check-in before adding nursing notes."
      />
    );
  }

  const assignment = workspace?.assignment;
  const notes = workspace?.notes || [];
  const timezone = workspace?.timezone;
  const canAdd = Boolean(workspace?.permissions?.canAddNotes);
  const canAmend = Boolean(workspace?.permissions?.canAmendNotes);
  const patient = assignment?.patient;

  const createNote = async (event) => {
    event.preventDefault();
    const trimmed = content.trim();
    if (submitting || !canAdd) return;

    if (!trimmed) {
      setSubmitError("Write a nursing note before saving.");
      return;
    }

    setSubmitting(true);
    setSubmitError("");
    setSuccess("");

    try {
      const result = await createNursingNote(appointmentId, {
        content: trimmed,
      });
      setWorkspace((current) =>
        current ? { ...current, notes: [result.note, ...current.notes] } : current
      );
      setContent("");
      setSuccess("Nursing note added. The original content is preserved.");
    } catch (requestError) {
      setSubmitError(
        requestError.response?.data?.message ||
          "We couldn’t save this nursing note. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openAmendment = (note) => {
    setAmendingNote(note);
    setAmendmentContent(note.currentContent || note.content || "");
    setAmendmentReason("");
    setAmendError("");
  };

  const submitAmendment = async (event) => {
    event.preventDefault();
    if (!amendingNote || amending) return;

    const trimmed = amendmentContent.trim();
    if (!trimmed) {
      setAmendError("Write the amended nursing note before saving.");
      return;
    }

    setAmending(true);
    setAmendError("");
    setSuccess("");

    try {
      const result = await amendNursingNote(appointmentId, amendingNote.id, {
        content: trimmed,
        reason: amendmentReason.trim(),
      });
      setWorkspace((current) =>
        current
          ? {
              ...current,
              notes: current.notes.map((note) =>
                note.id === result.note.id ? result.note : note
              ),
            }
          : current
      );
      setAmendingNote(null);
      setSuccess(
        "Amendment added. The original note and the amendment history are preserved."
      );
    } catch (requestError) {
      setAmendError(
        requestError.response?.data?.message ||
          "We couldn’t add this amendment. Please try again."
      );
    } finally {
      setAmending(false);
    }
  };

  const retry = () => {
    setLoading(true);
    setError("");
    setRetryKey((value) => value + 1);
  };

  return (
    <div className="staff-page">
      <NurseHeader
        eyebrow="Nursing notes"
        title="Internal nursing notes"
        subtitle="Document nursing observations for this visit. Notes are separate from doctor clinical notes and are never shown in the patient portal."
      >
        <Link
          className="staff-button staff-button--secondary"
          to={`/staff/nurse/appointments/${appointmentId}/vitals`}
        >
          <Activity size={14} aria-hidden="true" />
          Vitals
        </Link>
        <Link
          className="staff-button staff-button--secondary"
          to="/staff/nurse/patients"
        >
          <ClipboardList size={14} aria-hidden="true" />
          Assigned patients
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
      </NurseHeader>

      {loading ? (
        <NurseLoading label="Loading the patient’s nursing notes…" />
      ) : error ? (
        <NurseError
          title="We couldn’t load this nursing workspace"
          description={error}
          onRetry={retry}
        />
      ) : workspace ? (
        <>
          <section className="staff-panel nurse-context-card">
            <div className="nurse-context-card__identity">
              <span className="nurse-avatar nurse-avatar--large" aria-hidden="true">
                {patientDisplayName(patient).charAt(0).toUpperCase() || "P"}
              </span>
              <div>
                <h3>{patientDisplayName(patient)}</h3>
                <p>
                  {patient?.phone || "No phone on record"}
                  {patient?.bloodGroup ? ` · Blood group ${patient.bloodGroup}` : ""}
                  {patient?.dateOfBirth ? ` · DOB ${patient.dateOfBirth}` : ""}
                </p>
              </div>
            </div>
            <dl className="nurse-context-grid">
              <div>
                <dt>Doctor</dt>
                <dd>
                  {assignment?.doctor?.name
                    ? `Dr. ${doctorDisplayName(assignment.doctor)}`
                    : "—"}
                </dd>
              </div>
              <div>
                <dt>Appointment</dt>
                <dd>
                  {formatAppointmentTime(
                    assignment?.appointment?.scheduledAt,
                    timezone
                  )}
                </dd>
              </div>
              <div>
                <dt>Nursing check-in</dt>
                <dd>{formatAppointmentTime(assignment?.checkedInAt, timezone)}</dd>
              </div>
              <div>
                <dt>Assignment status</dt>
                <dd>
                  <NursingStatusBadge status={assignment?.status} />
                </dd>
              </div>
            </dl>
          </section>

          <InlineNotice tone="info">
            <Lock size={15} aria-hidden="true" />
            Nursing notes are internal to the care team. They are not visible in
            the Patient Portal and do not replace doctor clinical notes.
          </InlineNotice>

          {success && (
            <InlineNotice tone="success">
              <CheckCircle2 size={15} aria-hidden="true" />
              {success}
            </InlineNotice>
          )}

          {!canAdd && (
            <InlineNotice tone="warning">
              <Lock size={15} aria-hidden="true" />
              This nursing assignment is no longer active. Notes are read-only.
            </InlineNotice>
          )}

          <div className="nurse-notes-layout">
            <section className="staff-panel">
              <div className="staff-panel__header">
                <div>
                  <h3 className="staff-panel__title">Add a nursing note</h3>
                  <p className="staff-panel__subtitle">
                    The original note is immutable. Corrections are added as
                    amendments with their own timestamp.
                  </p>
                </div>
              </div>

              <form className="nurse-note-form" onSubmit={createNote}>
                <label className="nurse-field" htmlFor="nurse-note-content">
                  <span>
                    Observation
                    <small>
                      {content.length}/{MAX_NOTE_LENGTH}
                    </small>
                  </span>
                  <textarea
                    id="nurse-note-content"
                    rows={7}
                    maxLength={MAX_NOTE_LENGTH}
                    value={content}
                    onChange={(event) => setContent(event.target.value)}
                    disabled={!canAdd || submitting}
                    placeholder="Record nursing observations, patient comfort, mobility, intake/output or handover details."
                  />
                </label>

                {submitError && (
                  <InlineNotice tone="error">{submitError}</InlineNotice>
                )}

                <div className="nurse-form-actions">
                  <p className="nurse-help-text">
                    Notes are visible only to authorised clinical staff. They are
                    never returned by patient portal endpoints.
                  </p>
                  <button
                    type="submit"
                    className="staff-button staff-button--primary"
                    disabled={!canAdd || submitting}
                  >
                    <NotebookPen size={14} aria-hidden="true" />
                    {submitting ? "Saving note…" : "Save nursing note"}
                  </button>
                </div>
              </form>
            </section>

            <section className="staff-panel">
              <div className="staff-panel__header">
                <div>
                  <h3 className="staff-panel__title">
                    Notes for this visit <small>{notes.length}</small>
                  </h3>
                  <p className="staff-panel__subtitle">
                    Original content and the full amendment history are kept.
                  </p>
                </div>
              </div>

              {notes.length === 0 ? (
                <NurseEmpty
                  title="No nursing notes yet"
                  description="Add the first observation using the form. Notes stay attached to your nursing assignment."
                />
              ) : (
                <ol className="nurse-note-list">
                  {notes.map((note) => (
                    <li className="nurse-note-card" key={note.id}>
                      <div className="nurse-note-card__head">
                        <div>
                          <strong>
                            {note.author?.name || "Nurse"}
                          </strong>
                          <span>
                            {formatDateTime(note.createdAt, timezone)}
                          </span>
                        </div>
                        <div className="nurse-note-card__actions">
                          {note.amendments?.length > 0 && (
                            <span className="nurse-meta-pill">
                              {note.amendments.length} amendment
                              {note.amendments.length === 1 ? "" : "s"}
                            </span>
                          )}
                          {canAmend && (
                            <button
                              type="button"
                              className="staff-button staff-button--secondary staff-button--small"
                              onClick={() => openAmendment(note)}
                            >
                              <PencilLine size={13} aria-hidden="true" />
                              Amend
                            </button>
                          )}
                        </div>
                      </div>

                      <p className="nurse-note-card__content">
                        {note.currentContent || note.content}
                      </p>

                      {note.amendments?.length > 0 && (
                        <details className="nurse-note-card__history">
                          <summary>
                            <History size={13} aria-hidden="true" />
                            Original and amendments
                          </summary>
                          <div className="nurse-note-card__original">
                            <span>Original note</span>
                            <p>{note.content}</p>
                          </div>
                          <ol className="nurse-amendment-list">
                            {note.amendments.map((amendment, index) => (
                              <li key={amendment.id || `${note.id}-${index}`}>
                                <div className="nurse-amendment__head">
                                  <strong>Amendment {index + 1}</strong>
                                  <span>
                                    {formatDateTime(amendment.amendedAt, timezone)}
                                  </span>
                                </div>
                                <p>{amendment.content}</p>
                                {amendment.reason && (
                                  <small>Reason: {amendment.reason}</small>
                                )}
                              </li>
                            ))}
                          </ol>
                        </details>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>
        </>
      ) : (
        <NurseError title="Nursing workspace unavailable" onRetry={retry} />
      )}

      <div className="nurse-page-footer">
        <Link className="staff-panel__link" to="/staff/nurse/patients">
          Back to assigned patients
          <ArrowRight size={13} aria-hidden="true" />
        </Link>
      </div>

      {amendingNote && (
        <div className="nurse-modal-backdrop" role="presentation">
          <div
            className="nurse-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="nurse-amend-title"
          >
            <div className="nurse-modal__header">
              <div>
                <p className="nurse-modal__eyebrow">Amend nursing note</p>
                <h3 id="nurse-amend-title">Add an amendment</h3>
              </div>
              <button
                type="button"
                aria-label="Close amendment dialog"
                onClick={() => setAmendingNote(null)}
                disabled={amending}
              >
                <X size={18} />
              </button>
            </div>

            <div className="nurse-note-card__original nurse-note-card__original--modal">
              <span>Original note</span>
              <p>{amendingNote.content}</p>
              <small>
                {formatDateTime(amendingNote.createdAt, timezone)}
              </small>
            </div>

            <form className="nurse-note-form" onSubmit={submitAmendment}>
              <label className="nurse-field" htmlFor="nurse-amendment-content">
                <span>
                  Amended note
                  <small>
                    {amendmentContent.length}/{MAX_NOTE_LENGTH}
                  </small>
                </span>
                <textarea
                  id="nurse-amendment-content"
                  rows={6}
                  maxLength={MAX_NOTE_LENGTH}
                  value={amendmentContent}
                  onChange={(event) =>
                    setAmendmentContent(event.target.value)
                  }
                  disabled={amending}
                />
              </label>

              <label className="nurse-field" htmlFor="nurse-amendment-reason">
                <span>
                  Reason for amendment
                  <small>
                    Optional · {amendmentReason.length}/{MAX_REASON_LENGTH}
                  </small>
                </span>
                <input
                  id="nurse-amendment-reason"
                  type="text"
                  maxLength={MAX_REASON_LENGTH}
                  value={amendmentReason}
                  onChange={(event) =>
                    setAmendmentReason(event.target.value)
                  }
                  disabled={amending}
                  placeholder="For example: clarified patient mobility"
                />
              </label>

              {amendError && <InlineNotice tone="error">{amendError}</InlineNotice>}

              <div className="nurse-modal__actions">
                <button
                  type="button"
                  className="staff-button staff-button--secondary"
                  onClick={() => setAmendingNote(null)}
                  disabled={amending}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="staff-button staff-button--primary"
                  disabled={amending}
                >
                  <PencilLine size={14} aria-hidden="true" />
                  {amending ? "Saving amendment…" : "Save amendment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default NursingNotesPage;
