import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  IndianRupee,
  Pencil,
  X,
} from "lucide-react";

import { updateDoctorProfile } from "../../../services/doctorProfileService";
import {
  formatFee,
  getSaveErrorMessage,
  toFeeDraft,
  toFeePayload,
} from "./profileUtils";

const MAX_FEE = 1_000_000;

const toDraft = (fees = []) => fees.map(toFeeDraft);

const validate = (items) => {
  const errors = {};

  for (const item of items) {
    if (item.amount === "") continue;

    const amount = Number(item.amount);
    if (!Number.isFinite(amount)) {
      errors[item.type] = "Enter a valid fee amount.";
    } else if (amount < 0) {
      errors[item.type] = "Fee cannot be negative.";
    } else if (amount > MAX_FEE) {
      errors[item.type] = `Fee cannot exceed ${MAX_FEE.toLocaleString("en-IN")}.`;
    } else if (Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-8) {
      errors[item.type] = "Fee can have at most two decimal places.";
    }
  }

  return errors;
};

function ConsultationFeesSection({ profile, onSaved, onDirtyChange }) {
  const baseline = useMemo(
    () => toDraft(profile.consultationFees),
    [profile.consultationFees]
  );
  const [draft, setDraft] = useState(baseline);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [saveError, setSaveError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const isDirty =
    isEditing && JSON.stringify(draft) !== JSON.stringify(baseline);

  useEffect(() => {
    onDirtyChange("fees", isDirty);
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

  const updateAmount = (type, value) => {
    setDraft((current) =>
      current.map((item) =>
        item.type === type ? { ...item, amount: value } : item
      )
    );
    setFieldErrors((current) => {
      const next = { ...current };
      delete next[type];
      return next;
    });
    setSaveError("");
    setSuccessMessage("");
  };

  const handleSave = async (event) => {
    event.preventDefault();

    const errors = validate(draft);
    setFieldErrors(errors);
    setSaveError("");
    setSuccessMessage("");
    if (Object.keys(errors).length > 0) return;

    setIsSaving(true);
    try {
      const data = await updateDoctorProfile({
        consultationFees: draft.map(toFeePayload),
      });

      onSaved(data.profile);
      setIsEditing(false);
      setSuccessMessage("Consultation fees saved.");
    } catch (error) {
      setSaveError(getSaveErrorMessage(error));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="doctor-profile__card" aria-labelledby="doctor-fees-title">
      <div className="doctor-profile__card-heading">
        <span className="doctor-profile__icon" aria-hidden="true"><IndianRupee size={20} /></span>
        <div>
          <h2 id="doctor-fees-title">Consultation fees</h2>
          <p>Indicative fees by appointment type. These are not used in billing yet.</p>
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
          <p className="doctor-profile__hint">
            Leave a fee blank when it is not configured. Enter 0 for a free consultation.
          </p>

          <div className="doctor-profile__fee-list">
            {draft.map((item) => (
              <div className="doctor-profile__field" key={item.type}>
                <label htmlFor={`doctor-profile-fee-${item.type}`}>{item.label}</label>
                <div className="doctor-profile__fee-input">
                  <span aria-hidden="true">₹</span>
                  <input
                    id={`doctor-profile-fee-${item.type}`}
                    type="number"
                    min={0}
                    max={MAX_FEE}
                    step={0.01}
                    inputMode="decimal"
                    placeholder="Not configured"
                    value={item.amount}
                    onChange={(event) => updateAmount(item.type, event.target.value)}
                    disabled={isSaving}
                    aria-invalid={Boolean(fieldErrors[item.type])}
                  />
                </div>
                <small>
                  {item.amount === ""
                    ? "Not configured"
                    : Number(item.amount) === 0
                      ? "Free"
                      : `${item.currency} · per consultation`}
                </small>
                {fieldErrors[item.type] && <span className="doctor-profile__field-error">{fieldErrors[item.type]}</span>}
              </div>
            ))}
          </div>

          {saveError && <p className="doctor-profile__error" role="alert">{saveError}</p>}

          <div className="doctor-profile__form-actions">
            <button type="submit" className="doctor-profile__button doctor-profile__button--primary" disabled={isSaving}>
              {isSaving ? "Saving…" : "Save fees"}
            </button>
            <button type="button" className="doctor-profile__button doctor-profile__button--secondary" onClick={cancelEditing} disabled={isSaving}>
              <X size={15} aria-hidden="true" />Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="doctor-profile__fee-list doctor-profile__fee-list--view">
          {profile.consultationFees?.map((fee) => (
            <div className="doctor-profile__fee-card" key={fee.type}>
              <span>{fee.label}</span>
              <strong>{formatFee(fee.amount, fee.currency)}</strong>
              <small>{fee.configured ? "Configured" : "Unconfigured"}</small>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default ConsultationFeesSection;
