import { APPOINTMENT_TYPES } from "./appointment.js";

// Controlled specialty catalogue. The public website already presents the
// first eight specialties; the remaining entries cover common hospital
// departments so doctors can describe their practice without free-form input.
export const DOCTOR_SPECIALTIES = Object.freeze([
  "Cardiology",
  "Dermatology",
  "Neurology",
  "Pediatrics",
  "Orthopedics",
  "Dentistry",
  "Ophthalmology",
  "General Medicine",
  "ENT",
  "Psychiatry",
  "Obstetrics and Gynecology",
  "Endocrinology",
  "Gastroenterology",
  "Nephrology",
  "Pulmonology",
  "Urology",
  "Oncology",
  "Rheumatology",
  "Anesthesiology",
  "Radiology",
  "Pathology",
  "Family Medicine",
  "Internal Medicine",
  "General Surgery",
  "Physiotherapy",
]);

// Clinical doctor departments. These are deliberately separate from the
// operational staff departments in constants/coordinator.js (reception,
// nursing, laboratory, billing, pharmacy). The repository has no separate
// Department model, so this fixed catalogue is the single source of truth for
// the clinical department a doctor can be assigned to. The values match the
// existing doctorProfile.department records ("Cardiology", "Internal
// Medicine", ...) so current data remains valid.
export const DOCTOR_DEPARTMENTS = Object.freeze([
  "Cardiology",
  "Dermatology",
  "Neurology",
  "Pediatrics",
  "Orthopedics",
  "Dentistry",
  "Ophthalmology",
  "General Medicine",
  "ENT",
  "Psychiatry",
  "Obstetrics and Gynecology",
  "Endocrinology",
  "Gastroenterology",
  "Nephrology",
  "Pulmonology",
  "Urology",
  "Oncology",
  "Rheumatology",
  "Anesthesiology",
  "Radiology",
  "Pathology",
  "Family Medicine",
  "Internal Medicine",
  "General Surgery",
  "Physiotherapy",
]);

export const DOCTOR_PROFILE_LIMITS = Object.freeze({
  MAX_QUALIFICATIONS: 20,
  MAX_EXPERIENCE_ENTRIES: 20,
  MAX_ADDITIONAL_SPECIALTIES: 12,
  EARLIEST_YEAR: 1950,
  MAX_FEE_AMOUNT: 1_000_000,
});

export const CONSULTATION_CURRENCY = "INR";

export const CONSULTATION_FEE_TYPES = Object.freeze(
  Object.values(APPOINTMENT_TYPES).map((type) => ({
    type,
    label: type === APPOINTMENT_TYPES.VIDEO ? "Video consultation" : "In-person consultation",
  }))
);
