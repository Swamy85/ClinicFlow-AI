import { useEffect, useState } from "react";
import {
  CalendarDays,
  ChevronRight,
  Clock3,
  LayoutDashboard,
  Menu,
  Pill,
  Stethoscope,
  UsersRound,
  X,
} from "lucide-react";
import { NavLink, Link, Outlet, useLocation } from "react-router-dom";

import useAuth from "../hooks/useAuth";
import "./DoctorLayout.css";

const navigationItems = [
  { label: "Dashboard", Icon: LayoutDashboard, path: "/doctor/dashboard", hash: "" },
  { label: "Appointments", Icon: CalendarDays, path: "/doctor/appointments", hash: "" },
  { label: "My Schedule", Icon: Clock3, path: "/doctor/schedule", hash: "" },
  { label: "Patients", Icon: UsersRound, path: "/doctor/patients", hash: "" },
  { label: "Prescriptions", Icon: Pill, path: "/doctor/prescriptions", hash: "" },
];

const resolvePageTitle = (pathname) => {
  if (pathname.startsWith("/doctor/profile")) return "My Profile";
  if (pathname.startsWith("/doctor/schedule")) return "My Schedule";
  if (pathname.startsWith("/doctor/patients/")) return "Patient Details";
  if (pathname.startsWith("/doctor/patients")) return "Patients";
  if (pathname.startsWith("/doctor/prescriptions/")) return "Prescription Details";
  if (pathname.startsWith("/doctor/prescriptions")) return "Prescriptions";
  if (pathname.includes("/consultation/prescriptions")) return "Prescriptions";
  if (pathname.includes("/consultation")) return "Patient Consultation";
  if (pathname.startsWith("/doctor/appointments/")) return "Appointment Details";
  if (pathname.startsWith("/doctor/appointments")) return "Appointments";
  return "Dashboard";
};

function DoctorLayout() {
  const { user } = useAuth();
  const location = useLocation();
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);
  const firstName = user?.fullName?.trim().split(/\s+/)[0] || "Doctor";
  const pageTitle = resolvePageTitle(location.pathname);

  useEffect(() => {
    if (!mobileNavigationOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setMobileNavigationOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [mobileNavigationOpen]);

  return (
    <div className="doctor-portal">
      {mobileNavigationOpen && (
        <button
          className="doctor-portal__scrim"
          type="button"
          aria-label="Close navigation"
          onClick={() => setMobileNavigationOpen(false)}
        />
      )}

      <aside className={`doctor-portal__sidebar${mobileNavigationOpen ? " is-open" : ""}`}>
        <NavLink className="doctor-portal__brand" to="/doctor/dashboard" aria-label="ClinicFlow Doctor Portal home" onClick={() => setMobileNavigationOpen(false)}>
          <span className="doctor-portal__brand-mark"><Stethoscope size={20} aria-hidden="true" /></span>
          <span><strong>ClinicFlow</strong><small>Doctor Portal</small></span>
        </NavLink>

        <p className="doctor-portal__section-label">WORKSPACE</p>
        <nav id="doctor-portal-navigation" className="doctor-portal__navigation" aria-label="Doctor portal navigation">
          {navigationItems.map(({ label, Icon, path, hash }) => (
            <NavLink
              key={label}
              to={path}
              end
              onClick={() => setMobileNavigationOpen(false)}
              className={({ isActive }) => {
                const sectionActive =
                  (path === "/doctor/appointments" &&
                    location.pathname.startsWith("/doctor/appointments")) ||
                  (path === "/doctor/patients" &&
                    location.pathname.startsWith("/doctor/patients")) ||
                  (path === "/doctor/prescriptions" &&
                    location.pathname.startsWith("/doctor/prescriptions"));
                return `doctor-portal__nav-item${
                  (isActive && location.hash === hash) || sectionActive ? " is-active" : ""
                }`;
              }}
            >
              <Icon size={18} aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="doctor-portal__sidebar-note">
          <span className="doctor-portal__sidebar-note-icon"><Stethoscope size={18} aria-hidden="true" /></span>
          <strong>Your clinical workspace</strong>
          <p>Keep your professional details, availability, and consultation fees up to date.</p>
        </div>
      </aside>

      <div className="doctor-portal__main">
        <header className="doctor-portal__topbar">
          <button
            className="doctor-portal__menu-button"
            type="button"
            aria-label={mobileNavigationOpen ? "Close navigation" : "Open navigation"}
            aria-expanded={mobileNavigationOpen}
            aria-controls="doctor-portal-navigation"
            onClick={() => setMobileNavigationOpen((open) => !open)}
          >
            {mobileNavigationOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <div className="doctor-portal__page-heading">
            <span>DOCTOR PORTAL</span>
            <h1>{pageTitle}</h1>
          </div>

          <Link
            className="doctor-portal__account"
            to="/doctor/profile"
            aria-label="Open doctor profile"
            title="Open doctor profile"
          >
            <span className="doctor-portal__avatar">
              {user?.profilePhotoUrl ? (
                <img src={user.profilePhotoUrl} alt="" />
              ) : (
                firstName.charAt(0).toUpperCase()
              )}
            </span>
            <span className="doctor-portal__account-copy">
              <strong>{user?.fullName || "Doctor"}</strong>
              <small>Doctor</small>
            </span>
            <ChevronRight
              className="doctor-portal__account-chevron"
              size={16}
              aria-hidden="true"
            />
          </Link>
        </header>

        <div className="doctor-portal__content"><Outlet /></div>
      </div>
    </div>
  );
}

export default DoctorLayout;
