import { useEffect, useState } from "react";
import { CalendarClock, CalendarDays, ChevronLeft, ChevronRight, Clock3 } from "lucide-react";
import { Link } from "react-router-dom";
import { getPatientVisitHistory } from "../../services/appointmentService";
import PatientPortalHeaderActions from "../../components/notifications/PatientPortalHeaderActions";
import { PatientPortalSidebar } from "./PatientAppointmentsPage";
import MedicalRecordsNavigation from "./MedicalRecordsNavigation";
import "./VisitHistoryPage.css";

const PAGE_SIZE = 10;
const formatDateTime = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return { date: "Date unavailable", time: "Time unavailable" };
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Local time";
  return {
    date: new Intl.DateTimeFormat(undefined, { dateStyle: "full", timeZone: timezone }).format(date),
    time: new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit", timeZone: timezone }).format(date),
    timezone,
  };
};

const formatDateOnly = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
};

const detailRows = (section, fields) =>
  section
    ? fields
        .map(([label, field]) => [label, section[field]])
        .filter(([, value]) => value !== null && value !== undefined && String(value).trim() !== "")
    : [];

function ConsultationSummary({ consultation }) {
  if (!consultation) return null;

  const groups = [
    ["Symptoms", detailRows(consultation.symptoms, [
      ["Chief complaint", "chiefComplaint"],
      ["Description", "description"],
      ["Duration", "duration"],
      ["Onset", "onset"],
      ["Details", "details"],
    ])],
    ["Diagnosis", detailRows(consultation.diagnosis, [
      ["Primary diagnosis", "primaryDiagnosis"],
      ["Secondary diagnosis", "secondaryDiagnosis"],
      ["Description", "description"],
    ])],
    ["Treatment plan", detailRows(consultation.treatmentPlan, [
      ["Instructions", "instructions"],
      ["Notes", "notes"],
    ])],
  ];

  const followUp = consultation.followUp;
  const followUpRows = followUp
    ? [
        ["Follow-up date", formatDateOnly(followUp.date)],
        ["Follow-up note", followUp.note],
      ].filter(([, value]) => value !== null && value !== undefined && String(value).trim() !== "")
    : [];

  if (groups.every(([, rows]) => rows.length === 0) && followUpRows.length === 0) {
    return null;
  }

  return (
    <section className="visit-history-page__consultation" aria-label="Released consultation summary">
      <h4>Consultation summary</h4>
      <div className="visit-history-page__consultation-grid">
        {groups.filter(([, rows]) => rows.length > 0).map(([title, rows]) => (
          <div className="visit-history-page__consultation-group" key={title}>
            <h5>{title}</h5>
            <dl>
              {rows.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{String(value)}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
        {followUpRows.length > 0 && (
          <div className="visit-history-page__consultation-group">
            <h5>Follow-up</h5>
            <dl>
              {followUpRows.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{String(value)}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </div>
    </section>
  );
}

export default function VisitHistoryPage() {
  const [visits, setVisits] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, total: 0, totalPages: 0 });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getPatientVisitHistory({ page, limit: PAGE_SIZE, signal: controller.signal })
      .then((response) => {
        const data = response?.data;
        if (!Array.isArray(data?.visits) || data.pagination?.page !== page) throw new Error("Invalid visit history response");
        if (data.pagination.totalPages > 0 && page > data.pagination.totalPages) {
          setLoading(true);
          setPage(data.pagination.totalPages);
          return;
        }
        setVisits(data.visits);
        setPagination(data.pagination);
      })
      .catch((requestError) => {
        if (controller.signal.aborted) return;
        console.error("Unable to load patient visit history", { status: requestError.response?.status, code: requestError.code });
        setError(requestError.response?.data?.message || "We couldn't load your visit history. Please try again.");
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [page, retryKey]);

  const retry = () => { setError(""); setLoading(true); setRetryKey((key) => key + 1); };
  const changePage = (nextPage) => {
    setLoading(true);
    setError("");
    setPage(nextPage);
  };

  return <main className="patient-dashboard">
    <PatientPortalSidebar active="Medical Records" />
    <section className="patient-dashboard__main">
      <header className="patient-dashboard__topbar">
        <div><span className="patient-dashboard__portal-label">PATIENT PORTAL</span><h1>Visit History</h1></div>
        <PatientPortalHeaderActions />
      </header>
      <MedicalRecordsNavigation />

      <div className="patient-dashboard__content visit-history-page">
        <header className="visit-history-page__intro">
          <span className="patient-dashboard__eyebrow">COMPLETED VISITS</span>
          <h2>Your Visit History</h2>
          <p>Completed appointment visits, newest first. When your clinician has released a consultation summary, its finalized details appear with the visit.</p>
        </header>

        {loading && <div className="visit-history-page__state" role="status"><span className="patient-dashboard__loader" />Loading your visit history…</div>}
        {!loading && error && <div className="visit-history-page__state is-error" role="alert"><p>{error}</p><button type="button" onClick={retry}>Try again</button></div>}
        {!loading && !error && visits.length === 0 && <div className="visit-history-page__empty"><span><CalendarClock size={24} aria-hidden="true" /></span><h3>No completed visits recorded</h3><p>Completed appointment visits will appear here when they are recorded in your account.</p></div>}

        {!loading && !error && visits.length > 0 && <>
          <div className="visit-history-page__list">
            {visits.map((visit) => {
              const dateTime = formatDateTime(visit.visitedAt);
              return <article className="visit-history-page__card" key={visit.id}>
                <div className="visit-history-page__date"><span><CalendarDays size={16} aria-hidden="true" /> VISIT DATE</span><strong>{dateTime.date}</strong><small>{dateTime.time} · {dateTime.timezone}</small></div>
                <div className="visit-history-page__details">
                  <h3>{visit.doctor?.name ? `Dr. ${visit.doctor.name}` : "Doctor details unavailable"}</h3>
                  {visit.doctor?.designation && <p className="visit-history-page__designation">{visit.doctor.designation}</p>}
                  <p>{visit.type === "video" ? "Video consultation" : "In-person consultation"}</p>
                  <span><Clock3 size={14} aria-hidden="true" /> {visit.durationMinutes} minutes</span>
                </div>
                <div className="visit-history-page__actions"><span className="visit-history-page__status">Completed</span><Link to={`/patient/appointments/${encodeURIComponent(visit.id)}`} state={{ from: "visit-history" }}>Appointment details</Link></div>
                <ConsultationSummary consultation={visit.consultation} />
              </article>;
            })}
          </div>
          {pagination.totalPages > 1 && <nav className="visit-history-page__pagination" aria-label="Visit history pages">
            <button type="button" onClick={() => changePage(Math.max(1, page - 1))} disabled={page <= 1 || loading}><ChevronLeft size={16} /> Previous</button>
            <span>Page {pagination.page} of {pagination.totalPages}</span>
            <button type="button" onClick={() => changePage(Math.min(pagination.totalPages, page + 1))} disabled={page >= pagination.totalPages || loading}>Next <ChevronRight size={16} /></button>
          </nav>}
        </>}
      </div>
    </section>
  </main>;
}
