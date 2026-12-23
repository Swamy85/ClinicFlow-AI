import { NavLink } from "react-router-dom";
import { Activity, CalendarDays, FileText, HeartPulse } from "lucide-react";
import "./MedicalRecordsNavigation.css";

const sections = [
  { label: "Allergies", path: "/patient/medical-records/allergies", Icon: HeartPulse },
  { label: "Existing Conditions", path: "/patient/medical-records/conditions", Icon: Activity },
  { label: "Visit History", path: "/patient/medical-records/visits", Icon: CalendarDays },
  { label: "Clinical Notes", path: "/patient/medical-records/clinical-notes", Icon: FileText },
];

export default function MedicalRecordsNavigation() {
  return <nav className="medical-records-navigation" aria-label="Medical records sections">
    {sections.map(({ label, path, Icon }) => <NavLink key={path} to={path} className={({ isActive }) => `medical-records-navigation__item${isActive ? " is-active" : ""}`}>
      <Icon size={17} aria-hidden="true" /><span>{label}</span>
    </NavLink>)}
  </nav>;
}
