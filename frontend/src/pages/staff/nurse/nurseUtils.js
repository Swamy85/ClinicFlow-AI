export const formatDateTime = (value, timeZone, options) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(undefined, {
    timeZone,
    ...options,
  }).format(date);
};

export const formatAppointmentTime = (value, timeZone) =>
  formatDateTime(value, timeZone, {
    dateStyle: "medium",
    timeStyle: "short",
  });

export const formatTimeOnly = (value, timeZone) =>
  formatDateTime(value, timeZone, {
    hour: "numeric",
    minute: "2-digit",
  });

export const formatDateOnly = (value) => {
  if (!value) return "—";
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(undefined, {
    timeZone: "UTC",
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(date);
};

export const patientDisplayName = (patient) =>
  patient?.name || patient?.fullName || "Patient";

export const doctorDisplayName = (doctor) =>
  doctor?.name || doctor?.fullName || "Doctor";

export const NURSING_STATUS_LABELS = {
  checked_in: "In nursing care",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const nursingStatusLabel = (status) =>
  NURSING_STATUS_LABELS[status] || status || "Unknown";

export const VITAL_FIELDS = Object.freeze({
  systolicPressure: {
    label: "Systolic",
    unit: "mmHg",
    min: 50,
    max: 300,
    step: 1,
  },
  diastolicPressure: {
    label: "Diastolic",
    unit: "mmHg",
    min: 30,
    max: 200,
    step: 1,
  },
  temperatureCelsius: {
    label: "Temperature",
    unit: "°C",
    min: 25,
    max: 45,
    step: 0.1,
  },
  heartRate: {
    label: "Pulse",
    unit: "bpm",
    min: 20,
    max: 300,
    step: 1,
  },
  oxygenSaturation: {
    label: "SpO2",
    unit: "%",
    min: 50,
    max: 100,
    step: 1,
  },
  heightCm: {
    label: "Height",
    unit: "cm",
    min: 30,
    max: 300,
    step: 0.1,
  },
  weightKg: {
    label: "Weight",
    unit: "kg",
    min: 0.5,
    max: 500,
    step: 0.1,
  },
  respiratoryRate: {
    label: "Respiratory rate",
    unit: "breaths/min",
    min: 4,
    max: 80,
    step: 1,
  },
});

// The clinical workflow order is intentional: BP, temperature, pulse, SpO2,
// height/weight, then optional respiratory rate.
export const NURSING_VITAL_SECTIONS = Object.freeze([
  {
    key: "bloodPressure",
    label: "Blood pressure",
    hint: "Record systolic and diastolic together.",
    fields: ["systolicPressure", "diastolicPressure"],
  },
  {
    key: "temperature",
    label: "Temperature",
    hint: "Oral, tympanic or axillary temperature in °C.",
    fields: ["temperatureCelsius"],
  },
  {
    key: "pulse",
    label: "Pulse",
    hint: "Heart rate in beats per minute.",
    fields: ["heartRate"],
  },
  {
    key: "spo2",
    label: "Oxygen saturation (SpO2)",
    hint: "Peripheral oxygen saturation percentage.",
    fields: ["oxygenSaturation"],
  },
  {
    key: "heightWeight",
    label: "Height & weight",
    hint: "BMI is derived when both values are present.",
    fields: ["heightCm", "weightKg"],
  },
  {
    key: "respiratoryRate",
    label: "Respiratory rate",
    hint: "Optional breaths per minute.",
    fields: ["respiratoryRate"],
  },
]);

export const formatVitalValue = (value, unit) => {
  if (value === null || value === undefined || value === "") return "—";
  return unit ? `${value} ${unit}` : `${value}`;
};

export const buildVitalsSummary = (vitals) => {
  if (!vitals) return [];
  const items = [];
  if (
    vitals.systolicPressure !== null &&
    vitals.systolicPressure !== undefined
  ) {
    items.push(
      `BP ${vitals.systolicPressure}/${vitals.diastolicPressure ?? "—"} mmHg`
    );
  }
  if (vitals.temperatureCelsius !== null && vitals.temperatureCelsius !== undefined) {
    items.push(`Temp ${vitals.temperatureCelsius} °C`);
  }
  if (vitals.heartRate !== null && vitals.heartRate !== undefined) {
    items.push(`Pulse ${vitals.heartRate} bpm`);
  }
  if (vitals.oxygenSaturation !== null && vitals.oxygenSaturation !== undefined) {
    items.push(`SpO2 ${vitals.oxygenSaturation}%`);
  }
  if (vitals.heightCm !== null && vitals.heightCm !== undefined) {
    items.push(`Height ${vitals.heightCm} cm`);
  }
  if (vitals.weightKg !== null && vitals.weightKg !== undefined) {
    items.push(`Weight ${vitals.weightKg} kg`);
  }
  if (vitals.bmi !== null && vitals.bmi !== undefined) {
    items.push(`BMI ${vitals.bmi} kg/m²`);
  }
  if (vitals.respiratoryRate !== null && vitals.respiratoryRate !== undefined) {
    items.push(`Resp ${vitals.respiratoryRate} breaths/min`);
  }
  return items;
};

export const emptyVitalsForm = Object.freeze({
  systolicPressure: "",
  diastolicPressure: "",
  temperatureCelsius: "",
  heartRate: "",
  oxygenSaturation: "",
  heightCm: "",
  weightKg: "",
  respiratoryRate: "",
  notes: "",
});

// Mirrors the backend ranges so the nurse gets immediate feedback while the
// server remains the source of truth for validation.
export const validateVitalsForm = (form) => {
  const errors = {};
  const payload = {};

  Object.entries(VITAL_FIELDS).forEach(([key, meta]) => {
    const raw = form[key];
    if (raw === "" || raw === null || raw === undefined) return;

    const value = Number(raw);
    if (!Number.isFinite(value)) {
      errors[key] = "Enter a valid number.";
      return;
    }

    if (value < meta.min || value > meta.max) {
      errors[key] = `Enter a value between ${meta.min} and ${meta.max} ${meta.unit}.`;
      return;
    }

    payload[key] = value;
  });

  const hasSystolic = payload.systolicPressure !== undefined;
  const hasDiastolic = payload.diastolicPressure !== undefined;

  if (hasSystolic !== hasDiastolic) {
    errors[hasSystolic ? "diastolicPressure" : "systolicPressure"] =
      "Record both systolic and diastolic blood pressure.";
  } else if (
    hasSystolic &&
    hasDiastolic &&
    payload.systolicPressure <= payload.diastolicPressure
  ) {
    errors.diastolicPressure =
      "Systolic pressure must be greater than diastolic pressure.";
  }

  if (Object.keys(payload).length === 0 && Object.keys(errors).length === 0) {
    errors.measuredAt = "Enter at least one vital measurement.";
  }

  const notes = (form.notes || "").trim();
  if (notes) payload.notes = notes;

  return {
    errors,
    payload,
    valid: Object.keys(errors).length === 0,
  };
};

export const recorderRoleLabel = (role) => {
  if (role === "nurse") return "Nurse";
  if (role === "doctor") return "Doctor";
  return "Clinical staff";
};

export const sourceLabel = (source) => {
  if (source === "nursing") return "Nursing";
  if (source === "consultation") return "Consultation";
  return "Clinical";
};
