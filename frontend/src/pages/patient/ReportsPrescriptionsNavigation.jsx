import { NavLink } from "react-router-dom";
import { FileText, FlaskConical, Pill, ScanLine } from "lucide-react";
import "./MedicalRecordsNavigation.css";

const sections = [
  { label: "Lab Reports", path: "/patient/reports/lab-reports", Icon: FlaskConical },
  { label: "Diagnostic Reports", path: "/patient/reports/diagnostic-reports", Icon: ScanLine },
  { label: "Prescriptions", path: "/patient/reports/prescriptions", Icon: Pill },
  { label: "Downloadable Documents", path: "/patient/reports/documents", Icon: FileText },
];

export default function ReportsPrescriptionsNavigation() {
  return <nav className="medical-records-navigation" aria-label="Reports and prescriptions sections">
    {sections.map(({ label, path, Icon }) => <NavLink key={path} to={path} className={({ isActive }) => `medical-records-navigation__item${isActive ? " is-active" : ""}`}>
      <Icon size={17} aria-hidden="true" /><span>{label}</span>
    </NavLink>)}
  </nav>;
}
