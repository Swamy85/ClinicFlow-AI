import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Download, FileText } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import PatientPortalHeaderActions from "../../components/notifications/PatientPortalHeaderActions";
import { getPatientDocumentContent, getPatientDocuments } from "../../services/patientDocumentService";
import {
  closePreviewWindow,
  downloadBlob,
  openPreviewWindow,
  showBlobInWindow,
} from "../../services/documentBlob";
import { PatientPortalSidebar } from "./PatientAppointmentsPage";
import ReportsPrescriptionsNavigation from "./ReportsPrescriptionsNavigation";
import "./LabReportsPage.css";
import "./PrescriptionsPage.css";

const PAGE_SIZE = 10;
const typeOptions = ["all", "lab-report", "diagnostic-report", "prescription"];
const categoryLabel = (type) => ({ "lab-report": "Lab Report", "diagnostic-report": "Diagnostic Report", prescription: "Prescription" }[type] || "Document");
const formatDate = (value) => {
  if (!value) return "Not specified";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
};
const formatSize = (size) => {
  if (!Number.isFinite(size) || size <= 0) return null;
  return size >= 1024 * 1024 ? `${(size / (1024 * 1024)).toFixed(1)} MB` : `${Math.ceil(size / 1024)} KB`;
};

export default function DownloadableDocumentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryType = searchParams.get("type") || "all";
  const type = typeOptions.includes(queryType) ? queryType : "all";
  const [documents, setDocuments] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, total: 0, totalPages: 0 });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  const [downloadingId, setDownloadingId] = useState("");
  const [viewingId, setViewingId] = useState("");
  const [downloadError, setDownloadError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    getPatientDocuments({ page, limit: PAGE_SIZE, type, signal: controller.signal })
      .then((response) => {
        const data = response?.data;
        if (!Array.isArray(data?.documents) || !data?.pagination) throw new Error("Invalid document library response");
        if (data.pagination.totalPages > 0 && page > data.pagination.totalPages) {
          setPage(data.pagination.totalPages);
          return;
        }
        setDocuments(data.documents);
        setPagination(data.pagination);
      })
      .catch((requestError) => {
        if (controller.signal.aborted) return;
        console.error("Unable to load patient documents", { status: requestError.response?.status, code: requestError.code });
        setError(requestError.response?.data?.message || "We couldn't load your documents. Please try again.");
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [page, type, retryKey]);

  const retry = () => { setLoading(true); setError(""); setRetryKey((key) => key + 1); };
  const changeType = (nextType) => {
    setLoading(true);
    setError("");
    setPage(1);
    setSearchParams(nextType === "all" ? {} : { type: nextType });
  };
  const changePage = (nextPage) => { setLoading(true); setError(""); setPage(nextPage); };

  const downloadDocument = async (document) => {
    if (downloadingId) return;
    setDownloadingId(document.id);
    setDownloadError("");
    try {
      const { blob, filename } = await getPatientDocumentContent(document.sourceType, document.sourceRecordId, { download: true });
      downloadBlob(blob, filename);
    } catch (requestError) {
      console.error("Unable to download patient document", { status: requestError.response?.status, code: requestError.code });
      setDownloadError(requestError.response?.data?.message || requestError.message || "We couldn't download this document. Please try again.");
    } finally { setDownloadingId(""); }
  };

  const viewDocument = async (document) => {
    if (viewingId) return;
    const previewWindow = openPreviewWindow();
    setViewingId(document.id);
    setDownloadError("");
    try {
      const { blob } = await getPatientDocumentContent(document.sourceType, document.sourceRecordId, { download: false });
      showBlobInWindow(previewWindow, blob);
    } catch (requestError) {
      closePreviewWindow(previewWindow);
      console.error("Unable to view patient document", { status: requestError.response?.status, code: requestError.code });
      setDownloadError(requestError.response?.data?.message || requestError.message || "We couldn't open this document. Please try again.");
    } finally { setViewingId(""); }
  };

  return <main className="patient-dashboard">
    <PatientPortalSidebar active="Reports & Prescriptions" />
    <section className="patient-dashboard__main">
      <header className="patient-dashboard__topbar"><div><span className="patient-dashboard__portal-label">PATIENT PORTAL</span><h1>Downloadable Documents</h1></div><PatientPortalHeaderActions /></header>
      <ReportsPrescriptionsNavigation />
      <div className="patient-dashboard__content lab-reports-page prescriptions-page">
        <header className="lab-reports-page__intro"><span className="patient-dashboard__eyebrow">YOUR DOCUMENT LIBRARY</span><h2>Downloadable Documents</h2><p>Access your released medical reports and prescriptions in one place.</p></header>
        <div className="prescriptions-page__filters"><label htmlFor="document-type-filter">Document type</label><select id="document-type-filter" value={type} onChange={(event) => changeType(event.target.value)}><option value="all">All Documents</option><option value="lab-report">Lab Reports</option><option value="diagnostic-report">Diagnostic Reports</option><option value="prescription">Prescriptions</option></select></div>
        {downloadError && <p className="documents-page__download-error" role="alert">{downloadError}</p>}
        {loading && <div className="lab-reports-page__state" role="status"><span className="patient-dashboard__loader" />Loading your documents…</div>}
        {!loading && error && <div className="lab-reports-page__state is-error" role="alert"><p>{error}</p><button type="button" onClick={retry}>Try again</button></div>}
        {!loading && !error && documents.length === 0 && <div className="lab-reports-page__empty"><span><FileText size={24} aria-hidden="true" /></span><h3>No released documents are available yet.</h3><p>Documents will appear here after an authorized healthcare provider records and releases them to your account.</p></div>}
        {!loading && !error && documents.length > 0 && <>
          <div className="lab-reports-page__list">{documents.map((document) => <article className="lab-reports-page__card documents-page__card" key={document.id}>
            <div className="lab-reports-page__header"><div className="lab-reports-page__title-group"><h3>{document.title}</h3><span className="lab-reports-page__badge">{categoryLabel(document.sourceType)}</span></div><p className="lab-reports-page__test-name">Document date · {formatDate(document.documentDate)}</p></div>
            <div className="lab-reports-page__details">{document.sourceName && <div className="lab-reports-page__detail"><span className="lab-reports-page__detail-label">Source</span><span>{document.sourceName}</span></div>}{document.uploadedAt && <div className="lab-reports-page__detail"><span className="lab-reports-page__detail-label">Uploaded</span><span>{formatDate(document.uploadedAt)}</span></div>}{(document.fileType || formatSize(document.fileSize)) && <div className="lab-reports-page__detail"><span className="lab-reports-page__detail-label">File</span><span>{[document.fileType?.toUpperCase(), formatSize(document.fileSize)].filter(Boolean).join(" · ")}</span></div>}</div>
            <div className="lab-reports-page__actions"><button type="button" className="lab-reports-page__action" onClick={() => viewDocument(document)} disabled={Boolean(viewingId)} aria-label={`View ${document.title}`}><FileText size={15} aria-hidden="true" />{viewingId === document.id ? "Opening…" : "View"}</button><button type="button" className="lab-reports-page__action lab-reports-page__action--download" onClick={() => downloadDocument(document)} disabled={Boolean(downloadingId)} aria-label={`Download ${document.title}`}><Download size={15} aria-hidden="true" />{downloadingId === document.id ? "Preparing…" : "Download"}</button></div>
          </article>)}</div>
          {pagination.totalPages > 1 && <nav className="lab-reports-page__pagination" aria-label="Document library pages"><button type="button" onClick={() => changePage(Math.max(1, page - 1))} disabled={page <= 1 || loading}><ChevronLeft size={16} /> Previous</button><span>Page {pagination.page} of {pagination.totalPages}</span><button type="button" onClick={() => changePage(Math.min(pagination.totalPages, page + 1))} disabled={page >= pagination.totalPages || loading}>Next <ChevronRight size={16} /></button></nav>}
        </>}
      </div>
    </section>
  </main>;
}
