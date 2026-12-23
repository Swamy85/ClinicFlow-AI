import { useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Mail,
  Search,
  UserPlus,
} from "lucide-react";

import { registerPatient } from "../../../services/receptionistService";
import {
  InlineNotice,
  ReceptionistHeader,
} from "./ReceptionistComponents";
import { readableDate } from "./receptionistUtils";
import "../StaffPages.css";
import "./ReceptionistPages.css";

const initialForm = {
  fullName: "",
  email: "",
  dateOfBirth: "",
  phone: "",
  address: "",
  emergencyName: "",
  emergencyRelationship: "",
  emergencyPhone: "",
};

const normalizeName = (value) => value.trim().replace(/\s+/g, " ");

function PatientRegistrationPage() {
  const [form, setForm] = useState(initialForm);
  const [step, setStep] = useState("form");
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState("");
  const [duplicateCandidates, setDuplicateCandidates] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(null);

  const updateField = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
    setFieldErrors((current) => ({ ...current, [field]: "" }));
    setSubmitError("");
    setDuplicateCandidates([]);
  };

  const validate = () => {
    const errors = {};
    const fullName = normalizeName(form.fullName);
    const email = form.email.trim();

    if (fullName.length < 2) {
      errors.fullName = "Enter the patient’s full name.";
    }
    if (!email) {
      errors.email = "Email is required for the patient account.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.email = "Enter a valid email address.";
    }
    if (form.phone.trim() && !/^\+?[0-9().\-\s]{7,25}$/.test(form.phone.trim())) {
      errors.phone = "Enter a valid phone number.";
    }
    if (form.dateOfBirth) {
      const selected = new Date(`${form.dateOfBirth}T00:00:00.000Z`);
      if (
        Number.isNaN(selected.getTime()) ||
        selected.toISOString().slice(0, 10) !== form.dateOfBirth
      ) {
        errors.dateOfBirth = "Enter a valid date of birth.";
      } else if (form.dateOfBirth > new Date().toISOString().slice(0, 10)) {
        errors.dateOfBirth = "Date of birth cannot be in the future.";
      }
    }

    const hasEmergency =
      form.emergencyName.trim() ||
      form.emergencyRelationship.trim() ||
      form.emergencyPhone.trim();
    if (hasEmergency) {
      if (!form.emergencyName.trim()) {
        errors.emergencyName = "Enter the emergency contact name.";
      }
      if (!form.emergencyRelationship.trim()) {
        errors.emergencyRelationship = "Enter the relationship.";
      }
      if (!form.emergencyPhone.trim()) {
        errors.emergencyPhone = "Enter the emergency contact phone.";
      }
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const buildPayload = (confirmDuplicate = false) => ({
    fullName: normalizeName(form.fullName),
    email: form.email.trim().toLowerCase(),
    ...(form.dateOfBirth ? { dateOfBirth: form.dateOfBirth } : {}),
    ...(form.phone.trim() ? { phone: form.phone.trim() } : {}),
    ...(form.address.trim() ? { address: form.address.trim() } : {}),
    ...(form.emergencyName.trim() &&
    form.emergencyRelationship.trim() &&
    form.emergencyPhone.trim()
      ? {
          emergencyContact: {
            name: normalizeName(form.emergencyName),
            relationship: normalizeName(form.emergencyRelationship),
            phone: form.emergencyPhone.trim(),
          },
        }
      : {}),
    confirmDuplicate,
  });

  const review = () => {
    if (validate()) setStep("review");
  };

  const submit = async (confirmDuplicate = false) => {
    if (submitting) return;
    setSubmitting(true);
    setSubmitError("");
    setDuplicateCandidates([]);
    try {
      const data = await registerPatient(buildPayload(confirmDuplicate));
      setSuccess(data);
      setStep("success");
    } catch (error) {
      const response = error.response?.data;
      if (response?.code === "POSSIBLE_PATIENT_DUPLICATE") {
        setDuplicateCandidates(response.data?.candidates || []);
        setSubmitError(response.message || "A possible duplicate was found.");
        setStep("review");
      } else {
        setSubmitError(
          response?.message || "We couldn’t register this patient. Please try again."
        );
        setStep("form");
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (step === "success" && success) {
    return (
      <div className="staff-page">
        <ReceptionistHeader
          eyebrow="Patient registration"
          title="Patient registered"
          subtitle="The administrative patient account has been created."
        />
        <section className="staff-panel receptionist-success-panel">
          <span className="receptionist-success-panel__icon">
            <CheckCircle2 size={26} aria-hidden="true" />
          </span>
          <div>
            <h3>{success.patient.fullName}</h3>
            <p>{success.patient.email}</p>
            <dl className="receptionist-detail-grid">
              <div>
                <dt>Patient identifier</dt>
                <dd>{success.patient.id}</dd>
              </div>
              <div>
                <dt>Phone</dt>
                <dd>{success.patient.phone || "Not provided"}</dd>
              </div>
              <div>
                <dt>Account status</dt>
                <dd>{success.patient.status.replaceAll("_", " ")}</dd>
              </div>
              <div>
                <dt>Verification email</dt>
                <dd>
                  {success.verificationEmailSent
                    ? "Sent to the patient"
                    : "Could not be sent"}
                </dd>
              </div>
            </dl>
            <InlineNotice tone={success.verificationEmailSent ? "success" : "warning"}>
              {success.verificationEmailSent
                ? "Ask the patient to verify their email. They can then use “Forgot password” to set their own password before booking online."
                : "The account exists, but the verification email failed. Ask the patient to request a new verification email from the login page."}
            </InlineNotice>
            <div className="receptionist-actions">
              <Link
                className="staff-button staff-button--primary"
                to={`/staff/receptionist/patients/${success.patient.id}`}
              >
                View administrative profile
              </Link>
              <Link
                className="staff-button staff-button--secondary"
                to="/staff/receptionist/patients/new"
                onClick={() => {
                  setForm(initialForm);
                  setSuccess(null);
                  setStep("form");
                }}
              >
                <UserPlus size={14} aria-hidden="true" />
                Register another patient
              </Link>
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="staff-page">
      <ReceptionistHeader
        eyebrow="Patient registration"
        title="Register a new patient"
        subtitle="Create a patient account with administrative details. Clinical notes are never collected here."
      />

      {step === "review" ? (
        <section className="staff-panel">
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Review patient details</h3>
              <p className="staff-panel__subtitle">
                Confirm the information before creating the account.
              </p>
            </div>
            <span className="receptionist-step-pill">Step 2 of 2</span>
          </div>

          {submitError && (
            <InlineNotice tone={duplicateCandidates.length ? "warning" : "error"}>
              {submitError}
            </InlineNotice>
          )}

          {duplicateCandidates.length > 0 && (
            <div className="receptionist-duplicate-list">
              <strong>
                <AlertTriangle size={16} aria-hidden="true" />
                Possible existing patient
              </strong>
              {duplicateCandidates.map((candidate) => (
                <div className="receptionist-duplicate-card" key={candidate.id}>
                  <div>
                    <strong>{candidate.fullName}</strong>
                    <span>{candidate.phone || candidate.email}</span>
                  </div>
                  <Link
                    className="staff-button staff-button--secondary"
                    to={`/staff/receptionist/patients/${candidate.id}`}
                  >
                    <Search size={14} aria-hidden="true" />
                    Review existing patient
                  </Link>
                </div>
              ))}
              <p className="receptionist-help-text">
                Only continue if this is a different patient who shares the
                phone number.
              </p>
            </div>
          )}

          <dl className="receptionist-detail-grid receptionist-detail-grid--review">
            <div>
              <dt>Full name</dt>
              <dd>{normalizeName(form.fullName)}</dd>
            </div>
            <div>
              <dt>Email</dt>
              <dd>{form.email.trim()}</dd>
            </div>
            <div>
              <dt>Date of birth</dt>
              <dd>{form.dateOfBirth ? readableDate(form.dateOfBirth) : "Not provided"}</dd>
            </div>
            <div>
              <dt>Phone</dt>
              <dd>{form.phone.trim() || "Not provided"}</dd>
            </div>
            <div className="receptionist-detail-grid__wide">
              <dt>Address</dt>
              <dd>{form.address.trim() || "Not provided"}</dd>
            </div>
            <div className="receptionist-detail-grid__wide">
              <dt>Emergency contact</dt>
              <dd>
                {form.emergencyName.trim()
                  ? `${normalizeName(form.emergencyName)} (${normalizeName(form.emergencyRelationship)}) · ${form.emergencyPhone.trim()}`
                  : "Not provided"}
              </dd>
            </div>
          </dl>

          <div className="receptionist-actions">
            <button
              type="button"
              className="staff-button staff-button--secondary"
              onClick={() => setStep("form")}
              disabled={submitting}
            >
              <ArrowLeft size={14} aria-hidden="true" />
              Edit details
            </button>
            {duplicateCandidates.length > 0 ? (
              <button
                type="button"
                className="staff-button staff-button--primary"
                onClick={() => submit(true)}
                disabled={submitting}
              >
                {submitting ? "Registering…" : "Register as a different patient"}
              </button>
            ) : (
              <button
                type="button"
                className="staff-button staff-button--primary"
                onClick={() => submit(false)}
                disabled={submitting}
              >
                <ClipboardCheck size={14} aria-hidden="true" />
                {submitting ? "Registering…" : "Confirm registration"}
              </button>
            )}
          </div>
        </section>
      ) : (
        <form
          className="staff-panel receptionist-form"
          onSubmit={(event) => {
            event.preventDefault();
            review();
          }}
          noValidate
        >
          <div className="staff-panel__header">
            <div>
              <h3 className="staff-panel__title">Patient details</h3>
              <p className="staff-panel__subtitle">
                Email is required to create the patient’s secure account.
              </p>
            </div>
            <span className="receptionist-step-pill">Step 1 of 2</span>
          </div>

          {submitError && <InlineNotice tone="error">{submitError}</InlineNotice>}

          <div className="receptionist-form-grid">
            <label className="receptionist-field">
              <span>Full name *</span>
              <input
                value={form.fullName}
                onChange={updateField("fullName")}
                autoComplete="name"
                aria-invalid={Boolean(fieldErrors.fullName)}
                required
              />
              {fieldErrors.fullName && <small>{fieldErrors.fullName}</small>}
            </label>

            <label className="receptionist-field">
              <span>Email address *</span>
              <input
                type="email"
                value={form.email}
                onChange={updateField("email")}
                autoComplete="email"
                aria-invalid={Boolean(fieldErrors.email)}
                required
              />
              {fieldErrors.email && <small>{fieldErrors.email}</small>}
            </label>

            <label className="receptionist-field">
              <span>Date of birth</span>
              <input
                type="date"
                value={form.dateOfBirth}
                max={new Date().toISOString().slice(0, 10)}
                onChange={updateField("dateOfBirth")}
                aria-invalid={Boolean(fieldErrors.dateOfBirth)}
              />
              {fieldErrors.dateOfBirth && <small>{fieldErrors.dateOfBirth}</small>}
            </label>

            <label className="receptionist-field">
              <span>Phone number</span>
              <input
                type="tel"
                value={form.phone}
                onChange={updateField("phone")}
                autoComplete="tel"
                placeholder="+91 98765 43210"
                aria-invalid={Boolean(fieldErrors.phone)}
              />
              {fieldErrors.phone && <small>{fieldErrors.phone}</small>}
            </label>

            <label className="receptionist-field receptionist-field--wide">
              <span>Address</span>
              <textarea
                rows={3}
                value={form.address}
                onChange={updateField("address")}
                maxLength={500}
              />
            </label>
          </div>

          <div className="receptionist-form-section">
            <div>
              <h4>Emergency contact</h4>
              <p>Optional. Provide all three fields if a contact is added.</p>
            </div>
            <div className="receptionist-form-grid">
              <label className="receptionist-field">
                <span>Contact name</span>
                <input
                  value={form.emergencyName}
                  onChange={updateField("emergencyName")}
                  aria-invalid={Boolean(fieldErrors.emergencyName)}
                />
                {fieldErrors.emergencyName && (
                  <small>{fieldErrors.emergencyName}</small>
                )}
              </label>
              <label className="receptionist-field">
                <span>Relationship</span>
                <input
                  value={form.emergencyRelationship}
                  onChange={updateField("emergencyRelationship")}
                  aria-invalid={Boolean(fieldErrors.emergencyRelationship)}
                />
                {fieldErrors.emergencyRelationship && (
                  <small>{fieldErrors.emergencyRelationship}</small>
                )}
              </label>
              <label className="receptionist-field">
                <span>Contact phone</span>
                <input
                  type="tel"
                  value={form.emergencyPhone}
                  onChange={updateField("emergencyPhone")}
                  aria-invalid={Boolean(fieldErrors.emergencyPhone)}
                />
                {fieldErrors.emergencyPhone && (
                  <small>{fieldErrors.emergencyPhone}</small>
                )}
              </label>
            </div>
          </div>

          <InlineNotice tone="info">
            <Mail size={15} aria-hidden="true" />
            A verification email is sent to the patient. Receptionists never
            see or set the patient’s password.
          </InlineNotice>

          <div className="receptionist-actions">
            <Link
              className="staff-button staff-button--secondary"
              to="/staff/receptionist/patients"
            >
              Cancel
            </Link>
            <button type="submit" className="staff-button staff-button--primary">
              Review details
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

export default PatientRegistrationPage;
