import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Download,
  FilePlus2,
  FileText,
  History,
  Pill,
  Plus,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Trash2,
  UserRound,
  XCircle,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";

import {
  amendPrescription,
  createPrescription,
  finalizePrescription,
  getDoctorPrescriptionDocumentContent,
  getPrescriptionDetails,
  getPrescriptionWorkspace,
  regeneratePrescriptionDocument,
  releasePrescription,
  updatePrescription,
} from "../../../services/doctorPrescriptionService";
import { closePreviewWindow, downloadBlob, openPreviewWindow, showBlobInWindow } from "../../../services/documentBlob";
import { formatAppointmentDateTime, getActionError, statusLabel } from "../appointments/appointmentUtils";
import "./DoctorConsultationPage.css";
import "./DoctorPrescriptionsPage.css";

const EMPTY_MEDICATION = {
  medicationName: "",
  genericName: "",
  brandName: "",
  strength: "",
  dosage: "",
  dosageUnit: "",
  route: "",
  frequency: "",
  duration: "",
  quantity: "",
  refills: "",
  instructions: "",
};

const EMPTY_FORM = {
  medications: [{ ...EMPTY_MEDICATION }],
  instructions: "",
  notes: "",
  validUntil: "",
};

const formatDateTime = (value) => {
  if (!value) return "Not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
};

const formatDateOnly = (value) => {
  if (!value) return "Not specified";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
};

const toDateInput = (value) => {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
};

const statusTone = (status) => {
  if (status === "draft") return "is-draft";
  if (["active", "completed"].includes(status)) return "is-final";
  if (["cancelled", "withheld"].includes(status)) return "is-danger";
  return "is-muted";
};

const formFromPrescription = (prescription) => ({
  medications: Array.isArray(prescription?.medications) && prescription.medications.length > 0
    ? prescription.medications.map((medication) => ({
        medicationName: medication.medicationName || "",
        genericName: medication.genericName || "",
        brandName: medication.brandName || "",
        strength: medication.strength || "",
        dosage: medication.dosage || "",
        dosageUnit: medication.dosageUnit || "",
        route: medication.route || "",
        frequency: medication.frequency || "",
        duration: medication.duration || "",
        quantity: medication.quantity || "",
        refills: medication.refills === null || medication.refills === undefined ? "" : String(medication.refills),
        instructions: medication.instructions || "",
      }))
    : [{ ...EMPTY_MEDICATION }],
  instructions: prescription?.instructions || "",
  notes: prescription?.notes || "",
  validUntil: toDateInput(prescription?.validUntil),
});

const medicationKey = (medication) => [
  medication.medicationName,
  medication.strength,
  medication.dosage,
  medication.frequency,
  medication.duration,
].map((value) => String(value || "").trim().toLowerCase()).join("|");

const validateForm = (form) => {
  if (!Array.isArray(form.medications) || form.medications.length === 0) {
    return "Add at least one medication.";
  }
  if (form.medications.length > 20) {
    return "A prescription cannot contain more than 20 medications.";
  }

  const seen = new Set();
  for (let index = 0; index < form.medications.length; index += 1) {
    const medication = form.medications[index];
    if (!medication.medicationName.trim()) {
      return `Medication ${index + 1} needs a medication name.`;
    }
    const key = medicationKey(medication);
    if (seen.has(key)) {
      return `Medication ${index + 1} duplicates an earlier entry. Change or remove the duplicate.`;
    }
    seen.add(key);
  }

  return "";
};

const validateFinalize = (form) => {
  const baseError = validateForm(form);
  if (baseError) return baseError;

  for (let index = 0; index < form.medications.length; index += 1) {
    const medication = form.medications[index];
    if (!medication.dosage.trim()) return `Medication ${index + 1} needs a dosage before finalizing.`;
    if (!medication.frequency.trim()) return `Medication ${index + 1} needs a frequency before finalizing.`;
    if (!medication.duration.trim()) return `Medication ${index + 1} needs a duration before finalizing.`;
  }

  if (form.validUntil && toDateInput(form.validUntil) < new Date().toISOString().slice(0, 10)) {
    return "The valid-until date cannot be in the past.";
  }

  return "";
};

const serializeForm = (form) => ({
  medications: form.medications.map((medication) => {
    const entry = {
      medicationName: medication.medicationName,
      genericName: medication.genericName || undefined,
      brandName: medication.brandName || undefined,
      strength: medication.strength || undefined,
      dosage: medication.dosage || undefined,
      dosageUnit: medication.dosageUnit || undefined,
      route: medication.route || undefined,
      frequency: medication.frequency || undefined,
      duration: medication.duration || undefined,
      quantity: medication.quantity || undefined,
      instructions: medication.instructions || undefined,
    };
    if (medication.refills !== "" && medication.refills !== null && medication.refills !== undefined) {
      entry.refills = Number(medication.refills);
    }
    return entry;
  }),
  instructions: form.instructions || undefined,
  notes: form.notes || undefined,
  validUntil: form.validUntil ? new Date(`${form.validUntil}T23:59:59.000Z`).toISOString() : undefined,
});

const newSubmissionId = () => {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `rx-${Date.now()}-${Math.random().toString(16).slice(2)}`;
};

export default function DoctorPrescriptionsPage() {
  const { appointmentId } = useParams();
  const [workspace, setWorkspace] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  const [selectedId, setSelectedId] = useState(null);
  const selectedIdRef = useRef(null);
  const [contextAppointmentId, setContextAppointmentId] = useState(appointmentId);
  const [selected, setSelected] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [action, setAction] = useState("");
  const [notice, setNotice] = useState(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [amendReason, setAmendReason] = useState("");
  const submissionRef = useRef("");

  const chooseSelectedId = (value) => {
    selectedIdRef.current = value;
    setSelectedId(value);
  };

  useEffect(() => {
    const controller = new AbortController();

    getPrescriptionWorkspace(appointmentId, { signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return;
        if (!result || !result.appointment || !Array.isArray(result.prescriptions)) {
          throw new Error("Invalid prescription workspace response.");
        }
        setWorkspace(result);
        const nextSelectedId =
          selectedIdRef.current || result.prescriptions[0]?.id || "new";
        chooseSelectedId(nextSelectedId);
        setDetailLoading(nextSelectedId !== "new");
      })
      .catch((requestError) => {
        if (controller.signal.aborted) return;
        console.error("Unable to load prescription workspace", {
          status: requestError.response?.status,
          code: requestError.code,
        });
        setLoadError(
          getActionError(requestError, "We couldn't load the prescription workspace. Please try again.")
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [appointmentId, retryKey]);

  useEffect(() => {
    if (!selectedId || selectedId === "new" || !workspace) return undefined;

    const controller = new AbortController();
    getPrescriptionDetails(contextAppointmentId, selectedId, { signal: controller.signal })
      .then((details) => {
        if (controller.signal.aborted) return;
        setSelected(details);
        if (details.lifecycle === "draft") setForm(formFromPrescription(details));
      })
      .catch((requestError) => {
        if (controller.signal.aborted) return;
        console.error("Unable to load prescription details", {
          status: requestError.response?.status,
          code: requestError.code,
        });
        setNotice({
          tone: "error",
          message: getActionError(requestError, "We couldn't load this prescription. Please try again."),
        });
      })
      .finally(() => {
        if (!controller.signal.aborted) setDetailLoading(false);
      });

    return () => controller.abort();
  }, [contextAppointmentId, selectedId, workspace]);

  const refreshWorkspace = () => setRetryKey((key) => key + 1);
  const retryLoad = () => {
    setLoading(true);
    setLoadError("");
    setRetryKey((key) => key + 1);
  };

  const appointments = workspace?.prescriptions || [];
  const history = workspace?.history || [];
  const canDocument = Boolean(workspace?.permissions?.canDocument);
  const isDraft = selected?.lifecycle === "draft";
  const isFinalized = selected?.lifecycle === "finalized";
  const busy = Boolean(action);
  const scheduled = workspace?.appointment
    ? formatAppointmentDateTime(workspace.appointment.scheduledAt, "Asia/Kolkata")
    : null;
  const viewingOtherAppointment = contextAppointmentId !== appointmentId;

  const selectPrescription = (prescription, targetAppointmentId = appointmentId) => {
    setContextAppointmentId(targetAppointmentId);
    chooseSelectedId(prescription.id);
    setDetailLoading(true);
    setPreviewOpen(false);
    setNotice(null);
  };

  const startNew = () => {
    submissionRef.current = "";
    setContextAppointmentId(appointmentId);
    chooseSelectedId("new");
    setDetailLoading(false);
    setSelected(null);
    setForm({ ...EMPTY_FORM, medications: [{ ...EMPTY_MEDICATION }] });
    setPreviewOpen(false);
    setAmendReason("");
    setNotice(null);
  };

  const updateMedication = (index, field, value) => {
    setForm((previous) => ({
      ...previous,
      medications: previous.medications.map((medication, medicationIndex) =>
        medicationIndex === index ? { ...medication, [field]: value } : medication
      ),
    }));
  };

  const addMedication = () => {
    setForm((previous) => {
      if (previous.medications.length >= 20) return previous;
      return {
        ...previous,
        medications: [...previous.medications, { ...EMPTY_MEDICATION }],
      };
    });
  };

  const removeMedication = (index) => {
    setForm((previous) => ({
      ...previous,
      medications: previous.medications.length === 1
        ? [{ ...EMPTY_MEDICATION }]
        : previous.medications.filter((_, medicationIndex) => medicationIndex !== index),
    }));
  };

  const applySavedPrescription = (prescription, message) => {
    setSelected(prescription);
    chooseSelectedId(prescription.id);
    setDetailLoading(false);
    if (prescription.lifecycle === "draft") setForm(formFromPrescription(prescription));
    setNotice({ tone: "success", message });
    refreshWorkspace();
  };

  const saveDraft = async () => {
    if (busy) return;
    const validationError = validateForm(form);
    if (validationError) {
      setNotice({ tone: "error", message: validationError });
      return;
    }

    setAction("save");
    setNotice(null);
    try {
      if (!submissionRef.current) submissionRef.current = newSubmissionId();
      const payload = {
        ...serializeForm(form),
        submissionId: submissionRef.current,
      };

      const prescription = isDraft && selected
        ? await updatePrescription(contextAppointmentId, selected.id, {
            ...payload,
            submissionId: undefined,
            expectedUpdatedAt: selected.updatedAt || undefined,
          })
        : await createPrescription(contextAppointmentId, payload);

      submissionRef.current = "";
      applySavedPrescription(
        prescription,
        isDraft && selected ? "Prescription draft updated." : "Prescription draft saved."
      );
    } catch (requestError) {
      console.error("Unable to save prescription draft", {
        status: requestError.response?.status,
        code: requestError.code,
      });
      setNotice({
        tone: "error",
        message: getActionError(requestError, "The prescription draft could not be saved. Please try again."),
      });
      if (requestError.response?.status === 409) refreshWorkspace();
    } finally {
      setAction("");
    }
  };

  const openPreview = () => {
    const validationError = validateFinalize(form);
    if (validationError) {
      setNotice({ tone: "error", message: validationError });
      return;
    }
    setNotice(null);
    setPreviewOpen(true);
  };

  const confirmFinalize = async () => {
    if (busy || !selected || !isDraft) return;
    setAction("finalize");
    setNotice(null);
    try {
      const result = await finalizePrescription(contextAppointmentId, selected.id, {
        ...serializeForm(form),
        expectedUpdatedAt: selected.updatedAt || undefined,
      });
      setPreviewOpen(false);
      setSelected(result.prescription);
      chooseSelectedId(result.prescription.id);
      setDetailLoading(false);
      setForm(formFromPrescription(result.prescription));
      setNotice({
        tone: result.document?.status === "failed" ? "error" : "success",
        message: result.document?.status === "failed"
          ? result.document.message
          : "Prescription finalized. It remains private until an authorized release workflow makes it available to the patient.",
      });
      refreshWorkspace();
    } catch (requestError) {
      console.error("Unable to finalize prescription", {
        status: requestError.response?.status,
        code: requestError.code,
      });
      setNotice({
        tone: "error",
        message: getActionError(requestError, "The prescription could not be finalized. Please try again."),
      });
      if (requestError.response?.status === 409) refreshWorkspace();
    } finally {
      setAction("");
    }
  };

  const releaseSelectedToPatient = async () => {
    if (busy || !selected || !isFinalized || selected.supersededBy) return;
    setAction("release");
    setNotice(null);
    try {
      const result = await releasePrescription(contextAppointmentId, selected.id);
      setSelected(result.prescription);
      setDetailLoading(false);
      setForm(formFromPrescription(result.prescription));
      setPreviewOpen(false);
      setNotice({
        tone: result.document?.status === "failed" ? "error" : "success",
        message: result.document?.status === "failed"
          ? "Prescription released to the patient. Its document could not be generated yet."
          : "Prescription released to the patient portal.",
      });
      refreshWorkspace();
    } catch (requestError) {
      console.error("Unable to release prescription", {
        status: requestError.response?.status,
        code: requestError.code,
      });
      setNotice({
        tone: "error",
        message: getActionError(requestError, "The prescription could not be released. Please try again."),
      });
      if (requestError.response?.status === 409) refreshWorkspace();
    } finally {
      setAction("");
    }
  };

  const createAmendment = async () => {
    if (busy || !selected || !isFinalized) return;
    setAction("amend");
    setNotice(null);
    try {
      const amendment = await amendPrescription(contextAppointmentId, selected.id, {
        reason: amendReason.trim() || undefined,
        submissionId: newSubmissionId(),
      });
      setSelected(amendment);
      chooseSelectedId(amendment.id);
      setDetailLoading(false);
      setForm(formFromPrescription(amendment));
      setAmendReason("");
      setPreviewOpen(false);
      setNotice({
        tone: "success",
        message: "Amendment draft created. The finalized prescription is preserved and linked to this draft.",
      });
      refreshWorkspace();
    } catch (requestError) {
      console.error("Unable to create prescription amendment", {
        status: requestError.response?.status,
        code: requestError.code,
      });
      setNotice({
        tone: "error",
        message: getActionError(requestError, "The amendment draft could not be created. Please try again."),
      });
      if (requestError.response?.status === 409) refreshWorkspace();
    } finally {
      setAction("");
    }
  };

  const accessDocument = async (download) => {
    if (busy || !selected) return;
    const previewWindow = download ? null : openPreviewWindow();
    setAction(download ? "download" : "view");
    setNotice(null);
    try {
      const result = await getDoctorPrescriptionDocumentContent(selected.id, { download });
      if (download) downloadBlob(result.blob, result.filename);
      else showBlobInWindow(previewWindow, result.blob);
    } catch (requestError) {
      closePreviewWindow(previewWindow);
      console.error("Unable to open prescription document", {
        status: requestError.response?.status,
        code: requestError.code,
      });
      setNotice({
        tone: "error",
        message: getActionError(requestError, "The prescription document could not be opened."),
      });
    } finally {
      setAction("");
    }
  };

  const retryDocument = async () => {
    if (busy || !selected) return;
    setAction("regenerate");
    setNotice(null);
    try {
      const result = await regeneratePrescriptionDocument(contextAppointmentId, selected.id);
      setSelected(result.prescription);
      setNotice({ tone: "success", message: "Prescription document generated." });
      refreshWorkspace();
    } catch (requestError) {
      console.error("Unable to regenerate prescription document", {
        status: requestError.response?.status,
        code: requestError.code,
      });
      setNotice({
        tone: "error",
        message: getActionError(requestError, "The prescription document could not be generated."),
      });
    } finally {
      setAction("");
    }
  };

  if (loading) {
    return (
      <main className="doctor-consultation" aria-labelledby="doctor-prescriptions-title">
        <Header appointmentId={appointmentId} />
        <h2 id="doctor-prescriptions-title" className="doctor-consultation__sr-only">Prescriptions</h2>
        <section className="doctor-consultation__state" role="status">
          <span className="doctor-consultation__spinner" aria-hidden="true" />
          <p>Loading prescription workspace…</p>
        </section>
      </main>
    );
  }

  if (loadError || !workspace) {
    return (
      <main className="doctor-consultation" aria-labelledby="doctor-prescriptions-title">
        <Header appointmentId={appointmentId} />
        <h2 id="doctor-prescriptions-title" className="doctor-consultation__sr-only">Prescriptions</h2>
        <section className="doctor-consultation__state is-error" role="alert">
          <XCircle size={26} aria-hidden="true" />
          <h3>Prescription workspace unavailable</h3>
          <p>{loadError || "This appointment does not exist or is not assigned to your account."}</p>
          <div className="doctor-consultation__button-row">
            <button type="button" className="doctor-consultation__button is-primary" onClick={retryLoad}>
              <RefreshCw size={15} aria-hidden="true" />
              Try again
            </button>
            <Link className="doctor-consultation__button is-secondary" to={`/doctor/appointments/${encodeURIComponent(appointmentId)}/consultation`}>
              Back to consultation
            </Link>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="doctor-consultation doctor-prescriptions" aria-labelledby="doctor-prescriptions-title">
      <Header appointmentId={appointmentId} />
      <h2 id="doctor-prescriptions-title" className="doctor-consultation__sr-only">Prescriptions</h2>

      <header className="doctor-consultation__intro">
        <div>
          <span className="doctor-consultation__eyebrow">PRESCRIPTIONS</span>
          <h2>Prescription workspace</h2>
          <p>
            Record clinician-entered medications and instructions, save a draft, review the
            prescription, and finalize it when it is ready.
          </p>
        </div>
        <div className="doctor-consultation__intro-meta">
          <span className="doctor-consultation__meta-chip">
            <ShieldCheck size={14} aria-hidden="true" />
            Doctor-scoped record
          </span>
          <button
            type="button"
            className="doctor-consultation__button is-secondary"
            onClick={refreshWorkspace}
            disabled={busy}
          >
            <RefreshCw size={15} aria-hidden="true" />
            Refresh
          </button>
        </div>
      </header>

      {notice && (
        <p
          className={`doctor-consultation__notice is-${notice.tone}`}
          role={notice.tone === "error" ? "alert" : "status"}
        >
          {notice.tone === "error"
            ? <AlertTriangle size={16} aria-hidden="true" />
            : <CheckCircle2 size={16} aria-hidden="true" />}
          {notice.message}
        </p>
      )}

      {!canDocument && (
        <section className="doctor-consultation__readonly" role="note">
          <ShieldCheck size={19} aria-hidden="true" />
          <div>
            <strong>Review only</strong>
            <p>
              Prescription documentation becomes available when the appointment starts.
              {workspace.permissions?.documentationAvailableAt
                ? ` Scheduled for ${formatDateTime(workspace.permissions.documentationAvailableAt)}.`
                : ""}
            </p>
          </div>
        </section>
      )}

      {viewingOtherAppointment && (
        <p className="doctor-prescriptions__context-note" role="status">
          <History size={15} aria-hidden="true" />
          Viewing a prescription recorded against another appointment. Changes are recorded
          against that prescription&apos;s appointment.
          <button
            type="button"
            className="doctor-prescriptions__link-button"
            onClick={() => {
              const firstPrescription = appointments[0];
              if (firstPrescription) selectPrescription(firstPrescription);
              else startNew();
            }}
            disabled={busy}
          >
            Return to this appointment
          </button>
        </p>
      )}

      <section className="doctor-consultation__overview" aria-labelledby="prescription-patient-title">
        <div className="doctor-consultation__overview-main">
          <span className="doctor-consultation__avatar" aria-hidden="true">
            {(workspace.patient?.name || "P").trim().charAt(0).toUpperCase()}
          </span>
          <div>
            <span className="doctor-consultation__overview-label">Patient</span>
            <h3 id="prescription-patient-title">{workspace.patient?.name || "Patient"}</h3>
            <p>
              {workspace.patient?.dateOfBirth ? `Born ${formatDateOnly(workspace.patient.dateOfBirth)}` : "Date of birth unavailable"}
              {workspace.patient?.bloodGroup ? ` · Blood group ${workspace.patient.bloodGroup}` : ""}
            </p>
          </div>
        </div>
        <div className="doctor-consultation__overview-meta">
          <span className={`doctor-consultation__tag ${statusTone(workspace.appointment.status)}`}>
            {statusLabel(workspace.appointment.status)}
          </span>
          <span className="doctor-consultation__meta-chip">
            <UserRound size={13} aria-hidden="true" />
            {workspace.doctor?.name || "Clinician"}
          </span>
        </div>
        <dl className="doctor-consultation__facts">
          <div>
            <dt><CalendarDays size={15} aria-hidden="true" /> Appointment</dt>
            <dd>{scheduled ? `${scheduled.date} · ${scheduled.time}` : "Date unavailable"}</dd>
          </div>
          <div>
            <dt><ClipboardList size={15} aria-hidden="true" /> Appointment reference</dt>
            <dd className="doctor-consultation__reference">{workspace.appointment.id}</dd>
          </div>
          <div>
            <dt><Pill size={15} aria-hidden="true" /> Prescriptions on this appointment</dt>
            <dd>{appointments.length}</dd>
          </div>
        </dl>
      </section>

      <div className="doctor-prescriptions__layout">
        <div className="doctor-prescriptions__main">
          <section className="doctor-consultation__card" aria-labelledby="prescription-editor-title">
            <div className="doctor-prescriptions__section-head">
              <div>
                <span className="doctor-consultation__eyebrow">PRESCRIPTION</span>
                <h3 id="prescription-editor-title">
                  {selectedId === "new" || isDraft ? "Compose prescription" : "Prescription details"}
                </h3>
                <p>
                  Medication name, dosage, frequency, duration, and instructions are entered
                  exactly as written and are never inferred or auto-recommended.
                </p>
              </div>
              {canDocument && (
                <button type="button" className="doctor-consultation__button is-secondary" onClick={startNew} disabled={busy}>
                  <Plus size={15} aria-hidden="true" />
                  New prescription
                </button>
              )}
            </div>

            {detailLoading && (
              <div className="doctor-prescriptions__inline-state" role="status">
                <span className="doctor-consultation__spinner" aria-hidden="true" />
                Loading prescription…
              </div>
            )}

            {!detailLoading && !selected && selectedId !== "new" && (
              <div className="doctor-consultation__empty">
                Select a prescription from this appointment or start a new prescription.
              </div>
            )}

            {!detailLoading && (selectedId === "new" || isDraft) && canDocument && (
              <form className="doctor-prescriptions__form" onSubmit={(event) => { event.preventDefault(); saveDraft(); }}>
                <div className="doctor-prescriptions__medication-list">
                  {form.medications.map((medication, index) => (
                    <fieldset className="doctor-prescriptions__medication" key={index}>
                      <legend>
                        <span>Medication {index + 1}</span>
                        {form.medications.length > 1 && (
                          <button
                            type="button"
                            className="doctor-prescriptions__remove"
                            onClick={() => removeMedication(index)}
                            disabled={busy}
                            aria-label={`Remove medication ${index + 1}`}
                          >
                            <Trash2 size={14} aria-hidden="true" />
                            Remove
                          </button>
                        )}
                      </legend>
                      <div className="doctor-consultation__form-grid">
                        <Field label="Medication name" required>
                          <input
                            type="text"
                            value={medication.medicationName}
                            maxLength={160}
                            placeholder="As prescribed by the clinician"
                            onChange={(event) => updateMedication(index, "medicationName", event.target.value)}
                            disabled={busy}
                          />
                        </Field>
                        <Field label="Strength">
                          <input
                            type="text"
                            value={medication.strength}
                            maxLength={80}
                            placeholder="e.g. 500 mg"
                            onChange={(event) => updateMedication(index, "strength", event.target.value)}
                            disabled={busy}
                          />
                        </Field>
                        <Field label="Dosage">
                          <input
                            type="text"
                            value={medication.dosage}
                            maxLength={120}
                            placeholder="e.g. 1 tablet"
                            onChange={(event) => updateMedication(index, "dosage", event.target.value)}
                            disabled={busy}
                          />
                        </Field>
                        <Field label="Dosage unit">
                          <input
                            type="text"
                            value={medication.dosageUnit}
                            maxLength={40}
                            placeholder="e.g. tablets"
                            onChange={(event) => updateMedication(index, "dosageUnit", event.target.value)}
                            disabled={busy}
                          />
                        </Field>
                        <Field label="Route">
                          <input
                            type="text"
                            value={medication.route}
                            maxLength={80}
                            placeholder="e.g. Oral"
                            onChange={(event) => updateMedication(index, "route", event.target.value)}
                            disabled={busy}
                          />
                        </Field>
                        <Field label="Frequency">
                          <input
                            type="text"
                            value={medication.frequency}
                            maxLength={120}
                            placeholder="e.g. Twice daily"
                            onChange={(event) => updateMedication(index, "frequency", event.target.value)}
                            disabled={busy}
                          />
                        </Field>
                        <Field label="Duration">
                          <input
                            type="text"
                            value={medication.duration}
                            maxLength={120}
                            placeholder="e.g. 7 days"
                            onChange={(event) => updateMedication(index, "duration", event.target.value)}
                            disabled={busy}
                          />
                        </Field>
                        <Field label="Quantity">
                          <input
                            type="text"
                            value={medication.quantity}
                            maxLength={80}
                            placeholder="e.g. 14 tablets"
                            onChange={(event) => updateMedication(index, "quantity", event.target.value)}
                            disabled={busy}
                          />
                        </Field>
                        <Field label="Refills">
                          <input
                            type="number"
                            min="0"
                            max="99"
                            value={medication.refills}
                            onChange={(event) => updateMedication(index, "refills", event.target.value)}
                            disabled={busy}
                          />
                        </Field>
                        <Field label="Generic name">
                          <input
                            type="text"
                            value={medication.genericName}
                            maxLength={160}
                            onChange={(event) => updateMedication(index, "genericName", event.target.value)}
                            disabled={busy}
                          />
                        </Field>
                        <Field label="Brand name">
                          <input
                            type="text"
                            value={medication.brandName}
                            maxLength={160}
                            onChange={(event) => updateMedication(index, "brandName", event.target.value)}
                            disabled={busy}
                          />
                        </Field>
                      </div>
                      <Field label="Medication-specific instructions">
                        <textarea
                          rows={2}
                          value={medication.instructions}
                          maxLength={500}
                          placeholder="Instructions entered by the clinician for this medication"
                          onChange={(event) => updateMedication(index, "instructions", event.target.value)}
                          disabled={busy}
                        />
                      </Field>
                    </fieldset>
                  ))}
                </div>

                <div className="doctor-prescriptions__add-row">
                  <button
                    type="button"
                    className="doctor-consultation__button is-secondary"
                    onClick={addMedication}
                    disabled={busy || form.medications.length >= 20}
                  >
                    <Plus size={15} aria-hidden="true" />
                    Add medication
                  </button>
                  <span className="doctor-consultation__hint">
                    {form.medications.length} of 20 medications
                  </span>
                </div>

                <div className="doctor-consultation__form-grid">
                  <Field label="Prescription-level instructions">
                    <textarea
                      rows={3}
                      value={form.instructions}
                      maxLength={2000}
                      placeholder="General instructions for the patient"
                      onChange={(event) => setForm((previous) => ({ ...previous, instructions: event.target.value }))}
                      disabled={busy}
                    />
                  </Field>
                  <Field label="Additional notes">
                    <textarea
                      rows={3}
                      value={form.notes}
                      maxLength={1000}
                      placeholder="Additional prescription notes"
                      onChange={(event) => setForm((previous) => ({ ...previous, notes: event.target.value }))}
                      disabled={busy}
                    />
                  </Field>
                  <Field label="Valid until" hint="Optional. Must not be before the issue date.">
                    <input
                      type="date"
                      value={form.validUntil}
                      onChange={(event) => setForm((previous) => ({ ...previous, validUntil: event.target.value }))}
                      disabled={busy}
                    />
                  </Field>
                </div>

                <div className="doctor-consultation__form-footer">
                  <p className="doctor-consultation__hint">
                    Saving stores a private draft. Finalizing records the author and timestamp and
                    does not publish the prescription to the patient portal.
                  </p>
                  <div className="doctor-consultation__button-row">
                    <button type="submit" className="doctor-consultation__button is-secondary" disabled={busy}>
                      <Save size={15} aria-hidden="true" />
                      {action === "save" ? "Saving…" : isDraft ? "Save draft" : "Create draft"}
                    </button>
                    <button
                      type="button"
                      className="doctor-consultation__button is-primary"
                      onClick={openPreview}
                      disabled={busy || selectedId === "new"}
                      title={selectedId === "new" ? "Save the draft before reviewing it for finalization." : undefined}
                    >
                      <FileText size={15} aria-hidden="true" />
                      Review &amp; finalize
                    </button>
                  </div>
                </div>
              </form>
            )}

            {!detailLoading && selected && isFinalized && (
              <FinalizedPrescription
                prescription={selected}
                busy={busy}
                action={action}
                amendReason={amendReason}
                onAmendReason={setAmendReason}
                onAmend={createAmendment}
                onRelease={releaseSelectedToPatient}
                onView={() => accessDocument(false)}
                onDownload={() => accessDocument(true)}
                onRegenerate={retryDocument}
              />
            )}
          </section>

          {previewOpen && selected && (
            <PreviewPanel
              prescription={selected}
              form={form}
              patient={workspace.patient}
              doctor={workspace.doctor}
              appointment={workspace.appointment}
              busy={busy}
              action={action}
              onClose={() => setPreviewOpen(false)}
              onConfirm={confirmFinalize}
            />
          )}
        </div>

        <aside className="doctor-prescriptions__side">
          <section className="doctor-consultation__card" aria-labelledby="prescription-appointment-title">
            <div className="doctor-consultation__section-heading">
              <div>
                <span className="doctor-consultation__eyebrow">THIS APPOINTMENT</span>
                <h3 id="prescription-appointment-title">Prescriptions</h3>
                <p>Chronological, newest first. Finalized records are read-only.</p>
              </div>
              <span className="doctor-consultation__count">{appointments.length}</span>
            </div>
            {appointments.length === 0 ? (
              <div className="doctor-consultation__empty">
                No prescription has been recorded for this appointment yet.
              </div>
            ) : (
              <ul className="doctor-prescriptions__list">
                {appointments.map((prescription) => (
                  <li key={prescription.id}>
                    <button
                      type="button"
                      className={`doctor-prescriptions__list-item${selectedId === prescription.id ? " is-active" : ""}`}
                      onClick={() => selectPrescription(prescription)}
                      disabled={busy}
                    >
                      <span className="doctor-prescriptions__list-title">
                        <strong>{prescription.prescriptionNumber}</strong>
                        <span className={`doctor-consultation__tag ${statusTone(prescription.status)}`}>
                          {prescription.lifecycle === "draft" ? "Draft" : statusLabel(prescription.status)}
                        </span>
                      </span>
                      <span className="doctor-prescriptions__list-meta">
                        {formatDateOnly(prescription.issueDate)} · {prescription.medicationCount}{" "}
                        {prescription.medicationCount === 1 ? "medication" : "medications"}
                      </span>
                      {prescription.amendmentNumber > 0 && (
                        <span className="doctor-prescriptions__list-meta">
                          Amendment {prescription.amendmentNumber}
                          {prescription.amendsPrescriptionNumber ? ` of ${prescription.amendsPrescriptionNumber}` : ""}
                        </span>
                      )}
                      {prescription.supersededBy && (
                        <span className="doctor-prescriptions__list-meta is-warning">Superseded by an amendment</span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="doctor-consultation__card" aria-labelledby="prescription-history-title">
            <div className="doctor-consultation__section-heading">
              <div>
                <span className="doctor-consultation__eyebrow">PATIENT HISTORY</span>
                <h3 id="prescription-history-title">Prescription history</h3>
                <p>Prescriptions you recorded for this patient, across appointments.</p>
              </div>
              <History size={18} aria-hidden="true" />
            </div>
            {history.length === 0 ? (
              <div className="doctor-consultation__empty">No earlier prescriptions were found for this patient.</div>
            ) : (
              <ul className="doctor-prescriptions__list">
                {history.map((prescription) => (
                  <li key={`history-${prescription.id}`}>
                    <div className="doctor-prescriptions__history-item">
                      <span className="doctor-prescriptions__list-title">
                        <strong>{prescription.prescriptionNumber}</strong>
                        <span className={`doctor-consultation__tag ${statusTone(prescription.status)}`}>
                          {prescription.lifecycle === "draft" ? "Draft" : statusLabel(prescription.status)}
                        </span>
                      </span>
                      <span className="doctor-prescriptions__list-meta">
                        {formatDateOnly(prescription.issueDate)} · {prescription.medicationSummary || "No medication summary"}
                      </span>
                      {prescription.appointment?.scheduledAt && (
                        <span className="doctor-prescriptions__list-meta">
                          Appointment {formatDateTime(prescription.appointment.scheduledAt)}
                        </span>
                      )}
                      {prescription.amendmentNumber > 0 && (
                        <span className="doctor-prescriptions__list-meta">
                          Amendment {prescription.amendmentNumber}
                        </span>
                      )}
                      {prescription.supersededAt && (
                        <span className="doctor-prescriptions__list-meta is-warning">
                          Superseded {formatDateOnly(prescription.supersededAt)}
                        </span>
                      )}
                      {prescription.id === selectedId ? (
                        <span className="doctor-prescriptions__list-meta">Currently selected</span>
                      ) : (
                        <button
                          type="button"
                          className="doctor-prescriptions__link-button"
                          onClick={() => selectPrescription(
                            prescription,
                            prescription.appointment?.id || appointmentId
                          )}
                          disabled={busy}
                        >
                          View details
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {workspace.historyTotal > history.length && (
              <p className="doctor-consultation__hint">
                Showing the {history.length} most recent of {workspace.historyTotal} prescriptions.
              </p>
            )}
          </section>

          <section className="doctor-consultation__card is-guidance">
            <div className="doctor-consultation__guidance">
              <FilePlus2 size={19} aria-hidden="true" />
              <div>
                <h3>Draft and finalized</h3>
                <p>
                  Drafts can be edited. Finalizing locks the prescription content, records the
                  author and timestamp, and keeps the record private.
                </p>
              </div>
            </div>
            <div className="doctor-consultation__guidance">
              <Download size={19} aria-hidden="true" />
              <div>
                <h3>Documents</h3>
                <p>
                  Finalizing generates a private PDF through the existing document storage. If
                  generation fails, the prescription stays finalized and the document can be retried.
                </p>
              </div>
            </div>
          </section>
        </aside>
      </div>

      {selected?.documentStatus === "failed" && isFinalized && (
        <p className="doctor-consultation__hint" role="status">
          The document for this prescription has not been generated yet. Use “Retry document” above.
        </p>
      )}
    </main>
  );
}

function Header({ appointmentId }) {
  return (
    <div className="doctor-consultation__back-row">
      <Link
        className="doctor-consultation__back"
        to={`/doctor/appointments/${encodeURIComponent(appointmentId)}/consultation`}
      >
        <ArrowLeft size={16} aria-hidden="true" />
        Back to consultation
      </Link>
      <Link
        className="doctor-consultation__back"
        to={`/doctor/appointments/${encodeURIComponent(appointmentId)}`}
      >
        View appointment details
      </Link>
    </div>
  );
}

function Field({ label, hint, required, children }) {
  return (
    <label className="doctor-consultation__field">
      <span>{label}{required ? " *" : ""}</span>
      {children}
      {hint ? <small>{hint}</small> : null}
    </label>
  );
}

function FinalizedPrescription({
  prescription,
  busy,
  action,
  amendReason,
  onAmendReason,
  onAmend,
  onRelease,
  onView,
  onDownload,
  onRegenerate,
}) {
  return (
    <div className="doctor-prescriptions__finalized">
      <dl className="doctor-prescriptions__metadata">
        <div><dt>Prescription number</dt><dd>{prescription.prescriptionNumber}</dd></div>
        <div><dt>Issue date</dt><dd>{formatDateOnly(prescription.issueDate)}</dd></div>
        <div><dt>Valid until</dt><dd>{formatDateOnly(prescription.validUntil)}</dd></div>
        <div><dt>Finalized</dt><dd>{formatDateTime(prescription.finalizedAt)}</dd></div>
        <div><dt>Lifecycle</dt><dd>{prescription.supersededBy ? "Superseded by an amendment" : "Finalized, private"}</dd></div>
        <div><dt>Patient release</dt><dd>{prescription.releasedAt ? formatDateTime(prescription.releasedAt) : "Not released"}</dd></div>
      </dl>

      {prescription.amendmentNumber > 0 && (
        <p className="doctor-prescriptions__amendment-note">
          Amendment {prescription.amendmentNumber}
          {prescription.amendsPrescriptionNumber ? ` of ${prescription.amendsPrescriptionNumber}` : ""}.
          {prescription.amendmentReason ? ` Reason: ${prescription.amendmentReason}` : ""}
        </p>
      )}

      <div className="doctor-prescriptions__readonly-medications">
        {prescription.medications.map((medication, index) => (
          <article key={`${medication.medicationName}-${index}`}>
            <h4>{index + 1}. {medication.medicationName}{medication.strength ? ` · ${medication.strength}` : ""}</h4>
            <dl>
              <MedicationRow label="Dosage" value={medication.dosage ? `${medication.dosage}${medication.dosageUnit ? ` ${medication.dosageUnit}` : ""}` : ""} />
              <MedicationRow label="Route" value={medication.route} />
              <MedicationRow label="Frequency" value={medication.frequency} />
              <MedicationRow label="Duration" value={medication.duration} />
              <MedicationRow label="Quantity" value={medication.quantity} />
              <MedicationRow label="Refills" value={medication.refills} />
              <MedicationRow label="Instructions" value={medication.instructions} />
            </dl>
          </article>
        ))}
      </div>

      {prescription.instructions && (
        <div className="doctor-prescriptions__notes">
          <strong>Prescription-level instructions</strong>
          <p>{prescription.instructions}</p>
        </div>
      )}
      {prescription.notes && (
        <div className="doctor-prescriptions__notes">
          <strong>Additional notes</strong>
          <p>{prescription.notes}</p>
        </div>
      )}

      <div className="doctor-consultation__button-row">
        {prescription.hasDocument ? (
          <>
            <button type="button" className="doctor-consultation__button is-secondary" onClick={onView} disabled={busy}>
              <FileText size={15} aria-hidden="true" />
              {action === "view" ? "Opening…" : "View document"}
            </button>
            <button type="button" className="doctor-consultation__button is-secondary" onClick={onDownload} disabled={busy}>
              <Download size={15} aria-hidden="true" />
              {action === "download" ? "Preparing…" : "Download document"}
            </button>
            <button type="button" className="doctor-consultation__button is-secondary" onClick={onRegenerate} disabled={busy}>
              <RefreshCw size={15} aria-hidden="true" />
              {action === "regenerate" ? "Generating…" : "Regenerate PDF"}
            </button>
          </>
        ) : (
          <button type="button" className="doctor-consultation__button is-secondary" onClick={onRegenerate} disabled={busy}>
            <RefreshCw size={15} aria-hidden="true" />
            {action === "regenerate" ? "Generating…" : "Generate document"}
          </button>
        )}
        {prescription.documentStatus === "failed" && prescription.hasDocument && (
          <button type="button" className="doctor-consultation__button is-secondary" onClick={onRegenerate} disabled={busy}>
            <RefreshCw size={15} aria-hidden="true" />
            {action === "regenerate" ? "Generating…" : "Retry document"}
          </button>
        )}
        {!prescription.releasedAt && !prescription.supersededBy && (
          <button type="button" className="doctor-consultation__button is-primary" onClick={onRelease} disabled={busy}>
            <Send size={15} aria-hidden="true" />
            {action === "release" ? "Releasing…" : "Release to patient"}
          </button>
        )}
      </div>

      {!prescription.supersededBy && (
        <div className="doctor-prescriptions__amend">
          <div>
            <h4>Amend this prescription</h4>
            <p>
              Amendments create a new linked draft. The finalized content above is preserved and
              the original is marked superseded only after the amendment is finalized.
            </p>
          </div>
          <label className="doctor-consultation__field">
            <span>Amendment reason (optional)</span>
            <input
              type="text"
              value={amendReason}
              maxLength={500}
              placeholder="Why is a correction needed?"
              onChange={(event) => onAmendReason(event.target.value)}
              disabled={busy}
            />
          </label>
          <button type="button" className="doctor-consultation__button is-primary" onClick={onAmend} disabled={busy}>
            <FilePlus2 size={15} aria-hidden="true" />
            {action === "amend" ? "Creating amendment…" : "Create amendment draft"}
          </button>
        </div>
      )}
    </div>
  );
}

function MedicationRow({ label, value }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value === null || value === undefined || value === "" ? "Not recorded" : value}</dd>
    </div>
  );
}

function PreviewPanel({ prescription, form, patient, doctor, appointment, busy, action, onClose, onConfirm }) {
  return (
    <section className="doctor-consultation__card doctor-prescriptions__preview" aria-labelledby="prescription-preview-title">
      <div className="doctor-prescriptions__section-head">
        <div>
          <span className="doctor-consultation__eyebrow">PREVIEW</span>
          <h3 id="prescription-preview-title">Review before finalizing</h3>
          <p>Finalizing locks this content. Check every clinician-entered value first.</p>
        </div>
        <span className="doctor-consultation__tag is-draft">Draft</span>
      </div>

      <dl className="doctor-prescriptions__metadata">
        <div><dt>Patient</dt><dd>{patient?.name || "Patient"}</dd></div>
        <div><dt>Prescriber</dt><dd>{doctor?.name || "Clinician"}{doctor?.designation ? ` · ${doctor.designation}` : ""}</dd></div>
        <div><dt>Prescription number</dt><dd>{prescription.prescriptionNumber}</dd></div>
        <div><dt>Appointment</dt><dd>{appointment?.scheduledAt ? formatDateTime(appointment.scheduledAt) : "Not available"}</dd></div>
        <div><dt>Valid until</dt><dd>{formatDateOnly(form.validUntil)}</dd></div>
      </dl>

      <div className="doctor-prescriptions__readonly-medications">
        {form.medications.map((medication, index) => (
          <article key={index}>
            <h4>{index + 1}. {medication.medicationName || "Medication name missing"}{medication.strength ? ` · ${medication.strength}` : ""}</h4>
            <dl>
              <MedicationRow label="Dosage" value={medication.dosage ? `${medication.dosage}${medication.dosageUnit ? ` ${medication.dosageUnit}` : ""}` : ""} />
              <MedicationRow label="Route" value={medication.route} />
              <MedicationRow label="Frequency" value={medication.frequency} />
              <MedicationRow label="Duration" value={medication.duration} />
              <MedicationRow label="Quantity" value={medication.quantity} />
              <MedicationRow label="Instructions" value={medication.instructions} />
            </dl>
          </article>
        ))}
      </div>

      {form.instructions && (
        <div className="doctor-prescriptions__notes">
          <strong>Prescription-level instructions</strong>
          <p>{form.instructions}</p>
        </div>
      )}
      {form.notes && (
        <div className="doctor-prescriptions__notes">
          <strong>Additional notes</strong>
          <p>{form.notes}</p>
        </div>
      )}

      <div className="doctor-consultation__button-row">
        <button type="button" className="doctor-consultation__button is-secondary" onClick={onClose} disabled={busy}>
          Continue editing
        </button>
        <button type="button" className="doctor-consultation__button is-primary" onClick={onConfirm} disabled={busy}>
          <Send size={15} aria-hidden="true" />
          {action === "finalize" ? "Finalizing…" : "Finalize prescription"}
        </button>
      </div>
      <p className="doctor-consultation__hint">
        Finalizing records the author and timestamp. The prescription remains private until an
        authorized release workflow makes it available to the patient.
      </p>
    </section>
  );
}
