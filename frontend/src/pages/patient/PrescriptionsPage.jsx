import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Download, FileText, Pill } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { getPrescriptionDocumentContent, getPrescriptions } from "../../services/prescriptionService";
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

const PAGE_SIZE = 10;
const RELEASED_STATUSES = ["active", "completed", "cancelled", "expired"];
const formatDate = (value) => {
  if (!value) return "Not specified";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
};
const statusLabel = (status) => ({ active: "Active", completed: "Completed", cancelled: "Cancelled", expired: "Expired" }[status] || status);

export default function PrescriptionsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [prescriptions, setPrescriptions] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, total: 0, totalPages: 0 });
  const [page, setPage] = useState(1);
  const status = RELEASED_STATUSES.includes(searchParams.get("status")) ? searchParams.get("status") : "";
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  const [documentAction, setDocumentAction] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    getPrescriptions({ page, limit: PAGE_SIZE, status: status || undefined, signal: controller.signal })
      .then((response) => {
        const data = response?.data;
        if (!Array.isArray(data?.prescriptions) || !data?.pagination) throw new Error("Invalid prescriptions response");
        if (data.pagination.totalPages > 0 && page > data.pagination.totalPages) {
          setPage(data.pagination.totalPages);
          return;
        }
        setPrescriptions(data.prescriptions);
        setPagination(data.pagination);
      })
      .catch((requestError) => {
        if (controller.signal.aborted) return;
        console.error("Unable to load prescriptions", { status: requestError.response?.status, code: requestError.code });
        setError(requestError.response?.data?.message || "We couldn't load your prescriptions. Please try again.");
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [page, status, retryKey]);

  const retry = () => { setLoading(true); setRetryKey((key) => key + 1); };
  const changeStatus = (value) => {
    setLoading(true);
    setError("");
    setPage(1);
    setSearchParams(value ? { status: value } : {});
  };
  const changePage = (nextPage) => { setLoading(true); setError(""); setPage(nextPage); };

  const accessDocument = async (prescriptionId, download) => {
    if (documentAction) return;
    const previewWindow = download ? null : openPreviewWindow();
    setDocumentAction(prescriptionId);
    try {
      const { blob, filename } = await getPrescriptionDocumentContent(prescriptionId, { download });
      if (download) downloadBlob(blob, filename);
      else showBlobInWindow(previewWindow, blob);
    } catch (requestError) {
      closePreviewWindow(previewWindow);
      console.error("Unable to open prescription document", { status: requestError.response?.status, code: requestError.code });
      setError(requestError.response?.data?.message || requestError.message || "We couldn't open this prescription document. Please try again.");
    } finally { setDocumentAction(null); }
  };

  return <main className="patient-dashboard">
    <PatientPortalSidebar active="Reports & Prescriptions" />
    <section className="patient-dashboard__main">
      <header className="patient-dashboard__topbar"><div><span className="patient-dashboard__portal-label">PATIENT PORTAL</span><h1>Prescriptions</h1></div><PatientPortalHeaderActions /></header>
      <ReportsPrescriptionsNavigation />
      <div className="patient-dashboard__content lab-reports-page prescriptions-page">
        <header className="lab-reports-page__intro"><span className="patient-dashboard__eyebrow">YOUR CARE PLAN</span><h2>Prescriptions</h2><p>View prescriptions issued and released by your healthcare provider.</p></header>
        <div className="prescriptions-page__filters"><label htmlFor="prescription-status-filter">Filter by status</label><select id="prescription-status-filter" value={status} onChange={(event) => changeStatus(event.target.value)}><option value="">All released prescriptions</option><option value="active">Active</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option><option value="expired">Expired</option></select></div>
        {loading && <div className="lab-reports-page__state" role="status"><span className="patient-dashboard__loader" />Loading your prescriptions…</div>}
        {!loading && error && <div className="lab-reports-page__state is-error" role="alert"><p>{error}</p><button type="button" onClick={retry}>Try again</button></div>}
        {!loading && !error && prescriptions.length === 0 && <div className="lab-reports-page__empty"><span><Pill size={24} aria-hidden="true" /></span><h3>No released prescriptions are available.</h3><p>Prescriptions will appear here after they have been issued and released by your healthcare provider.</p></div>}
        {!loading && !error && prescriptions.length > 0 && <>
          <div className="lab-reports-page__list">{prescriptions.map((prescription) => <article className="lab-reports-page__card prescription-card" key={prescription.id}>
            <div className="lab-reports-page__header"><div className="lab-reports-page__title-group"><h3>Prescription {prescription.prescriptionNumber}</h3><span className={`lab-reports-page__badge prescription-status--${prescription.status}`}>{statusLabel(prescription.status)}</span></div><p className="lab-reports-page__test-name">Issued {formatDate(prescription.issueDate)} · {prescription.medicationCount} {prescription.medicationCount === 1 ? "medication" : "medications"}</p></div>
            <div className="lab-reports-page__details"><div className="lab-reports-page__detail"><span className="lab-reports-page__detail-label">Prescriber</span><span>{prescription.doctor?.name || "Clinician details unavailable"}{prescription.doctor?.designation ? ` · ${prescription.doctor.designation}` : ""}</span></div>{prescription.validUntil && <div className="lab-reports-page__detail"><span className="lab-reports-page__detail-label">Valid until</span><span>{formatDate(prescription.validUntil)}</span></div>}</div>
            <div className="lab-reports-page__actions"><Link className="lab-reports-page__action" to={`/patient/reports/prescriptions/${encodeURIComponent(prescription.id)}`}><FileText size={15} aria-hidden="true" /> View details</Link>{prescription.hasDocument && <><button type="button" className="lab-reports-page__action" onClick={() => accessDocument(prescription.id, false)} disabled={documentAction === prescription.id}><FileText size={15} aria-hidden="true" /> View document</button><button type="button" className="lab-reports-page__action lab-reports-page__action--download" onClick={() => accessDocument(prescription.id, true)} disabled={documentAction === prescription.id}><Download size={15} aria-hidden="true" /> Download</button></>}</div>
          </article>)}</div>
          {pagination.totalPages > 1 && <nav className="lab-reports-page__pagination" aria-label="Prescription pages"><button type="button" onClick={() => changePage(Math.max(1, page - 1))} disabled={page <= 1 || loading}><ChevronLeft size={16} /> Previous</button><span>Page {pagination.page} of {pagination.totalPages}</span><button type="button" onClick={() => changePage(Math.min(pagination.totalPages, page + 1))} disabled={page >= pagination.totalPages || loading}>Next <ChevronRight size={16} /></button></nav>}
        </>}
      </div>
    </section>
  </main>;
}
