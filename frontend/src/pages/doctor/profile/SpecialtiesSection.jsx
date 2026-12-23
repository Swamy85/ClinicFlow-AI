import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Pencil,
  Stethoscope,
  X,
} from "lucide-react";

import { updateDoctorProfile } from "../../../services/doctorProfileService";
import { getSaveErrorMessage } from "./profileUtils";

const MAX_ADDITIONAL = 12;

const toDraft = (specialties) => ({
  primary: specialties?.primary || "",
  additional: Array.isArray(specialties?.additional)
    ? [...specialties.additional]
    : [],
});

function SpecialtiesSection({ profile, options, onSaved, onDirtyChange }) {
  const baseline = useMemo(
    () => toDraft(profile.specialties),
    [profile.specialties]
  );
  const [draft, setDraft] = useState(baseline);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [saveError, setSaveError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const specialtyOptions = useMemo(() => {
    const values = new Set(options?.specialties || []);
    if (profile.specialties?.primary) values.add(profile.specialties.primary);
    for (const specialty of profile.specialties?.additional || []) {
      values.add(specialty);
    }
    return [...values];
  }, [options, profile.specialties]);

  const isDirty =
    isEditing && JSON.stringify(draft) !== JSON.stringify(baseline);

  useEffect(() => {
    onDirtyChange("specialties", isDirty);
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

  const handlePrimaryChange = (event) => {
    const primary = event.target.value;
    setDraft((current) => ({
      primary,
      additional: primary
        ? current.additional.filter((specialty) => specialty !== primary)
        : [],
    }));
    setFieldErrors({});
    setSaveError("");
    setSuccessMessage("");
  };

  const toggleAdditional = (specialty) => {
    setDraft((current) => {
      if (current.additional.includes(specialty)) {
        return {
          ...current,
          additional: current.additional.filter((item) => item !== specialty),
        };
      }

      if (current.additional.length >= MAX_ADDITIONAL) return current;

      return {
        ...current,
        additional: [...current.additional, specialty],
      };
    });
    setFieldErrors({});
    setSaveError("");
    setSuccessMessage("");
  };

  const handleSave = async (event) => {
    event.preventDefault();

    const errors = {};
    if (!draft.primary && draft.additional.length > 0) {
      errors.primary = "Choose a primary specialty before adding additional specialties.";
    }
    if (draft.primary && draft.additional.includes(draft.primary)) {
      errors.additional = "Additional specialties cannot repeat the primary specialty.";
    }
    if (new Set(draft.additional).size !== draft.additional.length) {
      errors.additional = "Additional specialties cannot contain duplicates.";
    }
    if (draft.additional.length > MAX_ADDITIONAL) {
      errors.additional = `You can add up to ${MAX_ADDITIONAL} additional specialties.`;
    }

    setFieldErrors(errors);
    setSaveError("");
    setSuccessMessage("");
    if (Object.keys(errors).length > 0) return;

    setIsSaving(true);
    try {
      const data = await updateDoctorProfile({
        specialties: {
          primary: draft.primary || null,
          additional: draft.additional,
        },
      });

      onSaved(data.profile);
      setIsEditing(false);
      setSuccessMessage("Specialties saved.");
    } catch (error) {
      setSaveError(getSaveErrorMessage(error));
    } finally {
      setIsSaving(false);
    }
  };

  const primary = profile.specialties?.primary;
  const additional = profile.specialties?.additional || [];

  return (
    <section className="doctor-profile__card" aria-labelledby="doctor-specialties-title">
      <div className="doctor-profile__card-heading">
        <span className="doctor-profile__icon" aria-hidden="true"><Stethoscope size={20} /></span>
        <div>
          <h2 id="doctor-specialties-title">Specialties</h2>
          <p>Your main clinical specialty and any additional areas of practice.</p>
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
          <div className="doctor-profile__field">
            <label htmlFor="doctor-profile-primary-specialty">Primary specialty</label>
            <select
              id="doctor-profile-primary-specialty"
              value={draft.primary}
              onChange={handlePrimaryChange}
              disabled={isSaving}
              aria-invalid={Boolean(fieldErrors.primary)}
            >
              <option value="">Select a primary specialty</option>
              {specialtyOptions.map((specialty) => (
                <option key={specialty} value={specialty}>{specialty}</option>
              ))}
            </select>
            {fieldErrors.primary && <span className="doctor-profile__field-error">{fieldErrors.primary}</span>}
          </div>

          <fieldset className="doctor-profile__choice-group">
            <legend>Additional specialties</legend>
            <p className="doctor-profile__hint">
              Optional. Select up to {MAX_ADDITIONAL}. Choose a primary specialty first.
            </p>
            <div className="doctor-profile__choices">
              {specialtyOptions
                .filter((specialty) => specialty !== draft.primary)
                .map((specialty) => {
                  const checked = draft.additional.includes(specialty);
                  const atLimit = draft.additional.length >= MAX_ADDITIONAL;
                  return (
                    <label
                      className={`doctor-profile__choice${checked ? " is-selected" : ""}`}
                      key={specialty}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleAdditional(specialty)}
                        disabled={isSaving || !draft.primary || (!checked && atLimit)}
                      />
                      <span>{specialty}</span>
                    </label>
                  );
                })}
            </div>
            {fieldErrors.additional && <span className="doctor-profile__field-error">{fieldErrors.additional}</span>}
          </fieldset>

          {saveError && <p className="doctor-profile__error" role="alert">{saveError}</p>}

          <div className="doctor-profile__form-actions">
            <button type="submit" className="doctor-profile__button doctor-profile__button--primary" disabled={isSaving}>
              {isSaving ? "Saving…" : "Save specialties"}
            </button>
            <button type="button" className="doctor-profile__button doctor-profile__button--secondary" onClick={cancelEditing} disabled={isSaving}>
              <X size={15} aria-hidden="true" />Cancel
            </button>
          </div>
        </form>
      ) : primary || additional.length > 0 ? (
        <div className="doctor-profile__specialties">
          <div>
            <span className="doctor-profile__label">Primary specialty</span>
            {primary ? (
              <span className="doctor-profile__chip doctor-profile__chip--primary">{primary}</span>
            ) : (
              <span className="doctor-profile__empty-inline">Not selected</span>
            )}
          </div>
          <div>
            <span className="doctor-profile__label">Additional specialties</span>
            {additional.length > 0 ? (
              <div className="doctor-profile__chip-row">
                {additional.map((specialty) => (
                  <span className="doctor-profile__chip" key={specialty}>{specialty}</span>
                ))}
              </div>
            ) : (
              <span className="doctor-profile__empty-inline">None added</span>
            )}
          </div>
        </div>
      ) : (
        <p className="doctor-profile__empty">No specialties have been added yet.</p>
      )}
    </section>
  );
}

export default SpecialtiesSection;
