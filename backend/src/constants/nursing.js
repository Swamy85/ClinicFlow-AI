// Nursing workflow state. A nursing assignment represents the nursing stage
// that begins after the receptionist has checked the patient in. It is
// deliberately separate from the receptionist appointment/queue records.
export const NURSING_ASSIGNMENT_STATUS = Object.freeze({
  CHECKED_IN: "checked_in",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
});

export const ACTIVE_NURSING_ASSIGNMENT_STATUSES = Object.freeze([
  NURSING_ASSIGNMENT_STATUS.CHECKED_IN,
]);

export const NURSING_LIST_STATUSES = Object.freeze([
  "active",
  ...Object.values(NURSING_ASSIGNMENT_STATUS),
]);

export const NURSING_LIMITS = Object.freeze({
  DEFAULT_LIST_LIMIT: 20,
  MAX_LIST_LIMIT: 50,
  MAX_VITALS_HISTORY: 100,
  MAX_NOTES_HISTORY: 100,
  MAX_NOTE_LENGTH: 5_000,
  MAX_NOTE_REASON_LENGTH: 500,
});

// The order below is the order used by the nursing vitals workflow. Units are
// part of the measured field names so a stored reading is never silently
// converted or relabelled.
export const NURSING_VITAL_SECTIONS = Object.freeze([
  Object.freeze({
    key: "bloodPressure",
    label: "Blood pressure",
    fields: Object.freeze(["systolicPressure", "diastolicPressure"]),
    unit: "mmHg",
  }),
  Object.freeze({
    key: "temperature",
    label: "Temperature",
    fields: Object.freeze(["temperatureCelsius"]),
    unit: "°C",
  }),
  Object.freeze({
    key: "pulse",
    label: "Pulse",
    fields: Object.freeze(["heartRate"]),
    unit: "bpm",
  }),
  Object.freeze({
    key: "spo2",
    label: "Oxygen saturation (SpO2)",
    fields: Object.freeze(["oxygenSaturation"]),
    unit: "%",
  }),
  Object.freeze({
    key: "heightWeight",
    label: "Height & weight",
    fields: Object.freeze(["heightCm", "weightKg"]),
    unit: "cm / kg",
  }),
  Object.freeze({
    key: "respiratoryRate",
    label: "Respiratory rate",
    fields: Object.freeze(["respiratoryRate"]),
    unit: "breaths/min",
  }),
]);

export const NURSING_ASSIGNMENT_NOT_FOUND_MESSAGE =
  "No nursing assignment was found for this patient.";

export const NURSING_CHECK_IN_REQUIRES_RECEPTION_MESSAGE =
  "Reception must check the patient in before nursing check-in.";
