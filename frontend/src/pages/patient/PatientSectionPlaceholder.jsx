import { Bot, ClipboardList, CreditCard, Pill } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import PatientPortalHeaderActions from "../../components/notifications/PatientPortalHeaderActions";
import { PatientPortalSidebar } from "./PatientAppointmentsPage";
import "./PatientDashboard.css";

const sections = {
  "medical-records": { title: "Medical Records", icon: ClipboardList },
  prescriptions: { title: "Prescriptions", icon: Pill },
  billing: { title: "Billing", icon: CreditCard },
  "ai-assistant": { title: "Patient AI Assistant", icon: Bot },
};

export default function PatientSectionPlaceholder() {
  const { section } = useParams();
  const page = sections[section] || sections["medical-records"];
  const Icon = page.icon;
  return <main className="patient-dashboard">
    <PatientPortalSidebar active={page.title} />
    <section className="patient-dashboard__main">
      <header className="patient-dashboard__topbar"><div><span className="patient-dashboard__portal-label">PATIENT PORTAL</span><h1>{page.title}</h1></div><PatientPortalHeaderActions /></header>
      <div className="patient-dashboard__content"><section className="patient-dashboard__upcoming-list patient-section-placeholder"><div className="patient-dashboard__upcoming-list-heading"><div><span className="patient-dashboard__card-eyebrow">PATIENT PORTAL</span><h2>{page.title}</h2></div><Icon size={22} aria-hidden="true" /></div><p>{section === "ai-assistant" ? "The Patient AI Assistant is not connected yet. This space will be available when the assistant feature is implemented." : `This section is ready for your ${page.title.toLowerCase()} workspace. Its records and tools will appear here when that feature is added.`}</p><div><Link to="/patient/dashboard">Go to Overview</Link><Link to="/patient/appointments">Open Appointments</Link></div></section></div>
    </section>
  </main>;
}
