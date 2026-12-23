import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Download, FileText } from "lucide-react";
import PatientPortalHeaderActions from "../../components/notifications/PatientPortalHeaderActions";
import { getDiagnosticReportDocumentContent, getDiagnosticReports } from "../../services/diagnosticReportService";
import {
  closePreviewWindow,
  downloadBlob,
  openPreviewWindow,
  showBlobInWindow,
} from "../../services/documentBlob";
import { PatientPortalSidebar } from "./PatientAppointmentsPage";
import ReportsPrescriptionsNavigation from "./ReportsPrescriptionsNavigation";
import "./LabReportsPage.css";

const PAGE_SIZE = 10;
const typeLabels = { x_ray: "X-ray", mri: "MRI", ct_scan: "CT scan", ultrasound: "Ultrasound", ecg: "ECG", other: "Other diagnostic report" };
const formatDate = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
};

export default function DiagnosticReportsPage() {
  const [reports, setReports] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, total: 0, totalPages: 0 });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  const [fetchingDocument, setFetchingDocument] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    getDiagnosticReports({ page, limit: PAGE_SIZE, signal: controller.signal })
      .then((response) => {
        const data = response?.data;
        if (!Array.isArray(data?.reports) || !data?.pagination) throw new Error("Invalid diagnostic reports response");
        if (data.pagination.totalPages > 0 && page > data.pagination.totalPages) {
          setPage(data.pagination.totalPages);
          return;
        }
        setReports(data.reports);
        setPagination(data.pagination);
      })
      .catch((requestError) => {
        if (controller.signal.aborted) return;
        console.error("Unable to load diagnostic reports", { status: requestError.response?.status, code: requestError.code });
        setError(requestError.response?.data?.message || "We couldn't load your diagnostic reports. Please try again.");
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [page, retryKey]);

  const retry = () => { setError(""); setLoading(true); setRetryKey((key) => key + 1); };
  const changePage = (nextPage) => { setLoading(true); setError(""); setPage(nextPage); };

  const handleDocumentAccess = async (reportId, download) => {
    if (fetchingDocument === reportId) return;
    const previewWindow = download ? null : openPreviewWindow();
    setFetchingDocument(reportId);
    try {
      const { blob, filename } = await getDiagnosticReportDocumentContent(reportId, { download });
      if (download) downloadBlob(blob, filename);
      else showBlobInWindow(previewWindow, blob);
    } catch (requestError) {
      closePreviewWindow(previewWindow);
      console.error("Unable to open diagnostic report document", { status: requestError.response?.status, code: requestError.code });
      setError(requestError.response?.data?.message || requestError.message || "We couldn't open the diagnostic report. Please try again.");
    } finally { setFetchingDocument(null); }
  };

  return <main className="patient-dashboard">
    <PatientPortalSidebar active="Reports & Prescriptions" />
    <section className="patient-dashboard__main">
      <header className="patient-dashboard__topbar"><div><span className="patient-dashboard__portal-label">PATIENT PORTAL</span><h1>Diagnostic Reports</h1></div><PatientPortalHeaderActions /></header>
      <ReportsPrescriptionsNavigation />
      <div className="patient-dashboard__content lab-reports-page">
        <header className="lab-reports-page__intro"><span className="patient-dashboard__eyebrow">YOUR DIAGNOSTIC INVESTIGATIONS</span><h2>Diagnostic Reports</h2><p>Released reports from diagnostic imaging and investigations will appear here when they are available to you.</p>
          {loading && <div className="lab-reports-page__state" role="status"><span className="patient-dashboard__loader" />Loading your diagnostic reports…</div>}
          {!loading && error && <div className="lab-reports-page__state is-error" role="alert"><p>{error}</p><button type="button" onClick={retry}>Try again</button></div>}
          {!loading && !error && reports.length === 0 && <div className="lab-reports-page__empty"><span><FileText size={24} aria-hidden="true" /></span><h3>No diagnostic reports are available yet.</h3><p>Released diagnostic reports will appear here when they are recorded for your account by your care team.</p></div>}
        </header>
        {!loading && !error && reports.length > 0 && <>
          <div className="lab-reports-page__list">{reports.map((report) => <article className="lab-reports-page__card" key={report.id}>
            <div className="lab-reports-page__header"><div className="lab-reports-page__title-group"><h3>{report.reportTitle}</h3><span className="lab-reports-page__badge">Available</span></div><p className="lab-reports-page__test-name">{typeLabels[report.diagnosticType] || typeLabels.other}{report.procedureName ? ` · ${report.procedureName}` : ""}</p></div>
            <div className="lab-reports-page__details">{report.facilityName && <div className="lab-reports-page__detail"><span className="lab-reports-page__detail-label">Facility</span><span>{report.facilityName}</span></div>}<div className="lab-reports-page__detail"><span className="lab-reports-page__detail-label">Report date</span><span>{formatDate(report.reportDate)}</span></div>{report.uploadedAt && <div className="lab-reports-page__detail"><span className="lab-reports-page__detail-label">Uploaded</span><span>{formatDate(report.uploadedAt)}</span></div>}</div>
            {report.hasDocument && <div className="lab-reports-page__actions"><button type="button" className="lab-reports-page__action" onClick={() => handleDocumentAccess(report.id, false)} disabled={fetchingDocument === report.id} aria-label={`View ${report.reportTitle}`}><FileText size={15} aria-hidden="true" /> View</button><button type="button" className="lab-reports-page__action lab-reports-page__action--download" onClick={() => handleDocumentAccess(report.id, true)} disabled={fetchingDocument === report.id} aria-label={`Download ${report.reportTitle}`}><Download size={15} aria-hidden="true" /> Download</button></div>}
          </article>)}</div>
          {pagination.totalPages > 1 && <nav className="lab-reports-page__pagination" aria-label="Diagnostic report pages"><button type="button" onClick={() => changePage(Math.max(1, page - 1))} disabled={page <= 1 || loading}><ChevronLeft size={16} /> Previous</button><span>Page {pagination.page} of {pagination.totalPages}</span><button type="button" onClick={() => changePage(Math.min(pagination.totalPages, page + 1))} disabled={page >= pagination.totalPages || loading}>Next <ChevronRight size={16} /></button></nav>}
        </>}
      </div>
    </section>
  </main>;
}
