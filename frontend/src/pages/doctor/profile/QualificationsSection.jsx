import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  GraduationCap,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";

import { updateDoctorProfile } from "../../../services/doctorProfileService";
import {
  currentYear,
  earliestYear,
  emptyQualification,
  getSaveErrorMessage,
  isYearInRange,
  normalizeText,
  toQualificationDraft,
  toQualificationPayload,
} from "./profileUtils";

const MAX_QUALIFICATIONS = 20;

const toDraft = (qualifications = []) =>
  qualifications.map(toQualificationDraft);

const validate = (items) => {
  const errors = {};

  if (items.length > MAX_QUALIFICATIONS) {
    errors.form = `You can add up to ${MAX_QUALIFICATIONS} qualifications.`;
  }

  const seen = new Map();

  items.forEach((item, index) => {
    const itemErrors = {};
    const degree = normalizeText(item.degree);
    const institution = normalizeText(item.institution);

    if (!degree) itemErrors.degree = "Enter the degree or qualification.";
    else if (degree.length > 120) itemErrors.degree = "Degree must be 120 characters or fewer.";

    if (!institution) itemErrors.institution = "Enter the institution.";
    else if (institution.length > 160) itemErrors.institution = "Institution must be 160 characters or fewer.";

    if (!isYearInRange(item.year)) {
      itemErrors.year = `Enter a year from ${earliestYear} to ${currentYear}.`;
    }

    if (normalizeText(item.description).length > 500) {
      itemErrors.description = "Description must be 500 characters or fewer.";
    }

    const key = `${degree.toLowerCase()}|${institution.toLowerCase()}|${item.year}`;
    if (degree && institution && item.year) {
      if (seen.has(key)) {
        itemErrors.degree = "This qualification is already listed.";
      } else {
        seen.set(key, index);
      }
    }

    if (Object.keys(itemErrors).length > 0) errors[index] = itemErrors;
  });

  return errors;
};

function QualificationsSection({ profile, onSaved, onDirtyChange }) {
  const baseline = useMemo(
    () => toDraft(profile.qualifications),
    [profile.qualifications]
  );
  const [draft, setDraft] = useState(baseline);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const isDirty =
    isEditing && JSON.stringify(draft) !== JSON.stringify(baseline);

  useEffect(() => {
    onDirtyChange("qualifications", isDirty);
  }, [isDirty, onDirtyChange]);

  const beginEditing = () => {
    setDraft(baseline);
    setFieldErrors({});
    setFormError("");
    setSaveError("");
    setSuccessMessage("");
    setIsEditing(true);
  };

  const cancelEditing = () => {
    setDraft(baseline);
    setFieldErrors({});
    setFormError("");
    setSaveError("");
    setIsEditing(false);
  };

  const updateItem = (index, field, value) => {
    setDraft((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [field]: value } : item
      )
    );
    setFieldErrors((current) => {
      if (!current[index]) return current;
      const nextItem = { ...current[index] };
      delete nextItem[field];
      return { ...current, [index]: nextItem };
    });
    setSaveError("");
    setSuccessMessage("");
  };

  const addItem = () => {
    if (draft.length >= MAX_QUALIFICATIONS) {
      setFormError(`You can add up to ${MAX_QUALIFICATIONS} qualifications.`);
      return;
    }
    setFormError("");
    setDraft((current) => [...current, emptyQualification()]);
  };

  const removeItem = (index) => {
    setDraft((current) => current.filter((_, itemIndex) => itemIndex !== index));
    setFieldErrors({});
    setFormError("");
    setSaveError("");
    setSuccessMessage("");
  };

  const handleSave = async (event) => {
    event.preventDefault();

    const errors = validate(draft);
    setFieldErrors(errors);
    setFormError(errors.form || "");
    setSaveError("");
    setSuccessMessage("");

    if (Object.keys(errors).length > 0) return;

    setIsSaving(true);
    try {
      const data = await updateDoctorProfile({
        qualifications: draft.map(toQualificationPayload),
      });

      onSaved(data.profile);
      setIsEditing(false);
      setSuccessMessage("Qualifications saved.");
    } catch (error) {
      setSaveError(getSaveErrorMessage(error));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="doctor-profile__card" aria-labelledby="doctor-qualifications-title">
      <div className="doctor-profile__card-heading">
        <span className="doctor-profile__icon" aria-hidden="true"><GraduationCap size={20} /></span>
        <div>
          <h2 id="doctor-qualifications-title">Qualifications</h2>
          <p>Degrees, certifications, and training recorded on your profile.</p>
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
          {formError && <p className="doctor-profile__error" role="alert">{formError}</p>}

          {draft.length === 0 ? (
            <p className="doctor-profile__empty">No qualifications have been added yet.</p>
          ) : (
            <div className="doctor-profile__entry-list">
              {draft.map((item, index) => {
                const errors = fieldErrors[index] || {};
                return (
                  <fieldset className="doctor-profile__entry" key={item.id || `qualification-${index}`}>
                    <legend>
                      Qualification {index + 1}
                      <button
                        type="button"
                        className="doctor-profile__icon-button"
                        onClick={() => removeItem(index)}
                        disabled={isSaving}
                        aria-label={`Remove qualification ${index + 1}`}
                      >
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    </legend>

                    <div className="doctor-profile__form-grid">
                      <div className="doctor-profile__field">
                        <label htmlFor={`qualification-degree-${index}`}>Degree or qualification</label>
                        <input
                          id={`qualification-degree-${index}`}
                          type="text"
                          maxLength={120}
                          value={item.degree}
                          onChange={(event) => updateItem(index, "degree", event.target.value)}
                          disabled={isSaving}
                          aria-invalid={Boolean(errors.degree)}
                        />
                        {errors.degree && <span className="doctor-profile__field-error">{errors.degree}</span>}
                      </div>

                      <div className="doctor-profile__field">
                        <label htmlFor={`qualification-institution-${index}`}>Institution</label>
                        <input
                          id={`qualification-institution-${index}`}
                          type="text"
                          maxLength={160}
                          value={item.institution}
                          onChange={(event) => updateItem(index, "institution", event.target.value)}
                          disabled={isSaving}
                          aria-invalid={Boolean(errors.institution)}
                        />
                        {errors.institution && <span className="doctor-profile__field-error">{errors.institution}</span>}
                      </div>

                      <div className="doctor-profile__field">
                        <label htmlFor={`qualification-year-${index}`}>Year completed</label>
                        <input
                          id={`qualification-year-${index}`}
                          type="number"
                          min={earliestYear}
                          max={currentYear}
                          step={1}
                          value={item.year}
                          onChange={(event) => updateItem(index, "year", event.target.value)}
                          disabled={isSaving}
                          aria-invalid={Boolean(errors.year)}
                        />
                        {errors.year && <span className="doctor-profile__field-error">{errors.year}</span>}
                      </div>

                      <div className="doctor-profile__field doctor-profile__field--wide">
                        <label htmlFor={`qualification-description-${index}`}>Notes (optional)</label>
                        <input
                          id={`qualification-description-${index}`}
                          type="text"
                          maxLength={500}
                          value={item.description}
                          onChange={(event) => updateItem(index, "description", event.target.value)}
                          disabled={isSaving}
                          aria-invalid={Boolean(errors.description)}
                        />
                        {errors.description && <span className="doctor-profile__field-error">{errors.description}</span>}
                      </div>
                    </div>
                  </fieldset>
                );
              })}
            </div>
          )}

          <button
            type="button"
            className="doctor-profile__button doctor-profile__button--text"
            onClick={addItem}
            disabled={isSaving || draft.length >= MAX_QUALIFICATIONS}
          >
            <Plus size={16} aria-hidden="true" />Add qualification
          </button>

          {saveError && <p className="doctor-profile__error" role="alert">{saveError}</p>}

          <div className="doctor-profile__form-actions">
            <button type="submit" className="doctor-profile__button doctor-profile__button--primary" disabled={isSaving}>
              {isSaving ? "Saving…" : "Save qualifications"}
            </button>
            <button type="button" className="doctor-profile__button doctor-profile__button--secondary" onClick={cancelEditing} disabled={isSaving}>
              <X size={15} aria-hidden="true" />Cancel
            </button>
          </div>
        </form>
      ) : profile.qualifications?.length ? (
        <ul className="doctor-profile__record-list">
          {profile.qualifications.map((qualification) => (
            <li className="doctor-profile__record" key={qualification.id || `${qualification.degree}-${qualification.year}`}>
              <div>
                <strong>{qualification.degree}</strong>
                <span>{qualification.institution} · {qualification.year}</span>
                {qualification.description && <p>{qualification.description}</p>}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="doctor-profile__empty">No qualifications have been added yet.</p>
      )}
    </section>
  );
}

export default QualificationsSection;
