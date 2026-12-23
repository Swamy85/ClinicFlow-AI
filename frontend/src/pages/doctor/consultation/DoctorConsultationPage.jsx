import { useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock3,
  FileText,
  Globe2,
  HeartPulse,
  History,
  Pill,
  Plus,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Stethoscope,
  XCircle,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";

import {
  createConsultationNote,
  getConsultationWorkspace,
  recordConsultationVitals,
  releaseConsultation,
  releaseConsultationNote,
  saveConsultationDiagnosis,
  saveConsultationFollowUp,
  saveConsultationSymptoms,
  saveConsultationTreatmentPlan,
  updateConsultationNote,
} from "../../../services/consultationService";
import {
  formatAppointmentDateTime,
  getActionError,
  statusClass,
  statusLabel,
  typeLabel,
} from "../appointments/appointmentUtils";
import "./DoctorConsultationPage.css";

const DOCUMENT_STATUS_OPTIONS = [
  { value: "draft", label: "Draft" },
  { value: "final", label: "Final" },
];

const NOTE_STATUS_OPTIONS = [
  { value: "draft", label: "Draft note" },
  { value: "final", label: "Final note" },
];

const VITAL_FIELDS = [
  { key: "systolicPressure", label: "Systolic", unit: "mmHg", min: 50, max: 300, step: 1 },
  { key: "diastolicPressure", label: "Diastolic", unit: "mmHg", min: 30, max: 200, step: 1 },
  { key: "heartRate", label: "Heart rate", unit: "bpm", min: 20, max: 300, step: 1 },
  { key: "respiratoryRate", label: "Respiratory rate", unit: "breaths/min", min: 4, max: 80, step: 1 },
  { key: "temperatureCelsius", label: "Temperature", unit: "°C", min: 25, max: 45, step: 0.1 },
  { key: "oxygenSaturation", label: "Oxygen saturation", unit: "%", min: 50, max: 100, step: 1 },
  { key: "heightCm", label: "Height", unit: "cm", min: 30, max: 300, step: 0.1 },
  { key: "weightKg", label: "Weight", unit: "kg", min: 0.5, max: 500, step: 0.1 },
];

const emptySymptoms = () => ({
  chiefComplaint: "",
  description: "",
  duration: "",
  onset: "",
  details: "",
  status: "draft",
});

const emptyDiagnosis = () => ({
  primaryDiagnosis: "",
  secondaryDiagnosis: "",
  description: "",
  status: "draft",
});

const emptyTreatmentPlan = () => ({
  instructions: "",
  notes: "",
  status: "draft",
});

const emptyFollowUp = () => ({ followUpDate: "", note: "" });

const emptyVitals = () => ({
  measuredAt: "",
  systolicPressure: "",
  diastolicPressure: "",
  heartRate: "",
  respiratoryRate: "",
  temperatureCelsius: "",
  oxygenSaturation: "",
  heightCm: "",
  weightKg: "",
  notes: "",
});

const emptyForms = () => ({
  symptoms: emptySymptoms(),
  diagnosis: emptyDiagnosis(),
  treatmentPlan: emptyTreatmentPlan(),
  followUp: emptyFollowUp(),
});

const formsFromWorkspace = (workspace) => {
  const consultation = workspace?.consultation;
  const followUp = consultation?.followUp;

  return {
    symptoms: { ...emptySymptoms(), ...(consultation?.symptoms || {}) },
    diagnosis: { ...emptyDiagnosis(), ...(consultation?.diagnosis || {}) },
    treatmentPlan: {
      ...emptyTreatmentPlan(),
      ...(consultation?.treatmentPlan || {}),
    },
    followUp: {
      followUpDate: followUp?.date || "",
      note: followUp?.note || "",
    },
  };
};

const toDateTimeLabel = (value, timezone) => {
  const formatted = formatAppointmentDateTime(value, timezone);
  return formatted ? `${formatted.date} · ${formatted.time}` : null;
};

const toDateOnlyLabel = (value) => {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return new Intl.DateTimeFormat(undefined, { dateStyle: "long" }).format(date);
};

const todayInTimezone = (timezone) => {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone || "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return `${values.year}-${values.month}-${values.day}`;
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
};

const deriveBmi = (heightCm, weightKg) => {
  const height = Number(heightCm);
  const weight = Number(weightKg);
  if (!height || !weight || height <= 0 || weight <= 0) return null;
  return Math.round((weight / ((height / 100) ** 2)) * 10) / 10;
};

const pluralize = (count, singular, plural) =>
  `${count} ${count === 1 ? singular : plural}`;

function Field({ label, hint, children }) {
  return (
    <label className="doctor-consultation__field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

function SectionHeading({ eyebrow, title, description, action }) {
  return (
    <div className="doctor-consultation__section-heading">
      <div>
        <span>{eyebrow}</span>
        <h3>{title}</h3>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}

function EmptyState({ message }) {
  return <p className="doctor-consultation__empty">{message}</p>;
}

function DoctorConsultationPage() {
  const { appointmentId } = useParams();
  const [requestState, setRequestState] = useState(null);
  const [retryKey, setRetryKey] = useState(0);
  const [forms, setForms] = useState(emptyForms);
  const [vitalsForm, setVitalsForm] = useState(emptyVitals);
  const [newNote, setNewNote] = useState({ content: "", status: "draft" });
  const [editingNote, setEditingNote] = useState(null);
  const [saving, setSaving] = useState("");
  const [notice, setNotice] = useState(null);

  const requestVersion = `${appointmentId}:${retryKey}`;
  const isCurrent = requestState?.requestVersion === requestVersion;
  const loading = !isCurrent || requestState.phase === "loading";
  const workspace = isCurrent && requestState.phase === "loaded" ? requestState.data : null;
  const notFound = isCurrent && requestState.phase === "notFound";
  const error = isCurrent ? requestState.error || "" : "";
  const timezone = workspace?.timezone || "UTC";
  const canDocument = Boolean(workspace?.permissions?.canDocument);
  const canRelease = Boolean(workspace?.permissions?.canRelease);
  const consultationReleased = workspace?.consultation?.isReleased === true;

  useEffect(() => {
    const controller = new AbortController();
    getConsultationWorkspace(appointmentId, { signal: controller.signal })
      .then((data) => {
        if (!data?.appointment?.id || data.appointment.id !== appointmentId) {
          throw new Error("The consultation response was incomplete.");
        }
        setRequestState({ requestVersion, phase: "loaded", data });
        setForms(formsFromWorkspace(data));
        setVitalsForm(emptyVitals());
        setNewNote({ content: "", status: "draft" });
        setEditingNote(null);
      })
      .catch((requestError) => {
        if (controller.signal.aborted) return;
        if (requestError.response?.status === 404) {
          setRequestState({ requestVersion, phase: "notFound" });
          return;
        }
        setRequestState({
          requestVersion,
          phase: "error",
          error:
            requestError.response?.data?.message ||
            "We couldn't load this consultation. Please try again.",
        });
      });
    return () => controller.abort();
  }, [appointmentId, requestVersion]);

  const retry = () => {
    setNotice(null);
    setRetryKey((key) => key + 1);
  };

  const updateConsultation = (consultation) => {
    setRequestState((previous) =>
      previous?.phase === "loaded"
        ? {
            ...previous,
            data: { ...previous.data, consultation },
          }
        : previous
    );
  };

  const beginSave = (key) => {
    setSaving(key);
    setNotice(null);
  };

  const failSave = (requestError, fallback) => {
    setNotice({
      tone: "error",
      message: getActionError(requestError, fallback),
    });
  };

  const succeedSave = (message) => {
    setNotice({ tone: "success", message });
  };

  const saveSymptoms = async (event) => {
    event.preventDefault();
    if (!canDocument || saving) return;
    beginSave("symptoms");
    try {
      const { chiefComplaint, description, duration, onset, details, status } =
        forms.symptoms;
      const consultation = await saveConsultationSymptoms(appointmentId, {
        chiefComplaint,
        description,
        duration,
        onset,
        details,
        status,
      });
      updateConsultation(consultation);
      setForms((previous) => ({
        ...previous,
        symptoms: { ...previous.symptoms, ...(consultation.symptoms || {}) },
      }));
      succeedSave("Symptoms saved.");
    } catch (requestError) {
      failSave(requestError, "Symptoms could not be saved. Please try again.");
    } finally {
      setSaving("");
    }
  };

  const saveDiagnosis = async (event) => {
    event.preventDefault();
    if (!canDocument || saving) return;
    beginSave("diagnosis");
    try {
      const { primaryDiagnosis, secondaryDiagnosis, description, status } =
        forms.diagnosis;
      const consultation = await saveConsultationDiagnosis(appointmentId, {
        primaryDiagnosis,
        secondaryDiagnosis,
        description,
        status,
      });
      updateConsultation(consultation);
      setForms((previous) => ({
        ...previous,
        diagnosis: { ...previous.diagnosis, ...(consultation.diagnosis || {}) },
      }));
      succeedSave("Diagnosis saved.");
    } catch (requestError) {
      failSave(requestError, "Diagnosis could not be saved. Please try again.");
    } finally {
      setSaving("");
    }
  };

  const saveTreatmentPlan = async (event) => {
    event.preventDefault();
    if (!canDocument || saving) return;
    beginSave("treatmentPlan");
    try {
      const { instructions, notes, status } = forms.treatmentPlan;
      const consultation = await saveConsultationTreatmentPlan(appointmentId, {
        instructions,
        notes,
        status,
      });
      updateConsultation(consultation);
      setForms((previous) => ({
        ...previous,
        treatmentPlan: { ...previous.treatmentPlan, ...(consultation.treatmentPlan || {}) },
      }));
      succeedSave("Treatment plan saved.");
    } catch (requestError) {
      failSave(requestError, "Treatment plan could not be saved. Please try again.");
    } finally {
      setSaving("");
    }
  };

  const saveFollowUp = async (event, followUpDate = forms.followUp.followUpDate) => {
    event?.preventDefault();
    if (!canDocument || saving) return;
    beginSave("followUp");
    try {
      const consultation = await saveConsultationFollowUp(appointmentId, {
        followUpDate: followUpDate || null,
        note: forms.followUp.note,
      });
      updateConsultation(consultation);
      setForms((previous) => ({
        ...previous,
        followUp: {
          followUpDate: consultation.followUp?.date || "",
          note: consultation.followUp?.note || "",
        },
      }));
      succeedSave("Follow-up recommendation saved.");
    } catch (requestError) {
      failSave(requestError, "Follow-up recommendation could not be saved. Please try again.");
    } finally {
      setSaving("");
    }
  };

  const clearFollowUpDate = async () => {
    if (!canDocument || saving) return;
    beginSave("followUp");
    try {
      const consultation = await saveConsultationFollowUp(appointmentId, {
        followUpDate: null,
        note: forms.followUp.note,
      });
      updateConsultation(consultation);
      setForms((previous) => ({
        ...previous,
        followUp: {
          followUpDate: consultation.followUp?.date || "",
          note: consultation.followUp?.note || "",
        },
      }));
      succeedSave("Follow-up date cleared.");
    } catch (requestError) {
      failSave(requestError, "Follow-up date could not be cleared. Please try again.");
    } finally {
      setSaving("");
    }
  };

  const addVitals = async (event) => {
    event.preventDefault();
    if (!canDocument || saving) return;

    const measurement = {};
    for (const field of VITAL_FIELDS) {
      const raw = vitalsForm[field.key];
      if (raw === "" || raw === undefined || raw === null) continue;
      const value = Number(raw);
      if (!Number.isFinite(value)) continue;
      measurement[field.key] = value;
    }

    if (Object.keys(measurement).length === 0) {
      setNotice({ tone: "error", message: "Enter at least one vital measurement." });
      return;
    }

    if (
      measurement.systolicPressure !== undefined &&
      measurement.diastolicPressure !== undefined &&
      measurement.systolicPressure <= measurement.diastolicPressure
    ) {
      setNotice({
        tone: "error",
        message: "Systolic pressure must be greater than diastolic pressure.",
      });
      return;
    }

    if (vitalsForm.measuredAt) {
      measurement.measuredAt = new Date(vitalsForm.measuredAt).toISOString();
    }
    if (vitalsForm.notes.trim()) measurement.notes = vitalsForm.notes.trim();

    beginSave("vitals");
    try {
      const reading = await recordConsultationVitals(appointmentId, measurement);
      setRequestState((previous) =>
        previous?.phase === "loaded"
          ? {
              ...previous,
              data: { ...previous.data, vitals: [reading, ...previous.data.vitals] },
            }
          : previous
      );
      setVitalsForm(emptyVitals());
      succeedSave("Vital measurements recorded.");
    } catch (requestError) {
      failSave(requestError, "Vitals could not be recorded. Please try again.");
    } finally {
      setSaving("");
    }
  };

  const addNote = async (event) => {
    event.preventDefault();
    if (!canDocument || saving) return;
    beginSave("newNote");
    try {
      const note = await createConsultationNote(appointmentId, newNote);
      setRequestState((previous) =>
        previous?.phase === "loaded"
          ? {
              ...previous,
              data: {
                ...previous.data,
                clinicalNotes: [note, ...previous.data.clinicalNotes],
              },
            }
          : previous
      );
      setNewNote({ content: "", status: "draft" });
      succeedSave("Clinical note added.");
    } catch (requestError) {
      failSave(requestError, "Clinical note could not be added. Please try again.");
    } finally {
      setSaving("");
    }
  };

  const startEditingNote = (note) => {
    setEditingNote({ id: note.id, content: note.content, status: note.status });
  };

  const cancelEditingNote = () => setEditingNote(null);

  const saveNote = async (event) => {
    event.preventDefault();
    if (!canDocument || saving || !editingNote) return;
    beginSave(`note:${editingNote.id}`);
    try {
      const note = await updateConsultationNote(appointmentId, editingNote.id, {
        content: editingNote.content,
        status: editingNote.status,
      });
      setRequestState((previous) =>
        previous?.phase === "loaded"
          ? {
              ...previous,
              data: {
                ...previous.data,
                clinicalNotes: previous.data.clinicalNotes.map((item) =>
                  item.id === note.id ? note : item
                ),
              },
            }
          : previous
      );
      setEditingNote(null);
      succeedSave("Clinical note updated.");
    } catch (requestError) {
      failSave(requestError, "Clinical note could not be updated. Please try again.");
    } finally {
      setSaving("");
    }
  };

  const releaseConsultationToPatient = async () => {
    if (saving) return;
    beginSave("release-consultation");
    try {
      const consultation = await releaseConsultation(appointmentId);
      updateConsultation(consultation);
      succeedSave("Consultation released to the patient portal.");
    } catch (requestError) {
      failSave(requestError, "Consultation could not be released. Please try again.");
    } finally {
      setSaving("");
    }
  };

  const releaseNoteToPatient = async (noteId) => {
    if (saving) return;
    beginSave(`release-note:${noteId}`);
    try {
      const note = await releaseConsultationNote(appointmentId, noteId);
      setRequestState((previous) =>
        previous?.phase === "loaded"
          ? {
              ...previous,
              data: {
                ...previous.data,
                clinicalNotes: previous.data.clinicalNotes.map((item) =>
                  item.id === note.id ? note : item
                ),
              },
            }
          : previous
      );
      succeedSave("Clinical note released to the patient portal.");
    } catch (requestError) {
      failSave(requestError, "Clinical note could not be released. Please try again.");
    } finally {
      setSaving("");
    }
  };

  const scheduled = workspace
    ? formatAppointmentDateTime(workspace.appointment.scheduledAt, timezone)
    : null;
  const documentationAvailableAt = workspace?.permissions?.documentationAvailableAt
    ? toDateTimeLabel(workspace.permissions.documentationAvailableAt, timezone)
    : null;
  const followUpDateLabel = workspace?.consultation?.followUp?.date
    ? toDateOnlyLabel(workspace.consultation.followUp.date)
    : null;
  const bmiPreview = deriveBmi(vitalsForm.heightCm, vitalsForm.weightKg);
  const today = todayInTimezone(timezone);
  const isSaving = Boolean(saving);

  return (
    <main className="doctor-consultation" aria-labelledby="doctor-consultation-title">
      <div className="doctor-consultation__back-row">
        <Link className="doctor-consultation__back" to="/doctor/appointments">
          <ArrowLeft size={16} aria-hidden="true" />
          Back to appointments
        </Link>
        {workspace && (
          <Link
            className="doctor-consultation__back"
            to={`/doctor/appointments/${encodeURIComponent(workspace.appointment.id)}`}
          >
            View appointment details
          </Link>
        )}
      </div>

      <header className="doctor-consultation__intro">
        <div>
          <span className="doctor-consultation__eyebrow">PATIENT CONSULTATION</span>
          <h2 id="doctor-consultation-title">Consultation workspace</h2>
          <p>
            Review the patient&apos;s existing medical record, record the visit, and save
            doctor-authored clinical documentation.
          </p>
        </div>
        <div className="doctor-consultation__intro-meta">
          <span className="doctor-consultation__meta-chip">
            <Globe2 size={14} aria-hidden="true" />
            {timezone}
          </span>
          <button
            type="button"
            className="doctor-consultation__button is-secondary"
            onClick={retry}
            disabled={loading || isSaving}
          >
            <RefreshCw size={15} aria-hidden="true" />
            Refresh
          </button>
        </div>
      </header>

      {loading && (
        <section className="doctor-consultation__state" role="status">
          <span className="doctor-consultation__spinner" aria-hidden="true" />
          <p>Loading consultation workspace…</p>
        </section>
      )}

      {!loading && notFound && (
        <section className="doctor-consultation__state is-error" role="alert">
          <XCircle size={26} aria-hidden="true" />
          <h3>Consultation not available</h3>
          <p>This appointment does not exist or is not assigned to your account.</p>
          <Link className="doctor-consultation__button is-secondary" to="/doctor/appointments">
            Return to appointments
          </Link>
        </section>
      )}

      {!loading && error && (
        <section className="doctor-consultation__state is-error" role="alert">
          <AlertTriangle size={26} aria-hidden="true" />
          <h3>Unable to load consultation</h3>
          <p>{error}</p>
          <button
            type="button"
            className="doctor-consultation__button is-primary"
            onClick={retry}
          >
            <RefreshCw size={15} aria-hidden="true" />
            Try again
          </button>
        </section>
      )}

      {!loading && workspace && (
        <>
          {notice && (
            <p
              className={`doctor-consultation__notice is-${notice.tone}`}
              role={notice.tone === "error" ? "alert" : "status"}
            >
              {notice.tone === "error" ? (
                <AlertTriangle size={16} aria-hidden="true" />
              ) : (
                <CheckCircle2 size={16} aria-hidden="true" />
              )}
              {notice.message}
            </p>
          )}

          {!canDocument && (
            <section className="doctor-consultation__readonly" role="note">
              <ShieldCheck size={19} aria-hidden="true" />
              <div>
                <strong>Review only</strong>
                <p>
                  Clinical documentation becomes available when the appointment starts.
                  {documentationAvailableAt
                    ? ` Scheduled for ${documentationAvailableAt} · ${timezone}.`
                    : ""}
                </p>
              </div>
            </section>
          )}

          <section
            className="doctor-consultation__prescription-entry"
            aria-labelledby="consultation-prescriptions-title"
          >
            <span className="doctor-consultation__prescription-entry-icon" aria-hidden="true">
              <Pill size={20} />
            </span>
            <div>
              <h3 id="consultation-prescriptions-title">Prescriptions</h3>
              <p>
                Record clinician-entered medications and instructions, save a draft, review it,
                and finalize it without changing the appointment status.
              </p>
            </div>
            <Link
              className="doctor-consultation__button is-secondary"
              to={`/doctor/appointments/${encodeURIComponent(workspace.appointment.id)}/consultation/prescriptions`}
            >
              Open prescriptions
            </Link>
          </section>

          <section className="doctor-consultation__overview" aria-labelledby="consultation-overview-title">
            <div className="doctor-consultation__overview-main">
              <span className="doctor-consultation__avatar" aria-hidden="true">
                {(workspace.patient.name || "P").trim().charAt(0).toUpperCase()}
              </span>
              <div>
                <span className="doctor-consultation__overview-label">Patient overview</span>
                <h3 id="consultation-overview-title">{workspace.patient.name}</h3>
                <p>
                  {workspace.patient.age !== null
                    ? `${workspace.patient.age} years old`
                    : "Age unavailable"}
                  {workspace.patient.dateOfBirth
                    ? ` · Born ${toDateOnlyLabel(workspace.patient.dateOfBirth)}`
                    : ""}
                  {workspace.patient.bloodGroup
                    ? ` · Blood group ${workspace.patient.bloodGroup}`
                    : ""}
                </p>
              </div>
            </div>
            <div className="doctor-consultation__overview-meta">
              <span className={`doctor-consultation__status ${statusClass(workspace.appointment.status)}`}>
                {statusLabel(workspace.appointment.status)}
              </span>
              <span className="doctor-consultation__meta-chip">
                <ShieldCheck size={13} aria-hidden="true" />
                Minimum necessary information
              </span>
            </div>

            <dl className="doctor-consultation__facts">
              <div>
                <dt><CalendarDays size={15} aria-hidden="true" /> Appointment</dt>
                <dd>
                  {scheduled
                    ? `${scheduled.date} · ${scheduled.time}`
                    : "Date unavailable"}
                </dd>
              </div>
              <div>
                <dt><Clock3 size={15} aria-hidden="true" /> Duration</dt>
                <dd>{workspace.appointment.durationMinutes} minutes</dd>
              </div>
              <div>
                <dt><Stethoscope size={15} aria-hidden="true" /> Type</dt>
                <dd>{typeLabel(workspace.appointment.type)}</dd>
              </div>
              <div>
                <dt><ClipboardList size={15} aria-hidden="true" /> Appointment reference</dt>
                <dd className="doctor-consultation__reference">{workspace.appointment.id}</dd>
              </div>
            </dl>

            {workspace.appointment.reason && (
              <div className="doctor-consultation__reason">
                <span>Patient&apos;s reason for visit</span>
                <p>{workspace.appointment.reason}</p>
              </div>
            )}

            {!consultationReleased && (
              <div className="doctor-consultation__reason">
                <span>Clinician release</span>
                <p>
                  Release finalized consultation content to the patient portal. Drafts
                  and finalized sections without content are never released.
                </p>
                {canRelease ? (
                  <button
                    type="button"
                    className="doctor-consultation__button is-primary"
                    onClick={releaseConsultationToPatient}
                    disabled={isSaving}
                  >
                    <Send size={15} aria-hidden="true" />
                    {saving === "release-consultation" ? "Releasing…" : "Release to patient portal"}
                  </button>
                ) : (
                  <p className="doctor-consultation__hint">
                    Finalize at least one consultation section before releasing it.
                  </p>
                )}
              </div>
            )}
          </section>

          <div className="doctor-consultation__columns">
            <div className="doctor-consultation__column is-primary">
              <section className="doctor-consultation__card" aria-labelledby="consultation-vitals-title">
                <SectionHeading
                  eyebrow="VITALS"
                  title="Measurements"
                  description="Readings are append-only and shown newest first."
                  action={
                    <span className="doctor-consultation__count">
                      {pluralize(workspace.vitals.length, "reading", "readings")}
                    </span>
                  }
                />
                <h4 id="consultation-vitals-title" className="doctor-consultation__sr-only">
                  Vitals
                </h4>

                {canDocument && (
                  <form className="doctor-consultation__form" onSubmit={addVitals}>
                    <div className="doctor-consultation__vitals-grid">
                      <Field label="Measured at" hint={`Leave blank to use the current time in ${timezone}.`}>
                        <input
                          type="datetime-local"
                          value={vitalsForm.measuredAt}
                          onChange={(event) =>
                            setVitalsForm((previous) => ({
                              ...previous,
                              measuredAt: event.target.value,
                            }))
                          }
                          disabled={isSaving}
                        />
                      </Field>
                      {VITAL_FIELDS.map((field) => (
                        <Field key={field.key} label={`${field.label} (${field.unit})`}>
                          <input
                            type="number"
                            inputMode="decimal"
                            min={field.min}
                            max={field.max}
                            step={field.step}
                            value={vitalsForm[field.key]}
                            onChange={(event) =>
                              setVitalsForm((previous) => ({
                                ...previous,
                                [field.key]: event.target.value,
                              }))
                            }
                            disabled={isSaving}
                          />
                        </Field>
                      ))}
                    </div>
                    <Field label="Measurement note" hint="Optional, up to 1000 characters.">
                      <textarea
                        rows={2}
                        maxLength={1000}
                        value={vitalsForm.notes}
                        onChange={(event) =>
                          setVitalsForm((previous) => ({
                            ...previous,
                            notes: event.target.value,
                          }))
                        }
                        disabled={isSaving}
                        placeholder="Context for this reading."
                      />
                    </Field>
                    <div className="doctor-consultation__form-footer">
                      <span className="doctor-consultation__hint">
                        {bmiPreview !== null
                          ? `BMI will be derived as ${bmiPreview} kg/m² from this reading.`
                          : "BMI is derived only when height and weight are both entered."}
                      </span>
                      <button
                        type="submit"
                        className="doctor-consultation__button is-primary"
                        disabled={isSaving}
                      >
                        <Plus size={15} aria-hidden="true" />
                        {saving === "vitals" ? "Recording…" : "Record vitals"}
                      </button>
                    </div>
                  </form>
                )}

                {workspace.vitals.length === 0 ? (
                  <EmptyState message="No vitals have been recorded for this patient yet." />
                ) : (
                  <div className="doctor-consultation__vitals-list">
                    {workspace.vitals.map((reading) => (
                      <article
                        className="doctor-consultation__vitals-reading"
                        key={reading.id}
                      >
                        <div className="doctor-consultation__vitals-head">
                          <strong>{toDateTimeLabel(reading.measuredAt, timezone) || "Time unavailable"}</strong>
                          {reading.isCurrentConsultation && (
                            <span className="doctor-consultation__tag is-current">Current visit</span>
                          )}
                        </div>
                        <div className="doctor-consultation__vitals-values">
                          {VITAL_FIELDS.map((field) => {
                            const value = reading[field.key];
                            if (value === null || value === undefined) return null;
                            return (
                              <span key={field.key}>
                                <small>{field.label}</small>
                                <strong>
                                  {value} {field.unit}
                                </strong>
                              </span>
                            );
                          })}
                          {reading.bmi !== null && (
                            <span>
                              <small>BMI</small>
                              <strong>{reading.bmi} kg/m²</strong>
                            </span>
                          )}
                        </div>
                        {reading.notes && <p>{reading.notes}</p>}
                      </article>
                    ))}
                  </div>
                )}
              </section>

              <section className="doctor-consultation__card" aria-labelledby="consultation-symptoms-title">
                <SectionHeading
                  eyebrow="SYMPTOMS"
                  title="Presenting symptoms"
                  description="The patient's original appointment reason is preserved and never overwritten."
                  action={
                    <span className="doctor-consultation__tag">
                      {forms.symptoms.status === "final" ? "Final" : "Draft"}
                    </span>
                  }
                />
                <form className="doctor-consultation__form" onSubmit={saveSymptoms}>
                  <h4 id="consultation-symptoms-title" className="doctor-consultation__sr-only">
                    Symptoms
                  </h4>
                  <div className="doctor-consultation__form-grid">
                    <Field label="Chief complaint">
                      <input
                        type="text"
                        maxLength={200}
                        value={forms.symptoms.chiefComplaint}
                        onChange={(event) =>
                          setForms((previous) => ({
                            ...previous,
                            symptoms: { ...previous.symptoms, chiefComplaint: event.target.value },
                          }))
                        }
                        disabled={!canDocument || isSaving}
                        placeholder="Main symptom in the patient's words."
                      />
                    </Field>
                    <Field label="Status">
                      <select
                        value={forms.symptoms.status}
                        onChange={(event) =>
                          setForms((previous) => ({
                            ...previous,
                            symptoms: { ...previous.symptoms, status: event.target.value },
                          }))
                        }
                        disabled={!canDocument || isSaving}
                      >
                        {DOCUMENT_STATUS_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Duration">
                      <input
                        type="text"
                        maxLength={100}
                        value={forms.symptoms.duration}
                        onChange={(event) =>
                          setForms((previous) => ({
                            ...previous,
                            symptoms: { ...previous.symptoms, duration: event.target.value },
                          }))
                        }
                        disabled={!canDocument || isSaving}
                        placeholder="For example, 3 days."
                      />
                    </Field>
                    <Field label="Onset">
                      <input
                        type="text"
                        maxLength={100}
                        value={forms.symptoms.onset}
                        onChange={(event) =>
                          setForms((previous) => ({
                            ...previous,
                            symptoms: { ...previous.symptoms, onset: event.target.value },
                          }))
                        }
                        disabled={!canDocument || isSaving}
                        placeholder="For example, gradual or sudden."
                      />
                    </Field>
                  </div>
                  <Field label="Description" hint="Up to 2000 characters.">
                    <textarea
                      rows={3}
                      maxLength={2000}
                      value={forms.symptoms.description}
                      onChange={(event) =>
                        setForms((previous) => ({
                          ...previous,
                          symptoms: { ...previous.symptoms, description: event.target.value },
                        }))
                      }
                      disabled={!canDocument || isSaving}
                    />
                  </Field>
                  <Field label="Additional details" hint="Up to 1000 characters.">
                    <textarea
                      rows={2}
                      maxLength={1000}
                      value={forms.symptoms.details}
                      onChange={(event) =>
                        setForms((previous) => ({
                          ...previous,
                          symptoms: { ...previous.symptoms, details: event.target.value },
                        }))
                      }
                      disabled={!canDocument || isSaving}
                    />
                  </Field>
                  <SectionMeta section={workspace.consultation?.symptoms} timezone={timezone} />
                  {canDocument && (
                    <div className="doctor-consultation__form-footer">
                      <span className="doctor-consultation__hint">
                        A chief complaint is required before finalizing.
                      </span>
                      <button
                        type="submit"
                        className="doctor-consultation__button is-primary"
                        disabled={isSaving}
                      >
                        <Save size={15} aria-hidden="true" />
                        {saving === "symptoms" ? "Saving…" : "Save symptoms"}
                      </button>
                    </div>
                  )}
                </form>
              </section>

              <section className="doctor-consultation__card" aria-labelledby="consultation-notes-title">
                <SectionHeading
                  eyebrow="CLINICAL NOTES"
                  title="Doctor notes"
                  description="Private to your clinical workspace. Finalize a note, then release it explicitly to the patient portal."
                  action={
                    <span className="doctor-consultation__count">
                      {pluralize(workspace.clinicalNotes.length, "note", "notes")}
                    </span>
                  }
                />
                <h4 id="consultation-notes-title" className="doctor-consultation__sr-only">
                  Clinical notes
                </h4>

                {canDocument && (
                  <form className="doctor-consultation__form" onSubmit={addNote}>
                    <Field label="New note" hint="Required, up to 5000 characters.">
                      <textarea
                        rows={3}
                        maxLength={5000}
                        value={newNote.content}
                        onChange={(event) =>
                          setNewNote((previous) => ({ ...previous, content: event.target.value }))
                        }
                        disabled={isSaving}
                        placeholder="Document the clinical discussion or observation."
                      />
                    </Field>
                    <div className="doctor-consultation__form-footer">
                      <Field label="Note status">
                        <select
                          value={newNote.status}
                          onChange={(event) =>
                            setNewNote((previous) => ({ ...previous, status: event.target.value }))
                          }
                          disabled={isSaving}
                        >
                          {NOTE_STATUS_OPTIONS.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <button
                        type="submit"
                        className="doctor-consultation__button is-primary"
                        disabled={isSaving || !newNote.content.trim()}
                      >
                        <Plus size={15} aria-hidden="true" />
                        {saving === "newNote" ? "Adding…" : "Add note"}
                      </button>
                    </div>
                  </form>
                )}

                {workspace.clinicalNotes.length === 0 ? (
                  <EmptyState message="No clinical notes have been added for this visit." />
                ) : (
                  <div className="doctor-consultation__notes">
                    {workspace.clinicalNotes.map((note) => (
                      <article className="doctor-consultation__note" key={note.id}>
                        {editingNote?.id === note.id ? (
                          <form className="doctor-consultation__form" onSubmit={saveNote}>
                            <Field label="Edit note">
                              <textarea
                                rows={3}
                                maxLength={5000}
                                value={editingNote.content}
                                onChange={(event) =>
                                  setEditingNote((previous) => ({
                                    ...previous,
                                    content: event.target.value,
                                  }))
                                }
                                disabled={isSaving}
                              />
                            </Field>
                            <div className="doctor-consultation__form-footer">
                              <Field label="Note status">
                                <select
                                  value={editingNote.status}
                                  onChange={(event) =>
                                    setEditingNote((previous) => ({
                                      ...previous,
                                      status: event.target.value,
                                    }))
                                  }
                                  disabled={isSaving}
                                >
                                  {NOTE_STATUS_OPTIONS.map((option) => (
                                    <option key={option.value} value={option.value}>
                                      {option.label}
                                    </option>
                                  ))}
                                </select>
                              </Field>
                              <div className="doctor-consultation__button-row">
                                <button
                                  type="button"
                                  className="doctor-consultation__button is-secondary"
                                  onClick={cancelEditingNote}
                                  disabled={isSaving}
                                >
                                  Cancel
                                </button>
                                <button
                                  type="submit"
                                  className="doctor-consultation__button is-primary"
                                  disabled={isSaving || !editingNote.content.trim()}
                                >
                                  <Save size={15} aria-hidden="true" />
                                  {saving === `note:${note.id}` ? "Saving…" : "Save note"}
                                </button>
                              </div>
                            </div>
                          </form>
                        ) : (
                          <>
                            <div className="doctor-consultation__note-head">
                              <span className={`doctor-consultation__tag is-${note.status}`}>
                                {note.status === "final"
                                  ? note.isReleased
                                    ? "Released"
                                    : "Final note"
                                  : "Draft note"}
                              </span>
                              {canDocument && !note.isReleased && (
                                <button
                                  type="button"
                                  className="doctor-consultation__link-button"
                                  onClick={() => startEditingNote(note)}
                                  disabled={isSaving}
                                >
                                  Edit note
                                </button>
                              )}
                              {canDocument && note.status === "final" && !note.isReleased && (
                                <button
                                  type="button"
                                  className="doctor-consultation__link-button"
                                  onClick={() => releaseNoteToPatient(note.id)}
                                  disabled={isSaving}
                                >
                                  {saving === `release-note:${note.id}`
                                    ? "Releasing…"
                                    : "Release to patient"}
                                </button>
                              )}
                            </div>
                            <p>{note.content}</p>
                            <small>
                              Added {toDateTimeLabel(note.createdAt, timezone) || "time unavailable"}
                              {note.updatedAt && note.updatedAt !== note.createdAt
                                ? ` · Updated ${toDateTimeLabel(note.updatedAt, timezone)}`
                                : ""}
                            </small>
                          </>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </section>

              <section className="doctor-consultation__card" aria-labelledby="consultation-diagnosis-title">
                <SectionHeading
                  eyebrow="DIAGNOSIS"
                  title="Clinical impression"
                  description="Doctor-authored only. No diagnosis is generated automatically."
                  action={
                    <span className="doctor-consultation__tag">
                      {forms.diagnosis.status === "final" ? "Final" : "Draft"}
                    </span>
                  }
                />
                <form className="doctor-consultation__form" onSubmit={saveDiagnosis}>
                  <h4 id="consultation-diagnosis-title" className="doctor-consultation__sr-only">
                    Diagnosis
                  </h4>
                  <div className="doctor-consultation__form-grid">
                    <Field label="Primary diagnosis">
                      <input
                        type="text"
                        maxLength={300}
                        value={forms.diagnosis.primaryDiagnosis}
                        onChange={(event) =>
                          setForms((previous) => ({
                            ...previous,
                            diagnosis: {
                              ...previous.diagnosis,
                              primaryDiagnosis: event.target.value,
                            },
                          }))
                        }
                        disabled={!canDocument || isSaving}
                      />
                    </Field>
                    <Field label="Secondary diagnosis">
                      <input
                        type="text"
                        maxLength={300}
                        value={forms.diagnosis.secondaryDiagnosis}
                        onChange={(event) =>
                          setForms((previous) => ({
                            ...previous,
                            diagnosis: {
                              ...previous.diagnosis,
                              secondaryDiagnosis: event.target.value,
                            },
                          }))
                        }
                        disabled={!canDocument || isSaving}
                      />
                    </Field>
                  </div>
                  <Field label="Diagnosis notes" hint="Up to 2000 characters.">
                    <textarea
                      rows={3}
                      maxLength={2000}
                      value={forms.diagnosis.description}
                      onChange={(event) =>
                        setForms((previous) => ({
                          ...previous,
                          diagnosis: { ...previous.diagnosis, description: event.target.value },
                        }))
                      }
                      disabled={!canDocument || isSaving}
                    />
                  </Field>
                  <Field label="Status">
                    <select
                      value={forms.diagnosis.status}
                      onChange={(event) =>
                        setForms((previous) => ({
                          ...previous,
                          diagnosis: { ...previous.diagnosis, status: event.target.value },
                        }))
                      }
                      disabled={!canDocument || isSaving}
                    >
                      {DOCUMENT_STATUS_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <SectionMeta section={workspace.consultation?.diagnosis} timezone={timezone} />
                  {canDocument && (
                    <div className="doctor-consultation__form-footer">
                      <span className="doctor-consultation__hint">
                        A primary diagnosis is required before finalizing.
                      </span>
                      <button
                        type="submit"
                        className="doctor-consultation__button is-primary"
                        disabled={isSaving}
                      >
                        <Save size={15} aria-hidden="true" />
                        {saving === "diagnosis" ? "Saving…" : "Save diagnosis"}
                      </button>
                    </div>
                  )}
                </form>
              </section>

              <section className="doctor-consultation__card" aria-labelledby="consultation-treatment-title">
                <SectionHeading
                  eyebrow="TREATMENT PLAN"
                  title="Plan and instructions"
                  description="Document the agreed plan. Saving this section does not create a prescription or appointment."
                  action={
                    <span className="doctor-consultation__tag">
                      {forms.treatmentPlan.status === "final" ? "Final" : "Draft"}
                    </span>
                  }
                />
                <form className="doctor-consultation__form" onSubmit={saveTreatmentPlan}>
                  <h4 id="consultation-treatment-title" className="doctor-consultation__sr-only">
                    Treatment plan
                  </h4>
                  <Field label="Treatment instructions" hint="Required to finalize, up to 5000 characters.">
                    <textarea
                      rows={4}
                      maxLength={5000}
                      value={forms.treatmentPlan.instructions}
                      onChange={(event) =>
                        setForms((previous) => ({
                          ...previous,
                          treatmentPlan: {
                            ...previous.treatmentPlan,
                            instructions: event.target.value,
                          },
                        }))
                      }
                      disabled={!canDocument || isSaving}
                    />
                  </Field>
                  <Field label="Plan notes" hint="Optional, up to 2000 characters.">
                    <textarea
                      rows={3}
                      maxLength={2000}
                      value={forms.treatmentPlan.notes}
                      onChange={(event) =>
                        setForms((previous) => ({
                          ...previous,
                          treatmentPlan: {
                            ...previous.treatmentPlan,
                            notes: event.target.value,
                          },
                        }))
                      }
                      disabled={!canDocument || isSaving}
                    />
                  </Field>
                  <Field label="Status">
                    <select
                      value={forms.treatmentPlan.status}
                      onChange={(event) =>
                        setForms((previous) => ({
                          ...previous,
                          treatmentPlan: {
                            ...previous.treatmentPlan,
                            status: event.target.value,
                          },
                        }))
                      }
                      disabled={!canDocument || isSaving}
                    >
                      {DOCUMENT_STATUS_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <SectionMeta section={workspace.consultation?.treatmentPlan} timezone={timezone} />
                  {canDocument && (
                    <div className="doctor-consultation__form-footer">
                      <span className="doctor-consultation__hint">
                        Treatment instructions are required before finalizing.
                      </span>
                      <button
                        type="submit"
                        className="doctor-consultation__button is-primary"
                        disabled={isSaving}
                      >
                        <Save size={15} aria-hidden="true" />
                        {saving === "treatmentPlan" ? "Saving…" : "Save treatment plan"}
                      </button>
                    </div>
                  )}
                </form>
              </section>

              <section className="doctor-consultation__card" aria-labelledby="consultation-follow-up-title">
                <SectionHeading
                  eyebrow="FOLLOW-UP"
                  title="Follow-up recommendation"
                  description="A recommended date only. It is not a booked appointment and does not reserve a slot."
                  action={
                    followUpDateLabel ? (
                      <span className="doctor-consultation__tag is-final">
                        {followUpDateLabel}
                      </span>
                    ) : null
                  }
                />
                <form className="doctor-consultation__form" onSubmit={saveFollowUp}>
                  <h4 id="consultation-follow-up-title" className="doctor-consultation__sr-only">
                    Follow-up recommendation
                  </h4>
                  <div className="doctor-consultation__form-grid">
                    <Field
                      label="Recommended follow-up date"
                      hint={`Calendar date in ${timezone}. Past dates are rejected.`}
                    >
                      <input
                        type="date"
                        min={today}
                        value={forms.followUp.followUpDate}
                        onChange={(event) =>
                          setForms((previous) => ({
                            ...previous,
                            followUp: {
                              ...previous.followUp,
                              followUpDate: event.target.value,
                            },
                          }))
                        }
                        disabled={!canDocument || isSaving}
                      />
                    </Field>
                    <Field label="Follow-up note" hint="Optional, up to 500 characters.">
                      <input
                        type="text"
                        maxLength={500}
                        value={forms.followUp.note}
                        onChange={(event) =>
                          setForms((previous) => ({
                            ...previous,
                            followUp: { ...previous.followUp, note: event.target.value },
                          }))
                        }
                        disabled={!canDocument || isSaving}
                        placeholder="What should be reviewed at follow-up?"
                      />
                    </Field>
                  </div>
                  <SectionMeta section={workspace.consultation?.followUp} timezone={timezone} />
                  <p className="doctor-consultation__disclaimer">
                    <CalendarClock size={15} aria-hidden="true" />
                    This recommendation does not book, cancel, or reschedule an appointment.
                    {workspace.consultation?.followUp?.timezone
                      ? ` Recorded in ${workspace.consultation.followUp.timezone}.`
                      : ""}
                  </p>
                  {canDocument && (
                    <div className="doctor-consultation__form-footer">
                      <span className="doctor-consultation__hint">
                        Leave the date blank to save only a note.
                      </span>
                      <div className="doctor-consultation__button-row">
                        {forms.followUp.followUpDate && (
                          <button
                            type="button"
                            className="doctor-consultation__button is-secondary"
                            onClick={clearFollowUpDate}
                            disabled={isSaving}
                          >
                            Clear date
                          </button>
                        )}
                        <button
                          type="submit"
                          className="doctor-consultation__button is-primary"
                          disabled={isSaving}
                        >
                          <Save size={15} aria-hidden="true" />
                          {saving === "followUp" ? "Saving…" : "Save follow-up"}
                        </button>
                      </div>
                    </div>
                  )}
                </form>
              </section>
            </div>

            <aside className="doctor-consultation__column is-context" aria-label="Patient context">
              <section className="doctor-consultation__card" aria-labelledby="consultation-history-title">
                <SectionHeading
                  eyebrow="MEDICAL HISTORY"
                  title="Recorded history"
                  action={<History size={18} aria-hidden="true" />}
                />
                <h4 id="consultation-history-title" className="doctor-consultation__sr-only">
                  Medical history
                </h4>
                {workspace.medicalHistory.length === 0 && workspace.conditions.length === 0 ? (
                  <EmptyState message="No medical history or conditions have been recorded." />
                ) : (
                  <>
                    {workspace.conditions.length > 0 && (
                      <div className="doctor-consultation__record-group">
                        <h5>Conditions</h5>
                        <div className="doctor-consultation__record-list">
                          {workspace.conditions.map((condition) => (
                            <article className="doctor-consultation__record" key={condition.id}>
                              <div className="doctor-consultation__record-head">
                                <strong>{condition.name}</strong>
                                <span className="doctor-consultation__tag">
                                  {condition.status || "Recorded"}
                                </span>
                              </div>
                              <p>
                                {[condition.category, condition.severity]
                                  .filter(Boolean)
                                  .join(" · ") || "No classification recorded."}
                                {condition.diagnosedAt
                                  ? ` · Diagnosed ${toDateOnlyLabel(condition.diagnosedAt.slice(0, 10))}`
                                  : ""}
                              </p>
                              {condition.description && <small>{condition.description}</small>}
                              {condition.notes && <small>{condition.notes}</small>}
                            </article>
                          ))}
                        </div>
                      </div>
                    )}

                    {workspace.medicalHistory.length > 0 && (
                      <div className="doctor-consultation__record-group">
                        <h5>History entries</h5>
                        <div className="doctor-consultation__record-list">
                          {workspace.medicalHistory.map((entry) => (
                            <article className="doctor-consultation__record" key={entry.id}>
                              <div className="doctor-consultation__record-head">
                                <strong>{entry.title}</strong>
                                <span className="doctor-consultation__tag">
                                  {entry.category.replaceAll("_", " ")}
                                </span>
                              </div>
                              {entry.description && <p>{entry.description}</p>}
                              {entry.occurredAt && (
                                <small>
                                  Occurred {toDateOnlyLabel(entry.occurredAt.slice(0, 10))}
                                </small>
                              )}
                            </article>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </section>

              <section className="doctor-consultation__card" aria-labelledby="consultation-allergies-title">
                <SectionHeading
                  eyebrow="ALLERGIES"
                  title="Allergy record"
                  action={<AlertTriangle size={18} aria-hidden="true" />}
                />
                <h4 id="consultation-allergies-title" className="doctor-consultation__sr-only">
                  Allergies
                </h4>
                {workspace.allergies.length === 0 ? (
                  <EmptyState message="No allergies have been recorded for this patient." />
                ) : (
                  <div className="doctor-consultation__allergies">
                    {workspace.allergies.map((allergy) => (
                      <article
                        className={`doctor-consultation__allergy is-${allergy.severity || "unknown"}`}
                        key={allergy.id}
                      >
                        <div className="doctor-consultation__record-head">
                          <strong>{allergy.name}</strong>
                          <span className="doctor-consultation__tag">
                            {allergy.severity || "Severity not recorded"}
                          </span>
                        </div>
                        <p>
                          {[allergy.category, allergy.reaction].filter(Boolean).join(" · ") ||
                            "No reaction details recorded."}
                        </p>
                        <small>
                          {allergy.status ? `${allergy.status} · ` : ""}
                          {allergy.identifiedAt
                            ? `Identified ${toDateOnlyLabel(allergy.identifiedAt.slice(0, 10))}`
                            : "Identification date not recorded"}
                        </small>
                        {allergy.notes && <small>{allergy.notes}</small>}
                      </article>
                    ))}
                  </div>
                )}
              </section>

              <section className="doctor-consultation__card" aria-labelledby="consultation-visits-title">
                <SectionHeading
                  eyebrow="PREVIOUS VISITS"
                  title="Completed consultations"
                  action={<Activity size={18} aria-hidden="true" />}
                />
                <h4 id="consultation-visits-title" className="doctor-consultation__sr-only">
                  Previous visits
                </h4>
                {workspace.visitHistory.length === 0 ? (
                  <EmptyState message="No earlier completed consultations were found." />
                ) : (
                  <div className="doctor-consultation__record-list">
                    {workspace.visitHistory.map((visit) => (
                      <article className="doctor-consultation__record" key={visit.id}>
                        <div className="doctor-consultation__record-head">
                          <strong>{visit.doctorName || "Doctor"}</strong>
                          <span className="doctor-consultation__tag">
                            {statusLabel(visit.status)}
                          </span>
                        </div>
                        <p>
                          {toDateTimeLabel(visit.scheduledAt, timezone) || "Date unavailable"}
                          {visit.doctorDesignation ? ` · ${visit.doctorDesignation}` : ""}
                        </p>
                        <small>{typeLabel(visit.type)} · {visit.durationMinutes} minutes</small>
                      </article>
                    ))}
                  </div>
                )}
              </section>

              <section className="doctor-consultation__card is-guidance">
                <div className="doctor-consultation__guidance">
                  <FileText size={19} aria-hidden="true" />
                  <div>
                    <h3>Documentation guidance</h3>
                    <p>
                      Sections can be saved as a draft and finalized later. Finalizing a
                      section records the authoring timestamp but does not publish it to the
                      patient portal or change the appointment status.
                    </p>
                  </div>
                </div>
                <div className="doctor-consultation__guidance">
                  <HeartPulse size={19} aria-hidden="true" />
                  <div>
                    <h3>Historical data is preserved</h3>
                    <p>
                      Saving this consultation never edits earlier medical history, allergies,
                      completed visits, or previously recorded vitals.
                    </p>
                  </div>
                </div>
              </section>
            </aside>
          </div>
        </>
      )}
    </main>
  );
}

function SectionMeta({ section, timezone }) {
  if (!section?.recordedAt && !section?.updatedAt) return null;

  return (
    <p className="doctor-consultation__section-meta">
      {section.recordedAt && (
        <span>Recorded {toDateTimeLabel(section.recordedAt, timezone) || "time unavailable"}</span>
      )}
      {section.updatedAt && section.updatedAt !== section.recordedAt && (
        <span>Updated {toDateTimeLabel(section.updatedAt, timezone) || "time unavailable"}</span>
      )}
    </p>
  );
}

export default DoctorConsultationPage;
