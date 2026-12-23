import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  LogOut,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { useNavigate } from "react-router-dom";

import useAuth from "../../../hooks/useAuth";
import {
  getDoctorAvailability,
  getDoctorProfile,
} from "../../../services/doctorProfileService";
import AvailabilityStatusSection from "./AvailabilityStatusSection";
import ConsultationFeesSection from "./ConsultationFeesSection";
import ExperienceSection from "./ExperienceSection";
import ProfessionalDetailsSection from "./ProfessionalDetailsSection";
import QualificationsSection from "./QualificationsSection";
import SpecialtiesSection from "./SpecialtiesSection";
import "./DoctorProfilePage.css";

const SECTION_LABELS = {
  professional: "professional details",
  qualifications: "qualifications",
  specialties: "specialties",
  experience: "experience",
  fees: "consultation fees",
  availability: "availability status",
};

function DoctorProfilePage() {
  const { updateUserProfile, logout } = useAuth();
  const navigate = useNavigate();
  const [profileData, setProfileData] = useState(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState(false);
  const [profileRetry, setProfileRetry] = useState(0);
  const [availabilityData, setAvailabilityData] = useState(null);
  const [availabilityLoading, setAvailabilityLoading] = useState(true);
  const [availabilityError, setAvailabilityError] = useState(false);
  const [availabilityRetry, setAvailabilityRetry] = useState(0);
  const [dirtySections, setDirtySections] = useState({});
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  useEffect(() => {
    let isCurrentRequest = true;

    getDoctorProfile()
      .then((data) => {
        if (!isCurrentRequest) return;
        if (!data?.profile) throw new Error("Invalid doctor profile response");
        setProfileData(data);
      })
      .catch(() => {
        if (isCurrentRequest) setProfileError(true);
      })
      .finally(() => {
        if (isCurrentRequest) setProfileLoading(false);
      });

    return () => {
      isCurrentRequest = false;
    };
  }, [profileRetry]);

  useEffect(() => {
    let isCurrentRequest = true;

    getDoctorAvailability()
      .then((data) => {
        if (!isCurrentRequest) return;
        setAvailabilityData(data || null);
      })
      .catch(() => {
        if (isCurrentRequest) setAvailabilityError(true);
      })
      .finally(() => {
        if (isCurrentRequest) setAvailabilityLoading(false);
      });

    return () => {
      isCurrentRequest = false;
    };
  }, [availabilityRetry]);

  const handleDirtyChange = useCallback((section, dirty) => {
    setDirtySections((current) =>
      current[section] === dirty ? current : { ...current, [section]: dirty }
    );
  }, []);

  const handleProfileSaved = useCallback(
    (savedProfile) => {
      setProfileData((current) =>
        current ? { ...current, profile: savedProfile } : current
      );
      updateUserProfile({ fullName: savedProfile.fullName });
    },
    [updateUserProfile]
  );

  const handleAvailabilitySaved = useCallback((data) => {
    setAvailabilityData(data || null);
  }, []);

  const retryProfile = () => {
    setProfileLoading(true);
    setProfileError(false);
    setProfileRetry((value) => value + 1);
  };

  const retryAvailability = () => {
    setAvailabilityLoading(true);
    setAvailabilityError(false);
    setAvailabilityRetry((value) => value + 1);
  };

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      await logout();
    } catch {
      // AuthContext clears local session state if the request fails.
    }
    navigate("/login", { replace: true });
  };

  const dirtyLabels = useMemo(
    () =>
      Object.entries(dirtySections)
        .filter(([, dirty]) => dirty)
        .map(([section]) => SECTION_LABELS[section] || section),
    [dirtySections]
  );

  const hasUnsavedChanges = dirtyLabels.length > 0;

  useEffect(() => {
    if (!hasUnsavedChanges) return undefined;

    const warnBeforeLeaving = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [hasUnsavedChanges]);

  const profile = profileData?.profile;
  const options = profileData?.options;
  const availability = availabilityData?.availability || null;
  const currentAvailability = availabilityData?.currentAvailability || null;

  return (
    <main className="doctor-profile" aria-labelledby="doctor-profile-title">
      <header className="doctor-profile__intro">
        <div>
          <span className="doctor-profile__eyebrow">DOCTOR PROFILE</span>
          <h2 id="doctor-profile-title">Manage your professional profile</h2>
          <p>
            Keep your professional details, qualifications, specialties, experience,
            fees, and availability up to date.
          </p>
        </div>
        <div className="doctor-profile__intro-actions">
          <span className="doctor-profile__intro-badge">
            <ShieldCheck size={15} aria-hidden="true" />
            Doctor-only settings
          </span>
          <button
            type="button"
            className="doctor-profile__button doctor-profile__button--danger doctor-profile__logout-button"
            onClick={handleLogout}
            disabled={isLoggingOut}
            aria-label={isLoggingOut ? "Signing out" : "Log out"}
            title="Log out"
          >
            <LogOut size={15} aria-hidden="true" />
            {isLoggingOut ? "Signing out…" : "Log out"}
          </button>
        </div>
      </header>

      {hasUnsavedChanges && (
        <div className="doctor-profile__unsaved" role="status">
          <AlertCircle size={17} aria-hidden="true" />
          <span>
            You have unsaved changes in {dirtyLabels.join(", ")}. Save or cancel
            each section before leaving this page.
          </span>
        </div>
      )}

      {profileLoading ? (
        <section className="doctor-profile__card doctor-profile__state-card" role="status">
          <span className="doctor-profile__spinner" aria-hidden="true" />
          <p>Loading your professional profile…</p>
        </section>
      ) : profileError ? (
        <section className="doctor-profile__card doctor-profile__state-card" role="alert">
          <AlertCircle size={22} aria-hidden="true" />
          <h2>We couldn't load your profile</h2>
          <p>Please check your connection and try again.</p>
          <button
            type="button"
            className="doctor-profile__button doctor-profile__button--secondary"
            onClick={retryProfile}
          >
            <RefreshCw size={15} aria-hidden="true" />Try again
          </button>
        </section>
      ) : profile ? (
        <section className="doctor-profile__identity" aria-label="Profile identity">
          <span className="doctor-profile__avatar" aria-hidden="true">
            {(profile.fullName || "D").trim().charAt(0).toUpperCase()}
          </span>
          <div className="doctor-profile__identity-copy">
            <span className="doctor-profile__eyebrow">PROFESSIONAL PROFILE</span>
            <h3>{profile.fullName}</h3>
            <p>
              {[profile.professional?.designation, profile.professional?.department]
                .filter(Boolean)
                .join(" · ") || "Add your designation and department"}
            </p>
          </div>
          <div className="doctor-profile__identity-meta">
            <span>Account email</span>
            <strong>{profile.email}</strong>
            <small>Email changes require a separate verified process.</small>
          </div>
        </section>
      ) : null}

      <div className="doctor-profile__grid">
        {profile && (
          <>
            <div className="doctor-profile__slot">
              <ProfessionalDetailsSection
                profile={profile}
                onSaved={handleProfileSaved}
                onDirtyChange={handleDirtyChange}
              />
            </div>

            <div className="doctor-profile__slot">
              <SpecialtiesSection
                profile={profile}
                options={options}
                onSaved={handleProfileSaved}
                onDirtyChange={handleDirtyChange}
              />
            </div>

            <div className="doctor-profile__slot doctor-profile__slot--full">
              <QualificationsSection
                profile={profile}
                onSaved={handleProfileSaved}
                onDirtyChange={handleDirtyChange}
              />
            </div>

            <div className="doctor-profile__slot doctor-profile__slot--full">
              <ExperienceSection
                profile={profile}
                onSaved={handleProfileSaved}
                onDirtyChange={handleDirtyChange}
              />
            </div>

            <div className="doctor-profile__slot">
              <ConsultationFeesSection
                profile={profile}
                onSaved={handleProfileSaved}
                onDirtyChange={handleDirtyChange}
              />
            </div>
          </>
        )}

        <div className={`doctor-profile__slot${profile ? "" : " doctor-profile__slot--full"}`}>
          <AvailabilityStatusSection
            availability={availability}
            currentAvailability={currentAvailability}
            isLoading={availabilityLoading}
            hasError={availabilityError}
            onRetry={retryAvailability}
            onSaved={handleAvailabilitySaved}
            onDirtyChange={handleDirtyChange}
          />
        </div>
      </div>
    </main>
  );
}

export default DoctorProfilePage;
