import { useEffect, useState } from "react";
import { CalendarDays, ClipboardList, HeartPulse, Scissors, Stethoscope, UserRound } from "lucide-react";
import api from "../../services/api";
import PatientPortalHeaderActions from "../../components/notifications/PatientPortalHeaderActions";
import { PatientPortalSidebar } from "./PatientAppointmentsPage";
import "./MedicalHistoryPage.css";

const categoryDetails = {
  medical_event: { title: "Past medical events", icon: HeartPulse },
  diagnosis: { title: "Previously documented diagnoses", icon: Stethoscope },
  surgery: { title: "Surgeries", icon: Scissors },
  procedure: { title: "Procedures", icon: ClipboardList },
  medical_background: { title: "Medical background", icon: UserRound },
};

const formatDate = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? null
    : new Intl.DateTimeFormat(undefined, { dateStyle: "long" }).format(date);
};

export default function MedicalHistoryPage() {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    api.get("/patients/me/medical-history", { signal: controller.signal })
      .then((response) => {
        const result = response.data?.data?.medicalHistory;
        if (!Array.isArray(result)) throw new Error("Invalid medical-history response");
        setRecords(result);
      })
      .catch((requestError) => {
        if (controller.signal.aborted) return;
        console.error("Unable to load patient medical history", {
          status: requestError.response?.status,
          code: requestError.code,
        });
        setError(requestError.response?.data?.message || "We couldn't load your medical history. Please try again.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [retryKey]);

  const retry = () => {
    setRecords([]);
    setError("");
    setLoading(true);
    setRetryKey((key) => key + 1);
  };

  const groups = records.reduce((result, record) => {
    const key = categoryDetails[record.category] ? record.category : "medical_event";
    (result[key] ||= []).push(record);
    return result;
  }, {});

  return <main className="patient-dashboard">
    <PatientPortalSidebar active="Medical History" />
    <section className="patient-dashboard__main">
      <header className="patient-dashboard__topbar">
        <div><span className="patient-dashboard__portal-label">PATIENT PORTAL</span><h1>Medical History</h1></div>
        <PatientPortalHeaderActions />
      </header>

      <div className="patient-dashboard__content medical-history-page">
        <header className="medical-history-page__intro">
          <span className="patient-dashboard__eyebrow">YOUR HEALTH RECORD</span>
          <h2>Medical History</h2>
          <p>Review historical medical information recorded for your patient account.</p>
        </header>

        {loading && <div className="medical-history-page__state" role="status"><span className="patient-dashboard__loader" />Loading your medical history…</div>}

        {!loading && error && <div className="medical-history-page__state is-error" role="alert"><p>{error}</p><button type="button" onClick={retry}>Try again</button></div>}

        {!loading && !error && records.length === 0 && <div className="medical-history-page__empty"><span><ClipboardList size={24} aria-hidden="true" /></span><h3>No medical history recorded</h3><p>There is no medical history available for your account yet. Historical information will appear here when it has been recorded by the clinic.</p></div>}

        {!loading && !error && Object.entries(groups).map(([category, entries]) => {
          const details = categoryDetails[category];
          const Icon = details.icon;
          return <section className="medical-history-page__group" key={category} aria-labelledby={`medical-history-${category}`}>
            <div className="medical-history-page__group-heading"><span><Icon size={19} aria-hidden="true" /></span><h3 id={`medical-history-${category}`}>{details.title}</h3><small>{entries.length}</small></div>
            <div className="medical-history-page__records">
              {entries.map((record) => {
                const occurredAt = formatDate(record.occurredAt);
                const recordedAt = formatDate(record.recordedAt);
                return <article className="medical-history-page__record" key={record.id}>
                  <div className="medical-history-page__record-copy"><h4>{record.title}</h4>{record.description && <p>{record.description}</p>}</div>
                  <div className="medical-history-page__record-dates">
                    {occurredAt && <span><CalendarDays size={14} aria-hidden="true" />{occurredAt}</span>}
                    {recordedAt && <small>Recorded {recordedAt}</small>}
                    {!occurredAt && !recordedAt && <small>Date not provided</small>}
                  </div>
                </article>;
              })}
            </div>
          </section>;
        })}
      </div>
    </section>
  </main>;
}
