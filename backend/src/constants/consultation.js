// Doctor-authored clinical documentation. These values describe the
// documentation state of one consultation section; they do not publish
// anything to the patient portal.
export const CLINICAL_DOCUMENT_STATUSES = Object.freeze(["draft", "final"]);

// Explicit measurement units are part of the stored field names so a reading
// can never be silently converted or relabelled.
export const VITAL_UNITS = Object.freeze({
  bloodPressure: "mmHg",
  heartRate: "bpm",
  respiratoryRate: "breaths/min",
  temperature: "°C",
  oxygenSaturation: "%",
  height: "cm",
  weight: "kg",
  bmi: "kg/m²",
});

// Bounds are deliberately broad enough for adult and paediatric recordings
// while still rejecting obviously invalid or mistyped values.
export const VITAL_RANGES = Object.freeze({
  systolicPressure: Object.freeze({ min: 50, max: 300 }),
  diastolicPressure: Object.freeze({ min: 30, max: 200 }),
  heartRate: Object.freeze({ min: 20, max: 300 }),
  respiratoryRate: Object.freeze({ min: 4, max: 80 }),
  temperatureCelsius: Object.freeze({ min: 25, max: 45 }),
  oxygenSaturation: Object.freeze({ min: 50, max: 100 }),
  heightCm: Object.freeze({ min: 30, max: 300 }),
  weightKg: Object.freeze({ min: 0.5, max: 500 }),
});

export const CONSULTATION_INELIGIBLE_MESSAGE =
  "Consultation documentation is not available for cancelled or no-show appointments.";

export const CONSULTATION_NOT_STARTED_MESSAGE =
  "Consultation documentation becomes available when the appointment starts.";
