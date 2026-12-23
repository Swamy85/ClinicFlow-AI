import { useParams } from "react-router-dom";
import PatientPortalHeaderActions from "../../components/notifications/PatientPortalHeaderActions";
import DoctorProfilePage from "../public/DoctorProfilePage";
import DoctorsPage from "../public/DoctorsPage";
import { PatientPortalSidebar } from "./PatientAppointmentsPage";
import "./PatientDoctorsPage.css";

export default function PatientDoctorsPage() {
  const { doctorId } = useParams();
  const heading = doctorId ? "Doctor profile" : "Find a doctor";

  return <main className="patient-dashboard patient-doctors-shell">
    <PatientPortalSidebar active="Doctors" />
    <section className="patient-dashboard__main">
      <header className="patient-dashboard__topbar">
        <div><span className="patient-dashboard__portal-label">PATIENT PORTAL</span><h1>{heading}</h1></div>
        <PatientPortalHeaderActions />
      </header>
      <div className="patient-dashboard__content patient-doctors-content">
        {doctorId ? <DoctorProfilePage /> : <DoctorsPage patientMode />}
      </div>
    </section>
  </main>;
}
