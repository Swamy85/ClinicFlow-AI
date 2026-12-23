import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Download,
  FileClock,
  FileText,
  History,
  Pill,
  RefreshCw,
  Send,
  ShieldCheck,
  Stethoscope,
  UserRound,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";

import {
  getDoctorPrescriptionById,
  getDoctorPrescriptionDocumentContent,
  releasePrescriptionById,
} from "../../../services/doctorPrescriptionService";
import { closePreviewWindow, downloadBlob, openPreviewWindow, showBlobInWindow } from "../../../services/documentBlob";
import { getActionError } from "../appointments/appointmentUtils";
import {
  formatDate,
  formatDateOnly,
  formatDateTime,
  formatReference,
  prescriptionStatusClass,
  prescriptionStatusLabel,
} from "../shared/doctorDisplayUtils";
import "./DoctorPrescriptionsDashboardPage.css";
import "./DoctorPrescriptionDetailsPage.css";

const MedicationRow = ({ label, value }) => (
  <div>
    <dt>{label}</dt>
    <dd>{value === null || value === undefined || value === "" ? "Not recorded" : value}</dd>
  </div>
);

function DoctorPrescriptionDetailsPage() {
  const { prescriptionId } = useParams();
  const [prescription, setPrescription] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(null);
  const [documentAction, setDocumentAction] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [releasePending, setReleasePending] = useState(false);
  const [releaseResult, setReleaseResult] = useState(null);

  useEffect(() => {
    const controller = new AbortController();

    getDoctorPrescriptionById(prescriptionId, { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        if (!data?.prescriptionNumber) {
          throw new Error("The prescription response was incomplete.");
        }
        setPrescription(data);
      })
      .catch((requestError) => {
        if (controller.signal.aborted) return;
        setError(
          getActionError(
            requestError,
            "We couldn't load this prescription. Please try again."
          )
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [prescriptionId, refreshKey]);

  const retry = () => {
    setLoading(true);
    setError("");
    setRefreshKey((key) => key + 1);
  };

  const accessDocument = async (download) => {
    if (documentAction) return;
    const previewWindow = download ? null : openPreviewWindow();
    setDocumentAction(download ? "download" : "view");
    setNotice(null);
    try {
      const result = await getDoctorPrescriptionDocumentContent(prescriptionId, { download });
      if (download) downloadBlob(result.blob, result.filename);
      else showBlobInWindow(previewWindow, result.blob);
    } catch (requestError) {
      closePreviewWindow(previewWindow);
      setNotice({
        tone: "error",
        message: getActionError(
          requestError,
          "The prescription document could not be opened."
        ),
      });
    } finally {
      setDocumentAction("");
    }
  };

  const releaseToPatient = async () => {
    if (releasePending || !prescription.finalizedAt || prescription.releasedAt || prescription.supersededBy) return;
    setReleasePending(true);
    setReleaseResult(null);
    try {
      const result = await releasePrescriptionById(prescriptionId);
      setPrescription(result.prescription);
      setReleaseResult({
        tone: result.document?.status === "failed" ? "error" : "success",
        message: result.document?.status === "failed"
          ? "Prescription released to the patient. Its document could not be generated yet."
          : "Prescription released to the patient portal.",
      });
    } catch (requestError) {
      setReleaseResult({
        tone: "error",
        message: getActionError(requestError, "The prescription could not be released. Please try again."),
      });
    } finally {
      setReleasePending(false);
    }
  };

  if (loading) {
    return (
      <main className="doctor-prescription-details" aria-labelledby="doctor-prescription-details-title">
        <BackLinks />
        <h2 id="doctor-prescription-details-title" className="doctor-prescription-details__sr-only">
          Prescription details
        </h2>
        <section className="doctor-prescription-details__state" role="status">
          <span className="doctor-prescription-details__spinner" aria-hidden="true" />
          <p>Loading prescription details…</p>
        </section>
      </main>
    );
  }

  if (error || !prescription) {
    return (
      <main className="doctor-prescription-details" aria-labelledby="doctor-prescription-details-title">
        <BackLinks />
        <h2 id="doctor-prescription-details-title" className="doctor-prescription-details__sr-only">
          Prescription details
        </h2>
        <section className="doctor-prescription-details__state is-error" role="alert">
          <AlertTriangle size={26} aria-hidden="true" />
          <h3>Prescription not available</h3>
          <p>{error || "This prescription does not belong to your account."}</p>
          <div className="doctor-prescription-details__button-row">
            <button type="button" className="doctor-prescription-details__button is-primary" onClick={retry}>
              <RefreshCw size={15} aria-hidden="true" />
              Try again
            </button>
            <Link className="doctor-prescription-details__button is-secondary" to="/doctor/prescriptions">
              Back to prescriptions
            </Link>
          </div>
        </section>
      </main>
    );
  }

  const appointmentId = prescription.appointment?.id || null;
  const patientId = prescription.patient?.id || null;
  const amendments = Array.isArray(prescription.amendments) ? prescription.amendments : [];
  const hasDocument = Boolean(prescription.hasDocument);
  const documentBusy = Boolean(documentAction);

  return (
    <main className="doctor-prescription-details" aria-labelledby="doctor-prescription-details-title">
      <BackLinks appointmentId={appointmentId} />

      <header className="doctor-prescription-details__intro">
        <div>
          <span className="doctor-prescription-details__eyebrow">PRESCRIPTION DETAILS</span>
          <h2 id="doctor-prescription-details-title">{prescription.prescriptionNumber}</h2>
          <p>
            Prescription content, medication instructions, document access, and the
            amendment trail for this doctor-owned record. Creation and amendment remain
            in the appointment prescription workspace.
          </p>
        </div>
        <button
          type="button"
          className="doctor-prescription-details__button is-secondary"
          onClick={retry}
        >
          <RefreshCw size={15} aria-hidden="true" />
          Refresh
        </button>
      </header>

      {notice && (
        <p
          className={`doctor-prescription-details__notice is-${notice.tone}`}
          role={notice.tone === "error" ? "alert" : "status"}
        >
          <AlertTriangle size={16} aria-hidden="true" />
          {notice.message}
        </p>
      )}

      {releaseResult && (
        <p
          className={`doctor-prescription-details__notice is-${releaseResult.tone}`}
          role={releaseResult.tone === "error" ? "alert" : "status"}
        >
          <AlertTriangle size={16} aria-hidden="true" />
          {releaseResult.message}
        </p>
      )}

      <section className="doctor-prescription-details__overview" aria-labelledby="prescription-overview-title">
        <div className="doctor-prescription-details__overview-main">
          <span className="doctor-prescription-details__overview-icon" aria-hidden="true">
            <Pill size={22} />
          </span>
          <div>
            <span className="doctor-prescription-details__overview-label">Prescription</span>
            <h3 id="prescription-overview-title">{prescription.prescriptionNumber}</h3>
            <div className="doctor-prescription-details__badges">
              <span className={`doctor-prescription-details__status ${prescriptionStatusClass(prescription.status)}`}>
                {prescriptionStatusLabel(prescription.status)}
              </span>
              <span className={`doctor-prescription-details__flag ${prescription.finalizedAt ? "is-final" : "is-draft"}`}>
                {prescription.finalizedAt ? "Finalized" : "Draft"}
              </span>
              {prescription.finalizedAt && !prescription.releasedAt && (
                <span className="doctor-prescription-details__flag is-waiting">
                  Private · awaiting release
                </span>
              )}
              {prescription.releasedAt && (
                <span className="doctor-prescription-details__flag is-released">Released</span>
              )}
              {prescription.supersededBy && (
                <span className="doctor-prescription-details__flag is-superseded">Superseded</span>
              )}
            </div>
          </div>
        </div>

        <dl className="doctor-prescription-details__facts">
          <div>
            <dt><CalendarDays size={15} aria-hidden="true" /> Issued</dt>
            <dd>{formatDate(prescription.issueDate)}</dd>
          </div>
          <div>
            <dt><FileClock size={15} aria-hidden="true" /> Valid until</dt>
            <dd>{formatDateOnly(prescription.validUntil)}</dd>
          </div>
          <div>
            <dt><CheckCircle2 size={15} aria-hidden="true" /> Finalized</dt>
            <dd>{formatDateTime(prescription.finalizedAt, "Not finalized")}</dd>
          </div>
          <div>
            <dt><ShieldCheck size={15} aria-hidden="true" /> Patient release</dt>
            <dd>{prescription.releasedAt ? formatDateTime(prescription.releasedAt) : "Not released"}</dd>
          </div>
          <div>
            <dt><UserRound size={15} aria-hidden="true" /> Patient</dt>
            <dd>{prescription.patient?.name || "Patient"}</dd>
          </div>
          <div>
            <dt><Stethoscope size={15} aria-hidden="true" /> Prescriber</dt>
            <dd>{prescription.doctor?.name || "Clinician"}</dd>
          </div>
        </dl>
      </section>

      <div className="doctor-prescription-details__layout">
        <div className="doctor-prescription-details__main">
          <section className="doctor-prescription-details__card" aria-labelledby="prescription-medications-title">
            <div className="doctor-prescription-details__section-heading">
              <div>
                <span className="doctor-prescription-details__eyebrow">MEDICATIONS</span>
                <h3 id="prescription-medications-title">Prescribed medications</h3>
              </div>
              <span className="doctor-prescription-details__count">{prescription.medications.length}</span>
            </div>

            {prescription.medications.length === 0 ? (
              <p className="doctor-prescription-details__empty">No medications are recorded.</p>
            ) : (
              <div className="doctor-prescription-details__medications">
                {prescription.medications.map((medication, index) => (
                  <article key={`${medication.medicationName}-${index}`}>
                    <h4>
                      {index + 1}. {medication.medicationName}
                      {medication.strength ? ` · ${medication.strength}` : ""}
                    </h4>
                    <dl>
                      <MedicationRow
                        label="Dosage"
                        value={medication.dosage
                          ? `${medication.dosage}${medication.dosageUnit ? ` ${medication.dosageUnit}` : ""}`
                          : ""}
                      />
                      <MedicationRow label="Route" value={medication.route} />
                      <MedicationRow label="Frequency" value={medication.frequency} />
                      <MedicationRow label="Duration" value={medication.duration} />
                      <MedicationRow label="Quantity" value={medication.quantity} />
                      <MedicationRow label="Refills" value={medication.refills} />
                      <MedicationRow label="Generic name" value={medication.genericName} />
                      <MedicationRow label="Brand name" value={medication.brandName} />
                      <MedicationRow label="Instructions" value={medication.instructions} />
                    </dl>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="doctor-prescription-details__card" aria-labelledby="prescription-instructions-title">
            <div className="doctor-prescription-details__section-heading">
              <div>
                <span className="doctor-prescription-details__eyebrow">INSTRUCTIONS</span>
                <h3 id="prescription-instructions-title">Prescription instructions</h3>
              </div>
            </div>
            <div className="doctor-prescription-details__notes">
              <strong>Prescription-level instructions</strong>
              <p>{prescription.instructions || "No prescription-level instructions were recorded."}</p>
            </div>
            <div className="doctor-prescription-details__notes">
              <strong>Additional notes</strong>
              <p>{prescription.notes || "No additional notes were recorded."}</p>
            </div>
          </section>

          <section className="doctor-prescription-details__card" aria-labelledby="prescription-amendments-title">
            <div className="doctor-prescription-details__section-heading">
              <div>
                <span className="doctor-prescription-details__eyebrow">AMENDMENTS</span>
                <h3 id="prescription-amendments-title">Amendment and supersession history</h3>
              </div>
              <History size={17} aria-hidden="true" />
            </div>

            <dl className="doctor-prescription-details__amendment-facts">
              <div>
                <dt>Amendment number</dt>
                <dd>{prescription.amendmentNumber > 0 ? prescription.amendmentNumber : "Original prescription"}</dd>
              </div>
              {prescription.amendsPrescriptionNumber && (
                <div>
                  <dt>Amends</dt>
                  <dd>{prescription.amendsPrescriptionNumber}</dd>
                </div>
              )}
              {prescription.amendmentReason && (
                <div>
                  <dt>Reason</dt>
                  <dd>{prescription.amendmentReason}</dd>
                </div>
              )}
              <div>
                <dt>Superseded</dt>
                <dd>{prescription.supersededAt ? formatDateTime(prescription.supersededAt) : "Not superseded"}</dd>
              </div>
            </dl>

            {amendments.length === 0 ? (
              <p className="doctor-prescription-details__empty">
                No later amendment has been recorded for this prescription.
              </p>
            ) : (
              <ul className="doctor-prescription-details__amendment-list">
                {amendments.map((amendment) => (
                  <li key={amendment.id}>
                    <div>
                      <strong>{amendment.prescriptionNumber}</strong>
                      <span>
                        Amendment {amendment.amendmentNumber} · {formatDate(amendment.issueDate)}
                      </span>
                      <span className={`doctor-prescription-details__status ${prescriptionStatusClass(amendment.status)}`}>
                        {prescriptionStatusLabel(amendment.status)}
                      </span>
                    </div>
                    <Link
                      className="doctor-prescription-details__record-link"
                      to={`/doctor/prescriptions/${encodeURIComponent(amendment.id)}`}
                    >
                      View amendment
                      <ArrowUpRight size={14} aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="doctor-prescription-details__side">
          <section className="doctor-prescription-details__card" aria-labelledby="prescription-document-title">
            <div className="doctor-prescription-details__section-heading">
              <div>
                <span className="doctor-prescription-details__eyebrow">DOCUMENT</span>
                <h3 id="prescription-document-title">Prescription document</h3>
              </div>
              <FileText size={17} aria-hidden="true" />
            </div>
            <p className="doctor-prescription-details__document-status">
              {hasDocument
                ? "A private PDF is available through secure signed delivery."
                : prescription.documentStatus === "failed"
                  ? "Document generation failed. Finalization is preserved; retry from the appointment workspace."
                  : "No document has been generated for this prescription yet."}
            </p>
            {hasDocument ? (
              <div className="doctor-prescription-details__button-row">
                <button
                  type="button"
                  className="doctor-prescription-details__button is-secondary"
                  onClick={() => accessDocument(false)}
                  disabled={documentBusy}
                >
                  <FileText size={15} aria-hidden="true" />
                  {documentAction === "view" ? "Opening…" : "Preview document"}
                </button>
                <button
                  type="button"
                  className="doctor-prescription-details__button is-primary"
                  onClick={() => accessDocument(true)}
                  disabled={documentBusy}
                >
                  <Download size={15} aria-hidden="true" />
                  {documentAction === "download" ? "Preparing…" : "Download PDF"}
                </button>
                {!prescription.releasedAt && !prescription.supersededBy && prescription.finalizedAt && (
                  <button
                    type="button"
                    className="doctor-prescription-details__button is-secondary"
                    onClick={releaseToPatient}
                    disabled={releasePending}
                  >
                    <Send size={15} aria-hidden="true" />
                    {releasePending ? "Releasing…" : "Release to patient"}
                  </button>
                )}
              </div>
            ) : appointmentId ? (
              <Link
                className="doctor-prescription-details__button is-secondary"
                to={`/doctor/appointments/${encodeURIComponent(appointmentId)}/consultation/prescriptions`}
              >
                Open appointment workspace
              </Link>
            ) : null}
          </section>

          <section className="doctor-prescription-details__card" aria-labelledby="prescription-patient-title">
            <div className="doctor-prescription-details__section-heading">
              <div>
                <span className="doctor-prescription-details__eyebrow">PATIENT</span>
                <h3 id="prescription-patient-title">Patient</h3>
              </div>
              <UserRound size={17} aria-hidden="true" />
            </div>
            <p className="doctor-prescription-details__side-value">{prescription.patient?.name || "Patient"}</p>
            <p className="doctor-prescription-details__side-meta">
              Reference {formatReference(patientId)}
            </p>
            {prescription.patient?.dateOfBirth && (
              <p className="doctor-prescription-details__side-meta">
                Born {formatDateOnly(prescription.patient.dateOfBirth)}
              </p>
            )}
            {patientId && (
              <Link
                className="doctor-prescription-details__record-link"
                to={`/doctor/patients/${encodeURIComponent(patientId)}`}
              >
                View patient profile
                <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            )}
          </section>

          <section className="doctor-prescription-details__card" aria-labelledby="prescription-appointment-title">
            <div className="doctor-prescription-details__section-heading">
              <div>
                <span className="doctor-prescription-details__eyebrow">APPOINTMENT</span>
                <h3 id="prescription-appointment-title">Related appointment</h3>
              </div>
              <CalendarDays size={17} aria-hidden="true" />
            </div>
            {prescription.appointment?.scheduledAt ? (
              <>
                <p className="doctor-prescription-details__side-value">
                  {formatDateTime(prescription.appointment.scheduledAt)}
                </p>
                <p className="doctor-prescription-details__side-meta">
                  {prescription.appointment.type === "video" ? "Video consultation" : "In-person consultation"}
                  {prescription.appointment.status
                    ? ` · ${prescription.appointment.status.replaceAll("_", " ")}`
                    : ""}
                </p>
              </>
            ) : (
              <p className="doctor-prescription-details__side-meta">Appointment unavailable.</p>
            )}
            {appointmentId && (
              <div className="doctor-prescription-details__button-row">
                <Link
                  className="doctor-prescription-details__record-link"
                  to={`/doctor/appointments/${encodeURIComponent(appointmentId)}`}
                >
                  Appointment details
                  <ArrowUpRight size={14} aria-hidden="true" />
                </Link>
                <Link
                  className="doctor-prescription-details__record-link is-muted"
                  to={`/doctor/appointments/${encodeURIComponent(appointmentId)}/consultation/prescriptions`}
                >
                  <Pill size={14} aria-hidden="true" />
                  Manage in workspace
                </Link>
              </div>
            )}
          </section>

          <section className="doctor-prescription-details__card is-guidance">
            <div className="doctor-prescription-details__guidance">
              <ClipboardList size={19} aria-hidden="true" />
              <div>
                <h3>Finalized but private</h3>
                <p>
                  Finalizing locks the prescription content and records the author and
                  timestamp. Drafts are never shown to patients, and finalized records
                  remain private until an authorized release workflow exists.
                </p>
              </div>
            </div>
          </section>
        </aside>
      </div>
    </main>
  );
}

function BackLinks({ appointmentId }) {
  return (
    <div className="doctor-prescription-details__back-row">
      <Link className="doctor-prescription-details__back" to="/doctor/prescriptions">
        <ArrowLeft size={16} aria-hidden="true" />
        Back to prescriptions
      </Link>
      {appointmentId && (
        <Link
          className="doctor-prescription-details__back"
          to={`/doctor/appointments/${encodeURIComponent(appointmentId)}/consultation/prescriptions`}
        >
          <Pill size={16} aria-hidden="true" />
          Prescription workspace
        </Link>
      )}
    </div>
  );
}

export default DoctorPrescriptionDetailsPage;
