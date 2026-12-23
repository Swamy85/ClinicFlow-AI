import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Pencil,
  UserRound,
  X,
} from "lucide-react";

import { updateDoctorProfile } from "../../../services/doctorProfileService";
import {
  getSaveErrorMessage,
  normalizeText,
} from "./profileUtils";

const toDraft = (profile) => ({
  fullName: profile.fullName || "",
  designation: profile.professional?.designation || "",
  department: profile.professional?.department || "",
  biography: profile.professional?.biography || "",
});

const validate = (draft) => {
  const errors = {};
  const fullName = normalizeText(draft.fullName);
  const designation = normalizeText(draft.designation);
  const department = normalizeText(draft.department);
  const biography = normalizeText(draft.biography);

  if (fullName.length < 2) {
    errors.fullName = "Full name must contain at least 2 characters.";
  } else if (fullName.length > 100) {
    errors.fullName = "Full name must be 100 characters or fewer.";
  }

  if (designation.length > 120) {
    errors.designation = "Designation must be 120 characters or fewer.";
  }

  if (department.length > 120) {
    errors.department = "Department must be 120 characters or fewer.";
  }

  if (biography.length > 2000) {
    errors.biography = "Biography must be 2,000 characters or fewer.";
  }

  return { errors, values: { fullName, designation, department, biography } };
};

function ProfessionalDetailsSection({ profile, onSaved, onDirtyChange }) {
  const baseline = useMemo(() => toDraft(profile), [profile]);
  const [draft, setDraft] = useState(baseline);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [saveError, setSaveError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const isDirty =
    isEditing && JSON.stringify(draft) !== JSON.stringify(baseline);

  useEffect(() => {
    onDirtyChange("professional", isDirty);
  }, [isDirty, onDirtyChange]);

  const beginEditing = () => {
    setDraft(baseline);
    setFieldErrors({});
    setSaveError("");
    setSuccessMessage("");
    setIsEditing(true);
  };

  const cancelEditing = () => {
    setDraft(baseline);
    setFieldErrors({});
    setSaveError("");
    setIsEditing(false);
  };

  const handleChange = (event) => {
    const { name, value } = event.target;
    setDraft((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: "" }));
    setSaveError("");
    setSuccessMessage("");
  };

  const handleSave = async (event) => {
    event.preventDefault();

    const validation = validate(draft);
    setFieldErrors(validation.errors);
    setSaveError("");
    setSuccessMessage("");
    if (Object.keys(validation.errors).length > 0) return;

    setIsSaving(true);
    try {
      const data = await updateDoctorProfile({
        fullName: validation.values.fullName,
        professional: {
          designation: validation.values.designation,
          department: validation.values.department,
          biography: validation.values.biography,
        },
      });

      onSaved(data.profile);
      setIsEditing(false);
      setSuccessMessage("Professional details saved.");
    } catch (error) {
      setSaveError(getSaveErrorMessage(error));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="doctor-profile__card" aria-labelledby="doctor-professional-title">
      <div className="doctor-profile__card-heading">
        <span className="doctor-profile__icon" aria-hidden="true"><UserRound size={20} /></span>
        <div>
          <h2 id="doctor-professional-title">Professional details</h2>
          <p>The name, role, and introduction patients see on your profile.</p>
        </div>
        {!isEditing && (
          <button type="button" className="doctor-profile__button doctor-profile__button--secondary" onClick={beginEditing}>
            <Pencil size={15} aria-hidden="true" />Edit
          </button>
        )}
      </div>

      {successMessage && (
        <p className="doctor-profile__success" role="status">
          <CheckCircle2 size={16} aria-hidden="true" />{successMessage}
        </p>
      )}

      {isEditing ? (
        <form className="doctor-profile__form" onSubmit={handleSave} noValidate>
          <div className="doctor-profile__form-grid">
            <div className="doctor-profile__field">
              <label htmlFor="doctor-profile-full-name">Full name</label>
              <input
                id="doctor-profile-full-name"
                name="fullName"
                type="text"
                autoComplete="name"
                maxLength={100}
                value={draft.fullName}
                onChange={handleChange}
                disabled={isSaving}
                aria-invalid={Boolean(fieldErrors.fullName)}
                aria-describedby={fieldErrors.fullName ? "doctor-profile-full-name-error" : undefined}
              />
              {fieldErrors.fullName && <span className="doctor-profile__field-error" id="doctor-profile-full-name-error">{fieldErrors.fullName}</span>}
            </div>

            <div className="doctor-profile__field">
              <label htmlFor="doctor-profile-designation">Designation</label>
              <input
                id="doctor-profile-designation"
                name="designation"
                type="text"
                maxLength={120}
                placeholder="For example, Senior Consultant"
                value={draft.designation}
                onChange={handleChange}
                disabled={isSaving}
                aria-invalid={Boolean(fieldErrors.designation)}
                aria-describedby={fieldErrors.designation ? "doctor-profile-designation-error" : undefined}
              />
              {fieldErrors.designation && <span className="doctor-profile__field-error" id="doctor-profile-designation-error">{fieldErrors.designation}</span>}
            </div>

            <div className="doctor-profile__field doctor-profile__field--wide">
              <label htmlFor="doctor-profile-department">Department</label>
              <input
                id="doctor-profile-department"
                name="department"
                type="text"
                maxLength={120}
                placeholder="For example, Cardiology"
                value={draft.department}
                onChange={handleChange}
                disabled={isSaving}
                aria-invalid={Boolean(fieldErrors.department)}
                aria-describedby={fieldErrors.department ? "doctor-profile-department-error" : undefined}
              />
              {fieldErrors.department && <span className="doctor-profile__field-error" id="doctor-profile-department-error">{fieldErrors.department}</span>}
            </div>

            <div className="doctor-profile__field doctor-profile__field--wide">
              <label htmlFor="doctor-profile-biography">Professional biography</label>
              <textarea
                id="doctor-profile-biography"
                name="biography"
                rows={4}
                maxLength={2000}
                placeholder="Describe your clinical focus, approach, and experience."
                value={draft.biography}
                onChange={handleChange}
                disabled={isSaving}
                aria-invalid={Boolean(fieldErrors.biography)}
                aria-describedby="doctor-profile-biography-help"
              />
              <small id="doctor-profile-biography-help">{draft.biography.length} / 2,000 characters</small>
              {fieldErrors.biography && <span className="doctor-profile__field-error">{fieldErrors.biography}</span>}
            </div>
          </div>

          {saveError && <p className="doctor-profile__error" role="alert">{saveError}</p>}

          <div className="doctor-profile__form-actions">
            <button type="submit" className="doctor-profile__button doctor-profile__button--primary" disabled={isSaving}>
              {isSaving ? "Saving…" : "Save details"}
            </button>
            <button type="button" className="doctor-profile__button doctor-profile__button--secondary" onClick={cancelEditing} disabled={isSaving}>
              <X size={15} aria-hidden="true" />Cancel
            </button>
          </div>
        </form>
      ) : (
        <dl className="doctor-profile__facts">
          <div>
            <dt>Full name</dt>
            <dd>{profile.fullName || "Not added"}</dd>
          </div>
          <div>
            <dt>Designation</dt>
            <dd>{profile.professional?.designation || "Not added"}</dd>
          </div>
          <div>
            <dt>Department</dt>
            <dd>{profile.professional?.department || "Not added"}</dd>
          </div>
          <div className="doctor-profile__fact--wide">
            <dt>Biography</dt>
            <dd>{profile.professional?.biography || "No biography added yet."}</dd>
          </div>
        </dl>
      )}
    </section>
  );
}

export default ProfessionalDetailsSection;
