import { useEffect, useState } from "react";
import { Activity, ArrowUpRight, CalendarDays, CalendarPlus, ClipboardList, CreditCard, FileText, LayoutDashboard, Menu, Stethoscope, X } from "lucide-react";
import { Link } from "react-router-dom";
import api from "../../services/api";
import PatientPortalHeaderActions from "../../components/notifications/PatientPortalHeaderActions";
import RescheduleAppointment from "./RescheduleAppointment";
import CancelAppointment from "./CancelAppointment";
import AppointmentHistory from "./AppointmentHistory";
import "./PatientDashboard.css";

const dateText = (value, options) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : new Intl.DateTimeFormat(undefined, options).format(date);
};

const navigation = [
  ["Overview", LayoutDashboard, "/patient/dashboard"],
  ["Appointments", CalendarDays, "/patient/appointments"],
  ["Doctors", Stethoscope, "/patient/doctors"],
  ["Medical Records", ClipboardList, "/patient/medical-records/allergies"],
  ["Reports & Prescriptions", FileText, "/patient/reports/lab-reports"],
  ["Billing", CreditCard, "/patient/billing/invoices"],
];

export function PatientPortalSidebar({ active = "Appointments", className = "" }) {
  const [menuOpen, setMenuOpen] = useState(false);

  return <aside className={`patient-dashboard__sidebar ${className}${menuOpen ? " is-menu-open" : ""}`.trim()}>
    <div className="patient-dashboard__sidebar-bar">
      <Link to="/" className="patient-dashboard__brand"><span className="patient-dashboard__brand-icon"><Activity size={23} /></span><span><strong>ClinicFlow</strong><small>Patient Portal</small></span></Link>
      <button
        type="button"
        className="patient-dashboard__menu-toggle"
        aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
        aria-expanded={menuOpen}
        aria-controls="patient-portal-navigation"
        onClick={() => setMenuOpen((open) => !open)}
      >
        {menuOpen ? <X size={20} /> : <Menu size={20} />}
      </button>
    </div>
    <div className="patient-dashboard__nav-heading">WORKSPACE</div>
    <nav id="patient-portal-navigation" className="patient-dashboard__nav" aria-label="Patient navigation">
      {navigation.map(([label, Icon, href]) => <Link key={label} to={href} onClick={() => setMenuOpen(false)} className={`patient-dashboard__nav-item is-navigable ${label === active ? "is-active" : ""}`} aria-current={label === active ? "page" : undefined}><Icon size={19} /><span>{label}</span></Link>)}
    </nav>
    <div className="patient-dashboard__sidebar-bottom"><div className="patient-dashboard__help-card"><div className="patient-dashboard__help-icon"><Stethoscope size={20} /></div><strong>Patient AI Assistant</strong><p>Get help with questions about using your patient portal.</p><Link to="/patient/ai-assistant">Open assistant <ArrowUpRight size={15} /></Link></div></div>
  </aside>;
}

export default function PatientAppointmentsPage() {
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [openAction, setOpenAction] = useState({ id: null, type: null });

  useEffect(() => {
    const controller = new AbortController();
    api.get("/appointments/upcoming", { signal: controller.signal })
      .then((response) => {
        const result = response.data?.data?.appointments;
        if (!Array.isArray(result)) throw new Error("Invalid appointments response");
        setAppointments(result);
      })
      .catch((requestError) => {
        if (controller.signal.aborted) return;
        console.error("Unable to load appointments", { status: requestError.response?.status, code: requestError.code });
        setError("We couldn't load your upcoming appointments. Please try again.");
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [refreshKey]);

  const refresh = () => {
    setLoading(true);
    setError("");
    setRefreshKey((key) => key + 1);
  };
  const onRescheduled = () => { setOpenAction({ id: null, type: null }); refresh(); };
  const onCancelled = () => { setOpenAction({ id: null, type: null }); refresh(); };

  return <main className="patient-dashboard">
    <PatientPortalSidebar />
    <section className="patient-dashboard__main">
      <header className="patient-dashboard__topbar"><div><span className="patient-dashboard__portal-label">PATIENT PORTAL</span><h1>Appointments</h1></div><PatientPortalHeaderActions /></header>
      <div className="patient-dashboard__content patient-appointments-page">
        <section className="patient-dashboard__welcome patient-appointments-page__welcome"><div><span className="patient-dashboard__eyebrow">YOUR VISITS</span><h2>Manage your appointments</h2><p>View upcoming visits, reschedule or cancel eligible appointments, and review your appointment history.</p><Link to="/patient/doctors" className="patient-dashboard__welcome-cta"><CalendarPlus size={17} /> Book an appointment <ArrowUpRight size={16} /></Link></div><div className="patient-dashboard__welcome-icon"><CalendarDays size={46} /></div></section>

        <section className="patient-dashboard__upcoming-list" id="patient-appointments-upcoming" aria-labelledby="patient-appointments-upcoming-title">
          <div className="patient-dashboard__upcoming-list-heading"><div><span className="patient-dashboard__card-eyebrow">YOUR SCHEDULE</span><h2 id="patient-appointments-upcoming-title">Upcoming appointments</h2></div><CalendarDays size={21} aria-hidden="true" /></div>
          {loading && <div className="patient-dashboard__history-state" role="status"><span className="patient-dashboard__loader" />Loading upcoming appointments…</div>}
          {!loading && error && <div className="patient-dashboard__history-state is-error" role="alert">{error}<button type="button" onClick={refresh}>Try again</button></div>}
          {!loading && !error && appointments.length === 0 && <div className="patient-dashboard__history-state"><span>No upcoming appointments yet.</span><Link to="/patient/doctors" className="patient-dashboard__details-link">Find a doctor and book a visit</Link></div>}
          {!loading && !error && appointments.map((appointment) => {
            const canManage = new Date(appointment.scheduledAt) > new Date() && ["pending", "confirmed"].includes(appointment.status);
            return <article className="patient-dashboard__upcoming-item" key={appointment.id}>
              <div className="patient-dashboard__upcoming-item-main"><strong>{appointment.doctor?.name ? `Dr. ${appointment.doctor.name}` : "Doctor details unavailable"}</strong><span>{dateText(appointment.scheduledAt, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} at {dateText(appointment.scheduledAt, { hour: "numeric", minute: "2-digit" })}</span><small>{appointment.type === "video" ? "Video consultation" : "In-person consultation"} · {appointment.durationMinutes} minutes · {appointment.status}</small><Link className="patient-dashboard__details-link" to={`/patient/appointments/${encodeURIComponent(appointment.id)}`} state={{ from: "upcoming" }}>View appointment details</Link></div>
              {canManage && <div className="patient-dashboard__appointment-actions"><button type="button" className="patient-dashboard__reschedule-trigger" onClick={() => setOpenAction({ id: appointment.id, type: openAction.id === appointment.id && openAction.type === "reschedule" ? null : "reschedule" })} aria-expanded={openAction.id === appointment.id && openAction.type === "reschedule"}>{openAction.id === appointment.id && openAction.type === "reschedule" ? "Close" : "Reschedule"}</button><button type="button" className="patient-dashboard__cancel-trigger" onClick={() => setOpenAction({ id: appointment.id, type: openAction.id === appointment.id && openAction.type === "cancel" ? null : "cancel" })} aria-expanded={openAction.id === appointment.id && openAction.type === "cancel"}>{openAction.id === appointment.id && openAction.type === "cancel" ? "Close" : "Cancel appointment"}</button></div>}
              {openAction.id === appointment.id && openAction.type === "reschedule" && <RescheduleAppointment appointment={appointment} onClose={() => setOpenAction({ id: null, type: null })} onRescheduled={onRescheduled} />}
              {openAction.id === appointment.id && openAction.type === "cancel" && <CancelAppointment appointment={appointment} onClose={() => setOpenAction({ id: null, type: null })} onCancelled={onCancelled} />}
            </article>;
          })}
        </section>
        <div id="patient-appointments-history"><AppointmentHistory refreshKey={refreshKey} /></div>
      </div>
    </section>
  </main>;
}
