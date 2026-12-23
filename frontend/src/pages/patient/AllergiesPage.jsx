import { useEffect, useState } from "react";
import { AlertTriangle, CalendarDays, HeartPulse } from "lucide-react";
import api from "../../services/api";
import PatientPortalHeaderActions from "../../components/notifications/PatientPortalHeaderActions";
import { PatientPortalSidebar } from "./PatientAppointmentsPage";
import MedicalRecordsNavigation from "./MedicalRecordsNavigation";
import "./AllergiesPage.css";

const categoryLabels = {
  medication: "Medication",
  food: "Food",
  environmental: "Environmental",
  insect: "Insect",
  latex: "Latex",
  other: "Other",
};

const statusLabels = { active: "Active", inactive: "Inactive" };
const formatLabel = (value) => value ? value[0].toUpperCase() + value.slice(1) : null;
const formatDate = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? null
    : new Intl.DateTimeFormat(undefined, { dateStyle: "long" }).format(date);
};

export default function AllergiesPage() {
  const [allergies, setAllergies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    api.get("/patients/me/allergies", { signal: controller.signal })
      .then((response) => {
        const result = response.data?.data?.allergies;
        if (!Array.isArray(result)) throw new Error("Invalid allergies response");
        setAllergies(result);
      })
      .catch((requestError) => {
        if (controller.signal.aborted) return;
        console.error("Unable to load patient allergies", {
          status: requestError.response?.status,
          code: requestError.code,
        });
        setError(requestError.response?.data?.message || "We couldn't load your allergy information. Please try again.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [retryKey]);

  const retry = () => {
    setAllergies([]);
    setError("");
    setLoading(true);
    setRetryKey((key) => key + 1);
  };

  return <main className="patient-dashboard">
    <PatientPortalSidebar active="Medical Records" />
    <section className="patient-dashboard__main">
      <header className="patient-dashboard__topbar">
        <div><span className="patient-dashboard__portal-label">PATIENT PORTAL</span><h1>Allergies</h1></div>
        <PatientPortalHeaderActions />
      </header>
      <MedicalRecordsNavigation />

      <div className="patient-dashboard__content allergies-page">
        <header className="allergies-page__intro">
          <span className="patient-dashboard__eyebrow">YOUR HEALTH RECORD</span>
          <h2>Allergies</h2>
          <p>Review allergy information recorded for your patient account.</p>
        </header>

        {loading && <div className="allergies-page__state" role="status"><span className="patient-dashboard__loader" />Loading your allergy information…</div>}

        {!loading && error && <div className="allergies-page__state is-error" role="alert"><p>{error}</p><button type="button" onClick={retry}>Try again</button></div>}

        {!loading && !error && allergies.length === 0 && <div className="allergies-page__empty"><span><AlertTriangle size={24} aria-hidden="true" /></span><h3>No allergy records available</h3><p>No allergy information has been entered for your account. This does not confirm that you have no allergies. Contact your clinic if you need to verify or update your allergy information.</p></div>}

        {!loading && !error && allergies.length > 0 && <div className="allergies-page__list">
          {allergies.map((allergy) => {
            const identifiedAt = formatDate(allergy.identifiedAt);
            const recordedAt = formatDate(allergy.recordedAt);
            const status = statusLabels[allergy.status] || "Status not recorded";
            return <article className="allergies-page__card" key={allergy.id}>
              <div className="allergies-page__card-heading"><span className="allergies-page__icon"><HeartPulse size={20} aria-hidden="true" /></span><div className="allergies-page__title"><span>ALLERGY</span><h3>{allergy.name}</h3></div><span className={`allergies-page__status${allergy.status === "inactive" ? " is-inactive" : allergy.status === "active" ? " is-active" : " is-unrecorded"}`}>{status}</span></div>
              <dl className="allergies-page__details">
                {allergy.category && <div><dt>Category</dt><dd>{categoryLabels[allergy.category] || "Other"}</dd></div>}
                {allergy.reaction && <div><dt>Reaction</dt><dd>{allergy.reaction}</dd></div>}
                {allergy.severity && <div><dt>Severity</dt><dd>{formatLabel(allergy.severity)}</dd></div>}
                {identifiedAt && <div><dt>Identified</dt><dd><CalendarDays size={14} aria-hidden="true" />{identifiedAt}</dd></div>}
                {recordedAt && <div><dt>Recorded</dt><dd>{recordedAt}</dd></div>}
              </dl>
              {allergy.notes && <div className="allergies-page__notes"><strong>Additional information</strong><p>{allergy.notes}</p></div>}
            </article>;
          })}
        </div>}
      </div>
    </section>
  </main>;
}
