import { useEffect, useState } from "react";
import { Activity, CalendarDays, ClipboardList } from "lucide-react";
import api from "../../services/api";
import PatientPortalHeaderActions from "../../components/notifications/PatientPortalHeaderActions";
import { PatientPortalSidebar } from "./PatientAppointmentsPage";
import MedicalRecordsNavigation from "./MedicalRecordsNavigation";
import "./ExistingConditionsPage.css";

const categoryLabels = {
  chronic: "Chronic",
  acute: "Acute",
  congenital: "Congenital",
  other: "Other",
};

const statusLabels = {
  active: "Active",
  resolved: "Resolved",
  historical: "Historical",
};

const formatLabel = (value) => value ? value[0].toUpperCase() + value.slice(1) : null;
const formatDate = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? null
    : new Intl.DateTimeFormat(undefined, { dateStyle: "long" }).format(date);
};

export default function ExistingConditionsPage() {
  const [conditions, setConditions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    api.get("/patients/me/conditions", { signal: controller.signal })
      .then((response) => {
        const result = response.data?.data?.conditions;
        if (!Array.isArray(result)) throw new Error("Invalid conditions response");
        setConditions(result);
      })
      .catch((requestError) => {
        if (controller.signal.aborted) return;
        console.error("Unable to load patient conditions", {
          status: requestError.response?.status,
          code: requestError.code,
        });
        setError(requestError.response?.data?.message || "We couldn't load your condition information. Please try again.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [retryKey]);

  const retry = () => {
    setConditions([]);
    setError("");
    setLoading(true);
    setRetryKey((key) => key + 1);
  };

  return <main className="patient-dashboard">
    <PatientPortalSidebar active="Medical Records" />
    <section className="patient-dashboard__main">
      <header className="patient-dashboard__topbar">
        <div><span className="patient-dashboard__portal-label">PATIENT PORTAL</span><h1>Existing Conditions</h1></div>
        <PatientPortalHeaderActions />
      </header>
      <MedicalRecordsNavigation />

      <div className="patient-dashboard__content conditions-page">
        <header className="conditions-page__intro">
          <span className="patient-dashboard__eyebrow">YOUR HEALTH RECORD</span>
          <h2>Existing Conditions</h2>
          <p>Review medical conditions documented for your patient account.</p>
        </header>

        {loading && <div className="conditions-page__state" role="status"><span className="patient-dashboard__loader" />Loading your condition information…</div>}

        {!loading && error && <div className="conditions-page__state is-error" role="alert"><p>{error}</p><button type="button" onClick={retry}>Try again</button></div>}

        {!loading && !error && conditions.length === 0 && <div className="conditions-page__empty"><span><ClipboardList size={24} aria-hidden="true" /></span><h3>No condition records available</h3><p>No condition information has been recorded for your account. This does not confirm that you have no medical conditions. Contact your clinic if you need to verify your health record.</p></div>}

        {!loading && !error && conditions.length > 0 && <div className="conditions-page__list">
          {conditions.map((condition) => {
            const diagnosedAt = formatDate(condition.diagnosedAt);
            const recordedAt = formatDate(condition.recordedAt);
            const status = statusLabels[condition.status] || "Status not recorded";
            return <article className="conditions-page__card" key={condition.id}>
              <div className="conditions-page__card-heading"><span className="conditions-page__icon"><Activity size={20} aria-hidden="true" /></span><div className="conditions-page__title"><span>DOCUMENTED CONDITION</span><h3>{condition.name}</h3></div><span className={`conditions-page__status${condition.status ? ` is-${condition.status}` : " is-unrecorded"}`}>{status}</span></div>
              {(condition.category || condition.severity || diagnosedAt || recordedAt) && <dl className="conditions-page__details">
                {condition.category && <div><dt>Category</dt><dd>{categoryLabels[condition.category] || "Other"}</dd></div>}
                {condition.severity && <div><dt>Severity</dt><dd>{formatLabel(condition.severity)}</dd></div>}
                {diagnosedAt && <div><dt>Diagnosed</dt><dd><CalendarDays size={14} aria-hidden="true" />{diagnosedAt}</dd></div>}
                {recordedAt && <div><dt>Recorded</dt><dd>{recordedAt}</dd></div>}
              </dl>}
              {condition.description && <div className="conditions-page__description"><strong>Description</strong><p>{condition.description}</p></div>}
              {condition.notes && <div className="conditions-page__notes"><strong>Additional information</strong><p>{condition.notes}</p></div>}
            </article>;
          })}
        </div>}
      </div>
    </section>
  </main>;
}
