import { useEffect, useMemo, useState } from "react";
import {
  BriefcaseBusiness,
  CheckCircle2,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";

import { updateDoctorProfile } from "../../../services/doctorProfileService";
import {
  currentYear,
  earliestYear,
  emptyExperience,
  getSaveErrorMessage,
  isYearInRange,
  normalizeText,
  toExperienceDraft,
  toExperiencePayload,
} from "./profileUtils";

const MAX_ENTRIES = 20;

const toDraft = (experience = []) => experience.map(toExperienceDraft);

const validate = (items) => {
  const errors = {};

  if (items.length > MAX_ENTRIES) {
    errors.form = `You can add up to ${MAX_ENTRIES} experience entries.`;
  }

  const seen = new Map();

  items.forEach((item, index) => {
    const itemErrors = {};
    const institution = normalizeText(item.institution);
    const position = normalizeText(item.position);

    if (!institution) itemErrors.institution = "Enter the institution.";
    else if (institution.length > 160) itemErrors.institution = "Institution must be 160 characters or fewer.";

    if (!position) itemErrors.position = "Enter the position.";
    else if (position.length > 120) itemErrors.position = "Position must be 120 characters or fewer.";

    if (!isYearInRange(item.startYear)) {
      itemErrors.startYear = `Enter a start year from ${earliestYear} to ${currentYear}.`;
    }

    if (item.isCurrent) {
      if (item.endYear) itemErrors.endYear = "A current position cannot have an end year.";
    } else if (!isYearInRange(item.endYear)) {
      itemErrors.endYear = `Enter an end year from ${earliestYear} to ${currentYear}.`;
    } else if (Number(item.endYear) < Number(item.startYear)) {
      itemErrors.endYear = "End year cannot be earlier than the start year.";
    }

    if (normalizeText(item.description).length > 500) {
      itemErrors.description = "Description must be 500 characters or fewer.";
    }

    const key = [
      institution.toLowerCase(),
      position.toLowerCase(),
      item.startYear,
      item.isCurrent ? "current" : item.endYear,
    ].join("|");

    if (institution && position && item.startYear) {
      if (seen.has(key)) {
        itemErrors.position = "This experience entry is already listed.";
      } else {
        seen.set(key, index);
      }
    }

    if (Object.keys(itemErrors).length > 0) errors[index] = itemErrors;
  });

  return errors;
};

function ExperienceSection({ profile, onSaved, onDirtyChange }) {
  const baseline = useMemo(
    () => toDraft(profile.experience),
    [profile.experience]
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
    onDirtyChange("experience", isDirty);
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
      current.map((item, itemIndex) => {
        if (itemIndex !== index) return item;

        if (field === "isCurrent") {
          return {
            ...item,
            isCurrent: value,
            endYear: value ? "" : item.endYear,
          };
        }

        return { ...item, [field]: value };
      })
    );
    setFieldErrors((current) => {
      if (!current[index]) return current;
      const nextItem = { ...current[index] };
      delete nextItem[field];
      if (field === "isCurrent") delete nextItem.endYear;
      return { ...current, [index]: nextItem };
    });
    setSaveError("");
    setSuccessMessage("");
  };

  const addItem = () => {
    if (draft.length >= MAX_ENTRIES) {
      setFormError(`You can add up to ${MAX_ENTRIES} experience entries.`);
      return;
    }
    setFormError("");
    setDraft((current) => [...current, emptyExperience()]);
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
        experience: draft.map(toExperiencePayload),
      });

      onSaved(data.profile);
      setIsEditing(false);
      setSuccessMessage("Experience saved.");
    } catch (error) {
      setSaveError(getSaveErrorMessage(error));
    } finally {
      setIsSaving(false);
    }
  };

  const totalYears = profile.experienceSummary?.totalYears;
  const experience = profile.experience || [];

  return (
    <section className="doctor-profile__card" aria-labelledby="doctor-experience-title">
      <div className="doctor-profile__card-heading">
        <span className="doctor-profile__icon" aria-hidden="true"><BriefcaseBusiness size={20} /></span>
        <div>
          <h2 id="doctor-experience-title">Experience</h2>
          <p>Your professional roles and the years you have practised.</p>
        </div>
        {!isEditing && (
          <button type="button" className="doctor-profile__button doctor-profile__button--secondary" onClick={beginEditing}>
            <Pencil size={15} aria-hidden="true" />Edit
          </button>
        )}
      </div>

      <div className="doctor-profile__summary-strip">
        <div>
          <span>Recorded experience</span>
          <strong>{totalYears === null || totalYears === undefined ? "Not recorded" : `${totalYears} ${totalYears === 1 ? "year" : "years"}`}</strong>
        </div>
        <p>{profile.experienceSummary?.note || "Calculated from your recorded entries."}</p>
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
            <p className="doctor-profile__empty">No experience entries have been added yet.</p>
          ) : (
            <div className="doctor-profile__entry-list">
              {draft.map((item, index) => {
                const errors = fieldErrors[index] || {};
                return (
                  <fieldset className="doctor-profile__entry" key={item.id || `experience-${index}`}>
                    <legend>
                      Experience {index + 1}
                      <button
                        type="button"
                        className="doctor-profile__icon-button"
                        onClick={() => removeItem(index)}
                        disabled={isSaving}
                        aria-label={`Remove experience entry ${index + 1}`}
                      >
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    </legend>

                    <div className="doctor-profile__form-grid">
                      <div className="doctor-profile__field">
                        <label htmlFor={`experience-position-${index}`}>Position</label>
                        <input
                          id={`experience-position-${index}`}
                          type="text"
                          maxLength={120}
                          value={item.position}
                          onChange={(event) => updateItem(index, "position", event.target.value)}
                          disabled={isSaving}
                          aria-invalid={Boolean(errors.position)}
                        />
                        {errors.position && <span className="doctor-profile__field-error">{errors.position}</span>}
                      </div>

                      <div className="doctor-profile__field">
                        <label htmlFor={`experience-institution-${index}`}>Institution</label>
                        <input
                          id={`experience-institution-${index}`}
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
                        <label htmlFor={`experience-start-${index}`}>Start year</label>
                        <input
                          id={`experience-start-${index}`}
                          type="number"
                          min={earliestYear}
                          max={currentYear}
                          step={1}
                          value={item.startYear}
                          onChange={(event) => updateItem(index, "startYear", event.target.value)}
                          disabled={isSaving}
                          aria-invalid={Boolean(errors.startYear)}
                        />
                        {errors.startYear && <span className="doctor-profile__field-error">{errors.startYear}</span>}
                      </div>

                      <div className="doctor-profile__field">
                        <label htmlFor={`experience-end-${index}`}>End year</label>
                        <input
                          id={`experience-end-${index}`}
                          type="number"
                          min={earliestYear}
                          max={currentYear}
                          step={1}
                          value={item.endYear}
                          onChange={(event) => updateItem(index, "endYear", event.target.value)}
                          disabled={isSaving || item.isCurrent}
                          aria-invalid={Boolean(errors.endYear)}
                        />
                        {errors.endYear && <span className="doctor-profile__field-error">{errors.endYear}</span>}
                      </div>

                      <label className="doctor-profile__checkbox doctor-profile__field--wide">
                        <input
                          type="checkbox"
                          checked={item.isCurrent}
                          onChange={(event) => updateItem(index, "isCurrent", event.target.checked)}
                          disabled={isSaving}
                        />
                        <span>I currently work in this position</span>
                      </label>

                      <div className="doctor-profile__field doctor-profile__field--wide">
                        <label htmlFor={`experience-description-${index}`}>Notes (optional)</label>
                        <input
                          id={`experience-description-${index}`}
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
            disabled={isSaving || draft.length >= MAX_ENTRIES}
          >
            <Plus size={16} aria-hidden="true" />Add experience
          </button>

          {saveError && <p className="doctor-profile__error" role="alert">{saveError}</p>}

          <div className="doctor-profile__form-actions">
            <button type="submit" className="doctor-profile__button doctor-profile__button--primary" disabled={isSaving}>
              {isSaving ? "Saving…" : "Save experience"}
            </button>
            <button type="button" className="doctor-profile__button doctor-profile__button--secondary" onClick={cancelEditing} disabled={isSaving}>
              <X size={15} aria-hidden="true" />Cancel
            </button>
          </div>
        </form>
      ) : experience.length ? (
        <ol className="doctor-profile__timeline">
          {experience.map((entry) => (
            <li className="doctor-profile__timeline-item" key={entry.id || `${entry.institution}-${entry.startYear}`}>
              <span className="doctor-profile__timeline-dot" aria-hidden="true" />
              <div>
                <div className="doctor-profile__timeline-title">
                  <strong>{entry.position}</strong>
                  {entry.isCurrent && <span className="doctor-profile__badge">Current</span>}
                </div>
                <span>{entry.institution} · {entry.startYear}–{entry.isCurrent ? "Present" : entry.endYear}</span>
                {entry.description && <p>{entry.description}</p>}
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="doctor-profile__empty">No experience entries have been added yet.</p>
      )}
    </section>
  );
}

export default ExperienceSection;
