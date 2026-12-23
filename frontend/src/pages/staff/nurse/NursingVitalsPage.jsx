import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Lock,
  NotebookPen,
  RefreshCw,
} from "lucide-react";

import {
  getNursingWorkspace,
  recordNursingVitals,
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
  NURSING_VITAL_SECTIONS,
  VITAL_FIELDS,
  buildVitalsSummary,
  doctorDisplayName,
  emptyVitalsForm,
  formatAppointmentTime,
  patientDisplayName,
  recorderRoleLabel,
  sourceLabel,
  validateVitalsForm,
} from "./nurseUtils";
import "../StaffPages.css";
import "./NursePages.css";

function vitalInputId(field) {
  return `nurse-vital-${field}`;
}

function NursingVitalsPage() {
  const { appointmentId } = useParams();
  const [workspace, setWorkspace] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  const [form, setForm] = useState({ ...emptyVitalsForm });
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState("");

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
          setForm({ ...emptyVitalsForm });
          setFieldErrors({});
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
        eyebrow="Record vitals"
        title="Choose a patient to record vitals"
        description="Select one of your active nursing assignments. Vitals are append-only and keep the original measurement time, units and recorder identity."
        actionPath="vitals"
        actionLabel="Record vitals"
        emptyTitle="No active nursing patients"
        emptyDescription="Claim a reception-checked-in patient from nursing check-in before recording vitals."
      />
    );
  }

  const assignment = workspace?.assignment;
  const vitals = workspace?.vitals || [];
  const timezone = workspace?.timezone;
  const canRecord = Boolean(workspace?.permissions?.canRecordVitals);
  const patient = assignment?.patient;

  const updateField = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const submitVitals = async (event) => {
    event.preventDefault();
    if (submitting || !canRecord) return;

    const validation = validateVitalsForm(form);
    setFieldErrors(validation.errors);
    setSubmitError("");
    setSuccess("");

    if (!validation.valid) return;

    setSubmitting(true);
    try {
      const result = await recordNursingVitals(appointmentId, validation.payload);
      setWorkspace((current) =>
        current
          ? { ...current, vitals: [result.vitals, ...current.vitals] }
          : current
      );
      setForm({ ...emptyVitalsForm });
      setFieldErrors({});
      setSuccess("Vitals recorded. The new reading has been added to history.");
    } catch (requestError) {
      const responseErrors = requestError.response?.data?.errors || [];
      const nextErrors = {};
      responseErrors.forEach((item) => {
        if (item.field) nextErrors[item.field.split(".")[0]] = item.message;
      });
      setFieldErrors(nextErrors);
      setSubmitError(
        requestError.response?.data?.message ||
          "We couldn’t record these vitals. Please review the values and try again."
      );
    } finally {
      setSubmitting(false);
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
        eyebrow="Vital signs"
        title="Record patient vitals"
        subtitle="Blood pressure, temperature, pulse, SpO2, height and weight are recorded in order and preserved as separate readings."
      >
        <Link
          className="staff-button staff-button--secondary"
          to={`/staff/nurse/appointments/${appointmentId}/notes`}
        >
          <NotebookPen size={14} aria-hidden="true" />
          Nursing notes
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
        <NurseLoading label="Loading the patient’s vitals workspace…" />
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

          {success && (
            <InlineNotice tone="success">
              <CheckCircle2 size={15} aria-hidden="true" />
              {success}
            </InlineNotice>
          )}

          {!canRecord && (
            <InlineNotice tone="warning">
              <Lock size={15} aria-hidden="true" />
              This nursing assignment is no longer active. Vitals history is
              read-only and existing measurements cannot be changed.
            </InlineNotice>
          )}

          <div className="nurse-vitals-layout">
            <section className="staff-panel">
              <div className="staff-panel__header">
                <div>
                  <h3 className="staff-panel__title">New vital reading</h3>
                  <p className="staff-panel__subtitle">
                    Enter at least one measurement. Every submission creates a
                    new historical record.
                  </p>
                </div>
                <span className="nurse-append-pill">Append-only</span>
              </div>

              <form className="nurse-vitals-form" onSubmit={submitVitals} noValidate>
                {NURSING_VITAL_SECTIONS.map((section) => (
                  <fieldset className="nurse-vitals-section" key={section.key}>
                    <legend>{section.label}</legend>
                    <p className="nurse-help-text">{section.hint}</p>
                    <div className="nurse-vitals-grid">
                      {section.fields.map((field) => {
                        const meta = VITAL_FIELDS[field];
                        const inputId = vitalInputId(field);

                        return (
                          <div className="nurse-vital-field" key={field}>
                            <label htmlFor={inputId}>
                              {meta.label}
                              <span>{meta.unit}</span>
                            </label>
                            <div
                              className={`nurse-vital-input${fieldErrors[field] ? " has-error" : ""}`}
                            >
                              <input
                                id={inputId}
                                type="number"
                                inputMode="decimal"
                                min={meta.min}
                                max={meta.max}
                                step={meta.step}
                                value={form[field]}
                                onChange={(event) =>
                                  updateField(field, event.target.value)
                                }
                                aria-invalid={Boolean(fieldErrors[field])}
                                aria-describedby={
                                  fieldErrors[field]
                                    ? `${inputId}-error`
                                    : undefined
                                }
                                disabled={!canRecord || submitting}
                                placeholder={`${meta.min}–${meta.max}`}
                              />
                              <span aria-hidden="true">{meta.unit}</span>
                            </div>
                            {fieldErrors[field] && (
                              <small
                                className="nurse-field-error"
                                id={`${inputId}-error`}
                              >
                                {fieldErrors[field]}
                              </small>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </fieldset>
                ))}

                <label className="nurse-field" htmlFor="nurse-vitals-notes">
                  <span>
                    Measurement notes <small>Optional</small>
                  </span>
                  <textarea
                    id="nurse-vitals-notes"
                    rows={3}
                    maxLength={1000}
                    value={form.notes}
                    onChange={(event) => updateField("notes", event.target.value)}
                    disabled={!canRecord || submitting}
                    placeholder="Position, device, patient condition or anything relevant to this reading."
                  />
                </label>

                {fieldErrors.measuredAt && (
                  <p className="nurse-field-error" role="alert">
                    {fieldErrors.measuredAt}
                  </p>
                )}

                {submitError && <InlineNotice tone="error">{submitError}</InlineNotice>}

                <div className="nurse-form-actions">
                  <p className="nurse-help-text">
                    Saved readings cannot be edited or deleted. Add a new reading
                    if a measurement needs correction.
                  </p>
                  <button
                    type="submit"
                    className="staff-button staff-button--primary"
                    disabled={!canRecord || submitting}
                  >
                    <Activity size={14} aria-hidden="true" />
                    {submitting ? "Saving vitals…" : "Save vital reading"}
                  </button>
                </div>
              </form>
            </section>

            <section className="staff-panel">
              <div className="staff-panel__header">
                <div>
                  <h3 className="staff-panel__title">
                    Vitals history <small>{vitals.length}</small>
                  </h3>
                  <p className="staff-panel__subtitle">
                    Newest first, including readings recorded during doctor
                    consultations.
                  </p>
                </div>
              </div>

              {vitals.length === 0 ? (
                <NurseEmpty
                  title="No vitals recorded"
                  description="Save the first reading using the form. New measurements appear here immediately."
                />
              ) : (
                <ol className="nurse-history">
                  {vitals.map((reading) => {
                    const summary = buildVitalsSummary(reading);

                    return (
                      <li className="nurse-history__item" key={reading.id}>
                        <div className="nurse-history__head">
                          <div>
                            <strong>
                              {formatAppointmentTime(reading.measuredAt, timezone)}
                            </strong>
                            <span>
                              Recorded by {recorderRoleLabel(reading.recordedByRole)}
                              {" · "}
                              {sourceLabel(reading.source)}
                            </span>
                          </div>
                          {reading.nursingAssignmentId === assignment?.id && (
                            <span className="nurse-meta-pill">This visit</span>
                          )}
                        </div>

                        {summary.length ? (
                          <div className="nurse-history__chips">
                            {summary.map((item) => (
                              <span className="nurse-chip" key={item}>
                                {item}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <p className="nurse-help-text">
                            No values stored for this reading.
                          </p>
                        )}

                        {reading.notes && (
                          <p className="nurse-history__notes">{reading.notes}</p>
                        )}
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>
          </div>
        </>
      ) : (
        <NurseError
          title="Nursing workspace unavailable"
          onRetry={retry}
        />
      )}

      <div className="nurse-page-footer">
        <Link className="staff-panel__link" to="/staff/nurse/patients">
          Back to assigned patients
          <ArrowRight size={13} aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}

export default NursingVitalsPage;
