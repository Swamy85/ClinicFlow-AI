import { useEffect, useState } from "react";
import {
  BadgeCheck,
  CalendarDays,
  CheckCircle2,
  Mail,
  Pencil,
  RefreshCw,
  ShieldCheck,
  UserRound,
  X,
} from "lucide-react";

import useAuth from "../../hooks/useAuth";
import { getStaffProfile, updateStaffProfile } from "../../services/staffService";
import { formatStaffDateTime } from "../../utils/staff";

const STATUS_LABELS = {
  active: "Active",
  inactive: "Inactive",
  suspended: "Suspended",
  pending_verification: "Pending verification",
};

const normalizeName = (value) => value.trim().replace(/\s+/g, " ");

function StaffProfilePage() {
  const { updateUserProfile } = useAuth();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [isEditing, setIsEditing] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let isCurrent = true;

    getStaffProfile()
      .then((result) => {
        if (!isCurrent) return;
        setProfile(result);
        setNameDraft(result?.fullName || "");
      })
      .catch(() => {
        if (isCurrent) setLoadError(true);
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [retryKey]);

  const retryProfile = () => {
    setLoading(true);
    setLoadError(false);
    setRetryKey((value) => value + 1);
  };

  const startEditing = () => {
    setNameDraft(profile?.fullName || "");
    setFieldError("");
    setSaveError("");
    setSuccessMessage("");
    setIsEditing(true);
  };

  const cancelEditing = () => {
    setIsEditing(false);
    setNameDraft(profile?.fullName || "");
    setFieldError("");
    setSaveError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFieldError("");
    setSaveError("");
    setSuccessMessage("");

    const fullName = normalizeName(nameDraft);
    if (fullName.length < 2) {
      setFieldError("Enter your full name (at least 2 characters).");
      return;
    }
    if (fullName.length > 100) {
      setFieldError("Your name cannot exceed 100 characters.");
      return;
    }

    setIsSaving(true);
    try {
      const updated = await updateStaffProfile({ fullName });
      setProfile(updated);
      setNameDraft(updated.fullName);
      setIsEditing(false);
      setSuccessMessage("Your profile name was updated.");
      updateUserProfile({ fullName: updated.fullName });
    } catch (error) {
      setSaveError(
        error.response?.data?.message ||
          "We couldn’t save your profile. Please try again."
      );
    } finally {
      setIsSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="staff-page">
        <section className="staff-panel staff-state" role="status">
          <span className="staff-spinner" aria-hidden="true" />
          <p>Loading your profile…</p>
        </section>
      </div>
    );
  }

  if (loadError || !profile) {
    return (
      <div className="staff-page">
        <section className="staff-panel staff-state staff-state--error" role="alert">
          <strong>We couldn’t load your profile</strong>
          <p>Please check your connection and try again.</p>
          <button
            type="button"
            className="staff-button staff-button--secondary"
            onClick={retryProfile}
          >
            <RefreshCw size={14} aria-hidden="true" />
            Try again
          </button>
        </section>
      </div>
    );
  }

  const initial = profile.fullName?.trim().charAt(0).toUpperCase() || "S";
  const statusLabel = STATUS_LABELS[profile.status] || profile.status || "Unknown";

  return (
    <div className="staff-page">
      <header className="staff-page__intro">
        <div>
          <p className="staff-page__eyebrow">Staff profile</p>
          <h2 className="staff-page__title">My profile</h2>
          <p className="staff-page__subtitle">
            Review your staff account details and keep your display name up to
            date.
          </p>
        </div>
      </header>

      {successMessage && (
        <p className="staff-alert staff-alert--success" role="status">
          {successMessage}
        </p>
      )}

      <section className="staff-panel">
        <div className="staff-profile-header">
          <span className="staff-profile-avatar">
            {profile.profilePhotoUrl ? (
              <img src={profile.profilePhotoUrl} alt="" />
            ) : (
              initial
            )}
          </span>
          <div className="staff-profile-heading">
            <h2>{profile.fullName}</h2>
            <p>
              {profile.designationLabel}
              {profile.department ? ` · ${profile.department}` : ""}
            </p>
            <p>
              <span className="staff-badge staff-badge--completed">
                <BadgeCheck size={12} aria-hidden="true" />
                {statusLabel}
              </span>
            </p>
          </div>
          {!isEditing && (
            <button
              type="button"
              className="staff-button staff-button--secondary"
              onClick={startEditing}
              style={{ marginLeft: "auto" }}
            >
              <Pencil size={14} aria-hidden="true" />
              Edit name
            </button>
          )}
        </div>
      </section>

      <div className="staff-grid staff-grid--halves">
        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Display name</h3>
              <p className="staff-panel__subtitle">
                This is the name shown across your shared staff workspace.
              </p>
            </div>
          </div>

          {isEditing ? (
            <form className="staff-form" onSubmit={handleSubmit} noValidate>
              <label className="staff-label" htmlFor="staff-full-name">
                Full name
                <input
                  id="staff-full-name"
                  className="staff-input"
                  type="text"
                  value={nameDraft}
                  maxLength={100}
                  autoComplete="name"
                  onChange={(event) => setNameDraft(event.target.value)}
                  disabled={isSaving}
                  aria-invalid={Boolean(fieldError)}
                  aria-describedby={fieldError ? "staff-name-error" : undefined}
                />
              </label>
              {fieldError && (
                <p className="staff-alert staff-alert--error" id="staff-name-error" role="alert">
                  {fieldError}
                </p>
              )}
              {saveError && (
                <p className="staff-alert staff-alert--error" role="alert">
                  {saveError}
                </p>
              )}
              <div className="staff-form__row">
                <button
                  type="submit"
                  className="staff-button staff-button--primary"
                  disabled={isSaving}
                >
                  <CheckCircle2 size={14} aria-hidden="true" />
                  {isSaving ? "Saving…" : "Save changes"}
                </button>
                <button
                  type="button"
                  className="staff-button staff-button--secondary"
                  onClick={cancelEditing}
                  disabled={isSaving}
                >
                  <X size={14} aria-hidden="true" />
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <div className="staff-field">
              <span className="staff-field__label">Full name</span>
              <span className="staff-field__value">{profile.fullName}</span>
            </div>
          )}

          <p className="staff-help" style={{ marginTop: 14 }}>
            Your email address, designation, role, and account status are
            managed by clinic administrators and cannot be changed here.
          </p>
        </section>

        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Account information</h3>
              <p className="staff-panel__subtitle">
                Read-only details about your staff account.
              </p>
            </div>
          </div>

          <div className="staff-profile-grid">
            <div className="staff-field">
              <span className="staff-field__label">
                <Mail size={10} aria-hidden="true" /> Email
              </span>
              <span className="staff-field__value">{profile.email}</span>
            </div>
            <div className="staff-field">
              <span className="staff-field__label">
                <UserRound size={10} aria-hidden="true" /> Designation
              </span>
              <span className="staff-field__value">
                {profile.designationLabel}
              </span>
            </div>
            <div className="staff-field">
              <span className="staff-field__label">Department</span>
              <span className="staff-field__value">
                {profile.department || "Not assigned"}
              </span>
            </div>
            <div className="staff-field">
              <span className="staff-field__label">
                <ShieldCheck size={10} aria-hidden="true" /> Account status
              </span>
              <span className="staff-field__value">{statusLabel}</span>
            </div>
            <div className="staff-field">
              <span className="staff-field__label">
                <CalendarDays size={10} aria-hidden="true" /> Member since
              </span>
              <span className="staff-field__value">
                {formatStaffDateTime(profile.memberSince)}
              </span>
            </div>
            <div className="staff-field">
              <span className="staff-field__label">Last login</span>
              <span className="staff-field__value">
                {formatStaffDateTime(profile.lastLoginAt)}
              </span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

export default StaffProfilePage;
