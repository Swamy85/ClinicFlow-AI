import { Link } from "react-router-dom";

import useAuth from "../../hooks/useAuth";
import NotificationBell from "./NotificationBell";
import "../../pages/patient/PatientDashboard.css";

function PatientPortalHeaderActions({ profileHref = "/patient/profile" }) {
  const { user } = useAuth();
  const firstName = user?.fullName?.trim().split(/\s+/)[0] || "Patient";
  const profileLabel = profileHref === "/patient/dashboard" ? "Return to dashboard" : "View your profile";

  return (
    <div className="patient-dashboard__topbar-actions">
      <NotificationBell />
      <Link to={profileHref} className="patient-dashboard__profile" aria-label={`${profileLabel} for ${user?.fullName || "Patient"}`} title={profileLabel}>
        <div className="patient-dashboard__avatar">
          {user?.profilePhotoUrl ? <img src={user.profilePhotoUrl} alt="" /> : firstName.charAt(0).toUpperCase()}
        </div>
        <div className="patient-dashboard__profile-info">
          <strong>{user?.fullName || "Patient"}</strong>
          <span>Patient</span>
        </div>
      </Link>
    </div>
  );
}

export default PatientPortalHeaderActions;
