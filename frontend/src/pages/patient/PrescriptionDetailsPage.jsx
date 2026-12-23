import { useEffect, useState } from "react";
import { ArrowLeft, Download, FileText, Pill } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { getPrescriptionDetails, getPrescriptionDocumentContent } from "../../services/prescriptionService";
import {
  closePreviewWindow,
  downloadBlob,
  openPreviewWindow,
  showBlobInWindow,
} from "../../services/documentBlob";
import PatientPortalHeaderActions from "../../components/notifications/PatientPortalHeaderActions";
import { PatientPortalSidebar } from "./PatientAppointmentsPage";
import ReportsPrescriptionsNavigation from "./ReportsPrescriptionsNavigation";
import "./LabReportsPage.css";
import "./PrescriptionsPage.css";

const formatDate = (value) => {
  if (!value) return "Not specified";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
};
const statusLabel = (status) => ({ active: "Active", completed: "Completed", cancelled: "Cancelled", expired: "Expired" }[status] || status);
const medicationFields = [
  ["Strength", "strength"], ["Dosage", "dosage"], ["Route", "route"], ["Frequency", "frequency"],
  ["Duration", "duration"], ["Quantity", "quantity"], ["Instructions", "instructions"], ["Refills", "refills"],
];

export default function PrescriptionDetailsPage() {
  const { prescriptionId } = useParams();
  const [prescription, setPrescription] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  const [documentAction, setDocumentAction] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    getPrescriptionDetails(prescriptionId, { signal: controller.signal })
      .then((response) => {
        const result = response?.data?.prescription;
        if (!result || !Array.isArray(result.medications)) throw new Error("Invalid prescription response");
        setPrescription(result);
      })
      .catch((requestError) => {
        if (controller.signal.aborted) return;
        console.error("Unable to load prescription details", { status: requestError.response?.status, code: requestError.code });
        setError(requestError.response?.data?.message || "We couldn't load this prescription. Please try again.");
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [prescriptionId, retryKey]);

  const accessDocument = async (download) => {
    if (documentAction) return;
    const previewWindow = download ? null : openPreviewWindow();
    setDocumentAction(download ? "download" : "view");
    try {
      const { blob, filename } = await getPrescriptionDocumentContent(prescriptionId, { download });
      if (download) downloadBlob(blob, filename);
      else showBlobInWindow(previewWindow, blob);
    } catch (requestError) {
      closePreviewWindow(previewWindow);
      console.error("Unable to open prescription document", { status: requestError.response?.status, code: requestError.code });
      setError(requestError.response?.data?.message || requestError.message || "We couldn't open this prescription document. Please try again.");
    } finally { setDocumentAction(""); }
  };

  return <main className="patient-dashboard">
    <PatientPortalSidebar active="Reports & Prescriptions" />
    <section className="patient-dashboard__main">
      <header className="patient-dashboard__topbar"><div><span className="patient-dashboard__portal-label">PATIENT PORTAL</span><h1>Prescription details</h1></div><PatientPortalHeaderActions /></header>
      <ReportsPrescriptionsNavigation />
      <div className="patient-dashboard__content prescriptions-page">
        <Link className="prescriptions-page__back" to="/patient/reports/prescriptions"><ArrowLeft size={16} /> Back to Prescriptions</Link>
        {loading && <div className="lab-reports-page__state" role="status"><span className="patient-dashboard__loader" />Loading prescription details…</div>}
        {!loading && error && <div className="lab-reports-page__state is-error" role="alert"><p>{error}</p><button type="button" onClick={() => { setLoading(true); setRetryKey((key) => key + 1); }}>Try again</button></div>}
        {!loading && !error && prescription && <>
          <section className="prescriptions-page__detail-card"><div className="prescriptions-page__detail-heading"><span className="prescriptions-page__icon"><FileText size={22} /></span><div><span className="patient-dashboard__eyebrow">PRESCRIPTION</span><h2>{prescription.prescriptionNumber}</h2></div><span className={`lab-reports-page__badge prescription-status--${prescription.status}`}>{statusLabel(prescription.status)}</span></div>
            <dl className="prescriptions-page__metadata"><div><dt>Issue date</dt><dd>{formatDate(prescription.issueDate)}</dd></div><div><dt>Valid until</dt><dd>{formatDate(prescription.validUntil)}</dd></div><div><dt>Prescribed by</dt><dd>{prescription.doctor?.name || "Clinician details unavailable"}{prescription.doctor?.designation ? ` · ${prescription.doctor.designation}` : ""}</dd></div>{prescription.appointment && <div><dt>Related appointment</dt><dd>{formatDate(prescription.appointment.scheduledAt)}{prescription.appointment.type ? ` · ${prescription.appointment.type.replaceAll("_", " ")}` : ""}</dd></div>}</dl>
            {prescription.instructions && <div className="prescriptions-page__notes"><strong>Prescription instructions</strong><p>{prescription.instructions}</p></div>}
            {prescription.notes && <div className="prescriptions-page__notes"><strong>Clinician notes</strong><p>{prescription.notes}</p></div>}
            {prescription.hasDocument && <div className="lab-reports-page__actions"><button type="button" className="lab-reports-page__action" onClick={() => accessDocument(false)} disabled={Boolean(documentAction)}><FileText size={15} />{documentAction === "view" ? "Opening…" : "View document"}</button><button type="button" className="lab-reports-page__action lab-reports-page__action--download" onClick={() => accessDocument(true)} disabled={Boolean(documentAction)}><Download size={15} />{documentAction === "download" ? "Preparing…" : "Download"}</button></div>}
          </section>
          <section className="prescriptions-page__medications"><div className="prescriptions-page__section-title"><Pill size={20} /><div><h2>Prescribed medications</h2><p>Medication information as recorded by your clinician.</p></div></div>
            {prescription.medications.length === 0 ? <div className="lab-reports-page__empty"><h3>No medication details are recorded.</h3><p>Contact your healthcare provider if you have questions about this prescription.</p></div> : <div className="prescriptions-page__medication-list">{prescription.medications.map((medication, index) => <article className="prescriptions-page__medication" key={`${medication.medicationName}-${index}`}><h3>{medication.medicationName}</h3><dl>{medicationFields.map(([label, field]) => <div key={field}><dt>{label}</dt><dd>{medication[field] === null || medication[field] === undefined || medication[field] === "" ? "Not recorded" : medication[field]}</dd></div>)}</dl></article>)}</div>}
          </section>
        </>}
      </div>
    </section>
  </main>;
}
