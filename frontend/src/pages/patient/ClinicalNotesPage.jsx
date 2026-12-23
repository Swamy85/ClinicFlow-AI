import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, FileText, Stethoscope } from "lucide-react";
import { Link } from "react-router-dom";
import { getPatientClinicalNotes } from "../../services/clinicalNotesService";
import PatientPortalHeaderActions from "../../components/notifications/PatientPortalHeaderActions";
import { PatientPortalSidebar } from "./PatientAppointmentsPage";
import MedicalRecordsNavigation from "./MedicalRecordsNavigation";
import "./ClinicalNotesPage.css";

const PAGE_SIZE = 10;
const formatDate = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : new Intl.DateTimeFormat(undefined, { dateStyle: "long" }).format(date);
};

export default function ClinicalNotesPage() {
  const [notes, setNotes] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, total: 0, totalPages: 0 });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getPatientClinicalNotes({ page, limit: PAGE_SIZE, signal: controller.signal })
      .then((response) => {
        const data = response?.data;
        if (!Array.isArray(data?.notes) || data.pagination?.page !== page) throw new Error("Invalid clinical notes response");
        if (data.pagination.totalPages > 0 && page > data.pagination.totalPages) {
          setLoading(true);
          setPage(data.pagination.totalPages);
          return;
        }
        setNotes(data.notes);
        setPagination(data.pagination);
      })
      .catch((requestError) => {
        if (controller.signal.aborted) return;
        console.error("Unable to load patient clinical notes", { status: requestError.response?.status, code: requestError.code });
        setError(requestError.response?.data?.message || "We couldn't load your clinical notes. Please try again.");
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [page, retryKey]);

  const retry = () => { setError(""); setLoading(true); setRetryKey((key) => key + 1); };
  const changePage = (nextPage) => { setLoading(true); setError(""); setPage(nextPage); };

  return <main className="patient-dashboard">
    <PatientPortalSidebar active="Medical Records" />
    <section className="patient-dashboard__main">
      <header className="patient-dashboard__topbar">
        <div><span className="patient-dashboard__portal-label">PATIENT PORTAL</span><h1>Clinical Notes</h1></div>
        <PatientPortalHeaderActions />
      </header>
      <MedicalRecordsNavigation />

      <div className="patient-dashboard__content clinical-notes-page">
        <header className="clinical-notes-page__intro">
          <span className="patient-dashboard__eyebrow">YOUR HEALTH RECORD</span>
          <h2>Clinical Notes</h2>
          <p>Read clinical notes that your care team has finalized and made available to you.</p>
        </header>

        {loading && <div className="clinical-notes-page__state" role="status"><span className="patient-dashboard__loader" />Loading your clinical notes…</div>}
        {!loading && error && <div className="clinical-notes-page__state is-error" role="alert"><p>{error}</p><button type="button" onClick={retry}>Try again</button></div>}
        {!loading && !error && notes.length === 0 && <div className="clinical-notes-page__empty"><span><FileText size={24} aria-hidden="true" /></span><h3>No clinical notes have been made available to you yet.</h3><p>Notes will appear here when your care team has finalized and released them for patient viewing.</p></div>}

        {!loading && !error && notes.length > 0 && <>
          <div className="clinical-notes-page__list">
            {notes.map((note) => {
              const noteDate = formatDate(note.createdAt || note.signedAt);
              const releasedDate = formatDate(note.releasedAt);
              return <article className="clinical-notes-page__card" key={note.id}>
                <div className="clinical-notes-page__heading"><span><FileText size={19} aria-hidden="true" /></span><div><h3>{note.title}</h3><p>{note.category || "Clinical note"}</p></div><span className="clinical-notes-page__badge">Released</span></div>
                <div className="clinical-notes-page__content">{note.content}</div>
                <div className="clinical-notes-page__meta">
                  {note.author?.name && <span><Stethoscope size={14} aria-hidden="true" /> Dr. {note.author.name}{note.author.designation ? ` · ${note.author.designation}` : ""}</span>}
                  {noteDate && <span>Note date: {noteDate}</span>}
                  {releasedDate && <span>Available to you: {releasedDate}</span>}
                  {note.appointmentId && <Link to={`/patient/appointments/${encodeURIComponent(note.appointmentId)}`}>View associated appointment</Link>}
                </div>
              </article>;
            })}
          </div>
          {pagination.totalPages > 1 && <nav className="clinical-notes-page__pagination" aria-label="Clinical notes pages">
            <button type="button" onClick={() => changePage(Math.max(1, page - 1))} disabled={page <= 1 || loading}><ChevronLeft size={16} /> Previous</button>
            <span>Page {pagination.page} of {pagination.totalPages}</span>
            <button type="button" onClick={() => changePage(Math.min(pagination.totalPages, page + 1))} disabled={page >= pagination.totalPages || loading}>Next <ChevronRight size={16} /></button>
          </nav>}
        </>}
      </div>
    </section>
  </main>;
}
